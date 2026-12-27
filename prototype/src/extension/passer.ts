/// <reference types="chrome" />
// The alert of the cars followed about to come up in the hall (passing.ts), in the browser. While the reader follows a car of such a
// sale, the worker asks the Raynlens server which cars are about to come up: the same question from everyone, answered alike, every
// minute while a sale is under way, else as the next one starts. One of the reader's cars shows a notification; a click on it opens
// the hall's live room, its second button the car's analysis on the Raynlens site. It goes once the car's turn is over. The panel
// turns the alert off; it comes with the plans the extension comes with.

import { feedsHalls } from './dev';
import { hallCars, PASS_OFF_KEY, PASSED_KEY, readLang, readSession, SITE_WATCHED_KEY, STATE_KEY, subscribed, WATCHED_KEY } from './keep';
import { clearNotes, oneByOne, openRoom, openTab, roomOf, roomTab, showNote } from './notes';
import { aheadOf, lookAt, LOOK_MS, nextLookAt, NOTHING_TOLD, noteOfCar, noteOfRoom, roomName, type Ahead, type HallAhead, type PassNote, type Told } from './passing';
import type { HallHouse } from './remind';
import { forgetSales } from './reminder';
import { isStraight } from './way';
import { EXTENSION_SERVER, keyHeaders, raynlensAt } from '../lib/snapshot';

const ALARM = 'rl.passing';
/** A notification's name: this, then its car's key ("rl.pass.mh-12345") or its room's (roomName). */
const NOTE = 'rl.pass.';
const SAMPLE = 'mh-sample';

/** The cars about to come up, as the server says it now, with their max bids when the account's plan shows them; null when it does
 *  not answer. */
async function readAhead(): Promise<Ahead | null> {
  try {
    const token = await readSession();
    const res = await fetch(`${EXTENSION_SERVER}api/passing`, {
      cache: 'no-store',
      credentials: 'omit',
      headers: { ...keyHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? aheadOf(await res.json()) : null;
  } catch {
    return null;
  }
}

/** The cars followed, on the site and in the panel; none while the alert is off. */
const carsIn = (kept: Record<string, unknown>): Set<string> => {
  const on = kept[PASS_OFF_KEY] !== true && subscribed((kept[STATE_KEY] as { plan?: unknown } | undefined)?.plan);
  return new Set(on ? [...hallCars(kept[WATCHED_KEY]), ...hallCars(kept[SITE_WATCHED_KEY])] : []);
};

/** Shows one, in the reader's language, as `write` words it: a click opens the hall's live room (notes.ts openRoom), or its house's site
 *  when nobody knows the way straight there. */
async function tell(name: string, hall: HallAhead, write: (lang: Awaited<ReturnType<typeof readLang>>, straight: boolean) => PassNote, brief = false): Promise<void> {
  const straight = (await roomTab(hall.house, hall.lane)) !== null || isStraight(hall.house, await roomOf(hall.sale));
  await showNote(`${NOTE}${name}`, write(await readLang(), straight), brief);
}

/** The cars the reader has started to follow since the last look. */
const fresh = new Set<string>();

const look = oneByOne(async () => {
  const kept = await chrome.storage.local.get([PASS_OFF_KEY, STATE_KEY, WATCHED_KEY, SITE_WATCHED_KEY, PASSED_KEY]);
  const cars = carsIn(kept);
  if (!cars.size) {
    await chrome.alarms.clear(ALARM);
    return clearNotes((id) => id.startsWith(NOTE));
  }
  // Whatever happens below, there is a next time.
  await chrome.alarms.create(ALARM, { when: Date.now() + LOOK_MS });
  const ahead = await readAhead();
  if (!ahead) return;
  const now = Date.now();
  const { tell: due, last, rooms, stay, told } = lookAt(ahead.halls, cars, (kept[PASSED_KEY] as Told | undefined) ?? NOTHING_TOLD, now, new Set(fresh));
  fresh.clear();
  await chrome.alarms.create(ALARM, { when: nextLookAt(ahead, [...stay].some((name) => name in told.cars), now) });
  await chrome.storage.local.set({ [PASSED_KEY]: told });
  const shown = await chrome.notifications.getAll();
  await clearNotes((id) => id.startsWith(NOTE) && id !== `${NOTE}${SAMPLE}` && !stay.has(id.slice(NOTE.length)));
  for (const p of [...due, ...last.filter(({ car }) => `${NOTE}${car.key}` in shown)]) await tell(p.car.key, p.hall, (lang, straight) => noteOfCar(p, lang, straight));
  const feeds = rooms.length > 0 && (await feedsHalls());
  for (const room of rooms) {
    // The reader is in it already, with nothing more to open.
    if (!feeds && (await roomTab(room.hall.house, room.hall.lane)) !== null) continue;
    // It says more than the reminder of the same sale, when that one is still there.
    await forgetSales(room.hall.house);
    await tell(roomName(room.hall), room.hall, (lang, straight) => noteOfRoom(room, lang, straight, feeds));
  }
});

/** The reader's click on a notification: the hall's live room; on its second button, the car's analysis on the Raynlens site. */
async function go(id: string, button = 0): Promise<void> {
  if (!id.startsWith(NOTE)) return;
  void chrome.notifications.clear(id);
  const name = id.slice(NOTE.length);
  if (button === 1) return openTab(raynlensAt(name === SAMPLE ? '' : `#lot-${name}`));
  const { [PASSED_KEY]: told } = await chrome.storage.local.get(PASSED_KEY);
  // The block: "aq-20270114-b" for a room and for a car told there; else its house, "mh-sample".
  const block = name.startsWith(roomName({ key: '' })) ? name.slice(roomName({ key: '' }).length) : ((told as Told | undefined)?.cars[name]?.hall ?? name);
  const [house, sale, lane = null] = block.split('-');
  await openRoom(house as HallHouse, `${house}-${sale}`, lane);
}

/** The panel's example: a made-up car, as a real one will show. */
export async function showPassSample(): Promise<void> {
  const hall: HallAhead = { key: SAMPLE, house: 'mh', sale: SAMPLE, lane: null, empty: null, pause: null, soon: [], left: [] };
  const car = { key: SAMPLE, n: 5, run: 45, name: 'Kia Sportage 2020', max: 31_500, about: false };
  await tell(SAMPLE, hall, (lang, straight) => noteOfCar({ car, hall }, lang, straight, true), true);
}

/** In the worker, as it starts. */
export function startPasser(): void {
  if (!EXTENSION_SERVER) return;
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) void look();
  });
  chrome.runtime.onStartup.addListener(() => void look());
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const key of [WATCHED_KEY, SITE_WATCHED_KEY]) {
      const had = new Set(hallCars(changes[key]?.oldValue));
      for (const car of hallCars(changes[key]?.newValue)) if (!had.has(car)) fresh.add(car);
    }
    const { oldValue, newValue } = (changes[STATE_KEY] ?? {}) as { oldValue?: { plan?: unknown }; newValue?: { plan?: unknown } };
    if ([PASS_OFF_KEY, WATCHED_KEY, SITE_WATCHED_KEY].some((key) => key in changes) || oldValue?.plan !== newValue?.plan) void look();
  });
  chrome.notifications.onClicked.addListener((id) => void go(id).catch(() => {}));
  chrome.notifications.onButtonClicked.addListener((id, button) => void go(id, button).catch(() => {}));
  // A browser can lose its alarms as it closes.
  void chrome.alarms.get(ALARM).then((alarm) => {
    if (!alarm) void look();
  });
}
