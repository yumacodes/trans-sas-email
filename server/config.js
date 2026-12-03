import { randomBytes } from 'node:crypto';

export function createConfig(env = process.env, { development = false } = {}) {
  const secret = env.MAIL_SESSION_KEY;
  if ((!development || secret) && !/^[\da-f]{64}$/i.test(secret ?? '')) {
    throw new Error('MAIL_SESSION_KEY must contain 64 hexadecimal characters.');
  }
  const redis = env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? { url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN }
    : null;
  if (!development && !redis) throw new Error('Configure the shared Redis session store.');

  return {
    development,
    origin: env.MAIL_PUBLIC_ORIGIN ? new URL(env.MAIL_PUBLIC_ORIGIN).origin : undefined,
    sessionKey: secret ? Buffer.from(secret, 'hex') : randomBytes(32),
    redis,
    domain: 'trans-sas.com',
    imap: { host: 'imap.marinahost.app', port: 993, secure: true },
    smtp: { host: 'smtp.marinahost.app', port: 465, secure: true },
  };
}
