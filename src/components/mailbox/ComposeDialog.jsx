import { Check, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createDraftAutosave } from '../../jobs/draftAutosave';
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

export function ComposeDialog({ session, live, onClose, onAutosave, onSave }) {
  const dialog = useRef(null);
  const form = useRef(null);
  const job = useRef(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const writing = useRef(false);
  const { message, id } = session;
  const isDraft = message?.folder === 'drafts';
  const subject = message && (isDraft || /^re:/i.test(message.subject) ? message.subject : 'Re: ' + message.subject);

  useEffect(() => {
    job.current = live ? null : createDraftAutosave((value) => {
      const persisted = onAutosave(value, id);
      setStatus(value ? (persisted ? 'Draft saved on this device' : 'Draft kept for this session') : '');
    });
    const element = dialog.current;
    element.showModal();
    (message && !isDraft ? form.current.elements.body : form.current.elements.recipient).focus();
    const flush = job.current?.flush;
    if (flush) window.addEventListener('pagehide', flush);
    return () => {
      if (flush) window.removeEventListener('pagehide', flush);
      job.current?.cancel();
      element.close();
    };
  }, [id, isDraft, live, message, onAutosave]);

  function close() {
    if (writing.current) return;
    job.current?.flush();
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
    if (live && !value) {
      setError('Enter a recipient, subject, or message before saving.');
      return;
    }
    writing.current = true;
    setBusy(true);
    setError('');
    job.current?.cancel();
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
    <form ref={form} onSubmit={(event) => { event.preventDefault(); save('sent'); }}
      onInput={() => {
        if (job.current) {
          setStatus('Saving draft…');
          job.current.schedule(readFields(form.current, 'drafts'));
        }
      }}>
      <header><h2 id="compose-title">{isDraft ? 'Edit draft' : message ? 'Reply' : 'New message'}</h2>
        <IconButton label="Close compose" icon={X} disabled={busy} onClick={close} />
      </header>
      <label>To <input name="recipient" type="email" multiple={live} required readOnly={busy}
        maxLength={live ? 4096 : 254} placeholder="name@example.com" defaultValue={message?.address} /></label>
      <label>Subject <input name="subject" required readOnly={busy} maxLength={250} defaultValue={subject || ''} /></label>
      <textarea name="body" aria-label="Message" placeholder="Write your message…" required readOnly={busy}
        maxLength={50_000} defaultValue={isDraft ? message.body : ''} />
      {error && <p className="compose-error" role="alert">{error}</p>}
      <footer>
        <button className="primary" disabled={busy} type="submit"><Send className="icon" aria-hidden="true" /> {live ? 'Send' : 'Send preview'}</button>
        <button className="subtle" disabled={busy} type="button" onClick={() => save('drafts')}>Save draft</button>
        <span className="draft-status" role="status">
          {busy ? 'Working…' : status ? <><Check size={14} aria-hidden="true" /> {status}</> : live ? 'Drafts are saved to Marina' : 'Sample messages only'}
        </span>
      </footer>
    </form>
  </dialog>;
}
