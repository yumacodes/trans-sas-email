import { Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton } from '../ui/IconButton';

function readFields(form, folder) {
  const fields = new FormData(form);
  const address = fields.get('recipient').trim();
  const subject = fields.get('subject').trim();
  const body = fields.get('body').trim();
  if (!address && !subject && !body) return null;

  return {
    sender: address || 'Draft', address, subject, body,
    date: 'Just now', unread: false, starred: false, folder,
  };
}

export function ComposeDialog({ session, onClose, onSave }) {
  const dialog = useRef(null);
  const form = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const writing = useRef(false);
  const { message, id } = session;
  const isDraft = message?.folder === 'drafts';
  const subject = message && (isDraft || /^re:/i.test(message.subject) ? message.subject : 'Re: ' + message.subject);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    (message && !isDraft ? form.current.elements.body : form.current.elements.recipient).focus();
    return () => element.close();
  }, [id, isDraft, message]);

  function close() {
    if (writing.current) return;
    onClose();
  }

  async function save(folder) {
    if (writing.current) return;
    const value = readFields(form.current, folder);
    if (folder === 'sent' && (!value?.subject || !value?.body)) {
      const field = form.current.elements[value?.subject ? 'body' : 'subject'];
      field.value = '';
      field.reportValidity();
      return;
    }
    if (!value) {
      setError('Enter a recipient, subject, or message before saving.');
      return;
    }
    writing.current = true;
    setBusy(true);
    setError('');
    try {
      await onSave(value, id, message);
    } catch (failure) {
      setError(failure.message);
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="compose" aria-labelledby="compose-title"
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <form ref={form} onSubmit={(event) => { event.preventDefault(); save('sent'); }}>
      <header><h2 id="compose-title">{isDraft ? 'Edit draft' : message ? 'Reply' : 'New message'}</h2>
        <IconButton label="Close compose" icon={X} disabled={busy} onClick={close} />
      </header>
      <label>To <input name="recipient" type="email" multiple required readOnly={busy}
        maxLength={4096} placeholder="name@example.com" defaultValue={message?.address} /></label>
      <label>Subject <input name="subject" required readOnly={busy} maxLength={250} defaultValue={subject || ''} /></label>
      <textarea name="body" aria-label="Message" placeholder="Write your message…" required readOnly={busy}
        maxLength={50_000} defaultValue={isDraft ? message.body : ''} />
      {error && <p className="compose-error" role="alert">{error}</p>}
      <footer>
        <button className="primary" disabled={busy} type="submit"><Send className="icon" aria-hidden="true" /> Send</button>
        <button className="subtle" disabled={busy} type="button" onClick={() => save('drafts')}>Save draft</button>
        <span className="draft-status" role="status">
          {busy ? 'Working…' : 'Drafts are saved to Marina'}
        </span>
      </footer>
    </form>
  </dialog>;
}
