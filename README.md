# x-dsh-plugin

[English](README.en.md)

[DeepSeek Harness](https://deepseek-harness.github.io/deepseek-harness/)（DSH）社区插件索引，由 atorber 维护。当前收录 31 个插件：

| 插件 | 说明 | 分类 | 来源 |
| --- | --- | --- | --- |
| [`dsh-china-model-providers`](https://github.com/atorber/dsh-china-model-providers) | 阿里云百炼、火山方舟、百度千帆、智谱、Kimi、硅基流动等国内大模型服务商接入目录 | 模型接入 | Git |
| [`dsh-ctxirang-token-hub`](https://github.com/atorber/dsh-ctxirang-token-hub) | 将天翼云星辰 Token Plan（个人版 / 企业版）接入为 DSH 可选模型，只需填写 APP Key 并启用 | 模型接入 | Git |
| [`dsh-model-smart-switch`](https://github.com/atorber/dsh-model-smart-switch) | 当前模型请求失败时按配置顺序自动切换到备选模型 | 模型接入 | Git |
| [`@dsh-pro/dsh-connect-godagent`](https://github.com/atorber/dsh-connect-godagent) | 将 God Agent（gptgod.online）的模型接入 DSH，支持独立登录或复用桌面端登录态 | 模型接入 | Git |
| [`dsh-connect-workbuddy`](https://github.com/dingminhua/dsh-connect-workbuddy) | 把本机登录的 WorkBuddy 模型接入 DSH，自动读取积分倍率，支持多账号切换 | 模型接入 | npm |
| [`dsh-agy-link`](https://github.com/amlyczz/dsh-agy-link) | 将 Google Antigravity（agy CLI）的 Gemini / Claude / GPT-OSS 订阅模型接入 DSH | 模型接入 | npm |
| [`dsh-qwenwork-connect`](https://github.com/AlaIchhe/dsh-qwenwork-connect) | 千问办公（QwenWork）模型提供方：四协议直连、动态模型目录、Device Flow 登录 | 模型接入 | npm |
| [`@atorber/hitrading`](https://github.com/atorber/dsh-hitrading) | A股行情、K线、个股分析与选股助手（纯分析，不下单） | 金融交易 | Git |
| [`dsh-astock-research`](https://github.com/tiantianlaolao/dsh-astock-research) | A股个股研究助手：股票搜索、公告解读、财报解读、个股画像、信号科普 | 金融交易 | npm |
| [`dsh-context`](https://github.com/bowenliang123/dsh-context) | 上下文洞察与管理：上下文看板、`/context` 命令，看清上下文的构成与占用 | 上下文与记忆 | npm |
| [`billion-context`](https://github.com/ranxianglei/billion-context) | 上下文压缩代理：用小上下文窗口承载超长会话，显著减少 token 消耗 | 上下文与记忆 | npm |
| [`@zilliz/memsearch-dsh`](https://github.com/zilliztech/memsearch) | MemSearch：跨 Agent 共享的 Markdown 记忆，支持记录、按需召回与记忆技能 | 上下文与记忆 | npm |
| [`@michengai/dsh-skills-manager`](https://github.com/MichengAI/dsh-skills-manager) | 在 DSH 中统一加载并安全管理本机 Agent Skills | 技能管理 | npm |
| [`@xmanrui/dsh-im`](https://github.com/xmanrui/dsh-im) | 把微信、飞书、企微、钉钉、QQ、Telegram、WhatsApp、Slack、Discord、Matrix 接入 DSH | 即时通讯 | npm |
| [`@deepseek-ai/dsh-feishu`](https://github.com/deepseek-ai/deepseek-harness) | DSH 官方飞书 / Lark 连接器 | 即时通讯 | npm |
| [`@atorber/dsh-agent-wechat-extension`](https://github.com/atorber/dsh-agent-wechat-extension) | 微信通道：将微信原生守护进程接入 DSH，按聊天线程路由 Agent 会话，提供微信工具、媒体与通话能力 | 即时通讯 | Git |
| [`dsh-agent-wechat-client`](https://github.com/atorber/dsh-agent-wechat-client) | agent-wechat 微信客户端界面：在 DSH 独立面板里打开，经同源桥接访问本机 hub，并自动连接桌面端使用的 hub | 即时通讯 | Git |
| [`@deepseek-ai/dsh-tencent-docs`](https://github.com/deepseek-ai/deepseek-harness) | DSH 官方腾讯文档连接器 | 文档与知识库 | npm |
| [`@deepseek-ai/dsh-notion`](https://github.com/deepseek-ai/deepseek-harness) | DSH 官方 Notion 连接器 | 文档与知识库 | npm |
| [`ik-dsh-ima`](https://github.com/ikevss/dsh-ima) | 腾讯 ima 知识库接入：侧边栏浏览、跨库搜正文、上传文件（能读也能写） | 文档与知识库 | Git |
| [`dsh-gemini-notebook`](https://github.com/atorber/dsh-gemini-notebook) | Gemini Notebook / NotebookLM 接入：55 个工具覆盖笔记本、来源、问答、研究、播客 / 视频 / 幻灯片生成，插件页可一键安装 CLI 并登录 | 文档与知识库 | Git |
| [`dsh-cheso-design`](https://github.com/cheso-ai-platform/dsh-cheso-design) | 使用腾讯 Cheso 创意平台，把灵感、文件与调研变成 PPT、图片、海报、视频与动效 | 创作与媒体 | Git |
| [`@local/sand-ai-console`](https://github.com/atorber/dsh-sand-ai-console) | Sand AI 控制台：创建 magi-2 视频生成任务、上传参考素材、跟踪进度、管理离线批量任务，附提示词助手 | 创作与媒体 | Git |
| [`dsh-cost-meter`](https://github.com/Han-1413141/dsh-cost-meter) | 会话费用统计：本会话成本、当日费用、历史记录、多厂商计费与订阅额度查询 | 用量统计 | npm |
| [`dsh-usage-statistics-panel`](https://github.com/HaoyueQin/dsh-usage-statistics-panel) | 用量统计面板：按天 / 小时的 token 趋势、活跃热力图、缓存命中率与按模型统计 | 用量统计 | npm |
| [`dsh-brief-sidebar`](https://github.com/drscrewdriver/dsh-brief-sidebar) | 会话概要侧栏：待办看板、产物列表与任务面板 | 界面增强 | npm |
| [`dsh-better-sidebar`](https://github.com/omdsh-dev/DSH-better-sidebar) | 更好用的侧边栏与底部工作台：开箱即用的开发工作台，可在「设置 → 侧边卡片」高度自定义 | 界面增强 | npm |
| [`dsh-mobile-plugin`](https://github.com/WNLUO/dsh-mobile-plugin) | DSH 移动端 API 与中继客户端，配合手机 App 远程使用 DSH | 工具与运维 | npm |
| [`@gehennawu/dsh-service`](https://github.com/gehennawu/dsh-service) | DSH Web 运维面板：安全重启、健康监控、备份与权限维护 | 工具与运维 | npm |
| [`dsh-mcp-store`](https://github.com/atorber/dsh-mcp-store) | 连接器市场：在 DSH 内浏览、连接与授权 MCP 服务（企业、金融、法律、专利、科研等数据源），统一管理连接、搜索工具与排障 | 工具与运维 | Git |
| [`dshmarket`](https://github.com/dsh-market/dsh-market) | DSH 内的可视化插件市场：浏览、搜索、一键安装社区插件 | 插件市场 | npm |

## 在 DSH 中使用

在 DSH 的插件市场页面添加索引源，二选一：

- HTTPS 地址（GitHub Pages，由 GitHub Actions 自动构建部署）：`https://atorber.github.io/x-dsh-plugin/index.json`
- Git 源（读取默认分支上的 `index.json`）：`git+https://github.com/atorber/x-dsh-plugin.git`

添加后即可在市场中浏览、搜索并安装上述插件。DSH 按每个版本声明的 `engines.dsh` 判断与当前运行时是否兼容，只提供可安装的版本。安装方式由插件来源决定：

- **npm 来源**的插件按 `包名@版本` 从 DSH 配置的 npm registry 拉取，国内网络可配合镜像源使用；
- **Git 来源**的插件从插件仓库的对应提交（`git+https://github.com/<owner>/<repo>.git#<commit>`，子目录包再加 `&path:/<dir>`）拉取。

## 仓库结构

```
plugins/                 每个插件一个描述文件（*.yml）
market.config.yml        索引标题、简介、分类、标签与版本数上限
scripts/generate.mjs     读取描述文件、npm registry 与各插件仓库，生成 index.json
scripts/validate.mjs     用 DSH 自带的校验器检查 index.json
index.json               生成的索引（格式 1），不手工编辑
.github/workflows/index.yml   合入后自动构建并部署到 Pages
```

## 添加或修改插件

每个插件对应 [`plugins/`](plugins) 下的一个 YAML 文件，文件名随意（建议用插件短名）。新建一个文件即完成收录：

```yaml
repository: https://github.com/<owner>/<repo>   # 必填，插件源码仓库
npm: dsh-example                               # 已发布到 npm 时填包名（含 @ 的包名要加引号）
category: finance                              # 可选，须在 market.config.yml 的 metadata.categories 中声明
labels: [a-share]                              # 可选，须在 metadata.labels 中声明
title:                                         # 可选，市场里显示的名称；不写则取插件自身的中英文名称
  en: Example
  zh: 示例插件
description:                                   # 可选，市场里显示的简介；不写则取插件自身的简介
  en: What the plugin does.
  zh: 插件做什么。
```

版本来源二选一：

- `npm: <包名>`：版本列表来自 npm registry，收录所有未废弃、声明了 `dsh.bundle` 的已发布版本，安装时按包名拉取。多数社区插件都已发布到 npm，推荐这种方式；仓库只用于读取 star 数、双语名称与图标。
- 不写 `npm`（可加 `path: <子目录>`）：版本列表来自仓库的 Git 标签，收录每个标签提交与默认分支的当前版本，安装时按 commit 拉取。适用于未发布到 npm 的插件，以及 monorepo 中的子目录包。

其他可选字段：`maxVersions` 限制该插件在索引中保留的版本数（默认取 `market.config.yml` 的 `maxVersions`，按版本号从高到低保留）。

分类与标签的显示名在 [`market.config.yml`](market.config.yml) 中声明。被收录的插件需要满足：

- 对应版本的 `package.json` 声明 `dsh.bundle`（`patch` 为文件路径），且没有 `"private": true`；
- Git 来源：用 `vX.Y.Z`、`X.Y.Z` 或 `<包名>@X.Y.Z` 标签标记发布版本，标签提交上的 `package.json` 版本必须与标签一致；默认分支的当前版本也会被收录（除非已有同名标签）；
- 可选：`engines.dsh` 声明兼容的 DSH 版本范围。未声明时，索引按 `@deepseek-ai/dsh*` peerDependencies 推导，DSH 也据此判断兼容性；
- 可选：`locale/en.json`、`locale/zh.json` 中的 `meta.title` / `meta.description` 提供双语显示名与简介；`icon` 或导出的 `./icon` 提供图标（SVG/PNG/JPEG/WebP，不超过 32 KiB 时内嵌进索引，否则引用仓库中固定 commit 的原始文件地址）。

## 构建与发布

合入 `main` 分支后，GitHub Actions（[`index.yml`](.github/workflows/index.yml)）自动执行：

1. `npm ci` 安装依赖，`node scripts/generate.mjs` 读取 `plugins/*.yml`、npm registry 与各插件仓库，生成 `index.json`；
2. `node scripts/validate.mjs` 用 DSH 自带的 `@deepseek-ai/dsh-plugin-market-index` 分别按 HTTPS 索引与 Git 索引校验，不通过则中止；
3. 若索引有变化则提交回仓库（`[skip ci]`），使 Git 索引源保持最新；
4. 把 `index.json` 部署到 GitHub Pages。

Pull request 只执行前两步用于检查；每周一还会定时重建一次，自动收录插件新发布的版本。

本机重新生成（Node.js 18+）：

```sh
npm install
GITHUB_TOKEN=<token> npm run generate   # 读取 plugins/*.yml，写出 index.json
npm run validate                        # 校验 index.json
```

`generate.mjs` 固定从 `https://registry.npmjs.org` 读取 npm 版本（可用 `--registry <url>` 更换，本地与 CI 的结果因此一致），并通过 GitHub REST API 读取仓库；未提供 `GITHUB_TOKEN`（或未 `gh auth login`）时每小时只能请求 60 次且不统计 star 数。任一插件读取失败则不写入 `index.json` 并以非零状态退出，避免产生缺项的索引；npm 插件的仓库读取失败只影响 star 数、双语名称与图标，会以警告提示。

## 许可证

[MIT](LICENSE)
