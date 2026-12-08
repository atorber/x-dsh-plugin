#!/usr/bin/env node
/**
 * Generate a DSH plugin market index (format 1) from per-plugin description files.
 *
 * Every `plugins/*.yml` file describes one plugin: its `repository` (a GitHub URL), the market
 * `category` and `labels` to file it under, and optional `title` / `description` overrides. The
 * generator resolves each repository's release tags
 * (`vX.Y.Z`, `X.Y.Z`, `<name>@X.Y.Z`) and default branch through the GitHub REST API, and
 * writes `index.json` plus, for icons above the inline threshold, `icons/<package>.<ext>`
 * next to it.
 *
 * Display fields come from the highest listed version's manifest and `locale/*.json`, mirroring
 * the reference generator in deepseek-harness (`apps/plugin-market-generator`), unless a
 * description file overrides them. `engines.dsh` is copied from the manifest or, when absent,
 * derived from the manifest's `@deepseek-ai/dsh*` peerDependencies ranges, which is what DSH
 * checks at install time.
 *
 * Only GitHub repositories whose root package.json declares `dsh.bundle` are listed. Requires
 * Node.js 18+ and the `yaml` package (`npm install`). Set GITHUB_TOKEN (or run `gh auth login`) to raise the API rate
 * limit and to collect GitHub star counts. The token is sent only as an Authorization header
 * and is never written to the output.
 *
 * Exit status: 0 when every repository was read and the index was written; 1 when some
 * repository could not be read (nothing is written, so a transient network failure never
 * produces a partial index); 2 for invalid arguments, files or configuration.
 */
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'

const DEFAULTS = {
  plugins: 'plugins',
  output: 'index.json',
  config: 'market.config.yml',
  inlineIconBytes: 16 * 1024,
  concurrency: 3,
  timeoutMs: 30_000,
  retries: 3,
}

/** Decoded payload limit of an inline `data:` icon in index format 1. */
const MAX_INLINE_ICON_BYTES = 32 * 1024
const MAX_ICON_BYTES = 256 * 1024
const MAX_TEXT_FILE_BYTES = 1024 * 1024
const ICON_TYPES = new Map([
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
])
const EXACT_SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/
const TAG_VERSION = /^(?:v|(.*@))?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)((?:-[0-9a-zA-Z.-]+)?(?:\+[0-9a-zA-Z.-]+)?)$/
const COMMIT_SHA = /^[0-9a-f]{40}$/
const WORKSPACE_RANGES = new Set(['workspace:^', 'workspace:~', 'workspace:*'])
const DSH_PEER = /^@deepseek-ai\/dsh(?:-.+)?$/
/** Fields allowed in a plugin description file. */
const SPEC_FIELDS = new Set(['repository', 'category', 'labels', 'title', 'description'])
/** Fields allowed in the index configuration file. */
const CONFIG_FIELDS = new Set(['title', 'description', 'metadata'])

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const warn = (message) => console.warn(`warning: ${message}`)
const fail = (message) => {
  console.error(`error: ${message}`)
  process.exit(2)
}
const sleep = (ms) => new Promise((resolve_) => setTimeout(resolve_, ms))

function parseArgs(argv) {
  const options = { ...DEFAULTS }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    const readValue = (flag) => {
      index += 1
      if (index >= argv.length) fail(`${flag} requires a value`)
      return argv[index]
    }
    switch (arg) {
      case '--input':
        options.plugins = readValue(arg)
        break
      case '--output':
        options.output = readValue(arg)
        break
      case '--config':
        options.config = readValue(arg)
        break
      case '--inline-icon-bytes': {
        const value = Number(readValue(arg))
        if (!Number.isInteger(value) || value < 0 || value > MAX_INLINE_ICON_BYTES) {
          fail(`--inline-icon-bytes must be an integer between 0 and ${MAX_INLINE_ICON_BYTES}`)
        }
        options.inlineIconBytes = value
        break
      }
      case '--concurrency': {
        const value = Number(readValue(arg))
        if (!Number.isInteger(value) || value < 1) fail('--concurrency must be a positive integer')
        options.concurrency = value
        break
      }
      case '--timeout-ms': {
        const value = Number(readValue(arg))
        if (!Number.isInteger(value) || value < 1) fail('--timeout-ms must be a positive integer')
        options.timeoutMs = value
        break
      }
      case '--retries': {
        const value = Number(readValue(arg))
        if (!Number.isInteger(value) || value < 0) fail('--retries must be a non-negative integer')
        options.retries = value
        break
      }
      case '-h':
      case '--help': {
        console.log(
          [
            'Usage: node scripts/generate.mjs [options]',
            '',
            'Options:',
            `  --input <dir>              Directory of plugin description files (default: ${DEFAULTS.plugins})`,
            `  --output <file>            Index file (default: ${DEFAULTS.output})`,
            `  --config <file>            Index title, description, categories and labels (default: ${DEFAULTS.config})`,
            `  --inline-icon-bytes <n>    Icons up to n bytes are embedded as data: URLs (default: ${DEFAULTS.inlineIconBytes}, max ${MAX_INLINE_ICON_BYTES})`,
            `  --concurrency <n>          Repositories read in parallel (default: ${DEFAULTS.concurrency})`,
            `  --timeout-ms <n>           Request timeout (default: ${DEFAULTS.timeoutMs})`,
            `  --retries <n>              Retries per request on network errors, 429 and 5xx (default: ${DEFAULTS.retries})`,
          ].join('\n'),
        )
        process.exit(0)
        break
      }
      default:
        fail(`unknown argument ${arg}`)
    }
  }
  return options
}

function parseVersion(version) {
  const match = EXACT_SEMVER.exec(version)
  if (match === null) return null
  return {
    raw: version,
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] === undefined ? [] : match[4].split('.'),
  }
}

/** SemVer precedence; positive when `a` is higher than `b`. */
function compareVersions(a, b) {
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] - b[key]
  }
  const left = a.prerelease
  const right = b.prerelease
  if (left.length === 0 && right.length === 0) return 0
  if (left.length === 0) return 1
  if (right.length === 0) return -1
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const x = left[index]
    const y = right[index]
    if (x === undefined) return -1
    if (y === undefined) return 1
    const xNumeric = /^\d+$/.test(x)
    const yNumeric = /^\d+$/.test(y)
    if (xNumeric && yNumeric) {
      if (x !== y) return Number(x) - Number(y)
    } else if (xNumeric) return -1
    else if (yNumeric) return 1
    else if (x !== y) return x < y ? -1 : 1
  }
  return 0
}

async function pool(items, limit, worker) {
  const results = new Array(items.length)
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next
        next += 1
        results[index] = await worker(items[index], index)
      }
    }),
  )
  return results
}

// ---------------------------------------------------------------------------
// GitHub REST API
// ---------------------------------------------------------------------------

class GitHub {
  constructor(token, { timeoutMs, retries }) {
    this.base = process.env.GITHUB_API_URL || 'https://api.github.com'
    this.timeoutMs = timeoutMs
    this.retries = retries
    this.headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'x-dsh-plugin-index-generator',
    }
    if (token !== undefined) this.headers.Authorization = `Bearer ${token}`
  }

  /** Token from GITHUB_TOKEN, else from the gh CLI; undefined when neither is available. */
  static token() {
    const fromEnv = (process.env.GITHUB_TOKEN ?? '').trim()
    if (fromEnv !== '') return fromEnv
    try {
      const fromGh = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
      return fromGh === '' ? undefined : fromGh
    } catch {
      return undefined
    }
  }

  async get(path) {
    let lastError
    for (let attempt = 0; attempt <= this.retries; attempt += 1) {
      if (attempt > 0) await sleep(1000 * 2 ** (attempt - 1))
      try {
        const response = await fetch(this.base + path, {
          headers: this.headers,
          signal: AbortSignal.timeout(this.timeoutMs),
        })
        if (response.status === 429 || response.status >= 500) {
          lastError = new Error(`GitHub API ${response.status} for ${path}`)
          continue
        }
        if (!response.ok) {
          const body = (await response.text()).slice(0, 200)
          throw new Error(`GitHub API ${response.status} for ${path}: ${body}`)
        }
        return await response.json()
      } catch (error) {
        const retryable = error instanceof TypeError || error.name === 'AbortError'
        if (!retryable) throw error
        lastError = error
      }
    }
    throw lastError
  }

  async repo({ owner, repo }) {
    return this.get(`/repos/${owner}/${repo}`)
  }

  async tags({ owner, repo }) {
    const tags = await this.get(`/repos/${owner}/${repo}/tags?per_page=100`)
    if (tags.length === 100) warn(`${owner}/${repo} has 100 or more tags; only the first 100 are considered`)
    return tags
  }

  /** Commit a ref resolves to, with its committer time in Unix seconds. */
  async commit({ owner, repo }, ref) {
    const commit = await this.get(`/repos/${owner}/${repo}/commits/${encodeURIComponent(ref)}`)
    return { sha: commit.sha, timestamp: Date.parse(commit.commit.committer.date) / 1000 }
  }

  /** Decoded bytes of a text file at `ref`, or null when it does not exist. */
  async file(source, ref, path) {
    const encoded = path.split('/').map(encodeURIComponent).join('/')
    const info = await this.get(`/repos/${source.owner}/${source.repo}/contents/${encoded}?ref=${ref}`)
    if (info.type !== 'file' || info.encoding !== 'base64') {
      throw new Error(`${path} at ${ref} is not a base64 file (size ${info.size})`)
    }
    if (info.size > MAX_TEXT_FILE_BYTES) throw new Error(`${path} at ${ref} exceeds ${MAX_TEXT_FILE_BYTES} bytes`)
    return { bytes: Buffer.from(info.content, 'base64'), size: info.size }
  }
}

// ---------------------------------------------------------------------------
// Sources and configuration
// ---------------------------------------------------------------------------

function parseSource(line) {
  let url
  try {
    url = new URL(line)
  } catch {
    fail(`not a URL: ${line}`)
  }
  const host = (process.env.GITHUB_SERVER_URL || 'https://github.com').replace(/^https?:\/\//, '')
  if (url.protocol !== 'https:' || url.host !== host) fail(`only ${host} https URLs are supported: ${line}`)
  if (url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '') {
    fail(`URL must not contain credentials, query or fragment: ${line}`)
  }
  const segments = url.pathname.split('/').filter(Boolean)
  if (segments.length !== 2) fail(`expected https://${host}/<owner>/<repo>: ${line}`)
  const repo = segments[1].replace(/\.git$/, '')
  return {
    line,
    owner: segments[0],
    repo,
    web: `https://${host}/${segments[0]}/${repo}`,
  }
}

/** LocalizedText override: a non-empty string, or an object of non-empty strings that has `en`. */
function localizedOverride(value, label) {
  const isText = (item) => typeof item === 'string' && item.trim() !== ''
  if (isText(value)) return value
  if (isObject(value) && isText(value.en) && Object.values(value).every(isText)) return value
  fail(`${label} must be a non-empty string or an object of non-empty strings with an "en" entry`)
}

/** One parsed plugin description file. */
function parseSpec(path, document) {
  if (!isObject(document)) fail(`${path} must be a YAML mapping`)
  const unknown = Object.keys(document).filter((key) => !SPEC_FIELDS.has(key))
  if (unknown.length > 0) fail(`${path}: unknown field(s) ${unknown.map((key) => JSON.stringify(key)).join(', ')}`)
  if (typeof document.repository !== 'string' || document.repository.trim() === '') {
    fail(`${path}: "repository" must be the plugin's https://github.com/<owner>/<repo> URL`)
  }
  const category = document.category
  if (category !== undefined && (typeof category !== 'string' || category.trim() === '')) {
    fail(`${path}: "category" must be a non-empty string`)
  }
  const labels = document.labels
  if (labels !== undefined && (!Array.isArray(labels) || labels.some((label) => typeof label !== 'string' || label.trim() === ''))) {
    fail(`${path}: "labels" must be a list of non-empty strings`)
  }
  return {
    file: path,
    ...parseSource(document.repository.trim()),
    category,
    labels: labels === undefined ? undefined : [...new Set(labels)],
    title: document.title === undefined ? undefined : localizedOverride(document.title, `${path}: "title"`),
    description: document.description === undefined ? undefined : localizedOverride(document.description, `${path}: "description"`),
  }
}

/** Every plugin description file in `dir`, in file-name order. */
async function loadSpecs(dir) {
  let entries
  try {
    entries = await readdir(dir)
  } catch (error) {
    if (error.code === 'ENOENT') fail(`${dir} does not exist; it must hold one YAML file per plugin`)
    throw error
  }
  const files = entries.filter((entry) => /\.ya?ml$/.test(entry)).sort()
  if (files.length === 0) fail(`${dir} holds no .yml or .yaml plugin files`)
  const specs = []
  const seen = new Map()
  for (const file of files) {
    const path = join(dir, file)
    let document
    try {
      document = parseYaml(await readFile(path, 'utf8'))
    } catch (error) {
      fail(`${path}: ${error.message}`)
    }
    const spec = parseSpec(path, document)
    const other = seen.get(spec.web)
    if (other !== undefined) fail(`${path} and ${other} describe the same repository ${spec.web}`)
    seen.set(spec.web, path)
    specs.push(spec)
  }
  return specs
}

async function loadConfig(path) {
  let text
  try {
    text = await readFile(path, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
  let config
  try {
    config = parseYaml(text)
  } catch (error) {
    fail(`${path}: ${error.message}`)
  }
  if (!isObject(config)) fail(`${path} must be a YAML mapping`)
  const unknown = Object.keys(config).filter((key) => !CONFIG_FIELDS.has(key))
  if (unknown.length > 0) fail(`${path}: unknown field(s) ${unknown.map((key) => JSON.stringify(key)).join(', ')}`)
  return config
}

// ---------------------------------------------------------------------------
// Manifest interpretation
// ---------------------------------------------------------------------------

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Whether a manifest is a published bundle: `dsh.bundle` with file patch paths and not private. */
function isBundle(manifest) {
  if (manifest.private === true || !isObject(manifest.dsh) || !isObject(manifest.dsh.bundle)) return false
  const patch = manifest.dsh.bundle.patch
  const patches = typeof patch === 'string' ? [patch] : Array.isArray(patch) ? patch : []
  return patches.length > 0 && patches.every((item) => typeof item === 'string' && item.trim() !== '')
}

/**
 * `engines.dsh` of a version: the manifest range, else the conjunction of its
 * `@deepseek-ai/dsh*` peer ranges, which DSH checks when the manifest declares none.
 * Returns undefined when nothing restricts the runtime; null when the version can never install.
 */
function enginesOf(manifest, label) {
  if (isObject(manifest.engines) && manifest.engines.dsh !== undefined) {
    const range = manifest.engines.dsh
    if (typeof range !== 'string' || range.trim() === '' || range.includes('workspace:')) {
      warn(`${label}: invalid engines.dsh ${JSON.stringify(range)}; version skipped`)
      return null
    }
    return range.trim()
  }
  if (!isObject(manifest.peerDependencies)) return undefined
  const ranges = []
  for (const [name, range] of Object.entries(manifest.peerDependencies)) {
    if (!DSH_PEER.test(name)) continue
    if (typeof range !== 'string' || range.trim() === '' || (range.includes('workspace:') && !WORKSPACE_RANGES.has(range))) {
      warn(`${label}: unmet peer ${name}@${JSON.stringify(range)}; version skipped`)
      return null
    }
    if (WORKSPACE_RANGES.has(range) || range.trim() === '*') continue
    if (!ranges.includes(range.trim())) ranges.push(range.trim())
  }
  return ranges.length === 0 ? undefined : ranges.join(' ')
}

/** Web page of the manifest `repository` field, or undefined when it names no https/http page. */
function repositoryOf(manifest, fallbackWeb) {
  const repository = manifest.repository
  let url
  let directory
  if (typeof repository === 'string') url = repository
  else if (isObject(repository)) {
    url = repository.url
    if (typeof repository.directory === 'string' && repository.directory.trim() !== '') directory = repository.directory.trim()
  }
  if (url === undefined) return { url: fallbackWeb }
  if (typeof url !== 'string') {
    warn(`repository.url must be a string; using ${fallbackWeb}`)
    return { url: fallbackWeb }
  }
  const shorthand = /^github:([^/]+)\/([^/]+)$/.exec(url)
  if (shorthand !== null) url = `https://github.com/${shorthand[1]}/${shorthand[2]}`
  else url = url.replace(/^git\+/, '').replace(/^ssh:\/\/git@/, 'https://').replace(/\.git\/?$/, '')
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('not http(s)')
    parsed.username = ''
    parsed.password = ''
    parsed.search = ''
    parsed.hash = ''
    return { url: parsed.href.replace(/\/$/, ''), ...(directory === undefined ? {} : { directory }) }
  } catch {
    warn(`repository ${JSON.stringify(manifest.repository)} names no web page; using ${fallbackWeb}`)
    return { url: fallbackWeb }
  }
}

function authorOf(manifest) {
  const author = manifest.author
  if (typeof author === 'string') return author.replace(/<[^>]*>/g, '').replace(/\([^)]*\)/g, '').trim()
  if (isObject(author) && typeof author.name === 'string') return author.name.trim()
  return undefined
}

/** Path a package `exports` entry points at, resolving a `*` template with `name`. */
function exportedPath(manifest, key, name) {
  const exports = manifest.exports
  if (!isObject(exports)) return undefined
  const pick = (entry) => {
    if (typeof entry === 'string') return entry
    if (!isObject(entry)) return undefined
    for (const condition of ['import', 'node', 'default']) {
      if (entry[condition] !== undefined) return pick(entry[condition])
    }
    return undefined
  }
  const entry = pick(exports[key])
  return typeof entry === 'string' ? entry.replaceAll('*', name) : undefined
}

async function jsonAt(github, source, ref, path) {
  try {
    const { bytes } = await github.file(source, ref, path)
    return JSON.parse(bytes.toString('utf8'))
  } catch (error) {
    if (/GitHub API 404/.test(error.message)) return undefined
    throw error
  }
}

/** `meta.title` / `meta.description` of one locale file; malformed files are reported and ignored. */
async function localeMeta(github, source, ref, manifest, language) {
  const template = exportedPath(manifest, './locale/*.json', language)
  const path = template === undefined ? `./locale/${language}.json` : template
  try {
    const locale = await jsonAt(github, source, ref, path)
    if (locale === undefined) return undefined
    const meta = isObject(locale.meta) ? locale.meta : {}
    const text = (key) => (typeof meta[key] === 'string' && meta[key].trim() !== '' ? meta[key] : undefined)
    return { title: text('title'), description: text('description') }
  } catch (error) {
    if (error instanceof SyntaxError) {
      warn(`${source.web} ${path} at ${ref.slice(0, 12)} is not valid JSON; ignored`)
      return undefined
    }
    throw error
  }
}

/** LocalizedText: a plain string, or `{ en, zh }` when a Chinese translation exists. */
function localized(english, chinese) {
  if (english === undefined) return undefined
  return chinese === undefined ? english : { en: english, zh: chinese }
}

/**
 * Inline `data:` URL for the package icon when it fits, otherwise a file written beside the
 * index and referenced relatively. Returns undefined when the package has no usable icon.
 */
async function iconOf(github, source, ref, manifest, { inlineIconBytes, iconsDir, name }) {
  const declared = typeof manifest.icon === 'string' ? manifest.icon : exportedPath(manifest, './icon', '')
  if (typeof declared !== 'string') return undefined
  const path = declared.replace(/^\.\//, '')
  const type = ICON_TYPES.get(extname(path).toLowerCase())
  if (type === undefined) {
    warn(`${name}: icon ${path} is not SVG, PNG, JPEG or WebP; omitted`)
    return undefined
  }
  let file
  try {
    file = await github.file(source, ref, path)
  } catch (error) {
    warn(`${name}: icon ${path} at ${ref.slice(0, 12)} unreadable (${error.message}); omitted`)
    return undefined
  }
  if (file.size > MAX_ICON_BYTES) {
    warn(`${name}: icon ${path} exceeds ${MAX_ICON_BYTES} bytes; omitted`)
    return undefined
  }
  if (file.size <= inlineIconBytes) return `data:${type};base64,${file.bytes.toString('base64')}`
  const safe = name.replace(/^@/, '').replace(/[\/\s]/g, '-')
  const fileName = `${safe}${extname(path).toLowerCase()}`
  await mkdir(iconsDir, { recursive: true })
  await writeFile(join(iconsDir, fileName), file.bytes)
  return `icons/${fileName}`
}

// ---------------------------------------------------------------------------
// Repository collection
// ---------------------------------------------------------------------------

/**
 * Every listable version of the root bundle in one repository.
 * A release tag lists a version when the tagged commit's manifest has the tag's version; the
 * default branch lists its current version unless a tag already lists it.
 */
async function collectRepository(github, source, options) {
  const repository = await github.repo(source)
  const target = { owner: source.owner, repo: source.repo }
  const head = await github.commit(target, repository.default_branch)
  const headManifest = await jsonAt(github, target, head.sha, 'package.json')
  if (headManifest === undefined) throw new Error(`${source.web} has no package.json on ${repository.default_branch}`)
  if (!isBundle(headManifest)) {
    throw new Error(`${source.web}: root package.json on ${repository.default_branch} is not a published bundle (needs dsh.bundle and no "private": true)`)
  }
  const name = headManifest.name
  if (typeof name !== 'string' || name === '') throw new Error(`${source.web}: package.json has no name`)

  // Tag name -> candidate version, filtered by the tag rules that apply to this package.
  const tagVersions = new Map()
  for (const tag of await github.tags(target)) {
    const match = TAG_VERSION.exec(tag.name)
    if (match === null) continue
    if (match[1] !== undefined && match[1] !== `${name}@`) continue
    tagVersions.set(tag.name, `${match[2]}.${match[3]}.${match[4]}${match[5]}`)
  }

  const candidates = []
  for (const [tag, version] of tagVersions) {
    const commit = await github.commit(target, tag)
    candidates.push({ version, priority: tag.includes('@') ? 0 : 1, ...commit, tagged: true })
  }
  candidates.push({ version: headManifest.version, priority: 2, ...head, tagged: false })

  const manifests = new Map()
  const manifestAt = async (sha) => {
    if (!manifests.has(sha)) manifests.set(sha, await jsonAt(github, target, sha, 'package.json'))
    return manifests.get(sha)
  }

  const versions = []
  const listed = new Map()
  const warnings = []
  for (const candidate of candidates.sort((a, b) => a.priority - b.priority || a.timestamp - b.timestamp)) {
    const parsed = parseVersion(candidate.version)
    if (parsed === null) {
      if (!candidate.tagged) warnings.push(`${name}@${candidate.version} on ${repository.default_branch} is not an exact SemVer version`)
      continue
    }
    // `<name>@` tags win over plain tags for the same version, then the earlier commit; the
    // default branch loses to any tag of its version. Candidates are sorted in that order, so
    // the first one that passes the manifest checks is kept.
    if (listed.has(candidate.version)) continue
    const manifest = await manifestAt(candidate.sha)
    if (manifest === undefined || manifest.name !== name || !isBundle(manifest)) {
      warnings.push(`${name}@${candidate.version} at ${candidate.sha.slice(0, 12)} is not a published bundle manifest; skipped`)
      continue
    }
    if (manifest.version !== candidate.version) {
      if (candidate.tagged) warnings.push(`tag for ${name}@${candidate.version} carries manifest version ${manifest.version}; skipped`)
      continue
    }
    const engines = enginesOf(manifest, `${name}@${candidate.version}`)
    if (engines === null) continue
    const entry = {
      version: candidate.version,
      publishTimestamp: Math.floor(candidate.timestamp),
      source: { type: 'git', url: source.web, commit: candidate.sha },
      ...(engines === undefined ? {} : { engines: { dsh: engines } }),
    }
    listed.set(candidate.version, entry)
    versions.push(entry)
  }

  if (versions.length === 0) throw new Error(`${source.web}: no listable version of ${name}`)
  versions.sort((a, b) => compareVersions(parseVersion(b.version), parseVersion(a.version)))

  const highest = versions[0]
  const manifest = await manifestAt(highest.source.commit)
  const english = await localeMeta(github, target, highest.source.commit, manifest, 'en')
  const chinese = await localeMeta(github, target, highest.source.commit, manifest, 'zh')
  const icon = await iconOf(github, target, highest.source.commit, manifest, {
    ...options,
    name,
  })
  const keywords = Array.isArray(manifest.keywords) && manifest.keywords.every((item) => typeof item === 'string') ? manifest.keywords : undefined
  if (manifest.keywords !== undefined && keywords === undefined) warn(`${name}: keywords is not an array of strings; omitted`)

  const homepage =
    typeof manifest.homepage === 'string' && /^https?:\/\/\S+$/.test(manifest.homepage) ? manifest.homepage : undefined
  const author = authorOf(manifest)
  const repositoryInfo = repositoryOf(manifest, source.web)
  const sortKeys = typeof repository.stargazers_count === 'number' ? { github_stars: repository.stargazers_count } : {}
  const title = localized(english?.title ?? name, chinese?.title)
  const description = localized(english?.description ?? manifest.description, chinese?.description)

  const plugin = {
    name,
    ...(title === undefined ? {} : { title }),
    ...(description === undefined ? {} : { description }),
    ...(icon === undefined ? {} : { icon }),
    ...(author === undefined ? {} : { author }),
    ...(homepage === undefined ? {} : { homepage }),
    repository: repositoryInfo,
    ...(keywords === undefined && Object.keys(sortKeys).length === 0
      ? {}
      : { metadata: { ...(keywords === undefined ? {} : { keywords }), ...sortKeys } }),
    versions,
  }
  return { plugin, warnings }
}

// ---------------------------------------------------------------------------
// Index assembly
// ---------------------------------------------------------------------------

/** Apply a description file: file the plugin under its category and labels, override display text. */
function applySpec(plugin, spec, config) {
  const metadata = isObject(config.metadata) ? config.metadata : {}
  const declared = new Set(Object.keys(metadata.categories ?? {}))
  const declaredLabels = new Set(Object.keys(metadata.labels ?? {}))
  if (spec.category !== undefined && !declared.has(spec.category)) {
    fail(`${spec.file}: category ${spec.category} is not declared under metadata.categories`)
  }
  if (spec.labels !== undefined && spec.labels.some((label) => !declaredLabels.has(label))) {
    fail(`${spec.file}: every label must be declared under metadata.labels`)
  }
  const mergedMetadata = {
    ...plugin.metadata,
    ...(spec.category === undefined ? {} : { category: spec.category }),
    ...(spec.labels === undefined ? {} : { labels: spec.labels }),
  }
  return {
    ...plugin,
    ...(spec.title === undefined ? {} : { title: spec.title }),
    ...(spec.description === undefined ? {} : { description: spec.description }),
    ...(Object.keys(mergedMetadata).length === 0 ? {} : { metadata: mergedMetadata }),
  }
}

function selfCheck(index) {
  if (index.plugins.some((plugin) => new Set(plugin.versions.map((version) => version.version)).size !== plugin.versions.length)) {
    fail('internal error: duplicate version within a plugin')
  }
  for (const plugin of index.plugins) {
    for (const version of plugin.versions) {
      if (parseVersion(version.version) === null) fail(`internal error: ${plugin.name} version ${version.version} is not exact SemVer`)
      if (!COMMIT_SHA.test(version.source.commit)) fail(`internal error: ${plugin.name}@${version.version} commit is not a 40-hex SHA`)
      if (!Number.isInteger(version.publishTimestamp) || version.publishTimestamp < 0) fail(`internal error: ${plugin.name}@${version.version} has no publishTimestamp`)
    }
    if (typeof plugin.icon === 'string' && plugin.icon.startsWith('data:')) {
      const decoded = Buffer.from(plugin.icon.slice(plugin.icon.indexOf(',') + 1), 'base64')
      if (decoded.length > MAX_INLINE_ICON_BYTES) fail(`internal error: ${plugin.name} inline icon exceeds ${MAX_INLINE_ICON_BYTES} bytes`)
    }
  }
  const names = new Set()
  for (const plugin of index.plugins) {
    if (names.has(plugin.name)) fail(`internal error: duplicate plugin ${plugin.name}`)
    names.add(plugin.name)
  }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const pluginsPath = resolve(options.plugins)
  const outputPath = resolve(options.output)
  const configPath = resolve(options.config)
  const config = await loadConfig(configPath)
  const specs = await loadSpecs(pluginsPath)
  const sources = specs.map((spec) => ({ owner: spec.owner, repo: spec.repo, web: spec.web }))

  const token = GitHub.token()
  if (token === undefined) {
    warn('no GITHUB_TOKEN or gh login; unauthenticated GitHub API requests are limited to 60 per hour and star counts are skipped')
  }
  const github = new GitHub(token, options)
  console.log(`reading ${sources.length} plugin(s) from ${options.plugins}`)

  const results = await pool(sources, options.concurrency, async (source) => {
    try {
      return { source, ...(await collectRepository(github, source, { ...options, iconsDir: join(dirname(outputPath), 'icons') })) }
    } catch (error) {
      return { source, error }
    }
  })

  const metadata = isObject(config.metadata) ? config.metadata : {}
  const plugins = []
  for (const [index, result] of results.entries()) {
    if (result.error !== undefined) {
      warn(`${result.source.web}: ${result.error.message}`)
      continue
    }
    for (const warning of result.warnings) warn(`${result.source.web}: ${warning}`)
    if (plugins.some((plugin) => plugin.name === result.plugin.name)) {
      warn(`${result.source.web}: ${result.plugin.name} is already listed; duplicate skipped`)
      continue
    }
    plugins.push(applySpec(result.plugin, specs[index], config))
  }
  const failed = results.filter((result) => result.error !== undefined)
  if (failed.length > 0) {
    console.error(`error: ${failed.length} repository(ies) could not be read: ${failed.map((result) => result.source.web).join(', ')}; ${options.output} left untouched`)
    process.exit(1)
  }
  if (plugins.length === 0) fail('no plugin could be listed')

  const hasStars = plugins.some((plugin) => plugin.metadata?.github_stars !== undefined)
  const rootMetadata = {
    ...(isObject(metadata.categories) ? { categories: metadata.categories } : {}),
    ...(isObject(metadata.labels) ? { labels: metadata.labels } : {}),
    ...(hasStars
      ? {
          sortKeys: {
            github_stars: { title: { en: 'GitHub stars', zh: 'GitHub star 数' }, order: 'desc' },
            ...(isObject(metadata.sortKeys) ? metadata.sortKeys : {}),
          },
        }
      : {}),
  }

  const index = {
    format: 1,
    title: config.title ?? { en: 'DSH plugin index', zh: 'DSH 插件索引' },
    ...(config.description === undefined ? {} : { description: config.description }),
    ...(Object.keys(rootMetadata).length === 0 ? {} : { metadata: rootMetadata }),
    plugins,
  }
  selfCheck(index)

  // Drop icon files the new index no longer references.
  const iconsDir = join(dirname(outputPath), 'icons')
  const referenced = new Set(plugins.map((plugin) => plugin.icon).filter((icon) => typeof icon === 'string' && icon.startsWith('icons/')))
  try {
    for (const entry of await readdir(iconsDir)) {
      if (!referenced.has(`icons/${entry}`)) await rm(join(iconsDir, entry), { force: true })
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  const text = `${JSON.stringify(index, null, 2)}\n`
  let previous
  try {
    previous = await readFile(outputPath, 'utf8')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  if (previous === text) {
    console.log(`${options.output} unchanged (${plugins.length} plugins)`)
  } else {
    await writeFile(outputPath, text)
    console.log(`wrote ${options.output} (${plugins.length} plugins, ${plugins.reduce((sum, plugin) => sum + plugin.versions.length, 0)} versions)`)
  }
  for (const plugin of plugins) {
    const versions = plugin.versions.map((version) => version.version).join(', ')
    console.log(`  ${plugin.name}: ${versions}`)
  }
}

main().catch((error) => {
  console.error(`error: ${error.stack ?? error.message}`)
  process.exit(1)
})
