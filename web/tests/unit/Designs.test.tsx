import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearSession, saveSession } from "@/auth/session";
import { DesignEditor } from "@/pages/DesignEditor";
import { Designs } from "@/pages/Designs";

/** A JSON Response, as the server would send it. */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const DESIGN = { version: 1, blocks: [{ x: 0, y: 0, type: "Core", mods: 0 }, { x: 1, y: 0, type: "Hull", mods: 0 }] };
const DETAIL = { id: "d1", name: "Alpha", format_version: 1, design: DESIGN, created_at: "2026-11-01T10:00:00Z", updated_at: "2026-11-02T11:30:00Z" };
const SUMMARY = { id: "d1", name: "Alpha", format_version: 1, block_count: 2, updated_at: "2026-11-02T11:30:00Z" };

/** Stubs fetch by "METHOD path" and records calls; unknown routes fail loudly. */
function stubApi(routes: Record<string, (body: unknown) => Response>) {
  const mock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const key = `${init?.method ?? "GET"} ${String(input)}`;
    const handler = routes[key];
    if (handler === undefined) {
      throw new Error(`unexpected request ${key}`);
    }
    return handler(typeof init?.body === "string" ? JSON.parse(init.body) : undefined);
  });
  vi.stubGlobal("fetch", mock);
  return mock;
}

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
  window.sessionStorage.clear();
  saveSession({ token: "tok-1", userId: "user-1", username: "flagship", role: "player" });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  clearSession();
});

describe("Designs list", () => {
  // frob:tests web/src/pages/Designs.tsx::Designs kind="unit"
  it("asks signed-out visitors to sign in", () => {
    clearSession();
    render(<Designs />);
    expect(screen.queryByText("New design")).not.toBeInTheDocument();
  });

  // frob:tests web/src/pages/Designs.tsx::Designs kind="unit"
  it("shows an empty state with a call to action", async () => {
    stubApi({ "GET /api/v1/designs": () => jsonResponse([]) });
    render(<Designs />);
    expect(await screen.findByText("No designs yet.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Build your first ship" })).toHaveAttribute("href", "/designs/new");
  });

  // frob:tests web/src/pages/Designs.tsx::Designs kind="unit"
  it("lists cards and deletes only after confirming", async () => {
    const mock = stubApi({
      "GET /api/v1/designs": () => jsonResponse([SUMMARY]),
      "GET /api/v1/designs/d1": () => jsonResponse(DETAIL),
      "DELETE /api/v1/designs/d1": () => new Response(null, { status: 204 }),
    });
    const user = userEvent.setup();
    render(<Designs />);
    expect(await screen.findByText("Alpha")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Alpha" })).toHaveAttribute("href", "/designs/d1");
    await user.click(screen.getByRole("button", { name: "Delete Alpha" }));
    expect(mock.mock.calls.some(([, init]) => init?.method === "DELETE")).toBe(false);
    await user.click(screen.getByRole("button", { name: "Confirm delete" }));
    await waitFor(() => expect(screen.queryByText("Alpha")).not.toBeInTheDocument());
    expect(screen.getByText("No designs yet.")).toBeInTheDocument();
  });

  // frob:tests web/src/pages/Designs.tsx::Designs kind="unit"
  it("shows a retryable error when the list fails", async () => {
    stubApi({ "GET /api/v1/designs": () => jsonResponse({ detail: "Boom", field: null }, 500) });
    render(<Designs />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Boom");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("Design editor", () => {
  // frob:tests web/src/pages/DesignEditor.tsx::DesignEditor kind="unit"
  it("starts empty with live readouts and a disabled Save", () => {
    renderEditor("/designs/new");
    expect(screen.getByText("0/60")).toBeInTheDocument();
    expect(screen.getByText("0/40")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  // frob:tests web/src/pages/DesignEditor.tsx::DesignEditor kind="unit"
  it("loads the starter, then POSTs a named design", async () => {
    const mock = stubApi({
      "POST /api/v1/designs": (body) => jsonResponse({ ...DETAIL, name: (body as { name: string }).name }, 201),
    });
    const user = userEvent.setup();
    renderEditor("/designs/new");
    await user.click(screen.getByRole("button", { name: "Starter" }));
    expect(screen.getByText("26/60")).toBeInTheDocument();
    expect(screen.getByText("12/40")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Name"), "Rocket");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(1));
    const init = mock.mock.calls[0]?.[1];
    expect(JSON.parse(String(init?.body))).toMatchObject({ name: "Rocket", design: { version: 1 } });
  });

  // frob:tests web/src/pages/DesignEditor.tsx::DesignEditor kind="unit"
  it("shows the server's message when a save is refused", async () => {
    stubApi({
      "POST /api/v1/designs": () => jsonResponse({ detail: "Design limit reached (50).", field: null }, 409),
    });
    const user = userEvent.setup();
    renderEditor("/designs/new");
    await user.click(screen.getByRole("button", { name: "Starter" }));
    await user.type(screen.getByLabelText("Name"), "Rocket");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Design limit reached (50).");
  });

  // frob:tests web/src/pages/DesignEditor.tsx::DesignEditor kind="unit"
  it("opens a saved design read-only and PUTs after Edit", async () => {
    const mock = stubApi({
      "GET /api/v1/designs/d1": () => jsonResponse(DETAIL),
      "PUT /api/v1/designs/d1": () => jsonResponse(DETAIL),
    });
    const user = userEvent.setup();
    renderEditor("/designs/d1");
    expect(await screen.findByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    expect(screen.getAllByTestId("block")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByRole("button", { name: "Clear" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mock.mock.calls.some(([, i]) => i?.method === "PUT")).toBe(true));
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
  });

  // frob:tests web/src/components/ship/ShipGrid.tsx::ShipGrid kind="unit"
  it("places and erases blocks from the keyboard", async () => {
    const user = userEvent.setup();
    renderEditor("/designs/new");
    await user.click(screen.getByRole("radio", { name: /^Core/ }));
    const grid = screen.getByRole("application");
    grid.focus();
    await user.keyboard("{Enter}");
    expect(screen.getAllByTestId("block")).toHaveLength(1);
    await user.keyboard("{ArrowRight}{Enter}");
    // A second Core moves the first rather than adding one.
    expect(screen.getAllByTestId("block")).toHaveLength(1);
    await user.keyboard("{Delete}");
    expect(screen.queryAllByTestId("block")).toHaveLength(0);
  });
});
