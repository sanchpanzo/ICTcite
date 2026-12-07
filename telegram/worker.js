// Cloudflare Worker: принимает сообщения формы обратной связи сайта «Орбита продаж»
// и пересылает их в Telegram. Токен бота хранится в настройках Worker'а и не попадает в код сайта.
//
// Переменные (Settings → Variables and Secrets):
//   TG_TOKEN         — токен бота от @BotFather (тип Secret)
//   TG_CHAT_ID       — id чата, куда приходят сообщения; несколько — через запятую
//   ALLOWED_ORIGINS  — адреса сайта, с которых можно отправлять, через запятую,
//                      например: https://sanchpanzo.github.io,http://localhost:8765
//
// Пошаговая настройка — в README.md рядом.

const TOPICS = { q: 'Вопрос', r: 'Отзыв', b: 'Ошибка на сайте', i: 'Идея' };
const LANGS = { ru: 'RU', kk: 'KZ', en: 'EN' };

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
    const originOk = allowed.length === 0 || allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': originOk && origin ? origin : (allowed[0] || '*'),
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const reply = (status, body) => new Response(JSON.stringify(body), {
      status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
    });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply(405, { ok: false, error: 'method' });
    if (!originOk) return reply(403, { ok: false, error: 'origin' });
    if (!env.TG_TOKEN || !env.TG_CHAT_ID) return reply(500, { ok: false, error: 'config' });

    let d;
    try { d = JSON.parse(await request.text()); } catch { return reply(400, { ok: false, error: 'json' }); }
    if (!d || typeof d !== 'object') return reply(400, { ok: false, error: 'json' });
    if (d.website) return reply(200, { ok: true });   // скрытое поле заполняют только спам-боты — молча игнорируем

    const str = (v, n) => String(v ?? '').trim().slice(0, n);
    const name = str(d.name, 60), email = str(d.email, 100), msg = str(d.msg, 1000);
    const topic = TOPICS[d.topic] || 'Сообщение';
    const rate = Math.max(0, Math.min(5, parseInt(d.rate, 10) || 0));
    const lang = LANGS[d.lang] || '';
    if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || msg.length < 10) {
      return reply(400, { ok: false, error: 'invalid' });
    }

    const esc = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const lines = [
      d.edited ? '✏️ <b>Исправленное сообщение</b>' : '📩 <b>Новое сообщение с сайта</b>',
      '',
      `<b>Тема:</b> ${esc(topic)}`,
      `<b>Имя:</b> ${esc(name)}`,
      `<b>Почта:</b> ${esc(email)}`,
    ];
    if (rate) lines.push(`<b>Оценка:</b> ${'★'.repeat(rate)}${'☆'.repeat(5 - rate)} (${rate}/5)`);
    if (lang) lines.push(`<b>Язык сайта:</b> ${lang}`);
    lines.push('', esc(msg));
    const text = lines.join('\n');

    const chats = String(env.TG_CHAT_ID).split(',').map(s => s.trim()).filter(Boolean);
    const results = await Promise.all(chats.map(chat_id =>
      fetch(`https://api.telegram.org/bot${env.TG_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true }),
      }).then(r => r.ok).catch(() => false)
    ));
    return results.some(Boolean) ? reply(200, { ok: true }) : reply(502, { ok: false, error: 'telegram' });
  },
};
