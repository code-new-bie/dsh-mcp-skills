# DSH MCP 与 Skills

在 DeepSeek Harness 的「设置」中增加 **MCP 与 Skills** 页面，继续使用宿主的 MCP 连接、工具执行和 Skills 加载。

## v0.1.0-rc.4 候选版

首个验证目标是 **DSH Desktop 0.2.2-rc.5**。已在 Linux 使用同版本宿主验证会话级 MCP 工具定义隔离；Windows 界面、真实模型路由和远程 MCP 实机尚未验收。建议先在测试环境使用。

### 安装

在 DSH Desktop 的「插件 → 添加插件」使用 GitHub 安装地址（下方候选分支只用于测试）：

```text
github:code-new-bie/dsh-mcp-skills#candidate/v0.1.0-rc.4
```

也可以选择同版本本地 TGZ。安装后到「设置」找 **MCP 与 Skills**；只在入口未出现时再重启宿主。已有早期候选版且「已安装」未提供此 Git 候选的更新入口时，先保留现有按需设置。也可用 Desktop 自带的 `resources/runtime/cli/bin/dsh.cmd` 更新：完全退出 Desktop，运行该命令的 `plugin --profile desktop add <上面的 GitHub 地址>`，再打开 Desktop。不要用全局 npm 安装的 dsh 代替。

### 使用

1. 在「设置 → MCP 与 Skills」的 MCP 标签添加服务器。用单选在本地 stdio、HTTP 之间切换；也可以粘贴单条 MCP JSON 自动填表。确认后保存，新增默认停用。密钥和高级配置继续由 DSH 管理。
2. 每个服务器可选「常驻」「手动按需」或「自动按需」。手动模式用 `/mcp-load <服务名>`；自动模式让模型按需在当前会话加载已连接的服务，无需输入命令。它不会启动进程、调用服务工具或跳过审批。用 `/mcp-status` 查看，`/mcp-unload <服务名>` 从当前会话卸载并阻止自动重新加载；手动加载可恢复。旧配置不自动改模式。
3. Skills 跟随当前普通会话的工作区，不另设会话下拉。可写的本地用户／项目技能可以停用，停用同时关闭模型和 `/技能名` 调用；重新启用恢复原调用策略。「仅手动」不是停用；只读来源不改。停用用户技能会影响共享该文件的其他工作区，已有会话消息不变。

候选版的 MCP 页面支持查看、添加、基本编辑、启停和测试连接。暂不支持删除、OAuth/密钥编辑、技能新建和正文编辑，以及聊天内的图形加载按钮；聊天采用原生斜杠命令。模型侧工具定义的懒加载并不等于进程冷启动。对于支持持久工具声明的路由，卸载不承诺历史声明从服务端缓存或旧请求中消失。

[产品需求](docs/PRD.md) · [rc.4 设计](docs/RC4-DESIGN.md) · [rc.4 任务](docs/RC4-TASKS.md) · [验收记录](docs/VALIDATION.md)
