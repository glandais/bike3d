import { byId } from "./controls.ts";

/** Widths and heights of the scene hidden on each side, px */
export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Around the panels, px */
const GAP = 12;
/** Below this width, the settings and the finder do not fit side by side */
const BOTH_PANELS = 1100;

// The same limits as in main.css
const phone = matchMedia("(max-width: 719px)");
const short = matchMedia("(max-height: 499px)");

const allTabs = () => [
  ...byId("tabs").querySelectorAll<HTMLElement>("[role=tab]"),
];

function select(chosen: HTMLElement): void {
  for (const tab of allTabs()) {
    const selected = tab === chosen;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    byId(tab.getAttribute("aria-controls")!).hidden = !selected;
  }
  byId("panes").scrollTop = 0;
}

/** Shows another tab, and leaves the focus on it */
export function selectTab(name: string): void {
  const tab = byId(`tab-${name}`);
  select(tab);
  tab.focus();
}

function setupTabs(): void {
  const tabs = allTabs();
  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(tab));
    tab.addEventListener("keydown", (e) => {
      const next = {
        ArrowLeft: i - 1,
        ArrowRight: i + 1,
        Home: 0,
        End: tabs.length - 1,
      }[e.key];
      if (next === undefined) return;
      // The arrows also shift gears
      e.preventDefault();
      const other = tabs[(next + tabs.length) % tabs.length];
      select(other);
      other.focus();
    });
  });
  select(tabs[0]);
}

/**
 * Settings on the left, or in a sheet at the bottom of a phone, and finder.
 * What is over the scene stays between them; tells how much of it is hidden.
 * Returns what to call when the photo mode, which hides them, starts or ends.
 */
export function setupPanels(onInsets: (insets: Insets) => void): () => void {
  const panel = byId("panel");
  const content = byId("panel-content");
  const button = byId("fold");
  const finder = byId("finder");
  const views = byId("views");
  const dock = byId("dock");
  const root = document.documentElement;

  const layout = () => {
    const { innerWidth, innerHeight } = window;
    const shooting = root.classList.contains("shooting");
    const open = !content.hidden && !shooting;
    const finding = !finder.hidden && !shooting;
    // The finder takes the place of the settings
    const covered = finding && innerWidth < BOTH_PANELS;
    panel.inert = covered;
    panel.classList.toggle("covered", covered);
    root.classList.toggle("sheet", phone.matches && (open || finding));

    let [left, right, bottom, start] = [GAP, GAP, GAP, 0];
    if (shooting) {
      // The whole page is for the image
    } else if (phone.matches) {
      const sheet = finding ? finder : panel;
      bottom = innerHeight - sheet.getBoundingClientRect().top + GAP;
    } else {
      const edge = panel.getBoundingClientRect().right;
      if (!covered && open) left = edge + GAP;
      // Only the top of the scene is beside the folded settings
      if (!covered && !open) start = edge;
      if (finding) {
        right = innerWidth - finder.getBoundingClientRect().left + GAP;
      }
    }
    for (const [name, size] of Object.entries({ left, right, bottom, start })) {
      root.style.setProperty(`--${name}`, `${size}px`);
    }
    const docked = dock.getBoundingClientRect();
    let top = views.getBoundingClientRect().bottom;
    // On a line of its own, the speed is over the bike; its alerts come and go
    const speed = byId("hud").querySelector(".speed")?.getBoundingClientRect();
    if (speed?.height && phone.matches && speed.top >= top) top = speed.bottom;
    onInsets({
      left: left - GAP,
      right: right - GAP,
      top,
      bottom: docked.height ? innerHeight - docked.top : bottom - GAP,
    });
  };
  const toggle = (open: boolean) => {
    content.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    layout();
  };
  const adapt = () => toggle(!phone.matches && !short.matches);
  button.addEventListener("click", () => toggle(content.hidden === true));
  phone.addEventListener("change", adapt);
  window.addEventListener("resize", layout);
  new MutationObserver(layout).observe(finder, { attributeFilter: ["hidden"] });
  const sizes = new ResizeObserver(layout);
  for (const element of [panel, views, dock]) sizes.observe(element);
  setupTabs();
  adapt();
  return layout;
}
