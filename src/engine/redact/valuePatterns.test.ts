import { describe, expect, it } from "vitest";
import { policy } from "../policy.ts";
import { detectSecretValue } from "./valuePatterns.ts";

// Synthetic shapes only: built from repeated characters, never real credentials.
const run = (chars: string, n: number) => chars.repeat(Math.ceil(n / chars.length)).slice(0, n);
const JWT = `eyJ${run("hbGciOi", 20)}.${run("eyJzdWIi", 24)}.${run("c2lnbmF0", 30)}`;
const MIXED32 = run("xY7", 32);

describe("detectSecretValue: each detector and its rule id", () => {
  it.each([
    [`Bearer ${run("abc123", 20)}`, "bearer"],
    [`BEARER ${run("a.b-c_", 12)}`, "bearer"],
    [`Basic ${run("dXNlcjpw", 16)}==`, "basic"],
    [`basic ${run("QWxh", 8)}`, "basic"],
    [JWT, "jwt"],
    [`sk_live_${run("a1B2", 24)}`, "key-prefix"],
    [`ghp_${run("x9Y", 36)}`, "key-prefix"],
    [`github_pat_${run("Ab1_", 40)}`, "key-prefix"],
    [`xoxb-${run("12ab-", 30)}`, "key-prefix"],
    [`AKIA${run("ABCD2345", 16)}`, "key-prefix"],
    [MIXED32, "opaque-base64url"],
    [`${run("xY7-_", 40)}=`, "opaque-base64url"],
    [run("0f3a", 32), "opaque-hex"], // MD5-length
    [run("DEADBEEF0123", 64), "opaque-hex"],
    [run("DEADbeef0", 36), "opaque-base64url"], // mixed-case hex is base64url-shaped
  ])("%s → %s", (value, rule) => {
    expect(detectSecretValue(value)).toBe(rule);
  });
});

describe("detectSecretValue: values that stay visible", () => {
  it.each([
    "",
    "hello",
    "12345",
    "application/json",
    "2026-12-02T10:00:00Z",
    "Bearer short", // credential under 8 characters
    "Bearer",
    "Basic hello world", // not base64
    "eyJa.b",
    `sk_live_${run("a", 15)}`, // tail under the policy minimum
    `GHP_${run("wxyz", 16)}`, // prefixes are case-sensitive (and this tail is no other shape)
    run("xyz", 40), // a long lower-case slug: no upper case, no digit
    "my-long-article-slug-about-many-things",
    run("0f3a", 24), // a MongoDB ObjectId: an identifier (ADR-0016)
    "123e4567-e89b-12d3-a456-426614174000", // a UUID
    "01ARZ3NDEKTSV4RRFFQ69G5FAV", // a ULID
    run("0f3a", 31),
    run("7", 40), // a long number: hex needs a letter a-f
    run("deadbeef", 40), // no digit
    policy.redact.placeholder, // redacting twice equals redacting once
    "REDACTED-1",
  ])("%j", (value) => {
    expect(detectSecretValue(value)).toBeUndefined();
  });
});

describe("detectSecretValue: hostile 100,000-character strings (T5)", () => {
  const N = 100_000;
  it.each([
    ["JWT prefix, no dots", `eyJ${run("a", N)}`],
    ["JWT dots then junk", `eyJ${run("a", 4096)}.${run("b", 8192)}.${run("c", N)}!`],
    ["bearer, overlong", `Bearer ${run("a", N)}`],
    ["bearer, final space", `Bearer ${run("a", N)} `],
    ["basic, overlong", `Basic ${run("QWxh", N)}`],
    ["key prefix, overlong", `sk_live_${run("a", N)}`],
    ["base64url, final bang", `${run("xY7", N)}!`],
    ["hex, final bang", `${run("0f", N)}!`],
    ["padding run", run("=", N)],
  ])("%s finishes within the G3 budget", (_name, value) => {
    const start = performance.now();
    detectSecretValue(value);
    expect(performance.now() - start).toBeLessThan(50);
  });
});
