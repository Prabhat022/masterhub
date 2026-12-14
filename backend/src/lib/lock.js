const Redis = require('ioredis');
const config = require('../config');

/**
 * A small "only one at a time" lock, used so a user cannot start a second export while the
 * first is still running.
 *
 * With REDIS_URL it lives in Redis (SET key token NX EX ttl), so it also works with several
 * API processes. Without Redis, or if Redis cannot be reached, it falls back to memory,
 * which is fine for a single process. Every lock expires after its TTL, so a crash can never
 * keep it forever.
 */

const PREFIX = 'masterhub:lock:';

// Deletes the key only if it still holds our token, so we never release someone else's lock.
const RELEASE_SCRIPT = `
if redis.call('get', KEYS[1]) == ARGV[1] then
  return redis.call('del', KEYS[1])
end
return 0`;

const memory = new Map(); // key -> { token, expiresAt }
let redisPromise = null;
let warned = false;

function warnOnce(message) {
  if (warned) return;
  warned = true;
  console.warn(`${message} Export locks are kept in memory (fine for a single API process).`);
}

/** Connects once. Resolves to a client, or to null when Redis is not configured or down. */
function getRedis() {
  if (!config.redisUrl) return Promise.resolve(null);
  redisPromise ??= (async () => {
    const client = new Redis(config.redisUrl, {
      lazyConnect: true,
      connectTimeout: 2000,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    client.on('error', () => {}); // reported once below instead of on every retry
    try {
      await client.connect();
      return client;
    } catch {
      client.disconnect();
      warnOnce(`Redis is not reachable at ${config.redisUrl}.`);
      return null;
    }
  })();
  return redisPromise;
}

function memoryHolder(key) {
  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry.token;
}

/** Takes the lock if it is free. Returns true if we got it. */
async function acquire(key, token, ttlSeconds) {
  const redis = await getRedis();
  if (redis) {
    try {
      return (await redis.set(PREFIX + key, token, 'EX', ttlSeconds, 'NX')) === 'OK';
    } catch (err) {
      warnOnce(`Redis lock failed (${err.message}).`);
    }
  }
  if (memoryHolder(key) !== null) return false;
  memory.set(key, { token, expiresAt: Date.now() + ttlSeconds * 1000 });
  return true;
}

/** Releases the lock, but only if `token` still holds it. */
async function release(key, token) {
  if (memoryHolder(key) === token) memory.delete(key);
  const redis = await getRedis();
  if (!redis) return;
  try {
    await redis.eval(RELEASE_SCRIPT, 1, PREFIX + key, token);
  } catch (err) {
    warnOnce(`Redis unlock failed (${err.message}).`);
  }
}

/** The token holding the lock now, or null. */
async function holder(key) {
  const redis = await getRedis();
  if (redis) {
    try {
      return await redis.get(PREFIX + key);
    } catch (err) {
      warnOnce(`Redis lock check failed (${err.message}).`);
    }
  }
  return memoryHolder(key);
}

module.exports = { acquire, release, holder };
