# v0.1.0-rc.3 候选版验收

## 通过

- Node 24：`npm run check`，检验客户端产物与源文件一致，验证作用域隔离、命名空间匹配、目录更新、卸载和恢复。
- Linux DSH 0.2.2-rc.5：`node scripts/verify-host.mjs`，真实 ToolRuntime 的请求定义投影。
- Linux DSH 0.2.2-rc.5：`node scripts/verify-agent-loop.mjs`，真实 AgentLoop 和 Commands，使用无网络的测试模型适配器记录七次请求：A/B 默认都无按需工具；仅 A 加载后可见；替换工具定义后 B 仍不可见；A 卸载后恢复。测试工具是内存替身，未发起真实推理或连接外部 MCP。
- 验证环境可用独立目录安装 `@deepseek-ai/dsh@0.2.2-rc.5`，把该目录的 node_modules 提供给仓库，然后运行上述两项宿主验证。

- Linux DSH 0.2.2-rc.5 Web + Chromium：实际打开原生设置页，在独立的「MCP 与 Skills」页打开页内新增表单，空提交时验证提示正常，录入后保存默认停用的测试 MCP。另用关闭 MCP 管理器的独立 Profile 确认按钮会给出配置不可用的提示。
- 真实 DSH 工作区会话分别显示来自内置目录、用户目录和项目目录的三个测试技能，且调用方式独立显示为「仅手动」。页面无未处理的渲染异常。未调用模型，也未连接外部服务。

## 未验收

- Windows Desktop 实机：插件安装、布局与主题、原生 Remote 配置写入、真实 MCP 连接／真实模型，以及 Skills 路径定位与手动调用。
- 有状态的第三方模型路由、PTC、不同 Agent 预设与 0.2.3 alpha 不在本候选的已验收范围。
- 桌面验收用隔离配置，不用现有工作配置覆盖测试。先启一个无副作用的测试服务，再用两个新会话确认只在 A 看见工具；用原生仅手动 Skill 验证只在主动调用后加载正文。
