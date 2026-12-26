// Shared by the public site, the studio and QA. This preference only controls paint.
export const modeKey = 'gb-mode'
export const initialMode = `(()=>{try{let mode=(document.cookie.match(/(?:^|; *)gb-mode=(light|dark)(?:;|$)/)||[])[1];if(!mode)mode=localStorage.getItem('gb-mode')||localStorage.getItem('gb-qa-mode');document.documentElement.classList.toggle('dark',mode==='dark')}catch{}})()`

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
  document.documentElement.classList.toggle('dark', dark)
  window.dispatchEvent(new Event('gb-mode-change'))
}

export function syncMode() {
  let mode: string | undefined
  try {
    mode = document.cookie.match(/(?:^|; *)gb-mode=(light|dark)(?:;|$)/)?.[1]
  } catch {}
  if (!mode)
    try {
      mode = localStorage.getItem(modeKey) ?? undefined
    } catch {}
  if (mode === 'light' || mode === 'dark')
    document.documentElement.classList.toggle('dark', mode === 'dark')
  return document.documentElement.classList.contains('dark')
}
