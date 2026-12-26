import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { initialMode, saveMode, syncMode } from '../lib/color-mode'

test('the shared choice is applied before paint and wins over an older per-site preference', () => {
  function dark(cookie: string | null, local: string = 'light', legacy = '') {
    const cookieJar = {
      get cookie() {
        if (cookie === null) throw new Error('Disabled')
        return cookie
      },
      documentElement: {
        classList: {
          toggle: (_: string, value: boolean) => {
            mode = value
          },
        },
      },
    }
    let mode = false
    runInNewContext(initialMode, {
      document: cookieJar,
      localStorage: { getItem: (key: string) => (key === 'gb-mode' ? local : legacy) },
    })
    return mode
  }
  assert.equal(dark('other=1; gb-mode=dark; last=1'), true)
  assert.equal(dark('gb-mode=light', 'dark'), false)
  assert.equal(dark('unrelated-gb-mode=dark'), false)
  assert.equal(dark(null, 'dark'), true)
  assert.equal(dark('', '', 'dark'), true)
})

test('a rapid toggle paints synchronized colors and stores only a display preference', (t) => {
  let dark = false
  let changing = false
  let seq = 0
  const frames = new Map<number, VoidFunction>()
  const calls: string[] = []
  const store = new Map<string, string>()
  const root = {
    classList: {
      contains: () => dark,
      toggle: (_: string, value: boolean) => {
        assert.ok(changing)
        dark = value
      },
    },
    setAttribute: () => {
      changing = true
    },
    removeAttribute: () => {
      changing = false
    },
  }
  const env = {
    document: { documentElement: root, cookie: '' },
    location: { hostname: 'bugs.gobigstudios.org', protocol: 'https:' },
    window: { dispatchEvent: (e: Event) => calls.push(e.type) },
    requestAnimationFrame: (cb: VoidFunction) => {
      frames.set(++seq, cb)
      return seq
    },
    cancelAnimationFrame: (id: number) => frames.delete(id),
    localStorage: {
      getItem: (key: string) => store.get(key),
      setItem: (key: string, value: string) => store.set(key, value),
    },
  }
  const orig = Object.getOwnPropertyDescriptors(globalThis)
  for (const [name, value] of Object.entries(env))
    Object.defineProperty(globalThis, name, { configurable: true, value })
  t.after(() => {
    for (const name of Object.keys(env)) {
      if (Object.hasOwn(orig, name)) Object.defineProperty(globalThis, name, orig[name])
      else Reflect.deleteProperty(globalThis, name)
    }
  })
  const paint = () => {
    const work = [...frames.values()]
    frames.clear()
    work.forEach((cb) => cb())
  }
  saveMode(true)
  assert.equal(dark, true)
  assert.match(
    env.document.cookie,
    /^gb-mode=dark; Path=\/; Max-Age=31536000; SameSite=Lax; Domain=gobigstudios\.org; Secure$/,
  )
  assert.deepEqual([...store], [['gb-mode', 'dark']])
  paint()
  saveMode(false)
  assert.equal(frames.size, 1)
  assert.deepEqual(calls, ['gb-mode-change', 'gb-mode-change'])
  assert.equal(dark, false)
  paint()
  assert.ok(changing)
  paint()
  assert.equal(changing, false)
  env.document.cookie = 'gb-mode=dark'
  assert.equal(syncMode(), true)
  env.location.hostname = 'notgobigstudios.org'
  saveMode(false)
  assert.doesNotMatch(env.document.cookie, /Domain=/)
  paint()
  paint()
  assert.equal(frames.size, 0)
})
