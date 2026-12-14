const lock = require('../src/lib/lock');

// REDIS_URL is empty in tests, so this exercises the in-memory fallback.
describe('lock (memory fallback)', () => {
  afterEach(() => jest.restoreAllMocks());

  it('lets one holder in at a time and only that holder release it', async () => {
    expect(await lock.acquire('job:a', 'first', 60)).toBe(true);
    expect(await lock.acquire('job:a', 'second', 60)).toBe(false);
    expect(await lock.holder('job:a')).toBe('first');

    await lock.release('job:a', 'second'); // not the holder: ignored
    expect(await lock.holder('job:a')).toBe('first');

    await lock.release('job:a', 'first');
    expect(await lock.holder('job:a')).toBeNull();
    expect(await lock.acquire('job:a', 'second', 60)).toBe(true);
    await lock.release('job:a', 'second');
  });

  it('frees itself after the TTL, so a crash cannot keep it forever', async () => {
    const start = Date.now();
    expect(await lock.acquire('job:b', 'crashed', 10)).toBe(true);

    jest.spyOn(Date, 'now').mockReturnValue(start + 11_000);
    expect(await lock.holder('job:b')).toBeNull();
    expect(await lock.acquire('job:b', 'next', 10)).toBe(true);
  });
});
