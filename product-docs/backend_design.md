# 后端设计：OpenAI 兼容代理与模型配置管理（草案）

目标
- 为现有前端（Playground）提供一个后端服务，满足：  
  1) 兼容 OpenAI 风格的 API，前端可直接调用类似 `/v1/chat/completions` 的接口；  
  2) 能代理并路由到多个下游模型提供商（OpenAI、Anthropic、Google 等）；  
  3) 提供管理员界面用于管理“模型配置”（provider、mapping、速率限制、默认参数、启/停）；  
  4) 支持流式（SSE 或 WebSocket）和非流式响应、会话持久化、使用统计与配额。

高层架构
- API 网关 / 身份层：验证请求（API Key / JWT / SSO），简单身份与权限。  
- 路由层（Proxy Controller）：接收 OpenAI 风格请求，解析模型标识与参数，选择合适的模型配置并路由到下游 provider（provider adapter）。  
- Provider Adapter：每个下游 provider 的小模块，负责把通用请求转换为 provider-specific 请求，处理签名、限流、错误转换和响应标准化（含流式转发）。  
- 管理服务（Admin UI + 管理 API）：管理 model configs、provider credentials、rate limits、默认参数与分组。此服务仅对运维/管理员可见。  
- 数据存储：关系数据库（Postgres），用于存储用户、api_keys、sessions、model_configs、usage。可选对象存储（S3）用于附件。  
- 监控与限流：使用 Redis 实现计数器与速率限制（滑动窗口/令牌桶），记录调用量与用量。

数据库 schema（简化）
- users (id, name, email, role, created_at)  
- api_keys (id, user_id, key_hash, scopes, revoked, created_at)  
- providers (id, name, base_url, credentials_json, enabled, created_at)  
- model_configs (id, provider_id, provider_model_id, public_name, type, default_params(json), rate_limit_policy_id, enabled, priority, created_at)  
- sessions (id, user_id, title, model_config_id, messages(json), created_at, updated_at)  
- usage (id, user_id, model_config_id, tokens_used, request_count, date)

核心 API 设计（OpenAI 兼容风格）
（建议前缀 /api/v1/ 以隔离内部实现；对外暴露 /v1/ 兼容路由）

- POST /api/v1/chat/completions
  - 描述：OpenAI Chat Completions 兼容端点（非流式）。  
  - 请求体（示例）：
  ```json
  {
    "model": "gpt-4o",
    "messages": [{"role":"user","content":"Hello"}],
    "max_tokens": 1000,
    "temperature": 0.2,
    "stream": false
  }
  ```
  - 后端逻辑：
    1. 鉴权并检查配额/限流；  
    2. 查询 model_configs 表匹配 `model`（可按 public_name 或 alias 匹配）；  
    3. 应用 model 默认参数与前端传入参数合并；  
    4. 使用对应 provider adapter 发起请求（可能是同步 complete 或在子请求中聚合）；  
    5. 标准化响应并返回给前端；记录 usage（tokens）。  
  - 响应（示例）：
  ```json
  {
    "id":"req_abc123",
    "object":"chat.completion",
    "created": 1690000000,
    "model":"gpt-4o",
    "choices":[{"index":0,"message":{"role":"assistant","content":"Hi"},"finish_reason":"stop"}]
  }
  ```

- POST /api/v1/chat/stream (或 /api/v1/chat/completions?stream=true)
  - 描述：建立 SSE 或 WebSocket 流式连接，逐段传输增量响应。  
  - 请求握手包含同上 body；后端打开到 provider 的流式连接并把事件逐段转发给客户端（保持统一的事件格式）。  
  - 流事件建议格式（SSE data 字段为 JSON）：  
    - { "type":"chunk","data":"..." }  
    - { "type":"meta","usage":{...} }  
    - { "type":"done" }

- 会话管理（与前端保存/加载集成）
  - POST /api/v1/sessions  — 保存会话（用户可选）  
  - GET /api/v1/sessions — 列表  
  - GET /api/v1/sessions/{id} — 读取  
  - DELETE /api/v1/sessions/{id} — 删除

- 管理 API（仅管理员）
  - GET /api/v1/admin/models — 列出 model_configs  
  - POST /api/v1/admin/models — 创建 model config  
  - GET /api/v1/admin/models/{id} — 详情  
  - PATCH /api/v1/admin/models/{id} — 更新（启/停、默认参数、rate limits、priority）  
  - DELETE /api/v1/admin/models/{id} — 删除  
  - POST /api/v1/admin/providers — 增加 provider（保存 credentials_json 加密）  
  - GET /api/v1/admin/usage — 查询使用统计（支持按 model/user/日期聚合）

Provider Adapter（示例）
- 每个 provider adapter 必须实现：  
  - translateRequest(unifiedPayload) -> providerPayload  
  - translateResponse(providerResponse) -> unifiedResponse  
  - openStream(unifiedPayload, clientStream)  // 对流式的桥接
- 适配器职责：签名/密钥注入、错误码映射、速率限制回退策略（降级或轮询到其他 provider）。

安全与密钥
- 保存用户 API Keys 时只存 key_hash（一次性 key 原文仅在创建时展示）。  
- Provider 凭证存储加密（KMS 或至少环境变量加密）。  
- Admin 接口仅在内网或通过强鉴权访问。

示例：将前端请求路由到 provider
1. 收到 POST /api/v1/chat/completions {model:"gpt-4o",...}  
2. DB 查找 model_configs WHERE public_name = 'gpt-4o' -> 得到 provider_id=2, provider_model_id="o3-pro"  
3. 合并 default_params 与用户 params  
4. adapter = getAdapter(provider.name) -> adapter.call(provider_model_id, providerPayload)  
5. adapter 返回 providerResponse -> translateResponse -> forward to client

运维建议
- 日志：记录 request_id（trace id）、user_id、model_config_id、latency、downstream provider、tokens。  
- 指标：按 model/用户统计请求速率、错误率、平均延迟并发布到 Prometheus。  
- 回退：当 provider 不可用时，可基于 model_configs 的 priority 找到下一个 provider 做降级调用。

Admin UI（简要页面说明）
- 模型列表页：表格展示 model_configs（id、public_name、provider、provider_model_id、enabled、priority、默认参数），支持搜索/排序/启停按钮。  
- 模型编辑页：表单编辑 default_params（JSON 编辑器 或 字段化表单）、速率限制、测试调用（实时结果面板）、保存/启用/禁用。  
- Provider 管理页：添加 provider、填写 base_url、凭证、连接测试按钮（测试 1 次 token fetch）。  
- Usage 页：展示折线图（按日）、表格（按 model 或 user）与导出 CSV 功能。

交付与里程碑建议
1. 提案评审（文档确认）  
2. 实现认证、模型配置 DB 与 Admin UI（最小可用）  
3. 实现 proxy 完整的 non-streaming 调用与 usage 记录  
4. 增加流式（SSE/WebSocket）支持与 provider adapters（一个 provider 的实现）  
5. 监控、速率限制与回退策略完善

下一步
- 我可以基于此文档生成 OpenAPI 草案（YAML），并实现一个轻量 Express mock server（包含 admin endpoints 与一个 provider adapter 的示例），以便前端直接对接测试。需要我先生成 OpenAPI 还是直接实现 mock server？  

