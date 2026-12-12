# DSH MCP 与 Skills

在 DeepSeek Harness 的「设置」中增加 **MCP 与 Skills** 页面，继续使用宿主的 MCP 连接、工具执行和 Skills 加载。

## v0.1.0-rc.3 候选版

首个验证目标是 **DSH Desktop 0.2.2-rc.5**。已在 Linux 使用同版本宿主验证会话级 MCP 工具定义隔离；Windows 界面、真实模型路由和远程 MCP 实机尚未验收。建议先在测试环境使用。

### 安装

在 DSH Desktop 的「插件 → 添加插件」使用 GitHub 安装地址（下方候选分支只用于测试）：

```text
github:code-new-bie/dsh-mcp-skills#candidate/v0.1.0-rc.3
```

也可以选择同版本本地 TGZ。安装后到「设置」找 **MCP 与 Skills**；只在入口未出现时再重启宿主。已有早期候选版 且「已安装」未提供此 Git 候选的更新入口时，先保留现有按需设置。也可用 Desktop 自带的 `resources/runtime/cli/bin/dsh.cmd` 更新：完全退出 Desktop，运行该命令的 `plugin --profile desktop add <上面的 GitHub 地址>`，再打开 Desktop。不要用全局 npm 安装的 dsh 代替。

### 使用

1. 在「设置 → MCP 与 Skills」打开 MCP 标签。「添加服务器」在原列表上方展开表单；配置不可用时会显示原因。添加服务器默认停用；确认连接配置后显式启用。已经配置的服务器可以标记为「按需」，普通服务器保持原行为。
2. 新建会话。用 `/mcp-status` 查看按需服务，用 `/mcp-load <服务名>` 只在当前会话暴露对应的工具；`/mcp-unload <服务名>` 停止后续暴露。加载不会启动一个新服务进程，不影响其他会话，不改变 DSH 权限或清除历史。插件启用前已打开的会话建议重建。
3. 在 Skills 标签默认查看当前普通会话（没有当前会话时用最近普通会话），也可切换。按 DSH 登记的来源分组：全局 / 内置、用户、项目、自定义目录与运行时。来源和「仅手动」独立显示。可定位技能文件。使用 DSH 原生命令 `/技能名` 调用。对于可写的本地技能，可以在自己的编辑器里设置 frontmatter 的 `disable-model-invocation: true`，保持 `user-invocable` 启用；刷新后应显示「仅手动」。插件不自动修改技能文件。

候选版的 MCP 页面支持查看、添加、基本编辑、启停和测试连接。暂不支持删除、OAuth/密钥编辑、技能新建或写入，以及聊天内的图形加载按钮；聊天采用原生斜杠命令。模型侧工具定义的懒加载并不等于进程冷启动。对于支持持久工具声明的路由，卸载不承诺历史声明从服务端缓存或旧请求中消失。

[产品需求](docs/PRD.md) · [技术设计](docs/DESIGN.md) · [验收记录](docs/VALIDATION.md)
