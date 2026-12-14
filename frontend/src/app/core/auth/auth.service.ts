import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginResult, Role, User } from '../models';

export const TOKEN_KEY = 'masterhub.token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly currentUser = signal<User | null>(null);
  readonly user = this.currentUser.asReadonly();
  readonly isLoggedIn = computed(() => this.currentUser() !== null);

  token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  hasRole(...roles: Role[]): boolean {
    const user = this.currentUser();
    return user !== null && roles.includes(user.role);
  }

  login(email: string, password: string): Observable<User> {
    return this.http
      .post<LoginResult>(`${environment.apiUrl}/auth/login`, { email, password })
      .pipe(
        tap((result) => {
          localStorage.setItem(TOKEN_KEY, result.accessToken);
          this.currentUser.set(result.user);
        }),
        map((result) => result.user),
      );
  }

  /**
   * Runs once on app start. If a token was saved, load the user it belongs to.
   * A bad or expired token is dropped and the user simply sees the login page.
   */
  restoreSession(): Observable<unknown> {
    if (!this.token()) return of(null);
    return this.http.get<User>(`${environment.apiUrl}/auth/me`).pipe(
      tap((user) => this.currentUser.set(user)),
      catchError(() => {
        this.clear();
        return of(null);
      }),
    );
  }

  logout(redirect = true): void {
    this.clear();
    if (redirect) void this.router.navigate(['/login']);
  }

  private clear(): void {
    localStorage.removeItem(TOKEN_KEY);
    this.currentUser.set(null);
  }
}
