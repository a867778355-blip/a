# aimlapi · gpt-4o 复刻（前端，内部部署）

这是一个静态前端复刻示例，用于快速还原目标页面的视觉与交互，已针对公司内部部署移除付费/订阅流程（不包含结算或发票功能）。该版本适用于内部测试与私有部署；如需对接外部计费请另行设计。

预览
- 本地预览（推荐）：在项目根目录运行：

```bash
python3 -m http.server 8000
```

- 打开 `http://localhost:8000/` 或 `http://localhost:8000/playground.html` 查看。

项目结构
- `index.html` — 主页
- `playground.html` — 演示页面（Playground）
- `css/styles.css` — 样式
- `js/main.js` — 简单交互（移动菜单、预设、发送等）
- `assets/` — 静态资源占位（logo、占位图标）

下一步
- 若你确认前端版本没问题，我会继续美化样式、替换真实图片与图标、并将交互增强为静态表单模拟（无需后端）。
# 开发服务器（mock backend）
此仓库包含一个轻量的 Express mock server，便于本地集成测试后端交互与 Admin API:

启动步骤：
1. 进入 `server/` 并安装依赖：

```bash
cd server
npm install
```

2. 启动 mock server（默认端口 3001）：

```bash
npm start
```

3. 前端已配置为调用 `/api/v1/...` 接口，mock server 将在 `http://localhost:3001` 提供这些端点；如需将前端直接指向 3001，请在浏览器中打开 `http://localhost:3001` 或修改前端 fetch 前缀（当前为相对路径，若服务器与静态文件不在同一端口，考虑设置代理）。



