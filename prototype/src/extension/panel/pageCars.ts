/// <reference types="chrome" />
// The cars of Al Qaryah, PLC Auction and Copart in the panel: those the worker had estimated on the pages open in this session
// (estimates.ts). Once its sale is known, a car the team read is in the data too, a moment later (not those PLC Auction sells for
// Emirates Auction or Copart, or at a fixed price); the others are only known here, so none of the panel's lists of the sales, nor
// what the reader follows, holds one.

import { createContext, useContext, useEffect, useState } from 'react';
import { AQ_STORE } from '../aq-store';
import { PL_STORE } from '../pl-store';
import { CP_STORE } from '../cp-store';
import { lotsKept } from '../estimates';
import { NO_SHEETS } from '../lite';
import { CAR_BY_ID, carOf, type Car } from '../../lib/data';

type Cars = ReadonlyMap<string, Car>;
const NONE: Cars = new Map();
const STORES = [AQ_STORE, PL_STORE, CP_STORE];

/** The estimated cars, by key (aq-<lot number>, pl-<number>, cp-<lot number>), kept current as pages are opened. */
export function usePageCars(): Cars {
  const [cars, setCars] = useState<Cars>(NONE);
  useEffect(() => {
    // Every car of these stores, again at each change of one of them: by its key, of one house each.
    const kept: Record<string, Car[]> = {};
    const take = (values: Record<string, unknown>) => {
      for (const [store, v] of Object.entries(values)) kept[store] = lotsKept(v).map((l) => carOf(l, NO_SHEETS));
      setCars(new Map(Object.values(kept).flatMap((list) => list.map((c) => [c.id, c] as const))));
    };
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      const mine = STORES.filter((s) => s in changes);
      if (area === 'session' && mine.length) take(Object.fromEntries(mine.map((s) => [s, changes[s].newValue])));
    };
    chrome.storage.onChanged.addListener(onChange);
    void chrome.storage.session.get(STORES).then(take, () => {});
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, []);
  return cars;
}

export const PageCars = createContext<Cars>(NONE);

/** A car by its key: of the data, or of the pages; of these, when they show again a car whose sale in the data has begun. */
export function useCarBy(): (id: string) => Car | undefined {
  const pages = useContext(PageCars);
  return (id) => {
    const kept = CAR_BY_ID.get(id);
    const seen = pages.get(id);
    const again = !!kept?.hall && !!seen?.hall && kept.hall.at <= Date.now() && seen.hall.at > kept.hall.at;
    return kept && !again ? kept : (seen ?? kept);
  };
}
