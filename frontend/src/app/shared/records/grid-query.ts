import { QueryParams } from '../../core/api/records.api';

/** The parts of AG Grid's infinite-row-model request we use. */
export interface GridRequest {
  startRow: number;
  endRow: number;
  sortModel: readonly { colId: string; sort: 'asc' | 'desc' }[];
  filterModel: Record<string, { filter?: unknown } | null | undefined> | null;
}

/**
 * Turns an AG Grid block request into API query params:
 *   rows 100-150, sort price desc, filter name "bolt"
 *   -> { limit: 50, offset: 100, sort: '-unitPrice', name: 'bolt' }
 * The column ids are the API field names, so no mapping table is needed.
 */
export function toListParams(
  req: GridRequest,
  extra: { search?: string; status?: string } = {},
): QueryParams {
  const params: QueryParams = { limit: req.endRow - req.startRow, offset: req.startRow };

  if (req.sortModel.length > 0) {
    params['sort'] = req.sortModel.map((s) => `${s.sort === 'desc' ? '-' : ''}${s.colId}`).join(',');
  }

  for (const [colId, model] of Object.entries(req.filterModel ?? {})) {
    const value = model?.filter;
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      params[colId] = String(value).trim();
    }
  }

  const search = extra.search?.trim();
  if (search) params['search'] = search;
  if (extra.status) params['status'] = extra.status;

  return params;
}

/** The grid's current sort, column filters, search and status, without paging: what to export. */
export function exportParams(
  sortModel: GridRequest['sortModel'],
  filterModel: GridRequest['filterModel'],
  extra: { search?: string; status?: string } = {},
): QueryParams {
  const params = toListParams({ startRow: 0, endRow: 0, sortModel, filterModel }, extra);
  delete params['limit'];
  delete params['offset'];
  return params;
}
