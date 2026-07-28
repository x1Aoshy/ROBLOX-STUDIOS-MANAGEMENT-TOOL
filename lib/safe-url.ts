/**
 * URL scheme allowlist for values that originate in the database.
 *
 * SECURITY.md #7: `avatarUrl`, chat `imageUrl` and attachment URLs are written
 * by clients and read straight back into `src` / `window.open`. A stored
 * `data:text/html,<script>…</script>` opened in a new tab is stored XSS, and a
 * `javascript:` URL is a click away from the same thing.
 *
 * The rule is an allowlist, not a blocklist: anything that is not plainly a safe
 * scheme is rejected. Blocklists lose to `java\nscript:`, `JaVaScript:`,
 * leading control characters and similar tricks.
 */

/** Schemes we are willing to put in an `src` or hand to `window.open`. */
const SAFE_SCHEMES = new Set(["http:", "https:", "blob:"]);

/**
 * Returns the URL when it is safe to render/open, otherwise `null`.
 *
 * Relative URLs ("/x.png", "x.png") are allowed: they resolve against our own
 * origin and cannot introduce a new scheme.
 */
export function safeUrl(value?: string | null): string | null {
  if (!value) return null;

  const trimmed = value.trim();
  if (trimmed === "") return null;

  // A relative URL has no scheme. Reject protocol-relative ("//evil.com") too:
  // it inherits the page scheme and points off-origin.
  if (trimmed.startsWith("//")) return null;
  if (trimmed.startsWith("/") || trimmed.startsWith("./") || trimmed.startsWith("../")) {
    return trimmed;
  }

  let parsed: URL;
  try {
    // A base is required so genuinely relative values still parse.
    parsed = new URL(trimmed, "https://placeholder.invalid");
  } catch {
    return null;
  }

  // Same-origin as the placeholder means the input carried no scheme of its own.
  if (parsed.origin === "https://placeholder.invalid") {
    return trimmed;
  }

  if (!SAFE_SCHEMES.has(parsed.protocol)) return null;

  /*
   * A blob: URL wraps another URL, and the wrapper alone proves nothing:
   * "blob:javascript:alert(1)" parses with protocol "blob:". A real one always
   * wraps the origin that created it, so require that inner value to be http(s).
   */
  if (parsed.protocol === "blob:") {
    let inner: URL;
    try {
      inner = new URL(trimmed.slice("blob:".length));
    } catch {
      return null;
    }
    if (inner.protocol !== "http:" && inner.protocol !== "https:") return null;
  }

  return trimmed;
}

/**
 * Image/media `src` from an untrusted value. Falls back to `undefined` so React
 * omits the attribute entirely instead of rendering `src="null"`.
 */
export function safeMediaUrl(value?: string | null): string | undefined {
  return safeUrl(value) ?? undefined;
}

/**
 * Open an untrusted URL in a new tab.
 *
 * `noopener,noreferrer` matters independently of the scheme check: without
 * `noopener` the opened page gets a handle to `window.opener` and can navigate
 * this tab somewhere else.
 */
export function openExternal(value?: string | null): void {
  const url = safeUrl(value);
  if (!url) {
    console.warn("[safe-url] refused to open a URL with a disallowed scheme");
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}
