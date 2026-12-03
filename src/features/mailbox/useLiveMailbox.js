import { useCallback, useEffect, useRef, useState } from 'react';
import { mailRequest } from '../account/mailApi';

const empty = { items: [], hasMore: false, unread: 0, drafts: 0, page: 0 };

function merge(current, next) {
  const seen = new Set(current.map(({ id }) => id));
  return [...current, ...next.filter(({ id }) => !seen.has(id))];
}

// Loads a folder one page at a time: the first page on any change of folder,
// search or filter, and further pages when the list asks for more (scrolling).
export function useLiveMailbox({ folder, query, unreadOnly }) {
  const [result, setResult] = useState(empty);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [revision, setRevision] = useState(0);
  const generation = useRef(null);
  const busyMore = useRef(false);
  const latest = useRef(result);
  latest.current = result;

  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  const params = useCallback((page) => ({ folder, page, query: query.trim(), unread: unreadOnly ? '1' : '0' }),
    [folder, query, unreadOnly]);

  useEffect(() => {
    const controller = new AbortController();
    generation.current = controller;
    busyMore.current = false;
    setResult((current) => ({ ...current, items: [], hasMore: false, page: 0 }));
    setLoading(true);
    setLoadingMore(false);
    setError('');
    setMoreError('');
    const timeout = setTimeout(async () => {
      try {
        const response = await mailRequest('folder', { params: params(1), signal: controller.signal });
        if (!controller.signal.aborted) setResult({ ...response, page: 1 });
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query ? 250 : 0);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [params, query, revision]);

  const loadMore = useCallback(async () => {
    const controller = generation.current;
    const { hasMore, page } = latest.current;
    if (!controller || controller.signal.aborted || busyMore.current || !hasMore || page < 1) return;
    busyMore.current = true;
    setLoadingMore(true);
    setMoreError('');
    try {
      const response = await mailRequest('folder', { params: params(page + 1), signal: controller.signal });
      if (controller.signal.aborted) return;
      setResult((current) => ({
        ...response,
        items: merge(current.items, response.items),
        page: page + 1,
      }));
    } catch (failure) {
      if (!controller.signal.aborted) setMoreError(failure.message);
    } finally {
      if (!controller.signal.aborted) {
        busyMore.current = false;
        setLoadingMore(false);
      }
    }
  }, [params]);

  async function open(message, signal) {
    const detail = await mailRequest('message', { params: { id: message.id }, signal });
    if (message.unread) {
      setResult((current) => ({
        ...current,
        unread: message.folder === 'inbox' ? Math.max(0, current.unread - 1) : current.unread,
        items: unreadOnly ? current.items.filter(({ id }) => id !== message.id) :
          current.items.map((item) => item.id === message.id ? { ...item, unread: false } : item),
      }));
    }
    return detail;
  }

  async function star(message) {
    await mailRequest('star', { data: { id: message.id, starred: !message.starred } });
    setResult((current) => ({
      ...current,
      items: folder === 'starred' && message.starred
        ? current.items.filter((item) => item.id !== message.id)
        : current.items.map((item) => item.id === message.id ? { ...item, starred: !message.starred } : item),
    }));
  }

  async function move(ids, destination) {
    const outcome = await mailRequest('move', { data: { ids: [...ids], destination } });
    if (outcome.partial) {
      refresh();
      return 'Some messages could not be moved. The folder was refreshed.';
    }
    // Keep what is already loaded (and the scroll position): drop the moved rows.
    setResult((current) => {
      const removedUnread = folder === 'inbox' ? current.items.filter((item) => ids.has(item.id) && item.unread).length : 0;
      return {
        ...current,
        unread: Math.max(0, current.unread - removedUnread),
        drafts: folder === 'drafts' ? Math.max(0, current.drafts - ids.size) : current.drafts,
        items: current.items.filter((item) => !ids.has(item.id)),
      };
    });
    return '';
  }

  async function save(value, source) {
    const response = await mailRequest(value.folder === 'sent' ? 'send' : 'draft', {
      data: {
        address: value.address,
        subject: value.subject,
        body: value.body,
        replyTo: source && !['drafts', 'sent'].includes(source.folder) ? source.id : undefined,
        draft: source?.folder === 'drafts' ? source.id : undefined,
      },
    });
    refresh();
    return response.warning;
  }

  return { ...result, loading, loadingMore, error, moreError, refresh, loadMore, open, star, move, save };
}
