import type { Explanation } from "../i18n/en.ts";
import { t } from "../i18n/i18n.ts";
import { create } from "./controls.ts";
import { explainButton } from "./explain.ts";
import { live } from "./texts.ts";

type HudField = keyof typeof t.about.hud | "cadence" | "power";

export interface HudValues {
  speed: string;
  /** The ones which are not given are not shown */
  values: Partial<Record<HudField, string>>;
  /** What is wrong */
  alerts: string[];
  debug: string[];
}

/** In their order; small screens only show the first three */
const FIELDS: [HudField, () => string, (() => Explanation)?][] = [
  ["gear", () => t.hud.gear, () => t.about.hud.gear],
  ["ratio", () => t.hud.ratio, () => t.about.hud.ratio],
  ["development", () => t.hud.development, () => t.about.hud.development],
  ["skids", () => t.hud.skids, () => t.about.hud.skids],
  ["tensions", () => t.hud.tensions, () => t.about.hud.tensions],
  ["cadence", () => t.controls.cadence],
  ["power", () => t.controls.power],
];

function write(element: Element, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

/** The numbers over the scene, written at each frame */
export class Hud {
  private readonly speed = create("div", { className: "speed" });
  private readonly rows = FIELDS.map(([field, label, help]) => ({
    field,
    name: create(
      "dt",
      {},
      live(label),
      ...(help ? [explainButton(label, help)] : []),
    ),
    value: create("dd"),
  }));
  private readonly alerts = create("ul");
  private readonly debug = create("pre");

  constructor(element: HTMLElement) {
    this.alerts.setAttribute("role", "status");
    const rows = this.rows.flatMap(({ name, value }) => [name, value]);
    element.append(
      this.speed,
      create("dl", {}, ...rows),
      this.alerts,
      this.debug,
    );
  }

  show({ speed, values, alerts, debug }: HudValues): void {
    write(this.speed, speed);
    for (const { field, name, value } of this.rows) {
      const text = values[field];
      name.hidden = value.hidden = text === undefined;
      write(value, text ?? "");
    }
    this.showAlerts(alerts);
    write(this.debug, debug.join("\n"));
    this.debug.hidden = !debug.length;
  }

  private showAlerts(texts: string[]): void {
    const { alerts } = this;
    texts.forEach((text, i) =>
      write(alerts.children[i] ?? alerts.appendChild(create("li")), text),
    );
    while (alerts.children.length > texts.length) alerts.lastChild!.remove();
  }
}
