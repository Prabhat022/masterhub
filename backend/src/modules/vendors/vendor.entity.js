const { defineEntity } = require('../records/define-entity');

const CODE_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,39}$/;

module.exports = defineEntity({
  entityType: 'VENDOR',
  table: 'vendors',
  label: 'Vendor',
  codeField: 'code',
  nameField: 'name',
  searchFields: ['code', 'name'],
  fields: {
    code: {
      column: 'code',
      label: 'Code',
      example: 'ACME-001',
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
      example: 'Acme Supplies Ltd',
      hint: 'Required. 2-200 characters.',
      sortable: true,
      filter: 'contains',
      rule: { required: true, minLength: 2, maxLength: 200 },
    },
    email: {
      column: 'email',
      label: 'Email',
      example: 'orders@acme.example.com',
      hint: 'Optional. A valid email address.',
      sortable: true,
      rule: { nullable: true, email: true, maxLength: 190 },
    },
    phone: {
      column: 'phone',
      label: 'Phone',
      example: '+91 20 5555 0100',
      hint: 'Optional. 6-30 digits, spaces, dashes or brackets.',
      rule: {
        nullable: true,
        pattern: /^\+?[0-9 ()-]{6,30}$/,
        patternMessage: 'must be 6-30 digits, spaces, dashes or brackets',
      },
    },
    country: {
      column: 'country',
      label: 'Country',
      example: 'IN',
      hint: 'Required. 2-letter country code, e.g. IN, US, DE.',
      sortable: true,
      filter: 'exact',
      rule: {
        required: true,
        uppercase: true,
        pattern: /^[A-Z]{2}$/,
        patternMessage: 'must be a 2-letter country code, e.g. IN',
      },
    },
    city: {
      column: 'city',
      label: 'City',
      example: 'Pune',
      hint: 'Optional. Up to 80 characters.',
      sortable: true,
      filter: 'contains',
      rule: { nullable: true, maxLength: 80 },
    },
  },
});
