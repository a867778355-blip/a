document.addEventListener('DOMContentLoaded', function(){
  const menuToggle = document.getElementById('menuToggle');
  const mobileMenu = document.getElementById('mobileMenu');
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  menuToggle.addEventListener('click', function(){
    const expanded = mobileMenu.getAttribute('aria-hidden') === 'false';
    mobileMenu.setAttribute('aria-hidden', String(!expanded));
    mobileMenu.style.display = expanded ? 'none' : 'flex';
  });
 
  // copy example code to clipboard
  const copyBtn = document.getElementById('copyBtn');
  const codeSample = document.getElementById('codeSample');
  if (copyBtn && codeSample) {
    copyBtn.addEventListener('click', async function(){
      try{
        await navigator.clipboard.writeText(codeSample.innerText.trim());
        copyBtn.textContent = '已复制';
        setTimeout(()=> copyBtn.textContent = '复制', 1500);
      }catch(e){
        console.warn('copy failed', e);
      }
    });
  }
 
  // Playground interactions (if playground elements exist)
  const presets = document.querySelectorAll('.preset');
  const promptInput = document.getElementById('promptInput');
  const sendBtn = document.getElementById('sendBtn');
  const conversation = document.getElementById('conversation');
  const modelSelect = document.getElementById('modelSelect');
  const maxTokens = document.getElementById('maxTokens');
  const tokenValue = document.getElementById('tokenValue');

  if (presets && presets.length && promptInput) {
    presets.forEach(btn => {
      btn.addEventListener('click', () => {
        const text = btn.innerText.trim();
        // If preset has data-send attribute, send immediately; otherwise fill input
        if (btn.dataset.send === 'true') {
          promptInput.value = text;
          sendMessage();
        } else {
          promptInput.value = text;
          promptInput.focus();
        }
      });
    });
  }

  function appendMessage(text, sender = 'user') {
    if (!conversation) return;
    const el = document.createElement('div');
    const isCode = /\\n|\\{|\\}|\\(|\\)|`/.test(text);
    el.className = 'message ' + (sender === 'user' ? 'user' : 'assistant') + (isCode ? ' code' : '');
    // message content
    if (isCode) {
      const pre = document.createElement('pre');
      pre.textContent = text;
      el.appendChild(pre);
    } else {
      const p = document.createElement('div');
      p.textContent = text;
      el.appendChild(p);
    }

    // actions: copy and resend
    const actions = document.createElement('div');
    actions.className = 'msg-actions';
    const copyBtn = document.createElement('button');
    copyBtn.className = 'msg-action-btn';
    copyBtn.title = '复制';
    copyBtn.innerText = '复制';
    copyBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.innerText = '已复制';
        setTimeout(()=> copyBtn.innerText = '复制', 1200);
      } catch (err) {
        console.warn('copy failed', err);
      }
    });
    const resendBtn = document.createElement('button');
    resendBtn.className = 'msg-action-btn';
    resendBtn.title = '重发';
    resendBtn.innerText = '重发';
    resendBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      promptInput.value = text;
      promptInput.focus();
    });
    actions.appendChild(copyBtn);
    actions.appendChild(resendBtn);
    el.appendChild(actions);

    conversation.appendChild(el);
    conversation.scrollTop = conversation.scrollHeight;
  }

  // handle sending logic in a function so it can be called from presets
  function sendMessage() {
    const value = promptInput.value.trim();
    if (!value) return;
    appendMessage(value, 'user');
    promptInput.value = '';

    const model = (document.getElementById('modelSelect')||{}).value || 'gpt-4o';
    const tokens = (document.getElementById('tokenValue')||{}).textContent || 'auto';
    const temp = (document.getElementById('temperature')||{}).value || '0.2';

    const payload = {
      model,
      messages: [{ role: 'user', content: value }],
      max_tokens: Number(tokens) || 1000,
      temperature: Number(temp) || 0.2
    };

    // Try calling mock backend; fallback to client simulation on error/timeout
    const controller = new AbortController();
    const timeout = setTimeout(()=> controller.abort(), 8000);
    fetch('/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    }).then(r=> {
      clearTimeout(timeout);
      if (!r.ok) throw new Error('bad_response');
      return r.json();
    }).then(json => {
      const out = (json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) ? json.choices[0].message.content : (json.output || JSON.stringify(json));
      appendMessage(out, 'assistant');
    }).catch(err => {
      console.warn('backend call failed, fallback to local simulate', err);
      const reply = `【${model}】【temp:${temp}】【tokens:${tokens}】\\n回应：${value}\\n\\n示例代码：\\nfunction demo(){ console.log('ok'); }`;
      window.simulateStreamingReply(reply, {speed:12});
    });
  }

  if (sendBtn && promptInput) {
    sendBtn.addEventListener('click', sendMessage);

    promptInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendBtn.click();
      }
    });
  }

  // clear conversation
  const clearBtn = document.getElementById('clearBtn');
  if (clearBtn && conversation) {
    clearBtn.addEventListener('click', () => {
      conversation.innerHTML = '';
    });
  }

  // code toggle (UI only)
  const codeToggle = document.getElementById('codeToggle');
  if (codeToggle) {
    codeToggle.addEventListener('click', () => {
      codeToggle.classList.toggle('active');
      document.body.classList.toggle('show-code');
    });
  }

  if (modelSelect) {
    modelSelect.addEventListener('change', () => {
      const label = document.querySelector('.session-label');
      if (label) label.innerHTML = `<span class="dot"></span> ${modelSelect.value}`;
    });
  }

  function updateTokenLabel() {
    if (!maxTokens || !tokenValue) return;
    tokenValue.textContent = (Number(maxTokens.value) === Number(maxTokens.max)) ? 'auto' : maxTokens.value;
  }
  if (maxTokens) {
    updateTokenLabel();
    maxTokens.addEventListener('input', updateTokenLabel);
  }
  // --- Modal and Toast helpers ---
  function createModal() {
    if (document.getElementById('appModal')) return;
    const overlay = document.createElement('div');
    overlay.id = 'appModal';
    overlay.className = 'app-modal-overlay';
    overlay.innerHTML = `
      <div class="app-modal" role="dialog" aria-modal="true">
        <button class="modal-close" aria-label="关闭">✕</button>
        <h3 class="modal-title"></h3>
        <div class="modal-body"></div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('.modal-close').addEventListener('click', closeModal);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeModal(); });
    // ensure overlay not blocking by default; showModal will add .open
    overlay.classList.remove('open');
  }

  function showModal(title, htmlContent) {
    createModal();
    const overlay = document.getElementById('appModal');
    overlay.querySelector('.modal-title').innerText = title || '';
    const body = overlay.querySelector('.modal-body');
    if (typeof htmlContent === 'string') body.innerHTML = htmlContent;
    else if (htmlContent instanceof Node) {
      body.innerHTML = '';
      body.appendChild(htmlContent);
    }
    overlay.style.display = 'flex';
    overlay.classList.add('open');
  }

  function closeModal() {
    const overlay = document.getElementById('appModal');
    if (overlay) overlay.style.display = 'none';
    if (overlay) overlay.classList.remove('open');
  }

  function showToast(message, ttl = 2500) {
    let container = document.getElementById('toastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toastContainer';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerText = message;
    container.appendChild(t);
    setTimeout(() => { t.classList.add('visible'); }, 20);
    setTimeout(() => { t.classList.remove('visible'); setTimeout(()=> t.remove(), 300); }, ttl);
  }

  // Bind generic UI actions so every visible button/link has feedback
  function bindGenericUI() {
    const loginLink = document.querySelector('.login');
    if (loginLink) {
      loginLink.addEventListener('click', (e) => {
        e.preventDefault();
        showModal('登录（模拟）', '<p>这是一个模拟登录表单。请输入测试用户名/密码。</p><p><input placeholder="用户名"/></p><p><input type="password" placeholder="密码"/></p><p><button id="modalLoginBtn">登录</button></p>');
        setTimeout(() => {
          const btn = document.getElementById('modalLoginBtn');
          if (btn) btn.addEventListener('click', () => { showToast('已模拟登录'); closeModal(); });
        }, 40);
      });
    }

    // "开始使用" buttons redirect to playground
    document.querySelectorAll('a.btn').forEach(a => {
      const text = (a.innerText || '').trim();
      if (text.includes('开始')) {
        a.addEventListener('click', (e) => {
          e.preventDefault();
          showToast('正在打开演示页面...');
          setTimeout(() => { window.location.href = 'playground.html'; }, 300);
        });
      } else {
        a.addEventListener('click', (e) => {
          const id = a.id || '';
          if (id === 'sendBtn') return;
          e.preventDefault();
          showModal('操作预览', `<p>触发：${a.innerText.trim()}</p>`);
        });
      }
    });

    document.querySelectorAll('.pg-nav a, .nav a, .pg-quicklinks a, .foot-links a').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const txt = (link.innerText || '').trim();
        if (/API|密钥/i.test(txt)) {
          showModal('API Keys（模拟）', '<p>此处显示 API Keys 管理界面（模拟）。</p>');
          return;
        }
        showToast(`已点击：${txt}`);
      });
    });

    // tabs: set active and update composer placeholder based on mode
    document.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', (e) => {
        e.preventDefault();
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        const txt = (tab.innerText || '').trim();
        const input = document.getElementById('promptInput');
        if (input) {
          if (/聊天/.test(txt)) input.placeholder = '在此输入你的问题';
          else if (/代码/.test(txt)) input.placeholder = '在此输入代码相关提示';
          else if (/图片/.test(txt)) input.placeholder = '上传图片或输入描述';
          else if (/视频/.test(txt)) input.placeholder = '上传视频或输入描述';
          else input.placeholder = '在此输入你的提示';
        }
        showToast(`已切换到：${txt}`);
      });
    });

    // ctrl buttons: avoid overriding specific handlers (clear/save/export/codeToggle/attach)
    document.querySelectorAll('.ctrl').forEach(btn => {
      const id = btn.id || '';
      if (['clearBtn','saveSessionBtn','exportBtn','codeToggle','attachBtn'].includes(id)) return;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        showToast(`操作：${(btn.innerText||'').trim()}`);
      });
    });
  }

  bindGenericUI();
});

// Delegated handler to ensure tab clicks always work (captures early)
document.addEventListener('click', function delegatedTabHandler(e){
  const tab = e.target.closest && e.target.closest('.tab');
  if (!tab) return;
  // ignore if a disabled control
  if (tab.disabled) return;
  // run same logic as in bindGenericUI tab handler
  e.preventDefault();
  // set active
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  tab.classList.add('active');
  const txt = (tab.innerText || '').trim();
  const input = document.getElementById('promptInput');
  if (input) {
    if (/聊天/.test(txt)) input.placeholder = '在此输入你的问题';
    else if (/代码/.test(txt)) input.placeholder = '在此输入代码相关提示';
    else if (/图片/.test(txt)) input.placeholder = '上传图片或输入描述';
    else if (/视频/.test(txt)) input.placeholder = '上传视频或输入描述';
    else input.placeholder = '在此输入你的提示';
  }
  console.debug('[tab] clicked:', txt);
  // also show toast if function available
  if (typeof showToast === 'function') showToast(`已切换到：${txt}`);
}, true);

// Debug helpers: add click-logging and ensure interactive elements are focusable
(function attachDebugHelpers(){
  // avoid noise unless user requests; enable by setting window.UI_DEBUG = true in console
  if (!window.UI_DEBUG) return;
  document.addEventListener('click', function debugClick(e){
    try {
      const top = document.elementFromPoint(e.clientX, e.clientY);
      console.log('[UI DEBUG] click target:', e.target, 'topmost element:', top);
      if (top && top !== e.target) {
        // flash topmost element
        top.style.outline = '2px solid rgba(255,0,0,0.8)';
        setTimeout(()=> top.style.outline = '', 800);
      }
    } catch(err){}
  }, true);

  // Ensure buttons/links are tabbable
  document.querySelectorAll('button, a').forEach(el=>{
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
    el.style.pointerEvents = 'auto';
  });
})();

// Extra bindings and overrides for Playground (audit & enhancements)
document.addEventListener('DOMContentLoaded', () => {
  const conv = document.getElementById('conversation');
  // Mutation observer: enhance newly added messages (add timestamp and delete if missing)
  if (conv) {
    const observer = new MutationObserver((mutations) => {
      for (const mut of mutations) {
        for (const node of mut.addedNodes) {
          if (!node || node.nodeType !== 1) continue;
          if (!node.classList || !node.classList.contains('message')) continue;
          // add timestamp if missing
          if (!node.querySelector('.msg-time')) {
            const ts = document.createElement('span');
            ts.className = 'msg-time';
            ts.textContent = new Date().toLocaleTimeString();
            node.appendChild(ts);
          }
          // ensure delete button exists in actions
          const actions = node.querySelector('.msg-actions');
          if (actions && !actions.querySelector('.msg-action-btn.delete')) {
            const del = document.createElement('button');
            del.className = 'msg-action-btn delete';
            del.title = '删除';
            del.innerText = '删除';
            del.addEventListener('click', (e) => {
              e.stopPropagation();
              showModal('确认删除', `<p>确定删除该消息吗？</p><p><button id="confirmDelMsg">确认删除</button></p>`);
              setTimeout(()=> {
                const c = document.getElementById('confirmDelMsg');
                if (c) c.addEventListener('click', () => {
                  node.remove();
                  closeModal();
                  showToast('消息已删除');
                });
              }, 40);
            });
            actions.appendChild(del);
          }
        }
      }
    });
    observer.observe(conv, { childList: true, subtree: false });
  }

  // stop button: abort streaming
  const stopBtn = document.getElementById('stopBtn');
  if (stopBtn) {
    stopBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (window.abortStreaming) window.abortStreaming();
    }, { capture: true });
  }

  // override clear button to show confirmation (capture to preempt other handlers)
  const clearBtn = document.getElementById('clearBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', (e) => {
      e.preventDefault(); e.stopImmediatePropagation();
      showModal('清空会话', '<p>确定清空当前会话？</p><p><button id="confirmClear">确认清空</button></p>');
      setTimeout(()=> {
        const cb = document.getElementById('confirmClear');
        if (cb) cb.addEventListener('click', () => {
          const convEl = document.getElementById('conversation');
          if (convEl) convEl.innerHTML = '';
          closeModal();
          showToast('会话已清空');
        });
      },40);
    }, { capture: true });
  }

  // override export to allow TXT or JSON (capture)
  const exportBtn = document.getElementById('exportBtn');
  if (exportBtn) {
    exportBtn.addEventListener('click', (e) => {
      e.preventDefault(); e.stopImmediatePropagation();
      showModal('导出会话', `<p>请选择导出格式：</p><p><button id="expJson">导出 JSON</button> <button id="expTxt">导出 TXT</button></p>`);
      setTimeout(()=> {
        const ej = document.getElementById('expJson');
        const et = document.getElementById('expTxt');
        if (ej) ej.addEventListener('click', () => {
          const data = { meta: { model: (document.getElementById('modelSelect')||{}).value || '', tokens: (document.getElementById('tokenValue')||{}).textContent || '' }, conv: Array.from((document.getElementById('conversation')||{children:[]}).children).map(n=>n.innerText) };
          downloadFile(`playground-conv-${Date.now()}.json`, JSON.stringify(data, null, 2), 'application/json');
          closeModal(); showToast('已导出 JSON');
        });
        if (et) et.addEventListener('click', () => {
          const lines = Array.from((document.getElementById('conversation')||{children:[]}).children).map(n=>n.innerText).join('\n\n');
          downloadFile(`playground-conv-${Date.now()}.txt`, lines, 'text/plain');
          closeModal(); showToast('已导出 TXT');
        });
      },40);
    }, { capture: true });
  }

  // advanced settings toggle
  const advToggle = document.getElementById('advToggle');
  if (advToggle) {
    advToggle.addEventListener('click', (e) => {
      e.preventDefault();
      const panel = document.getElementById('advPanel');
      if (!panel) return;
      panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
      advToggle.textContent = panel.style.display === 'none' ? '高级设置 ▾' : '高级设置 ▴';
    });
  }

  // saved sessions deletion via capture to confirm
  const savedSessions = document.getElementById('savedSessions');
  if (savedSessions) {
    savedSessions.addEventListener('click', (e) => {
      const target = e.target;
      if (target && target.classList.contains('del-session')) {
        e.preventDefault(); e.stopImmediatePropagation();
        const id = Number(target.dataset.id);
        showModal('删除会话', `<p>确定删除此会话？</p><p><button id="confirmDelSession">确认删除</button></p>`);
        setTimeout(()=> {
          const c = document.getElementById('confirmDelSession');
          if (c) c.addEventListener('click', () => {
            let sessions = JSON.parse(localStorage.getItem('pg_sessions')||'[]');
            sessions = sessions.filter(x=>x.id!==id);
            localStorage.setItem('pg_sessions', JSON.stringify(sessions));
            // call renderSessions if available
            if (typeof renderSessions === 'function') renderSessions();
            closeModal(); showToast('已删除会话');
          });
        },40);
      }
    }, { capture: true });
  }
});

// Additional playground helpers (outside DOMContentLoaded for reuse)
function downloadFile(filename, content, mime='text/plain') {
  const blob = new Blob([content], {type: mime});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Playground-specific bindings (after DOM ready)
document.addEventListener('DOMContentLoaded', () => {
  const saveBtn = document.getElementById('saveSessionBtn');
  const exportBtn = document.getElementById('exportBtn');
  const conversation = document.getElementById('conversation');
  const promptInput = document.getElementById('promptInput');
  const savedSessions = document.getElementById('savedSessions');
  const attachBtn = document.getElementById('attachBtn');
  const fileAttach = document.getElementById('fileAttach');
  const attachPreview = document.getElementById('attachPreview');

  function getConversationData() {
    if (!conversation) return [];
    return Array.from(conversation.children).map(node => {
      return {html: node.innerHTML, text: node.innerText, classes: node.className};
    });
  }

  function saveSession() {
    const sessions = JSON.parse(localStorage.getItem('pg_sessions') || '[]');
    const data = {
      id: Date.now(),
      created: new Date().toISOString(),
      model: (document.getElementById('modelSelect')||{}).value || '',
      tokens: (document.getElementById('tokenValue')||{}).textContent || '',
      conv: getConversationData()
    };
    sessions.unshift(data);
    localStorage.setItem('pg_sessions', JSON.stringify(sessions));
    showToast('已保存会话');
    renderSessions();
  }

  function renderSessions() {
    if (!savedSessions) return;
    const sessions = JSON.parse(localStorage.getItem('pg_sessions') || '[]');
    savedSessions.innerHTML = '';
    sessions.slice(0,10).forEach(s => {
      const el = document.createElement('div');
      el.className = 'session-item';
      el.innerHTML = `<div style="font-size:13px">${new Date(s.created).toLocaleString()} · ${s.model} · ${s.tokens}</div>
        <div><button data-id="${s.id}" class="load-session">加载</button> <button data-id="${s.id}" class="del-session">删除</button></div>`;
      savedSessions.appendChild(el);
    });
    // bind load/delete
    savedSessions.querySelectorAll('.load-session').forEach(btn=>{
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.id);
        const sessions = JSON.parse(localStorage.getItem('pg_sessions') || '[]');
        const s = sessions.find(x=>x.id===id);
        if (!s) { showToast('会话未找到'); return; }
        // restore conversation (simple)
        const convEl = document.getElementById('conversation');
        convEl.innerHTML = '';
        s.conv.forEach(item=>{
          const d = document.createElement('div');
          d.className = item.classes;
          d.innerHTML = item.html;
          convEl.appendChild(d);
        });
        showToast('已加载会话');
      });
    });
    savedSessions.querySelectorAll('.del-session').forEach(btn=>{
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.id);
        let sessions = JSON.parse(localStorage.getItem('pg_sessions') || '[]');
        sessions = sessions.filter(x=>x.id!==id);
        localStorage.setItem('pg_sessions', JSON.stringify(sessions));
        renderSessions();
        showToast('已删除会话');
      });
    });
  }

  if (saveBtn) saveBtn.addEventListener('click', saveSession);
  if (exportBtn) exportBtn.addEventListener('click', () => {
    const data = {
      meta: {model: (document.getElementById('modelSelect')||{}).value || '', tokens: (document.getElementById('tokenValue')||{}).textContent || ''},
      conv: getConversationData()
    };
    downloadFile(`playground-conv-${Date.now()}.json`, JSON.stringify(data, null, 2), 'application/json');
    showToast('已导出会话（JSON）');
  });

  renderSessions();

  // attach handling
  if (attachBtn && fileAttach && attachPreview) {
    attachBtn.addEventListener('click', ()=> fileAttach.click());
    fileAttach.addEventListener('change', () => {
      const file = fileAttach.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        attachPreview.innerHTML = `<img src="${e.target.result}" class="attach-thumb" alt="att">`;
        showToast('已附加图片（模拟）');
      };
      reader.readAsDataURL(file);
    });
  }

  // simulate streaming response: append characters gradually
  window.simulateStreamingReply = function(text, opts={speed:20}) {
    const conv = document.getElementById('conversation');
    const el = document.createElement('div');
    el.className = 'message assistant code';
    const pre = document.createElement('pre');
    pre.textContent = '';
    el.appendChild(pre);
    conv.appendChild(el);
    conv.scrollTop = conv.scrollHeight;
    let i=0;
    const iv = setInterval(()=>{
      pre.textContent += text[i++] || '';
      conv.scrollTop = conv.scrollHeight;
      if (i>=text.length) clearInterval(iv);
    }, opts.speed);
  };

  // enhance sendMessage to optionally stream (we patch global function if exists)
  if (window.sendMessage) {
    const origSend = window.sendMessage;
    window.sendMessage = function(){
      // capture existing prompt value
      const val = (document.getElementById('promptInput')||{}).value || '';
      // use model to shape reply
      const model = (document.getElementById('modelSelect')||{}).value || 'model';
      const tokens = (document.getElementById('tokenValue')||{}).textContent || 'auto';
      // call original to append user message
      origSend();
      // simulate streaming assistant reply influenced by model
      const reply = `【${model}】模拟回复（令牌:${tokens}）\\n` + (val.length>0 ? `回应：${val}\\n示例代码：\\nfunction demo(){ console.log('ok'); }` : '空请求示例。');
      window.simulateStreamingReply(reply, {speed:12});
    };
  }
});


