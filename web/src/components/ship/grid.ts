// Pure block-grid rules for the ship designer: no React, no I/O, so every
// placement rule is unit-testable. Mirrors Hullbreach.Builder (costs, budget,
// block cap) and the server's BlockGridDesign validation (cells, mods, size).

/** One placed block, exactly as the server stores it. */
export type Block = { x: number; y: number; type: string; mods: number };

/** The saved design document: format version 1 plus its blocks. */
export type ShipDesign = { version: 1; blocks: Block[] };

/** A block type the palette offers: its wire name, short code, cost and one-line role. */
export type BlockSpec = {
  type: string;
  code: string;
  cost: number;
  blurb: string;
};

/** Every block type the game builder knows, in palette order; Core is free, required and unique. */
export const BLOCK_SPECS: readonly BlockSpec[] = [
  { type: "Core", code: "C", cost: 0, blurb: "Ship heart. Exactly one, required." },
  { type: "Hull", code: "H", cost: 1, blurb: "Cheap structure." },
  { type: "Armor", code: "A", cost: 3, blurb: "Heavy plating." },
  { type: "Thruster", code: "T", cost: 4, blurb: "Main engine." },
  { type: "Cannon", code: "G", cost: 5, blurb: "Forward weapon." },
  { type: "Fin", code: "F", cost: 2, blurb: "Steering surface." },
  { type: "RetroThruster", code: "R", cost: 3, blurb: "Braking engine." },
];

/** Point budget a design may spend (Hullbreach.Builder). */
export const MAX_POINTS = 60;
/** Most blocks a design may hold in the game's builder. */
export const MAX_BLOCKS = 40;
/** The server's hard block ceiling. */
export const SERVER_MAX_BLOCKS = 4096;
/** Inclusive server coordinate range for x and y. */
export const COORD_MIN = -128;
export const COORD_MAX = 127;
/** Longest design name the server accepts. */
export const MAX_NAME_CHARS = 64;
/** Designs a player may keep. */
export const MAX_DESIGNS = 50;
/** The type name of the required, unique core block. */
export const CORE_TYPE = "Core";

const SPEC_BY_TYPE: ReadonlyMap<string, BlockSpec> = new Map(
  BLOCK_SPECS.map((spec) => [spec.type, spec]),
);

/** The spec for a type name, or undefined for a type this UI does not know. */
export function specFor(type: string): BlockSpec | undefined {
  return SPEC_BY_TYPE.get(type);
}

/** Point cost of one type; unknown types cost 0 here and are reported by `validate`. */
export function costOf(type: string): number {
  return SPEC_BY_TYPE.get(type)?.cost ?? 0;
}

/** Stable map key for a cell. */
export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

/** The block on cell (x, y), if any. */
export function blockAt(blocks: readonly Block[], x: number, y: number): Block | undefined {
  return blocks.find((block) => block.x === x && block.y === y);
}

/** Total points the blocks cost. */
export function totalCost(blocks: readonly Block[]): number {
  return blocks.reduce((sum, block) => sum + costOf(block.type), 0);
}

/** True when (x, y) is an integer cell inside the server's coordinate range. */
export function inRange(x: number, y: number): boolean {
  return (
    Number.isInteger(x) &&
    Number.isInteger(y) &&
    x >= COORD_MIN &&
    x <= COORD_MAX &&
    y >= COORD_MIN &&
    y <= COORD_MAX
  );
}

/** Outcome of an edit: the new block list, or the unchanged list plus why it was refused. */
export type EditResult =
  | { ok: true; blocks: Block[]; changed: boolean }
  | { ok: false; blocks: Block[]; reason: string };

/** Places `type` on (x, y), replacing what is there; a second Core moves the first; refuses out-of-range cells, unknown types, over-budget or over-cap results. */
export function place(blocks: readonly Block[], x: number, y: number, type: string): EditResult {
  const unchanged = [...blocks];
  if (!inRange(x, y)) {
    return { ok: false, blocks: unchanged, reason: "That cell is outside the build area." };
  }
  if (specFor(type) === undefined) {
    return { ok: false, blocks: unchanged, reason: `Unknown block type ${type}.` };
  }
  const existing = blockAt(blocks, x, y);
  if (existing !== undefined && existing.type === type) {
    return { ok: true, blocks: unchanged, changed: false };
  }
  let next = blocks.filter(
    (block) =>
      !(block.x === x && block.y === y) && !(type === CORE_TYPE && block.type === CORE_TYPE),
  );
  const placed: Block = { x, y, type, mods: 0 };
  next = [...next, placed];
  if (next.length > MAX_BLOCKS && next.length > blocks.length) {
    const needsCore = !blocks.some((block) => block.type === CORE_TYPE) && type !== CORE_TYPE;
    return {
      ok: false,
      blocks: unchanged,
      reason: `Block limit reached: a design holds at most ${MAX_BLOCKS} blocks.${
        needsCore
          ? " Your ship still needs a Core: erase a block to make room, then place the Core."
          : ""
      }`,
    };
  }
  if (totalCost(next) > MAX_POINTS && totalCost(next) > totalCost(blocks)) {
    return {
      ok: false,
      blocks: unchanged,
      reason: `Over budget: ${type} costs ${costOf(type)} but only ${Math.max(0, MAX_POINTS - totalCost(blocks))} points remain.`,
    };
  }
  return { ok: true, blocks: next, changed: true };
}

/** Removes the block on (x, y); `changed` is false when the cell was already empty. */
export function erase(blocks: readonly Block[], x: number, y: number): EditResult {
  const next = blocks.filter((block) => !(block.x === x && block.y === y));
  return { ok: true, blocks: next, changed: next.length !== blocks.length };
}

/** One problem that stops a design from being playable or saveable. */
export type Issue = { kind: "error" | "warning"; message: string };

/** Every rule the game and server care about: core count, caps, budget, unknown types, duplicate cells. */
export function validate(blocks: readonly Block[]): Issue[] {
  const issues: Issue[] = [];
  const cores = blocks.filter((block) => block.type === CORE_TYPE).length;
  if (blocks.length === 0) {
    issues.push({ kind: "error", message: "Place at least one block." });
  } else if (cores === 0) {
    issues.push({ kind: "error", message: "Add a Core: every ship needs exactly one." });
  } else if (cores > 1) {
    issues.push({ kind: "error", message: `Only one Core is allowed; found ${cores}.` });
  }
  if (blocks.length > MAX_BLOCKS) {
    issues.push({
      kind: "error",
      message: `Too many blocks: ${blocks.length} of ${MAX_BLOCKS} allowed.`,
    });
  }
  const cost = totalCost(blocks);
  if (cost > MAX_POINTS) {
    issues.push({ kind: "error", message: `Over budget: ${cost} of ${MAX_POINTS} points.` });
  }
  const unknown = [...new Set(blocks.filter((b) => specFor(b.type) === undefined).map((b) => b.type))];
  if (unknown.length > 0) {
    issues.push({
      kind: "warning",
      message: `Unrecognised block types (costed as 0): ${unknown.join(", ")}.`,
    });
  }
  const seen = new Set<string>();
  for (const block of blocks) {
    const key = cellKey(block.x, block.y);
    if (seen.has(key)) {
      issues.push({ kind: "error", message: `Two blocks share cell ${key}.` });
      break;
    }
    seen.add(key);
  }
  return issues;
}

/** True when `validate` finds no error (warnings are allowed). */
export function isSavable(blocks: readonly Block[]): boolean {
  return validate(blocks).every((issue) => issue.kind !== "error");
}

/** Wraps blocks as the wire design, sorted by y then x so equal ships serialize identically. */
export function toDesign(blocks: readonly Block[]): ShipDesign {
  const sorted = [...blocks]
    .map((block) => ({ x: block.x, y: block.y, type: block.type, mods: block.mods }))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  return { version: 1, blocks: sorted };
}

/** Canonical JSON of a block list; the dirty check compares these. */
export function serialize(blocks: readonly Block[]): string {
  return JSON.stringify(toDesign(blocks));
}

/** Reads the server's design object back into blocks; null when the shape is not a version-1 block list. */
export function fromDesign(value: unknown): Block[] | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { version, blocks } = value as { version?: unknown; blocks?: unknown };
  if (version !== 1 || !Array.isArray(blocks)) {
    return null;
  }
  const out: Block[] = [];
  for (const raw of blocks as unknown[]) {
    if (typeof raw !== "object" || raw === null) {
      return null;
    }
    const { x, y, type, mods } = raw as Record<string, unknown>;
    if (typeof x !== "number" || typeof y !== "number" || typeof type !== "string") {
      return null;
    }
    out.push({ x, y, type, mods: typeof mods === "number" ? mods : 0 });
  }
  return out;
}

/** Inclusive cell rectangle a renderer draws. */
export type Viewport = { minX: number; maxX: number; minY: number; maxY: number };

/** The rectangle to draw: at least `cols` by `rows` cells centred on the origin, grown to include every block plus a one-cell margin. */
export function viewportFor(blocks: readonly Block[], cols: number, rows: number): Viewport {
  const halfX = Math.floor(cols / 2);
  const halfY = Math.floor(rows / 2);
  let view: Viewport = { minX: -halfX, maxX: halfX, minY: -halfY, maxY: halfY };
  for (const block of blocks) {
    view = {
      minX: Math.min(view.minX, block.x - 1),
      maxX: Math.max(view.maxX, block.x + 1),
      minY: Math.min(view.minY, block.y - 1),
      maxY: Math.max(view.maxY, block.y + 1),
    };
  }
  return view;
}

/** The tight rectangle around the blocks (one-cell margin), for thumbnails; a fixed 3x3 when empty. */
export function boundsFor(blocks: readonly Block[]): Viewport {
  if (blocks.length === 0) {
    return { minX: -1, maxX: 1, minY: -1, maxY: 1 };
  }
  return {
    minX: Math.min(...blocks.map((b) => b.x)) - 1,
    maxX: Math.max(...blocks.map((b) => b.x)) + 1,
    minY: Math.min(...blocks.map((b) => b.y)) - 1,
    maxY: Math.max(...blocks.map((b) => b.y)) + 1,
  };
}

/** Maps a pointer position inside the grid element to a cell (y grows upward); null outside the element or view. */
export function cellFromPoint(
  rect: { left: number; top: number; width: number; height: number },
  view: Viewport,
  clientX: number,
  clientY: number,
): { x: number; y: number } | null {
  if (rect.width <= 0 || rect.height <= 0) {
    return null;
  }
  const cols = view.maxX - view.minX + 1;
  const rows = view.maxY - view.minY + 1;
  const col = Math.floor(((clientX - rect.left) / rect.width) * cols);
  const row = Math.floor(((clientY - rect.top) / rect.height) * rows);
  if (col < 0 || col >= cols || row < 0 || row >= rows) {
    return null;
  }
  return { x: view.minX + col, y: view.maxY - row };
}

/** A small known-good ship (cost 26 of 60, 12 blocks) for the Starter button. */
export const STARTER_BLOCKS: readonly Block[] = [
  { x: 0, y: 0, type: "Core", mods: 0 },
  { x: -1, y: 0, type: "Hull", mods: 0 },
  { x: 1, y: 0, type: "Hull", mods: 0 },
  { x: 0, y: 1, type: "Armor", mods: 0 },
  { x: 0, y: -1, type: "Armor", mods: 0 },
  { x: 2, y: 0, type: "Cannon", mods: 0 },
  { x: -2, y: 0, type: "Thruster", mods: 0 },
  { x: -1, y: 1, type: "Fin", mods: 0 },
  { x: -1, y: -1, type: "Fin", mods: 0 },
  { x: 1, y: 1, type: "Hull", mods: 0 },
  { x: 1, y: -1, type: "Hull", mods: 0 },
  { x: -3, y: 0, type: "RetroThruster", mods: 0 },
];
