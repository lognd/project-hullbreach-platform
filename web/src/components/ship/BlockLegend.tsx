import { paintFor } from "@/components/ship/ShipGrid";
import { BLOCK_SPECS, type BlockSpec } from "@/components/ship/grid";

// frob:doc docs/index.md#ship-designs-page
/** A small square in a block's grid colours with its letter, so the palette and legend match what the grid draws. */
export function BlockSwatch({ spec }: { spec: BlockSpec }) {
  const paint = paintFor(spec.type);
  return (
    <svg aria-hidden="true" viewBox="0 0 1 1" className="block h-space-16 w-space-16 shrink-0">
      <rect
        x={0.05}
        y={0.05}
        width={0.9}
        height={0.9}
        fill={paint.fill}
        stroke={paint.stroke}
        strokeWidth={0.1}
      />
      <text
        x={0.5}
        y={0.5}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={0.6}
        fontWeight={700}
        fill={spec.type === "Thruster" || spec.type === "Core" ? "var(--color-paper)" : "var(--color-ink)"}
      >
        {spec.code}
      </text>
    </svg>
  );
}

// frob:doc docs/index.md#ship-designs-page
/** Key to the letters drawn on the grid: swatch, block name, cost and one-line role for every block type. */
export function BlockLegend() {
  return (
    <ul aria-label="Block legend" className="flex flex-col gap-space-8 text-font-size-14 text-ink">
      {BLOCK_SPECS.map((spec) => (
        <li key={spec.type} className="flex items-center gap-space-8">
          <BlockSwatch spec={spec} />
          <span className="font-semibold">{spec.type}</span>
          <span className="text-muted">
            {spec.cost} pts. {spec.blurb}
          </span>
        </li>
      ))}
    </ul>
  );
}
