# 首版任务拆解

| 阶段 | 任务 | 候选版结果 |
| --- | --- | --- |
| P0 | 确认 rc.5 在 Agent 创建时可限定工具，在会话间隔离 | 真实 AgentLoop + 测试适配器验证，覆盖动态工具目录 |
| P1-A | 搭建 DSH 原生 MCP / Skills 双标签 | 已实现，Linux 宿主识别客户端模块，Windows 渲染待验收 |
| P1-B | MCP 列表、启停、基本配置和连接探测 | 已接官方 Remote / Config Forms；Windows 配置写入待验收 |
| P1-C | 会话内按需操作 | 已提供 `/mcp-load`、`/mcp-unload`、`/mcp-status`；暂不提供会话载入菜单 |
| P1-D | 浏览有效技能、原生手动加载 | 已接会话技能目录及文件定位；本候选不自动写 Skill 文件 |
| P2 | 生成候选 TGZ、校验和、Windows 验收 | 已打包；尚不能称为稳定版 |

不覆盖全局 YAML，不另起 MCP 运行时，不复制宿主 Skills 正文到模型提示词。剩余验收见 [VALIDATION.md](VALIDATION.md)。
