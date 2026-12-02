// Export file names (THREAT_MODEL T8, ADR-0002): a portable slug from the origin's Safe server
// URL plus a fixed suffix per format. Only `a-z`, `0-9` and `-` are kept; any other run of
// characters becomes `-`, except a single `.`, which stays (so `..`, path separators, control
// escapes and brackets never survive); leading and trailing `-` and `.` are removed; a Windows
// device name (CON, PRN, AUX, NUL, COM1-9, LPT1-9) as the first label gets a `host-` prefix; the
// length is capped by policy; a name already taken in this export gets `-2`, `-3`, ... The user
// still picks the folder and the final name in the save dialog.
import { policy } from "../policy.ts";

export type ExportFormat = "openapi-json" | "openapi-yaml" | "markdown";

export const FILE_SUFFIX: Readonly<Record<ExportFormat, string>> = {
  "openapi-json": ".openapi.json",
  "openapi-yaml": ".openapi.yaml",
  markdown: ".md",
};

const DEVICE = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/;
/** Room kept for a collision counter such as "-99". */
const COUNTER_ROOM = 4;

/**
 * Leading and trailing `-` and `.` removed by walking in from both ends: linear in the length.
 * (A regex alternative with an unanchored `[-.]+$` rescans long runs from every start: 14 s for
 * 160,000 dashes; DEBUG_LOG C7 close.)
 */
function trimEdges(s: string): string {
  const edge = (c: string | undefined) => c === "-" || c === ".";
  let start = 0;
  let end = s.length;
  while (start < end && edge(s[start])) start++;
  while (end > start && edge(s[end - 1])) end--;
  return s.slice(start, end);
}

function slug(origin: string): string {
  const lower = origin.toLowerCase();
  const http = lower.startsWith("http://");
  const rest = lower.replace(/^[a-z][a-z0-9+.-]*:\/\//, "");
  const body = trimEdges(rest.replace(/[^a-z0-9-]+/g, (run) => (run === "." ? "." : "-")));
  return http && body !== "" ? `http-${body}` : body;
}

function stemFor(origin: string, max: number): string {
  let stem = trimEdges(slug(origin).slice(0, max));
  if (stem === "") stem = "export";
  if (DEVICE.test(stem.split(".")[0] ?? "")) stem = trimEdges(`host-${stem}`.slice(0, max));
  return stem;
}

/** A portable file name for one origin and format, unique within `taken` (which it updates). */
export function exportFileName(origin: string, format: ExportFormat, taken: Set<string>): string {
  const suffix = FILE_SUFFIX[format];
  const stem = stemFor(origin, policy.export.maxFileNameChars - suffix.length - COUNTER_ROOM);
  let name = `${stem}${suffix}`;
  for (let n = 2; taken.has(name); n++) name = `${stem}-${n}${suffix}`;
  taken.add(name);
  return name;
}
