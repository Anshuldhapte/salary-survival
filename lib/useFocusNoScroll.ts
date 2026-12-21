import { useEffect, useRef } from "react";

/**
 * Focus a button on mount (so Enter works for keyboard players) WITHOUT scrolling to it.
 * Plain autoFocus scrolls long screens to the bottom on phones, hiding the score and tips.
 */
export function useFocusNoScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return ref;
}
