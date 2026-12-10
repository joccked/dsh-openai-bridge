# OpenAI Bridge API

基础路径为 `http://127.0.0.1:8787/v1`。除 `/health` 外的公共接口都要求 `Authorization: Bearer <key>`。响应带 `X-Request-Id`，Managed Chat 另带 `X-Session-Id`。时间戳中 Chat Completions 的 `created` 使用 Unix 秒，会话的 `created_at`、`last_active_at` 使用 Unix 毫秒。

## 路由

| 方法 | 路径 | 行为 |
|---|---|---|
| GET | /health | 监听器就绪时返回 200 与 status=ok |
| GET | /v1/models | OpenAI list，模型 ID 是分别进行 URI 编码的 Provider 和模型原始 ID，以 / 分隔 |
| GET | /v1/agent-presets | 官方注册表中的 ID、可选名称和描述、is_default，以及不可用项的 broken 诊断 |
| POST | /v1/chat/completions | 执行聊天，返回 completion 或 SSE |
| POST | /v1/sessions | 创建并返回 201，可以传 session_id、model、agent_preset、reasoning_effort、max_tokens |
| GET | /v1/sessions | 当前客户端的映射，按最后活动时间倒序 |
| GET | /v1/sessions/{id} | 会话配置和状态 |
| GET | /v1/sessions/{id}/messages | 成功提交的 OpenAI 消息快照，可直接用作下轮 messages 的前缀 |
| POST | /v1/sessions/{id}/cancel | 取消本客户端正在运行的桥接轮次，提交取消成功后返回 canceling |
| POST | /v1/sessions/{id}/close | 排队等待当前操作结束后释放该 Agent，保留映射和历史 |
| POST | /v1/sessions/{id}/reset | 保留外部 ID 和选择，换用新的原生 Session，清空同步快照和回执 |
| DELETE | /v1/sessions/{id} | 关闭 Handle，删除本客户端映射、同步快照及回执。DSH 原生日志保留 |

空操作请求可无请求体或使用 `{}`。会话 ID、客户端标识、幂等键接受 1–128 个 ASCII 字母、数字、下划线、点、波浪线和连字符。外部 ID 按密钥所属客户端划分命名空间。请求无法指定客户端身份。不同客户端可分别创建同名会话。

## Chat 请求

| 字段 | One-shot | Managed |
|---|---|---|
| model | 精确的目录 ID；可使用已配置默认值 | 可切换；省略时沿用会话模型 |
| messages | 非空数组；支持 system、user、assistant，content 为字符串 | 完整已提交前缀和新增 user 输入；首次可导入 system 前导消息和历史对话，最后一条须为 user |
| stream | 默认 false，true 时输出 SSE | 同左 |
| temperature | 0–2，映射到 GenerateOptions.temperature | 返回 400，宿主无受支持的逐请求覆盖 API |
| max_tokens | 正整数，映射到 maxTokens | 创建时固定；后续可省略或重申相同值 |
| stop | 非空字符串或 1–4 个非空字符串 | 返回 400，宿主无受支持的逐请求覆盖 API |
| reasoning_effort | 从精确模型元数据校验，映射到 reasoningEffort | 相同模型可继承上次选择，切换后重新验证 |
| context_mode | none | managed |
| session_id | 返回 400 | 可省略，服务器生成；也可用 X-Session-Id |
| agent_preset | 返回 400 | 创建前解析并在 setup 时挂载，恢复时重新挂载原选择 |

模式优先级为 `X-Context-Mode`、请求体 `context_mode`、插件默认值。同一请求中 header 与 body 提供不同的 Session ID 会返回 400。One-shot 有 system 消息时使用请求值，否则使用配置的默认 system prompt。工具声明、图像、结构化输出、`n`、`stream_options` 等未实现的请求字段及消息属性均返回参数错误。

```python
import os
from openai import OpenAI
api = OpenAI(base_url=os.environ["OPENAI_BASE_URL"], api_key=os.environ["OPENAI_API_KEY"])
model = api.models.list().data[0].id
reply = api.chat.completions.create(
    model=model, messages=[{"role": "user", "content": "你好"}],
    temperature=0.3, max_tokens=128, stop=["<END>"],
    extra_body={"context_mode": "none"},
)
print(reply.choices[0].message.content)
```

非流式响应含 id、object、created、model、choices、usage。finish_reason 为 stop 或 length，原生失败或取消走错误路径。usage 的 prompt_tokens 包含缓存读写；Managed 汇总本轮已提交 assistant 消息的用量。适配器未提供计数时相应计数为 0。多步 Agent 的可见文本按步骤顺序拼接，工具执行和推理内部事件保留在 DSH 中。

SSE 使用 `Content-Type: text/event-stream`，每帧以两个换行结束。第一帧声明 assistant 角色，后续帧使用 `choices[0].delta.content`，成功终帧使用空 delta 与 finish_reason，最后为 `data: [DONE]`。已开始传输时出错会发送 OpenAI error 对象再结束流；客户端应丢弃该次未提交的文本。

## 历史同步、恢复和重试

1. 调用者可以预先创建会话；也可以在首次 Managed Chat 中携带新外部 ID。桥接为每个映射分配独立的随机原生 SessionId。
2. 首轮支持导入过去的 user/assistant 文本与开头的 system 消息。桥接通过 create 的 seed 参数按顺序导入历史，保留角色和文本，用原生回合与步骤边界表示导入记录。导入的 assistant 消息缺少原 Provider 元数据，使用 external/unspecified 标记。显式预建的空会话首次导入历史时，会原子替换为带 seed 的原生会话并保留外部 ID。最终 user 消息通过 followup 发起本轮。开头的 system 文本作为 Agent 局部 prompt section，并在恢复时重新挂载。运行中的会话只接受已提交快照之后的新增 user 输入。
3. 后续请求传入完整消息历史，包含桥接实际返回的 assistant 文本。服务器对每条消息的角色和文本进行 SHA-256 指纹校验，并检查原生日志边界。改写、乱序、截断、漏掉 assistant 回复或在 DSH 另一入口追加对话都会触发 409。需要重置或使用新会话。
4. 同一客户端、同一外部 ID 的调用串行。其他会话可并行。Agent 释放或进程重启后按持久化映射 resume。若恢复遇到原生错误，桥接保留现有映射；运行状态异常时可重置。
5. Managed Chat 可发送 `Idempotency-Key`。首次请求与网络重试使用同一个键、相同内容；新逻辑请求换新键。同一键与不同请求内容返回 409，成功重试复用原 completion ID。JSON 与 SSE 可交叉重放。无外部 Session ID 时，相同客户端和幂等键可定位同一次自动创建。One-shot 不保存幂等回执。
6. 桥接在驱动原生 Agent 前提交未完成标记，成功后先 flush 原生 Session，再以 SQLite 事务提交快照和回执。取消、部分失败或进程在两次提交间退出会留下 conflict，禁止自动重跑可能已产生业务副作用的任务。检查相关业务状态后可 reset。幂等键不作为工厂设备的事务号或审批凭证。

```sh
BASE="${OPENAI_BASE_URL:-http://127.0.0.1:8787/v1}"
AUTH="Authorization: Bearer $OPENAI_API_KEY"
# MODEL 填 /models 返回的精确 ID
curl -fsS -H "$AUTH" -H 'Content-Type: application/json' "$BASE/sessions" \
  -d "$(jq -n --arg m "$MODEL" '{session_id:"line-a",model:$m}')"
curl -fsS -H "$AUTH" -H 'Content-Type: application/json' \
  -H 'X-Context-Mode: managed' -H 'X-Session-Id: line-a' -H 'Idempotency-Key: turn-1' \
  "$BASE/chat/completions" -d '{"messages":[{"role":"user","content":"概述当前任务"}]}'
curl -fsS -X POST -H "$AUTH" "$BASE/sessions/line-a/close"
# 使用同一密钥和外部 ID，带完整前缀的新消息将恢复原生 Agent
curl -fsS -H "$AUTH" "$BASE/sessions/line-a/messages" | \
  jq '{context_mode:"managed",session_id:"line-a",messages:(.data + [{role:"user",content:"展开说明"}])}' | \
  curl -fsS -H "$AUTH" -H 'Content-Type: application/json' "$BASE/chat/completions" -d @-
curl -fsS -X POST -H "$AUTH" "$BASE/sessions/line-a/reset"
curl -fsS -X DELETE -H "$AUTH" "$BASE/sessions/line-a"
```

## 错误与版本差异

所有错误使用 `{"error":{"message":"…","type":"…","param":null,"code":"…"}}`。参数错误通常带具体字段。401 表示无效密钥，403 表示拒绝浏览器 Origin，404 包括当前客户端不可见的会话，409 包括历史、幂等及取消冲突，413 表示请求体过大，429 表示限流或活动 Agent 已满，504 表示请求超时。响应及管理通道都不回显认证头。

核对基线为 DSH `9c2670d3bce5275e0d1610272958121af87787bb` 与 npm `0.2.2-rc.5`，QQBot 参考版本为 `2ff091ccda0fef6467b184ccc0998768d461182b`。

- AgentRegistry 的 create/resume 返回 AgentHandle，dispose 位于 Handle；followup 返回 void。桥接以用户消息 ID 关联 inbox/claimed，以 SessionId、turn、attemptId 过滤实时输出，并用 session/event 的 assistant/message 和 turn/end 核对结果。
- AgentOptions.maxTokens 为创建期输出控制，路由与推理等级由 agent.model.select 管理。官方已弃用 agent/request 参数覆盖。Managed 对不支持的采样参数返回明确错误。
- 可选推理强度来自 llm.resolveModelInfo(provider, model).reasoning.efforts；模型列表来自 listProviders 和 listModels。Preset 组合注册来自 agentPresets，创建 metadata 记录所选 preset，setup 中调用 mount。
- 官方 SessionPersistence 提供 create/open/stat/list/flush，没有跨后端物理删除 API。reset 和 delete 仅解除桥接对旧日志的可达性，close 仅释放 Agent。恢复附加的 session/end-seed 是生命周期边界，允许它出现在快照之后。
- Host / Client 使用独立 TypeScript 编译环境。客户端由模块加载器执行，页面注册在 settings.section，管理调用通过 owner-only 的 Connection fetch 路由。

- 该版本使用 `llm.listModels(provider)` 校验精确模型 ID。历史校验使用持久化服务的只读 Handle，读取前调用原生 flush；若持久化事件缺失或原生边界变化，拒绝继续写入。
