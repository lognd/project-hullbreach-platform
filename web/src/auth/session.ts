import { useSyncExternalStore } from "react";
import { onUnauthorized } from "@/api/auth";
import { fetchMe } from "@/api/me";
import { navigate } from "@/components/navigate";
import { createLogger } from "@/logging/logger";

const log = createLogger("[session]");

// frob:doc docs/index.md#session-persistence
/** The signed-in user's session, held in memory only; token is "" when restored from the HttpOnly cookie. */
export type StoredSession = {
  token: string;
  userId: string;
  username: string;
  role: string;
};

// frob:invariant INV-006
// The bearer token lives only in this module-scoped variable: never in localStorage,
// sessionStorage or a script-readable cookie, so injected script cannot read it back.
// A reload keeps the user signed in through the server's HttpOnly session cookie
// (restoreSession below), which page script cannot read either.
let current: StoredSession | null = null;

/** localStorage key for a non-secret "this browser signed in" flag; it lets a first visit skip the GET /api/v1/me probe that would log a 401 in the console. */
export const SESSION_HINT_KEY = "hullbreach.session-hint";

/** Writes (on=true) or removes the hint flag; blocked storage just means the probe runs every load. */
function setHint(on: boolean): void {
  try {
    if (on) {
      window.localStorage.setItem(SESSION_HINT_KEY, "1");
    } else {
      window.localStorage.removeItem(SESSION_HINT_KEY);
    }
  } catch (error) {
    // Storage blocked: fall back to always probing.
    log.warn("session hint storage is blocked; the session probe will always run", error);
  }
}

/** True when the hint is set, or when storage is unreadable (so the probe still runs). */
function hasHint(): boolean {
  try {
    return window.localStorage.getItem(SESSION_HINT_KEY) !== null;
  } catch (error) {
    log.warn("session hint storage is unreadable; probing anyway", error);
    return true;
  }
}
const listeners = new Set<() => void>();

/** Replaces the in-memory session and notifies every subscribed hook. */
function setCurrent(next: StoredSession | null): void {
  current = next;
  listeners.forEach((listener) => listener());
}

/** Registers a change listener for useSyncExternalStore; returns its unsubscribe. */
function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// frob:doc docs/index.md#session-persistence
/** Keeps the given session in memory (never in web storage) for this page load. */
export function saveSession(session: StoredSession): void {
  setHint(true);
  setCurrent(session);
}

// frob:doc docs/index.md#session-persistence
/** Returns the in-memory session, or null when signed out or after a reload. */
export function loadSession(): StoredSession | null {
  return current;
}

// frob:doc docs/index.md#session-persistence
/** Drops the in-memory session, e.g. on logout. */
export function clearSession(): void {
  setHint(false);
  setCurrent(null);
}

// frob:doc docs/index.md#session-persistence
/** React hook exposing the current session, re-rendering on login, logout and profile updates. */
export function useSession(): StoredSession | null {
  return useSyncExternalStore(subscribe, loadSession, loadSession);
}

/** Restore-on-load budget: short so a dead server delays first paint only briefly. */
const RESTORE_TIMEOUT_MS = 3_000;

// frob:ticket 01M4GS9A33TBP96SJ646TZCHZ0
// frob:doc docs/index.md#session-persistence
/** Restores the session after a reload from the HttpOnly cookie via GET /api/v1/me; resolves true when signed in, false (staying signed out) on any failure or when this browser never signed in (no request is made, so anonymous visitors see no 401). */
export async function restoreSession(): Promise<boolean> {
  if (!hasHint()) {
    return false;
  }
  try {
    const me = await fetchMe("", RESTORE_TIMEOUT_MS);
    saveSession({ token: "", userId: me.id, username: me.username, role: me.role });
    return true;
  } catch (error) {
    log.info("no session to restore from the cookie", error);
    setHint(false);
    return false;
  }
}

// frob:doc docs/index.md#session-expiry
/** Handles a 401 on an authenticated call: drops the dead session and sends the user to /login with an "expired" message and a way back; a no-op when already signed out. */
export function expireSession(): void {
  if (current === null) {
    return;
  }
  const back = `${window.location.pathname}${window.location.search}`;
  clearSession();
  navigate(`/login?expired=1&next=${encodeURIComponent(back)}`);
}

onUnauthorized(expireSession);
