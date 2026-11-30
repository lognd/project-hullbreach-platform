import { useState } from "react";
import { AppLink } from "@/components/AppLink";
import { Button } from "@/components/Button";
import { Notice } from "@/components/Notice";

/** localStorage key holding the dismissal flag; named on the cookie policy page. */
export const COOKIE_NOTICE_KEY = "hullbreach.cookie-notice";

/** Value stored under COOKIE_NOTICE_KEY once the notice is dismissed. */
const DISMISSED = "dismissed";

/** True when the visitor already dismissed the notice; unreadable storage counts as not dismissed. */
function wasDismissed(): boolean {
  try {
    return window.localStorage.getItem(COOKIE_NOTICE_KEY) === DISMISSED;
  } catch {
    return false;
  }
}

/** Remembers the dismissal; storage that refuses the write just means the notice returns next visit. */
function rememberDismissal(): void {
  try {
    window.localStorage.setItem(COOKIE_NOTICE_KEY, DISMISSED);
  } catch {
    // Storage blocked (private mode or quota): hide for this page load only.
  }
}

// frob:ticket 01M2H5T11GEGRR23QSDXER9PXR
// frob:ticket 01M5VSBWBK5KZ4H6913F333GGC
// frob:doc docs/index.md#landing-and-policy-pages
/** A dismissible strip naming the one session cookie and the dismissal flag; hidden for good once dismissed. */
export function CookieNotice() {
  const [hidden, setHidden] = useState(wasDismissed);
  if (hidden) {
    return null;
  }
  return (
    <section
      aria-label="Cookie notice"
      style={{ maxHeight: "40vh" }}
      className="sticky bottom-space-0 z-overlay overflow-y-auto border-t border-line bg-paper px-space-16 py-space-8 sm:px-space-24"
    >
      <Notice tone="info">
        <p className="m-space-0 max-w-[40rem]">
          This site sets one strictly necessary session cookie to keep you signed in.
          Dismissing this notice stores one flag in your browser.{" "}
          <AppLink
            href="/cookie-policy"
            className="text-accent underline underline-offset-4 hover:text-ink"
          >
            Cookie policy
          </AppLink>
        </p>
        <Button
          onClick={() => {
            rememberDismissal();
            setHidden(true);
          }}
        >
          Dismiss
        </Button>
      </Notice>
    </section>
  );
}
