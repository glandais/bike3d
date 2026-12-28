import { create } from "./controls.ts";

/** Something long, with its card over the scene */
export interface Task {
  /**
   * What is computed now. The bar goes to a share of the whole during the time
   * it usually takes, ms: it still moves when the page is too busy to draw.
   */
  step(label: string, share: number, duration: number): void;
  end(): void;
}

/** The cards of what takes time; a fast task ends before its card is seen */
export class Progress {
  private readonly element: HTMLElement;

  constructor(element: HTMLElement) {
    this.element = element;
  }

  start(title: string): Task {
    // The first task goes on with the card of the page which loads
    const first = this.element.querySelector(".loading");
    const step = create("p", { className: "step" });
    // The name of the task is enough for a screen reader, the bar has the rest
    step.setAttribute("aria-live", "off");
    const fill = create("i");
    const bar = create("div", { className: "bar" }, fill);
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuenow", "0");
    bar.setAttribute("aria-label", title);
    const card = create(
      "div",
      { className: first ? "task" : "task late" },
      create("p", {}, title),
      bar,
      step,
    );
    let reached = 0;
    if (first) first.replaceWith(card);
    else this.element.append(card);
    return {
      step(label, share, duration) {
        step.textContent = label;
        bar.setAttribute("aria-valuetext", label);
        bar.setAttribute("aria-valuenow", String(Math.round(100 * reached)));
        reached = share;
        fill.style.transitionDuration = `${Math.round(duration)}ms`;
        fill.style.transform = `scaleX(${share})`;
      },
      end: () => card.remove(),
    };
  }
}

/** Longest wait for an image, ms: there is none in a hidden tab */
const NO_IMAGE = 100;

/** Once what was written on the page can be seen */
export function painted(): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, NO_IMAGE);
    requestAnimationFrame(() => {
      clearTimeout(timer);
      // After the image of this frame
      setTimeout(resolve);
    });
  });
}
