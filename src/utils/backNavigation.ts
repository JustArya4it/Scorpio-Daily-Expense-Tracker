type BackHandlerEntry = {
  id: string;
  closeFn: () => void;
};

declare global {
  interface Window {
    __scorpioBackHandled?: boolean;
  }
}

const backStack: BackHandlerEntry[] = [];
let listenerInitialized = false;

function ensureBackListener() {
  if (listenerInitialized || typeof window === 'undefined') return;
  listenerInitialized = true;

  window.addEventListener('scorpioBackPress', () => {
    window.__scorpioBackHandled = false;

    const top = backStack.pop();
    if (top) {
      window.__scorpioBackHandled = true;
      top.closeFn();
      return;
    }

    const hash = window.location.hash;
    if (hash && hash !== '#/' && hash !== '#') {
      window.__scorpioBackHandled = true;
      window.location.hash = '#/';
    }
  });
}

export function registerBackHandler(id: string, closeFn: () => void): () => void {
  ensureBackListener();

  const existingIdx = backStack.findIndex(entry => entry.id === id);
  if (existingIdx !== -1) {
    backStack.splice(existingIdx, 1);
  }
  backStack.push({ id, closeFn });

  return () => {
    const idx = backStack.findIndex(entry => entry.id === id);
    if (idx !== -1) {
      backStack.splice(idx, 1);
    }
  };
}
