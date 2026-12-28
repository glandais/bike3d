import { onLanguage, t } from "../i18n/i18n.ts";
import { byId, create } from "./controls.ts";

/** What the mouse, the fingers and the keys do; returns how to show it */
export function setupHelp(): () => void {
  const dialog = byId<HTMLDialogElement>("help");
  onLanguage(() => {
    const close = create("button", { className: "wide" }, t.close);
    close.addEventListener("click", () => dialog.close());
    dialog.replaceChildren(
      create("h2", { id: "help-title" }, t.help.title),
      create(
        "dl",
        {},
        ...t.help.rows.flatMap(([keys, action]) => [
          create("dt", {}, keys),
          create("dd", {}, action),
        ]),
      ),
      close,
    );
  });
  dialog.addEventListener("click", (e) => {
    // The dialog itself: its backdrop, or the space around its texts
    if (e.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    const inside =
      e.clientX >= left &&
      e.clientX <= right &&
      e.clientY >= top &&
      e.clientY <= bottom;
    if (!inside) dialog.close();
  });
  const open = () => dialog.showModal();
  byId("help-button").addEventListener("click", open);
  return open;
}
