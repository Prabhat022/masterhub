import { ICellRendererParams } from 'ag-grid-community';
import { PRODUCTS } from '../../features/products/products.config';
import { buildColumnDefs, loadHiddenColumns, saveHiddenColumns } from './columns';

describe('buildColumnDefs', () => {
  it('uses API field names as column ids and adds the record columns', () => {
    const cols = buildColumnDefs(PRODUCTS, new Set(['category']));

    expect(cols.map((c) => c.colId)).toEqual([
      'sku', 'name', 'category', 'uom', 'unitPrice', 'status', 'createdByName', 'updatedAt', 'version',
    ]);
    expect(cols.find((c) => c.colId === 'category')!.hide).toBe(true);
    expect(cols.find((c) => c.colId === 'updatedAt')!.sort).toBe('desc');
    expect(cols.find((c) => c.colId === 'sku')!.filterParams).toMatchObject({ filterOptions: ['contains'] });
  });

  it('shows status as a text pill, never as parsed HTML', () => {
    const status = buildColumnDefs(PRODUCTS, new Set()).find((c) => c.colId === 'status')!;
    const render = status.cellRenderer as (p: Partial<ICellRendererParams>) => HTMLElement;

    const pill = render({ value: 'APPROVED' });
    expect(pill.className).toBe('badge badge-approved');
    expect(pill.textContent).toBe('Approved');
    expect(render({ value: '<img src=x onerror=alert(1)>' }).querySelector('img')).toBeNull();
  });
});

describe('hidden columns', () => {
  beforeEach(() => localStorage.clear());

  it('hides the version column until the user changes it', () => {
    expect([...loadHiddenColumns('product')]).toEqual(['version']);
  });

  it('remembers the choice per grid', () => {
    saveHiddenColumns('product', new Set(['category', 'uom']));
    expect([...loadHiddenColumns('product')]).toEqual(['category', 'uom']);
    expect([...loadHiddenColumns('vendor')]).toEqual(['version']);
  });

  it('survives a damaged saved value', () => {
    localStorage.setItem('masterhub.hiddenColumns.product', '{not json');
    expect([...loadHiddenColumns('product')]).toEqual(['version']);
    localStorage.setItem('masterhub.hiddenColumns.product', '{"a":1}');
    expect([...loadHiddenColumns('product')]).toEqual([]);
  });
});
