import { ImapFlow } from 'imapflow';
import PostalMime from 'postal-mime';
import { convert } from 'html-to-text';
import { MailError } from './errors.js';

const pageSize = 40;
const maxMessageSize = 8 * 1024 * 1024;
const mailboxNames = {
  inbox: { name: 'INBOX' },
  sent: { name: 'Sent', special: '\\Sent', aliases: ['sent messages', 'sent items'] },
  drafts: { name: 'Drafts', special: '\\Drafts' },
  junk: { name: 'Junk', special: '\\Junk', aliases: ['spam'] },
  trash: { name: 'Trash', special: '\\Trash', aliases: ['deleted items', 'deleted messages'] },
  hold: { name: 'On hold' },
};
const formatter = new Intl.DateTimeFormat('en-GB', {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Accra',
});

export function isAuthenticationError(error) {
  return Boolean(error.authenticationFailed || error.serverResponseCode === 'AUTHENTICATIONFAILED');
}

export function parseMessageKey(value) {
  const parts = /^([a-z]+):(\d{1,20}):([1-9]\d{0,9})$/.exec(value ?? '');
  if (!parts || !Object.hasOwn(mailboxNames, parts[1]) || Number(parts[3]) > 4294967295) {
    throw new MailError(400, 'Invalid message reference.');
  }
  return { folder: parts[1], validity: parts[2], uid: Number(parts[3]) };
}

function describeMessage(message, folder, validity) {
  const sender = message.envelope?.from?.[0];
  const recipients = message.envelope?.to?.map(({ address }) => address).filter(Boolean) ?? [];
  const date = message.envelope?.date ?? message.internalDate;
  const address = folder === 'drafts' || folder === 'sent' ? recipients.join(', ') : sender?.address ?? '';
  return {
    id: folder + ':' + validity + ':' + message.uid,
    folder,
    sender: (folder === 'drafts' || folder === 'sent' ? address : sender?.name || address) || 'Unknown sender',
    address,
    recipients,
    subject: message.envelope?.subject ?? '',
    date: date ? formatter.format(date) : '',
    timestamp: date?.getTime() ?? 0,
    unread: !message.flags?.has('\\Seen'),
    starred: message.flags?.has('\\Flagged') ?? false,
    body: '',
  };
}

async function findPaths(client) {
  const listed = await client.list();
  return Object.fromEntries(Object.entries(mailboxNames).map(([key, {name, special, aliases = []}]) => [
    key, key === 'inbox' ? 'INBOX' :
      (special && listed.find((entry) => entry.specialUse === special)?.path) ??
      listed.find((entry) => [name.toLowerCase(), ...aliases].includes(entry.path.toLowerCase()))?.path ?? null,
  ]));
}

async function ensurePath(client, paths, folder) {
  if (paths[folder]) return paths[folder];
  const name = mailboxNames[folder].name;
  try {
    await client.mailboxCreate(name);
  } catch (error) {
    if (!(await findPaths(client))[folder]) throw error;
  }
  paths[folder] = name;
  return name;
}

async function withFolder(client, path, callback) {
  const lock = await client.getMailboxLock(path);
  try {
    return await callback(client.mailbox);
  } finally {
    lock.release();
  }
}

async function withMessage(client, paths, key, callback) {
  if (!paths[key.folder]) throw new MailError(404, 'This message no longer exists.');
  return withFolder(client, paths[key.folder], async (mailbox) => {
    if (String(mailbox.uidValidity) !== key.validity) throw new MailError(409, 'This folder changed. Reload it and try again.');
    return await callback(key.uid, mailbox);
  });
}

async function listPage(client, path, folder, options) {
  if (!path) return { items: [], hasMore: false };
  return withFolder(client, path, async (mailbox) => {
    if (!mailbox.exists) return { items: [], hasMore: false };
    const filters = {};
    if (options.query) filters.or = [{ from: options.query }, { to: options.query }, { subject: options.query }, { body: options.query }];
    if (options.unread) filters.seen = false;
    if (options.starred) filters.flagged = true;
    const filtered = Object.keys(filters).length > 0;
    const hits = filtered ? (await client.search(filters, { uid: true }) || []) : null;
    const count = hits?.length ?? mailbox.exists;
    const end = count - options.start;
    const start = Math.max(0, end - options.limit);
    if (end <= 0) return { items: [], hasMore: false };
    const range = hits ? hits.slice(start, end) : (start + 1) + ':' + end;
    const fetched = await client.fetchAll(range, {
      uid: true, envelope: true, flags: true, internalDate: true,
    }, { uid: filtered });
    return {
      items: fetched.reverse().map((message) => describeMessage(message, folder, String(mailbox.uidValidity))),
      hasMore: start > 0,
    };
  });
}

async function readMime(client, uid) {
  const metadata = await client.fetchOne(uid, { uid: true, size: true, envelope: true, flags: true, internalDate: true }, { uid: true });
  if (!metadata) throw new MailError(404, 'This message no longer exists.');
  if (metadata.size > maxMessageSize) return { metadata };
  const source = await client.fetchOne(uid, { source: true }, { uid: true });
  if (!source?.source) throw new MailError(404, 'This message no longer exists.');
  if (source.source.length > maxMessageSize) return { metadata };
  try {
    const parsed = await PostalMime.parse(source.source, { maxNestingDepth: 30, maxHeadersSize: 128 * 1024 });
    return { metadata, parsed };
  } catch {
    throw new MailError(422, 'This message format cannot be displayed. Open it in Marina webmail.');
  }
}

export function createImap(config) {
  async function withClient(credentials, action) {
    const client = new ImapFlow({
      ...config.imap, auth: { user: credentials.email, pass: credentials.password },
      logger: false, disableAutoIdle: true, connectionTimeout: 8000, greetingTimeout: 5000, socketTimeout: 12000,
    });
    client.on('error', () => { /* An interrupted operation rejects through its command promise. */ });
    try {
      await client.connect();
      return await action(client);
    } finally {
      client.close();
    }
  }

  return {
    authenticate: (credentials) => withClient(credentials, async () => {}),
    list: (credentials, folder, page, query, unread) => withClient(credentials, async (client) => {
      const paths = await findPaths(client);
      const start = (page - 1) * pageSize;
      let result;
      if (folder === 'starred') {
        const candidates = [];
        let more = false;
        for (const key of ['inbox', 'sent', 'hold', 'drafts', 'junk']) {
          const batch = await listPage(client, paths[key], key, { query, unread, starred: true, start: 0, limit: start + pageSize });
          candidates.push(...batch.items);
          more ||= batch.hasMore;
        }
        candidates.sort((left, right) => right.timestamp - left.timestamp);
        result = { items: candidates.slice(start, start + pageSize), hasMore: more || candidates.length > start + pageSize };
      } else {
        result = await listPage(client, paths[folder], folder, { query, unread, start, limit: pageSize });
      }
      const inbox = await client.status(paths.inbox, { unseen: true });
      const drafts = paths.drafts ? await client.status(paths.drafts, { messages: true }) : null;
      return { ...result, unread: inbox?.unseen ?? 0, drafts: drafts?.messages ?? 0 };
    }),
    read: (credentials, key) => withClient(credentials, async (client) =>
      withMessage(client, await findPaths(client), key, async (uid, mailbox) => {
        const { metadata, parsed } = await readMime(client, uid);
        if (!metadata.flags?.has('\\Seen')) await client.messageFlagsAdd(uid, ['\\Seen'], { uid: true });
        const body = parsed?.text || (parsed?.html ? convert(parsed.html, {
          wordwrap: false, selectors: [{ selector: 'img', format: 'skip' }, { selector: 'a', options: { ignoreHref: true } }],
        }) : '');
        return {
          ...describeMessage(metadata, key.folder, String(mailbox.uidValidity)),
          address: key.folder === 'inbox' || key.folder === 'hold' || key.folder === 'junk' || key.folder === 'trash'
            ? parsed?.replyTo?.[0]?.address || metadata.envelope?.from?.[0]?.address || '' : describeMessage(metadata, key.folder, String(mailbox.uidValidity)).address,
          unread: false,
          body: body.slice(0, 250_000),
          bodyLimited: !parsed || body.length > 250_000,
          attachments: parsed?.attachments.map((item, index) => ({
            index, name: item.filename || 'Attachment ' + (index + 1),
            size: Buffer.byteLength(item.content), downloadable: Buffer.byteLength(item.content) <= 4 * 1024 * 1024,
          })) ?? [],
        };
      })),
    attachment: (credentials, key, index) => withClient(credentials, async (client) =>
      withMessage(client, await findPaths(client), key, async (uid) => {
        const item = (await readMime(client, uid)).parsed?.attachments[index];
        if (!item) throw new MailError(404, 'This attachment is unavailable.');
        const content = Buffer.from(item.content);
        if (content.length > 4 * 1024 * 1024) throw new MailError(413, 'Open this large attachment in Marina webmail.');
        return { name: item.filename || 'attachment', content };
      })),
    flag: (credentials, key, starred) => withClient(credentials, async (client) =>
      withMessage(client, await findPaths(client), key, async (uid) => {
        const changed = starred
          ? await client.messageFlagsAdd(uid, ['\\Flagged'], { uid: true })
          : await client.messageFlagsRemove(uid, ['\\Flagged'], { uid: true });
        if (!changed) throw new MailError(502, 'The star could not be updated.');
      })),
    move: (credentials, keys, destination) => withClient(credentials, async (client) => {
      const paths = await findPaths(client);
      const target = await ensurePath(client, paths, destination);
      let moved = 0;
      for (const key of keys) {
        if (key.folder === destination) continue;
        try {
          await withMessage(client, paths, key, async (uid) => {
            if (!await client.messageMove(uid, target, { uid: true })) throw new MailError(502, 'This message could not be moved.');
          });
          moved++;
        } catch {
          return { moved, partial: true };
        }
      }
      return { moved, partial: false };
    }),
    threading: (credentials, key) => withClient(credentials, async (client) =>
      withMessage(client, await findPaths(client), key, async (uid) => {
        const item = await client.fetchOne(uid, { envelope: true }, { uid: true });
        if (!item) throw new MailError(404, 'The original message no longer exists.');
        return item.envelope?.messageId;
      })),
    append: (credentials, folder, raw, previousDraft) => withClient(credentials, async (client) => {
      const paths = await findPaths(client);
      const path = await ensurePath(client, paths, folder);
      const saved = await client.append(path, raw, folder === 'drafts' ? ['\\Draft', '\\Seen'] : ['\\Seen']);
      if (!saved) throw new MailError(502, 'The mailbox copy could not be saved.');
      if (!previousDraft) return true;
      try {
        await withMessage(client, paths, previousDraft, async (uid) => {
          const trash = await ensurePath(client, paths, 'trash');
          if (!await client.messageMove(uid, trash, { uid: true })) throw new Error('Draft move failed.');
        });
        return true;
      } catch {
        return false;
      }
    }),
  };
}
