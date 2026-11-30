// The one place the web app writes to the console. Everything else logs through
// createLogger, so output is namespaced, greppable in devtools and swappable.

/** A tagged logger: info for state changes and boundaries, warn for failures. */
export interface Logger {
  info(message: string, detail?: unknown): void;
  warn(message: string, error?: unknown): void;
}

/** Builds a logger whose every line starts with `tag` (for example "[session]"). */
export function createLogger(tag: string): Logger {
  return {
    info(message, detail) {
      if (detail === undefined) {
        console.info(`${tag} ${message}`);
      } else {
        console.info(`${tag} ${message}`, detail);
      }
    },
    warn(message, error) {
      if (error === undefined) {
        console.warn(`${tag} ${message}`);
      } else {
        console.warn(`${tag} ${message}`, error);
      }
    },
  };
}
