# x-dsh-plugin

[中文](README.md)

A community plugin index for [DeepSeek Harness](https://deepseek-harness.github.io/deepseek-harness/) (DSH) maintained by atorber. Currently listed:

| Plugin | Description | Category |
| --- | --- | --- |
| [`dsh-china-model-providers`](https://github.com/atorber/dsh-china-model-providers) | A catalogue of Chinese model services (Alibaba Cloud Bailian, Volcengine Ark, Baidu Qianfan, Zhipu, Kimi, SiliconFlow and more) | Models & providers |
| [`dsh-ctxirang-token-hub`](https://github.com/atorber/dsh-ctxirang-token-hub) | Connects CTYun XingChen Token Plan (personal / enterprise) as selectable DSH models; only an APP Key and an on/off switch to configure | Models & providers |
| [`@atorber/hitrading`](https://github.com/atorber/dsh-hitrading) | A-share quotes, K-lines, stock analysis and screening; analysis only, never places orders | Finance & trading |
| [`dsh-model-smart-switch`](https://github.com/atorber/dsh-model-smart-switch) | Switches to configured fallback models, in order, when the selected model's request fails | Models & providers |
| [`@dsh-pro/dsh-connect-godagent`](https://github.com/atorber/dsh-connect-godagent) | Connects God Agent (gptgod.online) models to DSH with standalone login or the local desktop app session, one provider per billing group | Models & providers |

## Use in DSH

Add one of these index sources on the DSH plugin market page:

- HTTPS address (GitHub Pages, built and deployed by GitHub Actions): `https://atorber.github.io/x-dsh-plugin/index.json`
- Git source (reads `index.json` on the default branch): `git+https://github.com/atorber/x-dsh-plugin.git`

The listed plugins can then be browsed, searched and installed in the market. DSH uses the `engines.dsh` range declared by each version to decide whether it is compatible with the running runtime and only offers installable versions; installation fetches the pinned commit of the plugin repository (`git+https://github.com/<owner>/<repo>.git#<commit>`).

## Repository layout

```
plugins/                 One description file per plugin (*.yml)
market.config.yml        Index title, description, categories and labels
scripts/generate.mjs     Reads the description files and plugin repositories, writes index.json
scripts/validate.mjs     Checks index.json with DSH's own validator
index.json               The generated index (format 1); never edited by hand
.github/workflows/index.yml   Builds and deploys to Pages after every merge
```

## Adding or changing a plugin

Each plugin is described by one YAML file under [`plugins/`](plugins); the file name is free (the plugin's short name is a good choice). Creating a file lists the plugin:

```yaml
repository: https://github.com/<owner>/<repo>   # required
category: finance                                # optional; must be declared under metadata.categories in market.config.yml
labels: [a-share]                                # optional; must be declared under metadata.labels
title:                                           # optional display name; defaults to the plugin's own localized name
  en: HiTrading A-share assistant
  zh: HiTrading A股助手
description:                                     # optional display summary
  en: A-share quotes, K-lines, stock analysis, and screening.
  zh: A股行情、K线、个股分析与选股。
```

Display names of categories and labels are declared in [`market.config.yml`](market.config.yml). A listed repository must:

- declare `dsh.bundle` in the root `package.json` (with `patch` as file paths) and not set `"private": true`;
- mark releases with `vX.Y.Z`, `X.Y.Z` or `<name>@X.Y.Z` tags, where the `package.json` version at the tagged commit equals the tag; the current version on the default branch is also listed unless a tag already lists it;
- optionally declare `engines.dsh`, the compatible DSH version range. When absent, the index derives it from the `@deepseek-ai/dsh*` peerDependencies, which is also what DSH checks;
- optionally provide localized display name and summary through `meta.title` / `meta.description` in `locale/en.json` and `locale/zh.json`, and an icon through `icon` or the exported `./icon` (SVG/PNG/JPEG/WebP).

## Build and release

After changes land on `main`, the GitHub Actions workflow ([`index.yml`](.github/workflows/index.yml)):

1. runs `npm ci`, then `node scripts/generate.mjs`, which reads `plugins/*.yml` and the plugin repositories and writes `index.json`;
2. runs `node scripts/validate.mjs`, which checks the index with DSH's own `@deepseek-ai/dsh-plugin-market-index` and aborts the run on failure;
3. commits the index back to the repository when it changed (`[skip ci]`), keeping the Git index source current;
4. deploys `index.json` to GitHub Pages.

Pull requests run only the first two steps as a check; a scheduled rebuild every Monday picks up new release tags automatically.

To regenerate locally (Node.js 18+):

```sh
npm install
GITHUB_TOKEN=<token> npm run generate   # reads plugins/*.yml, writes index.json
npm run validate                        # checks index.json
```

`generate.mjs` reads the repositories through the GitHub REST API; without `GITHUB_TOKEN` (or a `gh auth login`) requests are limited to 60 per hour and star counts are skipped. If any repository cannot be read, `index.json` is left untouched and the script exits non-zero, so a transient failure never produces an index with missing plugins.

## License

[MIT](LICENSE)
