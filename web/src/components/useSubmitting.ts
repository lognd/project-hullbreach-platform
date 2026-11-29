import { useCallback, useRef, useState } from "react";

// frob:doc docs/index.md#double-submit-guard
/** Guards a form action against double submits: `run(task)` ignores calls while one is in flight, and `pending` drives the disabled button and its "..." label. */
export function useSubmitting(): {
  pending: boolean;
  run: (task: () => Promise<void>) => Promise<void>;
} {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const run = useCallback(async (task: () => Promise<void>): Promise<void> => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    try {
      await task();
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }, []);
  return { pending, run };
}
