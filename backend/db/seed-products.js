/**
 * Generates fake products, to try the grid and exports at scale. All data is made up.
 *
 *   npm run seed:products                 adds 200,000 products
 *   npm run seed:products -- 50000        adds 50,000
 *   npm run seed:products -- --remove     removes every generated product
 *
 * Generated SKUs are GEN-0000001, GEN-0000002, ... and a second run continues the numbering.
 * They are inserted directly (2,000 rows per INSERT), as Drafts or Approved, without audit rows.
 */
const mysql = require('mysql2/promise');
const config = require('../src/config');

const BATCH_SIZE = 2000;
const DEFAULT_COUNT = 200_000;
const MAX_COUNT = 2_000_000;

const CATALOG = {
  Hardware: {
    items: ['Hex bolt', 'Wood screw', 'Wall plug', 'Flat washer', 'Door hinge', 'Padlock', 'Nut'],
    specs: ['M6', 'M8', 'M10', '25 mm', '40 mm', '60 mm', 'zinc plated'],
    uoms: ['EA', 'BOX', 'PACK'],
    price: [0.2, 45],
  },
  Electrical: {
    items: ['LED bulb', 'Extension lead', 'Cable tie', 'Fuse', 'Wall socket', 'Copper cable'],
    specs: ['5 W', '9 W', '2 m', '5 m', '10 A', '13 A', 'white'],
    uoms: ['EA', 'PACK', 'M'],
    price: [0.5, 120],
  },
  Office: {
    items: ['Copy paper', 'Ballpoint pen', 'Stapler', 'Sticky notes', 'Ring binder', 'Marker'],
    specs: ['A4', 'A5', 'blue', 'black', '80 gsm', 'pack of 10', 'recycled'],
    uoms: ['EA', 'PACK', 'BOX'],
    price: [0.3, 35],
  },
  Cleaning: {
    items: ['Floor cleaner', 'Hand soap', 'Microfibre cloth', 'Bin bags', 'Glass cleaner'],
    specs: ['500 ml', '1 L', '5 L', 'lemon', 'unscented', 'heavy duty'],
    uoms: ['EA', 'L', 'PACK'],
    price: [1, 60],
  },
  Safety: {
    items: ['Nitrile gloves', 'Safety goggles', 'Hi-vis vest', 'Ear plugs', 'Hard hat', 'Dust mask'],
    specs: ['size S', 'size M', 'size L', 'yellow', 'orange', 'FFP2'],
    uoms: ['EA', 'BOX', 'PACK'],
    price: [0.5, 90],
  },
  Food: {
    items: ['Basmati rice', 'Green tea', 'Instant coffee', 'Sugar', 'Olive oil', 'Rolled oats'],
    specs: ['250 g', '500 g', '1 kg', '5 kg', '1 L', 'organic'],
    uoms: ['KG', 'G', 'L', 'PACK'],
    price: [1, 50],
  },
  Packaging: {
    items: ['Carton box', 'Bubble wrap', 'Packing tape', 'Stretch film', 'Label roll'],
    specs: ['small', 'medium', 'large', '50 m', '100 m', 'clear'],
    uoms: ['EA', 'M', 'PACK'],
    price: [0.1, 30],
  },
};
const CATEGORIES = Object.keys(CATALOG);
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXZ';
const TWO_YEARS_MS = 2 * 365 * 24 * 60 * 60 * 1000;

/** Small seeded random generator, so the same run always makes the same data. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fakeProduct(n, random, createdBy, now) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const category = pick(CATEGORIES);
  const { items, specs, uoms, price } = CATALOG[category];
  const model = `${pick(LETTERS)}${pick(LETTERS)}-${100 + Math.floor(random() * 900)}`;
  const unitPrice = Math.round((price[0] + random() * (price[1] - price[0])) * 100) / 100;
  const createdAt = new Date(now - random() * TWO_YEARS_MS);
  const updatedAt = new Date(
    Math.min(now, createdAt.getTime() + random() * 30 * 24 * 60 * 60 * 1000),
  );
  return [
    `GEN-${String(n).padStart(7, '0')}`,
    `${pick(items)} ${pick(specs)} · ${model}`,
    category,
    pick(uoms),
    unitPrice,
    random() < 0.75 ? 'APPROVED' : 'DRAFT',
    createdBy,
    createdAt,
    updatedAt,
  ];
}

async function addProducts(conn, count) {
  const [analysts] = await conn.query(
    "SELECT id FROM users WHERE role = 'ANALYST' ORDER BY id LIMIT 1",
  );
  if (!analysts[0]) throw new Error('No analyst user found. Run "npm run seed" first.');

  const [[{ lastNo }]] = await conn.query(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(sku, 5) AS UNSIGNED)), 0) AS lastNo
     FROM products WHERE sku LIKE 'GEN-%'`,
  );
  const first = Number(lastNo) + 1;
  const random = mulberry32(first);
  const now = Date.now();
  const started = Date.now();

  for (let done = 0; done < count; done += BATCH_SIZE) {
    const size = Math.min(BATCH_SIZE, count - done);
    const rows = Array.from({ length: size }, (_, i) =>
      fakeProduct(first + done + i, random, analysts[0].id, now),
    );
    await conn.query(
      `INSERT INTO products
         (sku, name, category, uom, unit_price, status, created_by, created_at, updated_at)
       VALUES ?`,
      [rows],
    );
    const total = done + size;
    if (total % 20_000 === 0 || total === count) {
      console.log(`  ${total.toLocaleString('en')} / ${count.toLocaleString('en')}`);
    }
  }

  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(
    `Added ${count.toLocaleString('en')} products (GEN-${String(first).padStart(7, '0')} onwards) in ${seconds}s.`,
  );
}

async function removeProducts(conn) {
  let removed = 0;
  for (;;) {
    const [result] = await conn.query("DELETE FROM products WHERE sku LIKE 'GEN-%' LIMIT 10000");
    removed += result.affectedRows;
    if (result.affectedRows === 0) break;
  }
  console.log(`Removed ${removed.toLocaleString('en')} generated products.`);
}

async function main() {
  const arg = process.argv[2];
  // UTC on both sides, like the API: mysql2 sends JS dates as UTC and MySQL stores them as is.
  const conn = await mysql.createConnection({ ...config.db, timezone: 'Z' });
  await conn.query("SET time_zone = '+00:00'");
  try {
    if (arg === '--remove') {
      await removeProducts(conn);
      return;
    }
    const count = arg === undefined ? DEFAULT_COUNT : Number(arg);
    if (!Number.isInteger(count) || count < 1 || count > MAX_COUNT) {
      throw new Error(`Count must be a whole number from 1 to ${MAX_COUNT.toLocaleString('en')}`);
    }
    console.log(`Adding ${count.toLocaleString('en')} fake products...`);
    await addProducts(conn, count);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
