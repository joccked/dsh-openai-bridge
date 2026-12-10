# dsh-openai-bridge 0.1.1 验证记录

2026 年 12 月 8 日，在 Linux 和 Node.js 24.22.3 上验证 DSH 0.2.2-rc.5。依赖包括 Cordis 4.1.0、Schemastery 3.19.0 和 TypeScript 5.9.3。对照源码为 [DSH 0.2.2-rc.5](https://github.com/deepseek-ai/deepseek-harness/tree/9c2670d3bce5275e0d1610272958121af87787bb)。

## 兼容性调整

- 模型目录使用该版本公开的 `listProviders()` 和 `listModels(provider)`，推理能力继续由 `resolveModelInfo()` 查询。
- Managed 会话校验先通过官方 Session Store 刷新数据，再用原生持久化的只读 Handle 验证事件边界。
- Settings 使用该版本的 UI primitives 根导出，并通过原生 Connection 管理路由保存设置。
- 依赖和 `engines.dsh` 与目标版本对齐。使用正常的 `dsh plugin --profile web add` 安装和启动，无需兼容性豁免。

## 结果

- `npm run build` 通过，包含 Host 与 Client 的严格 TypeScript 类型检查。
- `npm test` 通过 16 项，失败 0 项。覆盖两种模式、鉴权与隔离、SSE、取消、并发、重启恢复，并验证原生 Agent 在桥接外追加消息后返回 409。[自动化测试日志](test-results.txt)
- 使用发行包在 DSH 0.2.2-rc.5 Web profile 通过浏览器完成模型配置、密钥生成及脱敏、两种聊天模式和会话历史的验证。
- Python OpenAI SDK 示例及 .NET 10 示例可调用该版本的两种模式并完成会话操作。测试使用本地确定性模型适配器与真实 DSH 运行时。商业 Provider 在线推理及桌面客户端不在本次验证范围。

发布包 SHA-256 为 `5b52b6fe9f148527c44b04d076a54dfcac6dde5f70e4b8a145b78615adbf5bc8`。

[服务配置](screenshots/01-service.png) · [模型配置](screenshots/02-models.png) · [会话管理](screenshots/03-sessions.png) · [运行状态](screenshots/04-status.png)
