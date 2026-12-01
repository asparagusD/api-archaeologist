// Traffic classes as labelled inference (SPEC_AMENDMENTS A3, refined in C4.2). Each entry gets
// one class from the first rule in `policy.classify.ruleOrder` that matches, as an inferred Claim
// naming that rule, 1 of 1 support and the find number; `A3-default` (other) when none matches.
// Hiding static assets and preflights is a view setting: nothing is deleted. Raw capture values
// are read here and never copied into the result; rule explanations are fixed words.
import { nestsDeeperThan } from "../har/jsonText.ts";
import type { RequestTarget } from "../endpoints/url.ts";
import { inferred, type Claim, type TrafficRule } from "../model/claim.ts";
import type { NormalizedEntry } from "../model/entry.ts";
import { policy, type ClassifyPolicy, type TrafficClass } from "../policy.ts";

export type { TrafficClass, TrafficRule };

type Test = (e: NormalizedEntry, t: RequestTarget, p: ClassifyPolicy) => boolean;

/** Lower-cased media type without parameters (A2), or undefined when absent. */
function essence(mediaType: string | undefined): string | undefined {
  if (mediaType === undefined) return undefined;
  const semi = mediaType.indexOf(";");
  return (semi < 0 ? mediaType : mediaType.slice(0, semi)).trim().toLowerCase();
}

const header = (e: NormalizedEntry, lname: string) =>
  e.request.headers.find((h) => h.lname === lname)?.value;

const requestMedia = (e: NormalizedEntry) =>
  essence(e.request.postData?.mimeType ?? header(e, "content-type"));

const responseMedia = (e: NormalizedEntry) => essence(e.response?.content?.mimeType);

function isJsonMedia(media: string | undefined, p: ClassifyPolicy): boolean {
  if (media === undefined) return false;
  return p.jsonMediaTypes.includes(media) || p.jsonMediaSuffixes.some((s) => media.endsWith(s));
}

function lastNonEmpty(segments: readonly string[]): string | undefined {
  for (let i = segments.length - 1; i >= 0; i--) if (segments[i] !== "") return segments[i];
  return undefined;
}

const hasQueryString = (v: unknown): boolean =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  Object.hasOwn(v, "query") &&
  typeof (v as { query: unknown }).query === "string";

/** A JSON body holding a GraphQL operation (or a non-empty batch of them), within body limits. */
function isGraphqlBody(text: string | undefined): boolean {
  const { maxBodyBytes, maxBodyJsonDepth } = policy.limits;
  // Characters bound the UTF-8 size from below: a body over the limit is never parsed here.
  if (text === undefined || text.length > maxBodyBytes) return false;
  if (nestsDeeperThan(text, maxBodyJsonDepth)) return false;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return false;
  }
  if (Array.isArray(value)) return value.length > 0 && value.every(hasQueryString);
  return hasQueryString(value);
}

const TESTS: Readonly<Record<Exclude<TrafficRule, "A3-default">, Test>> = {
  "A3-websocket": (e) => e.meta.webSocketMessages || e.response?.status === 101,
  "A3-preflight": (e) =>
    e.request.method === "OPTIONS" && header(e, "access-control-request-method") !== undefined,
  "A3-graphql": (e, t, p) => {
    const last = lastNonEmpty(t.segments)?.toLowerCase();
    if (last !== undefined && p.graphqlPathSegments.includes(last)) return true;
    const media = requestMedia(e);
    if (media !== undefined && p.graphqlMediaTypes.includes(media)) return true;
    return isGraphqlBody(e.request.postData?.text);
  },
  "A3-no-response": (e) => e.response === undefined,
  "A3-resource-api": (e, _t, p) =>
    e.meta.resourceType !== undefined && p.apiResourceTypes.includes(e.meta.resourceType),
  "A3-json-response": (e, _t, p) => isJsonMedia(responseMedia(e), p),
  "A3-json-request": (e, _t, p) => isJsonMedia(requestMedia(e), p),
  "A3-resource-static": (e, _t, p) =>
    e.meta.resourceType !== undefined && p.staticResourceTypes.includes(e.meta.resourceType),
  "A3-static-media": (e, _t, p) => {
    const media = responseMedia(e);
    return media !== undefined && p.staticMediaPrefixes.some((m) => media.startsWith(m));
  },
  "A3-static-extension": (_e, t, p) => {
    const last = t.segments[t.segments.length - 1] ?? "";
    const dot = last.lastIndexOf(".");
    return dot >= 0 && p.staticExtensions.includes(last.slice(dot + 1).toLowerCase());
  },
};

/** The class each rule gives and the fixed words that explain it. */
export const TRAFFIC_RULES: Readonly<
  Record<TrafficRule, { readonly class: TrafficClass; readonly explanation: string }>
> = Object.freeze({
  "A3-websocket": { class: "unsupported", explanation: "WebSocket traffic, not analysed" },
  "A3-preflight": {
    class: "preflight",
    explanation: "CORS preflight: OPTIONS with Access-Control-Request-Method",
  },
  "A3-graphql": { class: "unsupported", explanation: "GraphQL, not analysed per operation" },
  "A3-no-response": { class: "no-response", explanation: "No response observed (status 0)" },
  "A3-resource-api": { class: "api", explanation: "Browser resource type xhr or fetch" },
  "A3-json-response": { class: "api", explanation: "JSON-family response content type" },
  "A3-json-request": { class: "api", explanation: "JSON-family request content type" },
  "A3-resource-static": { class: "static-asset", explanation: "Static browser resource type" },
  "A3-static-media": { class: "static-asset", explanation: "Static response content type" },
  "A3-static-extension": {
    class: "static-asset",
    explanation: "Static file extension in the path",
  },
  "A3-default": { class: "other", explanation: "No traffic class rule matched" },
});

export function classifyTraffic(
  entry: NormalizedEntry,
  target: RequestTarget,
  rules: ClassifyPolicy = policy.classify,
): Claim<TrafficClass> {
  const rule = rules.ruleOrder.find((r) => TESTS[r](entry, target, rules)) ?? "A3-default";
  return inferred(TRAFFIC_RULES[rule].class, {
    rule,
    support: 1,
    outOf: 1,
    entryIds: [entry.id],
  });
}

/** A3: hidden from the list by default behind a counted toggle; the entries stay. */
export const hiddenByDefault = (cls: TrafficClass, view = policy.view): boolean =>
  view.hiddenTrafficClasses.includes(cls);
