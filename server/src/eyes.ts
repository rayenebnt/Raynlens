// The eyes: Claude looks at the photos of a car and says what they show of its damage, in the words it is given
// (../../collector/src/sight.ts). There are two looks: the first, for every car, by the cheapest model; the second, by a better one, for the few
// whose first look has to be checked (looker.ts). A car whose sale is near is looked at at once; the others go together in batches, most of
// them answered within the hour, for half the price. Nothing goes with the photos: neither the car's name, nor its house, nor the site it is
// for.
import Anthropic from '@anthropic-ai/sdk';
import { ANSWER, ANSWER_AGAIN, ASKED, ASKED_AGAIN } from '../../collector/src/sight.ts';

/** What is asked at each look, of which model, and what it costs in US dollars for a million tokens. */
const LOOKS = {
  first: { asked: ASKED, answer: ANSWER, model: 'claude-haiku-5-5', read: 0.1, cached: 0.01, kept: 0.125, written: 0.5 },
  again: { asked: ASKED_AGAIN, answer: ANSWER_AGAIN, model: 'claude-sonnet-5-6', read: 2, cached: 0.1, kept: 2.5, written: 10 },
};
type Which = keyof typeof LOOKS;
/** A batch costs this part of it. */
const BATCH_SHARE = 0.5;
/** Room for it to think a little, then for the answer, which takes a few hundred tokens at most. */
const MOST_TOKENS = 4_000;

const MIN = 60_000;
/** Without a right key, any credit left, or once the month's limit is spent (looker.ts), nothing is asked again before this; nor while the
 *  service is busy, or down. */
const REST_MS = { key: 60 * MIN, credit: 60 * MIN, spent: 60 * MIN, busy: MIN, down: 3 * MIN };
const MOST_REST_MS = 60 * MIN;

/** A car to look at, by its photos. `again`: for the second time. */
export interface ToSee {
  data: readonly Uint8Array[];
  again?: boolean;
}
const whichOf = (car: ToSee): Which => (car.again ? 'again' : 'first');

/** What a look gave. `answer`: what sight.ts sightOf reads; null when it gave none. */
export interface Look {
  answer: unknown;
  usd: number;
}

/** Nothing can be asked for now, whichever the car. */
export class Rest extends Error {
  readonly why: keyof typeof REST_MS;
  readonly ms: number;
  constructor(why: keyof typeof REST_MS, ms = REST_MS[why]) {
    super(why);
    this.why = why;
    this.ms = Math.min(ms, MOST_REST_MS);
  }
}

/** Why a request failed: a reason that holds for every car (no answer, or none that can be read, is one), or the car's own (its photos were not
 *  taken), which is given back as it is. */
function reasonOf(err: unknown): unknown {
  if (!(err instanceof Anthropic.APIError) || err instanceof Anthropic.APIConnectionError) return new Rest('down');
  const { status = 0 } = err;
  // No credit left, or the limit set at the service reached: some of these come as a request that is refused.
  if (status === 402 || /credit balance|spend(?:ing)? limit|billing/i.test(`${err.type ?? ''} ${err.message}`)) return new Rest('credit');
  if (status === 401 || status === 403) return new Rest('key');
  if (status === 429) {
    const after = Number(err.headers?.get('retry-after'));
    return new Rest('busy', Number.isFinite(after) && after > 0 ? after * 1_000 : undefined);
  }
  return status >= 500 || status === 408 ? new Rest('down') : err;
}

function paramsOf(car: ToSee): Anthropic.MessageCreateParamsNonStreaming {
  const { model, asked, answer } = LOOKS[whichOf(car)];
  return {
    model,
    max_tokens: MOST_TOKENS,
    // The same for every car: read again for a tenth of the price.
    system: [{ type: 'text', text: asked, cache_control: { type: 'ephemeral' } }],
    messages: [
      {
        role: 'user',
        content: [
          ...car.data.map((p) => ({ type: 'image' as const, source: { type: 'base64' as const, media_type: 'image/jpeg' as const, data: Buffer.from(p).toString('base64') } })),
          { type: 'text' as const, text: car.data.length > 1 ? `These are ${car.data.length} photos of the vehicle.` : 'This is the only photo of the vehicle.' },
        ],
      },
    ],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: answer } },
  };
}

/** What a message says and what it cost. One that was declined, or cut short, says nothing. */
function lookOf({ content, stop_reason, usage }: Anthropic.Message, which: Which, share = 1): Look {
  const { read, cached, kept, written } = LOOKS[which];
  const tokens = usage.input_tokens * read + (usage.cache_read_input_tokens ?? 0) * cached + (usage.cache_creation_input_tokens ?? 0) * kept + usage.output_tokens * written;
  const usd = (tokens / 1_000_000) * share;
  if (stop_reason !== 'end_turn') return { answer: null, usd };
  try {
    return { answer: JSON.parse(content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')), usd };
  } catch {
    return { answer: null, usd };
  }
}

/** `base`, `fetch`: another service in its place, for the tests. */
export function openEyes({ key, base, fetch }: { key: string; base?: string; fetch?: typeof globalThis.fetch }) {
  // This key and nothing else: the library would also take a sign-in it finds on the machine.
  const client = new Anthropic({ apiKey: key, authToken: null, baseURL: base, fetch, timeout: 2 * MIN });
  const ask = async <T>(what: () => Promise<T>): Promise<T> => {
    try {
      return await what();
    } catch (err) {
      throw reasonOf(err);
    }
  };
  return {
    /** One car, at once. */
    look: (car: ToSee): Promise<Look> => ask(async () => lookOf(await client.messages.create(paramsOf(car)), whichOf(car))),

    /** Several cars together, each by its look and its place among them. Gives the number their answers are asked for with. */
    send: (cars: readonly ToSee[]): Promise<string> =>
      ask(async () => {
        const requests = cars.map((car, i) => ({ custom_id: `${whichOf(car)}-${i}`, params: paramsOf(car) }));
        return (await client.messages.batches.create({ requests }, { timeout: 5 * MIN })).id;
      }),

    /** The answers of cars sent together, by their place among them, once all are there: null before. A car whose photos could not be looked
     *  at has none. */
    answers: (id: string): Promise<Map<number, Look> | null> =>
      ask(async () => {
        if ((await client.messages.batches.retrieve(id)).processing_status !== 'ended') return null;
        const looks = new Map<number, Look>();
        for await (const { custom_id, result } of await client.messages.batches.results(id)) {
          const [which, i] = custom_id.split('-');
          if (result.type === 'succeeded') looks.set(Number(i), lookOf(result.message, which === 'again' ? 'again' : 'first', BATCH_SHARE));
        }
        return looks;
      }),
  };
}

export type Eyes = ReturnType<typeof openEyes>;
