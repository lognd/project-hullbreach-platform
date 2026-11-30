// Behavior added by the second blind UX pass: session expiry, pending submits, editor safety, not-found states.
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/api/auth";
import { emailProblem } from "@/auth/rules";
import { clearSession, loadSession, saveSession } from "@/auth/session";
import { ItemCard } from "@/components/ItemCard";
import { MAX_BLOCKS, place, type Block } from "@/components/ship/grid";
import { clearDraft, loadDraft, saveDraft } from "@/components/ship/draft";
import { DesignEditor, saveBlocker } from "@/pages/DesignEditor";
import { Login } from "@/pages/Login";
import { Register } from "@/pages/Register";

/** A JSON Response, as the server would send it. */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const DESIGN = {
  version: 1,
  blocks: [
    { x: 0, y: 0, type: "Core", mods: 0 },
    { x: 1, y: 0, type: "Hull", mods: 0 },
  ],
};
const DETAIL = {
  id: "d1",
  name: "Alpha",
  format_version: 1,
  design: DESIGN,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-02T11:30:00Z",
};

/** Renders the editor at `path` inside a memory router. */
function renderEditor(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/designs/new" element={<DesignEditor />} />
        <Route path="/designs/:id" element={<DesignEditor />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  clearSession();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  clearSession();
  window.sessionStorage.clear();
});

describe("email rule", () => {
  // frob:tests web/src/auth/rules.ts::emailProblem kind="unit"
  it("accepts a normal address and rejects obvious typos", () => {
    expect(emailProblem("name@example.com")).toBeUndefined();
    expect(emailProblem("name@example")).toMatch(/valid email/);
    expect(emailProblem("no at sign.com")).toMatch(/valid email/);
  });
});

describe("block limit message", () => {
  // frob:tests web/src/components/ship/grid.ts::place kind="unit"
  it("tells a ship with no Core to make room for one at the block limit", () => {
    const full: Block[] = Array.from({ length: MAX_BLOCKS }, (_, i) => ({
      x: i - 20,
      y: 0,
      type: "Hull",
      mods: 0,
    }));
    const result = place(full, 0, 5, "Hull");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toMatch(/still needs a Core/);
  });
});

describe("design drafts", () => {
  // frob:tests web/src/components/ship/draft.ts::saveDraft kind="unit"
  it("round-trips a draft per design id and clears it", () => {
    const blocks: Block[] = [{ x: 0, y: 0, type: "Core", mods: 0 }];
    saveDraft(undefined, { name: "Mine", blocks });
    expect(loadDraft(undefined)).toEqual({ name: "Mine", blocks });
    expect(loadDraft("d1")).toBeNull();
    clearDraft(undefined);
    expect(loadDraft(undefined)).toBeNull();
  });
});

describe("session expiry", () => {
  // frob:tests web/src/auth/session.ts::expireSession kind="unit"
  it("clears the session and goes to login with a way back on a 401", async () => {
    saveSession({ token: "tok-1", userId: "u1", username: "flagship", role: "player" });
    window.history.replaceState(null, "", "/designs/d1?x=1");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "expired" }, 401)));
    await apiFetch("/api/v1/designs", {}).catch(() => undefined);
    await waitFor(() => expect(loadSession()).toBeNull());
    expect(window.location.pathname).toBe("/login");
    expect(window.location.search).toBe(`?expired=1&next=${encodeURIComponent("/designs/d1?x=1")}`);
  });

  // frob:tests web/src/auth/session.ts::expireSession kind="unit"
  it("does nothing when nobody is signed in", async () => {
    window.history.replaceState(null, "", "/designs");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "no" }, 401)));
    await apiFetch("/api/v1/designs", {}).catch(() => undefined);
    expect(window.location.pathname).toBe("/designs");
  });
});

describe("Login after expiry", () => {
  // frob:tests web/src/pages/Login.tsx::Login kind="unit"
  it("explains the expiry and returns to the saved page after login", async () => {
    window.history.replaceState(null, "", "/login?expired=1&next=%2Fdesigns");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          token: "t",
          user: { id: "u1", username: "flagship", email: "f@example.com", role: "player", currency: 0, rating: 1200, created_at: "2026-01-01T00:00:00Z" },
        }),
      ),
    );
    const user = userEvent.setup();
    render(<Login />);
    expect(screen.getByText(/Your session expired/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/username/i), "flagship");
    await user.type(screen.getByLabelText(/password/i), "correcthorse");
    await user.click(screen.getByRole("button", { name: /log in/i }));
    await waitFor(() => expect(window.location.pathname).toBe("/designs"));
  });

  // frob:tests web/src/pages/Login.tsx::Login kind="unit"
  it("ignores an off-site next target", async () => {
    window.history.replaceState(null, "", "/login?next=https%3A%2F%2Fevil.example%2F");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({
          token: "t",
          user: { id: "u1", username: "flagship", email: "f@example.com", role: "player", currency: 0, rating: 1200, created_at: "2026-01-01T00:00:00Z" },
        }),
      ),
    );
    const user = userEvent.setup();
    render(<Login />);
    await user.type(screen.getByLabelText(/username/i), "flagship");
    await user.type(screen.getByLabelText(/password/i), "correcthorse");
    await user.click(screen.getByRole("button", { name: /log in/i }));
    await waitFor(() => expect(loadSession()).not.toBeNull());
    expect(window.location.hostname).not.toBe("evil.example");
    expect(window.location.pathname).toBe("/");
  });
});

describe("Register pending state", () => {
  // frob:tests web/src/pages/Register.tsx::Register kind="unit"
  it("sends one request on a double click and disables the button while pending", async () => {
    let release: (value: Response) => void = () => undefined;
    const fetchMock = vi.fn().mockImplementation(
      () => new Promise<Response>((resolve) => { release = resolve; }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<Register />);
    await user.type(screen.getByLabelText(/username/i), "flagship");
    await user.type(screen.getByLabelText(/email/i), "flagship@example.com");
    await user.type(screen.getByLabelText(/password/i), "correcthorse");
    const button = screen.getByRole("button", { name: /register/i });
    await user.dblClick(button);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Registering..." })).toBeDisabled();
    await act(async () => {
      release(jsonResponse({ detail: "username already taken", field: "username" }, 409));
    });
    expect(await screen.findByRole("button", { name: /register/i })).toBeEnabled();
  });

  // frob:tests web/src/pages/Register.tsx::Register kind="unit"
  it("keeps the allowed-character hint next to a username error", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const user = userEvent.setup();
    render(<Register />);
    await user.type(screen.getByLabelText(/username/i), "bad name");
    await user.type(screen.getByLabelText(/email/i), "flagship@example.com");
    await user.type(screen.getByLabelText(/password/i), "correcthorse");
    await user.click(screen.getByRole("button", { name: /register/i }));
    expect(await screen.findByText(/Spaces are not allowed/)).toBeInTheDocument();
    expect(screen.getAllByText(/letters, digits, underscore/).length).toBeGreaterThan(0);
  });
});

describe("Design editor safety", () => {
  beforeEach(() => {
    saveSession({ token: "tok-1", userId: "user-1", username: "flagship", role: "player" });
  });

  // frob:tests web/src/pages/DesignEditor.tsx::saveBlocker kind="unit"
  it("says why Save is unavailable", () => {
    expect(saveBlocker("", [])).toMatch(/name/);
    expect(saveBlocker("Ship", [])).toMatch(/Cannot save yet/);
    expect(saveBlocker("Ship", DESIGN.blocks)).toBeNull();
  });

  // frob:tests web/src/pages/DesignEditor.tsx::DesignEditor kind="unit"
  it("shows the reason Save is disabled and the name length counter", async () => {
    renderEditor("/designs/new");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByText("Give your ship a name to save it.")).toBeInTheDocument();
    await userEvent.setup().type(screen.getByLabelText("Name"), "Rocket");
    expect(screen.getByText(/6\/64 characters/)).toBeInTheDocument();
  });

  // frob:tests web/src/pages/DesignEditor.tsx::DesignEditor kind="unit"
  it("makes Starter undoable", async () => {
    const user = userEvent.setup();
    renderEditor("/designs/new");
    await user.click(screen.getByRole("button", { name: "Starter" }));
    expect(screen.getByText("12/40")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText("0/40")).toBeInTheDocument();
  });

  // frob:tests web/src/pages/DesignEditor.tsx::DesignEditor kind="unit"
  it("asks before the Back link discards unsaved edits", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const user = userEvent.setup();
    renderEditor("/designs/new");
    await user.click(screen.getByRole("button", { name: "Starter" }));
    await user.click(screen.getByRole("link", { name: "Back" }));
    expect(confirm).toHaveBeenCalledWith("Discard your unsaved changes?");
    expect(window.location.pathname).not.toBe("/designs");
    confirm.mockReturnValue(true);
    await user.click(screen.getByRole("link", { name: "Back" }));
    expect(loadDraft(undefined)).toBeNull();
  });

  // frob:tests web/src/pages/DesignEditor.tsx::DesignEditor kind="unit"
  it("does not ask when nothing changed", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    renderEditor("/designs/new");
    await userEvent.setup().click(screen.getByRole("link", { name: "Back" }));
    expect(confirm).not.toHaveBeenCalled();
  });

  // frob:tests web/src/pages/DesignEditor.tsx::DesignEditor kind="unit"
  it("restores unsaved edits kept from an expired session", async () => {
    saveDraft(undefined, { name: "Kept", blocks: DESIGN.blocks });
    renderEditor("/designs/new");
    expect(await screen.findByText(/Restored your unsaved changes/)).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Kept");
  });

  // frob:tests web/src/pages/DesignEditor.tsx::DesignEditor kind="unit"
  it("shows a styled not-found state with no retry for a missing design", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ detail: "design not found", field: null, errors: [] }, 404)));
    renderEditor("/designs/nope");
    expect(await screen.findByText("Design not found")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  // frob:tests web/src/pages/DesignEditor.tsx::DesignEditor kind="unit"
  it("lists every block in a legend", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(DETAIL)));
    renderEditor("/designs/d1");
    expect(await screen.findByText(/Cheap structure/)).toBeInTheDocument();
  });
});

describe("Equipped state on cards", () => {
  // frob:tests web/src/components/ItemCard.tsx::ItemCard kind="unit"
  it("tags an equipped, owned item", () => {
    render(
      <ul>
        <ItemCard
          item={{ id: "i1", slug: "red", name: "Red Hull", category: "skin", price: 5, preview_url: null, owned: true }}
          buy={null}
          equipped
        />
      </ul>,
    );
    expect(screen.getByText("Equipped")).toBeInTheDocument();
    expect(screen.getByText("Owned")).toBeInTheDocument();
  });
});
