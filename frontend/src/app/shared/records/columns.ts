import { ColDef, ICellRendererParams } from 'ag-grid-community';
import { MasterRecord, RecordStatus } from '../../core/models';
import { formatAmount, formatDateTime } from '../format';
import { STATUS_LABELS } from '../status';
import { EntityConfig } from './entity-config';

/** Status pill. Built as an element (not an HTML string), so nothing is parsed as markup. */
function statusCell(params: ICellRendererParams<MasterRecord, RecordStatus>): HTMLElement | string {
  if (!params.value) return '';
  const pill = document.createElement('span');
  pill.className = `badge badge-${params.value.toLowerCase()}`;
  pill.textContent = STATUS_LABELS[params.value] ?? params.value;
  return pill;
}

/**
 * Grid columns for an entity: its own fields, then status / created by / last updated.
 * colId = API field name, so sort and filter models map straight to query params.
 */
export function buildColumnDefs(entity: EntityConfig, hidden: ReadonlySet<string>): ColDef<MasterRecord>[] {
  const fieldColumns: ColDef<MasterRecord>[] = entity.fields.map((f) => ({
    colId: f.name,
    field: f.name,
    headerName: f.label,
    width: f.grid?.width ?? 150,
    sortable: f.grid?.sortable !== false,
    hide: hidden.has(f.name),
    filter: f.grid?.filter ? 'agTextColumnFilter' : false,
    filterParams: f.grid?.filter
      ? { filterOptions: [f.grid.filter], maxNumConditions: 1, debounceMs: 400, buttons: ['reset'] }
      : undefined,
    ...(f.kind === 'number'
      ? { type: 'rightAligned', valueFormatter: (p: { value: unknown }) => formatAmount(p.value) }
      : {}),
  }));

  return [
    ...fieldColumns,
    {
      colId: 'status',
      field: 'status',
      headerName: 'Status',
      width: 130,
      filter: false,
      hide: hidden.has('status'),
      cellRenderer: statusCell,
    },
    {
      colId: 'createdByName',
      field: 'createdByName',
      headerName: 'Created by',
      width: 150,
      sortable: false,
      filter: false,
      hide: hidden.has('createdByName'),
    },
    {
      colId: 'updatedAt',
      field: 'updatedAt',
      headerName: 'Last updated',
      width: 180,
      filter: false,
      sort: 'desc',
      hide: hidden.has('updatedAt'),
      valueFormatter: (p) => formatDateTime(p.value),
    },
    {
      colId: 'version',
      field: 'version',
      headerName: 'Version',
      width: 100,
      filter: false,
      sortable: false,
      hide: hidden.has('version'),
    },
  ];
}

const STORAGE_PREFIX = 'masterhub.hiddenColumns.';
const DEFAULT_HIDDEN = ['version'];

/** Columns the user hid on this grid last time (version is hidden until switched on). */
export function loadHiddenColumns(slug: string): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + slug);
    const saved: unknown = raw === null ? DEFAULT_HIDDEN : JSON.parse(raw);
    return new Set(Array.isArray(saved) ? saved.filter((v): v is string => typeof v === 'string') : []);
  } catch {
    return new Set(DEFAULT_HIDDEN);
  }
}

export function saveHiddenColumns(slug: string, hidden: ReadonlySet<string>): void {
  localStorage.setItem(STORAGE_PREFIX + slug, JSON.stringify([...hidden]));
}
