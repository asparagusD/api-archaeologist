// The redaction boundary's only constructor of display text (DATA_MODEL "Safe data", I2, SPEC
// §5.2, §5.4): a SafeText is made either from a redaction result (every function below runs the
// C5.4 redactors first) or from an engine-written literal whose interpolations are numbers or
// SafeText. Each also makes control, bidirectional and zero-width characters visible, so captured
// text cannot restyle or reorder what is shown (T9). A lint rule bans `as SafeText` everywhere
// else. RevealedValue is the one raw value allowed to cross; only src/worker/reveal.ts makes one.
import { templateText, type TemplateSegment } from "../endpoints/normalizePaths.ts";
import type { Header } from "../model/entry.ts";
import { policy } from "../policy.ts";
import { isSensitiveName } from "../redact/names.ts";
import {
  redactHeaders,
  redactQuery,
  redactText,
  redactUrl,
  RedactionReport,
  SegmentNumbers,
  type RedactLocation,
  type Side,
} from "../redact/redact.ts";
import { redactJsonText } from "../redact/redactJson.ts";
import { detectSecretValue } from "../redact/valuePatterns.ts";
import { visible } from "./visible.ts";

export { visible } from "./visible.ts";

declare const safe: unique symbol;
/** Display text that went through redaction and escaping; the UI accepts nothing else. */
export type SafeText = string & { readonly [safe]: true };
declare const revealed: unique symbol;
/** One original value the user asked to see (A13); accepted only by the reveal component. */
export type RevealedValue = string & { readonly [revealed]: true };

const make = (redacted: string): SafeText => visible(redacted) as SafeText;

/** One session's redaction state: the report and `REDACTED-<n>` numbers per origin (A20). */
export class ViewContext {
  readonly report = new RedactionReport();
  private readonly numbers = new Map<string, SegmentNumbers>();
  numbersFor(origin: string): SegmentNumbers {
    let n = this.numbers.get(origin);
    if (n === undefined) this.numbers.set(origin, (n = new SegmentNumbers()));
    return n;
  }
}

/** An engine-written literal: interpolations must already be safe (numbers or SafeText). */
export function safeLiteral(
  strings: TemplateStringsArray,
  ...values: (number | SafeText)[]
): SafeText {
  let out = strings[0] ?? "";
  values.forEach((v, i) => (out += String(v) + (strings[i + 1] ?? "")));
  return out as SafeText;
}

/** A captured token that is not secret by position (method, origin, a name): shape test, escape. */
export function safeToken(text: string, ctx: ViewContext, where: RedactLocation): SafeText {
  const rule = detectSecretValue(text);
  if (rule === undefined) return make(text);
  ctx.report.add(where, rule);
  return make(policy.redact.placeholder);
}

export function safeUrl(
  url: string,
  origin: string,
  ctx: ViewContext,
  where: RedactLocation = "url",
): SafeText {
  return make(redactUrl(url, ctx.report, ctx.numbersFor(origin), where));
}

/** Scheme and authority of a URL: anchored, bounded, linear. */
const URL_ORIGIN = /^[a-z][a-z0-9+.-]{0,31}:\/\/[^/?#]*/i;

/** A URL redacted as `safeUrl`, without its scheme and authority: path and query ("/" if none). */
export function safePathAndQuery(url: string, origin: string, ctx: ViewContext): SafeText {
  return make(
    redactUrl(url, ctx.report, ctx.numbersFor(origin), "url").replace(URL_ORIGIN, "") || "/",
  );
}

/** A path template: placeholders kept, literal segments redacted like any path (A6, A20). */
export function safeTemplate(
  segments: readonly TemplateSegment[],
  origin: string,
  ctx: ViewContext,
): SafeText {
  return safeUrl(templateText(segments), origin, ctx);
}

export interface SafeValue {
  readonly text: SafeText;
  readonly redacted: boolean;
}

const result = (raw: string, redacted: string): SafeValue => ({
  text: make(redacted),
  redacted: redacted !== raw,
});

/** A request or response header value, by the header's own rules (cookies, URLs, names, shapes). */
export function safeHeaderValue(
  header: Header,
  side: Side,
  origin: string,
  ctx: ViewContext,
): SafeValue {
  const [out] = redactHeaders([header], side, ctx.report, ctx.numbersFor(origin));
  return result(header.value, out?.value ?? policy.redact.placeholder);
}

/** A query or form value under its name (§5.2 name rules first, then shapes and embedded URLs). */
export function safeNamedValue(
  name: string,
  value: string,
  as: "query" | "form",
  origin: string,
  ctx: ViewContext,
): SafeValue {
  if (as === "query") {
    const [out] = redactQuery([{ name, value }], ctx.report, ctx.numbersFor(origin));
    return result(value, out?.value ?? policy.redact.placeholder);
  }
  const rule = isSensitiveName(name, "form");
  if (rule !== undefined) {
    ctx.report.add("form", "term" in rule ? `${rule.rule}:${rule.term}` : rule.rule);
    return result(value, policy.redact.placeholder);
  }
  return result(value, redactText(value, "form", ctx.report, ctx.numbersFor(origin)));
}

/** A cookie value: always hidden (ADR-0007 `redact.allCookies`). */
export function safeCookieValue(value: string, side: Side, ctx: ViewContext): SafeValue {
  if (!policy.redact.allCookies) return result(value, value);
  ctx.report.add(`${side}.cookie`, "all-cookies");
  return result(value, policy.redact.placeholder);
}

/** One raw path segment, numbered with the origin's withheld segments. */
export function safeSegment(segment: string, origin: string, ctx: ViewContext): SafeValue {
  return result(segment, redactUrl(`/${segment}`, ctx.report, ctx.numbersFor(origin)).slice(1));
}

export type BodyState = "shown" | "binary" | "too-large" | "too-deep" | "empty";

/** A captured body as display text: JSON or any other text (forms too) by token; else a state. */
export function safeBody(
  text: string | undefined,
  mediaType: string | undefined,
  base64: boolean,
  side: Side,
  origin: string,
  ctx: ViewContext,
): { readonly state: BodyState; readonly text?: SafeText } {
  if (text === undefined || text === "") return { state: "empty" };
  if (base64) return { state: "binary" }; // a base64 body is never decoded for display (A4)
  if (text.length > policy.limits.maxBodyBytes) return { state: "too-large" };
  const type = (mediaType ?? "").toLowerCase();
  const numbers = ctx.numbersFor(origin);
  if (type.includes("json")) {
    const r = redactJsonText(text, side, ctx.report, numbers);
    return r.kind === "too-deep" ? { state: "too-deep" } : { state: "shown", text: make(r.text) };
  }
  return { state: "shown", text: make(redactText(text, side, ctx.report, numbers)) };
}
