import { before, after, test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'
import { request } from 'node:http'
import { once } from 'node:events'
import { access } from 'node:fs/promises'

const host = 'bugs.gobigstudios.org'
const bugs = 'https://' + host
const panel = 'https://panel.gobigstudios.org'
const bridge = '__Host-gb-qa-state'
const session = '__Host-gb-qa'
const hash = (value) => createHash('sha256').update(value).digest('hex')
let server
let port

before(
  async () => {
    await access('.next/BUILD_ID')
    server = spawn(
      process.execPath,
      [
        '--import',
        './tests/mock-gateway.mjs',
        'node_modules/next/dist/bin/next',
        'start',
        '--hostname',
        '127.0.0.1',
        '--port',
        '0',
      ],
      {
        windowsHide: true,
        env: {
          NODE_ENV: 'production',
          NEXT_TELEMETRY_DISABLED: '1',
          NO_COLOR: '1',
          GOBIG_QA_GATEWAY: 'a'.repeat(64),
          GOBIG_DATA_KEY: 'fixture-only',
          GOBIG_DATA_URL: 'https://fixture.supabase.co',
        },
        stdio: ['ignore', 'pipe', 'inherit'],
      },
    )
    await new Promise((resolve, reject) => {
      server.once('error', reject)
      server.once('exit', () => reject(new Error('Next exited before binding')))
      let output = ''
      server.stdout.on('data', (chunk) => {
        output += chunk
        const match = /http:\/\/127\.0\.0\.1:(\d+)\b/.exec(output)
        if (match) {
          port = Number(match[1])
          resolve()
        }
      })
    })
  },
  { timeout: 30000 },
)

after(async () => {
  if (server?.pid && server.exitCode === null && server.signalCode === null) {
    const closed = once(server, 'exit')
    server.kill()
    await closed
  }
})

// Send the canonical Host to the loopback listener, without following redirects.
function call(path, headers = {}, body) {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        headers: { host, ...headers },
        method: body === undefined ? 'GET' : 'POST',
        signal: AbortSignal.timeout(20000),
        agent: false,
      },
      (res) => {
        let text = ''
        res.setEncoding('utf8')
        res.on('data', (value) => {
          text += value
        })
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }))
        res.on('error', reject)
      },
    )
    req.on('error', reject)
    req.end(body)
  })
}

function cookie(response, name) {
  const raw = response.headers['set-cookie']?.find((value) => value.startsWith(name + '='))
  assert.ok(raw, 'Missing ' + name)
  for (const attr of ['Path=/', 'Secure', 'HttpOnly', 'SameSite=Lax'])
    assert.ok(raw.toLowerCase().split('; ').includes(attr.toLowerCase()), attr)
  assert.doesNotMatch(raw, /Domain=/i)
  return raw
}
const pair = (raw) => raw.split(';')[0]
async function start(query = '') {
  const res = await call('/auth/start' + query)
  assert.equal(res.status, 303)
  assert.match(res.headers['cache-control'], /no-store/)
  const challengeFromURL = res.headers.location.match(/#bugs=([a-f0-9]{64})/)[1]
  const key = bridge + '-' + challengeFromURL.slice(0, 24)
  const state = cookie(res, key)
  assert.match(state, /Max-Age=900\b/)
  const verifier = decodeURIComponent(pair(state).slice(key.length + 1)).split('~')[0]
  assert.match(verifier, /^[a-f0-9]{64}$/)
  const challenge = hash(verifier)
  assert.equal(
    res.headers.location,
    panel + '/#bugs=' + challenge + (query.includes('method=zoho') ? '&method=zoho' : ''),
  )
  return { state: pair(state), challenge, key, code: hash('fixture:' + challenge) }
}
function accept({ code, state, challenge }, origin = panel) {
  return call(
    '/auth/accept',
    { origin, cookie: state, 'content-type': 'application/x-www-form-urlencoded' },
    'code=' + code + (challenge ? '&challenge=' + challenge : ''),
  )
}
const api = (action, cookie = '', origin = bugs) =>
  call(
    '/api/qa',
    { origin, cookie, 'content-type': 'application/json' },
    JSON.stringify(typeof action === 'string' ? { action } : action),
  )

for (const destination of ['game=10773445147', 'issue=42']) {
  test('paired sign-in returns to ' + destination + ' and opens a revocable session', async () => {
    const handoff = await start('?' + destination)
    const response = await accept(handoff)
    assert.equal(response.status, 303)
    assert.equal(response.headers.location, bugs + '/#' + destination)
    assert.match(cookie(response, handoff.key), /Max-Age=0\b/)
    const login = cookie(response, session)
    assert.match(login, /Max-Age=\d{4}\b/)
    const current = await api('me', pair(login))
    assert.equal(current.status, 200)
    assert.equal(JSON.parse(current.text).viewer.username, 'Fixture')
    assert.equal((await accept(handoff)).headers.location, bugs + '/?auth=failed')
    const logout = await api('logout', pair(login))
    assert.match(cookie(logout, session), /Max-Age=0\b/)
    assert.equal((await api('me', pair(login))).status, 401)
  })
}

test('handoff requires the panel origin and the matching browser', async () => {
  const first = await start()
  const other = await start()
  const wrongOrigin = await accept(first, bugs)
  assert.equal(wrongOrigin.status, 403)
  assert.equal(wrongOrigin.headers['set-cookie'], undefined)
  const absent = await accept({ ...first, state: '' })
  assert.equal(absent.headers.location, bugs + '/?auth=expired')
  const wrongBrowser = await accept({ ...first, state: other.state })
  assert.equal(wrongBrowser.headers.location, bugs + '/?auth=expired')
  assert.equal(wrongBrowser.headers['set-cookie'], undefined)
})

test('public QA endpoints enforce host, origin and session', async () => {
  assert.equal((await call('/auth/start', { host: 'example.test' })).status, 403)
  assert.equal((await call('/api/qa')).status, 405)
  assert.equal((await api('me', '', panel)).status, 403)
  const anonymous = await api('me')
  assert.equal(anonymous.status, 401)
  assert.match(anonymous.headers['cache-control'], /no-store/)
  assert.equal((await api('me', session + '=' + 'b'.repeat(64))).status, 401)
})

const original = 'fixture-password-initial'
const replacement = 'fixture-password-replacement'
const loginTester = (password) => api({ action: 'login', username: 'MockTester', password })
const change = (cookie, currentPassword = original, password = replacement) =>
  api({ action: 'changePassword', currentPassword, password }, cookie)

test('tester password changes reject unauthenticated requests and studio staff', async () => {
  assert.equal((await change('')).status, 401)
  const signedIn = await accept(await start())
  const staff = pair(cookie(signedIn, session))
  assert.equal((await change(staff)).status, 403)
  assert.equal((await api('me', staff)).status, 200)
})

test('tester password change validates the old password, rotates the digest and revokes both sessions', async () => {
  const first = pair(cookie(await loginTester(original), session))
  const second = pair(cookie(await loginTester(original), session))
  assert.notEqual(first, second)
  assert.equal((await change(first, 'fixture-password-incorrect')).status, 400)
  assert.equal((await change(first, original, original)).status, 400)
  assert.equal((await change(first, original, 'short')).status, 400)
  for (const sid of [first, second]) assert.equal((await api('me', sid)).status, 200)

  const changed = await change(first)
  assert.equal(changed.status, 200)
  assert.deepEqual(JSON.parse(changed.text), { changed: true })
  assert.match(cookie(changed, session), /Max-Age=0\b/)
  for (const sid of [first, second]) assert.equal((await api('me', sid)).status, 401)
  assert.equal((await change(second)).status, 401)
  assert.equal((await loginTester(original)).status, 401)
  const login = await loginTester(replacement)
  assert.equal(login.status, 200)
  assert.equal(JSON.parse(login.text).viewer.role, 'Tester')
  assert.equal((await api('me', pair(cookie(login, session)))).status, 200)
})
test('parallel handoffs each use their own tab verifier and restore the right destination', async () => {
  const first = await start('?issue=7')
  const second = await start('?target=%23discussion%3Fgame%3D10773445147&method=zoho')
  const state = first.state + '; ' + second.state
  assert.notEqual(first.key, second.key)
  const ambiguous = await accept({ ...first, state, challenge: undefined })
  assert.equal(ambiguous.headers.location, bugs + '/?auth=expired')
  const [a, b] = await Promise.all([accept({ ...first, state }), accept({ ...second, state })])
  assert.equal(a.headers.location, bugs + '/#issue=7')
  assert.equal(b.headers.location, bugs + '/#discussion?game=10773445147')
  assert.match(cookie(a, first.key), /Max-Age=0/)
  assert.ok(!a.headers['set-cookie'].some((h) => h.startsWith(second.key + '=')))
  const unsafe = await accept(await start('?target=https://example.test/'))
  assert.equal(unsafe.headers.location, bugs + '/')
  const failed = await accept({ ...first, code: 'b'.repeat(64) })
  assert.equal(failed.headers.location, bugs + '/?auth=failed')
})
test('missing credentials, first visit and explicit sign-out have distinct messages', async () => {
  const login = await accept(await start())
  const marker = pair(cookie(login, '__Host-gb-qa-seen'))
  assert.equal(marker, '__Host-gb-qa-seen=staff')
  const expired = await api('me', marker)
  assert.equal(expired.status, 401)
  assert.equal(JSON.parse(expired.text).error, 'You were signed out. Log in again.')
  assert.equal(JSON.parse((await api('me')).text).prior, undefined)
  const out = await api('logout', pair(cookie(login, session)) + '; ' + marker)
  const hint = pair(cookie(out, '__Host-gb-qa-seen'))
  assert.equal(hint, '__Host-gb-qa-seen=out')
  assert.equal(JSON.parse((await api('me', hint)).text).prior, 'out')
})
test('opening a ticket still works when a previous tab already revoked the old cookie', async () => {
  const first = await accept(await start())
  const old = pair(cookie(first, session))
  assert.equal((await api('logout', old)).status, 200)
  assert.equal((await api('logout', old)).status, 200)
  const next = await start('?issue=73')
  const joined = await accept({ ...next, state: next.state + '; ' + old })
  assert.equal(joined.headers.location, bugs + '/#issue=73')
  assert.equal((await api('me', pair(cookie(joined, session)))).status, 200)
  assert.equal((await api('me', old)).status, 401)
})
