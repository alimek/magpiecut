import { useEffect, useEffectEvent } from "react";
import type { RefObject } from "react";

/** These use Space themselves. A clip on the timeline doesn't, so Space plays there. */
const CONTROLS =
  'button, input, textarea, select, a[href], summary, [contenteditable]:not([contenteditable="false"])';
const OPEN_POPUPS = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

const isElement = (target: EventTarget | null): target is Element =>
  target !== null && "closest" in target;

/** Space does nothing on the open tab, where focus goes after a button disappears. */
const isIdle = (target: Element) =>
  target === document.body || target.matches('[role="tab"][aria-selected="true"]');

/** Space plays the film when focus is in the editor or nowhere, but not on a control. */
export function useSpaceToPlay(editor: RefObject<HTMLElement | null>, toggle: () => void) {
  const handleKey = useEffectEvent((event: KeyboardEvent) => {
    const { target } = event;
    if (
      event.code !== "Space" ||
      event.repeat ||
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      !isElement(target) ||
      !(isIdle(target) || (editor.current?.contains(target) && !target.closest(CONTROLS))) ||
      document.querySelector(OPEN_POPUPS) !== null
    ) {
      return;
    }
    event.preventDefault();
    toggle();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
