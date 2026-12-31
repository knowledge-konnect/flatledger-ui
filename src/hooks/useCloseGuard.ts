import { useEffect, useRef, useState } from 'react';

let openPanels = 0;

/**
 * For anything that opens over a page.
 * The browser's back button closes it instead of leaving the page, and if something
 * was typed, it asks before closing.
 */
export function useCloseGuard(isOpen: boolean, onClose: () => void, dirty?: boolean) {
  const [typed, setTyped] = useState(false);
  const [asking, setAsking] = useState(false);
  const unsaved = dirty ?? typed;

  const tryClose = () => (unsaved ? setAsking(true) : onClose());
  const latest = useRef({ tryClose, unsaved });
  latest.current = { tryClose, unsaved };

  useEffect(() => {
    if (!isOpen) return;
    setTyped(false);
    setAsking(false);

    // One extra step in the history, for the back button to take away.
    const addStep = () => window.history.pushState({ ...window.history.state, panel: true }, '');
    openPanels += 1;
    if (!window.history.state?.panel) addStep();

    const onBack = () => {
      if (latest.current.unsaved) addStep();
      latest.current.tryClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && latest.current.tryClose();
    window.addEventListener('popstate', onBack);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('popstate', onBack);
      document.removeEventListener('keydown', onKey);
      openPanels -= 1;
      // Closed without the back button: take the extra step away, unless another panel opened.
      setTimeout(() => {
        if (openPanels === 0 && window.history.state?.panel) window.history.back();
      });
    };
  }, [isOpen]);

  return { tryClose, asking, markTyped: () => setTyped(true), stay: () => setAsking(false) };
}
