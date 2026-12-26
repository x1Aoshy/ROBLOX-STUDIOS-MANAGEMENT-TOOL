// Shared by the public site, the studio and QA. This preference only controls paint.
export const modeKey = 'gb-mode'
export const initialMode = `(()=>{let mode;try{mode=(document.cookie.match(/(?:^|; *)gb-mode=(light|dark)(?:;|$)/)||[])[1]}catch{}if(!mode)try{mode=localStorage.getItem('gb-mode')||localStorage.getItem('gb-qa-mode')}catch{}document.documentElement.classList.toggle('dark',mode==='dark')})()`

// Apply foregrounds and backgrounds in the same paint. A tab in the
// background can otherwise resume midway through a set of CSS transitions.
let settle: number | undefined
function applyMode(dark: boolean) {
  const root = document.documentElement
  if (root.classList.contains('dark') === dark) return
  if (settle !== undefined) cancelAnimationFrame(settle)
  root.setAttribute('data-mode-change', '')
  root.classList.toggle('dark', dark)
  settle = requestAnimationFrame(() => {
    settle = requestAnimationFrame(() => {
      root.removeAttribute('data-mode-change')
      settle = undefined
    })
  })
}

export function saveMode(dark: boolean) {
  const mode = dark ? 'dark' : 'light'
  const domain = /(^|\.)gobigstudios\.org$/.test(location.hostname) ? '; Domain=gobigstudios.org' : ''
  try {
    document.cookie =
      modeKey +
      '=' +
      mode +
      '; Path=/; Max-Age=31536000; SameSite=Lax' +
      domain +
      (location.protocol === 'https:' ? '; Secure' : '')
  } catch {}
  try {
    localStorage.setItem(modeKey, mode)
  } catch {}
  applyMode(dark)
  window.dispatchEvent(new Event('gb-mode-change'))
}

export function syncMode() {
  let mode: string | undefined
  try {
    mode = document.cookie.match(/(?:^|; *)gb-mode=(light|dark)(?:;|$)/)?.[1]
  } catch {}
  if (!mode)
    try {
      mode = localStorage.getItem(modeKey) ?? localStorage.getItem('gb-qa-mode') ?? undefined
    } catch {}
  if (mode === 'light' || mode === 'dark') applyMode(mode === 'dark')
  return document.documentElement.classList.contains('dark')
}
