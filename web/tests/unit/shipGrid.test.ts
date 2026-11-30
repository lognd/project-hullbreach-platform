import { describe, expect, it } from "vitest";
import { editorReducer, initialEditor } from "@/components/ship/editorState";
import {
  MAX_BLOCKS,
  MAX_POINTS,
  STARTER_BLOCKS,
  boundsFor,
  cellFromPoint,
  erase,
  fromDesign,
  isSavable,
  place,
  serialize,
  toDesign,
  totalCost,
  validate,
  viewportFor,
  type Block,
} from "@/components/ship/grid";

/** A block with no mods. */
function b(x: number, y: number, type: string): Block {
  return { x, y, type, mods: 0 };
}

/** Places or fails the test, returning the new blocks. */
function put(blocks: Block[], x: number, y: number, type: string): Block[] {
  const result = place(blocks, x, y, type);
  if (!result.ok) {
    throw new Error(result.reason);
  }
  return result.blocks;
}

describe("ship grid rules", () => {
  // frob:tests web/src/components/ship/grid.ts::place kind="unit"
  it("places, replaces and refuses on bad cells", () => {
    let blocks = put([], 0, 0, "Core");
    blocks = put(blocks, 1, 0, "Hull");
    blocks = put(blocks, 1, 0, "Armor");
    expect(blocks).toHaveLength(2);
    expect(totalCost(blocks)).toBe(3);
    expect(place(blocks, 500, 0, "Hull").ok).toBe(false);
    expect(place(blocks, 0, 1, "Nope").ok).toBe(false);
    const same = place(blocks, 1, 0, "Armor");
    expect(same.ok && same.changed).toBe(false);
  });

  // frob:tests web/src/components/ship/grid.ts::place kind="unit"
  it("moves the single Core instead of adding a second", () => {
    let blocks = put([], 0, 0, "Core");
    blocks = put(blocks, 3, 2, "Core");
    expect(blocks.filter((x) => x.type === "Core")).toEqual([b(3, 2, "Core")]);
  });

  // frob:tests web/src/components/ship/grid.ts::place kind="unit"
  it("enforces the block cap and the point budget", () => {
    let blocks = put([], 0, 0, "Core");
    for (let i = 1; i < MAX_BLOCKS; i += 1) {
      blocks = put(blocks, i - 128, 0, "Hull");
    }
    expect(blocks).toHaveLength(MAX_BLOCKS);
    expect(place(blocks, 0, 5, "Hull").ok).toBe(false);
    let pricey = put([], 0, 0, "Core");
    for (let i = 0; i < MAX_POINTS / 5; i += 1) {
      pricey = put(pricey, i + 1, 0, "Cannon");
    }
    expect(totalCost(pricey)).toBe(MAX_POINTS);
    expect(place(pricey, 0, 1, "Hull").ok).toBe(false);
  });

  // frob:tests web/src/components/ship/grid.ts::erase kind="unit"
  it("erases a block and reports no change on an empty cell", () => {
    const blocks = [b(0, 0, "Core"), b(1, 0, "Hull")];
    const gone = erase(blocks, 1, 0);
    expect(gone.ok && gone.blocks).toEqual([b(0, 0, "Core")]);
    const none = erase(blocks, 9, 9);
    expect(none.ok && none.changed).toBe(false);
  });

  // frob:tests web/src/components/ship/grid.ts::validate kind="unit"
  it("validates core count, caps and budget", () => {
    expect(validate([]).length).toBeGreaterThan(0);
    expect(isSavable([b(0, 0, "Hull")])).toBe(false);
    expect(isSavable([b(0, 0, "Core"), b(1, 0, "Core")])).toBe(false);
    expect(isSavable([b(0, 0, "Core")])).toBe(true);
    expect(isSavable([...STARTER_BLOCKS])).toBe(true);
    const over = [b(0, 0, "Core"), ...Array.from({ length: 13 }, (_, i) => b(i + 1, 0, "Cannon"))];
    expect(isSavable(over)).toBe(false);
  });

  // frob:tests web/src/components/ship/grid.ts::toDesign kind="unit"
  it("serializes sorted by y then x and round-trips", () => {
    const blocks = [b(1, 1, "Hull"), b(0, 0, "Core"), b(-1, 0, "Hull")];
    const design = toDesign(blocks);
    expect(design.version).toBe(1);
    expect(design.blocks.map((x) => [x.x, x.y])).toEqual([[-1, 0], [0, 0], [1, 1]]);
    expect(fromDesign(JSON.parse(serialize(blocks)))).toEqual(design.blocks);
    expect(fromDesign({ version: 2, blocks: [] })).toBeNull();
    expect(fromDesign("nope")).toBeNull();
  });

  // frob:tests web/src/components/ship/grid.ts::viewportFor kind="unit"
  it("sizes the viewport and maps points to cells with y up", () => {
    const view = viewportFor([], 5, 3);
    expect(view).toEqual({ minX: -2, maxX: 2, minY: -1, maxY: 1 });
    expect(viewportFor([b(10, 0, "Hull")], 5, 3).maxX).toBe(11);
    expect(boundsFor([])).toEqual({ minX: -1, maxX: 1, minY: -1, maxY: 1 });
    const rect = { left: 0, top: 0, width: 50, height: 30 };
    expect(cellFromPoint(rect, view, 25, 15)).toEqual({ x: 0, y: 0 });
    expect(cellFromPoint(rect, view, 1, 1)).toEqual({ x: -2, y: 1 });
    expect(cellFromPoint(rect, view, 60, 15)).toBeNull();
  });
});

describe("editor reducer", () => {
  const hull = { kind: "place", type: "Hull" } as const;

  // frob:tests web/src/components/ship/editorState.ts::editorReducer kind="unit"
  it("undoes and redoes single edits", () => {
    let s = initialEditor();
    s = editorReducer(s, { type: "apply", x: 0, y: 0, tool: { kind: "place", type: "Core" } });
    s = editorReducer(s, { type: "apply", x: 1, y: 0, tool: hull });
    s = editorReducer(s, { type: "undo" });
    expect(s.blocks).toHaveLength(1);
    s = editorReducer(s, { type: "redo" });
    expect(s.blocks).toHaveLength(2);
  });

  // frob:tests web/src/components/ship/editorState.ts::editorReducer kind="unit"
  it("groups a drag stroke into one undo step", () => {
    let s = initialEditor();
    s = editorReducer(s, { type: "begin" });
    for (let x = 0; x < 4; x += 1) {
      s = editorReducer(s, { type: "apply", x, y: 0, tool: hull });
    }
    s = editorReducer(s, { type: "end" });
    expect(s.blocks).toHaveLength(4);
    s = editorReducer(s, { type: "undo" });
    expect(s.blocks).toHaveLength(0);
  });

  // frob:tests web/src/components/ship/editorState.ts::editorReducer kind="unit"
  it("clears with history, drops redo on new edits and reports refusals", () => {
    let s = initialEditor([b(0, 0, "Core")]);
    s = editorReducer(s, { type: "clear" });
    expect(s.blocks).toHaveLength(0);
    s = editorReducer(s, { type: "undo" });
    expect(s.blocks).toHaveLength(1);
    s = editorReducer(s, { type: "apply", x: 400, y: 0, tool: hull });
    expect(s.notice).not.toBeNull();
    s = editorReducer(s, { type: "apply", x: 1, y: 0, tool: hull });
    expect(s.future).toHaveLength(0);
  });
});
