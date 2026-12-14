import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiErrorMessage, apiFieldErrors, isStatus } from './api-error';
import { ApprovalsApi } from './approvals.api';
import { AuditApi } from './audit.api';
import { ExportsApi } from './exports.api';
import { ImportsApi } from './imports.api';
import { NotificationsApi } from './notifications.api';
import { RecordsApi } from './records.api';

describe('API clients', () => {
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('records: list with grid params, edit and submit', () => {
    const api = TestBed.inject(RecordsApi);
    api.list('products', { limit: 50, offset: 100, sort: '-unitPrice' }).subscribe();
    api.update('vendors', 3, { version: 2, city: 'Pune' }).subscribe();
    api.submit('products', 5).subscribe();

    const list = backend.expectOne((r) => r.url === '/api/products');
    expect(list.request.params.toString()).toBe('limit=50&offset=100&sort=-unitPrice');
    const edit = backend.expectOne('/api/vendors/3');
    expect(edit.request.method).toBe('PATCH');
    const submit = backend.expectOne('/api/products/5/submit');
    expect(submit.request.method).toBe('POST');
    [list, edit, submit].forEach((r) => r.flush({}));
  });

  it('approvals: only sends a comment when there is one', () => {
    const api = TestBed.inject(ApprovalsApi);
    api.approve(3).subscribe();
    api.reject(4, 'Price is wrong').subscribe();
    api.list({ status: 'PENDING', mine: true, limit: 20, offset: 0 }).subscribe();

    const approve = backend.expectOne('/api/approvals/3/approve');
    expect(approve.request.body).toEqual({});
    const reject = backend.expectOne('/api/approvals/4/reject');
    expect(reject.request.body).toEqual({ comment: 'Price is wrong' });
    const list = backend.expectOne((r) => r.url === '/api/approvals');
    expect(list.request.params.get('mine')).toBe('true');
    [approve, reject, list].forEach((r) => r.flush({}));
  });

  it('imports: sends the file as the raw body', () => {
    const api = TestBed.inject(ImportsApi);
    const file = new Blob(['xlsx']);
    api.check('products', file).subscribe();
    api.template('vendors').subscribe();

    const check = backend.expectOne('/api/imports/products/check');
    expect(check.request.body).toBe(file);
    expect(check.request.headers.get('Content-Type')).toBe('application/octet-stream');
    const template = backend.expectOne('/api/imports/vendors/template');
    expect(template.request.responseType).toBe('blob');
    check.flush({});
    template.flush(new Blob());
  });

  it('records: get and create', () => {
    const api = TestBed.inject(RecordsApi);
    api.get('products', 5).subscribe();
    api.create('vendors', { code: 'ACME-1' }).subscribe();

    const get = backend.expectOne('/api/products/5');
    const create = backend.expectOne('/api/vendors');
    expect(create.request.method).toBe('POST');
    [get, create].forEach((r) => r.flush({}));
  });

  it('audit and notifications', () => {
    TestBed.inject(AuditApi).list('product', 5).subscribe();
    const notifications = TestBed.inject(NotificationsApi);
    notifications.list().subscribe();
    notifications.markRead(9).subscribe();
    notifications.markAllRead().subscribe();

    const audit = backend.expectOne((r) => r.url === '/api/audit');
    expect(audit.request.params.toString()).toBe('entity=product&id=5');
    const list = backend.expectOne('/api/notifications');
    const one = backend.expectOne('/api/notifications/9/read');
    const all = backend.expectOne('/api/notifications/read-all');
    expect([one.request.method, all.request.method]).toEqual(['PATCH', 'PATCH']);
    [audit, list, one, all].forEach((r) => r.flush({}));
  });

  it('imports: commit posts the same file to the import route', () => {
    const file = new Blob(['xlsx']);
    TestBed.inject(ImportsApi).commit('products', file).subscribe();
    const commit = backend.expectOne('/api/imports/products');
    expect(commit.request.body).toBe(file);
    commit.flush({});
  });

  it('exports: builds the download link from the signed path', () => {
    const api = TestBed.inject(ExportsApi);
    expect(api.fileUrl({ downloadPath: '/exports/abc/file?token=t' } as never)).toBe('/api/exports/abc/file?token=t');
  });
});

describe('api-error', () => {
  const error = (status: number, body: unknown) => new HttpErrorResponse({ status, error: body });

  it('uses the API message, or a clear fallback', () => {
    expect(apiErrorMessage(error(409, { message: 'SKU already exists' }))).toBe('SKU already exists');
    expect(apiErrorMessage(error(500, 'text body'))).toBe('Something went wrong. Please try again.');
    expect(apiErrorMessage(error(0, null))).toBe('Cannot reach the server. Is the API running?');
    expect(apiErrorMessage(new Error('x'), 'Fallback')).toBe('Fallback');
  });

  it('reads field errors and statuses', () => {
    expect(apiFieldErrors(error(400, { message: 'Validation failed', details: { sku: 'is required' } }))).toEqual({
      sku: 'is required',
    });
    expect(apiFieldErrors(error(500, null))).toEqual({});
    expect(isStatus(error(404, null), 404)).toBe(true);
    expect(isStatus(new Error('x'), 404)).toBe(false);
  });
});
