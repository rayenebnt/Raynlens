import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { ANSWER, ANSWER_AGAIN, ASKED, ASKED_AGAIN } from '../../collector/src/sight.ts';
import { openEyes, Rest, type Eyes } from '../src/eyes.ts';
import { failed, fakeClaude, message, type FakeClaude } from './fake-claude.ts';

const LOOK = 'POST /v1/messages';
const BATCH = 'POST /v1/messages/batches';
/** What the model says of a car: any object does here, sight.ts reads it. */
const SAID = { subject: 'car', hits: [] };
const photos = [Buffer.from('first photo'), Buffer.from('second photo')];
const car = { data: photos };

let fake: FakeClaude;
let eyes: Eyes;
before(async () => {
  fake = await fakeClaude();
  eyes = openEyes({ key: 'made-up-key', base: fake.base });
});
beforeEach(() => void (fake.calls.length = 0));
after(() => fake.close());

/** Within a millionth of a dollar. */
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('a car is looked at by its photos alone: nothing says which car it is, whose, nor for whom', async () => {
  fake.on(LOOK, { body: message(SAID) });
  const { answer, usd } = await eyes.look(car);
  assert.deepEqual(answer, SAID, 'what it thought before answering is passed over');
  // 1,000 tokens read, 2,000 read again from the cache, 400 written.
  near(usd, (1_000 * 0.1 + 2_000 * 0.01 + 400 * 0.5) / 1e6);

  const [{ headers, body }] = fake.calls as [(typeof fake.calls)[number]];
  // Whichever of its two headers the library puts it in.
  const keys = [headers['x-api-key'], headers.authorization].flatMap((h) => (h ? [String(h).replace(/^Bearer /, '')] : []));
  assert.ok(keys.length === 1 && keys[0] === 'made-up-key', 'the key given, and no other');
  assert.deepEqual(body.system, [{ type: 'text', text: ASKED, cache_control: { type: 'ephemeral' } }]);
  assert.deepEqual(body.output_config.format, { type: 'json_schema', schema: ANSWER });
  assert.deepEqual(body.messages, [
    {
      role: 'user',
      content: [
        ...photos.map((p) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: p.toString('base64') } })),
        { type: 'text', text: 'These are 2 photos of the vehicle.' },
      ],
    },
  ]);
  assert.deepEqual(Object.keys(body).sort(), ['max_tokens', 'messages', 'model', 'output_config', 'system'], 'and nothing else goes with them');

  await eyes.look({ data: [photos[0]!] });
  assert.equal(fake.calls[1]!.body.messages[0].content.at(-1).text, 'This is the only photo of the vehicle.');
});

test('the second look: the same photos, other words, a better model, at its own price', async () => {
  fake.on(LOOK, { body: message(SAID) });
  await eyes.look(car);
  const { answer, usd } = await eyes.look({ ...car, again: true });
  assert.deepEqual(answer, SAID);
  near(usd, (1_000 * 2 + 2_000 * 0.1 + 400 * 10) / 1e6);
  const [first, again] = fake.calls.map((c) => c.body);
  assert.notEqual(again.model, first.model);
  assert.deepEqual([again.system[0].text, again.output_config.format.schema], [ASKED_AGAIN, ANSWER_AGAIN]);
  assert.deepEqual(again.messages, first.messages);
  assert.deepEqual(Object.keys(again).sort(), Object.keys(first).sort());
});

test('declined, cut short or unreadable, an answer says nothing, and is paid for all the same', async () => {
  for (const said of [message('', { stop_reason: 'refusal', content: [] }), message('{"subject":"ca', { stop_reason: 'max_tokens' }), message('no list of words')]) {
    fake.on(LOOK, { body: said });
    const { answer, usd } = await eyes.look(car);
    assert.equal(answer, null);
    assert.ok(usd > 0);
  }
});

test('what stops every car is told from what stops this one', async () => {
  const why = async (): Promise<unknown> => {
    try {
      await eyes.look(car);
      return 'looked at';
    } catch (err) {
      return err instanceof Rest ? [err.why, err.ms] : 'its own';
    }
  };
  const HOUR = 3_600_000;
  fake.on(LOOK, failed(401, 'authentication_error', 'invalid x-api-key'));
  assert.deepEqual(await why(), ['key', HOUR]);
  fake.on(LOOK, failed(403, 'permission_error', 'not allowed'));
  assert.deepEqual(await why(), ['key', HOUR]);
  fake.on(LOOK, failed(402, 'billing_error', 'there is a problem with your billing information'));
  assert.deepEqual(await why(), ['credit', HOUR]);
  fake.on(LOOK, failed(400, 'invalid_request_error', 'Your credit balance is too low to access the API.'));
  assert.deepEqual(await why(), ['credit', HOUR], 'said as a request that is refused');
  fake.on(LOOK, failed(429, 'rate_limit_error', 'too many requests', { 'retry-after': '20' }));
  assert.deepEqual(await why(), ['busy', 20_000], 'as long as it asks for');
  fake.on(LOOK, failed(429, 'rate_limit_error', 'too many requests'));
  assert.deepEqual(await why(), ['busy', 60_000]);
  fake.on(LOOK, failed(529, 'overloaded_error', 'overloaded'));
  assert.deepEqual(await why(), ['down', 180_000]);
  fake.on(LOOK, failed(400, 'invalid_request_error', 'messages.0.content.0.image: could not process image'));
  assert.equal(await why(), 'its own');
});

test('a service that cannot be reached is down', async () => {
  const gone = openEyes({ key: 'made-up-key', base: fake.base, fetch: async () => Promise.reject(new TypeError('fetch failed')) });
  await assert.rejects(gone.look(car), (err) => err instanceof Rest && err.why === 'down');
});

test('cars sent together: each is known by its look and its place, for half the price, once all are answered', async () => {
  fake.on(BATCH, { body: fake.batch('batch_1', false) });
  assert.equal(await eyes.send([car, { data: [photos[1]!] }, car, { ...car, again: true }]), 'batch_1');
  const { requests } = fake.calls[0]!.body;
  assert.deepEqual(
    requests.map((r: any) => [r.custom_id, r.params.messages[0].content.length]),
    [
      ['first-0', 3],
      ['first-1', 2],
      ['first-2', 3],
      ['again-3', 3],
    ],
  );
  assert.deepEqual([requests[0].params.system[0].text, requests[3].params.system[0].text], [ASKED, ASKED_AGAIN]);

  const asked = 'GET /v1/messages/batches/batch_1';
  fake.on(asked, { body: fake.batch('batch_1', false) });
  assert.equal(await eyes.answers('batch_1'), null, 'not yet');

  fake.on(asked, { body: fake.batch('batch_1', true) });
  fake.on(`${asked}/results`, {
    body: [
      { custom_id: 'first-2', result: { type: 'succeeded', message: message(SAID) } },
      { custom_id: 'again-3', result: { type: 'succeeded', message: message(SAID) } },
      { custom_id: 'first-0', result: { type: 'succeeded', message: message('', { stop_reason: 'refusal', content: [] }) } },
      { custom_id: 'first-1', result: { type: 'errored', error: { type: 'error', error: { type: 'invalid_request_error', message: 'could not process image' } } } },
    ]
      .map((l) => JSON.stringify(l))
      .join('\n'),
  });
  const looks = (await eyes.answers('batch_1'))!;
  assert.deepEqual([...looks.keys()].sort(), [0, 2, 3], 'the one whose photos could not be read has none');
  assert.deepEqual(looks.get(2)!.answer, SAID);
  assert.equal(looks.get(0)!.answer, null);
  near(looks.get(2)!.usd, (1_000 * 0.1 + 2_000 * 0.01 + 400 * 0.5) / 2e6);
  near(looks.get(3)!.usd, (1_000 * 2 + 2_000 * 0.1 + 400 * 10) / 2e6);
});

test('answers that cannot be had: no longer there, or cut on the way', async () => {
  await assert.rejects(eyes.answers('batch_gone'), (err) => !(err instanceof Rest), 'nothing to wait for');
  fake.on('GET /v1/messages/batches/batch_2', { body: fake.batch('batch_2', true) });
  fake.on('GET /v1/messages/batches/batch_2/results', { body: '{"custom_id":"first-0","result":{"type":"succ' });
  await assert.rejects(eyes.answers('batch_2'), (err) => err instanceof Rest && err.why === 'down', 'asked for again later');
});
