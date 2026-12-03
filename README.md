# Trans-SAS Webmail

A standalone React and Vite webmail project for Trans-SAS staff, intended for `mail.trans-sas.com`.

Sign in with a Trans-SAS mailbox username and its Marina password. The server
authenticates with Marina over IMAP and uses the same mailbox for authenticated
SMTP. The browser only receives an opaque session cookie. The server encrypts
the Marina credentials for the lifetime of that session.

| Connection | Host | Port | Security |
| --- | --- | --- | --- |
| IMAP | `imap.marinahost.app` | 993 | SSL/TLS |
| SMTP | `smtp.marinahost.app` | 465 | SSL/TLS |

## Local preview

```sh
npm ci
npm run dev
```

Open the URL printed by Vite and sign in with an existing `@trans-sas.com`
mailbox. Use the mailbox password you set in Marina. Local Vite sessions use an
in-memory store when Redis is absent.

Open `/?demo=1` for a separate sample inbox, or `/?demo=1&login=1` for its
sign-in preview. Only demo drafts autosave in browser storage. In a live
mailbox, use **Save draft** to save to Marina. Inbound attachments up to 4 MiB
can be downloaded. For larger messages or to send attachments, use Marina
webmail.

Run `npm test` to check the API with simulated IMAP and SMTP responses.

## Source structure

- `src/pages` contains the inbox and sign-in screens.
- `src/components` contains shared controls and mailbox UI.
- `src/features/mailbox` handles demo mailbox state and draft storage.
- `src/jobs` contains the browser draft autosave job.
- `src/styles` contains shared styles and styles for each screen.
- `server` contains Marina IMAP and SMTP access, session storage, and the mail API.
- `api/mail.js` is the Vercel entry point.

## Vercel hosting

The frontend builds to `dist` with `npm run build`. Set
`MAIL_SESSION_KEY`, `UPSTASH_REDIS_REST_URL`, and
`UPSTASH_REDIS_REST_TOKEN` as server-only variables in Vercel. See
[`.env.example`](.env.example) for the session-key format and the optional
canonical origin. Use separate session keys and stores for preview and production.

On the preview, verify sign-in and sign-out using a test Marina mailbox. Send
it a message from an external inbox, open and reply to the message, and confirm
the reply arrives and appears in Sent. After that check, add
`mail.trans-sas.com` to the webmail project in Vercel and apply the DNS record
Vercel assigns to that hostname. Leave the domain's mailbox delivery records in
place.
