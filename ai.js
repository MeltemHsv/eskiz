// Фотореалистичная картинка из кадра 3D-сцены. Ключ хранится только на сервере (serve.ps1).

export async function aiReady() {
  try {
    const r = await fetch('api/status');
    return r.ok && (await r.json()).ai === true;
  } catch { return false; }
}

function prompt({ room, style, look, evening, wishes }) {
  return [
    `Turn this simple 3D render into a photorealistic interior photograph of a ${room.toLowerCase()}, at the level of a premium 3ds Max and Corona Renderer visualisation.`,
    'Keep exactly: the camera position and framing, the room shape, windows and doors, and the position, size, count and colour of every piece of furniture. Do not add, move or remove furniture.',
    `Style: ${style}, palette "${look}".`,
    'Replace simplified shapes with believable real furniture. Show fine material detail: fabric weave and soft folds, wood grain, natural plant leaves, curtains with real drape, subtle surface imperfections.',
    evening
      ? 'Lighting: evening, dark sky outside, warm lamps, soft realistic falloff and shadows.'
      : 'Lighting: soft daylight from the window, realistic global illumination, contact shadows, natural exposure.',
    'If part of the picture lies outside the room walls, continue the wall and floor there naturally.',
    wishes && `Client wishes, to follow only through materials, light and small decor: ${wishes}`,
    'No people, text, logos or watermarks.',
  ].filter(Boolean).join('\n');
}

/** source: data URL кадра JPEG. Возвращает data URL готовой картинки. */
export async function makePhoto(source, brief) {
  const r = await fetch('api/photo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: source.split(',')[1], prompt: prompt(brief) }),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const reason = r.status === 429 ? 'limit' : [400, 401, 402, 403].includes(r.status) ? 'key' : 'other';
    throw Object.assign(new Error(`AI ${r.status}: ${JSON.stringify(data)?.slice(0, 500)}`), { reason });
  }
  // Черновые картинки приходят в шагах thought, готовая только в model_output
  const image = (data?.steps ?? []).filter(s => s.type === 'model_output')
    .flatMap(s => s.content ?? []).filter(c => c.type === 'image' && c.data).pop();
  if (!image) throw new Error('AI: no image in the answer');
  return `data:${image.mime_type || 'image/png'};base64,${image.data}`;
}
