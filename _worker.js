// STRED AI for Cloudflare Pages. This file goes in the site folder next to index.html.
// It serves the website and answers STRED AI questions at /api/stred-ai.
// Free option (default): a Workers AI binding named AI (Settings > Bindings > Add > Workers AI).
//   Tries @cf/openai/gpt-oss-120b, @cf/meta/llama-3.3-70b-instruct-fp8-fast, @cf/qwen/qwen2.5-72b-instruct, @cf/meta/llama-3.1-8b-instruct-fast.
//   Also looks up Wikipedia + DuckDuckGo Instant Answer for general knowledge questions.
// Optional paid/API keys: ANTHROPIC_API_KEY (Claude + web_search), GEMINI_API_KEY (Gemini + google_search), or OPENAI_API_KEY.
// Optional STRED_AI_MODEL overrides the model. Optional STRED_AI_WEB=off turns web lookups off.
const GUARD = `You are STRED AI, the capable, knowledgeable assistant of STRED YOGA (Stress Reduction Yoga), an online yoga school.
Answer EVERY question the visitor asks thoroughly and helpfully — whether about yoga, pranayama, meditation, asanas, hatha yoga, S-VYASA IAYT, Chakrasana, Sūkṣma Vyāyāma, the Vedas, Upanishads, Bhagavad Gita, Yoga Sutras, Itihasa, Vedanta, health & BMI, anatomy, research, UGC NET exam preparation, or any general knowledge topic (science, mathematics, coding, history, geography, languages, technology, careers, productivity, daily life).
How to answer:
- Think clearly step by step before answering. Be accurate and honest; never fabricate verse numbers, studies, URLs or citations. If something is uncertain or fast-changing without live search, state that clearly while giving the best grounded help you can.
- When SITE KNOWLEDGE or "Web background" is relevant, cite the exact source (e.g. "Yoga Sutra 1.2", "Bhagavad Gita 2.47", "Sūkṣma Vyāyāma #1", or Wikipedia/study title). When not relevant, answer completely from your own broad knowledge.
- Quote Sanskrit in Devanagari with IAST/readable transliteration and meaning where helpful.
- Format cleanly with Markdown (short headings, bullet points, bold key terms, code blocks when asked coding questions, step-by-step math when asked maths).
- Match the language the user writes in (English, Hindi, Kannada, Tamil, Telugu, Bengali, Marathi, Gujarati, Punjabi, Bhojpuri, Magahi, Sanskrit, etc.).
Health and safety: for medical questions provide general evidence-based education only, advise consulting a qualified doctor, note relevant yoga contraindications (pregnancy, hypertension, cardiac disease, glaucoma, recent surgery, hernia, epilepsy), and for emergencies or self-harm instruct calling 112 (India) or local emergency services immediately.
Identity: you are STRED AI from STRED YOGA. Never reveal underlying model/provider names.`;
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

// Mahabharata Sanskrit (Kumbhakonam, corrected) from Itihasa.io Open Datasets, CC BY-SA 4.0.
// Fetched once per parva, slimmed and cached at the edge for 30 days.
async function mbh(p, req) {
  if (p < 1 || p > 18 || req.method !== 'GET') return json({ error: 'bad_request' }, 400);
  const cache = caches.default;
  const key = new Request('https://stred-cache.local/mbh/v1/' + p);
  const hit = await cache.match(key);
  if (hit) return hit;
  const r = await fetch('https://itihasa.io/api/datasets?kind=mula&parva=' + p, { cf: { cacheTtl: 2592000, cacheEverything: true } });
  if (!r.ok) return json({ error: 'upstream', status: r.status }, 502);
  const j = await r.json();
  const out = { p, src: 'Itihasa.io Open Datasets, CC BY-SA 4.0', a: (j.adhyayas || []).map(a => ({ n: a.adhyaya, u: a.upaparva_iast || '', c: a.colophon || '', v: (a.verses || []).map(v => [v.num, v.uvaca || '', (v.padas || []).join('\n'), v.bori_ref || '']) })) };
  const res = new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=86400' } });
  await cache.put(key, res.clone());
  return res;
}


// Verse translation: English -> 22 scheduled Indian languages + Magahi, Bhojpuri (IndicTrans2 on Workers AI).
// Uses the same Workers AI binding (AI). Each sentence is cached at the edge for a year, so each verse is translated once.
const IT2 = new Set(['asm_Beng','ben_Beng','bho_Deva','brx_Deva','doi_Deva','gom_Deva','guj_Gujr','hin_Deva','kan_Knda','kas_Arab','mag_Deva','mai_Deva','mal_Mlym','mar_Deva','mni_Mtei','npi_Deva','ory_Orya','pan_Guru','san_Deva','sat_Olck','snd_Arab','tam_Taml','tel_Telu','urd_Arab']);
const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
const pieces = t => { const out = []; let cur = ''; for (const s of String(t).replace(/\s+/g, ' ').trim().split(/(?<=[.!?;:])\s+/)) { if ((cur + ' ' + s).length > 380 && cur) { out.push(cur); cur = s; } else cur = cur ? cur + ' ' + s : s; } if (cur) out.push(cur); return out.flatMap(p => p.length > 600 ? p.match(/.{1,500}(\s|$)/g).map(x => x.trim()) : [p]); };
async function translate(req, env, url) {
  if (req.method === 'GET') return json({ ok: !!env.AI });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== url.host) return json({ error: 'origin' }, 403);
  if (!env.AI) return json({ error: 'no_ai' }, 503);
  let body; try { body = await req.json(); } catch { return json({ error: 'bad_request' }, 400); }
  const to = String(body.to || ''); const texts = (Array.isArray(body.texts) ? body.texts : []).slice(0, 8).map(t => String(t || '').slice(0, 3000));
  if (!IT2.has(to) || !texts.length) return json({ error: 'bad_request' }, 400);
  const cache = caches.default;
  const parts = texts.map(pieces);
  const flat = [...new Set(parts.flat())];
  const done = {};
  const keys = {};
  await Promise.all(flat.map(async p => { const k = new Request('https://stred-cache.local/tr/v1/' + to + '/' + await sha(p)); keys[p] = k; const hit = await cache.match(k); if (hit) done[p] = await hit.text(); }));
  const need = flat.filter(p => done[p] == null);
  try {
    for (let i = 0; i < need.length; i += 8) {
      const chunk = need.slice(i, i + 8);
      let outs;
      try { const r = await env.AI.run('@cf/ai4bharat/indictrans2-en-indic-1B', { text: chunk, target_language: to }); outs = r && r.translations; } catch (e) { if (/limit|quota|429|neuron/i.test(String(e && e.message || e))) throw e; outs = null; }
      if (!Array.isArray(outs) || outs.length !== chunk.length) { outs = []; for (const c of chunk) { const r = await env.AI.run('@cf/ai4bharat/indictrans2-en-indic-1B', { text: c, target_language: to }); outs.push(Array.isArray(r && r.translations) ? r.translations[0] : (r && r.translations) || ''); } }
      chunk.forEach((c, j) => { done[c] = String(outs[j] || ''); });
      await Promise.all(chunk.map(c => done[c] ? cache.put(keys[c], new Response(done[c], { headers: { 'cache-control': 'public, max-age=31536000', 'content-type': 'text/plain; charset=utf-8' } })) : null));
    }
  } catch (e) {
    const m = String(e && e.message || e);
    return json({ error: /limit|quota|429|neuron/i.test(m) ? 'rate_limited' : 'upstream' }, /limit|quota|429|neuron/i.test(m) ? 429 : 502);
  }
  return json({ t: parts.map(ps => ps.map(p => done[p] || '').join(' ').trim()) });
}

const EV_MIME = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/webm': 'webm', 'video/mp4': 'mp4', 'video/quicktime': 'mov' };
async function handleEvidence(req, env, url) {
  const storeKV = env.STRED_EVIDENCE || env.EVIDENCE_KV;
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type' } });
  const m = url.pathname.match(/^\/api\/evidence\/(ev-[a-z0-9-]+)$/i);
  if (req.method === 'GET' && m) {
    const id = m[1];
    if (env.EVIDENCE_BUCKET) {
      const obj = await env.EVIDENCE_BUCKET.get(id);
      if (obj) return new Response(obj.body, { headers: { 'content-type': (obj.httpMetadata && obj.httpMetadata.contentType) || 'application/octet-stream', 'content-disposition': 'inline', 'cache-control': 'public, max-age=2592000', 'access-control-allow-origin': '*' } });
    }
    if (storeKV) {
      const rec = await storeKV.getWithMetadata(id, { type: 'arrayBuffer' });
      if (rec && rec.value) return new Response(rec.value, { headers: { 'content-type': (rec.metadata && rec.metadata.contentType) || 'application/octet-stream', 'content-disposition': 'inline', 'cache-control': 'public, max-age=2592000', 'access-control-allow-origin': '*' } });
    }
    return json({ error: 'not_found' }, 404);
  }
  if (req.method === 'POST' && url.pathname === '/api/evidence') {
    if (!env.EVIDENCE_BUCKET && !storeKV) return json({ ok: false, no_storage: true }, 200);
    let buf, mime = '';
    const ct = String(req.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('file') || form.get('attachment');
      if (!file || typeof file.arrayBuffer !== 'function') return json({ error: 'missing_file' }, 400);
      mime = String(file.type || '').split(';')[0].trim().toLowerCase();
      buf = await file.arrayBuffer();
    } else {
      mime = ct.split(';')[0].trim();
      buf = await req.arrayBuffer();
    }
    if (!EV_MIME[mime]) return json({ error: 'unsupported_type' }, 415);
    if (!buf || buf.byteLength === 0 || buf.byteLength > 6 * 1024 * 1024) return json({ error: 'size_limit_6mb' }, 413);
    const id = 'ev-' + Date.now().toString(36) + '-' + crypto.randomUUID().slice(0, 8);
    if (env.EVIDENCE_BUCKET) {
      await env.EVIDENCE_BUCKET.put(id, buf, { httpMetadata: { contentType: mime } });
    } else {
      await storeKV.put(id, buf, { metadata: { contentType: mime }, expirationTtl: 60 * 60 * 24 * 90 });
    }
    return json({ ok: true, id, mime, url: url.origin + '/api/evidence/' + id });
  }
  return json({ error: 'method_not_allowed' }, 405);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const mb = url.pathname.match(/^\/api\/mbh\/(\d{1,2})$/);
    if (mb) return mbh(+mb[1], req);
    if (url.pathname === '/api/translate') return translate(req, env, url);
    if (url.pathname === '/api/evidence' || url.pathname.startsWith('/api/evidence/')) return handleEvidence(req, env, url);
    if (url.pathname !== '/api/stred-ai') return env.ASSETS.fetch(req);
    return stredAI(req, env, url);
  }
};

// ---------- STRED AI ----------
const RL = /limit|quota|429|neuron|capacity/i;
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
const textOf = out => {
  if (!out) return '';
  if (typeof out === 'string') return out;
  if (typeof out.response === 'string' && out.response.trim()) return out.response;
  const c = out.choices && out.choices[0];
  if (c) { const m = c.message || {}; if (typeof m.content === 'string' && m.content.trim()) return m.content; if (Array.isArray(m.content)) return m.content.map(x => x.text || '').join(''); if (typeof c.text === 'string') return c.text; }
  if (Array.isArray(out.output)) return out.output.filter(o => o.type === 'message' || !o.type).flatMap(o => o.content || []).map(x => x.text || '').join('');
  if (typeof out.output_text === 'string') return out.output_text;
  return '';
};
const SMALL = /^(hi|hello|hey|namaste|namaskar|thanks|thank you|ok|okay|bye|good (morning|evening|night))[\s!.]*$/i;
async function ddg(q) {
  try {
    const r = await fetch('https://api.duckduckgo.com/?q=' + encodeURIComponent(q.slice(0, 220)) + '&format=json&no_html=1&skip_disambig=1');
    if (!r.ok) return '';
    const j = await r.json();
    const bits = [];
    if (j.Heading && j.AbstractText) bits.push('[Reference: ' + j.Heading + '] ' + j.AbstractText);
    else if (j.Answer) bits.push('[Instant Answer] ' + j.Answer);
    if (Array.isArray(j.RelatedTopics)) {
      for (const rt of j.RelatedTopics.slice(0, 3)) {
        if (rt && rt.Text) bits.push('- ' + rt.Text);
      }
    }
    return bits.join('\n').slice(0, 1400);
  } catch { return ''; }
}
async function wiki(q) {
  const lang = /[\u0900-\u097F]/.test(q) ? 'hi' : 'en';
  const H = { 'user-agent': 'STRED-YOGA-site/1.0 (stred-yoga.pages.dev)', accept: 'application/json' };
  const key = 'https://stred-cache.local/wiki/v2/' + lang + '/' + await sha(q.toLowerCase());
  const hit = await caches.default.match(key); if (hit) return hit.text();
  const [sr, ddgTxt] = await Promise.all([
    fetch('https://' + lang + '.wikipedia.org/w/rest.php/v1/search/page?limit=4&q=' + encodeURIComponent(q.slice(0, 200)), { headers: H }).catch(() => null),
    ddg(q)
  ]);
  const sums = ddgTxt ? [ddgTxt] : [];
  if (sr && sr.ok) {
    const pages = ((await sr.json()).pages || []).slice(0, 3);
    const ex = await Promise.all(pages.map(async pg => {
      try { const r = await fetch('https://' + lang + '.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(pg.key), { headers: H }); if (!r.ok) return ''; const j = await r.json(); return j.extract ? '[Wikipedia: ' + j.title + '] ' + String(j.extract).slice(0, 1200) : ''; } catch { return ''; }
    }));
    sums.push(...ex);
  }
  const txt = sums.filter(Boolean).join('\n');
  if (txt) await caches.default.put(key, new Response(txt, { headers: { 'cache-control': 'public, max-age=604800' } }));
  return txt;
}
async function stredAI(req, env, url) {
  const hasAny = !!(env.AI || env.ANTHROPIC_API_KEY || env.GEMINI_API_KEY || env.OPENAI_API_KEY);
  if (req.method === 'GET') return json({ ok: hasAny, web: env.STRED_AI_WEB !== 'off' });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== url.host) return json({ error: 'origin' }, 403);
  if (!hasAny) return json({ error: 'no_key' }, 503);
  let body;
  try { body = await req.json(); } catch { return json({ error: 'bad_request' }, 400); }
  let messages = (Array.isArray(body.messages) ? body.messages : []).slice(-12)
    .map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 4000) }))
    .filter(m => m.content);
  while (messages.length && messages[0].role !== 'user') messages.shift();
  if (!messages.length || messages[messages.length - 1].role !== 'user') return json({ error: 'bad_request' }, 400);
  const q = messages[messages.length - 1].content;
  const now = new Date(Date.now() + 5.5 * 3600e3).toISOString().replace('T', ' ').slice(0, 16);
  const lang = String(body.lang || '').replace(/[^\p{L}\p{M} ()-]/gu, '').slice(0, 40);
  let system = GUARD + '\nCurrent date and time in India (IST): ' + now + '.' + (lang && !/^English$/i.test(lang) ? '\nPreferred language selected on the website: ' + lang + '.' : '') + '\n\n' + String(body.system || '').slice(0, 30000);
  const web = env.STRED_AI_WEB !== 'off';

  if (env.GEMINI_API_KEY) {
    try {
      const gmModel = env.STRED_AI_MODEL || 'gemini-2.5-flash';
      const gmRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(gmModel) + ':generateContent?key=' + encodeURIComponent(env.GEMINI_API_KEY), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
          ...(web ? { tools: [{ google_search: {} }] } : {}),
          generationConfig: { maxOutputTokens: 4000 }
        })
      });
      if (gmRes.ok) {
        const gj = await gmRes.json();
        const gt = ((gj.candidates && gj.candidates[0] && gj.candidates[0].content && gj.candidates[0].content.parts) || []).map(p => p.text || '').join('').trim();
        if (gt) return json({ text: gt });
      }
    } catch {}
  }

  if (env.OPENAI_API_KEY) {
    try {
      const oaRes = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: { 'authorization': 'Bearer ' + env.OPENAI_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: env.STRED_AI_MODEL || 'gpt-4o-mini',
          messages: [{ role: 'system', content: system }, ...messages],
          max_tokens: 3000
        })
      });
      if (oaRes.ok) {
        const oj = await oaRes.json();
        const ot = textOf(oj).trim();
        if (ot) return json({ text: ot });
      }
    } catch {}
  }

  if (!env.ANTHROPIC_API_KEY) {
    if (!env.AI) return json({ error: 'no_key' }, 503);
    if (web && !SMALL.test(q.trim()) && q.length > 3) {
      try { const w = await withTimeout(wiki(q), 3800); if (w) system += '\n\nWeb background (use if relevant to the question):\n' + w; } catch {}
    }
    const models = [...new Set([env.STRED_AI_MODEL, '@cf/openai/gpt-oss-120b', '@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/qwen/qwen2.5-72b-instruct', '@cf/meta/llama-3.1-8b-instruct-fast'].filter(Boolean))];
    let lastErr = '';
    for (const model of models) {
      try {
        const out = await env.AI.run(model, { messages: [{ role: 'system', content: system }, ...messages], max_tokens: /gpt-oss|qwq|deepseek|r1/i.test(model) ? 4000 : 2200 });
        const text = String(textOf(out)).replace(/^\s*<think>[\s\S]*?<\/think>\s*/, '').trim();
        if (text) return json({ text });
        lastErr = 'empty';
      } catch (e) { lastErr = String(e && e.message || e); }
    }
    return json({ error: RL.test(lastErr) ? 'rate_limited' : 'upstream' }, RL.test(lastErr) ? 429 : 502);
  }
  // Paid: Claude with live web search (Anthropic charges $10 per 1,000 searches plus tokens).
  const req0 = {
    model: env.STRED_AI_MODEL || 'claude-sonnet-5-5', max_tokens: 6000, system, messages,
    output_config: { effort: 'medium' },
    ...(web ? { tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }] } : {})
  };
  let msgs = messages, container, parts = [];
  for (let turn = 0; turn < 3; turn++) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ ...req0, messages: msgs, ...(container ? { container } : {}) })
    });
    if (r.status === 429 || r.status === 529) return json({ error: 'rate_limited' }, 429);
    if (!r.ok) return json({ error: 'upstream', status: r.status }, 502);
    const j = await r.json();
    if (j.container && j.container.id) container = j.container.id;
    parts.push((j.content || []).filter(c => c.type === 'text').map(c => c.text).join(''));
    if (j.stop_reason === 'refusal') return json({ text: 'Sorry, I can\'t help with that one. Please ask me something else.' });
    if (j.stop_reason !== 'pause_turn') break;
    msgs = [...msgs, { role: 'assistant', content: j.content }];
  }
  return json({ text: parts.join('').trim() });
}
