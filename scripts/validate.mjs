#!/usr/bin/env node
/**
 * Validate index.json with DSH's own format-1 validator (`@deepseek-ai/dsh-plugin-market-index`).
 *
 * The validator is looked up in this order: a local node_modules copy (for example after
 * `npm install --no-save @deepseek-ai/dsh-plugin-market-index`), `$DSH_INSTALL_DIR`, and the
 * globally installed `@deepseek-ai/dsh` package. The index is parsed twice: as served over
 * HTTPS (GitHub Pages) and as a git index source, which forbids relative icon references.
 *
 * Exit status: 0 when both parses succeed, 1 when the index is rejected, 2 when no validator
 * could be loaded.
 */
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const index = args.indexOf(name)
  return index === -1 ? fallback : args[index + 1]
}
const file = resolve(flag('--file', 'index.json'))

function gitRemote() {
  try {
    const remote = execFileSync('git', ['remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    return remote.replace(/^https?:\/\//, 'git+https://').replace(/\.git$/, '')
  } catch {
    return undefined
  }
}

function pagesUrl(gitUrl) {
  const match = gitUrl === undefined ? undefined : /git\+https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?$/.exec(gitUrl)
  if (match === undefined || match === null) return undefined
  const owner = match[1].toLowerCase()
  const site = match[2].toLowerCase() === `${owner}.github.io` ? '' : `/${match[2]}`
  return `https://${owner}.github.io${site}/index.json`
}

async function loadValidator() {
  const candidates = ['@deepseek-ai/dsh-plugin-market-index']
  if (process.env.DSH_INSTALL_DIR) {
    candidates.push(join(process.env.DSH_INSTALL_DIR, 'node_modules/@deepseek-ai/dsh-plugin-market-index/lib/index.js'))
  }
  try {
    const root = execFileSync('npm', ['root', '-g'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    candidates.push(join(root, '@deepseek-ai/dsh/node_modules/@deepseek-ai/dsh-plugin-market-index/lib/index.js'))
  } catch {
    // npm is not on PATH; skip the global installation.
  }
  let lastError
  for (const candidate of candidates) {
    // Absolute (or ./-relative) candidates are file paths; anything else is a bare package name.
    const isFile = candidate.startsWith('.') || candidate.startsWith('/') || /^[A-Za-z]:[\\/]/.test(candidate)
    try {
      const module = await import(isFile ? pathToFileURL(candidate).href : candidate)
      return { module, from: candidate }
    } catch (error) {
      lastError = error
    }
  }
  console.error(`error: could not load @deepseek-ai/dsh-plugin-market-index (${lastError?.message ?? 'no candidate'})`)
  console.error('install it next to this project (npm install --no-save @deepseek-ai/dsh-plugin-market-index) or point DSH_INSTALL_DIR at a dsh installation')
  process.exit(2)
}

const { module: validator, from } = await loadValidator()
const value = JSON.parse(await readFile(file, 'utf8'))
const gitUrl = flag('--git-url', gitRemote())
const urls = [flag('--url', pagesUrl(gitUrl)), gitUrl].filter((url) => url !== undefined)
if (urls.length === 0) {
  console.error('error: pass --url <https index url> or run inside a git clone with an origin remote')
  process.exit(2)
}

console.log(`validator: ${from}`)
let ok = true
for (const url of urls) {
  try {
    const index = validator.parseMarketIndex(value, url)
    console.log(`ok      ${url}`)
    console.log(`        ${index.title.en}: ${index.plugins.length} plugins`)
    for (const plugin of index.plugins) {
      const highest = plugin.versions[0]
      console.log(`        ${plugin.name} ${highest.version} -> ${validator.marketInstallTarget(plugin.name, highest).spec}`)
    }
  } catch (error) {
    if (!(error instanceof validator.MarketIndexError)) throw error
    ok = false
    console.error(`invalid ${url}`)
    console.error(`        ${error.path}: ${error.reason}`)
  }
}
process.exit(ok ? 0 : 1)
