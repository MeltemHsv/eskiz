// Перегруженный Gemini быстро отвечает 500 или 503, и второй запрос обычно проходит.
// Оба запроса вместе короче 26 секунд: браузер ждёт 28–30.
export async function askTwice(gemini, env, body) {
  const start = Date.now(), r = await gemini(env, body, 25_000);
  if (![500, 503].includes(r.status) || Date.now() - start >= 8000) return r;
  await new Promise(done => setTimeout(done, 800));
  return gemini(env, body, 16_000);
}
