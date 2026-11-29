import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  blockAt,
  boundsFor,
  cellFromPoint,
  specFor,
  type Block,
  type Viewport,
} from "@/components/ship/grid";

/** Paint for one block type: fill and outline as design-token CSS variables, plus a heavier outline for the core. */
type Paint = { fill: string; stroke: string; width: number };

/** Per-type paint, using only palette tokens; letters in the editor tell apart what colour alone cannot. */
const PAINT: Record<string, Paint> = {
  Core: { fill: "var(--color-ink)", stroke: "var(--color-accent)", width: 0.16 },
  Hull: { fill: "var(--color-line)", stroke: "var(--color-muted)", width: 0.06 },
  Armor: { fill: "var(--color-muted)", stroke: "var(--color-ink)", width: 0.06 },
  Thruster: { fill: "var(--color-accent)", stroke: "var(--color-paper)", width: 0.06 },
  Cannon: { fill: "var(--color-panel)", stroke: "var(--color-ink)", width: 0.1 },
  Fin: { fill: "var(--color-line)", stroke: "var(--color-accent)", width: 0.1 },
  RetroThruster: { fill: "var(--color-paper)", stroke: "var(--color-accent)", width: 0.1 },
};

/** Paint for a type name; an unrecognised type is drawn as a muted outline so it stays visible. */
export function paintFor(type: string): Paint {
  return PAINT[type] ?? { fill: "var(--color-panel)", stroke: "var(--color-muted)", width: 0.1 };
}

/** One filled cell at (x, y) in a y-up grid whose top row is `top`; `letter` adds the type code. */
function BlockRect({ block, top, left, letter }: { block: Block; top: number; left: number; letter: boolean }) {
  const paint = paintFor(block.type);
  const code = specFor(block.type)?.code ?? "?";
  const col = block.x - left;
  const row = top - block.y;
  const inset = paint.width / 2;
  return (
    <g data-testid="block" data-type={block.type}>
      <rect
        x={col + inset}
        y={row + inset}
        width={1 - paint.width}
        height={1 - paint.width}
        fill={paint.fill}
        stroke={paint.stroke}
        strokeWidth={paint.width}
      />
      {letter ? (
        <text
          x={col + 0.5}
          y={row + 0.5}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={0.5}
          fontWeight={700}
          className="font-mono"
          fill={block.type === "Thruster" || block.type === "Core" ? "var(--color-paper)" : "var(--color-ink)"}
        >
          {code}
        </text>
      ) : null}
    </g>
  );
}

/** Path data for the faint cell lines of `view`. */
function gridPath(view: Viewport): string {
  const cols = view.maxX - view.minX + 1;
  const rows = view.maxY - view.minY + 1;
  let d = "";
  for (let c = 0; c <= cols; c += 1) {
    d += `M${c} 0V${rows}`;
  }
  for (let r = 0; r <= rows; r += 1) {
    d += `M0 ${r}H${cols}`;
  }
  return d;
}

/** Smallest cell edge (CSS px) the editable grid is drawn at, so a finger can hit one cell; on a narrow screen the grid scrolls sideways instead of shrinking (WCAG 2.5.8 minimum target is 24). */
export const MIN_TOUCH_CELL_PX = 24;

/** Callbacks the editable grid reports to its owner. */
export type GridHandlers = {
  /** Pointer went down: open an undo stroke. */
  onBegin: () => void;
  /** Pointer released or cancelled: close the stroke. */
  onEnd: () => void;
  /** Apply the current tool to a cell. */
  onCell: (x: number, y: number, erase: boolean) => void;
  onUndo: () => void;
  onRedo: () => void;
};

// frob:doc docs/index.md#ship-designs-page
/** SVG ship renderer: crisp per-type blocks with the core ringed in cyan; with `handlers` it is an editor (pointer drag, arrow-key cursor, Enter/Space place, Delete erase, Ctrl+Z/Y), without it a read-only view. */
export function ShipGrid({
  blocks,
  view,
  handlers,
  label,
}: {
  blocks: readonly Block[];
  view: Viewport;
  handlers?: GridHandlers;
  label: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  const [focused, setFocused] = useState(false);
  const cols = view.maxX - view.minX + 1;
  const rows = view.maxY - view.minY + 1;
  const editable = handlers !== undefined;
  const under = blockAt(blocks, cursor.x, cursor.y);

  /** Cell under a pointer event, or null. */
  function cellAt(event: PointerEvent<SVGSVGElement>) {
    const rect = ref.current?.getBoundingClientRect();
    return rect === undefined ? null : cellFromPoint(rect, view, event.clientX, event.clientY);
  }

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    if (handlers === undefined || event.button !== 0) {
      return;
    }
    const cell = cellAt(event);
    if (cell === null) {
      return;
    }
    event.preventDefault();
    ref.current?.focus();
    ref.current?.setPointerCapture?.(event.pointerId);
    dragging.current = true;
    setCursor(cell);
    handlers.onBegin();
    handlers.onCell(cell.x, cell.y, false);
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    if (handlers === undefined) {
      return;
    }
    const cell = cellAt(event);
    if (cell === null) {
      return;
    }
    setCursor((prev) => (prev.x === cell.x && prev.y === cell.y ? prev : cell));
    if (dragging.current && (cell.x !== cursor.x || cell.y !== cursor.y)) {
      handlers.onCell(cell.x, cell.y, false);
    }
  }

  function endDrag() {
    if (dragging.current) {
      dragging.current = false;
      handlers?.onEnd();
    }
  }

  function onKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    if (handlers === undefined) {
      return;
    }
    const step: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    };
    const move = step[event.key];
    if (move !== undefined) {
      event.preventDefault();
      setCursor((prev) => ({
        x: Math.min(view.maxX, Math.max(view.minX, prev.x + move[0])),
        y: Math.min(view.maxY, Math.max(view.minY, prev.y + move[1])),
      }));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handlers.onBegin();
      handlers.onCell(cursor.x, cursor.y, false);
      handlers.onEnd();
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      handlers.onBegin();
      handlers.onCell(cursor.x, cursor.y, true);
      handlers.onEnd();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) {
        handlers.onRedo();
      } else {
        handlers.onUndo();
      }
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
      event.preventDefault();
      handlers.onRedo();
    }
  }

  return (
    <figure className="m-space-0 flex flex-col gap-space-8">
      <div className="overflow-x-auto border border-line bg-paper">
        <svg
          ref={ref}
          viewBox={`0 0 ${cols} ${rows}`}
          role={editable ? "application" : "img"}
          aria-label={label}
          aria-roledescription={editable ? "ship grid editor" : undefined}
          tabIndex={editable ? 0 : undefined}
          shapeRendering="crispEdges"
          className={`block h-auto w-full select-none focus:outline-2 focus:outline-accent ${editable ? "cursor-crosshair" : ""}`}
          style={{
            aspectRatio: `${cols} / ${rows}`,
            ...(editable ? { minWidth: `${cols * MIN_TOUCH_CELL_PX}px`, touchAction: "pan-x pan-y" } : {}),
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        >
          <path
            d={gridPath(view)}
            stroke="var(--color-line)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            fill="none"
          />
          {view.minX <= 0 && view.maxX >= 0 && view.minY <= 0 && view.maxY >= 0 ? (
            <rect
              x={-view.minX}
              y={view.maxY}
              width={1}
              height={1}
              fill="none"
              stroke="var(--color-muted)"
              strokeWidth={1}
              strokeDasharray="3 3"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
          {blocks.map((block) => (
            <BlockRect
              key={`${block.x},${block.y}`}
              block={block}
              top={view.maxY}
              left={view.minX}
              letter={editable || cols <= 40}
            />
          ))}
          {editable && focused ? (
            <rect
              data-testid="cursor"
              x={cursor.x - view.minX}
              y={view.maxY - cursor.y}
              width={1}
              height={1}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>
      </div>
      {editable ? (
        <figcaption
          aria-live="polite"
          className="font-mono text-font-size-12 uppercase tracking-widest text-muted"
        >
          Cell {cursor.x}, {cursor.y}: {under?.type ?? "empty"}
        </figcaption>
      ) : null}
    </figure>
  );
}

// frob:doc docs/index.md#ship-designs-page
/** Small decorative thumbnail of a ship: tight bounds, no letters, hidden from assistive tech (the card names the design). */
export function ShipThumb({ blocks }: { blocks: readonly Block[] }) {
  const view = boundsFor(blocks);
  const cols = view.maxX - view.minX + 1;
  const rows = view.maxY - view.minY + 1;
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${cols} ${rows}`}
      shapeRendering="crispEdges"
      preserveAspectRatio="xMidYMid meet"
      className="block h-space-64 w-full bg-paper"
    >
      {blocks.map((block) => (
        <BlockRect
          key={`${block.x},${block.y}`}
          block={block}
          top={view.maxY}
          left={view.minX}
          letter={false}
        />
      ))}
    </svg>
  );
}
