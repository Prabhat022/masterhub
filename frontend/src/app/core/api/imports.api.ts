import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ImportReport } from '../models';

// The file goes as the raw request body; the API reads it with express.raw.
const AS_FILE = { headers: new HttpHeaders({ 'Content-Type': 'application/octet-stream' }) };

@Injectable({ providedIn: 'root' })
export class ImportsApi {
  private readonly http = inject(HttpClient);

  private url(entityPath: string, ...parts: string[]): string {
    return [environment.apiUrl, 'imports', entityPath, ...parts].join('/');
  }

  /** Dry run: every problem by row, nothing saved. */
  check(entityPath: string, file: Blob): Observable<ImportReport> {
    return this.http.post<ImportReport>(this.url(entityPath, 'check'), file, AS_FILE);
  }

  /** Imports every row as a draft, or nothing (422 with the report) if any row has a problem. */
  commit(entityPath: string, file: Blob): Observable<ImportReport> {
    return this.http.post<ImportReport>(this.url(entityPath), file, AS_FILE);
  }

  template(entityPath: string): Observable<Blob> {
    return this.http.get(this.url(entityPath, 'template'), { responseType: 'blob' });
  }
}
