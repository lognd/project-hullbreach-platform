import { AppLink } from "@/components/AppLink";
import { StatusIndicator } from "@/components/StatusIndicator";

// frob:doc docs/index.md#routing-and-page-shell
/** Site footer with links to the cookie notice and data policy pages. */
export function Footer() {
  return (
    <footer className="flex flex-wrap items-center gap-x-space-16 gap-y-space-8 border-t border-line bg-paper px-space-16 py-space-12 text-font-size-12 text-muted sm:px-space-24">
      <span className="w-full font-mono uppercase tracking-widest sm:mr-auto sm:w-auto">
        Class project // pre-release
      </span>
      <StatusIndicator />
      <AppLink
        href="/cookie-policy"
        className="inline-flex items-center py-space-16 underline underline-offset-4 hover:text-ink"
      >
        Cookie policy
      </AppLink>
      <AppLink
        href="/data-policy"
        className="inline-flex items-center py-space-16 underline underline-offset-4 hover:text-ink"
      >
        Data policy
      </AppLink>
    </footer>
  );
}
