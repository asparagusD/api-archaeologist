import { describe, expect, it } from "vitest";
import { evidenceLevel } from "../model/claim.ts";
import { entryIdFromPosition } from "../model/ids.ts";
import {
  normalizePaths,
  templateText,
  type PathSample,
  type PathTemplate,
} from "./normalizePaths.ts";
import { originKey, parseRequestUrl } from "./url.ts";

const BASE = "https://api.example.test";
const UUID = "3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6b";
const HEX = [
  "507f1f77bcf86cd799439011",
  "507f191e810c19729de860ea",
  "5f8d0d55b54764421b7156c9",
  "6123ab45cd67ef8901234567",
];

let next = 0;
/** One sample per call, find numbers in call order. */
function s(method: string, pathOrUrl: string): PathSample {
  const url = pathOrUrl.startsWith("/") ? `${BASE}${pathOrUrl}` : pathOrUrl;
  const entryId = entryIdFromPosition(next++);
  const r = parseRequestUrl(url, entryId);
  if (r.kind !== "http") throw new Error("fixture URL must be HTTP");
  const { origin, path, segments } = r.target;
  return { entryId, origin: originKey(origin), method, path, segments };
}

const line = (t: PathTemplate) => `${t.method} ${templateText(t.template.value.segments)}`;

function run(...samples: PathSample[]): string[] {
  next = 0;
  return normalizePaths(samples).map(line);
}

function one(...samples: PathSample[]): PathTemplate {
  const all = normalizePaths(samples);
  if (all.length !== 1 || all[0] === undefined)
    throw new Error(`expected one template, got ${all.length}`);
  return all[0];
}

describe("normalizePaths: SPEC Feature 2 examples", () => {
  it("normalizes N2, N1 and N2 on one sample", () => {
    expect(run(s("GET", "/users/12345"))).toEqual(["GET /users/{id}"]);
    expect(run(s("GET", `/users/${UUID}`))).toEqual(["GET /users/{id}"]);
    expect(run(s("GET", "/products/987654"))).toEqual(["GET /products/{id}"]);
  });

  it("normalizes N3 with two distinct final values", () => {
    expect(run(s("GET", "/products/100"), s("GET", "/products/200"))).toEqual([
      "GET /products/{id}",
    ]);
  });

  it("keeps /api/v2/users and /products/2025/special literal", () => {
    expect(run(s("GET", "/api/v2/users"))).toEqual(["GET /api/v2/users"]);
    expect(run(s("GET", "/products/2025/special"))).toEqual(["GET /products/2025/special"]);
  });

  it("names two placeholders {id} and {id2}, left to right (A6, A11)", () => {
    expect(run(s("GET", "/orders/12345/items/1"), s("GET", "/orders/67890/items/2"))).toEqual([
      "GET /orders/{id}/items/{id2}",
    ]);
  });
});

describe("normalizePaths: never merge", () => {
  const cases: [string, PathSample[], string[]][] = [
    [
      "a version segment",
      [s("GET", "/api/v2/users"), s("GET", "/api/v3/users")],
      ["GET /api/v2/users", "GET /api/v3/users"],
    ],
    [
      "a short integer that is not last",
      [s("GET", "/products/2025/special"), s("GET", "/products/2026/special")],
      ["GET /products/2025/special", "GET /products/2026/special"],
    ],
    [
      "me beside 42 and 43",
      [s("GET", "/users/me"), s("GET", "/users/42"), s("GET", "/users/43")],
      ["GET /users/me", "GET /users/{id}"],
    ],
    [
      "text slugs",
      [s("GET", "/users/alice"), s("GET", "/users/bob")],
      ["GET /users/alice", "GET /users/bob"],
    ],
    ["a lone short integer", [s("GET", "/orders/7")], ["GET /orders/7"]],
    [
      "different methods",
      [s("GET", "/products/100"), s("POST", "/products/200")],
      ["GET /products/100", "POST /products/200"],
    ],
    [
      "different origins",
      [s("GET", "/products/100"), s("GET", "http://api.example.test/products/200")],
      ["GET /products/200", "GET /products/100"],
    ],
    [
      "a trailing slash",
      [s("GET", "/products/100/"), s("GET", "/products/200/")],
      ["GET /products/100/", "GET /products/200/"],
    ],
    [
      "one N4 value seen alone",
      [s("GET", `/docs/${HEX[0]}`), s("GET", `/docs/${HEX[0]}`)],
      [`GET /docs/${HEX[0]}`],
    ],
    [
      "ULID look-alike slugs",
      [s("GET", "/t/ABCDEFGHJKMNPQRSTVWXYZ0123"), s("GET", "/t/BCDEFGHJKMNPQRSTVWXYZ01234")],
      ["GET /t/ABCDEFGHJKMNPQRSTVWXYZ0123", "GET /t/BCDEFGHJKMNPQRSTVWXYZ01234"],
    ],
    [
      "/users and /users/",
      [s("GET", "/users"), s("GET", "/users/")],
      ["GET /users", "GET /users/"],
    ],
  ];
  for (const [name, samples, expected] of cases) {
    it(name, () => {
      expect(normalizePaths(samples).map(line)).toEqual(expected);
    });
  }

  it('marks a weak candidate that stayed literal "possibly dynamic"', () => {
    const t = one(s("GET", "/orders/7"));
    expect(t.template.value.segments).toEqual([
      { kind: "literal", text: "orders" },
      { kind: "literal", text: "7", possiblyDynamic: "N3" },
    ]);
    const hex = one(s("GET", `/docs/${HEX[0]}`));
    expect(hex.template.value.segments[1]).toEqual({
      kind: "literal",
      text: HEX[0],
      possiblyDynamic: "N4",
    });
  });
});

describe("normalizePaths: sibling evidence", () => {
  it("normalizes N4 with two distinct values in one position", () => {
    expect(run(s("GET", `/docs/${HEX[0]}`), s("GET", `/docs/${HEX[1]}`))).toEqual([
      "GET /docs/{id}",
    ]);
  });

  it("counts a long integer as a distinct N3 value in the final position", () => {
    expect(run(s("GET", "/p/100"), s("GET", "/p/12345"))).toEqual(["GET /p/{id}"]);
  });

  it("compares N3 siblings after N1, N2 and N4 (A11)", () => {
    expect(
      run(s("GET", `/a/${UUID}/b/1`), s("GET", "/a/3f2b1c9e-8a7d-4e6f-9b0a-1c2d3e4f5a6c/b/2")),
    ).toEqual(["GET /a/{id}/b/{id2}"]);
  });

  it("keeps two N4 positions that only vary together apart (ADR-0005 two-hex case, ADR-0013)", () => {
    const both = normalizePaths([
      s("GET", `/a/${HEX[0]}/b/${HEX[1]}`),
      s("GET", `/a/${HEX[2]}/b/${HEX[3]}`),
    ]);
    expect(both.map(line)).toEqual([
      `GET /a/${HEX[0]}/b/${HEX[1]}`,
      `GET /a/${HEX[2]}/b/${HEX[3]}`,
    ]);
    expect(both[0]?.template.value.segments[1]).toMatchObject({ possiblyDynamic: "N4" });
    // One position varies, the other has one value: only the varying one is a parameter.
    expect(run(s("GET", `/a/${HEX[0]}/b/${HEX[1]}`), s("GET", `/a/${HEX[0]}/b/${HEX[3]}`))).toEqual(
      [`GET /a/${HEX[0]}/b/{id}`],
    );
  });

  it("never counts hex and ULID values together, nor N4 beside a literal", () => {
    const ulid = "01ARZ3NDEKTSV4RRFFQ69G5FAV";
    expect(run(s("GET", `/f/${HEX[0]}`), s("GET", `/f/${ulid}`))).toEqual([
      `GET /f/${ulid}`,
      `GET /f/${HEX[0]}`,
    ]);
    expect(run(s("GET", `/f/${HEX[0]}`), s("GET", "/f/latest"))).toEqual([
      `GET /f/${HEX[0]}`,
      "GET /f/latest",
    ]);
  });

  it("puts every entry in exactly one template", () => {
    const samples = [
      s("GET", `/a/${HEX[0]}/b/${HEX[1]}`),
      s("GET", `/a/${HEX[2]}/b/${HEX[1]}`),
      s("GET", `/a/${HEX[0]}/b/${HEX[3]}`),
      s("GET", "/users/42"),
      s("GET", "/users/43"),
      s("GET", "/users/me"),
    ];
    const ids = normalizePaths(samples).flatMap((t) => [...t.entryIds]);
    expect(ids.sort((a, b) => a - b)).toEqual(samples.map((x) => x.entryId).sort((a, b) => a - b));
  });
});

describe("normalizePaths: claims and evidence", () => {
  it("makes an all-literal template an observation with its find numbers", () => {
    next = 0;
    const t = one(s("GET", "/api/v2/users"), s("GET", "/api/v2/users"));
    expect(t.template.provenance).toEqual({ kind: "observed", entryIds: [1, 2] });
    expect(t.template.value.rules).toEqual([]);
  });

  it("makes a normalized template an inference listing its rules and support", () => {
    next = 0;
    const t = one(s("GET", "/users/12345"), s("GET", `/users/${UUID}`), s("GET", "/users/12345"));
    expect(t.template.value.rules).toEqual(["N1", "N2"]);
    expect(t.template.provenance).toMatchObject({
      kind: "inferred",
      rule: "F2-template",
      support: 3,
      outOf: 3,
      entryIds: [1, 2, 3],
    });
    expect(t.template.value.segments[1]).toEqual({
      kind: "param",
      name: "id",
      rules: ["N1", "N2"],
      distinct: 2,
    });
    expect(evidenceLevel(t.template.provenance)).toBe("Inferred from multiple samples");
    expect(evidenceLevel(one(s("GET", "/users/12345")).template.provenance)).toBe("Uncertain");
  });

  it("keeps every original path with its sorted find numbers", () => {
    next = 0;
    const t = one(s("GET", "/products/200"), s("GET", "/products/100"), s("GET", "/products/200"));
    expect([...t.originalPaths]).toEqual([
      ["/products/100", [2]],
      ["/products/200", [1, 3]],
    ]);
    expect(t.entryIds).toEqual([1, 2, 3]);
  });

  it("never decodes: an encoded segment stays literal and apart", () => {
    expect(run(s("GET", "/p/%31%32%33%34%35"), s("GET", "/p/12345"))).toEqual([
      "GET /p/%31%32%33%34%35",
      "GET /p/{id}",
    ]);
  });
});

describe("templateText (A6)", () => {
  it("percent-encodes braces in literal segments so text never becomes a placeholder", () => {
    expect(run(s("GET", "/a/{id}/b"))).toEqual(["GET /a/%7Bid%7D/b"]);
  });
});
