import { byId } from "./controls.ts";
import { hasPopover } from "./explain.ts";

/** What is typed in this field is not entered yet: it has its own undo */
function isEditing(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement &&
    ["text", "number"].includes(target.type) &&
    target.dataset.shown !== target.value
  );
}

/** The control which has the focus needs the keys for itself */
function needsKeys(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) {
    return !["range", "checkbox"].includes(target.type);
  }
  return target instanceof HTMLSelectElement;
}

export const isDialogOpen = (): boolean =>
  // An unknown pseudo-class would make the whole selector throw
  document.querySelector(
    hasPopover() ? "dialog[open], :popover-open" : "dialog[open]",
  ) !== null;

interface Actions {
  playPause: () => void;
  undo: () => void;
  redo: () => void;
  help: () => void;
  shoot: () => void;
}

/** The arrows, which shift gears, are in shifter.ts */
export function setupKeys({
  playPause,
  undo,
  redo,
  help,
  shoot,
}: Actions): void {
  document.addEventListener("keydown", (e) => {
    const { target } = e;
    if (e.defaultPrevented || e.altKey || isDialogOpen()) return;
    const act = (action: () => void) => {
      e.preventDefault();
      action();
    };
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (isEditing(target)) return;
      if (key === "z") act(e.shiftKey ? redo : undo);
      else if (key === "y") act(redo);
      return;
    }
    if (e.repeat || needsKeys(target)) return;
    // On a button, the space bar presses it
    const onControl =
      target instanceof HTMLElement &&
      target.closest("button, input, summary") !== null;
    if (key === "p" || (key === " " && !onControl)) act(playPause);
    if (key === "?") act(help);
    if (key === "c") act(shoot);
    // The place of the key: digits need Shift on a French keyboard
    const digit = e.code.match(/^(?:Digit|Numpad)([1-9])$/)?.[1];
    const views = byId("views").querySelectorAll<HTMLElement>(
      "button:not([hidden])",
    );
    const view = digit && views[Number(digit) - 1];
    if (view) act(() => view.click());
  });
}
