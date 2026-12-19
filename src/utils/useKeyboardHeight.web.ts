import { useEffect, useState } from 'react';

/**
 * How many pixels of the page bottom the on-screen keyboard covers, or 0 when it is hidden. The
 * browser's own bar above the keyboard (Chrome's passwords, cards and addresses) counts as well.
 *
 * Phone browsers lay the keyboard over the page without resizing it and report no keyboard
 * events. Only the visual viewport, the part of the page that can be seen, gets smaller.
 */
export function useKeyboardHeight(): number {
  const [coveredHeight, setCoveredHeight] = useState(measureCoveredHeight);

  useEffect(() => {
    const viewport = window.visualViewport;

    if (!viewport) {
      return;
    }

    const update = () => setCoveredHeight(measureCoveredHeight());

    update();
    // The browser can also move the visible part down the page, e.g. to show the focused field.
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);

    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);

  return coveredHeight;
}

function measureCoveredHeight(): number {
  const viewport = window.visualViewport;

  // Zoomed in with two fingers, the visible part is smaller without any keyboard.
  if (!viewport || viewport.scale > 1.01) {
    return 0;
  }

  const pageHeight = document.documentElement.clientHeight;
  return Math.max(0, Math.round(pageHeight - viewport.offsetTop - viewport.height));
}
