// What the parts of the extension tell each other: the content script (on Emirates Auction and Marhaba), the service
// worker and the side panel.

/** What the open page shows, as the content script reads it. Bids are in AED (on Marhaba, the starting price); null when
 *  not read. A Marhaba car's id is mh-<number>, as in the Raynlens data. */
export type PageInfo =
  | { kind: 'lot'; url: string; id: string; bid: number | null; bids: number | null }
  | { kind: 'list'; url: string; lots: { id: string; bid: number | null }[] }
  | { kind: 'other'; url: string };

export type Message =
  /** Content script → worker: the compact data of every lot (lite.ts). */
  | { type: 'rl:lite' }
  /** Content script → worker: open the side panel beside this tab (a click on the Raynlens box). */
  | { type: 'rl:open-panel' }
  /** Content script → worker and panel: the page changed; panel → content script: what does the page show? */
  | { type: 'rl:page'; page?: PageInfo };

export const isMessage = (m: unknown): m is Message =>
  typeof m === 'object' && m !== null && typeof (m as { type?: unknown }).type === 'string' && (m as { type: string }).type.startsWith('rl:');
