/** Changes which can be undone */
const LIMIT = 100;
/** Changes of a control which follow each other this fast are a single one, ms */
const MERGE = 800;

/** The states to go back to */
export class History<T> {
  /** What makes two states different */
  private readonly key: (value: T) => string;
  private entries: T[];
  private index = 0;
  private source: unknown = null;
  private time = -Infinity;

  constructor(first: T, key: (value: T) => string) {
    this.key = key;
    this.entries = [structuredClone(first)];
  }

  get canUndo(): boolean {
    return this.index > 0;
  }

  get canRedo(): boolean {
    return this.index < this.entries.length - 1;
  }

  /**
   * To call after each action, even if it changed nothing; now in ms. Tells
   * whether something changed.
   */
  record(value: T, source: unknown, now: number): boolean {
    if (this.key(value) === this.key(this.entries[this.index])) return false;
    const merged =
      source !== null &&
      source === this.source &&
      now - this.time < MERGE &&
      this.canUndo;
    if (!merged) this.index++;
    else if (this.key(value) === this.key(this.entries[this.index - 1])) {
      // The control is back where it was: there is nothing to undo
      this.entries.length = this.index--;
      this.source = null;
      return true;
    }
    this.entries.length = this.index;
    this.entries.push(structuredClone(value));
    if (this.entries.length > LIMIT + 1) {
      this.entries.shift();
      this.index--;
    }
    this.source = source;
    this.time = now;
    return true;
  }

  undo(): T | null {
    return this.canUndo ? this.go(-1) : null;
  }

  redo(): T | null {
    return this.canRedo ? this.go(1) : null;
  }

  private go(step: number): T {
    this.index += step;
    this.source = null;
    return structuredClone(this.entries[this.index]);
  }
}
