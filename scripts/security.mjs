import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { isUtf8 } from 'node:buffer'

const git = (...args) => execFileSync('git', args, { maxBuffer: 64 * 1024 * 1024 })
const privatePath = /(^|\/)(?:\.env(?!\.example$)|\.dev\.vars|\.wrangler|\.cloudflare|\.npmrc|\.netrc|\.gitleaks|id_(?:rsa|ed25519|ecdsa)|(?:replays?|demos|data|uploads|private|captures|exports|node_modules|\.venv|dist|coverage)(?:\/|$))|(?:credentials?|secrets?)[^/]*\.json$|(^|\/)\.(?:owner|reader|uploader|join)-key|(^|\/)\.hosted\.json$|(^|\/)Refill\.sql$|\.(?:replay|dem\b|sqlite|db\b|log\b|pem\b|p12\b|pfx\b|key\b|jks\b|csv\b|jsonl\b|ndjson\b|zip\b|tar\b|gz\b|7z\b|bak\b)/i
const images = { png: '89504e470d0a1a0a', jpg: 'ffd8ff', jpeg: 'ffd8ff', webp: '52494646' }
const checked = new Set()

function inspect(mode, sha, path) {
  const name = JSON.stringify(path)
  if (!/^100(644|755)$/.test(mode) || privatePath.test(path) || /[\x00-\x1F\uFFFD\\]/.test(path)) {
    throw Error('Restricted path or file type ' + name)
  }
  const key = sha + ':' + path
  if (checked.has(key)) return
  checked.add(key)
  if (Number(git('cat-file', '-s', sha)) > 5 * 1024 * 1024) throw Error('Over 5 MiB ' + name)
  const bytes = git('cat-file', 'blob', sha)
  if (!bytes.includes(0) && isUtf8(bytes)) {
    // The local decoder emits this shape. Avoid checking in renamed exports.
    const text = bytes.toString().trimStart()
    if (/\.tyr\.json$/i.test(path) || /^<!doctype html>/i.test(text) && /<script[^>]+id="bundle"/i.test(text)) throw Error("Private match report " + name)
    if (/^[{\[]/.test(text) && /"teamHealth"\s*:/.test(text)
      && /"players"\s*:/.test(text) && /"deaths"\s*:/.test(text)) {
      throw Error('Possible decoded replay ' + name)
    }
    return
  }
  const ext = path.split('.').pop().toLowerCase()
  if (Object.hasOwn(images, ext) && bytes.toString('hex', 0, 8).startsWith(images[ext])
    && (ext !== 'webp' || bytes.toString('latin1', 8, 12) === 'WEBP')) return
  throw Error('Unexpected binary ' + name)
}

function scan(...args) {
  execFileSync('gitleaks', ['git', '--redact', '--no-banner', '--ignore-gitleaks-allow', ...args],
    { stdio: ['ignore', 'inherit', 'inherit'] })
}

function history(revisions) {
  // Include files deleted before the tip, even in a multi-commit push.
  const entries = git('log', '--format=', '--raw', '-m', '--no-abbrev', '--no-renames',
    '--diff-filter=AMT', '-z', ...revisions, '--').toString().split('\0')
  for (let i = 0; i < entries.length - 1; i += 2) {
    const [, mode, , sha] = entries[i].trim().split(' ')
    inspect(mode, sha, entries[i + 1])
  }
  scan('--log-opts=' + revisions.join(' '))
}

function main(command) {
  if (command === 'staged') {
    // Read the exact index, including partial stages and forced additions.
    for (const entry of git('ls-files', '-sz').toString().split('\0').filter(Boolean)) {
      const [metadata, path] = entry.split(/\t(.*)/s)
      const [mode, sha] = metadata.split(' ')
      inspect(mode, sha, path)
    }
    scan('--pre-commit', '--staged')
  } else if (command === 'ci') {
    history(['--all'])
  } else if (command === 'push') {
    const tips = readFileSync(0, 'utf8').trim().split('\n').filter(Boolean)
      .map(line => line.split(' ')[1]).filter(sha => !/^0+$/.test(sha))
    if (tips.some(sha => !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(sha))) throw Error('Invalid push input')
    if (tips.length) history(tips)
  } else throw Error('Expected staged, push or ci')
}
try {
  main(process.argv[2])
} catch (error) {
  console.error('Security check failed.', error.message)
  process.exitCode = 1
}
