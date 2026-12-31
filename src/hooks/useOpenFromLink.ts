import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Opens a page's form when the link has ?add=1. The link is cleaned, so a refresh does not open it again. */
export function useOpenFromLink(ready: boolean, open: () => void) {
  const [params, setParams] = useSearchParams();
  const asked = params.has('add');
  useEffect(() => {
    if (!asked || !ready) return;
    setParams((p) => { p.delete('add'); return p; }, { replace: true });
    open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked, ready]);
}
