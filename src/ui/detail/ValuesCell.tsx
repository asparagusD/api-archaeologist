// Observed values of one parameter or header (C9.5): the first three, then "and m more" expands
// the rest in place and becomes "show fewer" (focus stays on it); values beyond the engine's cap were never sent and are only counted. A
// withheld value is the Withheld component (hatch and [REDACTED]); where the worker names its
// field, it offers "Reveal original value" (C9.7b), whose original lives only in that
// component. Long values truncate by CSS and keep the whole text in the
// DOM and in a title. Every value is Safe text, rendered as text.
import { useId, useState } from "react";
import type { ValueView } from "../../engine/view/types";
import { Withheld } from "../primitives/Evidence";
import { RevealValue } from "../reveal/RevealValue";
import { count } from "./overviewText";

const FIRST = 3;

export function ValuesCell({ values, more }: { values: readonly ValueView[]; more: number }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const shown = open ? values : values.slice(0, FIRST);
  const folded = values.length - shown.length + (open ? 0 : more);
  if (values.length === 0) return <span className="values-none">none observed</span>;
  return (
    <span className="values" id={listId}>
      {shown.map((v, i) => (
        <span key={`${String(i)}:${v.text}`} className="value">
          {v.redacted ? (
            v.reveal === undefined ? (
              <Withheld />
            ) : (
              <RevealValue entryId={v.reveal.entryId} field={v.reveal.field} size="inline" />
            )
          ) : (
            <span className="value-text" title={v.text}>
              {v.text}
            </span>
          )}
        </span>
      ))}
      {/* The toggle stays in place when open, so keyboard focus never falls to the page. */}
      {values.length > FIRST || more > 0 ? (
        open ? (
          <button
            type="button"
            className="values-more"
            aria-expanded={true}
            aria-controls={listId}
            onClick={() => setOpen(false)}
          >
            show fewer
          </button>
        ) : (
          <button
            type="button"
            className="values-more"
            aria-expanded={false}
            aria-controls={listId}
            aria-label={`and ${count(folded)} more ${folded === 1 ? "value" : "values"}`}
            onClick={() => setOpen(true)}
          >
            +{count(folded)}
          </button>
        )
      ) : null}
      {open && more > 0 ? (
        <span className="values-limit">{count(more)} more not listed (value limit)</span>
      ) : null}
    </span>
  );
}
