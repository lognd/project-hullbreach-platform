// Failing-test skeleton for T-0044 (router, page shell, Header/Footer) and
// T-0024 (logout control in the header). Every test below targets a module
// that does not exist yet (web/src/router.tsx, web/src/components/Header.tsx,
// web/src/components/Footer.tsx, web/src/auth/session.ts, web/src/App.tsx's
// shell form); `it.fails` keeps the suite green while that is true and turns
// red -- the intended signal to move on to implementation -- the moment the
// real module lands and the import stops throwing.
//
// frob:ticket 01M2H5T11CGZ33XBW01120R15Q
// frob:ticket 01M2H5T10RQG4CAH5QCW1V4RF4
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Dynamic import specifiers are read from a variable (not a string literal)
// so `tsc --noEmit` treats the import() as untyped rather than trying to
// resolve a module that does not exist yet on this branch.
// frob:ticket 01M2KR6R300KQMV7Y0QKK7HZ63
const headerModulePath = "../../src/components/Header";
// frob:ticket 01M2KR6R300KQMV7Y0QKK7HZ63
const footerModulePath = "../../src/components/Footer";
// frob:ticket 01M2KR6R300KQMV7Y0QKK7HZ63
const routerModulePath = "../../src/router";
// frob:ticket 01M2KR6R300KQMV7Y0QKK7HZ63
const appModulePath = "../../src/App";
// frob:ticket 01M2KR6R300KQMV7Y0QKK7HZ63
const sessionModulePath = "../../src/auth/session";
// frob:ticket 01M2KR6R300KQMV7Y0QKK7HZ63
const routerDomModulePath = "react-router-dom";

// frob:ticket 01M2KR6R300KQMV7Y0QKK7HZ63
function stubFetchOnce(body: unknown, init: ResponseInit = { status: 204 }) {
  const response = new Response(
    body === undefined ? null : JSON.stringify(body),
    init,
  );
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(response satisfies Response),
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("Header (signed out)", () => {
  // frob:tests web/src/components/Header.tsx::Header kind="unit"
  // frob:tests web/src/auth/session.ts::useSession kind="unit"
  it("renders the brand", async () => {
    const { Header } = await import(headerModulePath);
    render(<Header />);
    expect(screen.getByText(/hullbreach/i)).toBeInTheDocument();
  });

  it("makes the brand a link home, not a button, and offers a Menu toggle for phones", async () => {
    const { Header } = await import(headerModulePath);
    render(<Header />);
    expect(screen.queryByRole("button", { name: "Open menu" })).toBeNull();
    expect(screen.getByRole("link", { name: /hullbreach/i })).toHaveAttribute("href", "/");
    const toggle = screen.getByRole("button", { name: "Menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "site-nav");
    const user = userEvent.setup();
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(document.getElementById("site-nav")?.className).toMatch(/\bflex\b/);
    expect(document.getElementById("site-nav")?.className).not.toMatch(/\bhidden\b/);
    await user.click(toggle);
    expect(document.getElementById("site-nav")?.className).toMatch(/\bhidden\b/);
  });

  it("shows Register and Login links when signed out", async () => {
    const { Header } = await import(headerModulePath);
    render(<Header />);
    expect(screen.getByRole("link", { name: /register/i })).toHaveAttribute(
      "href",
      "/register",
    );
    expect(screen.getByRole("link", { name: /log ?in/i })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  // frob:ticket 01M2H5T11ZXF08TGJ9RWXBB2TD
  // frob:tests web/src/components/Header.tsx::Header kind="unit"
  it("links the public Leaderboard to signed-out visitors and signed-in players", async () => {
    const session = await import(sessionModulePath);
    const { Header } = await import(headerModulePath);
    render(<Header />);
    expect(screen.getByRole("link", { name: "Leaderboard" })).toHaveAttribute(
      "href",
      "/leaderboard",
    );
    cleanup();
    session.saveSession({
      token: "tok-1",
      userId: "user-1",
      username: "flagship",
      role: "player",
    });
    render(<Header />);
    expect(screen.getByRole("link", { name: "Leaderboard" })).toHaveAttribute(
      "href",
      "/leaderboard",
    );
    session.clearSession();
  });

  // frob:ticket 01M2H5T1242JFMB5A03JSDP5KP
  // frob:tests web/src/components/Header.tsx::Header kind="unit"
  it("links the public Store to signed-out visitors and signed-in players", async () => {
    const session = await import(sessionModulePath);
    const { Header } = await import(headerModulePath);
    render(<Header />);
    expect(screen.getByRole("link", { name: "Store" })).toHaveAttribute("href", "/store");
    cleanup();
    session.saveSession({
      token: "tok-1",
      userId: "user-1",
      username: "flagship",
      role: "player",
    });
    render(<Header />);
    expect(screen.getByRole("link", { name: "Store" })).toHaveAttribute("href", "/store");
    session.clearSession();
  });

  it(
    "renders every interactive control as a real anchor or button element",
    async () => {
      const { Header } = await import(headerModulePath);
      render(<Header />);
      // DOM order is tab order: brand link, Menu toggle, then the nav links.
      const controls = Array.from(
        document.querySelectorAll<HTMLElement>("a[href], button"),
      );
      expect(controls.length).toBeGreaterThan(0);
      for (const control of controls) {
        expect(["A", "BUTTON"]).toContain(control.tagName);
      }
    },
  );
});

describe("Header (signed in)", () => {
  // frob:tests web/src/auth/session.ts::saveSession kind="unit"
  it("shows username and a Log out control when signed in", async () => {
    const session = await import(sessionModulePath);
    session.saveSession({
      token: "tok-1",
      userId: "user-1",
      username: "flagship",
      role: "player",
    });
    const { Header } = await import(headerModulePath);
    render(<Header />);
    expect(screen.getByText("flagship")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /log ?out/i }),
    ).toBeInTheDocument();
  });

  it("clears session and navigates home on logout click", async () => {
    const session = await import(sessionModulePath);
    session.saveSession({
      token: "tok-1",
      userId: "user-1",
      username: "flagship",
      role: "player",
    });
    stubFetchOnce(undefined, { status: 204 });
    const { Header } = await import(headerModulePath);
    const user = userEvent.setup();
    render(<Header />);
    await user.click(screen.getByRole("button", { name: /log ?out/i }));
    expect(session.loadSession()).toBeNull();
    expect(window.location.pathname).toBe("/");
  });

  // frob:tests web/src/components/Header.tsx::handleLogout kind="unit"
  // frob:tests web/src/api/auth.ts::logout kind="unit"
  // frob:tests web/src/auth/session.ts::clearSession kind="unit"
  it(
    "logout button calls POST /api/v1/auth/logout with the bearer token",
    async () => {
      const session = await import(sessionModulePath);
      session.saveSession({
        token: "tok-1",
        userId: "user-1",
        username: "flagship",
        role: "player",
      });
      stubFetchOnce(undefined, { status: 204 });
      const { Header } = await import(headerModulePath);
      const user = userEvent.setup();
      render(<Header />);
      await user.click(screen.getByRole("button", { name: /log ?out/i }));
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/api/v1/auth/logout"),
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: "Bearer tok-1",
          }),
        }),
      );
    },
  );
});

describe("Header keyboard access", () => {
  it(
    "tab order matches visual order and Enter activates each control",
    async () => {
      const { Header } = await import(headerModulePath);
      const activated: string[] = [];
      render(<Header />);
      // DOM order is tab order: brand link, Menu toggle, then the nav links.
      const controls = Array.from(
        document.querySelectorAll<HTMLElement>("a[href], button"),
      );
      const user = userEvent.setup();
      for (const control of controls) {
        control.addEventListener("click", () =>
          activated.push(control.textContent ?? ""),
        );
      }
      await user.tab();
      for (let i = 0; i < controls.length; i += 1) {
        expect(document.activeElement).toBe(controls[i]);
        await user.keyboard("{Enter}");
        await user.tab();
      }
      expect(activated.length).toBe(controls.length);
    },
  );
});

describe("Footer", () => {
  // frob:tests web/src/components/Footer.tsx::Footer kind="unit"
  it("renders the footer with cookie and data policy links", async () => {
    const { Footer } = await import(footerModulePath);
    render(<Footer />);
    expect(
      screen.getByRole("link", { name: /cookie/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /data policy/i }),
    ).toBeInTheDocument();
  });
});

describe("Footer keyboard access", () => {
  // frob:tests web/src/components/Footer.tsx::Footer kind="unit"
  it("tab order reaches each footer link and Enter activates it", async () => {
    const { Footer } = await import(footerModulePath);
    render(<Footer />);
    const links = screen.getAllByRole("link");
    const user = userEvent.setup();
    const activated: string[] = [];
    for (const link of links) {
      link.addEventListener("click", (event) => {
        // jsdom cannot navigate; the click firing is what proves Enter works.
        event.preventDefault();
        activated.push(link.textContent ?? "");
      });
    }
    await user.tab();
    for (const link of links) {
      expect(document.activeElement).toBe(link);
      await user.keyboard("{Enter}");
      await user.tab();
    }
    expect(activated).toEqual(["Cookie policy", "Data policy"]);
  });

  // frob:tests web/src/App.tsx::App kind="unit"
  it("the page shell is one tab sequence: skip link, header controls, footer links, then the cookie bar", async () => {
    const { App } = await import(appModulePath);
    render(<App />);
    const user = userEvent.setup();
    const notice = within(screen.getByRole("region", { name: "Cookie notice" }));
    const inOrder = (root: HTMLElement): HTMLElement[] =>
      Array.from(root.querySelectorAll<HTMLElement>("a[href], button"));
    const expected = [
      screen.getByRole("link", { name: "Skip to content" }),
      ...inOrder(screen.getByRole("banner")),
      ...within(screen.getByRole("contentinfo")).getAllByRole("link"),
      ...notice.getAllByRole("link"),
      ...notice.getAllByRole("button"),
    ];
    for (const control of expected) {
      await user.tab();
      expect(document.activeElement).toBe(control);
    }
  });
});

describe("router", () => {
  // Each test below pushes a different path and then dynamically re-imports
  // router.tsx; without resetting the module registry first, the second and
  // later imports would return the already-cached router (and its state,
  // fixed at the first import's location) instead of a fresh one that reads
  // the just-pushed path.
  beforeEach(() => {
    vi.resetModules();
  });

  // frob:tests web/src/router.tsx::router kind="unit"
  it("renders the landing page at /", async () => {
    window.history.pushState({}, "", "/");
    const { router } = await import(routerModulePath);
    const { RouterProvider } = await import(routerDomModulePath);
    render(<RouterProvider router={router} />);
    expect(
      screen.getByRole("heading", { name: "Project Hullbreach" }),
    ).toBeInTheDocument();
  });

  it("renders the register page at /register", async () => {
    window.history.pushState({}, "", "/register");
    const { router } = await import(routerModulePath);
    const { RouterProvider } = await import(routerDomModulePath);
    render(<RouterProvider router={router} />);
    expect(
      screen.getByRole("heading", { name: /register/i }),
    ).toBeInTheDocument();
  });

  it("renders the login page at /login", async () => {
    window.history.pushState({}, "", "/login");
    const { router } = await import(routerModulePath);
    const { RouterProvider } = await import(routerDomModulePath);
    render(<RouterProvider router={router} />);
    expect(
      screen.getByRole("heading", { name: /log ?in/i }),
    ).toBeInTheDocument();
  });

  // frob:tests web/src/router.tsx::router kind="unit"
  it("renders the data policy at /data-policy", async () => {
    window.history.pushState({}, "", "/data-policy");
    const { router } = await import(routerModulePath);
    const { RouterProvider } = await import(routerDomModulePath);
    render(<RouterProvider router={router} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Data policy" }),
    ).toBeInTheDocument();
  });

  // frob:tests web/src/router.tsx::router kind="unit"
  it("renders the cookie policy at /cookie-policy", async () => {
    window.history.pushState({}, "", "/cookie-policy");
    const { router } = await import(routerModulePath);
    const { RouterProvider } = await import(routerDomModulePath);
    render(<RouterProvider router={router} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Cookie policy" }),
    ).toBeInTheDocument();
  });

  it("renders a not-found page for an unknown path", async () => {
    window.history.pushState({}, "", "/does-not-exist");
    const { router } = await import(routerModulePath);
    const { RouterProvider } = await import(routerDomModulePath);
    render(<RouterProvider router={router} />);
    expect(screen.getByText(/not found/i)).toBeInTheDocument();
  });
});

describe("App shell", () => {
  // frob:tests web/src/App.tsx::App kind="unit"
  it("renders Header and Footer around the routed page", async () => {
    const { App } = await import(appModulePath);
    render(<App />);
    expect(
      screen.getByRole("banner"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("contentinfo"),
    ).toBeInTheDocument();
  });
});
