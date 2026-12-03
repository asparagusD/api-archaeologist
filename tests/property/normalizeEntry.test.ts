// Property test (TEST_STRATEGY "Property", ADR-0004): valid entries mutated at random (a field
// deleted, or replaced with random JSON, anywhere in the entry, or the whole entry replaced)
// never make normalizeEntry throw, and every result is well formed. A shrunk counter-example
// found here becomes a permanent unit test in src/engine/har/normalizeEntry.test.ts.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { severityOf, type Diagnostic } from "../../src/engine/model/diagnostic.ts";
import type { NormalizedEntry } from "../../src/engine/model/entry.ts";
import { normalizeEntry } from "../../src/engine/har/normalizeEntry.ts";
import { har } from "../../tools/fixtures/harBuilder.ts";
import { messy } from "../fixtures/messy.ts";

const SEED = 20_261_201;
const RUNS = 1_000;
const CANARY = "CANARY-property-1";

type Json = unknown;
type Path = readonly (string | number)[];

/** Valid starting entries: messy's six plus one with a body, query, cookies and a canary. */
const BASES: readonly Json[] = [
  ...(JSON.parse(messy()) as { log: { entries: Json[] } }).log.entries,
  ...(
    JSON.parse(
      har({ seed: 9 })
        .entry((e) =>
          e
            .post("https://api.example.test/items?page=2")
            .query("token", CANARY)
            .header("Authorization", CANARY)
            .jsonBody({ password: CANARY })
            .status(201, "Created")
            .responseJson({ id: 1 }),
        )
        .text(),
    ) as { log: { entries: Json[] } }
  ).log.entries,
];

/** Every path to a value inside `value`, the root excluded. */
function paths(value: Json, prefix: Path = []): Path[] {
  if (typeof value !== "object" || value === null) return [];
  const keys: (string | number)[] = Array.isArray(value)
    ? value.map((_, i) => i)
    : Object.keys(value);
  return keys.flatMap((k) => {
    const child = (value as Record<string | number, Json>)[k];
    return [[...prefix, k], ...paths(child, [...prefix, k])];
  });
}

type Mutation = { at: number; to: { delete: true } | { delete: false; value: Json } };

function mutate(base: Json, mutations: readonly Mutation[]): Json {
  const root = structuredClone(base);
  for (const { at, to } of mutations) {
    const all = paths(root);
    if (all.length === 0) continue;
    const path = all[at % all.length] ?? [];
    const parent = path
      .slice(0, -1)
      .reduce<Json>((node, k) => (node as Record<string | number, Json>)[k], root);
    const key = path[path.length - 1] ?? "";
    const target = parent as Record<string | number, Json>;
    if (!to.delete) target[key] = to.value;
    else if (Array.isArray(parent)) parent.splice(Number(key), 1);
    else delete target[key];
  }
  return root;
}

const mutation: fc.Arbitrary<Mutation> = fc.record({
  at: fc.nat(),
  to: fc.oneof(
    fc.constant({ delete: true as const }),
    fc.jsonValue({ maxDepth: 3 }).map((value) => ({ delete: false as const, value })),
  ),
});

const input = fc.oneof(
  {
    weight: 9,
    arbitrary: fc
      .tuple(fc.constantFrom(...BASES), fc.array(mutation, { minLength: 1, maxLength: 6 }))
      .map(([b, m]) => mutate(b, m)),
  },
  { weight: 1, arbitrary: fc.jsonValue({ maxDepth: 4 }) },
);

const isCount = (n: unknown) => n === undefined || (Number.isSafeInteger(n) && (n as number) >= 0);
const isText = (s: unknown) => s === undefined || typeof s === "string";

function checkDiagnostic(d: Diagnostic, id: number): void {
  expect(d.severity).toBe(severityOf(d.code));
  expect(d.entryId).toBe(id);
  expect(
    Object.keys(d).every((k) => ["code", "severity", "entryId", "field", "detail"].includes(k)),
  ).toBe(true);
  for (const n of Object.values(d.detail ?? {})) expect(Number.isFinite(n)).toBe(true);
}

function checkEntry(e: NormalizedEntry, id: number): void {
  expect(e.id).toBe(id);
  expect(e.request.method).not.toBe("");
  expect(() => new URL(e.request.url)).not.toThrow();
  for (const h of [...e.request.headers, ...(e.response?.headers ?? [])]) {
    expect([typeof h.name, typeof h.value, h.lname]).toEqual([
      "string",
      "string",
      h.name.replace(/[A-Z]/g, (c) => c.toLowerCase()),
    ]);
  }
  for (const p of [
    ...e.request.query,
    ...(e.request.queryString ?? []),
    ...e.request.cookies,
    ...(e.response?.cookies ?? []),
  ]) {
    expect([typeof p.name, typeof p.value]).toEqual(["string", "string"]);
  }
  expect(
    [
      e.request.headersSize,
      e.request.bodySize,
      e.response?.headersSize,
      e.response?.bodySize,
      e.response?.content?.size,
    ].every(isCount),
  ).toBe(true);
  expect(
    [
      e.meta.startedDateTime,
      e.request.httpVersion,
      e.response?.statusText,
      e.response?.content?.text,
    ].every(isText),
  ).toBe(true);
  expect(e.meta.time === undefined || e.meta.time >= 0).toBe(true);
  const status = e.response?.status;
  expect(status === undefined || (Number.isInteger(status) && status >= 100 && status <= 599)).toBe(
    true,
  );
  expect(typeof e.meta.webSocketMessages).toBe("boolean");
}

/** The G1 carry-over (C11.G): three more recorded seeds beside SEED, 500 runs each. */
const EXTRA_SEEDS = [7, 424_242, 99_991];

describe("normalizeEntry under random mutation", () => {
  it.each([[SEED, RUNS], ...EXTRA_SEEDS.map((seed) => [seed, 500])])(
    "never throws and always returns a well-formed entry or exactly one skip (seed %i)",
    (seed, numRuns) => {
      fc.assert(
        fc.property(input, fc.nat({ max: 99_999 }), (raw, position) => {
          const id = position + 1;
          const result = normalizeEntry(raw, position);
          for (const d of result.diagnostics) checkDiagnostic(d, id);
          if (result.entry === undefined) {
            expect(result.diagnostics.map((d) => d.severity)).toEqual(["skipped"]);
          } else {
            checkEntry(result.entry, id);
            expect(result.diagnostics.every((d) => d.severity !== "skipped")).toBe(true);
          }
          expect(JSON.stringify(result.diagnostics)).not.toContain(CANARY);
        }),
        { seed, numRuns },
      );
    },
  );
  it("reaches kept entries, skipped entries and warnings, so the property is not vacuous", () => {
    const outcomes = new Set<string>();
    fc.sample(input, { seed: SEED, numRuns: 300 }).forEach((raw, i) => {
      const r = normalizeEntry(raw, i);
      outcomes.add(r.entry === undefined ? "skipped" : "kept");
      for (const d of r.diagnostics) outcomes.add(d.severity);
    });
    expect([...outcomes].sort()).toEqual(["info", "kept", "skipped", "warning"]);
  });
});
