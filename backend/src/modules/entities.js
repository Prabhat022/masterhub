// Every master entity that goes through the approval workflow.
const products = require('./products/product.entity');
const vendors = require('./vendors/vendor.entity');

const ENTITIES = Object.freeze([products, vendors]);

function entityByType(entityType) {
  const def = ENTITIES.find((e) => e.entityType === entityType);
  if (!def) throw new Error(`Unknown entity type: ${entityType}`);
  return def;
}

/** 'product' -> products definition, or null. Used by ?entity= query params. */
function entityBySlug(slug) {
  return ENTITIES.find((e) => e.slug === String(slug).toLowerCase()) ?? null;
}

/** 'products' -> products definition, or null. Used by /exports/:entity and /imports/:entity. */
function entityByPath(path) {
  return ENTITIES.find((e) => e.path === path) ?? null;
}

module.exports = { ENTITIES, products, vendors, entityByType, entityBySlug, entityByPath };
