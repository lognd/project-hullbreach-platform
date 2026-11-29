// Console logging for the ship designer, namespaced so it is greppable in devtools.

const TAG = "[designs]";

/** Logs a state change or boundary crossing (load, save, delete, navigation). */
export function logInfo(message: string, detail?: unknown): void {
  if (detail === undefined) {
    console.info(`${TAG} ${message}`);
  } else {
    console.info(`${TAG} ${message}`, detail);
  }
}

/** Logs a failure that the UI also shows to the player. */
export function logWarn(message: string, error: unknown): void {
  console.warn(`${TAG} ${message}`, error);
}
