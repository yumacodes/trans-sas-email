import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { Redis } from '@upstash/redis';
import { MailError } from './errors.js';

const sessionLifetime = 8 * 60 * 60;
const attemptWindow = 10 * 60;
const hash = (input) => createHash('sha256').update(input).digest('hex');

function memoryStore() {
  const entries = new Map();
  let sweepAt = 0;
  function read(key) {
    const now = Date.now();
    if (now >= sweepAt) {
      sweepAt = now + 60_000;
      for (const [id, entry] of entries) if (entry.expiresAt <= now) entries.delete(id);
    }
    const entry = entries.get(key);
    return entry?.expiresAt > now ? entry : undefined;
  }
  return {
    async put(key, value, ttl) { entries.set(key, { value, expiresAt: Date.now() + ttl * 1000 }); },
    async get(key) { return read(key)?.value; },
    async remove(key) { entries.delete(key); },
    async increment(key, ttl) {
      const entry = read(key);
      const count = (entry?.value ?? 0) + 1;
      entries.set(key, { value: count, expiresAt: entry?.expiresAt ?? Date.now() + ttl * 1000 });
      return count;
    },
  };
}

function redisStore(options) {
  const redis = new Redis(options);
  return {
    put: (key, value, ttl) => redis.set(key, value, { ex: ttl }),
    get: (key) => redis.get(key),
    remove: (key) => redis.del(key),
    increment: (key, ttl) => redis.eval(
      'local count=redis.call("INCR", KEYS[1]); if count==1 then redis.call("EXPIRE", KEYS[1], ARGV[1]); end; return count',
      [key], [ttl],
    ),
  };
}

export function createSessionStore(config) {
  const store = config.redis ? redisStore(config.redis) : memoryStore();
  const namespace = 'trans-sas-webmail:' + (process.env.VERCEL_ENV ?? 'local') + ':';
  const cookieName = config.development ? 'ts_mail_session' : '__Host-ts_mail_session';
  const tokenKey = (token) => namespace + 'session:' + hash(token);

  function incomingToken(request) {
    const token = request.headers.cookie?.split(';').map((part) => part.trim())
      .find((part) => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    return /^[A-Za-z0-9_-]{43}$/.test(token ?? '') ? token : null;
  }

  function cookie(token, maxAge) {
    return cookieName + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + maxAge +
      (config.development ? '' : '; Secure');
  }

  return {
    async limitLogin(ip, email) {
      const ipCount = await store.increment(namespace + 'ip:' + hash(ip), attemptWindow);
      if (ipCount > 20) throw new MailError(429, 'Too many sign-in attempts. Try again shortly.');
      const accountCount = await store.increment(namespace + 'mailbox:' + hash(email), attemptWindow);
      if (accountCount > 8) throw new MailError(429, 'Too many sign-in attempts. Try again shortly.');
    },
    async start(request, response, credentials) {
      const token = randomBytes(32).toString('base64url');
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', config.sessionKey, iv);
      cipher.setAAD(Buffer.from(token));
      const encrypted = Buffer.concat([cipher.update(JSON.stringify(credentials)), cipher.final()]);
      const value = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
      const previous = incomingToken(request);
      if (previous) await store.remove(tokenKey(previous));
      await store.put(tokenKey(token), value, sessionLifetime);
      response.setHeader('Set-Cookie', cookie(token, sessionLifetime));
    },
    async read(request) {
      const token = incomingToken(request);
      if (!token) return null;
      const value = await store.get(tokenKey(token));
      if (!value) return null;
      try {
        const bytes = Buffer.from(value, 'base64url');
        const decipher = createDecipheriv('aes-256-gcm', config.sessionKey, bytes.subarray(0, 12));
        decipher.setAAD(Buffer.from(token));
        decipher.setAuthTag(bytes.subarray(12, 28));
        const decoded = Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
        return JSON.parse(decoded.toString('utf8'));
      } catch {
        return null;
      }
    },
    async end(request, response) {
      const token = incomingToken(request);
      if (token) await store.remove(tokenKey(token));
      response.setHeader('Set-Cookie', cookie('', 0));
    },
  };
}
