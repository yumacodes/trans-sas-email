import { ArrowLeft, Clock3, Inbox, Paperclip, Reply, Trash2 } from 'lucide-react';
import { IconButton } from '../ui/IconButton';
import { SenderAvatar } from './SenderAvatar';
import { mailUrl } from '../../features/account/mailApi';

export function ReadingPane({ message, onBack, onTrash, onHold, onCompose, loading, error, onRetry }) {
  const onHoldFolder = message.folder === 'hold';
  return <section className="reading card" aria-label="Message">
    <div className="toolbar reader-toolbar">
      <button className="subtle" onClick={onBack} data-back>
        <ArrowLeft className="icon" aria-hidden="true" /> Back
      </button>
      <div>
        {!loading && !error && ['inbox', 'hold'].includes(message.folder) && <IconButton
          label={onHoldFolder ? 'Move to inbox' : 'Put on hold'}
          icon={onHoldFolder ? Inbox : Clock3} onClick={onHold} />}
        {!loading && !error && message.folder !== 'trash' && <IconButton label="Move to trash" icon={Trash2} onClick={onTrash} />}
      </div>
    </div>
    <article key={message.id}>
      <h1>{message.subject || '(No subject)'}</h1>
      <div className="sender-row">
        <SenderAvatar name={message.sender} />
        <div><strong>{message.sender}</strong><small>{message.address}</small></div>
        <time>{message.date}</time>
      </div>
      {loading ? <div className="message-body body-skeleton" role="status" aria-label="Opening message">
        {[92, 100, 84, 96, 60].map((width, index) => <span key={index} className="skeleton" style={{ width: width + '%' }} />)}
      </div> : error ? <div className="message-body">
        <p role="alert">{error}</p><button className="subtle" onClick={onRetry}>Retry</button>
      </div> : <>
      <p className="message-body">{message.body}</p>
      {message.bodyLimited && <p className="message-limit">Open this message in Marina webmail to see the full content.</p>}
      {message.attachments?.length > 0 && <ul className="attachments" aria-label="Attachments">
        {message.attachments.map((item) => <li key={item.index}>
          <Paperclip className="icon" aria-hidden="true" />
          {item.downloadable
            ? <a href={mailUrl('attachment', { id: message.id, index: item.index })} download>{item.name}</a>
            : <span>{item.name} · Open in Marina webmail</span>}
        </li>)}
      </ul>}
      <button className="subtle" onClick={onCompose}>
        {message.folder === 'drafts' ? 'Edit draft' : <><Reply className="icon" aria-hidden="true" /> Reply</>}
      </button>
      </>}
    </article>
  </section>;
}
