import { describe, expect, it } from "vitest";
import { evidenceLevel } from "../model/claim.ts";
import { entryIdFromPosition } from "../model/ids.ts";
import { policy } from "../policy.ts";
import { classifyBody, parseJsonGuarded, type BodySource } from "./classifyBody.ts";

const where = { entryId: entryIdFromPosition(6), field: "response.content.text" } as const;
const body = (
  mimeType: string | undefined,
  text: string | undefined,
  base64 = false,
): BodySource => ({
  ...(mimeType === undefined ? {} : { mimeType }),
  ...(text === undefined ? {} : { text }),
  base64,
});
const kindOf = (s: BodySource) => classifyBody(s, where).kind.value;
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const UNAVAILABLE = "automatic schema inference unavailable";

describe("classifyBody kinds (SPEC F5)", () => {
  it("json: a JSON-family content type, parameters and case ignored; observed, parsed", () => {
    for (const mime of [
      "application/json",
      "Application/JSON; charset=utf-8",
      "application/problem+json",
      "text/json",
    ]) {
      const r = classifyBody(body(mime, '{"id":1}'), where);
      expect(r.kind.value).toBe("json");
      expect(r.kind.provenance).toEqual({ kind: "observed", entryIds: [7] });
      expect(r.parse).toEqual({ ok: true, value: { id: 1 } });
      expect(r.note).toBeUndefined();
    }
    expect(classifyBody(body("application/json; charset=utf-8", "1"), where).mediaType).toBe(
      "application/json",
    );
  });

  it("json-sniffed: text/plain holding an object or array; inferred 1 of 1, Uncertain, still unavailable", () => {
    const r = classifyBody(body("text/plain", ' [{"a":1}] '), where);
    expect(r.kind.value).toBe("json-sniffed");
    expect(r.kind.provenance).toMatchObject({
      kind: "inferred",
      rule: "F5-json-sniff",
      support: 1,
      outOf: 1,
    });
    expect(evidenceLevel(r.kind.provenance)).toBe("Uncertain");
    expect(r.note).toBe(UNAVAILABLE);
    // A scalar, malformed text or another text type is never sniffed.
    expect(kindOf(body("text/plain", "42"))).toBe("text");
    expect(kindOf(body("text/plain", "{not json"))).toBe("text");
    expect(kindOf(body("text/csv", "[1]"))).toBe("text");
  });

  it("form, html and text keep their content type and the unavailable note", () => {
    const cases = [
      ["application/x-www-form-urlencoded", "a=1&b=2", "form"],
      ["multipart/form-data; boundary=x", "--x--", "form"],
      ["text/html; charset=utf-8", "<script>alert(1)</script>", "html"],
      ["application/xhtml+xml", "<html/>", "html"],
      ["application/xml", "<a/>", "text"],
      ["text/plain", "hello", "text"],
    ] as const;
    for (const [mime, text, kind] of cases) {
      const r = classifyBody(body(mime, text), where);
      expect(r.kind.value).toBe(kind);
      expect(r.declaredMimeType).toBe(mime);
      expect(r.note).toBe(UNAVAILABLE);
      expect(r.parse).toBeUndefined();
    }
  });

  it("no content type: never parsed as JSON, even when the text is JSON", () => {
    const r = classifyBody(body(undefined, '{"a":1}'), where);
    expect(r.kind.value).toBe("text");
    expect(r.parse).toBeUndefined();
    expect(r.mediaType).toBeUndefined();
    expect(r.note).toBe(UNAVAILABLE);
  });

  it("binary by content type or base64; never decoded or interpreted", () => {
    for (const mime of [
      "image/png",
      "audio/ogg",
      "video/mp4",
      "font/woff2",
      "application/octet-stream",
    ]) {
      const r = classifyBody(body(mime, '{"a":1}'), where);
      expect(r.kind.value).toBe("binary");
      expect(r.parse).toBeUndefined();
      expect(r.text).toBeUndefined();
    }
    const r = classifyBody(body("image/png", b64('{"a":1}'), true), where);
    expect([r.kind.value, r.decodedFromBase64, r.text]).toEqual(["binary", false, undefined]);
    expect(kindOf(body(undefined, "AAAA", true))).toBe("binary");
  });

  it("empty: no text or empty text; a positive size without text is not captured", () => {
    expect(kindOf(body("application/json", undefined))).toBe("empty");
    expect(kindOf(body("application/json", ""))).toBe("empty");
    const r = classifyBody({ mimeType: "application/json", base64: false, size: 120 }, where);
    expect(r.kind.value).toBe("empty");
    expect(r.diagnostics).toEqual([
      { code: "body-not-captured", severity: "info", entryId: 7, field: where.field },
    ]);
  });
});

describe("base64 (A4)", () => {
  it("decodes textual types as strict UTF-8 and labels it", () => {
    const r = classifyBody(body("application/json", b64('{"name":"Zoë"}'), true), where);
    expect([r.kind.value, r.decodedFromBase64]).toEqual(["json", true]);
    expect(r.parse).toEqual({ ok: true, value: { name: "Zoë" } });
    expect(classifyBody(body("text/plain", b64("hi"), true), where).text).toBe("hi");
  });

  it("invalid UTF-8 or invalid base64 stays binary with a value-free diagnostic", () => {
    const bad = classifyBody(body("application/json", btoa("\xff\xfe{"), true), where);
    expect(bad.kind.value).toBe("binary");
    expect(bad.diagnostics.map((d) => d.code)).toEqual(["base64-invalid-utf8"]);
    expect(kindOf(body("application/json", "@@not base64@@", true))).toBe("binary");
  });
});

describe("guards", () => {
  it("malformed JSON is kept, labelled and not parsed into anything", () => {
    const r = classifyBody(body("application/json", '{"a":'), where);
    expect(r.kind.value).toBe("json");
    expect(r.parse).toEqual({ ok: false, reason: "malformed-json" });
    expect(r.text).toBe('{"a":');
    expect(r.diagnostics).toEqual([
      { code: "malformed-json", severity: "warning", entryId: 7, field: where.field },
    ]);
  });

  it("nesting over limits.maxBodyJsonDepth is refused before JSON.parse", () => {
    const d = policy.limits.maxBodyJsonDepth;
    expect(parseJsonGuarded("[".repeat(d) + "]".repeat(d)).ok).toBe(true);
    const r = classifyBody(body("application/json", "[".repeat(d + 1) + "]".repeat(d + 1)), where);
    expect(r.parse).toEqual({ ok: false, reason: "body-too-deep" });
    expect(r.diagnostics[0]).toMatchObject({ code: "body-too-deep", detail: { limit: d } });
    expect(parseJsonGuarded("[".repeat(5_000)).ok).toBe(false);
  });

  it("a body over limits.maxBodyBytes in UTF-8 bytes is too-large and not kept", () => {
    const max = policy.limits.maxBodyBytes;
    expect(kindOf(body("application/json", "1".repeat(max)))).toBe("json");
    const r = classifyBody(body("application/json", "1".repeat(max + 1)), where);
    expect([r.kind.value, r.text, r.parse]).toEqual(["too-large", undefined, undefined]);
    expect(r.diagnostics[0]).toMatchObject({ code: "body-too-large", detail: { limit: max } });
    // Characters understate bytes: half the limit in 3-byte characters is still over it.
    expect(kindOf(body("text/plain", "€".repeat(max / 2)))).toBe("too-large");
    expect(kindOf(body("application/json", "A".repeat(Math.ceil((max * 4) / 3) + 8), true))).toBe(
      "too-large",
    );
  });

  it("__proto__ and constructor keys parse as own data and touch no prototype", () => {
    const r = parseJsonGuarded('{"__proto__":{"polluted":1},"constructor":2}');
    expect(r.ok && Object.keys(r.value as object)).toEqual(["__proto__", "constructor"]);
    expect(({} as { polluted?: number }).polluted).toBeUndefined();
  });
});

describe("number precision limits (DATA_MODEL, pinned)", () => {
  const value = (t: string) => {
    const r = parseJsonGuarded(t);
    if (!r.ok) throw new Error("expected a parse");
    return r.value;
  };
  it("P1: integers beyond 2^53 are read as the nearest double, digits lost, still integers", () => {
    expect(value("9007199254740993")).toBe(9007199254740992);
    expect(Number.isInteger(value("9007199254740993.5"))).toBe(true);
  });
  it("P2: fractions finer than double precision vanish; 1.0 and 1e2 are integers; 1e400 overflows", () => {
    expect(value("1.0000000000000001")).toBe(1);
    expect([value("1.0"), value("1e2")].every(Number.isInteger)).toBe(true);
    expect(value("1e400")).toBe(Infinity);
    expect(Number.isInteger(value("1e400"))).toBe(false);
  });
});
