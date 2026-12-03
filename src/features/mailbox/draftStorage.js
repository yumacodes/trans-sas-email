const storageKey = 'trans-sas-webmail.demo-drafts.v1';

export function loadDrafts() {
  try {
    const data = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.filter((draft) => draft?.folder === 'drafts' && typeof draft.id === 'string' &&
      ['sender', 'address', 'subject', 'body', 'date'].every((key) => typeof draft[key] === 'string'));
  } catch {
    return [];
  }
}

export function writeDraft(draft, id) {
  try {
    const remaining = loadDrafts().filter((item) => item.id !== id);
    window.localStorage.setItem(storageKey, JSON.stringify(draft ? [draft, ...remaining] : remaining));
    return true;
  } catch {
    return false;
  }
}
