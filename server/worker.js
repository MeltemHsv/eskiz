// Сервер Eskiz: отдаёт сайт и хранит ключ ИИ. Ключ живёт только в настройках сервера (GEMINI_API_KEY).
import { design } from './design.js';
import { layout } from './layout.js';

const API = 'https://generativelanguage.googleapis.com/v1beta/interactions';
const MAX_BODY = 6_000_000, MAX_PROMPT = 8000, MIN_PASSWORD = 12;

const json = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const fail = (status, error) => json({ error }, status);

async function gemini(env, body, ms) {
  let r;
  try {
    r = await fetch(env.GEMINI_URL || API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY, 'Api-Revision': '2026-05-20' },
      body: JSON.stringify({ store: false, ...body }), // рисунки клиентов у Google не сохраняем
      signal: AbortSignal.timeout(ms),
    });
  } catch (e) {
    console.error('Gemini:', e.name);
    return fail(e.name === 'TimeoutError' ? 504 : 502, 'AI service did not answer');
  }
  if (!r.ok) {
    console.error('Gemini:', r.status, (await r.text()).slice(0, 500));
    return fail(r.status, 'AI service refused the request'); // код ответа нужен ai.js
  }
  return r;
}

async function photo(env, { image, prompt }) {
  if (typeof prompt !== 'string' || !prompt || prompt.length > MAX_PROMPT) return fail(422, 'Bad prompt');
  const r = await gemini(env, {
    model: env.PHOTO_MODEL || 'gemini-nano-banana-2.1',
    input: [{ type: 'text', text: prompt }, { type: 'image', mime_type: 'image/jpeg', data: image }],
    // Кадр сцены 1200×800
    response_format: { type: 'image', mime_type: 'image/jpeg', aspect_ratio: '3:2', image_size: env.PHOTO_SIZE || '1K' },
  }, 170_000);
  return r.ok ? new Response(r.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }) : r;
}

// Общий пароль сайта (SITE_PASSWORD): браузер спрашивает его сам, имя пользователя не важно
const hash = text => crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
async function allowed(request, password) {
  const [scheme, value] = (request.headers.get('Authorization') ?? '').split(' ');
  if (scheme.toLowerCase() !== 'basic' || !value) return false;
  let given;
  try { given = new TextDecoder().decode(Uint8Array.from(atob(value), c => c.charCodeAt(0))); } catch { return false; }
  const [a, b] = await Promise.all([hash(given.slice(given.indexOf(':') + 1)), hash(password)]);
  return crypto.subtle.timingSafeEqual(a, b);
}
const askPassword = () => new Response('Password required', {
  status: 401, headers: { 'WWW-Authenticate': 'Basic realm="Eskiz", charset="UTF-8"', 'Cache-Control': 'no-store' },
});

const ROUTES = { '/api/photo': photo, '/api/layout': (env, body) => layout(env, body, { gemini, json, fail }), '/api/design': (env, body) => design(env, body, { gemini, json, fail }) };

/** Из-за пароля Cloudflare не ставит Cache-Control, и после выкладки браузер мог взять новую страницу со старыми стилями. */
function fresh(res) {
  const r = new Response(res.body, res);
  r.headers.set('Cache-Control', 'private, no-cache'); // хранить можно, но каждый раз сверяться по ETag
  return r;
}

export default {
  async fetch(request, env) {
    const password = env.SITE_PASSWORD?.trim();
    if (password && !(await allowed(request, password))) return askPassword();

    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return fresh(await env.ASSETS.fetch(request));

    // Без пароля или с коротким, который легко подобрать, ИИ выключен: иначе ключ мог бы тратить любой
    const ready = password?.length >= MIN_PASSWORD && !!env.GEMINI_API_KEY?.trim(), ai = ready && env.PHOTO_MODEL !== 'off';
    if (url.pathname === '/api/status')
      return request.method === 'GET' ? json({ ai, layout: ready, design: ready }) : fail(405, 'GET only');

    const route = Object.hasOwn(ROUTES, url.pathname) && ROUTES[url.pathname];
    if (!route) return fail(404, 'Not found');
    if (request.method !== 'POST') return fail(405, 'POST only');
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return fail(404, 'Not found'); // чужие сайты ключом не пользуются
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) return fail(415, 'JSON only');
    if (!ready || (route === photo && !ai)) return fail(403, 'AI is off on this server');

    const text = await request.text();
    if (text.length > MAX_BODY) return fail(413, 'Too large');
    let body;
    try { body = JSON.parse(text); } catch { return fail(422, 'Bad JSON'); }
    if (!body || typeof body !== 'object') return fail(422, 'Bad JSON');
    if (url.pathname !== '/api/design' && (typeof body.image !== 'string' || !body.image.startsWith('/9j/'))) return fail(422, 'JPEG expected');
    return route(env, body);
  },
};
