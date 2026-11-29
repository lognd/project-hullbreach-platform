import { useEffect, useMemo, useReducer, useState } from "react";
import { useParams } from "react-router-dom";
import {
  createDesign,
  designErrorMessage,
  fetchDesign,
  updateDesign,
} from "@/api/designs";
import { ApiError } from "@/api/auth";
import { useSession } from "@/auth/session";
import { Button, ButtonLink } from "@/components/Button";
import { Loading, Notice } from "@/components/Notice";
import { Page } from "@/components/Page";
import { Panel, StatTile } from "@/components/Readout";
import { SignInPrompt } from "@/components/SignInPrompt";
import { navigate } from "@/components/navigate";
import { ShipGrid, type GridHandlers } from "@/components/ship/ShipGrid";
import { editorReducer, initialEditor, type Tool } from "@/components/ship/editorState";
import {
  BLOCK_SPECS,
  MAX_BLOCKS,
  MAX_NAME_CHARS,
  MAX_POINTS,
  STARTER_BLOCKS,
  fromDesign,
  isSavable,
  toDesign,
  totalCost,
  validate,
  viewportFor,
  type Block,
} from "@/components/ship/grid";
import { logInfo, logWarn } from "@/components/ship/log";

/** Where the design came from: still loading, loaded (or new), or failed to load. */
type LoadState =
  | { status: "loading" }
  | { status: "ready" }
  | { status: "error"; message: string };

/** Save progress shown beside the Save button. */
type SaveState =
  | { status: "idle" }
  | { status: "saving" }
  | { status: "saved" }
  | { status: "error"; message: string };

/** Fixed minimum grid size so a small ship still has room to grow. */
const MIN_COLS = 21;
const MIN_ROWS = 13;

/** Stable JSON of blocks, used to tell whether the editor differs from what was last saved. */
function signature(name: string, blocks: readonly Block[]): string {
  return JSON.stringify([name, toDesign(blocks)]);
}

// frob:doc docs/index.md#ship-designs-page
/** Design viewer and editor for /designs/new and /designs/:id: grid, palette with costs, erase, undo/redo/clear, starter, live points and blocks readouts, and save with loading/error/success states; existing designs open read-only until Edit is pressed. */
export function DesignEditor() {
  const { id } = useParams();
  const session = useSession();
  const token = session?.token ?? null;
  const isNew = id === undefined;
  const [editor, dispatch] = useReducer(editorReducer, undefined, () => initialEditor());
  const [name, setName] = useState("");
  const [tool, setTool] = useState<Tool>({ kind: "place", type: "Hull" });
  const [editing, setEditing] = useState(isNew);
  const [load, setLoad] = useState<LoadState>(isNew ? { status: "ready" } : { status: "loading" });
  const [save, setSave] = useState<SaveState>({ status: "idle" });
  const [savedSig, setSavedSig] = useState(signature("", []));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (token === null || id === undefined) {
      return;
    }
    let cancelled = false;
    setLoad({ status: "loading" });
    fetchDesign(token, id)
      .then((detail) => {
        if (cancelled) {
          return;
        }
        const blocks = fromDesign(detail.design);
        if (blocks === null) {
          logWarn(`design ${id} is not a readable ship`, detail.design);
          setLoad({ status: "error", message: "This design could not be read." });
          return;
        }
        logInfo(`opened design ${id} (${blocks.length} blocks)`);
        dispatch({ type: "load", blocks });
        setName(detail.name);
        setSavedSig(signature(detail.name, blocks));
        setLoad({ status: "ready" });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          logWarn(`load ${id} failed`, error);
          setLoad({ status: "error", message: designErrorMessage(error) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, id, attempt]);

  const { blocks } = editor;
  const view = useMemo(() => viewportFor(blocks, MIN_COLS, MIN_ROWS), [blocks]);
  const points = totalCost(blocks);
  const issues = validate(blocks);
  const trimmed = name.trim();
  const dirty = signature(name, blocks) !== savedSig;
  const nameOk = trimmed.length >= 1 && trimmed.length <= MAX_NAME_CHARS;
  const canSave = editing && nameOk && isSavable(blocks) && save.status !== "saving";

  const handlers: GridHandlers = {
    onBegin: () => dispatch({ type: "begin" }),
    onEnd: () => dispatch({ type: "end" }),
    onCell: (x, y, erase) =>
      dispatch({ type: "apply", x, y, tool: erase ? { kind: "erase" } : tool }),
    onUndo: () => dispatch({ type: "undo" }),
    onRedo: () => dispatch({ type: "redo" }),
  };

  async function onSave(): Promise<void> {
    if (token === null || !canSave) {
      return;
    }
    const payload = { name: trimmed, design: toDesign(blocks) };
    setSave({ status: "saving" });
    try {
      const saved = isNew ? await createDesign(token, payload) : await updateDesign(token, id, payload);
      logInfo(`${isNew ? "created" : "updated"} design ${saved.id}`);
      setSavedSig(signature(name, blocks));
      setSave({ status: "saved" });
      if (isNew) {
        navigate(`/designs/${saved.id}`);
      }
    } catch (error) {
      logWarn("save failed", error);
      const where = error instanceof ApiError && error.field ? ` (${error.field})` : "";
      setSave({ status: "error", message: `${designErrorMessage(error)}${where}` });
    }
  }

  if (token === null) {
    return <SignInPrompt title="Designs" reason="to build and see your ship designs." />;
  }

  const crumbs = [
    { label: "Designs", href: "/designs" },
    { label: isNew ? "New design" : name || "Design" },
  ];
  const title = isNew ? "New design" : name || "Design";
  const purpose = editing
    ? "Pick a block, then click or drag on the grid. Keyboard: arrows move, Enter places, Delete erases."
    : "Viewing a saved ship. Press Edit to change it.";

  if (load.status === "loading") {
    return (
      <Page crumbs={crumbs} title={title} width="wide">
        <Loading label="Loading design" />
      </Page>
    );
  }
  if (load.status === "error") {
    return (
      <Page crumbs={crumbs} title="Design" width="wide">
        <Notice tone="error" role="alert">
          <span>{load.message}</span>
          <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
        </Notice>
        <ButtonLink href="/designs">Back to designs</ButtonLink>
      </Page>
    );
  }

  return (
    <Page crumbs={crumbs} title={title} purpose={purpose} width="wide">
      <div className="grid gap-space-24 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-space-0 flex-col gap-space-12">
          <ShipGrid
            blocks={blocks}
            view={view}
            handlers={editing ? handlers : undefined}
            label={`Ship grid, ${blocks.length} blocks`}
          />
          {editor.notice !== null ? (
            <Notice tone="info" role="status">
              <span>{editor.notice}</span>
              <Button onClick={() => dispatch({ type: "dismiss" })}>Dismiss</Button>
            </Notice>
          ) : null}
        </div>
        <div className="flex flex-col gap-space-16">
          <Panel className="flex flex-col gap-space-12 p-space-16">
            <h2 className="font-mono text-font-size-12 uppercase tracking-widest text-muted">
              Budget
            </h2>
            <dl className="grid grid-cols-2 gap-space-12">
              <StatTile label="Points" value={`${points}/${MAX_POINTS}`} tone={points > MAX_POINTS ? "fail" : "plain"} />
              <StatTile label="Blocks" value={`${blocks.length}/${MAX_BLOCKS}`} tone={blocks.length > MAX_BLOCKS ? "fail" : "plain"} />
            </dl>
            {issues.length > 0 ? (
              <ul aria-label="Design issues" className="flex flex-col gap-space-4 text-font-size-14 text-ink">
                {issues.map((issue) => (
                  <li key={issue.message}>
                    {issue.kind === "error" ? "Error: " : "Note: "}
                    {issue.message}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-font-size-14 text-muted">Ship is valid.</p>
            )}
          </Panel>

          {editing ? (
            <Panel className="flex flex-col gap-space-12 p-space-16">
              <h2 className="font-mono text-font-size-12 uppercase tracking-widest text-muted">
                Palette
              </h2>
              <div role="radiogroup" aria-label="Tool" className="grid grid-cols-2 gap-space-8">
                {BLOCK_SPECS.map((spec) => {
                  const active = tool.kind === "place" && tool.type === spec.type;
                  return (
                    <button
                      key={spec.type}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      title={spec.blurb}
                      onClick={() => setTool({ kind: "place", type: spec.type })}
                      className={`flex items-center justify-between gap-space-8 border px-space-12 py-space-8 text-left font-mono text-font-size-12 uppercase tracking-widest text-ink ${active ? "border-accent bg-panel" : "border-line"}`}
                    >
                      <span>{spec.type}</span>
                      <span className="tabular-nums text-muted">{spec.cost}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  role="radio"
                  aria-checked={tool.kind === "erase"}
                  onClick={() => setTool({ kind: "erase" })}
                  className={`col-span-2 border px-space-12 py-space-8 text-left font-mono text-font-size-12 uppercase tracking-widest text-ink ${tool.kind === "erase" ? "border-accent bg-panel" : "border-line"}`}
                >
                  Erase
                </button>
              </div>
              <div className="flex flex-wrap gap-space-8">
                <Button onClick={() => dispatch({ type: "undo" })} disabled={editor.past.length === 0}>
                  Undo
                </Button>
                <Button onClick={() => dispatch({ type: "redo" })} disabled={editor.future.length === 0}>
                  Redo
                </Button>
                <Button onClick={() => dispatch({ type: "clear" })} disabled={blocks.length === 0}>
                  Clear
                </Button>
                <Button onClick={() => dispatch({ type: "load", blocks: [...STARTER_BLOCKS] })}>
                  Starter
                </Button>
              </div>
            </Panel>
          ) : null}

          <Panel className="flex flex-col gap-space-12 p-space-16">
            {editing ? (
              <div className="flex flex-col gap-space-4">
                <label htmlFor="design-name" className="font-mono text-font-size-12 uppercase tracking-widest text-muted">
                  Name
                </label>
                <input
                  id="design-name"
                  type="text"
                  value={name}
                  maxLength={MAX_NAME_CHARS}
                  onChange={(event) => {
                    setName(event.target.value);
                    setSave({ status: "idle" });
                  }}
                  className="border border-line bg-paper px-space-12 py-space-8 text-font-size-16 text-ink"
                />
              </div>
            ) : null}
            {save.status === "error" ? (
              <Notice tone="error" role="alert">
                <span>{save.message}</span>
              </Notice>
            ) : null}
            {save.status === "saved" && !dirty ? (
              <Notice tone="ok" role="status">
                <span>Saved.</span>
              </Notice>
            ) : null}
            {editing && dirty ? (
              <p className="font-mono text-font-size-12 uppercase tracking-widest text-muted">
                Unsaved changes
              </p>
            ) : null}
            <div className="flex flex-wrap gap-space-8">
              {editing ? (
                <Button variant="primary" onClick={() => void onSave()} disabled={!canSave}>
                  {save.status === "saving" ? "Saving" : "Save"}
                </Button>
              ) : (
                <Button variant="primary" onClick={() => setEditing(true)}>
                  Edit
                </Button>
              )}
              <ButtonLink href="/designs">Back</ButtonLink>
            </div>
          </Panel>
        </div>
      </div>
    </Page>
  );
}
