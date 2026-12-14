const { defineEntity } = require('../records/define-entity');

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,39}$/;
const UOMS = ['EA', 'BOX', 'PACK', 'KG', 'G', 'L', 'ML', 'M'];

module.exports = defineEntity({
  entityType: 'PRODUCT',
  table: 'products',
  label: 'Product',
  codeField: 'sku',
  nameField: 'name',
  searchFields: ['sku', 'name'],
  fields: {
    sku: {
      column: 'sku',
      label: 'SKU',
      example: 'BOLT-M8-040',
      hint: 'Required. 3-40 letters, digits or dashes. Must not exist yet.',
      immutable: true,
      sortable: true,
      filter: 'contains',
      rule: {
        required: true,
        uppercase: true,
        pattern: CODE_PATTERN,
        patternMessage: 'must be 3-40 letters, digits or dashes',
      },
    },
    name: {
      column: 'name',
      label: 'Name',
      example: 'Hex bolt M8 x 40',
      hint: 'Required. 2-200 characters.',
      sortable: true,
      filter: 'contains',
      rule: { required: true, minLength: 2, maxLength: 200 },
    },
    category: {
      column: 'category',
      label: 'Category',
      example: 'Hardware',
      hint: 'Required. 2-80 characters.',
      sortable: true,
      filter: 'exact',
      rule: { required: true, minLength: 2, maxLength: 80 },
    },
    uom: {
      column: 'uom',
      label: 'Unit',
      example: 'BOX',
      hint: `Required. One of ${UOMS.join(', ')}.`,
      sortable: true,
      filter: 'exact',
      rule: { required: true, uppercase: true, oneOf: UOMS },
    },
    unitPrice: {
      column: 'unit_price',
      label: 'Unit price',
      example: 12.5,
      hint: 'Required. A number from 0, at most 2 decimals.',
      sortable: true,
      toApi: Number, // mysql2 returns DECIMAL as a string
      rule: { required: true, type: 'number', min: 0, max: 9999999999.99, decimals: 2 },
    },
  },
});

module.exports.UOMS = UOMS;
