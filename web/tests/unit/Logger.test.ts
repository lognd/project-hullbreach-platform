// The tagged console logger and the unauthorized-handler hook.
import { afterEach, describe, expect, it, vi } from "vitest";
import { onUnauthorized } from "@/api/auth";
import { createLogger } from "@/logging/logger";

describe("createLogger", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // frob:tests web/src/logging/logger.ts::createLogger kind="unit"
  it("prefixes every line with the tag and passes detail through", () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const log = createLogger("[t]");
    log.info("hello");
    log.info("with", { a: 1 });
    log.warn("bad");
    log.warn("worse", "boom");
    expect(info).toHaveBeenNthCalledWith(1, "[t] hello");
    expect(info).toHaveBeenNthCalledWith(2, "[t] with", { a: 1 });
    expect(warn).toHaveBeenNthCalledWith(1, "[t] bad");
    expect(warn).toHaveBeenNthCalledWith(2, "[t] worse", "boom");
  });
});

describe("onUnauthorized", () => {
  afterEach(() => {
    onUnauthorized(null);
    vi.restoreAllMocks();
  });

  // frob:tests web/src/api/auth.ts::onUnauthorized kind="unit"
  it("fires the registered handler on a 401 from an authenticated call", async () => {
    const handler = vi.fn();
    onUnauthorized(handler);
    const { apiFetch } = await import("@/api/auth");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 401 })),
    );
    await apiFetch("/api/v1/me");
    vi.unstubAllGlobals();
    expect(handler).toHaveBeenCalled();
  });
});
