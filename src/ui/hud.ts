import { create } from "./controls.ts";

export interface HudValues {
  speed: string;
  /** Label and value; small screens only show the first ones */
  rows: [label: string, value: string][];
  /** What is wrong */
  alerts: string[];
  debug: string[];
}

function write(element: Element, text: string): void {
  if (element.textContent !== text) element.textContent = text;
}

/** The numbers over the scene, written at each frame */
export class Hud {
  private readonly speed = create("div", { className: "speed" });
  private readonly rows = create("dl");
  private readonly alerts = create("ul");
  private readonly debug = create("pre");

  constructor(element: HTMLElement) {
    this.alerts.setAttribute("role", "status");
    element.append(this.speed, this.rows, this.alerts, this.debug);
  }

  show({ speed, rows, alerts, debug }: HudValues): void {
    write(this.speed, speed);
    this.fill(this.rows, rows.flat(), (i) => (i % 2 ? "dd" : "dt"));
    this.fill(this.alerts, alerts, () => "li");
    write(this.debug, debug.join("\n"));
    this.debug.hidden = !debug.length;
  }

  private fill(
    parent: HTMLElement,
    texts: string[],
    tag: (index: number) => "dt" | "dd" | "li",
  ): void {
    texts.forEach((text, i) =>
      write(parent.children[i] ?? parent.appendChild(create(tag(i))), text),
    );
    while (parent.children.length > texts.length) parent.lastChild!.remove();
  }
}
