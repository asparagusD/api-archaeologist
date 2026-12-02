// Words for the endpoint header and Overview (C9.4). Every sentence states what this capture
// shows, with counts ("k of n"), never what the API does (evidence-integrity rule 8): no
// "required", "always", "must" or "supports". Inputs are Safe view-models; the only capture text
// here is Safe text passed through as a value, never as markup.
import type { EndpointDetail, EvidenceLevel } from "../../engine/view/types";

export const count = (n: number) => n.toLocaleString("en-US");
const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

/** SPEC F2 normalization rules, in the words the Overview uses. */
export const SEGMENT_RULE_WORDS: Readonly<Record<"N1" | "N2" | "N3" | "N4", string>> = {
  N1: "UUID values",
  N2: "integers of five or more digits",
  N3: "a final integer that varied between otherwise equal paths",
  N4: "long identifiers (ULID or hexadecimal) that varied between otherwise equal paths",
};

/** Why a literal segment is marked as possibly dynamic: it looks like an identifier, but the
 *  rule's sibling evidence was not there, so it was kept as written (conservative, CLAUDE.md 2). */
export const DYNAMIC_WORDS: Readonly<Record<"N3" | "N4", string>> = {
  N3: "an integer, but not the last segment or seen with one value only",
  N4: "a long identifier, without a sibling path that differs only here",
};

/** An observed fact's level from how many entries showed it (SPEC Feature 7). */
export function observedLevel(n: number): EvidenceLevel {
  return n === 1 ? "Observed once" : "Observed multiple times";
}

export const ms = (n: number) => `${count(Math.round(n))} ms`;

export function statusLine(d: EndpointDetail): string {
  // "200 ×3", as the status readout writes it: a bare "200 3" read as a missing separator (G6).
  const parts = d.statusCounts.map((s) => `${String(s.status)} ×${count(s.count)}`);
  if (d.noResponse > 0) parts.push(`no response ×${count(d.noResponse)}`);
  if (d.unknownStatus > 0) parts.push(`status not readable ×${count(d.unknownStatus)}`);
  return parts.length === 0 ? "No response observed" : `Responses ${parts.join(" · ")}`;
}

export function bodiesLine(d: EndpointDetail): string {
  const { request, response, of } = d.bodies;
  return `Request body captured in ${count(request)} of ${plural(of, "request", "requests")}; response body in ${count(response)} of ${count(of)}`;
}

export function authLine(d: EndpointDetail): string | null {
  const { authorizationSeen, cookieSeen, of } = d.auth;
  const parts: string[] = [];
  if (authorizationSeen > 0)
    parts.push(
      `Authorization header observed on ${count(authorizationSeen)} of ${plural(of, "request", "requests")}`,
    );
  if (cookieSeen > 0)
    parts.push(`cookies sent on ${count(cookieSeen)} of ${plural(of, "request", "requests")}`);
  if (parts.length === 0) return null;
  const line = parts.join("; ");
  return `${line.charAt(0).toUpperCase()}${line.slice(1)}; value withheld`;
}
