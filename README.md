# DSH MCP 与 Skills

给 DeepSeek Harness 的「插件」页增加 **MCP 与 Skills** 标签，继续使用宿主的 MCP 连接、工具执行和 Skills 加载。

## v0.1.0-rc.1 候选版

首个验证目标是 **DSH Desktop 0.2.2-rc.5**。已在 Linux 使用同版本宿主验证会话级 MCP 工具定义隔离；Windows 界面、真实模型路由和远程 MCP 实机尚未验收。建议先在测试环境使用。

### 安装

下载并保存 `dsh-mcp-skills-0.1.0-rc.1.tgz`。在 DSH Desktop 的「插件 → 添加插件」里选择本地包，或输入例如 `file:C:/Temp/dsh-mcp-skills-0.1.0-rc.1.tgz`。启用后重启 DSH。安装只针对 DSH 插件，不改宿主源码。

### 使用

1. 在「插件 → MCP 与 Skills」打开 MCP 标签。添加服务器默认停用；确认连接配置后显式启用。已经配置的服务器可以标记为「按需」，普通服务器保持原行为。
2. 新建会话。用 `/mcp-status` 查看按需服务，用 `/mcp-load <服务名>` 只在当前会话暴露对应的工具；`/mcp-unload <服务名>` 停止后续暴露。加载不会启动一个新服务进程，不影响其他会话，不改变 DSH 权限或清除历史。插件启用前已打开的会话建议重建。
3. 在 Skills 标签选择工作区会话，查看宿主实际提供给用户的技能，或定位 `SKILL.md`。使用 DSH 原生命令 `/技能名` 调用。对于可写的本地技能，可以在自己的编辑器里设置 frontmatter 的 `disable-model-invocation: true`，保持 `user-invocable` 启用；刷新后应显示「仅手动」。插件不自动修改技能文件。

候选版的 MCP 页面支持查看、添加、基本编辑、启停和测试连接。暂不支持删除、OAuth/密钥编辑、技能新建或写入，以及聊天内的图形加载按钮；聊天采用原生斜杠命令。模型侧工具定义的懒加载并不等于进程冷启动。对于支持持久工具声明的路由，卸载不承诺历史声明从服务端缓存或旧请求中消失。

[产品需求](docs/PRD.md) · [技术设计](docs/DESIGN.md) · [验收记录](docs/VALIDATION.md)
