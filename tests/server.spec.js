const { test, expect } = require('@playwright/test');

const words = { en: 'a', ru: 'b', az: 'c' };
const call = async (body, answer) => {
  const { design } = await import('../server/design.js');
  let sent;
  const tools = {
    gemini: async (env, b) => { sent = b; return Response.json({ steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(answer) }] }] }); },
    json: o => Response.json(o), fail: (status, error) => Response.json({ error }, { status }),
  };
  const r = await design({}, body, tools);
  return { status: r.status, body: await r.json(), sent };
};
const room = { room: 'living', w: 5, l: 4, style: 'scandi', items: ['sofa', 'rug', 'pier'], wishes: ['green', 'no dark'] };

test('design endpoint asks with known parts only and drops what it does not know', async () => {
  const one = { name: words, why: words, wall: '#ffffff', sofaColor: 'red', sofa: 'curved', rug: 'lines', feature: 'gold', extra: 'x' };
  const { status, body, sent } = await call(room, { designs: [one, one, one, one] });
  expect(status).toBe(200);
  expect(body.designs).toHaveLength(4);
  expect(body.designs[0]).toEqual({ name: words, why: words, wall: '#ffffff', sofa: 'curved', rug: 'lines' });
  const fields = sent.response_format.schema.properties.designs.items.properties;
  expect(Object.keys(fields)).toEqual(expect.arrayContaining(['sofa', 'sofaColor', 'rug', 'rugColor', 'feature']));
  expect(fields.pier).toBeUndefined();
  expect(sent.input[0].text).toContain('green, no dark');
  expect(sent.input[0].text).not.toContain('notes about the wishes');
  expect((await call({ ...room, text: 'She reads "a lot"' }, { designs: [one, one, one, one] })).sent.input[0].text).toContain('She reads \\"a lot\\"');
  expect((await call({ ...room, text: 'x'.repeat(1001) }, {})).status).toBe(422);
  expect((await call({ ...room, text: { a: 1 } }, {})).status).toBe(422);
  expect((await call(room, { designs: [one] })).status).toBe(502);
  expect((await call({ ...room, style: 'constructor' }, {})).status).toBe(422);
  expect((await call({ ...room, wishes: ['Leyla lives alone'] }, {})).status).toBe(422);
});

test('design endpoint asks once more when Gemini is overloaded, but not when the limit is used up', async () => {
  const { design } = await import('../server/design.js');
  for (const [status, times] of [[503, 2], [429, 1]]) {
    let n = 0;
    const r = await design({}, room, { gemini: async () => { n++; return Response.json({}, { status }); }, json: o => Response.json(o), fail: (s, error) => Response.json({ error }, { status: s }) });
    expect([r.status, n]).toEqual([status, times]);
  }
});

test('sketch reading asks once more when Gemini is overloaded, but not when the limit is used up', async () => {
  const { layout } = await import('../server/layout.js');
  const found = { items: [{ type: 'sofa', box_2d: [100, 100, 300, 600], facing: 'down' }], openings: [] };
  const answer = () => Response.json({ steps: [{ type: 'model_output', content: [{ type: 'text', text: JSON.stringify(found) }] }] });
  for (const [first, status, times] of [[503, 200, 2], [429, 429, 1]]) {
    let n = 0;
    const r = await layout({}, { image: 'x', room: 'living', w: 5, l: 4 }, { gemini: async () => (n++ ? answer() : Response.json({}, { status: first })), json: o => Response.json(o), fail: (s, error) => Response.json({ error }, { status: s }) });
    expect([r.status, n]).toEqual([status, times]);
  }
});
