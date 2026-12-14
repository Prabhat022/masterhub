const config = require('../../config');
const db = require('../../db');
const { HttpError } = require('../../utils/http-error');
const { validate } = require('../../utils/validate');
const audit = require('../audit/audit.service');
const { snapshot } = require('../records/record.service');
const { readImportRows } = require('./xlsx-reader');

const MAX_ERRORS_SHOWN = 500;
const CHUNK_SIZE = 500;

function issue(def, row, field, value, message) {
  const label = def.fields[field]?.label ?? field;
  return { row, field, column: label, value: value ?? null, message: `${label} ${message}` };
}

/** Codes from the list that are already in the table (upper-cased; codes are stored that way). */
async function existingCodes(def, codes) {
  const found = new Set();
  for (let i = 0; i < codes.length; i += CHUNK_SIZE) {
    const chunk = codes.slice(i, i + CHUNK_SIZE);
    const rows = await db.query(
      `SELECT ${def.codeColumn} AS code FROM ${def.table}
       WHERE ${def.codeColumn} IN (${chunk.map(() => '?').join(', ')})`,
      chunk,
    );
    for (const row of rows) found.add(String(row.code).toUpperCase());
  }
  return found;
}

/**
 * Reads and checks every row with the same rules as the API's create endpoint, plus:
 * a code may appear only once in the file, and must not exist yet.
 * Returns the rows that are ready and a report of every problem by Excel row number.
 */
async function analyse(def, buffer) {
  const rows = await readImportRows(def, buffer, config.imports.maxRows);
  const fieldOrder = Object.keys(def.fields);
  const errors = [];
  const candidates = [];
  const firstRowOfCode = new Map();

  for (const { rowNumber, data } of rows) {
    let clean;
    try {
      clean = validate(data, def.createRules);
    } catch (err) {
      if (!(err instanceof HttpError) || !err.details) throw err;
      for (const [field, message] of Object.entries(err.details)) {
        errors.push(issue(def, rowNumber, field, data[field], message));
      }
      continue;
    }

    const code = clean[def.codeField];
    if (firstRowOfCode.has(code)) {
      errors.push(issue(def, rowNumber, def.codeField, code, `is also on row ${firstRowOfCode.get(code)}`));
      continue;
    }
    firstRowOfCode.set(code, rowNumber);
    candidates.push({ rowNumber, data: clean });
  }

  const existing = await existingCodes(
    def,
    candidates.map((c) => c.data[def.codeField]),
  );
  const ready = [];
  for (const candidate of candidates) {
    const code = candidate.data[def.codeField];
    if (existing.has(code.toUpperCase())) {
      errors.push(issue(def, candidate.rowNumber, def.codeField, code, 'already exists'));
    } else {
      ready.push(candidate);
    }
  }

  errors.sort((a, b) => a.row - b.row || fieldOrder.indexOf(a.field) - fieldOrder.indexOf(b.field));
  return {
    ready,
    report: {
      totalRows: rows.length,
      readyRows: ready.length,
      errorRows: new Set(errors.map((e) => e.row)).size,
      errors: errors.slice(0, MAX_ERRORS_SHOWN),
      moreErrors: Math.max(0, errors.length - MAX_ERRORS_SHOWN),
    },
  };
}

/** Dry run: the report only, nothing is saved. */
async function check(def, buffer) {
  const { report } = await analyse(def, buffer);
  return report;
}

/**
 * Imports the file as new drafts, all or nothing: if any row has a problem, nothing is saved
 * and the report says what to fix. Otherwise every row and its IMPORT audit entry are saved in
 * one transaction, in multi-row INSERTs of 500.
 */
async function commit(def, buffer, user) {
  const { ready, report } = await analyse(def, buffer);
  if (report.errorRows > 0) return { ...report, imported: 0 };

  const names = Object.keys(def.fields);
  const columns = names.map((name) => def.fields[name].column);
  const rowPlaceholder = `(${columns.map(() => '?').join(', ')}, ?)`;

  await db.withTransaction(async (tx) => {
    for (let i = 0; i < ready.length; i += CHUNK_SIZE) {
      const chunk = ready.slice(i, i + CHUNK_SIZE);
      try {
        await tx.query(
          `INSERT INTO ${def.table} (${columns.join(', ')}, created_by)
           VALUES ${chunk.map(() => rowPlaceholder).join(', ')}`,
          chunk.flatMap(({ data }) => [...names.map((name) => data[name] ?? null), user.id]),
        );
      } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
          throw new HttpError(
            409,
            `Someone created one of these ${def.label.toLowerCase()}s just now. Check the file again.`,
          );
        }
        throw err;
      }

      // Read the new rows back by code (not by assuming consecutive ids) for the audit trail.
      const codes = chunk.map(({ data }) => data[def.codeField]);
      const saved = await tx.query(
        `SELECT * FROM ${def.table} WHERE ${def.codeColumn} IN (${codes.map(() => '?').join(', ')})`,
        codes,
      );
      await audit.writeManyInTx(
        tx,
        saved.map((row) => ({
          def,
          entityId: row.id,
          action: 'IMPORT',
          actorId: user.id,
          before: null,
          after: snapshot(def, row),
        })),
      );
    }
  });

  return { ...report, imported: ready.length };
}

module.exports = { check, commit };
