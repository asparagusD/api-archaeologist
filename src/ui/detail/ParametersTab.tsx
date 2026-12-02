// The Parameters tab (C9.5, SPEC F4, handoff S03b): one table of path, query and header
// parameters. Headers the browser sets (A21, an inferred group) fold behind a counted button, so
// they stay one keypress away and nothing seems to vanish. Authorization and Cookie are reported,
// not modelled (A8): a note with k of n replaces their rows, and the Headers tab lists them with
// their values withheld.
import { useState } from "react";
import type { EndpointDetail, ParameterView } from "../../engine/view/types";
import { Banner } from "../primitives/Overlays";
import { columns, rowKey, rowLabel } from "./paramColumns";
import { count } from "./overviewText";
import { SortableTable } from "./SortableTable";

/** A8: reported in the note and the Headers tab, never a parameter row. */
const REPORTED = ["authorization", "cookie"];

export function ParametersTab({ detail, largest }: { detail: EndpointDetail; largest: number }) {
  const [browserOpen, setBrowserOpen] = useState(false);
  const modelled = detail.parameters.filter(
    (p) => !(p.location === "header" && REPORTED.includes(p.name.toLowerCase())),
  );
  const isBrowser = (p: ParameterView) => p.location === "header" && p.group === "standard";
  const main = modelled.filter((p) => !isBrowser(p));
  const browser = modelled.filter(isBrowser);
  const { authorizationSeen, of } = detail.auth;
  return (
    <div className="params">
      {authorizationSeen > 0 ? (
        <Banner kind="info">
          <code>Authorization</code> header observed on {count(authorizationSeen)} of {count(of)}{" "}
          {of === 1 ? "request" : "requests"}. Reported, not modelled as a parameter; its value and
          scheme stay withheld (see Headers).
        </Banner>
      ) : null}
      {modelled.length === 0 ? (
        <p className="tab-empty">No path, query or header parameter was observed.</p>
      ) : (
        <SortableTable
          label="Parameters"
          columns={columns(largest, { location: true, type: true, evidence: true })}
          groups={[
            { rows: main },
            ...(browserOpen && browser.length > 0
              ? [{ heading: "Set by the browser (inferred, A21)", rows: browser }]
              : []),
          ]}
          rowKey={rowKey}
          rowLabel={rowLabel}
        />
      )}
      {browser.length > 0 ? (
        <button
          type="button"
          className="fold"
          aria-expanded={browserOpen}
          onClick={() => setBrowserOpen((v) => !v)}
        >
          {browserOpen ? "Hide" : "Show"} {count(browser.length)}{" "}
          {browser.length === 1 ? "header" : "headers"} set by the browser
        </button>
      ) : null}
    </div>
  );
}
