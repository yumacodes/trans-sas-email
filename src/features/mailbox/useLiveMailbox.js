import { useEffect, useState } from 'react';
import { mailRequest } from '../account/mailApi';

const empty = { items: [], hasMore: false, unread: 0, drafts: 0 };

export function useLiveMailbox({ enabled, folder, page, query, unreadOnly }) {
  const [result, setResult] = useState(empty);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision((value) => value + 1);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setResult((current) => ({ ...current, items: [], hasMore: false }));
    setLoading(true);
    setError('');
    const timeout = setTimeout(async () => {
      try {
        const response = await mailRequest('folder', {
          params: { folder, page, query: query.trim(), unread: unreadOnly ? '1' : '0' },
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setResult(response);
      } catch (error) {
        if (!controller.signal.aborted) setError(error.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query ? 250 : 0);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [enabled, folder, page, query, unreadOnly, revision]);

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
    if (folder === 'starred') return refresh();
    setResult((current) => ({
      ...current,
      items: current.items.map((item) => item.id === message.id ? { ...item, starred: !message.starred } : item),
    }));
  }

  async function move(ids, destination) {
    const outcome = await mailRequest('move', { data: { ids: [...ids], destination } });
    refresh();
    return outcome.partial ? 'Some messages could not be moved. The folder was refreshed.' : '';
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

  return { ...result, loading, error, refresh, open, star, move, save };
}
