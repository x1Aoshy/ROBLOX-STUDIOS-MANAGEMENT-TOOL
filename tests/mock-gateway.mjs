// Preloaded only in the isolated Next production-test process.
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { hash as argonHash, verify } from '@node-rs/argon2'

// Skip Next's automatic .env loading. Only the test runner supplies configuration.
const require = createRequire(import.meta.url)
const env = require('@next/env')
require.cache[require.resolve('@next/env')].exports = {
  ...env,
  loadEnvConfig: () => ({ combinedEnv: process.env, parsedEnv: {}, loadedEnvFiles: [] }),
}

const hash = (text) => createHash('sha256').update(text).digest('hex')
const staff = { id: 'fixture', username: 'Fixture', role: 'Developer' }
const tester = { id: 'tester', username: 'MockTester', role: 'Tester' }
let digest = await argonHash('fixture-password-initial', { algorithm: 2 })
const sessions = new Map()
const evidence = new Map()
const used = new Set()
const denied = () => Response.json({ error: 'Sign in to continue.', status: 401 })
const identity = (person) =>
  Response.json({
    viewer: { ...person, expires: new Date(Date.now() + 3600000).toISOString() },
    members: [],
  })

// There is deliberately no network fallback, including on redirects.
globalThis.fetch = async (input, options) => {
  const request = new Request(input, options)
  if (
    request.url !== 'https://fixture.supabase.co/rest/v1/rpc/gobig_qa_request' ||
    request.method !== 'POST' ||
    request.headers.get('apikey') !== 'fixture-only' ||
    request.headers.get('x-gobig-qa') !== 'a'.repeat(64)
  )
    throw new Error('Unexpected gateway request')
  const payload = await request.text()
  // Every synthetic password uses this marker. Throw before processing any RPC.
  if (
    [payload, ...request.headers.values()].some((value) => value.includes('fixture-password-')) ||
    /"(currentPassword|password)"\s*:/i.test(payload)
  )
    throw new Error('Plaintext password reached the gateway')
  const { cmd, args } = JSON.parse(payload)
  if (cmd === 'accept') {
    // Stand in for a single-use handoff issued for this browser's challenge.
    if (args.code !== hash(hash('fixture:' + args.challenge)) || used.has(args.code)) return denied()
    used.add(args.code)
    sessions.set(args.session, staff)
    return identity(staff)
  }
  if (cmd === 'lookup') {
    if (args.username !== tester.username) return denied()
    return Response.json({ id: tester.id, digest })
  }
  if (cmd === 'login') {
    if (args.id !== tester.id || args.digest !== digest) return denied()
    sessions.set(args.session, tester)
    return identity(tester)
  }
  const person = sessions.get(args.session)
  if (!person) return denied()
  if (cmd === 'me') return identity(person)
  if (cmd === 'comment' && args.id === 918 && args.files?.length) {
    if (args.evidence || args.files.some((f) => !f.data || f.data.startsWith('data:')))
      throw Error('Unvalidated media')
    evidence.set(args.session, args.files)
    return Response.json({ issue: { id: 918, stored: args.files.length } })
  }
  if (cmd === 'attachment' && args.id === 918) {
    const item = evidence.get(args.session)?.[args.slot - 1]
    return Response.json(item ?? { error: 'Missing file', status: 404 })
  }
  if (cmd === 'logout') {
    sessions.delete(args.session)
    return Response.json({})
  }
  if (cmd === 'tester-password') {
    if (
      person !== tester ||
      args.previous !== digest ||
      Object.keys(args).sort().join(',') !== 'previous,replacement,session'
    )
      return denied()
    if (
      !args.replacement.startsWith('$argon2id$') ||
      !(await verify(args.replacement, 'fixture-password-replacement'))
    )
      throw new Error('Expected a new Argon2id digest')
    digest = args.replacement
    for (const [sid, owner] of sessions) if (owner === tester) sessions.delete(sid)
    return Response.json({ changed: true })
  }
  throw new Error('Unexpected gateway command')
}
