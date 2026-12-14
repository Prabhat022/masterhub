import { AuditEntry } from '../../core/models';
import { PRODUCTS } from '../products/products.config';
import { describeAudit } from './audit-describe';

function entry(overrides: Partial<AuditEntry>): AuditEntry {
  return {
    id: 1,
    action: 'UPDATE',
    actor: { id: 7, name: 'Demo Analyst' },
    before: null,
    after: null,
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('describeAudit', () => {
  it('shows edits as "old -> new" with field labels, status change last', () => {
    const view = describeAudit(
      PRODUCTS,
      entry({
        before: { status: 'APPROVED', unitPrice: 12.5 },
        after: { status: 'DRAFT', unitPrice: 13 },
      }),
    );

    expect(view.title).toBe('Edited');
    expect(view.changes.map((c) => c.label)).toEqual(['Unit price', 'Status']);
    expect(view.changes[1]).toEqual({ label: 'Status', from: 'Approved', to: 'Draft' });
  });

  it('shows the starting values of a new record', () => {
    const view = describeAudit(
      PRODUCTS,
      entry({ action: 'CREATE', after: { sku: 'BOLT-1', name: 'Bolt', category: 'Hardware', uom: 'EA', unitPrice: 10, status: 'DRAFT' } }),
    );

    expect(view.title).toBe('Created');
    expect(view.values[0]).toEqual({ label: 'SKU', value: 'BOLT-1' });
    expect(view.changes).toEqual([]);
  });

  it('shows the values of a record imported from Excel', () => {
    const view = describeAudit(
      PRODUCTS,
      entry({ action: 'IMPORT', after: { sku: 'GLOVE-1', name: 'Gloves', category: 'Safety', uom: 'BOX', unitPrice: 12.4, status: 'DRAFT' } }),
    );

    expect(view.title).toBe('Imported from Excel');
    expect(view.values.map((v) => v.value)).toEqual(['GLOVE-1', 'Gloves', 'Safety', 'BOX', '12.40']);
  });

  it('keeps the reviewer comment of a rejection', () => {
    const view = describeAudit(
      PRODUCTS,
      entry({ action: 'REJECT', after: { status: 'REJECTED', comment: 'Price is wrong' } }),
    );

    expect(view.title).toBe('Rejected');
    expect(view.comment).toBe('Price is wrong');
  });
});
