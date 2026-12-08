import { MailError } from './errors.js';
import { createImap, isAuthenticationError, parseMessageKey } from './imap.js';
import { createSessionStore } from './sessionStore.js';
import { buildMessage, sendMessage } from './smtp.js';

const mailboxFolders = new Set(['inbox', 'starred', 'hold', 'sent', 'drafts', 'junk', 'trash']);
const jsonLimit = 256 * 1024;
const addressPattern = /^[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9.-]*[A-Z0-9])?\.[A-Z]{2,63}$/i;

function reply(response, status, data) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(data));
}

async function readJson(request) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') throw new MailError(415, 'Expected JSON.');
  if (Number(request.headers['content-length']) > jsonLimit) throw new MailError(413, 'This request is too large.');
  let raw = request.body;
  if (raw === undefined) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      const buffer = Buffer.from(chunk);
      size += buffer.length;
      if (size > jsonLimit) throw new MailError(413, 'This request is too large.');
      chunks.push(buffer);
    }
    raw = Buffer.concat(chunks).toString('utf8');
  }
  try {
    const body = typeof raw === 'string' || Buffer.isBuffer(raw) ? JSON.parse(raw.toString()) : raw;
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid shape');
    if (Buffer.byteLength(JSON.stringify(body)) > jsonLimit) throw new MailError(413, 'This request is too large.');
    return body;
  } catch (error) {
    if (error instanceof MailError) throw error;
    throw new MailError(400, 'Invalid request.');
  }
}

function loginFields(body, domain) {
  const input = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const email = input.includes('@') ? input : input + '@' + domain;
  const password = body.password;
  if (!input || !addressPattern.test(email) || email.length > 254 || !email.endsWith('@' + domain) ||
    typeof password !== 'string' || !password || password.length > 512) {
    throw new MailError(400, 'Enter your Trans-SAS mailbox username and password.');
  }
  return { email, password };
}

function composeFields(body, sending) {
  if (typeof body.address !== 'string' || typeof body.subject !== 'string' || typeof body.body !== 'string' ||
    body.address.length > 4096 || body.subject.length > 250 || body.body.length > 50_000 || /[\r\n]/.test(body.subject)) {
    throw new MailError(400, 'Check the recipients, subject and message length.');
  }
  const recipients = body.address.split(',').map((value) => value.trim()).filter(Boolean);
  if (recipients.length > 20 || recipients.some((item) => item.length > 254 || !addressPattern.test(item))) {
    throw new MailError(400, 'Enter valid email addresses separated by commas.');
  }
  if (sending && (!recipients.length || !body.subject.trim() || !body.body.trim())) {
    throw new MailError(400, 'Enter a recipient, subject and message.');
  }
  return {
    recipients,
    subject: body.subject.trim(),
    body: body.body,
    reply: body.replyTo ? parseMessageKey(body.replyTo) : null,
    draft: body.draft ? parseMessageKey(body.draft) : null,
  };
}

function numberParam(value, maximum) {
  if (!/^\d{1,6}$/.test(value ?? '') || Number(value) > maximum) throw new MailError(400, 'Invalid request.');
  return Number(value);
}

function attachmentResponse(response, attachment) {
  const filename = encodeURIComponent(attachment.name.toWellFormed()).replace(/['()*]/g,
    (part) => '%' + part.charCodeAt(0).toString(16));
  response.setHeader('Content-Type', 'application/octet-stream');
  response.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + filename);
  response.end(attachment.content);
}

export function createMailHandler(config, {
  imap = createImap(config), sessions = createSessionStore(config),
  prepare = buildMessage, deliver = sendMessage,
} = {}) {
  return async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    let authenticated = false;
    try {
      const origin = config.origin ?? (config.development ? 'http://' : 'https://') + request.headers.host;
      const url = new URL(request.url, origin);
      const op = url.searchParams.get('op');
      const method = request.method;
      if (request.headers['sec-fetch-site'] === 'cross-site') throw new MailError(403, 'This request is not allowed.');
      if (method === 'POST' && request.headers.origin !== origin) throw new MailError(403, 'This request is not allowed.');

      if (method === 'POST' && op === 'login') {
        const input = loginFields(await readJson(request), config.domain);
        const forwarded = process.env.VERCEL ? request.headers['x-vercel-forwarded-for'] : '';
        const ip = typeof forwarded === 'string' && forwarded ? forwarded.split(',')[0].trim() : request.socket.remoteAddress || 'unknown';
        await sessions.limitLogin(ip, input.email);
        await imap.authenticate(input);
        await sessions.start(request, response, input);
        return reply(response, 200, { email: input.email });
      }

      if (method === 'POST' && op === 'logout') {
        await sessions.end(request, response);
        return reply(response, 200, { ok: true });
      }

      const credentials = await sessions.read(request);
      if (!credentials) throw new MailError(401, 'Sign in to open your mailbox.');
      authenticated = true;

      if (method === 'GET' && op === 'session') return reply(response, 200, { email: credentials.email });
      if (method === 'GET' && op === 'folder') {
        const folder = url.searchParams.get('folder');
        const page = numberParam(url.searchParams.get('page') ?? '1', 25);
        const query = url.searchParams.get('query')?.trim() ?? '';
        if (!mailboxFolders.has(folder) || page < 1 || query.length > 160 || /[\u0000-\u001f\u007f]/.test(query)) {
          throw new MailError(400, 'Invalid folder or search.');
        }
        const result = await imap.list(credentials, folder, page, query, url.searchParams.get('unread') === '1');
        return reply(response, 200, { ...result, hasMore: result.hasMore && page < 25 });
      }
      if (method === 'GET' && op === 'message') {
        const result = await imap.read(credentials, parseMessageKey(url.searchParams.get('id')));
        return reply(response, 200, result);
      }
      if (method === 'GET' && op === 'attachment') {
        const key = parseMessageKey(url.searchParams.get('id'));
        return attachmentResponse(response, await imap.attachment(credentials, key, numberParam(url.searchParams.get('index'), 1000)));
      }
      if (method === 'POST' && op === 'star') {
        const body = await readJson(request);
        if (typeof body.starred !== 'boolean') throw new MailError(400, 'Invalid star selection.');
        await imap.flag(credentials, parseMessageKey(body.id), body.starred);
        return reply(response, 200, { ok: true });
      }
      if (method === 'POST' && op === 'move') {
        const body = await readJson(request);
        if (!['trash', 'hold', 'inbox'].includes(body.destination) || !Array.isArray(body.ids) ||
          !body.ids.length || body.ids.length > 40) throw new MailError(400, 'Select up to 40 messages.');
        const result = await imap.move(credentials, [...new Set(body.ids)].map(parseMessageKey), body.destination);
        return reply(response, 200, result);
      }
      if (method === 'POST' && (op === 'send' || op === 'draft')) {
        const sending = op === 'send';
        const fields = composeFields(await readJson(request), sending);
        if (fields.draft && fields.draft.folder !== 'drafts') throw new MailError(400, 'Invalid draft reference.');
        const inReplyTo = fields.reply ? await imap.threading(credentials, fields.reply) : undefined;
        const raw = await prepare(credentials, fields, inReplyTo);
        if (!sending) {
          const replaced = await imap.append(credentials, 'drafts', raw, fields.draft);
          return reply(response, 200, { warning: replaced ? '' : 'Draft saved. The previous version could not be removed.' });
        }
        let result;
        try {
          result = await deliver(config, credentials, fields.recipients, raw);
        } catch (error) {
          if (error.code === 'EAUTH') throw new MailError(502, 'Marina rejected the outgoing mail sign-in. Check the mailbox settings.');
          // The TLS handshake fails before anything is submitted, so the message was not sent.
          if (/certificate|self[- ]signed/i.test(error.message ?? '') || /^(CERT_|ERR_TLS_CERT)/.test(error.code ?? '')) {
            throw new MailError(502, "Marina's outgoing mail server has an invalid or expired security certificate, so this message was not sent. Try again once Marina has fixed it.");
          }
          if (error.responseCode >= 400) throw new MailError(502, 'Marina did not accept this message. Check the addresses and try again.');
          throw new MailError(502, 'Marina did not confirm delivery. Check your mailbox before sending again.');
        }
        const warnings = [];
        if (result.rejected?.length) warnings.push('Marina rejected some of the recipients.');
        try {
          if (!await imap.append(credentials, 'sent', raw, fields.draft)) warnings.push('The previous draft could not be removed.');
        } catch {
          warnings.push('The message was submitted, but its Sent copy could not be saved.');
        }
        return reply(response, 200, { warning: warnings.join(' ') });
      }
      return reply(response, 404, { error: 'Unknown mail action.' });
    } catch (error) {
      if (error instanceof MailError) return reply(response, error.status, { error: error.message });
      if (isAuthenticationError(error)) {
        if (authenticated) await sessions.end(request, response).catch(() => {});
        return reply(response, 401, { error: authenticated ? 'Your mailbox sign-in expired. Sign in again.' : 'The mailbox username or password was rejected.' });
      }
      return reply(response, 503, { error: 'The mail service is unavailable. Try again in a moment.' });
    }
  };
}
