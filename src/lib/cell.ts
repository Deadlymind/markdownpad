import { useSyncExternalStore } from "react";

/** A value that can be watched. The parts of the editor that are not React keep what they know in one. */
export class Cell<T> {
  private value: T;
  private readonly first: T;
  private readonly listeners = new Set<() => void>();

  constructor(value: T) {
    this.value = value;
    this.first = value;
  }

  get = (): T => this.value;
  /** What the page was built with, for the first render in the browser. */
  start = (): T => this.first;

  set = (value: T): void => {
    if (Object.is(value, this.value)) return;
    this.value = value;
    for (const listener of this.listeners) listener();
  };

  watch = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
}

export const useCell = <T,>(cell: Cell<T>): T => useSyncExternalStore(cell.watch, cell.get, cell.start);
