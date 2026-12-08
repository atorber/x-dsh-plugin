# x-dsh-plugin

[DeepSeek Harness](https://deepseek-harness.github.io/deepseek-harness/)（DSH）社区插件索引，由 atorber 维护。初始收录：

| 插件 | 说明 | 分类 |
| --- | --- | --- |
| [`@atorber/hitrading`](https://github.com/atorber/dsh-hitrading) | A股行情、K线、个股分析与选股助手（纯分析，不下单） | 金融交易 |
| [`dsh-china-model-providers`](https://github.com/atorber/dsh-china-model-providers) | 阿里云百炼、火山方舟、百度千帆、智谱、Kimi、硅基流动等国内大模型服务商接入目录 | 模型接入 |
| [`dsh-model-smart-switch`](https://github.com/atorber/dsh-model-smart-switch) | 当前模型请求失败时按配置顺序自动切换到备选模型 | 模型接入 |

索引文件是仓库根目录的 [`index.json`](index.json)，遵循 DSH 插件市场索引格式 1（[官方文档](https://deepseek-harness.github.io/deepseek-harness/guide/plugin-market)）。它由脚本从各插件仓库的发布标签生成，不手工编辑。

## 在 DSH 中使用

在 DSH 的插件市场页面添加索引源，二选一：

- HTTPS 地址（GitHub Pages 静态托管，图标内嵌在索引里）：`https://atorber.github.io/x-dsh-plugin/index.json`
- Git 源（直接读取默认分支的 `index.json`，无需网页托管）：`git+https://github.com/atorber/x-dsh-plugin.git`

添加后即可在市场中浏览、搜索并安装上述插件。DSH 按每个版本声明的 `engines.dsh` 判断与当前运行时是否兼容，只提供可安装的版本；安装时从插件仓库的对应提交（`git+https://github.com/<owner>/<repo>.git#<commit>`）拉取。

## 收录条件

插件来源写在 [`plugins.txt`](plugins.txt)，每行一个 `https://github.com/<owner>/<repo>`。仓库需要满足：

- 根目录 `package.json` 声明 `dsh.bundle`（`patch` 为文件路径），且没有 `"private": true`；
- 用 `vX.Y.Z`、`X.Y.Z` 或 `<包名>@X.Y.Z` 标签标记发布版本，标签提交上的 `package.json` 版本必须与标签一致；默认分支的当前版本也会被收录（除非已有同名标签）；
- 可选：`engines.dsh` 声明兼容的 DSH 版本范围。未声明时，索引按 `@deepseek-ai/dsh*` peerDependencies 推导，DSH 也据此判断兼容性；
- 可选：`locale/en.json`、`locale/zh.json` 中的 `meta.title` / `meta.description` 提供双语显示名与简介（默认取包名与 `description`）；`icon` 或导出的 `./icon` 提供图标（SVG/PNG/JPEG/WebP）。

分类与标签在 [`market.config.json`](market.config.json) 中声明，并在 `plugins` 里按包名指定；关键字与 GitHub star 数自动取自各仓库。

## 重新生成

本机（Node.js 18+，无依赖）：

```sh
GITHUB_TOKEN=<token> node scripts/generate.mjs   # 读取 plugins.txt，写出 index.json
node scripts/validate.mjs \
  --url https://atorber.github.io/x-dsh-plugin/index.json \
  --git-url git+https://github.com/atorber/x-dsh-plugin.git
```

`generate.mjs` 通过 GitHub REST API 读取仓库，未提供 `GITHUB_TOKEN`（或未 `gh auth login`）时每小时只能请求 60 次且不统计 star 数。`validate.mjs` 用 DSH 自带的 `@deepseek-ai/dsh-plugin-market-index` 校验索引：它会依次在本地 `node_modules`、`$DSH_INSTALL_DIR` 和全局安装的 `@deepseek-ai/dsh` 中查找该包，也可以 `npm install --no-save @deepseek-ai/dsh-plugin-market-index` 自行安装。

仓库内的 GitHub Actions 工作流 [`update-index.yml`](.github/workflows/update-index.yml) 在 `plugins.txt`、配置或脚本变更时以及每周一自动重新生成、校验并提交索引，因此新打的插件标签会被自动收录。

## English

A community plugin index for DeepSeek Harness maintained by atorber. `index.json` follows the DSH plugin market index format 1 and is generated from the release tags of the repositories listed in `plugins.txt`; it is never edited by hand.

Add one of these index sources on the DSH plugin market page:

- `https://atorber.github.io/x-dsh-plugin/index.json` (GitHub Pages)
- `git+https://github.com/atorber/x-dsh-plugin.git` (reads `index.json` on the default branch)

Listed repositories must publish a bundle (`dsh.bundle` in the root `package.json`, not private) and tag releases as `vX.Y.Z`, `X.Y.Z` or `<name>@X.Y.Z`. Categories, labels and per-plugin metadata live in `market.config.json`. Regenerate locally with `node scripts/generate.mjs` (set `GITHUB_TOKEN` for higher API limits and star counts) and check the result with `node scripts/validate.mjs`, which runs the validator shipped with DSH. A GitHub Actions workflow regenerates, validates and commits the index on relevant changes and every Monday.

## License

[MIT](LICENSE)
