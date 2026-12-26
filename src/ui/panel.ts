import { byId } from "./controls.ts";

/** Foldable settings; tells how much of the scene the panels hide */
export function setupPanels(
  onInsets: (left: number, right: number) => void,
): void {
  const panel = byId("panel");
  const content = byId("panel-content");
  const button = byId("fold");
  const finder = byId("finder");
  const isNarrow = () => window.innerWidth < 2 * panel.offsetWidth;
  const notify = () => {
    const folded = content.hidden || isNarrow();
    onInsets(
      folded ? 0 : panel.offsetLeft + panel.offsetWidth,
      finder.hidden ? 0 : window.innerWidth - finder.offsetLeft,
    );
  };
  const toggle = (open: boolean) => {
    content.hidden = !open;
    button.textContent = open ? "▲" : "▼";
    button.setAttribute("aria-expanded", String(open));
    notify();
  };
  button.addEventListener("click", () => toggle(content.hidden === true));
  window.addEventListener("resize", notify);
  new MutationObserver(notify).observe(finder, { attributeFilter: ["hidden"] });
  toggle(!isNarrow());
}
