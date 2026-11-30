import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadSession, saveSession } from "@/auth/session";
import { Settings } from "@/pages/Settings";
import { meFixture, profileFixture } from "../fixtures/me";

/** A JSON Response, as the server would send it. */
function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Persists a signed-in session so the page has a token to send. */
function signIn(): void {
  saveSession({ token: "tok-1", userId: "user-1", username: "flagship", role: "player" });
}

/** True for the page's own GET /me, which fills the "current email" hint and is not a change. */
function isProfileRead(input: unknown, init?: RequestInit): boolean {
  return String(input) === "/api/v1/me" && (init?.method ?? "GET") === "GET";
}

/** Stubs fetch: GET /me answers the profile, every other call gets the canned response. */
function stubFetch(response: Response) {
  const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) =>
    isProfileRead(input, init) ? jsonResponse(meFixture) : response.clone(),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** The calls that change something (everything except the profile read). */
function writes(fetchMock: ReturnType<typeof vi.fn>): unknown[][] {
  return fetchMock.mock.calls.filter(([input, init]) => !isProfileRead(input, init as RequestInit));
}

/** Parses the JSON body of the mock's first change call. */
function sentBody(fetchMock: ReturnType<typeof vi.fn>): unknown {
  const init = writes(fetchMock)[0][1] as RequestInit;
  return JSON.parse(init.body as string);
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe("Settings page", () => {
  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  // frob:tests web/src/api/me.ts::updateMe kind="unit"
  it("sends only the changed email and current password, then confirms", async () => {
    signIn();
    const fetchMock = stubFetch(
      jsonResponse({ ...profileFixture, email: "new@example.com" }),
    );
    const user = userEvent.setup();
    render(<Settings />);

    await user.type(screen.getByLabelText(/new email/i), "new@example.com");
    await user.type(screen.getByLabelText(/current password/i), "correct-horse");
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/me",
      expect.objectContaining({
        method: "PATCH",
        headers: expect.objectContaining({ Authorization: "Bearer tok-1" }),
      }),
    );
    expect(sentBody(fetchMock)).toEqual({
      email: "new@example.com",
      current_password: "correct-horse",
    });
    expect(screen.getByLabelText(/new email/i)).toHaveValue("");
    expect(screen.getByLabelText(/current password/i)).toHaveValue("");
  });

  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  it("shows the error and changes nothing when the current password is wrong", async () => {
    signIn();
    const fetchMock = stubFetch(
      jsonResponse(
        { detail: "current password is incorrect", field: "current_password" },
        403,
      ),
    );
    const user = userEvent.setup();
    render(<Settings />);

    await user.type(screen.getByLabelText(/new password/i), "brand-new-secret");
    await user.type(screen.getByLabelText(/current password/i), "wrong");
    await user.click(screen.getByRole("button", { name: /save/i }));

    await screen.findByText("Current password is incorrect.");
    expect(screen.getByLabelText(/current password/i)).toHaveAccessibleDescription(
      /^Current password is incorrect\./,
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(loadSession()?.username).toBe("flagship");
    expect(sentBody(fetchMock)).toEqual({
      password: "brand-new-secret",
      current_password: "wrong",
    });
    expect(screen.getByLabelText(/new password/i)).toHaveValue("brand-new-secret");
  });

  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  it("refuses an email or password change without the current password and sends nothing", async () => {
    signIn();
    const fetchMock = stubFetch(jsonResponse({}));
    const user = userEvent.setup();
    render(<Settings />);

    await user.type(screen.getByLabelText(/new email/i), "new@example.com");
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(screen.getByLabelText(/current password/i)).toHaveAccessibleDescription(
      /enter your current password/i,
    );
    expect(writes(fetchMock)).toHaveLength(0);
  });

  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  it("changes the display name without a current password and updates the stored session", async () => {
    signIn();
    const fetchMock = stubFetch(jsonResponse({ ...profileFixture, username: "admiral" }));
    const user = userEvent.setup();
    render(<Settings />);

    await user.clear(screen.getByLabelText(/^username/i));
    await user.type(screen.getByLabelText(/^username/i), "admiral");
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
    expect(sentBody(fetchMock)).toEqual({ username: "admiral" });
    expect(loadSession()).toMatchObject({ token: "tok-1", username: "admiral" });
    expect(screen.getByLabelText(/^username/i)).toHaveValue("admiral");
  });

  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  it("shows a rejected display name next to its field", async () => {
    signIn();
    stubFetch(jsonResponse({ detail: "username already taken", field: "username" }, 409));
    const user = userEvent.setup();
    render(<Settings />);

    await user.clear(screen.getByLabelText(/^username/i));
    await user.type(screen.getByLabelText(/^username/i), "taken");
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(await screen.findByLabelText(/^username/i)).toHaveAccessibleDescription(
      /Username already taken\./,
    );
    expect(loadSession()?.username).toBe("flagship");
  });

  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  it("shows a banner for a failure with no field, and for a network error", async () => {
    signIn();
    stubFetch(jsonResponse({ detail: "validation failed" }, 422));
    const user = userEvent.setup();
    render(<Settings />);
    await user.type(screen.getByLabelText(/new password/i), "long-enough-1");
    await user.type(screen.getByLabelText(/current password/i), "correct-horse");
    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Validation failed.");

    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(await screen.findByText(/something went wrong/i)).toBeInTheDocument();
  });

  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  it("says there is nothing to change when the form is untouched", async () => {
    signIn();
    const fetchMock = stubFetch(jsonResponse({}));
    const user = userEvent.setup();
    render(<Settings />);

    await user.click(screen.getByRole("button", { name: /save/i }));

    const note = screen.getByRole("status");
    expect(note).toHaveTextContent(/nothing to change/i);
    expect(note).toHaveTextContent(/note/i);
    expect(note).not.toHaveTextContent(/error/i);
    expect(writes(fetchMock)).toHaveLength(0);
  });

  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  // frob:tests web/src/components/SignInPrompt.tsx::SignInPrompt kind="unit"
  it("asks a signed-out visitor to log in and shows no form", () => {
    render(<Settings />);

    expect(screen.getByRole("link", { name: /log in/i })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.queryByRole("button", { name: /save/i })).not.toBeInTheDocument();
  });

  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  it("requires the confirm step and a password before any delete request", async () => {
    signIn();
    const fetchMock = stubFetch(jsonResponse({}));
    const user = userEvent.setup();
    render(<Settings />);

    await user.click(screen.getByRole("button", { name: /^delete account$/i }));
    expect(writes(fetchMock)).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: /permanently delete/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/enter your password/i);
    expect(writes(fetchMock)).toHaveLength(0);
  });

  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  // frob:tests web/src/api/me.ts::deleteMe kind="unit"
  it("deletes the account, signs out locally and goes to the landing page", async () => {
    signIn();
    window.history.pushState({}, "", "/settings");
    const fetchMock = stubFetch(new Response(null, { status: 204 }));
    const user = userEvent.setup();
    render(<Settings />);

    await user.click(screen.getByRole("button", { name: /^delete account$/i }));
    await user.type(screen.getByLabelText(/password to confirm/i), "correct-horse");
    await user.click(screen.getByRole("button", { name: /permanently delete/i }));

    await vi.waitFor(() => {
      expect(loadSession()).toBeNull();
    });
    expect(window.location.pathname).toBe("/");
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/me",
      expect.objectContaining({
        method: "DELETE",
        credentials: "include",
        headers: expect.objectContaining({
          Authorization: "Bearer tok-1",
          "X-Hullbreach-Web": "1",
        }),
      }),
    );
    expect(sentBody(fetchMock)).toEqual({ current_password: "correct-horse" });
  });

  // frob:tests web/src/pages/Settings.tsx::Settings kind="unit"
  it("shows the server error and keeps the session when the password is wrong", async () => {
    signIn();
    stubFetch(jsonResponse({ detail: "current password is incorrect" }, 403));
    const user = userEvent.setup();
    render(<Settings />);

    await user.click(screen.getByRole("button", { name: /^delete account$/i }));
    await user.type(screen.getByLabelText(/password to confirm/i), "wrong");
    await user.click(screen.getByRole("button", { name: /permanently delete/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "current password is incorrect",
    );
    expect(loadSession()?.username).toBe("flagship");

    await user.click(screen.getByRole("button", { name: /cancel/i }));
    expect(screen.queryByLabelText(/password to confirm/i)).not.toBeInTheDocument();
  });
});
