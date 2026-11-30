import { fromDesign, toDesign, type Block } from "@/components/ship/grid";
import { logWarn } from "@/components/ship/log";

/** An unsaved editor state kept so a reload or an expired-session login does not lose it. */
export type Draft = { name: string; blocks: Block[] };

/** sessionStorage key for the draft of design `id` ("new" for an unsaved design); a ship layout is not secret, unlike the token (INV-006). */
export function draftKey(id: string | undefined): string {
  return `hullbreach.design-draft.${id ?? "new"}`;
}

// frob:doc docs/index.md#session-expiry
/** Stores the draft for design `id`; blocked or full storage just means no draft. */
export function saveDraft(id: string | undefined, draft: Draft): void {
  try {
    window.sessionStorage.setItem(
      draftKey(id),
      JSON.stringify({ name: draft.name, design: toDesign(draft.blocks) }),
    );
  } catch (error) {
    logWarn("could not keep a draft", error);
  }
}

// frob:doc docs/index.md#session-expiry
/** The stored draft for design `id`, or null when there is none or it is unreadable. */
export function loadDraft(id: string | undefined): Draft | null {
  try {
    const raw = window.sessionStorage.getItem(draftKey(id));
    if (raw === null) {
      return null;
    }
    const parsed = JSON.parse(raw) as { name?: unknown; design?: unknown };
    const blocks = fromDesign(parsed.design);
    if (blocks === null || typeof parsed.name !== "string") {
      return null;
    }
    return { name: parsed.name, blocks };
  } catch (error) {
    logWarn("could not read the stored draft", error);
    return null;
  }
}

// frob:doc docs/index.md#session-expiry
/** Forgets the draft for design `id` (after a save or a confirmed discard). */
export function clearDraft(id: string | undefined): void {
  try {
    window.sessionStorage.removeItem(draftKey(id));
  } catch (error) {
    // Storage blocked: nothing to clear.
    logWarn("could not clear the stored draft", error);
  }
}
