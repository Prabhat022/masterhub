/**
 * Turns a short entity description (products, vendors, ...) into everything the generic
 * record engine needs: validation rules, sortable columns and filters.
 *
 * Adding a new master entity = one definition file + one migration.
 *
 * Each field: {
 *   column,            MySQL column name
 *   label,             column header in Excel exports, imports and templates
 *   example, hint      example value and rule text for the import template
 *   rule,              validation rule (see utils/validate.js)
 *   immutable,         cannot be changed after create (e.g. SKU)
 *   sortable,          allowed in ?sort=
 *   filter,            'exact' (?field=a,b) or 'contains' (?field=text)
 *   toApi,             converts the DB value for the API (e.g. DECIMAL string -> Number)
 * }
 */

// Columns every record table has. Sorting by these is always allowed.
const SYSTEM_SORT_COLUMNS = Object.freeze({
  id: 'id',
  status: 'status',
  createdAt: 'created_at',
  updatedAt: 'updated_at',
});

function defineEntity(def) {
  const createRules = {};
  // The client sends back the version it loaded, so a stale edit is refused (optimistic locking).
  const updateRules = { version: { required: true, type: 'integer', min: 1 } };
  const sortColumns = { ...SYSTEM_SORT_COLUMNS };
  const filters = { status: { column: 'status', mode: 'exact' } };

  for (const [name, field] of Object.entries(def.fields)) {
    createRules[name] = field.rule;
    if (!field.immutable) updateRules[name] = { ...field.rule, required: false };
    if (field.sortable) sortColumns[name] = field.column;
    if (field.filter) filters[name] = { column: field.column, mode: field.filter };
  }

  return Object.freeze({
    ...def,
    slug: def.entityType.toLowerCase(),
    // URL segment: /api/products, /api/exports/products, /api/imports/products
    path: def.path ?? def.table,
    createRules,
    updateRules,
    sortColumns,
    filters,
    searchColumns: def.searchFields.map((name) => def.fields[name].column),
    codeColumn: def.fields[def.codeField].column,
    nameColumn: def.fields[def.nameField].column,
  });
}

module.exports = { defineEntity };
