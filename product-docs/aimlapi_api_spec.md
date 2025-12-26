# API 规范与前后端责任划分（草案）

目的
- 将 Playground 与站点中所有关键交互拆分为前端与后端职责，并为后端列出必须实现的接口（含方法、请求/响应示例、错误码与非功能性要求），便于后续生成 OpenAPI 与 mock server。

1. 前端职责（UI 层）
- 界面渲染、交互绑定、输入校验与无障碍（A11y）。  
- Composer 行为、预设（Prompt chips）、消息流渲染、消息操作（复制、重发、删除）、附件缩略与本地导出。  
- 本地会话保存（localStorage）、会话列表展示与简单导入/导出。  
- 发起后端请求（HTTP / SSE / WebSocket），显示 loading、错误与重试提示；在需要时展示模态或吐司反馈。  

2. 后端职责（服务层）
- 身份鉴权与 API Key 管理。  
- 请求代理：对接下游模型提供商并对请求做鉴权、限流、签名与错误转换。  
- 流式支持：通过 SSE 或 WebSocket 转发下游增量输出。  
- 会话持久化、使用统计、配额/限流、附件存储与管理操作接口（管理员权限）。  
- 提供健康检查、指标与日志接口以便运维监控。

3. 必要接口列表（最小可用集合）

认证与用户
- POST /api/v1/auth/login
  - 请求：{ "username":"", "password":"" }
  - 响应：{ "token":"<jwt或session>", "user": { "id":"", "name":"" } }
  - 错误：401

- GET /api/v1/auth/me
  - 描述：返回当前用户信息
  - 响应：{ "id":"", "name":"", "email":"" }

API Key 管理
- GET /api/v1/api-keys
  - 响应：[{ "id":"", "name":"", "created":"", "scopes": [] }]

- POST /api/v1/api-keys
  - 请求：{ "name":"", "scopes":["playground"] }
  - 响应：{ "id":"", "key":"<one-time-key>", "created":"" }

- DELETE /api/v1/api-keys/{id}
  - 响应：204

模型能力
- GET /api/v1/models
  - 响应：[{ "id":"gpt-4o", "provider":"openai", "type":"chat", "capabilities":["chat","code"], "meta":{}}]

- GET /api/v1/models/{id}
  - 响应：{ "id":"", "params":{ "maxTokens":64000, "temp":[0,1] }, "examples":[...] }

Playground：请求/流式/代理
- POST /api/v1/playground/complete
  - 请求：{ "model":"", "messages":[{ "role":"user","content":"" }], "params":{ "maxTokens":1000 } }
  - 响应：{ "id":"", "output":"完整文本" }

- POST /api/v1/playground/stream  (或使用 /playground/complete?stream=true + SSE/WebSocket)
  - 建立流式连接后，服务器按事件推送增量片段；最终返回 done 标志。
  - 建议事件格式：{ "type":"chunk","data":"..." }，最终事件 { "type":"done" }

会话管理
- POST /api/v1/sessions
  - 请求：{ "title":"", "model":"", "messages":[...] }
  - 响应：{ "id":"session_1" }

- GET /api/v1/sessions
  - 响应：[{ "id":"", "title":"", "created":"" }]

- GET /api/v1/sessions/{id}
  - 响应：{ "id":"", "messages":[...], "meta":{...} }

- DELETE /api/v1/sessions/{id}
  - 响应：204

- GET /api/v1/sessions/{id}/export?format=json|txt
  - 返回导出文件流

附件上传
- POST /api/v1/uploads
  - multipart/form-data file=...
  - 响应：{ "url":"https://.../file.jpg", "type":"image/jpeg", "size":12345 }

使用统计 / 配额
- GET /api/v1/usage?from=YYYY-MM-DD&to=YYYY-MM-DD
  - 响应：{ "per_model": [...], "totals": {...} }

- GET /api/v1/quotas
  - 响应：{ "gpt-4o": { "limit":1000000, "used":12345 } }

管理/运维
- GET /api/v1/admin/health
  - 响应：{ "ok": true, "providers": { "openai": "ok" } }

4. 认证、错误与速率限制（前端对接要点）
- 所有受保护接口要求 `Authorization: Bearer <API_KEY>` 或 session cookie。  
- 前端应统一处理错误码：401/403/429/5xx，并在 UI 提供明确说明与下一步操作（例如联系管理员、稍后重试）。  
- 建议后端在 429 响应中返回 Retry-After header，前端据此控制退避重试策略。

5. 非功能性要求（API）
- 延迟：普通非流式请求 < 500ms；流式连接应在 < 1s 建立并尽快传输首段。  
- 安全：传输层 TLS，凭证加密存储，日志脱敏。  
- 可观测性：暴露请求率、错误率、平均延迟、下游 provider 状态等指标。

下一步建议
- 我可以基于上述清单生成 OpenAPI (YAML) 草案并启动一个轻量 mock server（Express/Node）用于前端集成测试。是否继续生成 OpenAPI 草案与 mock 实现？


