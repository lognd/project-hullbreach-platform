// Console logging for the ship designer, namespaced so it is greppable in devtools.
import { createLogger } from "@/logging/logger";

const log = createLogger("[designs]");

/** Logs a state change or boundary crossing (load, save, delete, navigation). */
export function logInfo(message: string, detail?: unknown): void {
  log.info(message, detail);
}

/** Logs a failure that the UI also shows to the player. */
export function logWarn(message: string, error: unknown): void {
  log.warn(message, error);
}
