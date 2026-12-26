import type { NextConfig } from 'next'
const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  serverExternalPackages: ['@node-rs/argon2', 'mediabunny'],
  outputFileTracingExcludes: { '/*': ['./legacy/**/*', './.scratch/**/*'] },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value:
              "base-uri 'none'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: blob:; media-src 'self' data: blob:; form-action 'self'",
          },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ]
  },
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'roblox-dev-hub-six\\.vercel\\.app' }],
        destination: 'https://bugs.gobigstudios.org/:path*',
        permanent: false,
      },
      ...['/admin', '/tester', '/dashboard'].map((source) => ({
        source,
        destination: '/',
        permanent: false,
      })),
    ]
  },
}
export default config
