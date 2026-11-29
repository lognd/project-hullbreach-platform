import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "@/App";

// App's job changed from rendering the landing page itself to being the page
// shell (Header/Outlet/Footer, see docs/design/sprint-1.md sec.6) once
// T-0044 added routing; the landing heading now lives in router.tsx's
// Landing route (covered by web/tests/unit/Header.test.tsx's "router"
// describe block), so this smoke test asserts the shell responsibility that
// replaced it instead.
describe("App", () => {
  // frob:tests web/src/App.tsx::App kind="unit"
  it("renders the header and footer landmarks around the routed content", () => {
    render(<App />);
    expect(screen.getByRole("banner")).toBeInTheDocument();
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
  });

  // frob:tests web/src/App.tsx::App kind="unit"
  it("shows the cookie notice in the shell", () => {
    render(<App />);
    expect(
      screen.getByRole("region", { name: "Cookie notice" }),
    ).toBeInTheDocument();
  });

  // frob:tests web/src/App.tsx::App kind="unit"
  it("starts with a skip link that targets the main landmark id", () => {
    render(<App />);
    const skip = screen.getByRole("link", { name: "Skip to content" });
    expect(skip).toHaveAttribute("href", "#main");
    expect(document.querySelector("a")).toBe(skip);
  });
});
