# x-dsh-plugin

[中文](README.md)

A community plugin index for [DeepSeek Harness](https://deepseek-harness.github.io/deepseek-harness/) (DSH) maintained by atorber. It initially lists:

| Plugin | Description | Category |
| --- | --- | --- |
| [`@atorber/hitrading`](https://github.com/atorber/dsh-hitrading) | A-share quotes, K-lines, stock analysis and screening; analysis only, never places orders | Finance & trading |
| [`dsh-china-model-providers`](https://github.com/atorber/dsh-china-model-providers) | A catalogue of Chinese model services (Alibaba Cloud Bailian, Volcengine Ark, Baidu Qianfan, Zhipu, Kimi, SiliconFlow and more) | Models & providers |
| [`dsh-model-smart-switch`](https://github.com/atorber/dsh-model-smart-switch) | Switches to configured fallback models, in order, when the selected model's request fails | Models & providers |

The index is [`index.json`](index.json) in the repository root. It follows the DSH plugin market index format 1 ([documentation](https://deepseek-harness.github.io/deepseek-harness/guide/plugin-market)) and is generated from the release tags of the listed repositories; it is never edited by hand.

## Use in DSH

Add one of these index sources on the DSH plugin market page:

- HTTPS address (GitHub Pages; icons are embedded in the index): `https://atorber.github.io/x-dsh-plugin/index.json`
- Git source (reads `index.json` on the default branch, no web hosting needed): `git+https://github.com/atorber/x-dsh-plugin.git`

The listed plugins can then be browsed, searched and installed in the market. DSH uses the `engines.dsh` range declared by each version to decide whether it is compatible with the running runtime and only offers installable versions; installation fetches the pinned commit of the plugin repository (`git+https://github.com/<owner>/<repo>.git#<commit>`).

## Listing requirements

Plugin sources live in [`plugins.txt`](plugins.txt), one `https://github.com/<owner>/<repo>` per line. A repository must:

- declare `dsh.bundle` in the root `package.json` (with `patch` as file paths) and not set `"private": true`;
- mark releases with `vX.Y.Z`, `X.Y.Z` or `<name>@X.Y.Z` tags, where the `package.json` version at the tagged commit equals the tag; the current version on the default branch is also listed unless a tag already lists it;
- optionally declare `engines.dsh`, the compatible DSH version range. When absent, the index derives it from the `@deepseek-ai/dsh*` peerDependencies, which is also what DSH checks;
- optionally provide localized display name and summary through `meta.title` / `meta.description` in `locale/en.json` and `locale/zh.json` (defaults: package name and `description`), and an icon through `icon` or the exported `./icon` (SVG/PNG/JPEG/WebP).

Categories and labels are declared in [`market.config.json`](market.config.json) and assigned per package name under `plugins`; keywords and GitHub star counts are taken from each repository automatically.

## Regenerating

Locally (Node.js 18+, no dependencies):

```sh
GITHUB_TOKEN=<token> node scripts/generate.mjs   # reads plugins.txt, writes index.json
node scripts/validate.mjs \
  --url https://atorber.github.io/x-dsh-plugin/index.json \
  --git-url git+https://github.com/atorber/x-dsh-plugin.git
```

`generate.mjs` reads the repositories through the GitHub REST API; without `GITHUB_TOKEN` (or a `gh auth login`) requests are limited to 60 per hour and star counts are skipped. `validate.mjs` checks the index with DSH's own `@deepseek-ai/dsh-plugin-market-index`: it looks for that package in the local `node_modules`, `$DSH_INSTALL_DIR` and the globally installed `@deepseek-ai/dsh`, or you can `npm install --no-save @deepseek-ai/dsh-plugin-market-index` yourself.

The GitHub Actions workflow [`update-index.yml`](.github/workflows/update-index.yml) regenerates, validates and commits the index when `plugins.txt`, the configuration or the scripts change, and every Monday, so new release tags are picked up automatically.

## License

[MIT](LICENSE)
