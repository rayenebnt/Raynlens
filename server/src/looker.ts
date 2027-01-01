// Has the photos of every car of the site looked at (eyes.ts), once each, and gives what they show to the feed: the car's repairs are then
// worked out with it (../../collector/src/repairs.ts). The cars whose sale is near are looked at first, one by one; then those to come, a
// few together, for half the price; then those that went through their sale. It runs only with a key for Claude (config.ts aiKey).
//
// Each house's photos are asked of its own server, one at a time, as the site's are (photos.ts), and a house that refuses one is left alone for
// half an hour. Those of PLC Auction and of Copart are never asked for: what is looked at is the copy the extension sent.
import { createHash } from 'node:crypto';
import { Refused } from '../../collector/src/http.ts';
import { photoAt } from '../../collector/src/normalize.ts';
import { MOST_PHOTOS, SIGHT_VERSION, sightOf } from '../../collector/src/sight.ts';
import type { Sight } from '../../collector/src/sight.ts';
import type { SentToSee, Sighting, Store } from '../../collector/src/store.ts';
import type { House, SnapshotLot } from '../../collector/src/view.ts';
import { Rest } from './eyes.ts';
import type { Eyes, How, Look } from './eyes.ts';
import { keyOf } from './feed.ts';
import type { Feed } from './feed.ts';
import type { SentHouse } from './photos.ts';
import { SEE_H, SEE_W } from './shrink.ts';
import type { Shrunk } from './shrink.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** A sale this near, or under way: its cars do not wait for the others. */
const NEAR_MS = 3 * HOUR;
/** A car whose photos said nothing is looked at again, an hour later, then two, and no more. */
const TRIES = 3;
const AGAIN_MS = HOUR;
/** A car that has this many more photos than were looked at is looked at again. */
const MORE = 3;
/** A car that has no photo to look at yet is thought of again after this. */
const LATER_MS = 10 * MIN;
const REFUSED_MS = 30 * MIN;
/** Cars sent together: as many as this, or their photos of this size, or those that waited this long. */
const BATCH_CARS = 40;
const BATCH_BYTES = 12_000_000;
const BATCH_WAIT_MS = 5 * MIN;
/** How often their answers are asked for, and of how many batches at a time; a car whose sale comes near is looked at on its own when they are
 *  this late; and they are given up after a day. */
const POLL_MS = 2 * MIN;
const POLLED = 10;
const SLOW_MS = 2 * HOUR;
const LOST_MS = 26 * HOUR;
/** Photos large enough, in this number, for a scratch to show. */
const LARGE = 600;
const SHARP_MIN = 4;
/** Nothing left to look at: new cars, and new photos, are looked for this often. */
const IDLE_MS = 30_000;
/** Al Wataneya's photos are on the server its bids are read from: none is asked for this close to the hour its vehicles close. */
const CLOSING_MS = 30 * MIN;
/** What was seen of a car stays this long: it is on the site for a month after its sale, and may come back. */
const KEPT_MS = 75 * DAY;
/** What the looks of a month cost so far, in US dollars (the store's `meta`). */
const SPENT = 'sight.usd';
/** What trials of other instructions may cost, from a start on, in US dollars. */
const TRIALS_USD = 2;
/** Signs that leave a car without a price: believed once they are seen twice. */
const HEAVY: ReadonlySet<Sight['signs'][number]> = new Set<Sight['signs'][number]>(['burnt', 'stripped']);

/** A photo of a car: its short name, and how to have it. */
interface Shot {
  name: string;
  get: () => Promise<Uint8Array | null>;
}
/** A car to look at. `alone`: at once, without waiting for others. */
interface Todo {
  key: string;
  house: House;
  shots: Shot[];
  alone: boolean;
}
interface Ready extends SentToSee {
  data: Uint8Array[];
  since: number;
}

const shortName = (of: string) => createHash('sha256').update(of).digest('hex').slice(0, 8);
const isSent = (house: House): house is SentHouse => house === 'pl' || house === 'cp';
const houseOf = (l: Pick<SnapshotLot, 'house'>): House => l.house ?? 'ea';

export interface LookerDeps {
  store: Pick<Store, 'photosToSee' | 'sightings' | 'saveSighting' | 'dropSightings' | 'sightBatches' | 'saveSightBatch' | 'dropSightBatch' | 'meta' | 'setMeta'>;
  feed: Pick<Feed, 'cars' | 'lot' | 'sighted'>;
  eyes: Eyes;
  /** The copy of a car's photo the extension sent (photos.ts). `small`: smaller than the site shows it, until a larger one comes. */
  sentPhoto: (house: SentHouse, id: number) => { name: string; small: boolean; read: () => Uint8Array } | null;
  download: (url: string) => Promise<{ data: Uint8Array | null }>;
  shrink: (file: Uint8Array) => Promise<Shrunk | null>;
  /** The most the looks may cost in a month, in US dollars. */
  usd: number;
  log: (msg: string) => void;
  now?: () => number;
}

export function createLooker({ store, feed, eyes, sentPhoto, download, shrink, usd, log, now = Date.now }: LookerDeps) {
  const iso = (ms: number) => new Date(ms).toISOString();
  const seen: Map<string, Sighting> = store.sightings();
  /** The cars sent together, since when, and those ready to be. */
  const sent = new Map<string, { cars: SentToSee[]; at: number }>();
  for (const b of store.sightBatches()) sent.set(b.id, { cars: b.cars, at: Date.parse(b.at) });
  let ready: Ready[] = [];
  /** A car whose photos are at hand, and could not be looked at: they are not asked for again. */
  let held: Ready | null = null;
  /** Cars that have nothing to look at yet, and houses that refused a photo: until when they are left. */
  const later = new Map<string, number>();
  const resting = new Map<House, number>();
  /** Cars that were not taken with others: looked at on their own. */
  const single = new Set<string>();
  const counts = { looked: 0, hard: 0, light: 0, sound: 0, nothing: 0 };
  let trials = 0;
  let polledAt = 0;
  let cleanedAt = 0;
  let restUntil = 0;
  let restWhy: Rest['why'] | null = null;
  /** The last reason told: the same one, hour after hour, is told once, until the service answers again. */
  let toldWhy: Rest['why'] | null = null;
  let stopped = false;
  let wake: (() => void) | null = null;

  const month = () => iso(now()).slice(0, 7);
  const spent = (): number => {
    const was = JSON.parse(store.meta(SPENT) ?? 'null') as { month: string; usd: number } | null;
    return was?.month === month() ? was.usd : 0;
  };
  const spend = (more: number) => void (more > 0 && store.setMeta(SPENT, JSON.stringify({ month: month(), usd: Math.round((spent() + more) * 1e6) / 1e6 })));

  const whenOf = (l: SnapshotLot) => Date.parse(l.sale?.at ?? l.endsAt ?? '') || Number.MAX_SAFE_INTEGER;
  const isPast = (l: SnapshotLot) => l.status === 'closed' || !!l.sale?.done;
  const isNear = (l: SnapshotLot) => !isPast(l) && whenOf(l) - now() < NEAR_MS;

  function shotsOf(l: SnapshotLot): Shot[] {
    const house = houseOf(l);
    if (isSent(house)) {
      const photo = sentPhoto(house, l.id);
      return photo && (!photo.small || isNear(l) || isPast(l)) ? [{ name: shortName(photo.name), get: async () => photo.read() }] : [];
    }
    return store.photosToSee(house, l.id).map((url) => ({ name: shortName(url), get: async () => (await download(house === 'ea' ? photoAt(url, SEE_W, SEE_H) : url)).data }));
  }

  /** Whether a car may have to be looked at, as far as what is at hand tells: never, not with these instructions, in doubt, or with more photos
   *  since. */
  function wants(l: SnapshotLot, key: string): boolean {
    if ((later.get(key) ?? 0) > now()) return false;
    const was = seen.get(key);
    if (!was) return true;
    if ((was.version < SIGHT_VERSION || was.doubt || !was.sight) && was.tries < TRIES) return now() - Date.parse(was.at) >= was.tries * AGAIN_MS;
    return isSent(houseOf(l)) || (was.of.length < MOST_PHOTOS && l.photos >= was.of.length + MORE);
  }

  /** What there is to look at of a car that may have to be; null when that is nothing, or nothing new. */
  function todoOf(l: SnapshotLot, key: string): Todo | null {
    const house = houseOf(l);
    // Marhaba shows a card in place of the photos still to come, and one photo in its lists, before the car's page is read; of a car of Gulf
    // Cars Auction read before its photos were kept, the first one is known.
    if (house === 'mh' && !l.photo) return null;
    const shots = shotsOf(l);
    if (!shots.length || ((house === 'mh' || house === 'gc') && shots.length < MORE && !isNear(l) && !isPast(l))) return null;
    const was = seen.get(key);
    if (was?.sight && was.version >= SIGHT_VERSION && !was.doubt) {
      const fresh = shots.filter((s) => !was.of.includes(s.name)).length;
      if (fresh < shots.length && shots.length < was.of.length + MORE) return null;
    } else if (was && was.tries >= TRIES && shots.every((s) => was.of.includes(s.name))) return null;
    return { key, house, shots, alone: isNear(l) || !!was?.doubt || single.has(key) };
  }

  /** The next car to look at. */
  function pick(): Todo | null {
    const at = now();
    const cars = [...feed.cars()].map((l) => ({ l, key: keyOf(l), past: isPast(l), when: whenOf(l) }));
    const closing = cars.some(({ l, when }) => l.house === 'aw' && Math.abs(when - at) < CLOSING_MS);
    const waiting = new Set(ready.map((r) => r.car));
    /** The cars sent together, and since when. */
    const away = new Map([...sent.values()].flatMap((b) => b.cars.map((c) => [c.car, b.at] as const)));
    const due = cars.filter(({ l, key }) => {
      if (waiting.has(key) || (resting.get(houseOf(l)) ?? 0) > at || (closing && l.house === 'aw')) return false;
      const since = away.get(key);
      return (since === undefined || (isNear(l) && at - since > SLOW_MS)) && wants(l, key);
    });
    due.sort((a, b) => Number(a.past) - Number(b.past) || (a.past ? b.when - a.when : a.when - b.when));
    for (const { l, key } of due) {
      const todo = todoOf(l, key);
      if (todo) return todo;
      later.set(key, at + LATER_MS);
    }
    return null;
  }

  /** What became of a look: kept, and told to the feed. Nothing said: kept as such, and what was known of the car stays. */
  function settle(cars: { car: SentToSee; look: Look | undefined }[]): void {
    if (stopped) return;
    const told: [string, Sight][] = [];
    for (const { car, look } of cars) {
      spend(look?.usd ?? 0);
      const was = seen.get(car.car);
      const at = iso(now());
      const sight = look ? sightOf(look.answer, car.photos, car.sharp) : null;
      single.delete(car.car);
      if (!sight) {
        counts.nothing += 1;
        // Its photos show no car: looking at them again would not show one.
        if (look?.answer) log(`eyes: no car in the photos of ${car.car}`);
        const tries = look?.answer ? TRIES : (was?.tries ?? 0) + 1;
        const row: Sighting = { version: was?.version ?? SIGHT_VERSION, sight: was?.sight ?? null, doubt: was?.doubt ?? false, of: car.of, tries, at };
        seen.set(car.car, row);
        store.saveSighting(car.car, row);
        continue;
      }
      const doubt = !was?.doubt && sight.signs.some((s) => HEAVY.has(s));
      const kept: Sight = doubt ? { ...sight, signs: sight.signs.filter((s) => !HEAVY.has(s)) } : sight;
      const row: Sighting = { version: SIGHT_VERSION, sight: kept, doubt, of: car.of, tries: 0, at };
      seen.set(car.car, row);
      store.saveSighting(car.car, row);
      told.push([car.car, kept]);
      counts.looked += 1;
      counts[sight.hits.some((h) => h.force === 'hard') ? 'hard' : sight.hits.length ? 'light' : 'sound'] += 1;
      if (counts.looked === 1 || counts.looked % 100 === 0) log(`eyes: cars looked at: ${counts.looked} (${counts.hard} hit hard, ${counts.light} lightly); ${spent().toFixed(2)} $ this month`);
    }
    if (told.length) feed.sighted(told);
  }

  /** The photos of a car, as they are looked at; null when they could not be had for now. */
  async function prepare({ key, house, shots }: Todo): Promise<Ready | null> {
    const data: Uint8Array[] = [];
    let large = 0;
    let failed = 0;
    for (const shot of shots) {
      if (stopped) return null;
      try {
        const file = await shot.get();
        const photo = file?.length ? await shrink(file) : null;
        if (!photo) continue;
        data.push(photo.data);
        if (photo.from >= LARGE) large += 1;
      } catch (err) {
        if (err instanceof Refused) {
          resting.set(house, now() + REFUSED_MS);
          log(`eyes: REFUSED by a photo server (${err.message}); none is asked of that house (${house}) for 30 minutes`);
          return null;
        }
        failed += 1;
      }
    }
    if (failed * 2 > shots.length) {
      later.set(key, now() + AGAIN_MS);
      return null;
    }
    return { car: key, of: shots.map((s) => s.name), photos: data.length, sharp: large >= SHARP_MIN, data, since: now() };
  }

  /** Sends together the cars that are ready, once they are enough, or waited enough, or no other comes (`all`). */
  async function sendReady(all: boolean): Promise<void> {
    if (!ready.length) return;
    const size = ready.reduce((n, r) => n + r.data.reduce((m, p) => m + p.length, 0), 0);
    if (!all && ready.length < BATCH_CARS && size < BATCH_BYTES && now() - ready[0]!.since < BATCH_WAIT_MS) return;
    const cars = ready;
    ready = [];
    try {
      const id = await eyes.send(cars.map((c) => c.data));
      if (stopped) return;
      toldWhy = null;
      const sentCars = cars.map(({ car, of, photos, sharp }): SentToSee => ({ car, of, photos, sharp }));
      store.saveSightBatch(id, sentCars, iso(now()));
      sent.set(id, { cars: sentCars, at: now() });
    } catch (err) {
      if (err instanceof Rest) ready = [...cars, ...ready];
      // One of them was not taken: each is looked at on its own.
      else for (const c of cars) single.add(c.car);
      throw err;
    }
  }

  /** The answers of the cars sent together that are there. A batch that has none yet is asked for again after the others. */
  async function collect(): Promise<void> {
    for (const [id, batch] of [...sent].slice(0, POLLED)) {
      const { cars, at } = batch;
      let looks: Map<number, Look> | null = null;
      try {
        looks = await eyes.answers(id);
        if (!looks && now() - at < LOST_MS) {
          sent.delete(id);
          sent.set(id, batch);
          continue;
        }
      } catch (err) {
        if (err instanceof Rest) throw err;
        log(`eyes: the answers of ${cars.length} cars cannot be had (${err instanceof Error ? err.message.slice(0, 120) : 'no reason given'}): they are looked at again`);
      }
      if (stopped) return;
      sent.delete(id);
      store.dropSightBatch(id);
      if (looks) settle(cars.map((car, i) => ({ car, look: looks.get(i) })));
    }
  }

  /** One thing done; gives how long to wait before the next. */
  async function turn(): Promise<number> {
    const at = now();
    if (at < restUntil) return restUntil - at;
    restWhy = null;
    if (spent() >= usd) throw new Rest('spent');
    if (at - cleanedAt > DAY) {
      cleanedAt = at;
      const before = iso(at - KEPT_MS);
      store.dropSightings(before);
      for (const [key, was] of seen) if (was.at < before) seen.delete(key);
      for (const [key, until] of later) if (until < at) later.delete(key);
    }
    if (sent.size && at - polledAt >= POLL_MS) {
      polledAt = at;
      await collect();
    }
    const todo = pick();
    if (!todo) {
      await sendReady(true);
      return IDLE_MS;
    }
    const car = held?.car === todo.key ? held : await prepare(todo);
    held = null;
    if (!car) return 0;
    if (!car.data.length) settle([{ car, look: undefined }]);
    else if (!todo.alone) ready.push(car);
    else {
      try {
        settle([{ car, look: await eyes.look(car.data) }]);
        toldWhy = null;
      } catch (err) {
        if (err instanceof Rest) {
          held = car;
          throw err;
        }
        log(`eyes: the photos of a car were not taken (${err instanceof Error ? err.message.slice(0, 120) : 'no reason given'})`);
        settle([{ car, look: undefined }]);
      }
    }
    await sendReady(false);
    return 0;
  }

  const pause = (ms: number) =>
    new Promise<void>((done) => {
      const timer = setTimeout(done, Math.min(ms, HOUR));
      wake = () => {
        clearTimeout(timer);
        done();
      };
    });

  const WHY: Record<Rest['why'], string> = {
    key: 'the key of Claude (ANTHROPIC_API_KEY) is not accepted',
    credit: 'no credit is left for Claude: add some on platform.claude.com',
    busy: 'Claude asks to slow down',
    down: 'Claude does not answer',
    spent: `${usd} $ spent this month, the most allowed (RAYNLENS_AI_USD)`,
  };

  return {
    turn,

    /** Looks at the cars, one thing after another, until it is stopped. */
    async run(): Promise<void> {
      while (!stopped) {
        let wait = 0;
        try {
          wait = await turn();
        } catch (err) {
          wait = MIN;
          if (stopped) break;
          if (err instanceof Rest) {
            wait = err.ms;
            restUntil = now() + err.ms;
            restWhy = err.why;
            if (toldWhy !== err.why) log(`eyes: ${WHY[err.why]}; tried again in ${Math.round(err.ms / MIN)} min`);
            toldWhy = err.why;
          } else log(`eyes: ${err instanceof Error ? err.message.slice(0, 200) : 'an error'}`);
        }
        if (wait > 0 && !stopped) await pause(wait);
      }
    },

    /** What was seen of a car, and how many photos it has to look at: for the team to check the one against the others (web.ts). Null for a car
     *  the site does not have. */
    seen(key: string): ({ photos: number } & Partial<Omit<Sighting, 'of'>>) | null {
      const l = feed.lot(key);
      if (!l) return null;
      const { of: _, ...was }: Partial<Sighting> = seen.get(key) ?? {};
      return { photos: shotsOf(l).length, ...was };
    },

    /** One of these photos, asked for again and brought down as it is looked at; null when it cannot be had now. */
    async photo(key: string, i: number): Promise<Uint8Array | null> {
      const l = feed.lot(key);
      const shot = l && (resting.get(houseOf(l)) ?? 0) <= now() ? shotsOf(l)[i] : undefined;
      if (!l || !shot) return null;
      try {
        const file = await shot.get();
        return file?.length ? ((await shrink(file))?.data ?? null) : null;
      } catch (err) {
        if (err instanceof Refused) resting.set(houseOf(l), now() + REFUSED_MS);
        return null;
      }
    },

    /** These photos looked at with other instructions, for the team to compare them: nothing of it is kept. Null once the trials cost enough. */
    async tried(photos: readonly Uint8Array[], how: How): Promise<Look | null> {
      if (trials >= TRIALS_USD || spent() >= usd) return null;
      const look = await eyes.look(photos, how);
      trials += look.usd;
      spend(look.usd);
      return look;
    },

    /** `waiting`: the cars still to look at, as far as is known without asking for their photos. */
    stats() {
      const cars = [...feed.cars()];
      return {
        ...counts,
        known: cars.filter((l) => seen.get(keyOf(l))?.sight).length,
        waiting: cars.filter((l) => wants(l, keyOf(l)) && !seen.get(keyOf(l))?.sight).length,
        sent: [...sent.values()].reduce((n, b) => n + b.cars.length, 0),
        resting: restWhy,
      };
    },

    stop(): void {
      stopped = true;
      wake?.();
    },
  };
}

export type Looker = ReturnType<typeof createLooker>;
