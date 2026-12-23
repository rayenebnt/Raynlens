/// <reference types="chrome" />
// Al Qaryah's cars in the panel: those the worker had estimated on the pages open in this session (aq-store.ts). Once their
// sale is known, they are in the data too, a moment later; the others are only known here, so none of the panel's lists of
// the sales, nor what the reader follows, holds one.

import { createContext, useContext, useEffect, useState } from 'react';
import { AQ_STORE, aqLots } from '../aq-store';
import { NO_SHEETS } from '../lite';
import { CAR_BY_ID, carOf, type Car } from '../../lib/data';

type Cars = ReadonlyMap<string, Car>;
const NONE: Cars = new Map();

/** The estimated cars, by key (aq-<lot number>), kept current as pages are opened. */
export function useAqCars(): Cars {
  const [cars, setCars] = useState<Cars>(NONE);
  useEffect(() => {
    const take = (v: unknown) => setCars(new Map(aqLots(v).map((l) => [`aq-${l.id}`, carOf(l, NO_SHEETS)])));
    const onChange = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'session' && AQ_STORE in changes) take(changes[AQ_STORE].newValue);
    };
    chrome.storage.onChanged.addListener(onChange);
    void chrome.storage.session.get(AQ_STORE).then(
      (got) => take(got[AQ_STORE]),
      () => {},
    );
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, []);
  return cars;
}

export const AqCars = createContext<Cars>(NONE);

/** A car by its key: of the data, or of Al Qaryah's pages; of these, when they show again a car whose sale in the data has begun. */
export function useCarBy(): (id: string) => Car | undefined {
  const aq = useContext(AqCars);
  return (id) => {
    const kept = CAR_BY_ID.get(id);
    const seen = aq.get(id);
    const again = !!kept?.hall && !!seen?.hall && kept.hall.at <= Date.now() && seen.hall.at > kept.hall.at;
    return kept && !again ? kept : (seen ?? kept);
  };
}
