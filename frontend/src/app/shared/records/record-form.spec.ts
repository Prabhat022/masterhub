import { MasterRecord } from '../../core/models';
import { PRODUCTS } from '../../features/products/products.config';
import { VENDORS } from '../../features/vendors/vendors.config';
import { buildRecordForm, errorText, formValuesOf, toPayload } from './record-form';

const field = (name: string) => PRODUCTS.fields.find((f) => f.name === name)!;

function product(overrides: Partial<MasterRecord> = {}): MasterRecord {
  return {
    id: 5,
    sku: 'BOLT-001',
    name: 'Hex bolt M8',
    category: 'Hardware',
    uom: 'EA',
    unitPrice: 12.5,
    status: 'DRAFT',
    version: 2,
    createdBy: 7,
    updatedBy: null,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('buildRecordForm', () => {
  it('applies the same limits as the API', () => {
    const form = buildRecordForm(PRODUCTS);
    form.setValue({ sku: 'a b', name: 'X', category: 'Hardware', uom: 'EA', unitPrice: 1.234 });

    expect(errorText(field('sku'), form.controls['sku']!.errors)).toBe('3-40 letters, digits or dashes');
    expect(errorText(field('name'), form.controls['name']!.errors)).toBe('At least 2 characters');
    expect(errorText(field('unitPrice'), form.controls['unitPrice']!.errors)).toBe('At most 2 decimal places');
    expect(form.controls['category']!.valid).toBe(true);
  });

  it('marks required fields', () => {
    const form = buildRecordForm(PRODUCTS);
    expect(errorText(field('sku'), form.controls['sku']!.errors)).toBe('Required');
    expect(form.valid).toBe(false);
  });
});

describe('toPayload', () => {
  it('on create: trims, uppercases codes and skips empty optional fields', () => {
    const payload = toPayload(VENDORS, {
      code: ' acme-1 ',
      name: ' Acme Ltd ',
      email: '',
      phone: null,
      country: 'in',
      city: ' Pune ',
    });

    expect(payload).toEqual({ code: 'ACME-1', name: 'Acme Ltd', country: 'IN', city: 'Pune' });
  });

  it('on edit: sends only changed fields and never the immutable code', () => {
    const original = product();
    const values = { ...formValuesOf(PRODUCTS, original), sku: 'CHANGED', unitPrice: 13 };

    expect(toPayload(PRODUCTS, values, original)).toEqual({ unitPrice: 13 });
  });

  it('on edit: clearing an optional field sends null so the API clears it', () => {
    const original: MasterRecord = { ...product(), code: 'ACME-1', email: 'a@example.com', country: 'IN' };
    const values = { ...formValuesOf(VENDORS, original), email: '' };

    expect(toPayload(VENDORS, values, original)).toEqual({ email: null });
  });

  it('shows the API message for a field when there is one', () => {
    expect(errorText(field('sku'), { server: 'Product BOLT-001 already exists' })).toBe(
      'Product BOLT-001 already exists',
    );
  });
});
