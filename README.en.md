# x-dsh-plugin

[简体中文](README.md)

A community plugin index for [DeepSeek Harness](https://deepseek-harness.github.io/deepseek-harness/) (DSH), maintained by atorber. It currently lists 31 plugins:

| Plugin | Description | Category | Source |
| --- | --- | --- | --- |
| [`dsh-china-model-providers`](https://github.com/atorber/dsh-china-model-providers) | Catalog of China model providers: Alibaba Bailian, Volcano Ark, Baidu Qianfan, Zhipu, Kimi, SiliconFlow and more | Models & providers | Git |
| [`dsh-ctxirang-token-hub`](https://github.com/atorber/dsh-ctxirang-token-hub) | Adds the Tianyi Cloud Xingchen Token Plan (personal / enterprise) as DSH models; enter an APP key and enable | Models & providers | Git |
| [`dsh-model-smart-switch`](https://github.com/atorber/dsh-model-smart-switch) | Falls back to the next configured model when the current one fails | Models & providers | Git |
| [`@dsh-pro/dsh-connect-godagent`](https://github.com/atorber/dsh-connect-godagent) | Connects God Agent (gptgod.online) models to DSH with standalone login or the desktop app session | Models & providers | Git |
| [`dsh-connect-workbuddy`](https://github.com/dingminhua/dsh-connect-workbuddy) | Connects the locally logged-in WorkBuddy models to DSH with credit multipliers and account switching | Models & providers | npm |
| [`dsh-agy-link`](https://github.com/amlyczz/dsh-agy-link) | Streams Google Antigravity (agy CLI) Gemini / Claude / GPT-OSS subscriptions into DSH | Models & providers | npm |
| [`dsh-qwenwork-connect`](https://github.com/AlaIchhe/dsh-qwenwork-connect) | QwenWork as a native model provider: four protocols, dynamic model catalog, Device Flow login | Models & providers | npm |
| [`@atorber/hitrading`](https://github.com/atorber/dsh-hitrading) | A-share quotes, K-lines, stock analysis and screening; analysis only, never orders trades | Finance & trading | Git |
| [`dsh-astock-research`](https://github.com/tiantianlaolao/dsh-astock-research) | A-share stock research: search, announcement and financial report reading, profiles, signal explainers | Finance & trading | npm |
| [`dsh-context`](https://github.com/bowenliang123/dsh-context) | Context insight and management with a context dashboard and the `/context` command | Context & memory | npm |
| [`billion-context`](https://github.com/ranxianglei/billion-context) | Context-compression proxy that carries month-long sessions in small context windows with far fewer tokens | Context & memory | npm |
| [`@zilliz/memsearch-dsh`](https://github.com/zilliztech/memsearch) | MemSearch: shared markdown memory across agents with capture, on-demand recall and a memory skill | Context & memory | npm |
| [`@michengai/dsh-skills-manager`](https://github.com/MichengAI/dsh-skills-manager) | Loads and safely manages local Agent Skills in DSH | Skills | npm |
| [`@xmanrui/dsh-im`](https://github.com/xmanrui/dsh-im) | Connects WeChat, Feishu, WeCom, DingTalk, QQ, Telegram, WhatsApp, Slack, Discord and Matrix to DSH | Instant messaging | npm |
| [`@deepseek-ai/dsh-feishu`](https://github.com/deepseek-ai/deepseek-harness) | Official DSH connector for Feishu / Lark | Instant messaging | npm |
| [`@atorber/dsh-agent-wechat-extension`](https://github.com/atorber/dsh-agent-wechat-extension) | WeChat channel: bridges a WeChat native daemon into DSH with per-thread agent sessions, WeChat tools, media and calls | Instant messaging | Git |
| [`dsh-agent-wechat-client`](https://github.com/atorber/dsh-agent-wechat-client) | agent-wechat client UI in a dedicated DSH panel: same-origin bridge to a local hub, connected automatically to the desktop app's hub | Instant messaging | Git |
| [`@deepseek-ai/dsh-tencent-docs`](https://github.com/deepseek-ai/deepseek-harness) | Official DSH connector for Tencent Docs | Documents & notes | npm |
| [`@deepseek-ai/dsh-notion`](https://github.com/deepseek-ai/deepseek-harness) | Official DSH connector for Notion | Documents & notes | npm |
| [`ik-dsh-ima`](https://github.com/ikevss/dsh-ima) | Tencent ima knowledge base: browse in the sidebar, search across libraries and upload files (read and write) | Documents & notes | Git |
| [`dsh-gemini-notebook`](https://github.com/atorber/dsh-gemini-notebook) | Gemini Notebook / NotebookLM integration: 55 tools for notebooks, sources, grounded queries, research, podcast / video / slide generation, with one-click CLI install and login on the plugin page | Documents & notes | Git |
| [`dsh-cheso-design`](https://github.com/cheso-ai-platform/dsh-cheso-design) | Turns ideas, files and research into presentations, images, posters, videos and motion graphics with Tencent Cheso | Creative & media | Git |
| [`@local/sand-ai-console`](https://github.com/atorber/dsh-sand-ai-console) | Sand AI console: create magi-2 video generation tasks, upload reference media, track progress and manage offline batch jobs, with a prompt assistant | Creative & media | Git |
| [`dsh-cost-meter`](https://github.com/Han-1413141/dsh-cost-meter) | Session cost metering: per-session and daily cost, history, multi-vendor pricing and subscription quotas | Usage & cost | npm |
| [`dsh-usage-statistics-panel`](https://github.com/HaoyueQin/dsh-usage-statistics-panel) | Usage statistics panel: token trends, activity heatmap, cache hit rate and per-model breakdowns | Usage & cost | npm |
| [`dsh-brief-sidebar`](https://github.com/drscrewdriver/dsh-brief-sidebar) | Session brief sidebar: todo board, artifact list and task panel | Interface | npm |
| [`dsh-better-sidebar`](https://github.com/omdsh-dev/DSH-better-sidebar) | A better sidebar and bottom workbench: an out-of-the-box dev workbench, customizable in Settings → Side card | Interface | npm |
| [`dsh-mobile-plugin`](https://github.com/WNLUO/dsh-mobile-plugin) | Mobile API and relay client for the DSH mobile app | Tools & operations | npm |
| [`@gehennawu/dsh-service`](https://github.com/gehennawu/dsh-service) | DSH web operations panel: safe restart, health monitoring, backups and permission maintenance | Tools & operations | npm |
| [`dsh-mcp-store`](https://github.com/atorber/dsh-mcp-store) | MCP store: browse, connect and authorize MCP services inside DSH (enterprise, financial, legal, patent and research data sources), with connection management, tool search and troubleshooting | Tools & operations | Git |
| [`dshmarket`](https://github.com/dsh-market/dsh-market) | Visual plugin market inside DSH: browse, search and install community plugins | Plugin market | npm |

## Use in DSH

Add the index on the DSH plugin market page, either as:

- an HTTPS URL (GitHub Pages, built and deployed by GitHub Actions): `https://atorber.github.io/x-dsh-plugin/index.json`
- a Git source (reads `index.json` on the default branch): `git+https://github.com/atorber/x-dsh-plugin.git`

The market then lists the plugins above. DSH offers only versions whose `engines.dsh` matches the running runtime. How a plugin is installed depends on its source:

- plugins with an **npm source** are fetched as `name@version` from the npm registry DSH is configured with (use a mirror registry where needed);
- plugins with a **Git source** are fetched from the plugin repository at the listed commit (`git+https://github.com/<owner>/<repo>.git#<commit>`, plus `&path:/<dir>` for a package in a subdirectory).

## Repository layout

```
plugins/                 one description file per plugin (*.yml)
market.config.yml        index title, description, categories, labels and the version cap
scripts/generate.mjs     reads the description files, the npm registry and the plugin repositories, writes index.json
scripts/validate.mjs     checks index.json with the validator shipped with DSH
index.json               the generated index (format 1); never edit by hand
.github/workflows/index.yml   builds and deploys to Pages after every merge
```

## Add or change a plugin

Each plugin is one YAML file under [`plugins/`](plugins); the file name is free (the plugin's short name works well). Adding a file lists the plugin:

```yaml
repository: https://github.com/<owner>/<repo>   # required, the plugin's source repository
npm: dsh-example                               # when published to npm, the package name (quote names that start with @)
category: finance                              # optional, must be declared under metadata.categories in market.config.yml
labels: [a-share]                              # optional, must be declared under metadata.labels
title:                                         # optional, the name shown in the market; defaults to the plugin's own localized name
  en: Example
  zh: 示例插件
description:                                   # optional, the description shown in the market; defaults to the plugin's own
  en: What the plugin does.
  zh: 插件做什么。
```

Pick one version source:

- `npm: <package>`: versions come from the npm registry. Every published, non-deprecated version that declares `dsh.bundle` is listed, and installs fetch the package by name. Most community plugins are on npm, so this is the recommended form; the repository only supplies the star count, localized titles and the icon.
- No `npm` (optionally `path: <directory>`): versions come from the repository's Git tags. Every tagged commit plus the default branch's current version is listed, and installs fetch the commit. Use this for plugins that are not on npm and for packages inside a monorepo.

The optional `maxVersions` field caps how many versions the index keeps for that plugin (default: `maxVersions` in `market.config.yml`; the highest versions are kept).

Category and label names are declared in [`market.config.yml`](market.config.yml). A listed plugin must:

- declare `dsh.bundle` (with a file path as `patch`) and not `"private": true` in the `package.json` of every listed version;
- for Git sources: tag releases as `vX.Y.Z`, `X.Y.Z` or `<name>@X.Y.Z`, with the tagged commit's `package.json` version equal to the tag; the default branch's current version is listed too unless a tag already lists it;
- optionally declare `engines.dsh`, the compatible DSH range. When absent the index derives it from the manifest's `@deepseek-ai/dsh*` peerDependencies, which is what DSH checks;
- optionally provide `meta.title` / `meta.description` in `locale/en.json` and `locale/zh.json`, and an icon through `icon` or an exported `./icon` (SVG/PNG/JPEG/WebP; up to 32 KiB is embedded in the index, larger files are referenced by their raw URL at a pinned commit).

## Build and release

After a merge to `main`, GitHub Actions ([`index.yml`](.github/workflows/index.yml)):

1. runs `npm ci`, then `node scripts/generate.mjs` reads `plugins/*.yml`, the npm registry and the plugin repositories and writes `index.json`;
2. runs `node scripts/validate.mjs`, which checks the index with DSH's own `@deepseek-ai/dsh-plugin-market-index` both as an HTTPS index and as a Git index and stops on failure;
3. commits the index back to the repository when it changed (`[skip ci]`), so the Git index source stays current;
4. deploys `index.json` to GitHub Pages.

Pull requests run only the first two steps; a weekly schedule rebuilds the index to pick up newly published versions.

To regenerate locally (Node.js 18+):

```sh
npm install
GITHUB_TOKEN=<token> npm run generate   # reads plugins/*.yml, writes index.json
npm run validate                        # checks index.json
```

`generate.mjs` always reads npm versions from `https://registry.npmjs.org` (change with `--registry <url>`), so local and CI builds agree, and reads repositories through the GitHub REST API. Without `GITHUB_TOKEN` (or a `gh auth login`) it is limited to 60 requests per hour and skips star counts. When any plugin cannot be read, `index.json` is left untouched and the script exits non-zero, so no index with missing plugins is produced; for npm plugins an unreadable repository only costs the star count, localized titles and icon and is reported as a warning.

## License

[MIT](LICENSE)
