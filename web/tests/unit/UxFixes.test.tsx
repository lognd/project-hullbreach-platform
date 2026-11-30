// Behavior added by the browser UX audit fixes (ux-browser findings H1-H3, M1-M9, L1-L10).
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { errorFromResponse } from "@/api/auth";
import {
  PASSWORD_RULE,
  USERNAME_RULE,
  passwordProblem,
  sentence,
  usernameProblem,
} from "@/auth/rules";
import { clearSession, saveSession } from "@/auth/session";
import { Button } from "@/components/Button";
import { CookieNotice } from "@/components/CookieNotice";
import { FocusNotice } from "@/components/Notice";
import { CURRENCY_UNIT, categoryLabel, formatCredits, previewPath } from "@/components/storeFormat";
import { Landing } from "@/pages/Landing";
import { Leaderboard } from "@/pages/Leaderboard";
import { Login } from "@/pages/Login";
import { Settings } from "@/pages/Settings";
import { makeBoard } from "../fixtures/leaderboard";

/** A JSON Response, as the server would send it. */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  clearSession();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  clearSession();
});

describe("auth rules", () => {
  // frob:tests web/src/auth/rules.ts::usernameProblem kind="unit"
  it("accepts a valid username and explains each way to break the rule", () => {
    expect(usernameProblem("ace_pilot-1.0")).toBeUndefined();
    expect(usernameProblem("ab")).toMatch(/3-32 characters/);
    expect(usernameProblem("a".repeat(33))).toMatch(/3-32 characters/);
    expect(usernameProblem("UX Tester One")).toMatch(/Spaces are not allowed/);
    expect(USERNAME_RULE).toMatch(/No spaces/);
  });

  // frob:tests web/src/auth/rules.ts::passwordProblem kind="unit"
  it("checks the password length and sentence-cases server text", () => {
    expect(passwordProblem("longenough")).toBeUndefined();
    expect(passwordProblem("short")).toMatch(/8-128/);
    expect(PASSWORD_RULE).toBe("8-128 characters.");
    expect(sentence("username already taken")).toBe("Username already taken.");
    expect(sentence("Already done.")).toBe("Already done.");
  });
});

describe("error body parsing", () => {
  // frob:tests web/src/api/auth.ts::errorFromResponse kind="unit"
  it("reads a string detail, a FastAPI array detail and an errors list", async () => {
    const plain = await errorFromResponse(jsonResponse({ detail: "nope" }, 400));
    expect(plain.detail).toBe("nope");

    const arrayed = await errorFromResponse(
      jsonResponse({ detail: [{ loc: ["body", "username"], msg: "too short" }] }, 422),
    );
    expect(arrayed.field).toBe("username");
    expect(arrayed.detail).toBe("too short");
    expect(arrayed.fieldErrors).toEqual({ username: "too short" });

    const listed = await errorFromResponse(
      jsonResponse({ errors: [{ field: "email", detail: "bad email" }] }, 422),
    );
    expect(listed.fieldErrors).toEqual({ email: "bad email" });

    const unusable = await errorFromResponse(jsonResponse({ detail: [{}] }, 422));
    expect(unusable.detail).toBe("validation failed");
  });
});

describe("FocusNotice", () => {
  // frob:tests web/src/components/Notice.tsx::FocusNotice kind="unit"
  it("takes focus and scrolls into view when its token changes", () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    const { rerender } = render(
      <FocusNotice token={0} tone="ok" role="status">
        Saved.
      </FocusNotice>,
    );
    expect(scroll).not.toHaveBeenCalled();
    rerender(
      <FocusNotice token={1} tone="ok" role="status">
        Saved.
      </FocusNotice>,
    );
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").parentElement).toHaveFocus();
  });
});

describe("Button danger variant", () => {
  // frob:tests web/src/components/Button.tsx::Button kind="unit"
  it("uses the signal border instead of the primary fill", () => {
    render(<Button variant="danger">Delete</Button>);
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button.className).toContain("border-signal");
    expect(button.className).toContain("bg-transparent");
  });
});

describe("store formatting", () => {
  // frob:tests web/src/components/storeFormat.ts::categoryLabel kind="unit"
  it("names the currency, humanizes categories and locates previews", () => {
    expect(CURRENCY_UNIT).toBe("credits");
    expect(formatCredits(450)).toBe("450 credits");
    expect(categoryLabel("cockpit-decal")).toBe("Cockpit decal");
    expect(categoryLabel("")).toBe("");
    expect(previewPath("boarding-pin")).toBe("/items/boarding-pin.png");
  });
});

describe("Landing", () => {
  // frob:tests web/src/pages/Landing.tsx::Landing kind="unit"
  it("resets the tab title to the site name", () => {
    document.title = "Log in | Project Hullbreach";
    render(<Landing />);
    expect(document.title).toBe("Project Hullbreach");
  });
});

describe("Leaderboard own standing", () => {
  // frob:tests web/src/pages/Leaderboard.tsx::Leaderboard kind="unit"
  it("tells a signed-in unranked player how to get ranked, and nobody else", async () => {
    saveSession({ token: "t", userId: "newbie", username: "newbie", role: "player" });
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(jsonResponse(makeBoard(3, 3)))));
    render(<Leaderboard />);
    expect(await screen.findByText(/You are unranked - finish 2 matches/)).toBeInTheDocument();
    cleanup();
    clearSession();
    render(<Leaderboard />);
    await screen.findByText("pilot-1");
    expect(screen.queryByText(/You are unranked/)).not.toBeInTheDocument();
  });
});

describe("CookieNotice", () => {
  // frob:tests web/src/components/CookieNotice.tsx::CookieNotice kind="unit"
  it("is a compact sticky bottom bar", () => {
    window.localStorage.clear();
    render(<CookieNotice />);
    const bar = screen.getByRole("region", { name: "Cookie notice" });
    expect(bar.className).toContain("sticky");
    expect(bar.className).toContain("bottom-space-0");
    expect(bar.className).toContain("py-space-8");
  });
});

describe("Login hints", () => {
  // frob:tests web/src/pages/Login.tsx::Login kind="unit"
  it("points an email login at the username and explains password recovery", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "invalid username or password" }, 401)));
    const user = userEvent.setup();
    render(<Login />);
    expect(screen.getByText(/Forgot your password\?/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/username/i), "me@example.com");
    expect(screen.getByText(/looks like an email address/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/password/i), "correcthorse");
    await user.click(screen.getByRole("button", { name: /log ?in/i }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Invalid username or password.");
    expect(alert).toHaveTextContent("not your email address");
  });
});

describe("Settings", () => {
  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  it("shows the username rule up front and a destructive Delete button", async () => {
    saveSession({ token: "tok-1", userId: "u", username: "flagship", role: "player" });
    render(<Settings />);
    expect(screen.getByLabelText(/^username/i)).toHaveAccessibleDescription(USERNAME_RULE);
    const del = screen.getByRole("button", { name: /^delete account$/i });
    expect(del.className).toContain("border-signal");
    expect(screen.getByRole("button", { name: /save/i }).className).not.toBe(del.className);
  });

  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  it("rejects a username with spaces before any request", async () => {
    saveSession({ token: "tok-1", userId: "u", username: "flagship", role: "player" });
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ email: "f@example.com" }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<Settings />);
    const field = screen.getByLabelText(/^username/i);
    await user.clear(field);
    await user.type(field, "UX Tester One");
    await user.type(screen.getByLabelText(/current password/i), "correct-horse");
    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(field).toHaveAccessibleDescription(/Spaces are not allowed/);
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "PATCH")).toHaveLength(0);
  });
});

describe("routes", () => {
  // frob:tests web/src/router.tsx::router kind="unit"
  it("links the 404 page back with clear text", async () => {
    window.history.pushState({}, "", "/nope");
    vi.resetModules();
    const { router } = await import("@/router");
    render(<RouterProvider router={router} />);
    expect(await screen.findByRole("link", { name: "Go to the home page" })).toHaveAttribute(
      "href",
      "/",
    );
  });
});
