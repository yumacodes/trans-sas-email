import { useCallback, useState } from 'react';
import { messages as sampleMessages } from '../../messages';
import { loadDrafts, writeDraft } from './draftStorage';

export function useMailbox({ enabled }) {
  const [messages, setMessages] = useState(() => enabled ? [...loadDrafts(), ...sampleMessages] : []);

  function updateMessage(id, update) {
    setMessages((previous) => previous.map((item) => item.id === id ? update(item) : item));
  }

  const autosave = useCallback((value, id) => {
    const draft = value ? { ...value, id } : null;
    const persisted = writeDraft(draft, id);
    setMessages((previous) => {
      const remaining = previous.filter((item) => item.id !== id);
      return draft ? [draft, ...remaining] : remaining;
    });
    return persisted;
  }, []);

  function sendPreview(value, id) {
    writeDraft(null, id);
    setMessages((previous) => [{ ...value, id }, ...previous.filter((item) => item.id !== id)]);
  }

  function trash(ids) {
    for (const message of messages) {
      if (message.folder === 'drafts' && ids.has(message.id)) writeDraft(null, message.id);
    }
    setMessages((previous) => previous.map((item) => ids.has(item.id) ? { ...item, folder: 'trash' } : item));
  }

  return { messages, updateMessage, autosave, sendPreview, trash };
}
