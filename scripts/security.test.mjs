import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync, symlinkSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const checker = fileURLToPath(new URL('./security.mjs', import.meta.url))

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'tyr-security-'))
  t.after(() => rmSync(cwd, { force: true, recursive: true }))
  const options = { cwd, env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } }
  const git = (...args) => execFileSync('git', args, options).toString().trim()
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'Test')
  git('config', 'user.email', 'test@example.invalid')
  function add(name, value) {
    if (value === null) symlinkSync('target', join(cwd, name))
    else writeFileSync(join(cwd, name), value)
    git('add', '-f', '--', name)
  }
  function check(status, mode = 'staged', input = '') {
    const run = spawnSync(process.execPath, [checker, mode], { ...options, input, encoding: 'utf8' })
    assert.equal(run.status, status, run.stderr)
    return run.stderr
  }
  return { git, cwd, add, check }
}
test('checks the index even when a fake credential has been removed on disk', t => {
  const { cwd, add, check } = fixture(t)
  add('.env.example', 'CLIENT_ID=\n')
  add('with space.md', 'test')
  check(0)
  const fake = 'ghp_' + 'AbC9dEf0h'.repeat(4)
  add('source.ts', 'const token = "' + fake + '"\n')
  writeFileSync(join(cwd, 'source.ts'), 'clean')
  const output = check(1)
  assert.match(output, /leak/i)
  assert.ok(!output.includes(fake))
})
for (const [file, value] of [
  ['.env.production', 'private'], ['.dev.vars', 'private'], ['match.REPLAY.bak', 'private'],
  ['game.tyr.json', '{}'], ['small.txt', '<!doctype html><script type="application/json" id="bundle">'],
  ['renamed.json', '{"players":[],"teamHealth":[],"deaths":[]}'],
  ['local.sqlite-wal', 'private'], ['.owner-key', 'private'], ['.reader-key', 'private'], ['.uploader-key', 'private'], ['.join-key', 'private'],
  ['.hosted.json', '{}'], ['Refill.sql', 'private'], ['credentials.json', '{}'], ['linked', null],
  ['disguised.png', Buffer.from([0, 3])], ['huge.txt', Buffer.alloc(5242881)]
]) test('blocks ' + file, t => {
  const { add, check } = fixture(t)
  add(file, value)
  assert.ok(check(1).includes(file))
})
test('checks history for removed files on push and CI', t => {
  const { git, add, check } = fixture(t)
  add('demo.md', 'synthetic')
  git('commit', '-qm', 'safe')
  check(0, 'ci')
  add('demo.replay', 'synthetic')
  git('commit', '-qm', 'unsafe')
  git('rm', 'demo.replay')
  git('commit', '-qm', 'remove')
  const input = 'refs/heads/main ' + git('rev-parse', 'HEAD') + ' refs/heads/main ' + '0'.repeat(40) + '\n'
  assert.match(check(1, 'push', input), /demo\.replay/)
  assert.match(check(1, 'ci'), /demo\.replay/)
})
test('blocks a historical synthetic credential after deletion', t => {
  const { git, add, check } = fixture(t)
  const fake = 'ghp_' + 'AbC9dEf0h'.repeat(4)
  add('config.ts', 'const token = "' + fake + '"\n')
  git('commit', '-qm', 'credential')
  git('rm', 'config.ts')
  git('commit', '-qm', 'remove')
  const input = 'refs/heads/main ' + git('rev-parse', 'HEAD') + ' refs/heads/main ' + '0'.repeat(40) + '\n'
  assert.match(check(1, 'push', input), /leak/i)
  assert.match(check(1, 'ci'), /leak/i)
})
