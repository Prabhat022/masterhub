import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Approval, ApprovalStatus, Page } from '../models';

export type ApprovalFilter = ApprovalStatus | 'ALL';

@Injectable({ providedIn: 'root' })
export class ApprovalsApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/approvals`;

  list(options: {
    status: ApprovalFilter;
    mine: boolean;
    limit: number;
    offset: number;
  }): Observable<Page<Approval>> {
    return this.http.get<Page<Approval>>(this.base, {
      params: {
        status: options.status,
        mine: String(options.mine),
        limit: options.limit,
        offset: options.offset,
      },
    });
  }

  approve(id: number, comment?: string): Observable<Approval> {
    return this.http.post<Approval>(`${this.base}/${id}/approve`, comment ? { comment } : {});
  }

  reject(id: number, comment: string): Observable<Approval> {
    return this.http.post<Approval>(`${this.base}/${id}/reject`, { comment });
  }
}
