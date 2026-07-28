import type { NextConfig } from "next";

/**
 * Security headers (SECURITY.md #9).
 *
 * SCOPE NOTE: a CSP here protects *this* origin. It does NOT protect the tab
 * that opens an uploaded file straight from Supabase Storage — that page runs on
 * the storage origin under its own policy. So CSP is defence in depth for
 * SECURITY.md #6/#7; the real fixes for those live in `lib/db.ts`
 * (upload validation) and `lib/safe-url.ts` (URL scheme allowlist).
 *
 * `script-src` deliberately keeps `'unsafe-inline'`. The strict alternative is a
 * per-request nonce issued from `proxy.ts` with `'strict-dynamic'` (see
 * `node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`).
 * That is the right end state, but it requires dynamic rendering on every route
 * and a pass over every inline script, so it is left as a follow-up rather than
 * shipped untested against a live app.
 *
 * `style-src` allows inline styles because framer-motion animates through the
 * `style` attribute; without it every animation in the app silently stops.
 */
const securityHeaders = [
  // Stops the browser from second-guessing Content-Type. Directly relevant to
  // uploads: without it a file served as text/plain can still be sniffed as HTML.
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      // Avatars and product media come from Supabase Storage and Roblox CDNs.
      "img-src 'self' data: blob: https:",
      "media-src 'self' blob: https:",
      // Supabase REST + realtime (wss).
      "connect-src 'self' https: wss:",
      // No plugins, and nothing may reframe the dashboard.
      "object-src 'none'",
      "frame-ancestors 'none'",
      // Blocks <base href> hijacking and cross-origin form posts.
      "base-uri 'self'",
      "form-action 'self'",
      "upgrade-insecure-requests",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  // Hides the framework version from responses.
  poweredByHeader: false,

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
