"use client";

import { useEffect, useState } from "react";

// A visual viewport this much shorter than with the keyboard closed means the keyboard is open.
const KEYBOARD_MIN_HEIGHT = 100;

// Height of the area actually visible above the on-screen keyboard, or null when it is closed.
// iOS ignores `interactive-widget=resizes-content`: instead of shrinking the page when the
// keyboard opens, it pans the whole page up and pushes the header off screen. Sizing the app
// to the visual viewport and resetting the scroll once, when the keyboard has opened, keeps the
// header in place. Only `resize` is listened to: resetting on every `scroll` fought the pan iOS
// runs to reveal the focused input, and the page jumped back and forth.
// With the keyboard closed, callers keep 100dvh: overriding it at launch brings back the iOS 26
// blur over the status bar in standalone mode.
//
// The keyboard is detected against the tallest visual viewport seen at the current width, not
// against window.innerHeight: browsers that honour `resizes-content` shrink innerHeight along
// with the visual viewport, so the gap between the two stays near zero with the keyboard open.
// A width change (rotation) starts a new reference.
export function useVisualViewportHeight(): number | null {
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    let referenceWidth = viewport.width;
    let closedHeight = viewport.height;

    const update = () => {
      if (viewport.width !== referenceWidth) {
        referenceWidth = viewport.width;
        closedHeight = viewport.height;
      }
      closedHeight = Math.max(closedHeight, viewport.height);
      const keyboardOpen = closedHeight - viewport.height > KEYBOARD_MIN_HEIGHT;
      setHeight(keyboardOpen ? viewport.height : null);
      if (keyboardOpen && window.scrollY !== 0) window.scrollTo(0, 0);
    };
    update();
    viewport.addEventListener("resize", update);
    return () => viewport.removeEventListener("resize", update);
  }, []);

  return height;
}
