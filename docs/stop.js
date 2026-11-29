export function raceAbort(work, signal) {
  const task = Promise.resolve().then(() => work);
  if (!signal) return task;
  task.catch(() => {});
  let onAbort = null;
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(new DOMException('İptal edildi', 'AbortError'));
    if (signal.aborted) onAbort(); else signal.addEventListener('abort', onAbort, { once: true });
  });
  return Promise.race([task, aborted]).finally(() => signal.removeEventListener('abort', onAbort));
}

export function createStopGuard({ signal, hasOutput = () => false, activeTasks = [], hardStop = () => {}, grace = 300 } = {}) {
  let done = false;
  let onAbort = null;
  const stop = () => { try { hardStop(); } catch {} };
  const stopped = signal ? new Promise((_, reject) => {
    onAbort = () => {
      const abortedAt = Date.now();
      if (!hasOutput()) stop();
      else {
        const timer = setTimeout(() => {
          const newer = [...activeTasks].some((t) => t?.startedAt > abortedAt && !t.signal?.aborted);
          if (!done && !newer) stop();
        }, grace);
        timer.unref?.();
      }
      reject(new DOMException('İptal edildi', 'AbortError'));
    };
    if (signal.aborted) onAbort(); else signal.addEventListener('abort', onAbort, { once: true });
  }) : null;
  return {
    stopped,
    markDone() { done = true; },
    cleanup() { if (signal && onAbort) signal.removeEventListener('abort', onAbort); },
  };
}
