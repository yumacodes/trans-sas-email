import { useEffect, useRef, useState } from 'react';
import { FolderRail } from '../components/mailbox/FolderRail';
import { MailHeader } from '../components/mailbox/MailHeader';
import { MessageList } from '../components/mailbox/MessageList';
import { ReadingPane } from '../components/mailbox/ReadingPane';
import { ComposeDialog } from '../components/mailbox/ComposeDialog';
import { folders } from '../features/mailbox/folders';
import { useMailbox } from '../features/mailbox/useMailbox';
import { useLiveMailbox } from '../features/mailbox/useLiveMailbox';

export function InboxPage({ email, onSignIn }) {
  const demo = useMailbox({ enabled: !email });
  const [folder, setFolder] = useState('inbox');
  const [query, setQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [foldersToggled, setFoldersToggled] = useState(false);
  const [compact, setCompact] = useState(() => matchMedia('(max-width: 780px)').matches);
  const [reading, setReading] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [compose, setCompose] = useState(null);
  const [notice, setNotice] = useState('');
  const [listRevision, setListRevision] = useState(0);
  const live = useLiveMailbox({ enabled: Boolean(email), folder, page, query, unreadOnly });
  const search = useRef(null);
  const workspace = useRef(null);
  const restoreFocus = useRef(null);
  const noticeTimeout = useRef(null);
  const readerRequest = useRef(null);
  const mutating = useRef(false);
  const normalized = query.trim().toLowerCase();
  const label = folders.find(({ id }) => id === folder).label;
  const items = email ? live.items : demo.messages.filter((item) =>
    (folder === 'starred' ? item.starred && item.folder !== 'trash' : item.folder === folder) &&
    (!unreadOnly || item.unread) &&
    (!normalized || [item.sender, item.subject, item.body].some((part) => part.toLowerCase().includes(normalized))));
  const unread = email ? live.unread : demo.messages.filter((item) => item.folder === 'inbox' && item.unread).length;
  const drafts = email ? live.drafts : demo.messages.filter((item) => item.folder === 'drafts').length;
  const activeId = reading?.message.id;

  useEffect(() => {
    const media = matchMedia('(max-width: 780px)');
    function resize() {
      setCompact(media.matches);
      setFoldersToggled(false);
    }
    function searchShortcut(event) {
      if (event.key === '/' && search.current?.offsetParent && !event.target.closest('input, textarea, button') &&
        !document.querySelector('dialog[open]')) {
        event.preventDefault();
        search.current.focus();
      }
    }
    media.addEventListener('change', resize);
    document.addEventListener('keydown', searchShortcut);
    return () => {
      media.removeEventListener('change', resize);
      document.removeEventListener('keydown', searchShortcut);
      clearTimeout(noticeTimeout.current);
      readerRequest.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (activeId !== undefined) {
      workspace.current?.querySelector('[data-back]')?.focus();
    } else if (restoreFocus.current !== null) {
      workspace.current?.querySelector('[data-message-id="' + restoreFocus.current + '"]')?.focus();
      restoreFocus.current = null;
    }
  }, [activeId]);

  function flash(value, duration = 2800) {
    setNotice(value);
    clearTimeout(noticeTimeout.current);
    noticeTimeout.current = setTimeout(() => setNotice(''), duration);
  }

  function clearReader() {
    readerRequest.current?.abort();
    setReading(null);
  }

  function changeFolder(value) {
    setFolder(value);
    setPage(1);
    clearReader();
    setUnreadOnly(false);
    setSelected(new Set());
    if (compact) setFoldersToggled(false);
  }

  function changePage(value) {
    setPage(value);
    clearReader();
    setSelected(new Set());
  }

  async function readMessage(message) {
    readerRequest.current?.abort();
    setSelected(new Set());
    if (!email) {
      demo.updateMessage(message.id, (item) => ({ ...item, unread: false }));
      setReading({ message });
      return;
    }
    const controller = new AbortController();
    readerRequest.current = controller;
    setReading({ message, loading: true });
    try {
      const detail = await live.open(message, controller.signal);
      if (!controller.signal.aborted) setReading({ message: detail });
    } catch (error) {
      if (!controller.signal.aborted) setReading({ message, error: error.message });
    }
  }

  function startCompose(item) {
    setCompose({ id: item?.folder === 'drafts' ? item.id : crypto.randomUUID(), message: item });
    if (compact) setFoldersToggled(false);
  }

  async function withNotice(operation) {
    if (mutating.current) return;
    mutating.current = true;
    try {
      await operation();
    } catch (error) {
      flash(error.message, 6500);
    } finally {
      mutating.current = false;
    }
  }

  function moveMessages(ids, destination) {
    const success = { trash: 'Moved to Trash', hold: 'Put on hold', inbox: 'Moved to Inbox' };
    return withNotice(async () => {
      if (email) {
        const warning = await live.move(ids, destination);
        flash(warning || success[destination], warning ? 8000 : 2800);
      } else {
        if (destination === 'trash') demo.trash(ids);
        else ids.forEach((id) => demo.updateMessage(id, (item) => ({ ...item, folder: destination })));
        flash(success[destination]);
      }
      setSelected(new Set());
      clearReader();
    });
  }

  async function saveMessage(value, id, source) {
    if (email) {
      const warning = await live.save(value, source);
      flash(warning || (value.folder === 'sent' ? 'Message sent' : 'Saved to Drafts'), warning ? 10_000 : 2800);
    } else if (value?.folder === 'sent') {
      demo.sendPreview(value, id);
      flash('Saved to demo Sent folder');
    } else {
      const persisted = demo.autosave(value, id);
      if (value) flash(persisted ? 'Draft saved on this device' : 'Draft kept for this session');
    }
    setCompose(null);
    clearReader();
  }

  function selectMessage(id) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function star(id) {
    const message = items.find((item) => item.id === id);
    if (email) return withNotice(() => live.star(message));
    demo.updateMessage(id, (item) => ({ ...item, starred: !item.starred }));
  }

  const foldersOpen = compact ? foldersToggled : !foldersToggled;
  function filter(value) {
    setUnreadOnly(value);
    changePage(1);
  }

  function refresh() {
    clearReader();
    setSelected(new Set());
    setListRevision((value) => value + 1);
    if (email) live.refresh();
  }

  return <div className={'shell page-enter' + (foldersToggled ? ' folders-toggled' : '')}>
    <MailHeader searchRef={search} query={query} email={email} unreadOnly={unreadOnly} foldersOpen={foldersOpen}
      onSignIn={email ? () => withNotice(onSignIn) : onSignIn}
      onToggleFolders={() => setFoldersToggled((value) => !value)}
      onQuery={(value) => { setQuery(value); changePage(1); }}
      onFilter={filter}
    />
    <FolderRail current={folder} unread={unread} drafts={drafts} onFolder={changeFolder} onCompose={() => startCompose()} />
    {compact && foldersOpen && <button className="folder-backdrop" aria-label="Close folders" onClick={() => setFoldersToggled(false)} />}
    <main className="workspace" ref={workspace}>
      {reading ? <ReadingPane message={reading.message} loading={reading.loading} error={reading.error}
        onRetry={() => readMessage(reading.message)}
        onBack={() => { restoreFocus.current = activeId; clearReader(); }}
        onTrash={() => moveMessages(new Set([activeId]), 'trash')}
        onHold={() => moveMessages(new Set([activeId]), reading.message.folder === 'hold' ? 'inbox' : 'hold')}
        onCompose={() => startCompose(reading.message)}
      /> : <MessageList label={label} items={items} unreadOnly={unreadOnly} selected={selected}
        loading={email && live.loading} error={email && live.error} onRetry={live.refresh}
        pagination={email ? { page, hasMore: live.hasMore, change: changePage } : undefined}
        animationKey={`${folder}-${page}-${unreadOnly}-${listRevision}`}
        onFilter={filter} onRefresh={refresh}
        onSelect={selectMessage} onSelectAll={(event) => setSelected(new Set(event.target.checked ? items.map(({ id }) => id) : []))}
        onStar={star} onOpen={(id) => readMessage(items.find((item) => item.id === id))}
        onTrash={(ids) => moveMessages(ids, 'trash')}
      />}
    </main>
    {notice && <div className="notice" role="status" key={notice}>{notice}</div>}
    {compose && <ComposeDialog session={compose} live={Boolean(email)} onClose={() => setCompose(null)}
      onAutosave={demo.autosave} onSave={saveMessage} />}
  </div>;
}
