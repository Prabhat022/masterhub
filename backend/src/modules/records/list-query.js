const { HttpError } = require('../../utils/http-error');

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const DEFAULT_SORT = '-updatedAt';

/**
 * Builds the WHERE / ORDER BY / LIMIT parts for a grid request.
 * Only whitelisted columns can be filtered or sorted, and every value is a ? parameter,
 * so nothing from the query string is ever pasted into SQL.
 *
 *   ?limit=50&offset=100          paging (limit max 200)
 *   ?sort=-updatedAt,name         sort; "-" means descending
 *   ?status=DRAFT,REJECTED        exact filters accept a comma list
 *   ?name=bolt                    contains filters
 *   ?search=bolt                  matches any search field (e.g. SKU or name)
 */
function buildListQuery(def, query = {}) {
  const limit = Math.min(parseNonNegativeInt(query.limit, DEFAULT_LIMIT, 'limit'), MAX_LIMIT);
  const offset = parseNonNegativeInt(query.offset, 0, 'offset');
  if (limit === 0) throw new HttpError(400, 'limit must be at least 1');

  const where = [];
  const params = [];

  for (const [name, filter] of Object.entries(def.filters)) {
    const raw = singleValue(query[name], name);
    if (raw === undefined || raw.trim() === '') continue;

    if (filter.mode === 'exact') {
      const values = raw.split(',').map((v) => v.trim()).filter(Boolean);
      where.push(`t.${filter.column} IN (${values.map(() => '?').join(', ')})`);
      params.push(...values);
    } else {
      where.push(`t.${filter.column} LIKE ?`);
      params.push(`%${escapeLike(raw.trim())}%`);
    }
  }

  const search = singleValue(query.search, 'search');
  if (search && search.trim() !== '') {
    const term = `%${escapeLike(search.trim())}%`;
    where.push(`(${def.searchColumns.map((c) => `t.${c} LIKE ?`).join(' OR ')})`);
    params.push(...def.searchColumns.map(() => term));
  }

  return {
    whereSql: where.length > 0 ? `WHERE ${where.join(' AND ')}` : '',
    params,
    orderBySql: `ORDER BY ${buildOrderBy(def, singleValue(query.sort, 'sort'))}`,
    limit,
    offset,
  };
}

function buildOrderBy(def, rawSort) {
  const parts = (rawSort && rawSort.trim() !== '' ? rawSort : DEFAULT_SORT)
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  const clauses = [];
  let hasId = false;
  for (const part of parts) {
    const desc = part.startsWith('-');
    const name = desc ? part.slice(1) : part;
    const column = def.sortColumns[name];
    if (!column) {
      throw new HttpError(
        400,
        `Cannot sort by "${name}". Allowed: ${Object.keys(def.sortColumns).join(', ')}`,
      );
    }
    if (name === 'id') hasId = true;
    clauses.push(`t.${column} ${desc ? 'DESC' : 'ASC'}`);
  }
  // A unique tie-breaker keeps paging stable when many rows share the same sort value.
  if (!hasId) clauses.push('t.id DESC');
  return clauses.join(', ');
}

function singleValue(raw, name) {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'string') throw new HttpError(400, `${name} must be given once`);
  return raw;
}

function parseNonNegativeInt(raw, fallback, name) {
  const value = singleValue(raw, name);
  if (value === undefined || value === '') return fallback;
  if (!/^\d+$/.test(value)) throw new HttpError(400, `${name} must be a whole number`);
  return Number(value);
}

function escapeLike(text) {
  return text.replace(/[\\%_]/g, '\\$&');
}

module.exports = { buildListQuery, DEFAULT_LIMIT, MAX_LIMIT };
