import { useState } from "react";
import type { CatalogItem } from "@/api/store";
import { Button, ButtonLink } from "@/components/Button";
import { Notice } from "@/components/Notice";
import { categoryLabel, formatCredits, previewPath } from "@/components/storeFormat";

/** Where a card's purchase flow stands: nothing started, asking to confirm, or the request in flight. */
export type BuyPhase = "idle" | "confirm" | "buying";

/** What the card needs from the page to run the buy flow; absent while the player is signed out. */
export type BuyControls = {
  phase: BuyPhase;
  error: string | null;
  /** The player's balance; null while unknown (never disables Buy). */
  balance: number | null;
  onBuy: () => void;
  onConfirm: () => void;
  onCancel: () => void;
};

// frob:ticket 01M2H5T1242JFMB5A03JSDP5KP
// frob:doc docs/index.md#store-page
/** The 64x64 pixel-art preview at /items/<slug>.png; a bordered placeholder with the category initial when the file is missing or fails to load. */
function Preview({ item }: { item: CatalogItem }) {
  const [failed, setFailed] = useState(false);
  if (!failed) {
    return (
      <img
        src={item.preview_url ?? previewPath(item.slug)}
        alt={item.name}
        width={64}
        height={64}
        loading="lazy"
        onError={() => {
          setFailed(true);
        }}
        style={{ imageRendering: "pixelated" }}
        className="h-space-64 w-space-64 shrink-0 border border-line bg-paper object-contain"
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      className="flex h-space-64 w-space-64 shrink-0 items-center justify-center border border-line bg-paper font-display text-font-size-24 uppercase text-muted"
    >
      {item.category.slice(0, 1)}
    </div>
  );
}

// frob:ticket 01M2H5T129NG0XCDSDSKV6PFT9
// frob:doc docs/index.md#store-page
/** The action row: Log in when signed out, an Owned tag when owned, otherwise Buy and its confirm step. */
function Actions({ item, buy }: { item: CatalogItem; buy: BuyControls | null }) {
  if (item.owned) {
    return null;
  }
  if (buy === null) {
    return (
      <ButtonLink href="/login" variant="secondary">
        Log in to buy
      </ButtonLink>
    );
  }
  if (buy.phase === "idle") {
    if (buy.balance !== null && buy.balance < item.price) {
      return (
        <div className="flex flex-col gap-space-4">
          <Button variant="secondary" disabled aria-label={`Buy ${item.name}`}>
            Buy
          </Button>
          <p className="m-space-0 text-font-size-12 text-muted">
            Need {formatCredits(item.price - buy.balance)} more
          </p>
        </div>
      );
    }
    return (
      <Button variant="secondary" onClick={buy.onBuy} aria-label={`Buy ${item.name}`}>
        Buy
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-space-8">
      <p className="font-mono text-font-size-14 text-ink wrap-anywhere">
        Spend {formatCredits(item.price)} to buy {item.name}?
      </p>
      <div className="flex flex-wrap gap-space-8">
        <Button
          variant="primary"
          disabled={buy.phase === "buying"}
          onClick={buy.onConfirm}
          aria-label={`Confirm purchase of ${item.name}`}
        >
          {buy.phase === "buying" ? "Buying" : "Confirm"}
        </Button>
        <Button variant="secondary" disabled={buy.phase === "buying"} onClick={buy.onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

// frob:ticket 01M2H5T1242JFMB5A03JSDP5KP
// frob:doc docs/index.md#store-page
/** One catalog card: preview, name, category, price, Owned and Equipped tags, and the buy flow (null `buy` means signed out). */
export function ItemCard({
  item,
  buy,
  equipped = false,
}: {
  item: CatalogItem;
  buy: BuyControls | null;
  equipped?: boolean;
}) {
  return (
    <li className="flex min-w-space-0 flex-col gap-space-12 border border-line bg-panel p-space-16">
      <div className="flex items-start gap-space-12">
        <Preview item={item} />
        <div className="flex min-w-space-0 flex-col gap-space-4">
          <h3 className="font-display text-font-size-16 text-ink wrap-anywhere">{item.name}</h3>
        <p className="font-mono text-font-size-12 uppercase tracking-widest text-muted">
          {categoryLabel(item.category)}
        </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-space-8">
        <span className="font-mono text-font-size-16 font-semibold tabular-nums text-ink">
          {formatCredits(item.price)}
        </span>
        <div className="flex flex-wrap gap-space-8">
          {item.owned ? (
            <span className="border border-accent px-space-8 py-space-4 font-mono text-font-size-12 uppercase tracking-widest text-accent">
              Owned
            </span>
          ) : null}
          {item.owned && equipped ? (
            <span className="border border-ink px-space-8 py-space-4 font-mono text-font-size-12 uppercase tracking-widest text-ink">
              Equipped
            </span>
          ) : null}
        </div>
      </div>
      <Actions item={item} buy={buy} />
      {buy?.error != null ? (
        <Notice tone="error" role="alert">
          <span>{buy.error}</span>
        </Notice>
      ) : null}
    </li>
  );
}
