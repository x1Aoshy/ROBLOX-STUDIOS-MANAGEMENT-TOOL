import type { Metadata, Viewport } from 'next'
import '@fontsource-variable/archivo/standard.css'
import '@fontsource-variable/manrope'
import './globals.css'
import './entry.css'
import './queue.css'
import './issue.css'
import './people.css'
import './discussion.css'
import './archive.css'
import './insights.css'

export const metadata: Metadata = {
  title: 'Bug Panel · GoBig Studios',
  description: 'Report issues and verify fixes with the GoBig Studios team.',
  robots: { index: false, follow: false },
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' }
const themeScript =
  "try{if(localStorage.getItem('gb-qa-mode')==='dark')document.documentElement.classList.add('dark')}catch{}"
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
