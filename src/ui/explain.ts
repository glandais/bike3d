import type { Explanation } from "../i18n/en.ts";
import { onLanguage, t } from "../i18n/i18n.ts";
import { byId, create } from "./controls.ts";

/** Around the explanation, px */
const GAP = 8;

/** Safari 16 and Firefox 124 do not have it: there, no field has its help */
export const hasPopover = (): boolean => "popover" in HTMLElement.prototype;

/** The button of the explanation which is shown */
let opener: HTMLElement | null = null;

/** Beside its panel, so that the settings can still be read, or else around it */
function place(box: HTMLElement, button: HTMLElement): void {
  const { width, height } = box.getBoundingClientRect();
  const at = button.getBoundingClientRect();
  const panel = button
    .closest("#panel, #finder, #hud")
    ?.getBoundingClientRect();
  let left = panel ? panel.right + GAP : Infinity;
  if (panel && left + width > innerWidth - GAP) left = panel.left - GAP - width;
  let top = at.top - GAP;
  if (left < GAP || !panel) {
    left = at.left;
    top = at.bottom + GAP;
    if (top + height > innerHeight - GAP) top = at.top - GAP - height;
  }
  const within = (v: number, max: number) => Math.max(GAP, Math.min(v, max));
  box.style.left = `${within(left, innerWidth - GAP - width)}px`;
  box.style.top = `${within(top, innerHeight - GAP - height)}px`;
}

function fill(box: HTMLElement, title: string, content: Explanation): void {
  const { text, more, less, usual } = content;
  const rows = [
    [`↑ ${t.explain.more}`, more],
    [`↓ ${t.explain.less}`, less],
    [t.explain.usual, usual],
  ].filter(([, value]) => value) as [string, string][];
  box.replaceChildren(
    create("h2", { id: "explanation-title" }, title),
    create("p", {}, text),
    create(
      "dl",
      {},
      ...rows.flatMap(([name, value]) => [
        create("dt", {}, name),
        create("dd", {}, value),
      ]),
    ),
  );
}

/** A small button which explains a field; to create once, as it stays */
export function explainButton(
  label: () => string,
  content: () => Explanation,
): HTMLButtonElement {
  const box = byId("explanation");
  const button = create("button", { type: "button", className: "explain" });
  onLanguage(() => {
    const name = t.explain.title(label());
    button.title = name;
    button.setAttribute("aria-label", name);
  });
  button.setAttribute("aria-haspopup", "dialog");
  if (!hasPopover()) {
    button.hidden = true;
    return button;
  }
  // A press on such a button does not close the box before the click
  button.popoverTargetElement = box;
  button.addEventListener("click", (e) => {
    // The same box is used by every button: it is not only shown or hidden
    e.preventDefault();
    const again = opener === button && box.matches(":popover-open");
    box.hidePopover();
    if (again) return;
    opener = button;
    fill(box, label(), content());
    box.showPopover();
    box.scrollTop = 0;
    place(box, button);
  });
  return button;
}

/** The explanation does not follow its button: it closes when this one moves */
export function setupExplanations(): void {
  const box = byId("explanation");
  if (!hasPopover()) {
    box.hidden = true;
    return;
  }
  window.addEventListener("resize", () => box.hidePopover());
  document.addEventListener(
    "scroll",
    (e) => {
      if (e.target !== box) box.hidePopover();
    },
    { capture: true, passive: true },
  );
}
