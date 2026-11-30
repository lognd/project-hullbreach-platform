// Undo/redo state for the ship editor: a reducer over the block list so
// every edit rule lives in grid.ts and every history rule lives here.
import { erase, place, type Block } from "@/components/ship/grid";

/** The active editing tool: a block type to stamp, or the eraser. */
export type Tool = { kind: "place"; type: string } | { kind: "erase" };

/** Editor state: current blocks, undo/redo stacks, the open drag stroke and the last refusal message. */
export type EditorState = {
  blocks: Block[];
  past: Block[][];
  future: Block[][];
  /** True between pointer-down and pointer-up: all edits of one drag undo together. */
  stroke: boolean;
  /** True once the open stroke has pushed its undo snapshot. */
  pushed: boolean;
  /** Why the last edit was refused, or null. */
  notice: string | null;
};

/** What can happen to the editor. */
export type EditorAction =
  | { type: "begin" }
  | { type: "end" }
  | { type: "apply"; x: number; y: number; tool: Tool }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "clear" }
  | { type: "load"; blocks: Block[] }
  | { type: "replace"; blocks: Block[] }
  | { type: "dismiss" };

/** Most undo steps kept. */
const HISTORY_LIMIT = 200;

/** A fresh editor over `blocks` with empty history. */
export function initialEditor(blocks: Block[] = []): EditorState {
  return { blocks, past: [], future: [], stroke: false, pushed: false, notice: null };
}

/** Pushes the current blocks as an undo step (and drops redo), unless the open stroke already did. */
function commit(state: EditorState, blocks: Block[]): EditorState {
  const snapshot = state.stroke && state.pushed;
  return {
    ...state,
    blocks,
    past: snapshot ? state.past : [...state.past, state.blocks].slice(-HISTORY_LIMIT),
    future: [],
    pushed: state.stroke ? true : state.pushed,
    notice: null,
  };
}

/** The editor reducer: apply/clear/replace edit (undoable), load resets history, undo/redo walk history, begin/end bracket a drag. */
export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case "begin":
      return { ...state, stroke: true, pushed: false };
    case "end":
      return { ...state, stroke: false, pushed: false };
    case "apply": {
      const result =
        action.tool.kind === "erase"
          ? erase(state.blocks, action.x, action.y)
          : place(state.blocks, action.x, action.y, action.tool.type);
      if (!result.ok) {
        return { ...state, notice: result.reason };
      }
      return result.changed ? commit(state, result.blocks) : state;
    }
    case "undo": {
      const previous = state.past.at(-1);
      if (previous === undefined) {
        return state;
      }
      return {
        ...state,
        blocks: previous,
        past: state.past.slice(0, -1),
        future: [state.blocks, ...state.future],
        notice: null,
      };
    }
    case "redo": {
      const [next, ...rest] = state.future;
      if (next === undefined) {
        return state;
      }
      return {
        ...state,
        blocks: next,
        past: [...state.past, state.blocks],
        future: rest,
        notice: null,
      };
    }
    case "clear":
      return state.blocks.length === 0 ? state : commit({ ...state, stroke: false }, []);
    case "load":
      return initialEditor(action.blocks);
    case "replace":
      return commit({ ...state, stroke: false }, action.blocks);
    case "dismiss":
      return { ...state, notice: null };
  }
}
