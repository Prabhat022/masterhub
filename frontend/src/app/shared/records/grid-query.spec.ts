import { exportParams, toListParams } from './grid-query';

describe('toListParams', () => {
  it('maps a grid block request to API paging, sort and filters', () => {
    const params = toListParams(
      {
        startRow: 100,
        endRow: 150,
        sortModel: [
          { colId: 'unitPrice', sort: 'desc' },
          { colId: 'name', sort: 'asc' },
        ],
        filterModel: { name: { filter: ' bolt ' }, uom: { filter: 'EA' } },
      },
      { search: ' m8 ', status: 'DRAFT' },
    );

    expect(params).toEqual({
      limit: 50,
      offset: 100,
      sort: '-unitPrice,name',
      name: 'bolt',
      uom: 'EA',
      search: 'm8',
      status: 'DRAFT',
    });
  });

  it('leaves out empty sort, filters and search', () => {
    const params = toListParams(
      { startRow: 0, endRow: 50, sortModel: [], filterModel: { sku: { filter: '  ' }, name: null } },
      { search: '   ', status: '' },
    );

    expect(params).toEqual({ limit: 50, offset: 0 });
  });
});

describe('exportParams', () => {
  it('keeps sort, filters, search and status but drops paging', () => {
    const params = exportParams([{ colId: 'name', sort: 'asc' }], { category: { filter: 'Safety' } }, {
      search: 'glove',
      status: 'APPROVED',
    });

    expect(params).toEqual({ sort: 'name', category: 'Safety', search: 'glove', status: 'APPROVED' });
  });
});
