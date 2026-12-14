/**
 * Where to go after signing in. Only same-app paths are followed, never an outside URL
 * passed in ?returnUrl= (an "open redirect"), and never back to the login page itself.
 */
export function safeReturnUrl(url: string | null | undefined): string {
  if (!url || !url.startsWith('/')) return '/';
  if (url.startsWith('//') || url.includes('\\')) return '/'; // //evil.example and /\evil.example
  if (url === '/login' || url.startsWith('/login?') || url.startsWith('/login/')) return '/';
  return url;
}
