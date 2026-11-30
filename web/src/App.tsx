import { Outlet } from "react-router-dom";
import { Header } from "@/components/Header";
import { CookieNotice } from "@/components/CookieNotice";
import { Footer } from "@/components/Footer";

// frob:doc docs/index.md#routing-and-page-shell
/** Page shell: header and footer wrap whichever route matched (or nothing, outside a router). */
export function App() {
  return (
    <div className="flex min-h-screen flex-col bg-paper font-base text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-space-16 focus:top-space-16 focus:z-toast focus:border focus:border-accent focus:bg-paper focus:px-space-16 focus:py-space-12 focus:font-mono focus:text-font-size-14 focus:text-ink"
      >
        Skip to content
      </a>
      <Header />
      <div className="flex flex-1 flex-col">
        <Outlet />
      </div>
      <Footer />
      {/* frob:ticket 01M2H5T11GEGRR23QSDXER9PXR */}
      <CookieNotice />
    </div>
  );
}
