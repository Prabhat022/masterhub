const ExcelJS = require('exceljs');
const { HttpError } = require('../../utils/http-error');

/** "Unit price", "unit_price", "unitPrice" and "UNIT PRICE" all match the same field. */
function normalizeHeader(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** Maps a header cell to a field name by its label or its API name, or returns null. */
function matchField(def, header) {
  const key = normalizeHeader(header);
  if (!key) return null;
  for (const [name, field] of Object.entries(def.fields)) {
    if (normalizeHeader(field.label) === key || normalizeHeader(name) === key) return name;
  }
  return null;
}

/** ExcelJS cell values come in several shapes; reduce them to text, a number or undefined. */
function plainValue(value) {
  if (value === null || value === undefined) return undefined;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) return value.richText.map((part) => part.text).join('');
    if ('result' in value) return plainValue(value.result); // formula: use its last value
    if ('text' in value) return plainValue(value.text); // hyperlink
    if ('error' in value) return String(value.error); // #N/A and friends
    return undefined;
  }
  return value;
}

const NUMBER_RE = /^-?\d+(\.\d+)?$/;

/** Converts one cell for one field: numbers for number fields, text for the rest. */
function cellValue(raw, field) {
  const value = plainValue(raw);
  if (value === undefined) return undefined;
  const isNumberField = field.rule.type === 'number' || field.rule.type === 'integer';

  if (typeof value === 'number') return isNumberField ? value : String(value);
  const text = String(value).trim();
  if (text === '') return undefined;
  if (isNumberField && NUMBER_RE.test(text)) return Number(text);
  return text; // a number field with text in it fails validation with a clear message
}

/**
 * Reads the first sheet of an .xlsx file. Row 1 holds the headers; columns are matched to
 * fields by name, so their order does not matter and extra columns (e.g. "Status" in an
 * export file) are ignored. Empty rows are skipped.
 * Returns [{ rowNumber, data }] where rowNumber is the Excel row, for error messages.
 */
async function readImportRows(def, buffer, maxRows) {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new HttpError(400, 'This is not a valid .xlsx file. Save it from Excel as "Excel Workbook".');
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new HttpError(400, 'The workbook has no sheets');

  const columns = new Map(); // column number -> field name
  sheet.getRow(1).eachCell((cell, colNumber) => {
    const name = matchField(def, plainValue(cell.value));
    if (name && ![...columns.values()].includes(name)) columns.set(colNumber, name);
  });

  const found = new Set(columns.values());
  const missing = Object.entries(def.fields)
    .filter(([name, field]) => field.rule.required && !found.has(name))
    .map(([, field]) => field.label);
  if (missing.length > 0) {
    throw new HttpError(
      400,
      `Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. ` +
        'Row 1 must hold the column headers; download the template to see them.',
    );
  }

  const rows = [];
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const data = {};
    for (const [colNumber, name] of columns) {
      const value = cellValue(row.getCell(colNumber).value, def.fields[name]);
      if (value !== undefined) data[name] = value;
    }
    if (Object.keys(data).length === 0) continue;
    rows.push({ rowNumber, data });
    if (rows.length > maxRows) {
      throw new HttpError(
        400,
        `The file has more than ${maxRows.toLocaleString('en')} rows. Split it into smaller files.`,
      );
    }
  }
  if (rows.length === 0) throw new HttpError(400, 'The file has headers but no rows to import');
  return rows;
}

/** An .xlsx template: the headers, one example row, and a "Rules" sheet explaining each column. */
async function buildTemplate(def) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'MasterHub';
  const fields = Object.values(def.fields);

  const sheet = workbook.addWorksheet(`${def.label}s`, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = fields.map((field) => ({
    header: field.label,
    width: Math.max(14, field.label.length + 4, String(field.example ?? '').length + 4),
  }));
  sheet.getRow(1).font = { bold: true };
  sheet.addRow(fields.map((field) => field.example ?? null));

  const rules = workbook.addWorksheet('Rules');
  rules.columns = [
    { header: 'Column', width: 16 },
    { header: 'Rule', width: 70 },
  ];
  rules.getRow(1).font = { bold: true };
  for (const field of fields) rules.addRow([field.label, field.hint ?? '']);
  rules.addRow([]);
  rules.addRow(['Note', 'Every row becomes a new Draft. Delete the example row before importing.']);

  return workbook.xlsx.writeBuffer();
}

module.exports = { readImportRows, buildTemplate, matchField, cellValue };
