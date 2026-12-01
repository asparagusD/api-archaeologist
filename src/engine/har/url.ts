// Parsing a captured request URL so every runtime gives the same answer. The engine runs in the
// worker (Chromium / WebView2) and in the CLI (Node), and their URL parsers differ: Chromium 158
// turns a space in the host into "%20" where the URL Standard (and Node) fails. After parsing,
// a host that still holds a forbidden host code point is refused, which is the Standard's answer
// in both (DEBUG_LOG C3.4). Exception messages are dropped: they may quote the URL.

/**
 * The URL Standard's forbidden domain code points that survive a lenient parse, besides C0
 * controls, space and DEL: # % / : < > ? @ [ \ ] ^ |
 */
const FORBIDDEN = new Set([..."#%/:<>?@[\\]^|"].map((c) => c.charCodeAt(0)));

/** True for a domain, an IPv4 address, a bracketed IPv6 literal or an empty (non-special) host. */
export function hostIsValid(hostname: string): boolean {
  if (hostname.startsWith("[") && hostname.endsWith("]")) return true; // the parser checked it
  for (let i = 0; i < hostname.length; i++) {
    const c = hostname.charCodeAt(i);
    if (c <= 0x20 || c === 0x7f || FORBIDDEN.has(c)) return false;
  }
  return true;
}

/** An absolute URL, or undefined when the text is not one in every runtime the engine runs in. */
export function parseAbsoluteUrl(text: string): URL | undefined {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return undefined;
  }
  return hostIsValid(url.hostname) ? url : undefined;
}
