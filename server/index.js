const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));

const PORT = process.env.PORT || 3001;

// In-memory stores for demo
const MODELS = [
  { id: 'gpt-4o', provider: 'mock', type: 'chat', capabilities: ['chat','code','image'], description: 'Mock GPT-4o' },
  { id: 'gpt-4o-mini', provider: 'mock', type: 'chat', capabilities: ['chat'] }
];

let sessions = []; // { id, created, model, tokens, conv }

function sleep(ms){ return new Promise(r=>setTimeout(r, ms)); }

app.get('/api/v1/models', (req, res) => {
  res.json(MODELS);
});

// Non-streaming chat completions (mock)
app.post('/api/v1/chat/completions', async (req, res) => {
  try {
    const { model, messages, max_tokens, temperature } = req.body || {};
    const prompt = (messages && messages.length) ? messages.map(m=>m.content).join('\n') : '';
    // simulate processing delay
    await sleep(200);
    const text = `（来自 mock ${model || 'model'} 的回复）\n已收到：${prompt}\n示例函数：\nfunction demo(){ console.log('ok'); }`;
    const response = {
      id: `mock_${Date.now()}`,
      object: 'chat.completion',
      created: Math.floor(Date.now()/1000),
      model: model || 'mock',
      choices: [{ index:0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }]
    };
    res.json(response);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  }
});

// SSE streaming endpoint (POST with JSON body)
app.post('/api/v1/playground/stream', (req, res) => {
  // SSE headers
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive'
  });
  res.flushHeaders();

  const { model, messages } = req.body || {};
  const prompt = (messages && messages.length) ? messages.map(m=>m.content).join('\n') : '';
  const full = `【${model || 'mock'}】流式回复：\n回应：${prompt}\n示例代码：\nfunction demo(){ console.log('stream'); }`;

  let i = 0;
  const interval = setInterval(() => {
    if (i >= full.length) {
      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      clearInterval(interval);
      res.end();
      return;
    }
    const chunk = full.slice(i, i+40);
    res.write(`data: ${JSON.stringify({ type: 'chunk', data: chunk })}\n\n`);
    i += 40;
  }, 120);

  // on client disconnect
  req.on('close', () => {
    clearInterval(interval);
  });
});

// Sessions
app.post('/api/v1/sessions', (req, res) => {
  const { title, model, messages } = req.body || {};
  const id = Date.now();
  const s = { id, created: new Date().toISOString(), title: title || `会话 ${id}`, model: model || '', messages: messages || [] };
  sessions.unshift(s);
  res.json({ id: s.id, created: s.created });
});

app.get('/api/v1/sessions', (req, res) => {
  res.json(sessions.map(s=>({ id: s.id, title: s.title, created: s.created })));
});

app.get('/api/v1/sessions/:id', (req, res) => {
  const id = Number(req.params.id);
  const s = sessions.find(x=>x.id===id);
  if (!s) return res.status(404).json({ error: 'not_found' });
  res.json(s);
});

app.delete('/api/v1/sessions/:id', (req, res) => {
  const id = Number(req.params.id);
  sessions = sessions.filter(x=>x.id!==id);
  res.status(204).end();
});

app.listen(PORT, () => {
  console.log(`Mock server listening at http://localhost:${PORT}`);
  console.log('Endpoints: GET /api/v1/models, POST /api/v1/chat/completions, POST /api/v1/playground/stream');
});


