/// <reference types="chrome" />
// Al Qaryah's cars in the panel: those the worker had estimated on the pages open in this session (aq-store.ts). They are
// not in the data: the panel keeps them apart, so none of its lists of the sales, nor what the reader follows, holds one.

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

/** A car by its key: of the data, or of Al Qaryah's pages. */
export function useCarBy(): (id: string) => Car | undefined {
  const aq = useContext(AqCars);
  return (id) => CAR_BY_ID.get(id) ?? aq.get(id);
}
