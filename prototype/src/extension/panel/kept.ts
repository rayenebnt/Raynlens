/// <reference types="chrome" />
import { useEffect, useState } from 'react';
import { DEV_GONE_KEY, DEV_KEY, devCodeOf } from '../keep';

/** What the extension keeps under these names (keep.ts), as `read` makes it out, and again as soon as one changes; null until read.
 *  Both stay the same from one draw to the next. */
export function useKept<V>(keys: readonly string[], read: (kept: Record<string, unknown>) => V): V | null {
  const [value, setValue] = useState<V | null>(null);
  useEffect(() => {
    const load = () => void chrome.storage.local.get([...keys]).then((kept) => setValue(read(kept)));
    const onChange = (changes: Record<string, unknown>, area: string) => {
      if (area === 'local' && keys.some((key) => key in changes)) load();
    };
    load();
    chrome.storage.onChanged.addListener(onChange);
    return () => chrome.storage.onChanged.removeListener(onChange);
  }, [keys, read]);
  return value;
}

const DEV_KEYS = [DEV_KEY, DEV_GONE_KEY];
const readTeam = (kept: Record<string, unknown>) => ({ code: devCodeOf(kept[DEV_KEY]), gone: kept[DEV_GONE_KEY] === true });
/** The team's code in this browser (../dev.ts): '' without one; `gone`: the server refused the one there was. null until read. */
export const useDev = () => useKept(DEV_KEYS, readTeam);
