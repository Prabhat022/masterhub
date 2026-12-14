-- The grids sort by "last updated" by default.
CREATE INDEX ix_products_updated_at ON products (updated_at);
CREATE INDEX ix_vendors_updated_at ON vendors (updated_at);
