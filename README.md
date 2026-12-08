# x-dsh-plugin

[English](README.en.md)

[DeepSeek Harness](https://deepseek-harness.github.io/deepseek-harness/)（DSH）社区插件索引，由 atorber 维护。当前收录：

| 插件 | 说明 | 分类 |
| --- | --- | --- |
| [`dsh-china-model-providers`](https://github.com/atorber/dsh-china-model-providers) | 阿里云百炼、火山方舟、百度千帆、智谱、Kimi、硅基流动等国内大模型服务商接入目录 | 模型接入 |
| [`dsh-ctxirang-token-hub`](https://github.com/atorber/dsh-ctxirang-token-hub) | 将天翼云星辰 Token Plan（个人版 / 企业版）接入为 DSH 可选模型，只需填写 APP Key 并启用 | 模型接入 |
| [`@atorber/hitrading`](https://github.com/atorber/dsh-hitrading) | A股行情、K线、个股分析与选股助手（纯分析，不下单） | 金融交易 |
| [`dsh-model-smart-switch`](https://github.com/atorber/dsh-model-smart-switch) | 当前模型请求失败时按配置顺序自动切换到备选模型 | 模型接入 |
| [`@dsh-pro/dsh-connect-godagent`](https://github.com/atorber/dsh-connect-godagent) | 将 God Agent（gptgod.online）的模型接入 DSH，支持独立登录或复用桌面端登录态，按计费分组注册模型 | 模型接入 |

## 在 DSH 中使用

在 DSH 的插件市场页面添加索引源，二选一：

- HTTPS 地址（GitHub Pages，由 GitHub Actions 自动构建部署）：`https://atorber.github.io/x-dsh-plugin/index.json`
- Git 源（读取默认分支上的 `index.json`）：`git+https://github.com/atorber/x-dsh-plugin.git`

添加后即可在市场中浏览、搜索并安装上述插件。DSH 按每个版本声明的 `engines.dsh` 判断与当前运行时是否兼容，只提供可安装的版本；安装时从插件仓库的对应提交（`git+https://github.com/<owner>/<repo>.git#<commit>`）拉取。

## 仓库结构

```
plugins/                 每个插件一个描述文件（*.yml）
market.config.yml        索引标题、简介、分类与标签
scripts/generate.mjs     读取描述文件与各插件仓库，生成 index.json
scripts/validate.mjs     用 DSH 自带的校验器检查 index.json
index.json               生成的索引（格式 1），不手工编辑
.github/workflows/index.yml   合入后自动构建并部署到 Pages
```

## 添加或修改插件

每个插件对应 [`plugins/`](plugins) 下的一个 YAML 文件，文件名随意（建议用插件短名）。新建一个文件即完成收录：

```yaml
repository: https://github.com/<owner>/<repo>   # 必填
category: finance                                # 可选，须在 market.config.yml 的 metadata.categories 中声明
labels: [a-share]                                # 可选，须在 metadata.labels 中声明
title:                                           # 可选，市场里显示的名称；不写则取插件仓库自身的中英文名称
  en: HiTrading A-share assistant
  zh: HiTrading A股助手
description:                                     # 可选，市场里显示的简介
  en: A-share quotes, K-lines, stock analysis, and screening.
  zh: A股行情、K线、个股分析与选股。
```

分类与标签的显示名在 [`market.config.yml`](market.config.yml) 中声明。被收录的仓库需要满足：

- 根目录 `package.json` 声明 `dsh.bundle`（`patch` 为文件路径），且没有 `"private": true`；
- 用 `vX.Y.Z`、`X.Y.Z` 或 `<包名>@X.Y.Z` 标签标记发布版本，标签提交上的 `package.json` 版本必须与标签一致；默认分支的当前版本也会被收录（除非已有同名标签）；
- 可选：`engines.dsh` 声明兼容的 DSH 版本范围。未声明时，索引按 `@deepseek-ai/dsh*` peerDependencies 推导，DSH 也据此判断兼容性；
- 可选：`locale/en.json`、`locale/zh.json` 中的 `meta.title` / `meta.description` 提供双语显示名与简介；`icon` 或导出的 `./icon` 提供图标（SVG/PNG/JPEG/WebP）。

## 构建与发布

合入 `main` 分支后，GitHub Actions（[`index.yml`](.github/workflows/index.yml)）自动执行：

1. `npm ci` 安装依赖，`node scripts/generate.mjs` 读取 `plugins/*.yml` 与各插件仓库，生成 `index.json`；
2. `node scripts/validate.mjs` 用 DSH 自带的 `@deepseek-ai/dsh-plugin-market-index` 校验索引，不通过则中止；
3. 若索引有变化则提交回仓库（`[skip ci]`），使 Git 索引源保持最新；
4. 把 `index.json` 部署到 GitHub Pages。

Pull request 只执行前两步用于检查；每周一还会定时重建一次，自动收录插件新打的版本标签。

本机重新生成（Node.js 18+）：

```sh
npm install
GITHUB_TOKEN=<token> npm run generate   # 读取 plugins/*.yml，写出 index.json
npm run validate                        # 校验 index.json
```

`generate.mjs` 通过 GitHub REST API 读取仓库，未提供 `GITHUB_TOKEN`（或未 `gh auth login`）时每小时只能请求 60 次且不统计 star 数；任一仓库读取失败则不写入 `index.json` 并以非零状态退出，避免产生缺项的索引。

## 许可证

[MIT](LICENSE)
