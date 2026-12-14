import './grid-setup';
import { DecimalPipe } from '@angular/common';
import {
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { AgGridAngular } from 'ag-grid-angular';
import {
  ColDef,
  GridApi,
  GridOptions,
  GridReadyEvent,
  IDatasource,
  RowClickedEvent,
} from 'ag-grid-community';
import { debounceTime, distinctUntilChanged, skip } from 'rxjs';
import { apiErrorMessage } from '../../core/api/api-error';
import { RecordsApi } from '../../core/api/records.api';
import { AuthService } from '../../core/auth/auth.service';
import { ExportService } from '../../core/exports/export.service';
import { MasterRecord, RecordStatus } from '../../core/models';
import { RECORD_STATUSES, STATUS_LABELS } from '../status';
import { buildColumnDefs, loadHiddenColumns, saveHiddenColumns } from './columns';
import { EntityConfig } from './entity-config';
import { gridTheme } from './grid-setup';
import { exportParams, toListParams } from './grid-query';

const PAGE_SIZE = 50;

/**
 * The grid page for any master entity. AG Grid's infinite row model asks for one page at a
 * time, and the API sorts, filters and pages in MySQL, so 200k rows never reach the browser.
 */
@Component({
  selector: 'app-record-list-page',
  imports: [AgGridAngular, RouterLink, DecimalPipe],
  templateUrl: './record-list-page.html',
  host: { '(document:click)': 'onDocumentClick($event)' },
})
export class RecordListPage {
  /** From the route's data. */
  readonly entity = input.required<EntityConfig>();

  private readonly api = inject(RecordsApi);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly exports = inject(ExportService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private gridApi?: GridApi<MasterRecord>;

  protected readonly theme = gridTheme;
  protected readonly statuses = RECORD_STATUSES;
  protected readonly statusLabels = STATUS_LABELS;

  protected readonly search = signal('');
  protected readonly status = signal<RecordStatus | ''>('');
  protected readonly total = signal<number | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly columnsOpen = signal(false);
  /** Hidden column ids, restored from the last visit and reset when the entity changes. */
  protected readonly hidden = linkedSignal<ReadonlySet<string>>(() =>
    loadHiddenColumns(this.entity().slug),
  );

  protected readonly canCreate = computed(() => this.auth.hasRole('ANALYST'));
  protected readonly searchPlaceholder = computed(() => {
    const e = this.entity();
    const code = e.fields.find((f) => f.name === e.codeField)?.label ?? 'code';
    return `Search ${code} or name`;
  });

  /** Built once per entity; later show/hide goes through the grid API so widths are kept. */
  protected readonly columnDefs = computed<ColDef<MasterRecord>[]>(() =>
    buildColumnDefs(
      this.entity(),
      untracked(() => this.hidden()),
    ),
  );

  protected readonly gridOptions: GridOptions<MasterRecord> = {
    rowModelType: 'infinite',
    pagination: true,
    paginationPageSize: PAGE_SIZE,
    paginationPageSizeSelector: false,
    cacheBlockSize: PAGE_SIZE,
    maxBlocksInCache: 20,
    rowClass: 'clickable-row',
    getRowId: (p) => String(p.data.id),
    defaultColDef: { resizable: true, suppressHeaderMenuButton: true },
  };

  private readonly datasource: IDatasource = {
    getRows: (params) => {
      const query = toListParams(params, { search: this.search(), status: this.status() });
      this.api.list(this.entity().path, query).subscribe({
        next: (page) => {
          this.total.set(page.total);
          this.error.set(null);
          params.successCallback(page.rows, page.total);
        },
        error: (err: unknown) => {
          this.error.set(apiErrorMessage(err));
          params.failCallback();
        },
      });
    },
  };

  constructor() {
    // Search as you type, but wait for a pause so each key press is not a request.
    toObservable(this.search)
      .pipe(skip(1), debounceTime(350), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => this.refresh());
  }

  protected onGridReady(event: GridReadyEvent<MasterRecord>): void {
    this.gridApi = event.api;
    event.api.setGridOption('datasource', this.datasource);
  }

  protected toggleableColumns(): { colId: string; headerName: string }[] {
    return this.columnDefs().map((c) => ({ colId: c.colId!, headerName: c.headerName ?? c.colId! }));
  }

  protected toggleColumn(colId: string, visible: boolean): void {
    this.gridApi?.setColumnsVisible([colId], visible);
    const next = new Set(this.hidden());
    if (visible) next.delete(colId);
    else next.add(colId);
    this.hidden.set(next);
    saveHiddenColumns(this.entity().slug, next);
  }

  protected setStatus(status: RecordStatus | ''): void {
    this.status.set(status);
    this.refresh();
  }

  /** Exports every row matching what the grid shows now: search, status, column filters, sort. */
  protected startExport(): void {
    const sortModel = (this.gridApi?.getColumnState() ?? [])
      .filter((c) => c.sort)
      .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
      .map((c) => ({ colId: c.colId, sort: c.sort as 'asc' | 'desc' }));
    const filters = exportParams(sortModel, this.gridApi?.getFilterModel() ?? {}, {
      search: this.search(),
      status: this.status(),
    });
    this.exports.start(this.entity().path, filters);
  }

  protected refresh(): void {
    this.gridApi?.purgeInfiniteCache();
  }

  protected open(event: RowClickedEvent<MasterRecord>): void {
    if (event.data) void this.router.navigate(['/', this.entity().path, event.data.id]);
  }

  protected onDocumentClick(event: MouseEvent): void {
    const target = event.target as Element | null;
    if (this.columnsOpen() && !target?.closest('.columns-anchor')) this.columnsOpen.set(false);
  }

  protected onSearchInput(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }
}
