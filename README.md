# dsh-openai-bridge

GitHub 安装命令（选择对应的 DSH profile）

```powershell
dsh plugin --profile desktop add github:joccked/dsh-openai-bridge
```

把 DeepSeek Harness 的模型和 Agent 暴露给 OpenAI Chat Completions 客户端。插件可安装到 DSH profile，使用一个 Node HTTP 监听器和 DSH Settings 页面。源码和发布包针对 **DSH 0.2.2-rc.5、Cordis 4.1.0、Schemastery 3.19.0、Node.js 24.9.0+**。这是独立开发的插件，发布包由本项目构建。

## 安装与启动

1. 确认 `dsh --version` 为 `0.2.2-rc.5`，`node --version` 为 24.9.0 或以上。如果需要单独安装本次验证使用的宿主，可运行 `npm install --prefix ./bridge-runtime @deepseek-ai/dsh@0.2.2-rc.5`，下列命令的 `dsh` 换成 `./bridge-runtime/node_modules/.bin/dsh`。
2. 从交付目录执行以下命令。CLI 负责把 bundle 加入 web profile。已有 0.1.0 的同一 profile 可直接安装此包覆盖，保留 profile 与插件数据。安装前退出正在运行的 Web profile，安装后重新启动。

   ```sh
   dsh plugin --profile web add ./dsh-openai-bridge-0.1.2.tgz
   dsh web
   ```

3. 在 DSH 的“设置 → 模型”中配置供调用的 Provider。打开“设置 → OpenAI Bridge → 服务配置”，输入客户端标识，确认生成密钥，立即复制到调用方的密钥存储。每个业务客户端使用独立标识。轮换同一标识的密钥后，其会话继续可用。
4. 在“模型配置”选择默认模型和该模型公布的推理等级，保存。调用方也可从 `GET /v1/models` 读取 ID 并逐请求指定模型。
5. 用以下命令确认监听器与鉴权。默认地址为 `127.0.0.1:8787`，默认模式为 `none`。

   ```sh
   export OPENAI_BASE_URL=http://127.0.0.1:8787/v1
   # 将界面中一次性显示的密钥存入环境变量 OPENAI_API_KEY
   curl -fsS http://127.0.0.1:8787/health
   curl -fsS "$OPENAI_BASE_URL/models" -H "Authorization: Bearer $OPENAI_API_KEY"
   ```

### 运行示例

```sh
python -m pip install openai httpx
python examples/python.py
dotnet run --project examples/BridgeExample.csproj
```

两个示例均执行 One-shot、创建 Managed 会话、提交消息、关闭 Agent、恢复、重置和删除。可用 `BRIDGE_MODEL` 指定模型。Python 使用标准 OpenAI SDK 并打印 SSE 增量，.NET 10 使用系统自带的 HttpClient。

## 配置与数据

客户端列表、API Key 摘要、会话路由、历史同步快照和请求回执保存在 `<profile>/openai-bridge/bridge.sqlite`。每个密钥由 32 字节系统随机数生成，数据库只保存 SHA-256 摘要。DSH 原生事件与执行历史由 profile 的 Session 持久化服务保存。备份或迁移时，应先关闭宿主，再一起保存 profile、桥接数据库及 DSH 的 Session 后端数据。快照含明文对话，应限制数据目录的操作系统访问权限。

桥接使用 Node 自带的 SQLite 事务与独立的数据库写锁，每个数据目录允许一个桥接实例。无 profile 的自定义宿主需在插件行配置绝对路径 `dataDir`。设置页的监听参数、限流、超时和默认值通过 DSH Settings 写回当前 profile。更改监听地址或启停服务会终止原有监听器上的请求。

默认每客户端每分钟 120 次请求，请求体 1 MiB，超时 120 秒，最多 16 个活动 Agent，闲置 10 分钟回收。对外部署应使用 HTTPS 反向代理或受控内网，流式反代须关闭响应缓冲并配置足够长的读取超时。API 端口拒绝携带 Origin 的浏览器请求。管理功能只在宿主的 owner Connection 通道提供。客户端隔离覆盖桥接 API，会话内的工具、文件权限、审批及设备操作授权仍由部署的 DSH preset 和业务系统控制。

## 构建与验证

```sh
npm ci
npm run typecheck
npm run build
npm test
npm pack
```

类型检查分别使用 Host 和 Client 配置，启用 strict，并检查第三方声明。发布包复用宿主的 Cordis、DSH 服务、React 与 UI primitives。测试使用真实的 Cordis、DSH Agent Loop、Preset 注册表、LLM Runtime 和 JSONL 后端，只用本地确定性适配器替代上游模型网络服务。

- 接口、错误、同步和版本差异见 [API 文档](docs/API.md)。
- 完整源码交付目录另附验证记录及原生 Settings 截图。

## 0.1.2 桌面端历史兼容

新建 Managed 会话时，插件在数据目录下按客户端标识的 SHA-256 创建 workspaces 子目录，并将绝对路径写入原生会话头 cwd。目录用于会话分组，不提供文件系统沙箱。桌面端须与 Bridge 使用同一个 DSH 实例和存储域。桌面端仅查看历史，直接在另一入口续写可能造成 Bridge 历史冲突。

在运行 Bridge 的机器退出对应的 DSH 实例并备份 profile 和会话目录。如果由 desktop profile 运行，在安装包目录执行：

    dsh plugin --profile desktop add ./dsh-openai-bridge-0.1.2.tgz

如果由 web profile 运行，使用上方 web 安装命令。只升级实际提供服务的 profile。重启后在调用端新建对话，发送一条消息后检查桌面历史。旧记录不修改。需要旧消息时，用原客户端密钥通过 GET /v1/sessions 列出外部 ID，再用 GET /v1/sessions/{id}/messages 读取已提交文本。不要把原生 bridge-... ID 当作外部 ID。
