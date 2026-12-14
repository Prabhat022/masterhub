import { EntityType } from '../../core/models';

/**
 * Describes one field of a master entity. The grid columns, the form controls and their
 * validators are all built from this, mirroring the backend's entity definitions.
 */
export interface FieldConfig {
  name: string;
  label: string;
  kind: 'text' | 'email' | 'number' | 'select';
  required?: boolean;
  /** Set on create, read-only afterwards (e.g. SKU). */
  immutable?: boolean;
  /** Empty means "no value" and is sent as null. */
  nullable?: boolean;
  uppercase?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
  patternMessage?: string;
  min?: number;
  max?: number;
  /** Max decimal places for numbers. */
  decimals?: number;
  options?: readonly string[];
  placeholder?: string;
  hint?: string;
  grid?: {
    width?: number;
    /** Column filter: 'contains' for text search, 'equals' for exact codes. Omit for none. */
    filter?: 'contains' | 'equals';
    sortable?: boolean;
    hide?: boolean;
  };
}

export interface EntityConfig {
  entityType: EntityType;
  /** Used by /audit?entity=... */
  slug: 'product' | 'vendor';
  /** URL segment for both the API and the app routes. */
  path: string;
  label: string;
  plural: string;
  codeField: string;
  nameField: string;
  fields: readonly FieldConfig[];
}

export const ENTITY_PATHS: Record<EntityType, string> = {
  PRODUCT: 'products',
  VENDOR: 'vendors',
};

export const ENTITY_LABELS: Record<EntityType, string> = {
  PRODUCT: 'Product',
  VENDOR: 'Vendor',
};
