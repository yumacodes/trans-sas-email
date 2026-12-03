import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { FolderRail } from '../components/mailbox/FolderRail';
import { MailHeader } from '../components/mailbox/MailHeader';
import { MessageList } from '../components/mailbox/MessageList';
import { folders } from '../features/mailbox/folders';
import { useLiveMailbox } from '../features/mailbox/useLiveMailbox';

const ReadingPane = lazy(() => import('../components/mailbox/ReadingPane').then((module) => ({ default: module.ReadingPane })));
const ComposeDialog = lazy(() => import('../components/mailbox/ComposeDialog').then((module) => ({ default: module.ComposeDialog })));

export function InboxPage({ email, onSignOut }) {
  const [folder, setFolder] = useState('inbox');
  const [query, setQuery] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [foldersToggled, setFoldersToggled] = useState(false);
  const [compact, setCompact] = useState(() => matchMedia('(max-width: 780px)').matches);
  const [reading, setReading] = useState(null);
  const [selected, setSelected] = useState(new Set());
  const [compose, setCompose] = useState(null);
  const [notice, setNotice] = useState('');
  const [listRevision, setListRevision] = useState(0);
  const live = useLiveMailbox({ folder, query, unreadOnly });
  const search = useRef(null);
  const workspace = useRef(null);
  const restoreFocus = useRef(null);
  const noticeTimeout = useRef(null);
  const readerRequest = useRef(null);
  const mutating = useRef(false);
  const label = folders.find(({ id }) => id === folder).label;
  const items = live.items;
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
      workspace.current?.querySelector('[data-message-id="' + CSS.escape(String(restoreFocus.current)) + '"]')?.focus();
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

  function resetList() {
    clearReader();
    setSelected(new Set());
  }

  function changeFolder(value) {
    setFolder(value);
    setUnreadOnly(false);
    resetList();
    if (compact) setFoldersToggled(false);
  }

  async function readMessage(message) {
    readerRequest.current?.abort();
    setSelected(new Set());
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
      const warning = await live.move(ids, destination);
      flash(warning || success[destination], warning ? 8000 : 2800);
      setSelected(new Set());
      clearReader();
    });
  }

  async function saveMessage(value, id, source) {
    const warning = await live.save(value, source);
    flash(warning || (value.folder === 'sent' ? 'Message sent' : 'Saved to Drafts'), warning ? 10_000 : 2800);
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
    return withNotice(() => live.star(message));
  }

  function filter(value) {
    setUnreadOnly(value);
    resetList();
  }

  function refresh() {
    resetList();
    setListRevision((value) => value + 1);
    live.refresh();
  }

  const foldersOpen = compact ? foldersToggled : !foldersToggled;
  return <div className={'shell page-enter' + (foldersToggled ? ' folders-toggled' : '')}>
    <MailHeader searchRef={search} query={query} email={email} unreadOnly={unreadOnly} foldersOpen={foldersOpen}
      onSignOut={() => withNotice(onSignOut)}
      onToggleFolders={() => setFoldersToggled((value) => !value)}
      onQuery={(value) => { setQuery(value); resetList(); }}
      onFilter={filter}
    />
    <FolderRail current={folder} unread={live.unread} drafts={live.drafts} onFolder={changeFolder} onCompose={() => startCompose()} />
    {compact && foldersOpen && <button className="folder-backdrop" aria-label="Close folders" onClick={() => setFoldersToggled(false)} />}
    <main className="workspace" ref={workspace}>
      {reading && <Suspense fallback={<section className="reading card" aria-busy="true" />}>
        <ReadingPane message={reading.message} loading={reading.loading} error={reading.error}
          onRetry={() => readMessage(reading.message)}
          onBack={() => { restoreFocus.current = activeId; clearReader(); }}
          onTrash={() => moveMessages(new Set([activeId]), 'trash')}
          onHold={() => moveMessages(new Set([activeId]), reading.message.folder === 'hold' ? 'inbox' : 'hold')}
          onCompose={() => startCompose(reading.message)}
        />
      </Suspense>}
      {/* Kept mounted while a message is open so loaded pages and scroll position survive. */}
      <MessageList hidden={Boolean(reading)} label={label} items={items} unreadOnly={unreadOnly} selected={selected}
        loading={live.loading} error={live.error} onRetry={live.refresh}
        hasMore={live.hasMore} loadingMore={live.loadingMore} moreError={live.moreError} onLoadMore={live.loadMore}
        animationKey={`${folder}-${unreadOnly}-${listRevision}`}
        onFilter={filter} onRefresh={refresh}
        onSelect={selectMessage} onSelectAll={(event) => setSelected(new Set(event.target.checked ? items.map(({ id }) => id) : []))}
        onStar={star} onOpen={(id) => readMessage(items.find((item) => item.id === id))}
        onTrash={(ids) => moveMessages(ids, 'trash')}
      />
    </main>
    {notice && <div className="notice" role="status" key={notice}>{notice}</div>}
    {compose && <Suspense fallback={null}>
      <ComposeDialog session={compose} onClose={() => setCompose(null)} onSave={saveMessage} />
    </Suspense>}
  </div>;
}
