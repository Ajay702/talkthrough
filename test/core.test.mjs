import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { request } from 'node:http'
import { fileURLToPath } from 'node:url'
import { parseScript, spokenLines, paths, loadConfig } from '../src/project.mjs'
import { alignWords } from '../src/voice.mjs'
import { warpGraph } from '../src/render.mjs'
import { startStudio } from '../src/studio/server.mjs'

const CLI = fileURLToPath(new URL('../bin/talkthrough.mjs', import.meta.url))
const tmp = () => mkdtempSync(join(tmpdir(), 'talkthrough-test-'))

const SCRIPT = `# Demo

## Part 1: Sending an invoice
**[Invoice list, click New invoice]**
Let me create one. I'll pick a \`client\` and hit Send.

**[The sent invoice]**
And there it is -

## Part 2: Settings
**[Settings page]**
Here you set your currency.
`

test('parseScript splits parts and sections and cleans the spoken text', () => {
  const dir = tmp(); writeFileSync(join(dir, 'script.md'), SCRIPT)
  const parts = parseScript(join(dir, 'script.md'))
  assert.deepEqual(parts.map((p) => [p.id, p.title, p.sections.length]), [['part1', 'Part 1: Sending an invoice', 2], ['part2', 'Part 2: Settings', 1]])
  assert.deepEqual(parts[0].sections[0], { screen: 'Invoice list, click New invoice', text: "Let me create one. I'll pick a client and hit Send." })
  assert.equal(parts[0].sections[1].text, 'And there it is')
})

test('spokenLines uses spoken-lines.json when present and refuses a wrong line count', () => {
  const dir = tmp(); writeFileSync(join(dir, 'script.md'), SCRIPT)
  const p = paths(dir), parts = parseScript(p.script)
  assert.equal(spokenLines(p, parts).part2[0], 'Here you set your currency.')
  writeFileSync(p.spoken, JSON.stringify({ part2: ['So, um, here you set your currency.'] }))
  assert.equal(spokenLines(p, parts).part2[0], 'So, um, here you set your currency.')
  writeFileSync(p.spoken, JSON.stringify({ part1: ['only one line'] }))
  assert.throws(() => spokenLines(p, parts), /part1: 1 lines but script has 2 sections/)
})

test('alignWords turns ElevenLabs character timings into words and drops delivery tags', () => {
  const text = 'Hi [pause] there'
  const al = { characters: [...text], character_start_times_seconds: [...text].map((_, i) => i * 0.1) }
  assert.deepEqual(alignWords(al), [{ w: 'Hi', t: 0 }, { w: 'there', t: 1.1 }])
})

test('warpGraph lines actions up with their words, capping the speed change', () => {
  const none = warpGraph(10, 12, [])
  assert.equal(none.aligned, 0)
  const two = warpGraph(20, 20, [{ v: 5, a: 4 }, { v: 12, a: 13 }])
  assert.equal(two.aligned, 2)
  // 4s of audio over 5s of video: speed 0.8; never faster than 3x or slower than 2x
  assert.match(two.graph, /trim=start=0:end=5,setpts=\(PTS-STARTPTS\)\*0\.8,/)
  const fast = warpGraph(30, 4, [{ v: 20, a: 2 }])
  assert.match(fast.graph, /\*0\.3333/)
})

test('config merges nested defaults', async () => {
  const dir = tmp(); writeFileSync(join(dir, 'demo.config.mjs'), "export default { voice: { provider: 'own' }, viewport: { width: 1280 } }")
  const c = await loadConfig(dir)
  assert.equal(c.voice.provider, 'own'); assert.equal(c.voice.gap, 0.45)
  assert.deepEqual(c.viewport, { width: 1280, height: 1080 })
})

test('CLI: init adds the starter files, doctor runs, unknown commands fail', () => {
  const dir = tmp()
  execFileSync(process.execPath, [CLI, 'init'], { cwd: dir })
  for (const f of ['demo.config.mjs', 'script.md', 'scenes.mjs', '.env.example', '.gitignore']) assert.ok(existsSync(join(dir, 'demo', f)), f)
  const doctor = spawnSync(process.execPath, [CLI, 'doctor'], { cwd: dir, encoding: 'utf8' })
  assert.match(doctor.stdout, /part1: 2 scenes for 2 sections/)
  assert.equal(spawnSync(process.execPath, [CLI, 'nope'], { cwd: dir }).status, 1)
})

test('studio only answers this machine: other sites and rebinding hosts get 403', async () => {
  const dir = tmp(); writeFileSync(join(dir, 'script.md'), SCRIPT)
  const port = 18766 + Math.floor(Math.random() * 1000)
  const server = startStudio(dir, port)
  await new Promise((r) => server.once('listening', r))
  try {
    const base = `http://127.0.0.1:${port}`
    assert.equal((await fetch(`${base}/script.json`)).status, 200)
    const evil = await fetch(`${base}/save?part=part1&kind=marks`, { method: 'POST', body: '{}', headers: { Origin: 'https://evil.example' } })
    assert.equal(evil.status, 403)
    // fetch() won't send a custom Host header, so use a raw request, as a rebinding page would.
    const rebind = await new Promise((resolve) => request({ host: '127.0.0.1', port, path: '/script.json', headers: { Host: `evil.example:${port}` } }, resolve).end())
    assert.equal(rebind.statusCode, 403)
    const ok = await fetch(`${base}/save?part=part1&kind=marks`, { method: 'POST', body: '{"starts":[0],"total":3}', headers: { Origin: `http://localhost:${port}` } })
    assert.equal(ok.status, 200)
    assert.equal(readFileSync(join(dir, 'voice', 'part1.marks.json'), 'utf8'), '{"starts":[0],"total":3}')
  } finally { server.close() }
})
