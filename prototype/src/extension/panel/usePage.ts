/// <reference types="chrome" />
// Which page the panel is beside, and what it shows: the active tab of the panel's window (or ?tab=<id>, for a test), as
// its content script reads it, kept current as the reader changes tab, follows a link or the bid moves.

import { useCallback, useEffect, useRef, useState } from 'react';
import { carKeyOf, houseOfUrl, isArabicPage, nameIn } from '../site';
import { mhSaleIdOf } from '../mh';
import { awObjOf } from '../aw';
import { calendarOn } from '../calendars';
import { plPageOf, uaeByNumber } from '../pl';
import { adPageOf, adSiteOf } from '../ads';
import { CARS } from '../../lib/data';
import { isMessage, type Message, type PageInfo } from '../messages';
import { EXTENSION_SERVER, type House } from '../../lib/snapshot';
import { useDev } from './kept';

export interface Here {
  /** The browser's number of the tab beside the panel; null until the panel knows. */
  tab: number | null;
  /** null until the panel knows. */
  page: PageInfo | null;
  /** The auction house whose site the page is on (lib/house.ts HOUSES), else null. */
  house: House | null;
  /** The category « Développeur » is open in this browser (../dev.ts): the pages that only feed the site are read. */
  team: boolean;
  /** The site is read in Arabic: links open its Arabic pages. */
  arabic: boolean;
  /** Opens an address in the tab beside the panel. */
  go(url: string): void;
  /** Opens an address in a new tab, leaving the reader's page alone. */
  open(url: string): void;
  /** Opens the page of a car of Al Qaryah, PLC Auction or Copart from its card on the page beside the panel: the card has no
   *  address, or one with the chassis number, which stays on the page. */
  openCard(id: string): void;
  /** Brings into view the foot of Copart's list beside the panel, where its other pages are picked. */
  showFoot(): void;
}

const forced = Number(new URLSearchParams(location.search).get('tab')) || null;

/** What the pages of Al Wataneya (its own id, ?obj=…) and Gulf Cars Auction (the lot number) call each of their cars in the data: the
 *  car's key. */
const namesHeld = () => {
  const keys: Record<string, string> = {};
  for (const c of CARS) {
    const name = c.house === 'aw' ? awObjOf(c.url) : c.house === 'gc' ? c.num.toUpperCase() : null;
    if (name) keys[name] = c.id;
  }
  return keys;
};

/** Without an answer from the page (it is still loading), what its address says. */
function fromUrl(url: string, team: boolean): PageInfo {
  const site = team ? adSiteOf(url) : null;
  if (site) return { kind: 'ads', url, site, state: adPageOf(url) === 'other' ? 'none' : 'reading', doc: '', taken: 0, fresh: 0 };
  const id = carKeyOf(url, nameIn(url) ? namesHeld() : {});
  if (id) return { kind: 'lot', url, id, bid: null, bids: null };
  if (team && EXTENSION_SERVER && calendarOn(url)) return { kind: 'calendar', url, state: 'reading', sales: 0, until: null };
  const sale = mhSaleIdOf(url);
  const pl = plPageOf(url);
  if (pl && uaeByNumber(pl.from) === false) return { kind: 'other', url, abroad: true };
  return sale !== null ? { kind: 'sale', url, sale, lots: [], block: null } : { kind: 'other', url };
}

export function usePage(): Here {
  const [tab, setTab] = useState<{ id: number; url: string } | null>(null);
  const [page, setPage] = useState<PageInfo | null>(null);
  const tabRef = useRef<number | null>(null);
  const team = !!useDev()?.code;

  const look = useCallback(async () => {
    let found: chrome.tabs.Tab | undefined;
    try {
      found = forced ? await chrome.tabs.get(forced) : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
    } catch {
      found = undefined;
    }
    const id = found?.id ?? null;
    // Without access to a page (neither an auction house's site, nor dubizzle or YallaMotor), the browser does not give its
    // address.
    const url = found?.url ?? '';
    tabRef.current = id;
    setTab(id === null ? null : { id, url });
    if (id === null || !(houseOfUrl(url) || adSiteOf(url))) return setPage({ kind: 'other', url });
    const ask: Message = { type: 'rl:page' };
    try {
      const answer: unknown = await chrome.tabs.sendMessage(id, ask);
      setPage(answer && typeof answer === 'object' && 'kind' in answer ? (answer as PageInfo) : fromUrl(url, team));
    } catch {
      setPage(fromUrl(url, team));
    }
  }, [team]);

  useEffect(() => {
    void look();
    const onActivated = () => {
      if (!forced) void look();
    };
    const onUpdated = (id: number, change: chrome.tabs.OnUpdatedInfo) => {
      if (id === tabRef.current && (change.url || change.status === 'complete')) void look();
    };
    // The page's own news: a new bid, another lot opened without reloading.
    const onMessage = (msg: unknown, sender: chrome.runtime.MessageSender) => {
      if (isMessage(msg) && msg.type === 'rl:page' && msg.page && sender.tab?.id === tabRef.current) {
        const news = msg.page;
        setPage(news);
        setTab((t) => (t ? { ...t, url: news.url } : t));
      }
    };
    chrome.tabs.onActivated.addListener(onActivated);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.runtime.onMessage.addListener(onMessage);
    return () => {
      chrome.tabs.onActivated.removeListener(onActivated);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      chrome.runtime.onMessage.removeListener(onMessage);
    };
  }, [look]);

  const go = useCallback(async (url: string) => {
    const id = tabRef.current;
    if (id === null) await chrome.tabs.create({ url });
    else await chrome.tabs.update(id, { url });
  }, []);

  const openCard = useCallback((id: string) => {
    const ask: Message = { type: 'rl:open-card', id };
    if (tabRef.current !== null) void chrome.tabs.sendMessage(tabRef.current, ask).catch(() => {});
  }, []);

  const showFoot = useCallback(() => {
    const ask: Message = { type: 'rl:show-foot' };
    if (tabRef.current !== null) void chrome.tabs.sendMessage(tabRef.current, ask).catch(() => {});
  }, []);

  const url = tab?.url ?? '';
  return {
    tab: tab?.id ?? null,
    page,
    house: houseOfUrl(url),
    team,
    arabic: isArabicPage(url),
    go: (u) => void go(u),
    open: (u) => void chrome.tabs.create({ url: u }),
    openCard,
    showFoot,
  };
}
