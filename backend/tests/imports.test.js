jest.mock('../src/db', () => ({ query: jest.fn(), withTransaction: jest.fn(), pool: {} }));

const ExcelJS = require('exceljs');
const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const { products } = require('../src/modules/entities');
const { cellValue, matchField, readImportRows } = require('../src/modules/imports/xlsx-reader');
const { USERS, authHeader, callsMatching, fakeTx, productRow } = require('./helpers');

const app = createApp();
const HEADERS = ['SKU', 'Name', 'Category', 'Unit', 'Unit price'];

async function xlsx(rows, headers = HEADERS) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Sheet1');
  sheet.addRow(headers);
  for (const row of rows) sheet.addRow(row);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function upload(url, buffer, user = USERS.analyst) {
  return request(app)
    .post(url)
    .set(authHeader(user))
    .set('Content-Type', 'application/octet-stream')
    .send(buffer);
}

/** GEN-0000001 already exists in the database. */
function existingSkus(...skus) {
  db.query.mockImplementation(async (sql, params) =>
    /AS code FROM products/.test(sql) ? params.filter((p) => skus.includes(p)).map((code) => ({ code })) : [],
  );
}

beforeEach(() => {
  db.query.mockReset();
  db.withTransaction.mockReset();
});

describe('POST /api/imports/products/check', () => {
  it('reports every problem by Excel row number and saves nothing', async () => {
    existingSkus('GEN-0000001');
    const file = await xlsx([
      ['bolt-1', 'Hex bolt', 'Hardware', 'ea', 3.5],
      ['BOLT-1', 'Same SKU again', 'Hardware', 'EA', 1],
      ['GEN-0000001', 'Already there', 'Hardware', 'EA', 1],
      [],
      ['x', 'A', null, 'KILO', 1.234],
      ['GLOVE-1', 'Nitrile gloves', 'Safety', 'BOX', '12.40'],
    ]);

    const res = await upload('/api/imports/products/check', file);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ totalRows: 5, readyRows: 2, errorRows: 3, moreErrors: 0 });
    expect(res.body.errors.map((e) => [e.row, e.message])).toEqual([
      [3, 'SKU is also on row 2'],
      [4, 'SKU already exists'],
      [6, 'SKU must be 3-40 letters, digits or dashes'],
      [6, 'Name must be at least 2 characters'],
      [6, 'Category is required'],
      [6, 'Unit must be one of EA, BOX, PACK, KG, G, L, ML, M'],
      [6, 'Unit price must have at most 2 decimal places'],
    ]);
    expect(db.withTransaction).not.toHaveBeenCalled();
  });

  it('names the missing columns', async () => {
    const res = await upload('/api/imports/products/check', await xlsx([['A-1', 'x']], ['SKU', 'Name']));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/^Missing columns: Category, Unit, Unit price\./);
  });

  it('refuses a file that is not .xlsx, and an empty body', async () => {
    const notXlsx = await upload('/api/imports/products/check', Buffer.from('sku,name\n'));
    expect(notXlsx.status).toBe(400);
    expect(notXlsx.body.message).toMatch(/not a valid \.xlsx/);

    const empty = await request(app).post('/api/imports/products/check').set(authHeader(USERS.analyst));
    expect(empty.status).toBe(400);
  });

  it('is for analysts only', async () => {
    const res = await upload('/api/imports/products/check', await xlsx([]), USERS.reviewer);
    expect(res.status).toBe(403);
  });
});

describe('POST /api/imports/products', () => {
  it('imports nothing when any row has a problem', async () => {
    existingSkus('GEN-0000001');
    const file = await xlsx([
      ['BOLT-1', 'Hex bolt', 'Hardware', 'EA', 3.5],
      ['GEN-0000001', 'Already there', 'Hardware', 'EA', 1],
    ]);

    const res = await upload('/api/imports/products', file);

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ imported: 0, errorRows: 1, message: '1 row needs fixing. Nothing was imported.' });
    expect(db.withTransaction).not.toHaveBeenCalled();
  });

  it('saves every row as a draft with an IMPORT audit entry, in one transaction', async () => {
    existingSkus();
    const tx = fakeTx([
      [
        /SELECT \* FROM products WHERE sku IN/,
        [productRow({ id: 41, sku: 'BOLT-1' }), productRow({ id: 42, sku: 'GLOVE-1', category: 'Safety' })],
      ],
    ]);
    db.withTransaction.mockImplementation((fn) => fn(tx));
    const file = await xlsx([
      ['bolt-1', 'Hex bolt', 'Hardware', 'ea', 3.5],
      ['GLOVE-1', 'Nitrile gloves', 'Safety', 'BOX', '12.40'],
    ]);

    const res = await upload('/api/imports/products', file);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ imported: 2, readyRows: 2, errorRows: 0 });

    const [insert] = callsMatching(tx.query, /INSERT INTO products/);
    expect(insert.sql).toContain('VALUES (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)');
    expect(insert.params).toEqual([
      'BOLT-1', 'Hex bolt', 'Hardware', 'EA', 3.5, USERS.analyst.id,
      'GLOVE-1', 'Nitrile gloves', 'Safety', 'BOX', 12.4, USERS.analyst.id,
    ]);

    const [auditInsert] = callsMatching(tx.query, /INSERT INTO audit_logs/);
    expect(auditInsert.params.filter((p) => p === 'IMPORT')).toHaveLength(2);
    expect(auditInsert.params).toEqual(expect.arrayContaining([41, 42]));
  });
});

describe('GET /api/imports/products/template', () => {
  it('returns a workbook with the headers, an example row and the rules', async () => {
    const res = await request(app)
      .get('/api/imports/products/template')
      .set(authHeader(USERS.analyst))
      .buffer(true)
      .parse((response, done) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => done(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('products-import-template.xlsx');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body);
    expect(workbook.worksheets[0].getRow(1).values.slice(1)).toEqual(HEADERS);
    expect(workbook.worksheets[0].getRow(2).getCell(1).value).toBe('BOLT-M8-040');
    expect(workbook.getWorksheet('Rules').rowCount).toBeGreaterThan(5);
  });
});

describe('reading cells', () => {
  it('matches headers by label or field name, in any case or spacing', () => {
    expect(matchField(products, 'Unit price')).toBe('unitPrice');
    expect(matchField(products, 'UNIT_PRICE')).toBe('unitPrice');
    expect(matchField(products, 'uom')).toBe('uom');
    expect(matchField(products, 'Unit')).toBe('uom');
    expect(matchField(products, 'Status')).toBeNull();
  });

  it('turns Excel cell shapes into plain values', () => {
    const { sku, unitPrice } = products.fields;
    expect(cellValue(12345, sku)).toBe('12345');
    expect(cellValue({ richText: [{ text: 'BOLT' }, { text: '-1' }] }, sku)).toBe('BOLT-1');
    expect(cellValue({ formula: 'A1*2', result: 7 }, unitPrice)).toBe(7);
    expect(cellValue(' 12.40 ', unitPrice)).toBe(12.4);
    expect(cellValue('twelve', unitPrice)).toBe('twelve');
    expect(cellValue('   ', sku)).toBeUndefined();
  });

  it('stops at the row limit', async () => {
    const file = await xlsx([
      ['A-001', 'One', 'Hardware', 'EA', 1],
      ['A-002', 'Two', 'Hardware', 'EA', 1],
      ['A-003', 'Three', 'Hardware', 'EA', 1],
    ]);
    await expect(readImportRows(products, file, 2)).rejects.toThrow('more than 2 rows');
  });
});
