const ExcelJS = require('exceljs');
const { snapshot } = require('../records/record.service');

const PROGRESS_EVERY = 5000;
const DATE_FORMAT = 'yyyy-mm-dd hh:mm:ss';

/** Columns of an export file: the entity's own fields, then status and who/when. */
function exportColumns(def) {
  const fieldColumns = Object.entries(def.fields).map(([name, field]) => ({
    header: field.label,
    key: name,
    width: Math.max(12, field.label.length + 4, name === def.nameField ? 36 : 0),
    style: field.rule.type === 'number' ? { numFmt: '#,##0.00' } : undefined,
  }));
  return [
    ...fieldColumns,
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Version', key: 'version', width: 9 },
    { header: 'Created by', key: 'createdByName', width: 18 },
    { header: 'Created at (UTC)', key: 'createdAt', width: 20, style: { numFmt: DATE_FORMAT } },
    { header: 'Updated at (UTC)', key: 'updatedAt', width: 20, style: { numFmt: DATE_FORMAT } },
  ];
}

function toExportRow(def, row) {
  return {
    ...snapshot(def, row),
    version: row.version,
    createdByName: row.created_by_name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Writes rows to an .xlsx file with ExcelJS's streaming writer: each row is committed to the
 * file as soon as it is added, so memory stays flat even for 200k+ rows.
 *
 * `rows` is any (async) iterable of DB rows, e.g. db.stream(...). `onProgress(count)` is
 * awaited every 5,000 rows, which also gives the database stream a natural pause.
 * Resolves to the number of rows written.
 */
async function writeRecordsXlsx(def, rows, filePath, onProgress) {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    filename: filePath,
    useStyles: true,
    useSharedStrings: false,
  });
  workbook.creator = 'MasterHub';
  const sheet = workbook.addWorksheet(`${def.label}s`, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });
  sheet.columns = exportColumns(def);
  sheet.getRow(1).font = { bold: true };

  let count = 0;
  for await (const row of rows) {
    sheet.addRow(toExportRow(def, row)).commit();
    count += 1;
    if (onProgress && count % PROGRESS_EVERY === 0) await onProgress(count);
  }

  sheet.commit();
  await workbook.commit();
  return count;
}

module.exports = { writeRecordsXlsx, exportColumns };
