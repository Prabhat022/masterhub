import { safeReturnUrl } from './return-url';

describe('safeReturnUrl', () => {
  it('follows paths inside the app', () => {
    expect(safeReturnUrl('/products/5')).toBe('/products/5');
    expect(safeReturnUrl('/approvals?status=ALL')).toBe('/approvals?status=ALL');
  });

  it('never leaves the app', () => {
    for (const url of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)']) {
      expect(safeReturnUrl(url)).toBe('/');
    }
  });

  it('does not loop back to the login page', () => {
    expect(safeReturnUrl('/login')).toBe('/');
    expect(safeReturnUrl('/login?expired=1')).toBe('/');
    expect(safeReturnUrl('/loginhelp')).toBe('/loginhelp');
  });

  it('falls back to home when there is nothing', () => {
    expect(safeReturnUrl(null)).toBe('/');
    expect(safeReturnUrl('')).toBe('/');
  });
});
