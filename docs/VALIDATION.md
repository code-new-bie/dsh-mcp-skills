# v0.1.0-rc.4 候选版验收

## 通过

- Node 24：`npm run check`，覆盖包产物一致性、命名边界、作用域、JSON 识别和非法字段拒绝、Skills 启停与原文还原。
- Linux DSH 0.2.2-rc.5：`node scripts/verify-host.mjs` 和 `node scripts/verify-agent-loop.mjs`，真实 ToolRuntime / AgentLoop 与无网络测试模型。模型先发现再加载，仅 A 的后续请求出现目标服务定义；B、手动和未连接服务不受影响。显式卸载不会被模型立刻重新加载。未调用外部模型或真实外部 MCP。
- Linux DSH Web + Chromium：两个传输单选、HTTP JSON 草稿默认停用并保存，自动模式选择能保存；Skills 无会话下拉，可停用和恢复实际用户／项目技能文件，文件正文和原调用策略不变。
- 用两个真实工作区验证项目技能互不混入、同一用户技能共享；外部编辑后的旧版本提交被拒绝，未覆盖文件。
- 本地运行：安装 `@deepseek-ai/dsh@0.2.2-rc.5` 后，将该安装的 `node_modules` 提供给仓库，再运行以上脚本。

## 未验收

- Windows Desktop 实机：插件安装、布局与主题、原生 Remote 配置写入、真实 MCP 连接／真实模型，以及 Skills 路径定位与手动调用。
- 有状态的第三方模型路由、PTC、不同 Agent 预设与 0.2.3 alpha 不在本候选的已验收范围。
- 桌面验收用隔离配置，不用现有工作配置覆盖测试。先启一个无副作用的测试服务，再用两个新会话确认只在 A 看见工具；用原生仅手动 Skill 验证只在主动调用后加载正文。
