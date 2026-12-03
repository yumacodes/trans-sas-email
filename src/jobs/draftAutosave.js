export function createDraftAutosave(save, delay = 450) {
  let timer;
  let pending;

  function cancel() {
    clearTimeout(timer);
    pending = undefined;
  }

  function flush() {
    const value = pending;
    cancel();
    if (value !== undefined) save(value);
  }

  return {
    schedule(value) {
      clearTimeout(timer);
      pending = value;
      timer = setTimeout(flush, delay);
    },
    flush,
    cancel,
  };
}
