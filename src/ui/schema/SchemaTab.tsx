// The Schema tab (C9.6b, SPEC F6, handoff S03h, S06e). A picker for the body group, then either
// the tree or the JSON Schema of the tree (with Copy). The tree is an ARIA tree: the container
// keeps focus and points at the active row; Up and Down move, Right expands or enters, Left
// collapses or climbs, Home and End jump, Enter and Space toggle. Every row draws its claim: the
// connector and type through the evidence level, presence as a pie with k of n, and notes in
// words ("in every sampled object (k of n)", never "required"). When nothing could be inferred
// the tab says why, with find numbers, and offers the bodies.
import { CopyButton } from "../primitives/CopyButton";
import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import type { SchemaGroupView } from "../../engine/view/types";
import type { SchemasState } from "../../state/store";
import { Button } from "../primitives/Button";
import { Evidence, EvidenceRule, Withheld } from "../primitives/Evidence";
import { padFind } from "../primitives/FindNumber";
import { Icon } from "../primitives/Icon";
import { Corners } from "../primitives/Overlays";
import { PresencePie } from "../primitives/PresencePie";
import { CodeViewer } from "../body/CodeViewer";
import { jsonLines } from "../body/jsonLines";
import { count } from "../detail/overviewText";
import { buildTree, jsonSchemaOf, typeText, type TreeNode } from "./schemaTree";

interface Props {
  schemas: SchemasState | undefined;
  loadSchemas: () => void;
  onShowBodies: (side: "request" | "response") => void;
  largest: number;
}

const NOTE_WORDS: Readonly<Record<string, string>> = {
  "depth limit reached": "depth limit reached: deeper levels not inferred",
  "partial array": "from part of the array's elements (element limit)",
  "properties truncated": "more properties than the limit: the rest not listed",
  "keys withheld": "",
};

function groupLabel(g: SchemaGroupView): string {
  const where = g.direction === "request" ? "request" : String(g.status ?? "response");
  return `${where} · ${g.mediaType ?? "no content type"} · ${count(g.bodies)}`;
}

function notesOf(t: TreeNode): string[] {
  const n = t.node;
  const out: string[] = [];
  if (n.required === true && n.presence !== undefined)
    out.push(`in every sampled object (${count(n.presence.present)} of ${count(n.presence.of)})`);
  if (n.requiredWithheld === true)
    out.push("in every object seen, from too few bodies to infer more");
  for (const note of n.notes) if (NOTE_WORDS[note] !== "") out.push(NOTE_WORDS[note] ?? note);
  return out;
}

function Unavailable({
  g,
  largest,
  onShow,
}: {
  g: SchemaGroupView;
  largest: number;
  onShow: () => void;
}) {
  const finds = g.entryIds.map((id) => `№ ${padFind(id, largest)}`).join(", ");
  const one = g.bodies === 1;
  const status = g.status === undefined ? "" : `${String(g.status)} `;
  const noun =
    g.direction === "request"
      ? one
        ? "request body"
        : "request bodies"
      : `${status}${one ? "response" : "responses"}`;
  const which = one ? "The" : g.bodies === 2 ? "Both" : `All ${count(g.bodies)}`;
  const reason =
    g.note === "no body could be parsed"
      ? `${one ? "The" : `None of the ${count(g.bodies)}`} ${noun} could ${one ? "not " : ""}be parsed as JSON (${finds}).`
      : `${which} observed ${noun} ${one ? "is" : "are"} ${g.mediaType ?? "without a content type"} (${finds}). A schema is only inferred from JSON samples.`;
  return (
    <section className="raised schema-none" aria-labelledby="schema-none-title">
      <Corners />
      <h3 id="schema-none-title" className="schema-none-title">
        No schema inferred
      </h3>
      <p>{reason}</p>
      <Button size="sm" onClick={onShow}>
        See the bodies
      </Button>
    </section>
  );
}

function Tree({ g }: { g: SchemaGroupView }) {
  const treeId = useId();
  const all = useMemo(() => buildTree(g), [g]);
  const [collapsed, setCollapsed] = useState<ReadonlySet<number>>(new Set());
  const [active, setActive] = useState<number | null>(null);
  // Rows shown: every node whose ancestors are all expanded, in pre-order.
  const visible = useMemo(() => {
    const out: number[] = [];
    for (const t of all) {
      let p = t.parent;
      let hidden = false;
      while (p !== null) {
        if (collapsed.has(p)) {
          hidden = true;
          break;
        }
        p = all[p]?.parent ?? null;
      }
      if (!hidden) out.push(t.index);
    }
    return out;
  }, [all, collapsed]);
  const cursor = active !== null && visible.includes(active) ? active : (visible[0] ?? null);
  const toggle = (i: number, open: boolean) =>
    setCollapsed((s) => {
      const next = new Set(s);
      if (open) next.delete(i);
      else next.add(i);
      return next;
    });
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (cursor === null) return;
    const at = visible.indexOf(cursor);
    const t = all[cursor] as TreeNode;
    const hasKids = t.children.length > 0;
    const open = hasKids && !collapsed.has(cursor);
    const go = (i: number | undefined) => {
      if (i !== undefined) setActive(i);
    };
    const keys: Record<string, () => void> = {
      ArrowDown: () => go(visible[at + 1]),
      ArrowUp: () => go(visible[at - 1]),
      Home: () => go(visible[0]),
      End: () => go(visible.at(-1)),
      ArrowRight: () =>
        hasKids && !open ? toggle(cursor, true) : open ? go(t.children[0]) : undefined,
      ArrowLeft: () =>
        open ? toggle(cursor, false) : t.parent !== null ? go(t.parent) : undefined,
      Enter: () => (hasKids ? toggle(cursor, !open) : undefined),
      " ": () => (hasKids ? toggle(cursor, !open) : undefined),
    };
    const run = keys[e.key];
    if (run === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    run();
  };
  const rowId = (i: number) => `${treeId}-n${String(i)}`;
  return (
    <div
      className="schema-tree"
      role="tree"
      aria-label={`Schema of ${groupLabel(g)}`}
      tabIndex={0}
      aria-activedescendant={active === null || cursor === null ? undefined : rowId(cursor)}
      onKeyDown={onKeyDown}
      onFocus={() => {
        if (active === null && cursor !== null) setActive(cursor);
      }}
    >
      {visible.map((i) => {
        const t = all[i] as TreeNode;
        const n = t.node;
        const siblings = t.parent === null ? [i] : (all[t.parent]?.children ?? [i]);
        const notes = notesOf(t);
        const type = typeText(t, all);
        return (
          <div
            key={i}
            id={rowId(i)}
            role="treeitem"
            className="schema-row"
            data-label={t.label}
            data-active={active !== null && i === cursor ? "" : undefined}
            aria-level={n.depth + 1}
            aria-setsize={siblings.length}
            aria-posinset={siblings.indexOf(i) + 1}
            aria-expanded={t.children.length > 0 ? !collapsed.has(i) : undefined}
            onClick={() => setActive(i)}
          >
            <span
              className="schema-name"
              style={{ paddingLeft: `calc(var(--sp-6) * ${String(n.depth)})` }}
            >
              {n.depth > 0 ? <EvidenceRule level={n.claim.level} length="sm" /> : null}
              {t.children.length > 0 ? (
                <button
                  type="button"
                  className="schema-toggle"
                  tabIndex={-1}
                  aria-hidden="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActive(i);
                    toggle(i, collapsed.has(i));
                  }}
                >
                  <Icon name={collapsed.has(i) ? "chevronRight" : "chevronDown"} />
                </button>
              ) : null}
              <span className={n.role === "root" ? "schema-root" : undefined}>{t.label}</span>
            </span>
            {/* Named from content (C11.1, WCAG 2.5.3): name, type, its level in words, presence,
                notes; the hidden commas take no grid cell. */}
            <span className="visually-hidden">,</span>{" "}
            <span className="schema-type">
              <Evidence level={n.claim.level}>{type}</Evidence>
              {n.type === "oneOf" ? <span className="schema-tag">oneOf</span> : null}
              <span className="visually-hidden">{`, ${n.claim.level}`}</span>
            </span>{" "}
            <span className="schema-presence">
              {n.presence === undefined ? null : (
                <>
                  <span className="visually-hidden">,</span>{" "}
                  <PresencePie k={n.presence.present} n={n.presence.of} size="sm" noun="objects" />
                </>
              )}
            </span>{" "}
            {notes.length > 0 || (n.withheld ?? 0) > 0 ? (
              <span className="visually-hidden">,</span>
            ) : null}{" "}
            <span className="schema-notes">
              {n.withheld !== undefined && n.withheld > 0 ? (
                <span className="schema-withheld">
                  <Withheld /> {count(n.withheld)} {n.withheld === 1 ? "key" : "keys"} withheld
                </span>
              ) : null}
              {notes.join(" · ")}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function SchemaTab({ schemas, loadSchemas, onShowBodies, largest }: Props) {
  useEffect(() => {
    if (schemas === undefined) loadSchemas();
  }, [schemas, loadSchemas]);
  const [index, setIndex] = useState(0);
  const [raw, setRaw] = useState(false);
  const groups = schemas?.kind === "ready" ? schemas.groups : [];
  const g = groups[index] ?? groups[0];
  const json = useMemo(
    () => (g === undefined ? "" : JSON.stringify(jsonSchemaOf(buildTree(g)), null, 2)),
    [g],
  );
  if (schemas === undefined || schemas.kind === "loading")
    return <p className="body-note">Reading the schemas of this endpoint…</p>;
  if (schemas.kind === "failed")
    return <p className="body-note">The schemas of this endpoint could not be read.</p>;
  if (g === undefined)
    return (
      <p className="body-note">No body was captured for this endpoint, so there is no schema.</p>
    );
  const sampledDown = g.sampled !== undefined && g.sampled.chosen < g.sampled.observed;
  return (
    <div className="schema">
      <div className="message-pickers">
        <span className="sidebar-caption">Schema for</span>
        <select
          className="select"
          name="schema-group"
          aria-label="Body group"
          value={String(groups.indexOf(g))}
          onChange={(e) => setIndex(Number(e.currentTarget.value))}
        >
          {groups.map((x, i) => (
            <option key={i} value={String(i)}>
              {groupLabel(x)}
            </option>
          ))}
        </select>
        {g.state === "inferred" ? (
          <span className="schema-views" role="group" aria-label="Schema view">
            <button
              type="button"
              className="toggle"
              aria-pressed={!raw}
              onClick={() => setRaw(false)}
            >
              Tree
            </button>
            <button
              type="button"
              className="toggle"
              aria-pressed={raw}
              onClick={() => setRaw(true)}
            >
              JSON Schema
            </button>
          </span>
        ) : null}
      </div>
      {g.state === "unavailable" ? (
        <Unavailable g={g} largest={largest} onShow={() => onShowBodies(g.direction)} />
      ) : (
        <>
          {sampledDown && g.sampled !== undefined ? (
            <p className="schema-banner">
              <EvidenceRule level="Uncertain" length="sm" />
              <span>
                <strong>
                  Sampled {count(g.sampled.chosen)} of {count(g.sampled.observed)} bodies.
                </strong>{" "}
                The sample limit was reached, so every type here is Uncertain (dotted); samples are
                spread across the capture.
              </span>
            </p>
          ) : null}
          {raw ? (
            <>
              <div className="message-pickers">
                <span className="body-note">
                  JSON Schema built from this tree; the export adds its notes.
                </span>
                <CopyButton label="Copy JSON Schema" text={() => json} />
              </div>
              <CodeViewer label="JSON Schema" lines={jsonLines(json) ?? []} />
            </>
          ) : (
            <Tree g={g} />
          )}
          {g.omittedNodes > 0 ? (
            <p className="body-note">{count(g.omittedNodes)} more nodes not sent (view limit).</p>
          ) : null}
        </>
      )}
    </div>
  );
}
