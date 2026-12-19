#!/usr/bin/env node
/**
 * Generate a DSH plugin market index (format 1) from per-plugin description files.
 *
 * Every `plugins/*.yml` file describes one plugin: its `repository` (a GitHub URL), the market
 * `category` and `labels` to file it under, optional `title` / `description` overrides, and where
 * its versions come from. Without `npm`, the repository itself is the source: the generator
 * resolves its release tags (`vX.Y.Z`, `X.Y.Z`, `<name>@X.Y.Z`) and default branch through the
 * GitHub REST API, optionally under a `path` for a package inside a monorepo, and lists every
 * tagged commit as a Git source. With `npm: <package>`, versions come from the npm registry and
 * every listed version is an npm source; the repository then only supplies star counts, locale
 * titles and the icon. Icons are inline `data:` URLs up to `--inline-icon-bytes`, otherwise
 * absolute raw.githubusercontent.com URLs pinned to a commit, so the same `index.json` is valid
 * both as an HTTPS index and as a Git index.
 *
 * Display fields come from the highest listed version's manifest and `locale/*.json`, mirroring
 * the reference generator in deepseek-harness (`apps/plugin-market-generator`), unless a
 * description file overrides them. `engines.dsh` is copied from the manifest or, when absent,
 * derived from the manifest's `@deepseek-ai/dsh*` peerDependencies ranges, which is what DSH
 * checks at install time.
 *
 * Only GitHub repositories whose package.json (the root, or the one under `path`) declares
 * `dsh.bundle` are listed, and only npm versions that are published, not deprecated and declare
 * `dsh.bundle`. Requires Node.js 18+ and the `yaml` package (`npm install`). Set GITHUB_TOKEN (or
 * run `gh auth login`) to raise the API rate limit and to collect GitHub star counts. The token is
 * sent only as an Authorization header and is never written to the output. The npm registry is
 * `--registry`, defaulting to https://registry.npmjs.org so that local and CI builds agree.
 *
 * Exit status: 0 when every plugin was read and the index was written; 1 when some plugin could
 * not be read (nothing is written, so a transient network failure never
 * produces a partial index); 2 for invalid arguments, files or configuration.
 */
import { execFileSync } from 'node:child_process'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse as parseYaml } from 'yaml'

/** Decoded payload limit of an inline `data:` icon in index format 1. */
const MAX_INLINE_ICON_BYTES = 32 * 1024

const DEFAULTS = {
  plugins: 'plugins',
  output: 'index.json',
  config: 'market.config.yml',
  /** Icons up to this many bytes are embedded; the format allows at most MAX_INLINE_ICON_BYTES. */
  inlineIconBytes: MAX_INLINE_ICON_BYTES,
  concurrency: 3,
  timeoutMs: 30_000,
  retries: 3,
  /** npm registry for `npm` plugins. */
  registry: 'https://registry.npmjs.org',
}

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
/** npm package name: unscoped, or `@scope/name`; never a path or a spec with a version. */
const NPM_NAME = /^(?:@[^/\s]+\/)?[^/\s@]+$/
/** Fields allowed in a plugin description file. */
const SPEC_FIELDS = new Set(['repository', 'npm', 'path', 'maxVersions', 'category', 'labels', 'title', 'description'])
/** Fields allowed in the index configuration file. */
const CONFIG_FIELDS = new Set(['title', 'description', 'maxVersions', 'metadata'])

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const warn = (message) => console.warn(`warning: ${message}`)
const fail = (message) => {
  console.error(`error: ${message}`)
  process.exit(2)
}
const sleep = (ms) => new Promise((resolve_) => setTimeout(resolve_, ms))

/**
 * JSON body of a GET request, retried with exponential backoff on network errors, 429 and 5xx.
 * Other statuses fail with the status, URL and the start of the body.
 */
async function fetchJson(url, { headers, timeoutMs, retries }) {
  let lastError
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (attempt > 0) await sleep(1000 * 2 ** (attempt - 1))
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) })
      if (response.status === 429 || response.status >= 500) {
        lastError = new Error(`${response.status} for ${url}`)
        continue
      }
      if (!response.ok) {
        const body = (await response.text()).slice(0, 200)
        throw new Error(`${response.status} for ${url}: ${body}`)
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
      case '--registry': {
        const value = readValue(arg)
        let parsed
        try {
          parsed = new URL(value)
        } catch {
          fail(`--registry must be an http(s) URL: ${value}`)
        }
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') fail(`--registry must be an http(s) URL: ${value}`)
        options.registry = parsed.href.replace(/\/$/, '')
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
            `  --registry <url>           npm registry for plugins declared with "npm" (default: ${DEFAULTS.registry()})`,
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
    return fetchJson(`${this.base}${path}`, { headers: this.headers, timeoutMs: this.timeoutMs, retries: this.retries })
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

/** Whether `value` names a directory inside a repository, such as `packages/bar`: relative, POSIX, no `.` or `..` segment. */
function isPackagePath(value) {
  const segments = value.split('/')
  return segments.every((segment) => segment !== '' && segment !== '.' && segment !== '..')
}

/** One parsed plugin description file. */
function parseSpec(path, document) {
  if (!isObject(document)) fail(`${path} must be a YAML mapping`)
  const unknown = Object.keys(document).filter((key) => !SPEC_FIELDS.has(key))
  if (unknown.length > 0) fail(`${path}: unknown field(s) ${unknown.map((key) => JSON.stringify(key)).join(', ')}`)
  if (typeof document.repository !== 'string' || document.repository.trim() === '') {
    fail(`${path}: "repository" must be the plugin's https://github.com/<owner>/<repo> URL`)
  }
  const npm = document.npm
  if (npm !== undefined && (typeof npm !== 'string' || !NPM_NAME.test(npm.trim()))) {
    fail(`${path}: "npm" must be the npm package name, such as dshmarket or @scope/name`)
  }
  const packagePath = document.path
  if (packagePath !== undefined && (typeof packagePath !== 'string' || !isPackagePath(packagePath.trim()))) {
    fail(`${path}: "path" must be the package directory inside the repository, such as packages/bar`)
  }
  if (npm !== undefined && packagePath !== undefined) fail(`${path}: "npm" and "path" exclude each other`)
  const maxVersions = document.maxVersions
  if (maxVersions !== undefined && (!Number.isInteger(maxVersions) || maxVersions < 1)) {
    fail(`${path}: "maxVersions" must be a positive integer`)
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
    npm: npm === undefined ? undefined : npm.trim(),
    packagePath: packagePath === undefined ? undefined : packagePath.trim(),
    maxVersions,
    category,
    labels: labels === undefined ? undefined : [...new Set(labels)],
    title: document.title === undefined ? undefined : localizedOverride(document.title, `${path}: "title"`),
    description: document.description === undefined ? undefined : localizedOverride(document.description, `${path}: "description"`),
  }
}

/** What makes two description files describe the same plugin: the npm package, or the repository directory read as Git sources. */
function specKey(spec) {
  return spec.npm === undefined ? `${spec.web}#${spec.packagePath ?? ''}` : `npm:${spec.npm}`
}

/** How a description file is named in messages: the npm package at its repository, or the repository (directory). */
function specLabel(spec) {
  if (spec.npm !== undefined) return `${spec.npm} at ${spec.web}`
  return spec.packagePath === undefined ? spec.web : `${spec.web} (${spec.packagePath})`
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
    const key = specKey(spec)
    const other = seen.get(key)
    if (other !== undefined) fail(`${path} and ${other} describe the same plugin: ${specLabel(spec)}`)
    seen.set(key, path)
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
  if (config.maxVersions !== undefined && (!Number.isInteger(config.maxVersions) || config.maxVersions < 1)) {
    fail(`${path}: "maxVersions" must be a positive integer`)
  }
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

/** Package directory the manifest's `repository` field declares inside its repository, if any. */
function repositoryDirectory(manifest) {
  const repository = manifest.repository
  if (!isObject(repository) || typeof repository.directory !== 'string' || repository.directory.trim() === '') return undefined
  const directory = repository.directory.trim()
  // The index format accepts only plain relative directories. npm allows "." for a package at the
  // repository root, which is no directory at all; anything else outside the format is dropped with a warning.
  if (directory === '.') return undefined
  if (directory.split('/').some((segment) => segment === '.' || segment === '..' || !/^[A-Za-z0-9._@+-]+$/.test(segment))) {
    warn(`repository.directory ${JSON.stringify(directory)} is not a relative directory the index format accepts; omitted`)
    return undefined
  }
  return directory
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
    if (/\b404 for /.test(error.message)) return undefined
    throw error
  }
}

/** `meta.title` / `meta.description` of one locale file; malformed files are reported and ignored. */
async function localeMeta(github, source, ref, manifest, language, base = '') {
  const template = exportedPath(manifest, './locale/*.json', language)
  const path = `${base}${(template === undefined ? `./locale/${language}.json` : template).replace(/^\.\//, '')}`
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
 * Inline `data:` URL for the package icon when it fits, otherwise its raw GitHub URL at `ref`.
 * Returns undefined when the package has no usable icon.
 */
async function iconOf(github, source, ref, manifest, { inlineIconBytes, name, base = '' }) {
  const declared = typeof manifest.icon === 'string' ? manifest.icon : exportedPath(manifest, './icon', '')
  if (typeof declared !== 'string') return undefined
  const path = `${base}${declared.replace(/^\.\//, '')}`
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
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  return `https://raw.githubusercontent.com/${source.owner}/${source.repo}/${ref}/${encoded}`
}

// ---------------------------------------------------------------------------
// Repository collection
// ---------------------------------------------------------------------------

/**
 * Every listable version of the bundle in one repository (its root, or the directory `path`).
 * A release tag lists a version when the tagged commit's manifest has the tag's version; the
 * default branch lists its current version unless a tag already lists it.
 */
async function collectRepository(github, source, options) {
  const repository = await github.repo(source)
  const target = { owner: source.owner, repo: source.repo }
  const head = await github.commit(target, repository.default_branch)
  const base = source.packagePath === undefined ? '' : `${source.packagePath}/`
  const label = specLabel(source)
  const headManifest = await jsonAt(github, target, head.sha, `${base}package.json`)
  if (headManifest === undefined) throw new Error(`${label} has no ${base}package.json on ${repository.default_branch}`)
  if (!isBundle(headManifest)) {
    throw new Error(`${label}: ${base}package.json on ${repository.default_branch} is not a published bundle (needs dsh.bundle and no "private": true)`)
  }
  const name = headManifest.name
  if (typeof name !== 'string' || name === '') throw new Error(`${label}: package.json has no name`)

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
    if (!manifests.has(sha)) manifests.set(sha, await jsonAt(github, target, sha, `${base}package.json`))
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
      source: { type: 'git', url: source.web, commit: candidate.sha, ...(source.packagePath === undefined ? {} : { path: source.packagePath }) },
      ...(engines === undefined ? {} : { engines: { dsh: engines } }),
    }
    listed.set(candidate.version, entry)
    versions.push(entry)
  }

  if (versions.length === 0) throw new Error(`${label}: no listable version of ${name}`)
  versions.sort((a, b) => compareVersions(parseVersion(b.version), parseVersion(a.version)))

  const highest = versions[0]
  const manifest = await manifestAt(highest.source.commit)
  const english = await localeMeta(github, target, highest.source.commit, manifest, 'en', base)
  const chinese = await localeMeta(github, target, highest.source.commit, manifest, 'zh', base)
  const icon = await iconOf(github, target, highest.source.commit, manifest, {
    ...options,
    name,
    base,
  })
  const sortKeys = typeof repository.stargazers_count === 'number' ? { github_stars: repository.stargazers_count } : undefined
  const plugin = pluginRecord({
    name,
    versions,
    manifest,
    web: source.web,
    directory: repositoryDirectory(manifest) ?? source.packagePath,
    english,
    chinese,
    icon,
    sortKeys,
  })
  return { plugin, warnings }
}

/**
 * Every listable version of one npm package: published, not deprecated and a bundle. Display
 * fields come from the highest version's registry manifest; locale titles and the icon are read
 * from the GitHub repository at the commit the package was published from (`gitHead`), or else at
 * that version's release tag. GitHub is optional here: when it cannot be read, the star count,
 * locale titles and the icon are omitted with a warning instead of failing the index.
 */
async function collectNpm(github, spec, options) {
  const name = spec.npm
  const source = { owner: spec.owner, repo: spec.repo }
  const packument = await fetchJson(`${options.registry}/${name.replace('/', '%2F')}`, {
    headers: { Accept: 'application/json' },
    timeoutMs: options.timeoutMs,
    retries: options.retries,
  })
  if (!isObject(packument) || !isObject(packument.versions)) {
    throw new Error(`${name}: ${options.registry} returned no version list`)
  }

  const skipped = { 'without dsh.bundle': 0, deprecated: 0, 'with an inexact version': 0, 'without a publish time': 0, 'with unusable engines': 0 }
  const versions = []
  for (const [key, manifest] of Object.entries(packument.versions)) {
    if (!isBundle(manifest)) {
      skipped['without dsh.bundle'] += 1
      continue
    }
    if (manifest.deprecated !== undefined) {
      skipped.deprecated += 1
      continue
    }
    if (parseVersion(key) === null || manifest.version !== key) {
      skipped['with an inexact version'] += 1
      continue
    }
    const published = Date.parse(isObject(packument.time) ? (packument.time[key] ?? '') : '')
    if (Number.isNaN(published)) {
      skipped['without a publish time'] += 1
      continue
    }
    const engines = enginesOf(manifest, `${name}@${key}`)
    if (engines === null) {
      skipped['with unusable engines'] += 1
      continue
    }
    versions.push({
      version: key,
      publishTimestamp: Math.floor(published / 1000),
      source: { type: 'npm' },
      ...(engines === undefined ? {} : { engines: { dsh: engines } }),
    })
  }
  if (versions.length === 0) throw new Error(`${name}: no published version is a bundle`)
  versions.sort((a, b) => compareVersions(parseVersion(b.version), parseVersion(a.version)))

  const warnings = []
  for (const [reason, count] of Object.entries(skipped)) {
    if (count > 0) warnings.push(`${count} version(s) skipped: ${reason}`)
  }

  const highest = versions[0]
  const manifest = packument.versions[highest.version]
  let english
  let chinese
  let icon
  let sortKeys
  try {
    const repository = await github.repo(source)
    if (typeof repository.stargazers_count === 'number') sortKeys = { github_stars: repository.stargazers_count }
    const directory = repositoryDirectory(manifest)
    const base = directory === undefined ? '' : `${directory}/`
    let ref
    try {
      ref = await publishedCommit(github, source, name, highest.version, manifest)
    } catch (error) {
      ref = repository.default_branch
      warnings.push(`${name}@${highest.version}: its publish commit is not in ${spec.web} (${error.message}); locale titles and icon read from the default branch`)
    }
    if (ref === undefined) {
      warnings.push(`${name}@${highest.version}: neither a publish commit nor a release tag found on ${spec.web}; locale titles and icon omitted`)
    } else {
      english = await localeMeta(github, source, ref, manifest, 'en', base)
      chinese = await localeMeta(github, source, ref, manifest, 'zh', base)
      icon = await iconOf(github, source, ref, manifest, { ...options, name, base })
    }
  } catch (error) {
    warnings.push(`${spec.web} unreadable (${error.message}); star count, locale titles and icon omitted`)
  }
  const plugin = pluginRecord({
    name,
    versions,
    manifest,
    web: spec.web,
    directory: repositoryDirectory(manifest),
    english,
    chinese,
    icon,
    sortKeys,
  })
  return { plugin, warnings }
}

/** Commit an npm version was published from: the manifest's `gitHead`, else the commit of the version's release tag. */
async function publishedCommit(github, source, name, version, manifest) {
  // A `gitHead` that the repository no longer has (published from an unpushed or forked commit) throws here.
  if (typeof manifest.gitHead === 'string' && COMMIT_SHA.test(manifest.gitHead)) return (await github.commit(source, manifest.gitHead)).sha
  for (const tag of await github.tags(source)) {
    const match = TAG_VERSION.exec(tag.name)
    if (match === null || (match[1] !== undefined && match[1] !== `${name}@`)) continue
    if (`${match[2]}.${match[3]}.${match[4]}${match[5]}` === version) return (await github.commit(source, tag.name)).sha
  }
  return undefined
}

/** One index plugin record: display fields from the highest version's manifest and locale files. */
function pluginRecord({ name, versions, manifest, web, directory, english, chinese, icon, sortKeys }) {
  const keywords = Array.isArray(manifest.keywords) && manifest.keywords.every((item) => typeof item === 'string') ? manifest.keywords : undefined
  if (manifest.keywords !== undefined && keywords === undefined) warn(`${name}: keywords is not an array of strings; omitted`)
  const homepage =
    typeof manifest.homepage === 'string' && /^https?:\/\/\S+$/.test(manifest.homepage) ? manifest.homepage : undefined
  const author = authorOf(manifest)
  const title = localized(english?.title ?? name, chinese?.title)
  const description = localized(english?.description ?? manifest.description, chinese?.description)
  const plugin = {
    name,
    ...(title === undefined ? {} : { title }),
    ...(description === undefined ? {} : { description }),
    ...(icon === undefined ? {} : { icon }),
    ...(author === undefined ? {} : { author }),
    ...(homepage === undefined ? {} : { homepage }),
    repository: { url: web, ...(directory === undefined ? {} : { directory }) },
    ...(keywords === undefined && sortKeys === undefined
      ? {}
      : { metadata: { ...(keywords === undefined ? {} : { keywords }), ...sortKeys } }),
    versions,
  }
  return plugin
}

// ---------------------------------------------------------------------------
// Index assembly
// ---------------------------------------------------------------------------

/**
 * Apply a description file: file the plugin under its category and labels, override display text,
 * and keep only the `maxVersions` highest versions (the plugin's, else the index configuration's).
 */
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
  const limit = spec.maxVersions ?? config.maxVersions
  const listed = limit !== undefined && plugin.versions.length > limit ? plugin.versions.slice(0, limit) : plugin.versions
  if (listed.length !== plugin.versions.length) {
    warn(`${specLabel(spec)}: ${plugin.versions.length} versions found; keeping the ${limit} highest (maxVersions)`)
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
    versions: listed,
  }
}

function selfCheck(index) {
  if (index.plugins.some((plugin) => new Set(plugin.versions.map((version) => version.version)).size !== plugin.versions.length)) {
    fail('internal error: duplicate version within a plugin')
  }
  for (const plugin of index.plugins) {
    for (const version of plugin.versions) {
      if (parseVersion(version.version) === null) fail(`internal error: ${plugin.name} version ${version.version} is not exact SemVer`)
      if (version.source.type === 'git' && !COMMIT_SHA.test(version.source.commit)) {
        fail(`internal error: ${plugin.name}@${version.version} commit is not a 40-hex SHA`)
      }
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

  const token = GitHub.token()
  if (token === undefined) {
    warn('no GITHUB_TOKEN or gh login; unauthenticated GitHub API requests are limited to 60 per hour and star counts are skipped')
  }
  const github = new GitHub(token, options)
  console.log(`reading ${specs.length} plugin(s) from ${options.plugins}`)

  const results = await pool(specs, options.concurrency, async (spec) => {
    try {
      return { spec, ...(await (spec.npm === undefined ? collectRepository(github, spec, options) : collectNpm(github, spec, options))) }
    } catch (error) {
      return { spec, error }
    }
  })

  const metadata = isObject(config.metadata) ? config.metadata : {}
  const plugins = []
  for (const [index, result] of results.entries()) {
    if (result.error !== undefined) {
      warn(`${specLabel(result.spec)}: ${result.error.message}`)
      continue
    }
    for (const warning of result.warnings) warn(`${specLabel(result.spec)}: ${warning}`)
    if (plugins.some((plugin) => plugin.name === result.plugin.name)) {
      warn(`${specLabel(result.spec)}: ${result.plugin.name} is already listed; duplicate skipped`)
      continue
    }
    plugins.push(applySpec(result.plugin, specs[index], config))
  }
  const failed = results.filter((result) => result.error !== undefined)
  if (failed.length > 0) {
    console.error(`error: ${failed.length} plugin(s) could not be read: ${failed.map((result) => specLabel(result.spec)).join(', ')}; ${options.output} left untouched`)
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
