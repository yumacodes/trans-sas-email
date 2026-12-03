import { Inbox, RefreshCw, Star, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { IconButton } from '../ui/IconButton';
import { SenderAvatar } from './SenderAvatar';

function SkeletonRows() {
  return <div className="skeleton-list" role="status" aria-label="Loading messages">
    {Array.from({ length: 9 }, (_, index) => <div className="skeleton-row" key={index} style={{ '--i': index }}>
      <span className="skeleton dot" /><span className="skeleton dot" />
      <span className="skeleton" style={{ width: `${60 + (index * 37) % 40}%` }} />
      <span className="skeleton" style={{ width: `${55 + (index * 53) % 45}%` }} />
      <span className="skeleton" />
    </div>)}
  </div>;
}

export function MessageList({ hidden, label, items, unreadOnly, selected, animationKey, onFilter, onSelect, onSelectAll, onStar, onOpen, onTrash, onRefresh,
  hasMore, loadingMore, moreError, onLoadMore, loading, error, onRetry }) {
  const selectAll = useRef(null);
  const scroller = useRef(null);
  const sentinel = useRef(null);
  const [spinning, setSpinning] = useState(false);
  const allSelected = items.length > 0 && items.every(({ id }) => selected.has(id));
  useEffect(() => {
    selectAll.current.indeterminate = selected.size > 0 && !allSelected;
  }, [allSelected, selected]);

  // Fetch the next page once the end of the list comes within ~2 screens.
  useEffect(() => {
    const target = sentinel.current;
    if (!target || hidden || loading || error || !hasMore || moreError) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onLoadMore();
    }, { root: scroller.current, rootMargin: '0px 0px 600px 0px' });
    observer.observe(target);
    return () => observer.disconnect();
  }, [hidden, loading, error, hasMore, moreError, loadingMore, items.length, onLoadMore]);

  function refresh() {
    setSpinning(true);
    onRefresh();
  }

  const count = items.length;
  return <section className="inbox card" aria-label={label} hidden={hidden}>
    <h1 className="sr-only">{label}</h1>
    <div className="toolbar list-toolbar">
      <span className="checkbox-wrap">
        <input ref={selectAll} type="checkbox" aria-label="Select all visible messages" checked={allSelected} onChange={onSelectAll} />
      </span>
      {selected.size > 0
        ? <div className="bulk-actions" key="bulk">
          <IconButton label="Move selected messages to trash" icon={Trash2} onClick={() => onTrash(selected)} />
          <span aria-live="polite">{selected.size} selected</span>
        </div>
        : <div className="bulk-actions" key="plain">
          <IconButton label="Refresh mailbox" icon={RefreshCw} className={spinning ? 'spin-once' : ''}
            onClick={refresh} onAnimationEnd={() => setSpinning(false)} />
          <div className="segment" aria-label="Filter messages">
            <button aria-pressed={!unreadOnly} onClick={() => onFilter(false)}>All</button>
            <button aria-pressed={unreadOnly} onClick={() => onFilter(true)}>Unread</button>
          </div>
        </div>}
      <div className="list-meta">
        {!loading && !error && <span>{count.toLocaleString()}{hasMore ? '+' : ''} {count === 1 ? 'message' : 'messages'}</span>}
      </div>
    </div>
    <div className="message-list" key={animationKey} ref={scroller}>
      {loading && <SkeletonRows />}
      {error && <div className="mail-status">
        <p role="alert">{error}</p><button className="subtle" onClick={onRetry}>Try again</button>
      </div>}
      {!loading && !error && items.length === 0 && <div className="empty">
        <div className="empty-icon"><Inbox className="icon" aria-hidden="true" /></div>
        <strong>All clear</strong>
        <p>{unreadOnly ? 'No unread messages here.' : 'No messages in ' + label + '.'}</p>
      </div>}
      {items.map((message, index) => <div key={message.id} style={{ '--i': Math.min(index, 14) }}
        className={'row' + (message.unread ? ' unread' : '') + (selected.has(message.id) ? ' selected' : '')}>
        <span className="checkbox-wrap">
          <input type="checkbox" aria-label={'Select ' + message.subject} checked={selected.has(message.id)} onChange={() => onSelect(message.id)} />
        </span>
        <IconButton label={(message.starred ? 'Unstar ' : 'Star ') + message.subject} icon={Star}
          className={message.starred ? 'star starred' : 'star'} aria-pressed={message.starred} onClick={() => onStar(message.id)} />
        <button className="message" data-message-id={message.id} onClick={() => onOpen(message.id)}>
          <span className="sender">
            <SenderAvatar name={message.sender} /><span>{message.sender}</span>
          </span>
          <span className="summary">
            {message.unread && <span className="sr-only">Unread: </span>}
            <strong>{message.subject || '(No subject)'}</strong>{message.body && <span className="snippet"> - {message.body}</span>}
          </span>
          <time>{message.date}</time>
        </button>
        {message.folder !== 'trash' && <div className="row-actions">
          <IconButton label={'Move ' + (message.subject || 'message') + ' to trash'} icon={Trash2} onClick={() => onTrash(new Set([message.id]))} />
        </div>}
      </div>)}
      {!loading && !error && items.length > 0 && <div className="list-end" ref={sentinel}>
        {loadingMore ? <span className="loading-more" role="status"><span className="spinner" aria-hidden="true" /> Loading more messages…</span>
          : moreError ? <span className="loading-more" role="alert">{moreError} <button className="subtle" onClick={onLoadMore}>Try again</button></span>
          : hasMore ? <button className="subtle" onClick={onLoadMore}>Load more</button>
          : items.length > 20 && <span className="loading-more">You're all caught up</span>}
      </div>}
    </div>
  </section>;
}
