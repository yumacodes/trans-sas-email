import { SquarePen } from 'lucide-react';
import { folders } from '../../features/mailbox/folders';

export function FolderRail({ current, unread, drafts, onFolder, onCompose }) {
  return <aside className="sidebar" id="mail-folders">
    <button className="primary compose-button" onClick={onCompose}>
      <SquarePen className="icon" aria-hidden="true" /> New message
    </button>
    <nav aria-label="Mail folders">
      {folders.map(({ id, label, Icon }) => {
        const count = id === 'inbox' ? unread : id === 'drafts' ? drafts : 0;
        return <button key={id} className="folder" aria-current={id === current ? 'page' : undefined}
          onClick={() => onFolder(id)}>
          <Icon className="icon" aria-hidden="true" />
          <span>{label}</span>
          {count > 0 && <strong key={count}>{count.toLocaleString()}</strong>}
        </button>;
      })}
    </nav>
  </aside>;
}
