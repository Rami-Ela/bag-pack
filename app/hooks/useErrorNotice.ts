"use client";

import { useSyncExternalStore } from "react";

// Keys of the "errors" messages namespace a failed write can show.
export type ErrorNoticeKey =
  | "createTrip"
  | "addItem"
  | "saveChange"
  | "deleteFailed";

const VISIBLE_MS = 4000;

// A counter in the notice, so the same error twice in a row still replays the toast.
export type ErrorNotice = { key: ErrorNoticeKey; id: number };

let notice: ErrorNotice | null = null;
let nextId = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function setNotice(next: ErrorNotice | null) {
  notice = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Outside React, so the query client and the deferred deletion can call it.
export function notifyError(key: ErrorNoticeKey) {
  clearTimeout(timer);
  setNotice({ key, id: nextId++ });
  timer = setTimeout(() => setNotice(null), VISIBLE_MS);
}

export function dismissErrorNotice() {
  clearTimeout(timer);
  setNotice(null);
}

export function useErrorNotice() {
  return useSyncExternalStore(
    subscribe,
    () => notice,
    () => null,
  );
}
