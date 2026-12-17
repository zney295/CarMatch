import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { levelFiles } from '../dev/levels.mjs'
import { isBlank, readBook } from '../src/catalog.ts'
import { generate, verify } from '../src/generator.ts'

test('the editor writes the whole verified book to the shared JSON and rejects stale or invalid saves', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'ghep-xe-save-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const publicDir = join(root, 'public')
  const dir = join(publicDir, 'data')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'levels.json')
  writeFileSync(file, JSON.stringify([{ id: 'old', rows: ['XRRR'] }]))
  const handler = levelFiles(publicDir)
  const server = createServer((req, res) => handler(req, res, () => res.writeHead(404).end()))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())))
  const addr = server.address()
  assert.ok(addr && typeof addr === 'object')
  const origin = 'http://127.0.0.1:' + addr.port
  const url = origin + '/data/levels.json'
  const initial = await fetch(url)
  assert.equal((await initial.json())[0].id, 'old')
  const revision = initial.headers.get('X-Levels-Revision')!
  assert.ok(revision)
  const save = (book: unknown, version = revision, from = origin, target = url) =>
    fetch(target, {
      method: 'PUT',
      body: JSON.stringify(book),
      headers: {
        Origin: from,
        'Content-Type': 'application/json',
        'X-Levels-Revision': version,
      },
    })

  const [level] = readBook([{ id: 'Bến cảng', rows: ['RRB', 'BRB', '.X.'] }])
  level.library = generate(level)
  assert.ok(level.library.variants.length)
  const saved = await save([level])
  assert.equal(saved.status, 200)
  const next = saved.headers.get('X-Levels-Revision')!
  assert.ok(next && next !== revision)
  const snapshot = readFileSync(file, 'utf8')
  const fresh = await fetch(url)
  assert.equal(await fresh.text(), snapshot)
  assert.equal(fresh.headers.get('X-Levels-Revision'), next)
  const [published] = readBook(JSON.parse(snapshot))
  assert.equal(published.id, level.id)
  assert.deepEqual(published.library, level.library)
  assert.equal(verify(published), 'solved')

  const draftUrl = origin + '/data/draft.json'
  const unfinished = [
    { id: 'No exit', rows: ['RRR'] },
    { id: 'Blank', rows: ['.'] },
  ]
  assert.equal((await save([level, ...unfinished], '', origin, draftUrl)).status, 200)
  const draft = readBook(JSON.parse(readFileSync(join(root, 'data', 'draft.json'), 'utf8')), true)
  assert.equal(draft.length, 3)
  assert.deepEqual(draft.map(isBlank), [false, false, true])
  assert.equal((await fetch(draftUrl)).status, 404)
  assert.equal(
    (
      await save(
        draft.filter((l) => !isBlank(l)),
        next,
      )
    ).status,
    400,
  )
  assert.equal(readFileSync(file, 'utf8'), snapshot)
  assert.equal((await save(draft, '', 'https://unrelated.example', draftUrl)).status, 403)

  const other = [{ id: 'Màn khác', rows: ['XBBB'] }]
  assert.equal((await save(other)).status, 409)
  assert.equal((await save(other, next, 'https://unrelated.example')).status, 403)
  assert.equal((await save(other, next, origin, origin + '/data/hard-mode.json')).status, 404)
  assert.equal((await save([], next)).status, 422)
  assert.equal((await save([{ id: 'blocked', rows: ['X#RRR'] }], next)).status, 422)
  const malformed = structuredClone(level)
  malformed.library!.variants[0].solution.pop()
  assert.equal((await save([other[0], malformed], next)).status, 422)
  assert.equal(readFileSync(file, 'utf8'), snapshot)
  assert.deepEqual(readdirSync(dir), ['levels.json'])
  assert.equal((await save(other, next)).status, 200)
  assert.equal((await (await fetch(url)).json())[0].id, other[0].id)
})
