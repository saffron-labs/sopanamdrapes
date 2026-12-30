import { useEffect, useRef } from 'react';

/**
 * Back closes the open panel instead of leaving the page (Android's Back button, a swipe, the browser's arrow).
 * An open panel adds one history entry. Back takes it away and closes the panel; closing the panel any other way takes it away too.
 */
const panels = [];
let ignore = 0;
let listening = false;

function onPop() {
  if (ignore) {
    ignore -= 1;
    return;
  }
  const top = panels.pop();
  if (top) top.close();
  // An entry left behind by a link inside a panel: step over it, so one press of Back is one page.
  else if (history.state?.sdPanel) history.back();
}

export function useBackClose(open, close) {
  const latest = useRef(close);
  useEffect(() => {
    latest.current = close;
  });
  useEffect(() => {
    if (!open) return undefined;
    if (!listening) {
      listening = true;
      addEventListener('popstate', onPop);
    }
    const panel = { close: () => latest.current() };
    // A moment later, so React's double run in development adds one entry, not two.
    const t = setTimeout(() => {
      history.pushState({ ...history.state, sdPanel: true }, '');
      panels.push(panel);
    });
    return () => {
      clearTimeout(t);
      const at = panels.indexOf(panel);
      if (at < 0) return;
      panels.splice(at, 1);
      if (history.state?.sdPanel) {
        ignore += 1;
        history.back();
      }
    };
  }, [open]);
}
