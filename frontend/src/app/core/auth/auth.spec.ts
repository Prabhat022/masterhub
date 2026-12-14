import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { User } from '../models';
import { authGuard, roleGuard } from './auth.guard';
import { authInterceptor } from './auth.interceptor';
import { AuthService, TOKEN_KEY } from './auth.service';

const reviewer: User = {
  id: 8,
  email: 'reviewer@example.com',
  fullName: 'Demo Reviewer',
  role: 'REVIEWER',
  isActive: true,
  createdAt: '2026-01-01T00:00:00Z',
};

describe('auth', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  afterEach(() => backend.verify());

  function signIn(user: User = reviewer): void {
    auth.login(user.email, 'secret').subscribe();
    backend.expectOne('/api/auth/login').flush({ accessToken: 'token-123', user });
  }

  describe('login', () => {
    it('keeps the token and the user', () => {
      signIn();
      expect(localStorage.getItem(TOKEN_KEY)).toBe('token-123');
      expect(auth.user()?.fullName).toBe('Demo Reviewer');
      expect(auth.hasRole('REVIEWER')).toBe(true);
      expect(auth.hasRole('ANALYST')).toBe(false);
    });
  });

  describe('restoreSession', () => {
    it('loads the user of a saved token', () => {
      localStorage.setItem(TOKEN_KEY, 'saved');
      auth.restoreSession().subscribe();
      backend.expectOne('/api/auth/me').flush(reviewer);
      expect(auth.user()?.email).toBe('reviewer@example.com');
    });

    it('drops a token the API no longer accepts', () => {
      localStorage.setItem(TOKEN_KEY, 'old');
      auth.restoreSession().subscribe();
      backend.expectOne('/api/auth/me').flush({}, { status: 401, statusText: 'Unauthorized' });
      expect(auth.isLoggedIn()).toBe(false);
      expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    });

    it('does nothing without a token', () => {
      auth.restoreSession().subscribe();
      backend.expectNone('/api/auth/me');
    });
  });

  describe('logout', () => {
    it('forgets the user and goes to login', () => {
      signIn();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
      auth.logout();
      expect(auth.isLoggedIn()).toBe(false);
      expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
      expect(navigate).toHaveBeenCalledWith(['/login']);
    });
  });

  describe('authInterceptor', () => {
    it('adds the bearer token to API calls', () => {
      localStorage.setItem(TOKEN_KEY, 'abc');
      http.get('/api/products').subscribe();
      const req = backend.expectOne('/api/products');
      expect(req.request.headers.get('Authorization')).toBe('Bearer abc');
      req.flush({});
    });

    it('never sends the token to another host', () => {
      localStorage.setItem(TOKEN_KEY, 'abc');
      http.get('https://example.com/data').subscribe();
      const req = backend.expectOne('https://example.com/data');
      expect(req.request.headers.has('Authorization')).toBe(false);
      req.flush({});
    });

    it('signs out and goes to login when the token has expired', () => {
      signIn();
      const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

      http.get('/api/products').subscribe({ error: () => undefined });
      backend
        .expectOne('/api/products')
        .flush({ message: 'Invalid or expired token' }, { status: 401, statusText: 'Unauthorized' });

      expect(auth.isLoggedIn()).toBe(false);
      expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
      expect(navigate).toHaveBeenCalledWith(
        ['/login'],
        expect.objectContaining({ queryParams: expect.objectContaining({ expired: 1 }) }),
      );
    });
  });

  describe('guards', () => {
    const route = {} as ActivatedRouteSnapshot;

    it('sends signed-out users to login and remembers where they were going', () => {
      const result = TestBed.runInInjectionContext(() =>
        authGuard(route, { url: '/products/5' } as RouterStateSnapshot),
      );
      expect(result).toBeInstanceOf(UrlTree);
      expect(router.serializeUrl(result as UrlTree)).toBe('/login?returnUrl=%2Fproducts%2F5');
    });

    it('lets signed-in users through', () => {
      signIn();
      const result = TestBed.runInInjectionContext(() =>
        authGuard(route, { url: '/products' } as RouterStateSnapshot),
      );
      expect(result).toBe(true);
    });

    it('keeps a reviewer away from analyst-only screens', () => {
      signIn(reviewer);
      const result = TestBed.runInInjectionContext(() =>
        roleGuard('ANALYST')(route, { url: '/products/new' } as RouterStateSnapshot),
      );
      expect(router.serializeUrl(result as UrlTree)).toBe('/');
    });
  });
});
