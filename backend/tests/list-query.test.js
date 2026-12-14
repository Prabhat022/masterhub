const { products, vendors } = require('../src/modules/entities');
const { buildListQuery } = require('../src/modules/records/list-query');

describe('buildListQuery', () => {
  it('defaults to 50 rows, newest first, with an id tie-breaker', () => {
    const q = buildListQuery(products, {});
    expect(q).toMatchObject({
      whereSql: '',
      params: [],
      orderBySql: 'ORDER BY t.updated_at DESC, t.id DESC',
      limit: 50,
      offset: 0,
    });
  });

  it('maps API field names to columns when sorting', () => {
    const q = buildListQuery(products, { sort: 'unitPrice,-name' });
    expect(q.orderBySql).toBe('ORDER BY t.unit_price ASC, t.name DESC, t.id DESC');
  });

  it('does not add a second id sort', () => {
    expect(buildListQuery(products, { sort: '-id' }).orderBySql).toBe('ORDER BY t.id DESC');
  });

  it('refuses unknown sort fields instead of passing them to SQL', () => {
    expect(() => buildListQuery(products, { sort: 'name; DROP TABLE products' })).toThrow(
      /Cannot sort by/,
    );
  });

  it('builds exact, contains and search filters as parameters', () => {
    const q = buildListQuery(products, {
      status: 'DRAFT,REJECTED',
      name: 'bolt',
      search: '50%_off',
    });
    expect(q.whereSql).toBe(
      'WHERE t.status IN (?, ?) AND t.name LIKE ? AND (t.sku LIKE ? OR t.name LIKE ?)',
    );
    // % and _ typed by the user are escaped so they match literally
    expect(q.params).toEqual(['DRAFT', 'REJECTED', '%bolt%', '%50\\%\\_off%', '%50\\%\\_off%']);
  });

  it('ignores query params that are not filters for this entity', () => {
    const q = buildListQuery(vendors, { uom: 'EA', country: 'IN' });
    expect(q.whereSql).toBe('WHERE t.country IN (?)');
    expect(q.params).toEqual(['IN']);
  });

  it('caps limit at 200 and validates paging numbers', () => {
    expect(buildListQuery(products, { limit: '5000' }).limit).toBe(200);
    expect(buildListQuery(products, { offset: '100' }).offset).toBe(100);
    expect(() => buildListQuery(products, { limit: '0' })).toThrow(/at least 1/);
    expect(() => buildListQuery(products, { offset: '-1' })).toThrow(/whole number/);
    expect(() => buildListQuery(products, { status: ['DRAFT', 'APPROVED'] })).toThrow(/once/);
  });
});
