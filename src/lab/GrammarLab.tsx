// Lab page for the line grammar and data marks (C8.3a): every variant of every component, in a
// light and a dark pane. Data is synthetic (api.example.test conventions), never a capture.
import type { EvidenceLevel, TrafficClass } from "../engine/view/types";
import {
  EvidenceChip,
  MethodLabel,
  StatusClassChip,
  StatusDigits,
  TrafficChip,
} from "../ui/primitives/Chips";
import { Evidence, EvidenceRule, Withheld } from "../ui/primitives/Evidence";
import { FindNumber } from "../ui/primitives/FindNumber";
import { PresencePie } from "../ui/primitives/PresencePie";
import { Progress } from "../ui/primitives/Progress";
import { StatusBar } from "../ui/primitives/StatusBar";
import { ThemePanes } from "./ThemePanes";

const LEVELS: EvidenceLevel[] = [
  "Observed once",
  "Observed multiple times",
  "Inferred from multiple samples",
  "Uncertain",
];
const TRAFFIC: TrafficClass[] = [
  "api",
  "static-asset",
  "preflight",
  "unsupported",
  "no-response",
  "other",
];
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "PROPFIND"];

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="lab-row">
      <span className="lab-row-label">{label}</span>
      <span className="lab-row-items">{children}</span>
    </div>
  );
}

function Samples() {
  return (
    <>
      <h3 className="lab-h3">Line grammar, by evidence level</h3>
      {LEVELS.map((level) => (
        <Row key={level} label={level}>
          <EvidenceRule level={level} />
          <Evidence level={level}>/users/{"{id}"}</Evidence>
          <Evidence level={level} shape="frame">
            <span className="lab-framed">{"{id}"}</span>
          </Evidence>
        </Row>
      ))}
      <Row label="Withheld">
        <Withheld />
        <Withheld size="code" />
      </Row>
      <Row label="Line grammar at 2x">
        <span className="lab-zoom-inline">
          {LEVELS.slice(1).map((level) => (
            <EvidenceRule key={level} level={level} />
          ))}
          <Withheld />
        </span>
      </Row>

      <h3 className="lab-h3">Chips</h3>
      <Row label="Method (weight, slant, tint)">
        {METHODS.map((m) => (
          <MethodLabel key={m} method={m} framed />
        ))}
      </Row>
      <Row label="Method in a row">
        {METHODS.slice(0, 5).map((m) => (
          <MethodLabel key={m} method={m} />
        ))}
      </Row>
      <Row label="Status class">
        {([2, 3, 4, 5] as const).map((c) => (
          <StatusClassChip key={c} cls={c} />
        ))}
        <StatusDigits statuses={[200, 304, 404, 500]} />
      </Row>
      <Row label="Evidence level">
        {LEVELS.map((level) => (
          <EvidenceChip key={level} level={level} />
        ))}
      </Row>
      <Row label="Traffic class (inferred)">
        {TRAFFIC.map((t) => (
          <TrafficChip key={t} cls={t} />
        ))}
      </Row>

      <h3 className="lab-h3">Presence, find numbers, status, progress</h3>
      <Row label="Presence pie (sm, md, lg)">
        <PresencePie k={3112} n={5000} size="sm" />
        <PresencePie k={64} n={100} />
        <PresencePie k={100} n={100} size="lg" />
      </Row>
      <Row label="Pie edges">
        <PresencePie k={4999} n={5000} />
        <PresencePie k={1} n={5000} />
        <PresencePie k={0} n={12} />
        <PresencePie k={3} n={0} />
      </Row>
      <Row label="Find number">
        <FindNumber value={142} largest={6398} />
        <FindNumber value={142} largest={6398} tag />
        <FindNumber value={17} largest={6398} to={6398} />
        <FindNumber value={7} largest={12345} />
      </Row>
      <Row label="Status distribution">
        <span className="lab-wide">
          <StatusBar
            counts={[
              { status: 200, count: 44 },
              { status: 404, count: 3 },
              { status: 500, count: 1 },
            ]}
          />
        </span>
        <span className="lab-wide">
          <StatusBar counts={[{ status: 200, count: 5000 }]} />
        </span>
      </Row>
      <Row label="Progress">
        <span className="lab-wide">
          <Progress value={1240} max={3400} label="entries read" />
        </span>
        <Progress value={2} max={5} label="phases done" mini />
      </Row>
    </>
  );
}

export function GrammarLab() {
  return (
    <section aria-labelledby="h-grammar">
      <h2 id="h-grammar">Grammar and data marks</h2>
      <ThemePanes>
        <Samples />
      </ThemePanes>
    </section>
  );
}
