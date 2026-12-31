import { type RefObject, useEffect } from "react";

/** A window under a button shuts by a press beside it and by Escape, which gives the keyboard back to its button. */
export function useShut(box: RefObject<HTMLDetailsElement | null>) {
  useEffect(() => {
    const shut = (e: Event) => {
      const b = box.current;
      if (!b?.open || (e instanceof KeyboardEvent ? e.key !== "Escape" : b.contains(e.target as Node))) return;
      if (e instanceof KeyboardEvent && b.contains(document.activeElement)) b.querySelector("summary")?.focus();
      b.open = false;
    };
    document.addEventListener("pointerdown", shut); document.addEventListener("keydown", shut);
    return () => { document.removeEventListener("pointerdown", shut); document.removeEventListener("keydown", shut); };
  }, [box]);
}
