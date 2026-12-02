// The Overview tab (C9.4, handoff S03a): what the capture shows about this endpoint, one claim
// per line with its evidence chip; the rules that made the template, in plain words with their
// k-of-n support; possibly dynamic segments with the reason they stayed literal; captured
// bodies, the traffic class and the rule that chose it, responses and authentication as counts;
// then the original paths with counts and find numbers. Nothing here upgrades a claim.
import { PathText } from "../sidebar/TemplatePath";
import { Fragment, useState } from "react";
import type { ClaimView, EndpointDetail, EvidenceLevel } from "../../engine/view/types";
import { Button } from "../primitives/Button";
import { EvidenceChip, trafficLabel } from "../primitives/Chips";
import { FindNumber } from "../primitives/FindNumber";
import { Reconstruction } from "./Reconstruction";
import { reconstructionOf } from "./reconstructionPlan";
import {
  authLine,
  bodiesLine,
  count,
  DYNAMIC_WORDS,
  observedLevel,
  SEGMENT_RULE_WORDS,
  statusLine,
} from "./overviewText";

/** Original paths listed before "Show all" (the page holds up to view.maxOriginalsPerPage). */
const FIRST_PATHS = 20;

interface Claim {
  key: string;
  text: string;
  level: EvidenceLevel;
  /** "k of n": how many entries showed it (every level carries its count, C10.7c). */
  support: string;
}

const supportOf = (c: ClaimView) => `${count(c.support)} of ${count(c.outOf)}`;
const of = (k: number, n: number) => `${count(k)} of ${count(n)}`;

function claims(d: EndpointDetail): Claim[] {
  const out: Claim[] = [];
  const params = d.segments.flatMap((s) => (s.kind === "param" ? [s] : []));
  for (const p of params) {
    // The words carry the rule; spec ids (N2, N3) are for the builder, not the user (C10.7e).
    const rules = p.rules.map((r) => SEGMENT_RULE_WORDS[r]).join("; ");
    out.push({
      key: `param:${p.name}`,
      text: `{${p.name}} replaces one segment that varied across ${count(d.originalPathCount)} original ${d.originalPathCount === 1 ? "path" : "paths"} (${count(p.distinct)} distinct ${p.distinct === 1 ? "value" : "values"}): ${rules}`,
      level: d.templateClaim.level,
      support: supportOf(d.templateClaim),
    });
  }
  if (params.length === 0)
    out.push({
      key: "template",
      text: "Path kept as written: no segment was replaced by a parameter",
      level: observedLevel(d.row.requestCount),
      support: of(d.row.requestCount, d.row.requestCount),
    });
  d.segments.forEach((s, i) => {
    if (s.kind !== "literal" || s.possiblyDynamic === undefined) return;
    out.push({
      key: `dynamic:${String(i)}`,
      text: `“${s.text}” may be dynamic: ${DYNAMIC_WORDS[s.possiblyDynamic]}, so it was kept as written`,
      level: "Uncertain",
      support: of(d.row.requestCount, d.row.requestCount),
    });
  });
  const withStatus = d.statusCounts.reduce((n, s) => n + s.count, 0);
  out.push({
    key: "status",
    text: statusLine(d),
    level: observedLevel(d.row.requestCount),
    support: of(withStatus, d.row.requestCount),
  });
  out.push({
    key: "bodies",
    text: bodiesLine(d),
    level: observedLevel(d.bodies.of),
    support: of(d.bodies.of, d.row.requestCount),
  });
  out.push({
    key: "traffic",
    text: `Traffic class ${trafficLabel(d.row.trafficClass)}: ${d.traffic.explanation}`,
    level: d.traffic.claim.level,
    support: supportOf(d.traffic.claim),
  });
  const auth = authLine(d);
  if (auth !== null)
    out.push({
      key: "auth",
      text: auth,
      level: observedLevel(d.auth.of),
      support: of(d.auth.of, d.row.requestCount),
    });
  return out;
}

function OriginalPaths({ d, largest }: { d: EndpointDetail; largest: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? d.originalPaths : d.originalPaths.slice(0, FIRST_PATHS);
  const notSent = d.originalPathCount - d.originalPaths.length;
  const hiddenHere = d.originalPaths.length - shown.length;
  return (
    <section className="originals" aria-labelledby="originals-title">
      <h3 id="originals-title" className="section-caption">
        Original paths · {count(d.originalPathCount)}
      </h3>
      <ul className="originals-list" aria-label="Original paths">
        {shown.map((p) => (
          <li key={p.path} className="originals-row">
            <span className="originals-path">
              <PathText text={p.path} />
            </span>
            <span className="originals-count">{count(p.count)}</span>
            <span className="originals-finds">
              {p.entryIds.map((id, i) => (
                <Fragment key={id}>
                  {i > 0 ? " " : null}
                  <FindNumber value={id} largest={largest} />
                </Fragment>
              ))}
              {p.count > p.entryIds.length ? (
                <span className="originals-more">+{count(p.count - p.entryIds.length)}</span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      {hiddenHere > 0 ? (
        <Button size="sm" onClick={() => setAll(true)}>
          Show all {count(d.originalPaths.length)}
        </Button>
      ) : null}
      {hiddenHere + notSent > 0 ? (
        <p className="originals-note">
          {count(hiddenHere + notSent)} more original{" "}
          {hiddenHere + notSent === 1 ? "path" : "paths"}
          {notSent > 0 ? "; every entry is listed in Evidence" : ""}.
        </p>
      ) : null}
    </section>
  );
}

interface OverviewProps {
  detail: EndpointDetail;
  largest: number;
  /** Endpoints the reconstruction already played for this session, and this one's key
   *  (C10.3). Without them the template block shows at rest. */
  played?: Set<string>;
  playKey?: string;
}

const NEVER = new Set<string>(["*"]);

export function OverviewTab({ detail, largest, played, playKey }: OverviewProps) {
  const plan = reconstructionOf(detail);
  return (
    <div className="overview">
      {plan === null ? null : (
        <Reconstruction
          key={playKey ?? "*"}
          plan={plan}
          played={played ?? NEVER}
          playKey={playKey ?? "*"}
        />
      )}
      <h3 className="section-caption">What the capture shows</h3>
      <ul className="claims">
        {claims(detail).map((c) => (
          <li key={c.key} className="claim">
            <span className="claim-text">{c.text}</span>
            <span className="claim-ev">
              <EvidenceChip level={c.level} />
              <span className="claim-support">{c.support}</span>
            </span>
          </li>
        ))}
      </ul>
      <OriginalPaths d={detail} largest={largest} />
      <p className="overview-note">
        Grouping is an analysis, not a replacement: every original URL stays in Evidence.
      </p>
    </div>
  );
}
