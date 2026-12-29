import { useSyncExternalStore } from "react";

/** A value that changes many times a second. Only what uses it is drawn again. */
export interface LiveValue<Value> {
  readonly get: () => Value;
  readonly set: (next: Value) => void;
  readonly subscribe: (listener: () => void) => () => void;
}

export function createLiveValue<Value>(initial: Value): LiveValue<Value> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** With `pick`, draws again only when the picked part changes. It has to be a plain value. */
export function useLiveValue<Value, Part = Value>(
  live: LiveValue<Value>,
  pick: (value: Value) => Part,
): Part {
  return useSyncExternalStore(live.subscribe, () => pick(live.get()));
}
