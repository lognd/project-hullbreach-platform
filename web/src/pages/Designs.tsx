import { useCallback, useEffect, useRef, useState } from "react";
import {
  deleteDesign,
  designErrorMessage,
  fetchDesign,
  listDesigns,
  type DesignSummary,
} from "@/api/designs";
import { useSession } from "@/auth/session";
import { Button, ButtonLink } from "@/components/Button";
import { Loading, Notice } from "@/components/Notice";
import { Page } from "@/components/Page";
import { EmptyState, Panel, SkeletonRows, StatTile } from "@/components/Readout";
import { SignInPrompt } from "@/components/SignInPrompt";
import { ShipThumb } from "@/components/ship/ShipGrid";
import { MAX_DESIGNS, fromDesign, type Block } from "@/components/ship/grid";
import { logInfo, logWarn } from "@/components/ship/log";

/** What the list is showing: waiting, the loaded rows, or a failure. */
type ListState =
  | { status: "loading" }
  | { status: "ready"; designs: DesignSummary[] }
  | { status: "error"; message: string };

/** Thumbnails fetched so far by design id; `null` marks one that failed or was not a readable design. */
type Thumbs = Record<string, Block[] | null>;

/** Most thumbnail requests in flight at once, so 50 designs do not stampede the server. */
const THUMB_CONCURRENCY = 4;

/** "2026-11-29 14:05" in UTC from an ISO timestamp, matching the date-only style of match history. */
function formatUpdated(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

/** One design card: thumbnail, name, block count, updated time, and Open / Delete with an inline confirm step. */
function DesignCard({
  design,
  thumb,
  confirming,
  busy,
  onAskDelete,
  onCancel,
  onDelete,
}: {
  design: DesignSummary;
  thumb: Block[] | null | undefined;
  confirming: boolean;
  busy: boolean;
  onAskDelete: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <li>
      <Panel className="flex h-full flex-col gap-space-12 p-space-16">
        <div className="border border-line">
          {thumb === undefined ? (
            <div aria-hidden="true" className="h-space-64 bg-paper" />
          ) : (
            <ShipThumb blocks={thumb ?? []} />
          )}
        </div>
        <h2 className="wrap-anywhere text-font-size-16 font-semibold text-ink">{design.name}</h2>
        <dl className="grid grid-cols-2 gap-space-12">
          <StatTile label="Blocks" value={design.block_count} />
          <div className="flex flex-col gap-space-4">
            <dt className="font-mono text-font-size-12 uppercase tracking-widest text-muted">
              Updated
            </dt>
            <dd className="font-mono text-font-size-14 tabular-nums text-ink">
              <time dateTime={design.updated_at}>{formatUpdated(design.updated_at)}</time>
            </dd>
          </div>
        </dl>
        {confirming ? (
          <div
            role="group"
            aria-label={`Confirm deleting ${design.name}`}
            className="flex flex-wrap items-center gap-space-8"
          >
            <span className="text-font-size-14 text-ink">Delete this design?</span>
            <Button variant="secondary" onClick={onDelete} disabled={busy}>
              {busy ? "Deleting" : "Confirm delete"}
            </Button>
            <Button onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-space-8">
            <ButtonLink
              href={`/designs/${design.id}`}
              aria-label={`Open ${design.name}`}
            >
              Open
            </ButtonLink>
            <Button onClick={onAskDelete} aria-label={`Delete ${design.name}`}>
              Delete
            </Button>
          </div>
        )}
      </Panel>
    </li>
  );
}

// frob:doc docs/index.md#ship-designs-page
/** Ship designs list: the signed-in player's saved designs as cards with pixel thumbnails, Open and Delete (inline confirm), and a New design call to action. */
export function Designs() {
  const session = useSession();
  const token = session?.token ?? null;
  const [state, setState] = useState<ListState>({ status: "loading" });
  const [thumbs, setThumbs] = useState<Thumbs>({});
  const [attempt, setAttempt] = useState(0);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const countRef = useRef<HTMLParagraphElement>(null);

  // After a delete the focused button is gone; park focus on the count line so keyboard users keep their place.
  useEffect(() => {
    if (notice?.tone === "ok") {
      countRef.current?.focus();
    }
  }, [notice]);

  useEffect(() => {
    if (token === null) {
      return;
    }
    let cancelled = false;
    setState({ status: "loading" });
    setThumbs({});
    listDesigns(token)
      .then(async (designs) => {
        if (cancelled) {
          return;
        }
        logInfo(`loaded ${designs.length} designs`);
        setState({ status: "ready", designs });
        const queue = [...designs];
        const worker = async (): Promise<void> => {
          for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
            let blocks: Block[] | null = null;
            try {
              blocks = fromDesign((await fetchDesign(token, next.id)).design);
            } catch (error) {
              logWarn(`thumbnail for ${next.id} failed`, error);
            }
            if (cancelled) {
              return;
            }
            const id = next.id;
            setThumbs((previous) => ({ ...previous, [id]: blocks }));
          }
        };
        await Promise.all(Array.from({ length: THUMB_CONCURRENCY }, worker));
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          logWarn("list failed", error);
          setState({ status: "error", message: designErrorMessage(error) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, attempt]);

  const remove = useCallback(
    async (design: DesignSummary): Promise<void> => {
      if (token === null) {
        return;
      }
      setDeletingId(design.id);
      try {
        await deleteDesign(token, design.id);
        logInfo(`deleted ${design.id}`);
        setState((previous) =>
          previous.status === "ready"
            ? { status: "ready", designs: previous.designs.filter((d) => d.id !== design.id) }
            : previous,
        );
        setNotice({ tone: "ok", text: `Deleted ${design.name}.` });
        setConfirmId(null);
      } catch (error) {
        logWarn(`delete ${design.id} failed`, error);
        setNotice({ tone: "error", text: designErrorMessage(error) });
      } finally {
        setDeletingId(null);
      }
    },
    [token],
  );

  if (token === null) {
    return <SignInPrompt title="Designs" reason="to build and see your ship designs." />;
  }

  const crumbs = [{ label: "Designs" }];
  const purpose = "Build ships on the block grid and keep your best blueprints.";
  if (state.status === "loading") {
    return (
      <Page crumbs={crumbs} title="Designs" purpose={purpose} width="wide">
        <Loading label="Loading designs" />
        <SkeletonRows count={3} />
      </Page>
    );
  }
  if (state.status === "error") {
    return (
      <Page crumbs={crumbs} title="Designs" purpose={purpose} width="wide">
        <Notice tone="error" role="alert">
          <span>{state.message}</span>
          <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
        </Notice>
      </Page>
    );
  }

  const { designs } = state;
  const full = designs.length >= MAX_DESIGNS;
  return (
    <Page crumbs={crumbs} title="Designs" purpose={purpose} width="wide">
      <div className="flex flex-wrap items-center justify-between gap-space-12">
        <p
          ref={countRef}
          tabIndex={-1}
          className="font-mono text-font-size-12 uppercase tracking-widest text-muted focus:outline-none"
        >
          {designs.length} of {MAX_DESIGNS} saved
        </p>
        {full ? (
          <p className="text-font-size-14 text-muted">
            Design limit reached. Delete one to make room.
          </p>
        ) : (
          <ButtonLink href="/designs/new" variant="primary">
            New design
          </ButtonLink>
        )}
      </div>
      {notice !== null ? (
        <Notice tone={notice.tone} role={notice.tone === "error" ? "alert" : "status"}>
          <span>{notice.text}</span>
        </Notice>
      ) : null}
      {designs.length === 0 ? (
        <EmptyState
          title="No designs yet."
          hint="Saved ships appear here with a thumbnail, block count and last edit."
          action={
            <ButtonLink href="/designs/new" variant="primary">
              Build your first ship
            </ButtonLink>
          }
        />
      ) : (
        <ul className="grid gap-space-16 sm:grid-cols-2 lg:grid-cols-3">
          {designs.map((design) => (
            <DesignCard
              key={design.id}
              design={design}
              thumb={thumbs[design.id]}
              confirming={confirmId === design.id}
              busy={deletingId === design.id}
              onAskDelete={() => {
                setNotice(null);
                setConfirmId(design.id);
              }}
              onCancel={() => setConfirmId(null)}
              onDelete={() => {
                void remove(design);
              }}
            />
          ))}
        </ul>
      )}
    </Page>
  );
}
