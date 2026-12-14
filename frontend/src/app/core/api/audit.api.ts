import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuditEntry } from '../models';

@Injectable({ providedIn: 'root' })
export class AuditApi {
  private readonly http = inject(HttpClient);

  /** entity is the slug: 'product' or 'vendor'. */
  list(entity: string, id: number): Observable<AuditEntry[]> {
    return this.http.get<AuditEntry[]>(`${environment.apiUrl}/audit`, {
      params: { entity, id },
    });
  }
}
