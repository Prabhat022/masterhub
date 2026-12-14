import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ExportJob } from '../models';
import { QueryParams } from './records.api';

@Injectable({ providedIn: 'root' })
export class ExportsApi {
  private readonly http = inject(HttpClient);

  /** Starts a server-side export of every row matching the grid's filters. */
  start(entityPath: string, filters: QueryParams): Observable<ExportJob> {
    return this.http.post<ExportJob>(`${environment.apiUrl}/exports/${entityPath}`, { filters });
  }

  get(id: string): Observable<ExportJob> {
    return this.http.get<ExportJob>(`${environment.apiUrl}/exports/${id}`);
  }

  /** The signed download link of a finished job. Opened as a plain link, so no header needed. */
  fileUrl(job: ExportJob): string {
    return `${environment.apiUrl}${job.downloadPath ?? ''}`;
  }
}
