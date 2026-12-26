import { AQ_AUCTIONS } from '../extension/aq';
import { MH_ROOM } from '../extension/mh';
import { cx, useApp } from '../lib/app';
import type { House } from '../lib/data';
import { houseShort } from '../lib/house';
import { Icon } from './bits';

// The way from Raynlens to the live room of a sale in the hall under way, on its house's own site: the reader bids there, with
// their account at that house. Marhaba's room has an address of its own. Al Qaryah's names the sale by an id nobody knows in
// advance: the button opens the page its menu starts from, and the line under it says what to click there.

/**
 * `main`: the first thing to do where it stands. `onGo`: in the extension's panel, which shows the room's tab when it is open
 * already; else a link, in a new tab.
 */
export function JoinHall({ house, main = false, onGo }: { house: House; main?: boolean; onGo?: () => void }) {
  const { t } = useApp();
  const look = cx('btn btn--sm', main ? 'btn--pri' : 'btn--line');
  const said = (
    <>
      {t('hb.join')}
      <Icon name="out" size={16} />
    </>
  );
  return (
    <div className="join">
      {onGo ? (
        <button type="button" className={look} onClick={onGo}>
          {said}
        </button>
      ) : (
        <a className={look} href={house === 'aq' ? AQ_AUCTIONS : MH_ROOM} target="_blank" rel="noopener noreferrer">
          {said}
        </a>
      )}
      <small>{t(house === 'aq' ? 'hb.joinAq' : 'hb.joinMh', { house: houseShort(house, t) })}</small>
    </div>
  );
}
