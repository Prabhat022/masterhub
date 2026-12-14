import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MasterRecord, Page } from '../models';

export type QueryParams = Record<string, string | number>;

/** Products and vendors share the same API shape, so one client serves both. */
@Injectable({ providedIn: 'root' })
export class RecordsApi {
  private readonly http = inject(HttpClient);

  private url(path: string, ...parts: (string | number)[]): string {
    return [environment.apiUrl, path, ...parts].join('/');
  }

  list(path: string, params: QueryParams): Observable<Page<MasterRecord>> {
    return this.http.get<Page<MasterRecord>>(this.url(path), { params });
  }

  get(path: string, id: number): Observable<MasterRecord> {
    return this.http.get<MasterRecord>(this.url(path, id));
  }

  create(path: string, body: Record<string, unknown>): Observable<MasterRecord> {
    return this.http.post<MasterRecord>(this.url(path), body);
  }

  update(path: string, id: number, body: Record<string, unknown>): Observable<MasterRecord> {
    return this.http.patch<MasterRecord>(this.url(path, id), body);
  }

  submit(path: string, id: number): Observable<MasterRecord> {
    return this.http.post<MasterRecord>(this.url(path, id, 'submit'), {});
  }
}
