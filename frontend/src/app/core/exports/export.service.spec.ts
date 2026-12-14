import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ExportJob } from '../models';
import { ToastService } from '../toast/toast.service';
import { ExportService } from './export.service';

const ID = '3f0c8a52-6c1e-4d7b-9a51-0f2b7d1c9e44';

function job(overrides: Partial<ExportJob> = {}): ExportJob {
  return {
    id: ID,
    entityType: 'PRODUCT',
    status: 'QUEUED',
    totalRows: null,
    rowsWritten: 0,
    error: null,
    createdAt: '2026-01-01T00:00:00Z',
    finishedAt: null,
    ...overrides,
  };
}

describe('ExportService', () => {
  let service: ExportService;
  let backend: HttpTestingController;
  let toast: ToastService;
  let click: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ExportService);
    backend = TestBed.inject(HttpTestingController);
    toast = TestBed.inject(ToastService);
    click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });

  afterEach(() => {
    backend.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function start(): void {
    service.start('products', { search: 'bolt' });
    const req = backend.expectOne('/api/exports/products');
    expect(req.request.body).toEqual({ filters: { search: 'bolt' } });
    req.flush(job());
  }

  function poll(next: ExportJob): void {
    vi.advanceTimersByTime(1000);
    backend.expectOne(`/api/exports/${ID}`).flush(next);
  }

  it('follows the job, shows progress and downloads the file when it is done', () => {
    start();
    expect(service.busy()).toBe(true);
    expect(service.progressText()).toBe('Starting export…');

    poll(job({ status: 'RUNNING', totalRows: 200, rowsWritten: 90 }));
    expect(service.progressText()).toBe('Exporting 45%');

    const success = vi.spyOn(toast, 'success');
    poll(
      job({
        status: 'DONE',
        totalRows: 200,
        rowsWritten: 200,
        fileName: 'products-2026-01-01.xlsx',
        downloadPath: `/exports/${ID}/file?token=t`,
      }),
    );

    expect(service.busy()).toBe(false);
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.contexts[0] as HTMLAnchorElement).getAttribute('href')).toBe(
      `/api/exports/${ID}/file?token=t`,
    );
    expect(success).toHaveBeenCalledWith('Export ready: 200 rows in products-2026-01-01.xlsx.');

    vi.advanceTimersByTime(5000); // polling has stopped
    backend.expectNone(`/api/exports/${ID}`);
  });

  it('tells the user when the export fails', () => {
    const error = vi.spyOn(toast, 'error');
    start();
    poll(job({ status: 'FAILED', error: 'The export failed. Please try again.' }));

    expect(error).toHaveBeenCalledWith('The export failed. Please try again.');
    expect(click).not.toHaveBeenCalled();
    expect(service.busy()).toBe(false);
  });

  it('starts only one export at a time', () => {
    start();
    service.start('products', {});
    backend.expectNone('/api/exports/products');
  });

  it('shows the API message when the export cannot start', () => {
    const error = vi.spyOn(toast, 'error');
    service.start('products', {});
    backend
      .expectOne('/api/exports/products')
      .flush({ message: 'You already have an export running.' }, { status: 409, statusText: 'Conflict' });

    expect(error).toHaveBeenCalledWith('You already have an export running.');
    expect(service.busy()).toBe(false);
  });
});
