import { AQ_CARS } from '../extension/aq';
import { AW_CARS } from '../extension/aw';
import { CP_CARS } from '../extension/cp';
import { EA_MOTORS } from '../extension/ea';
import { MH_CARS } from '../extension/mh';
import { PL_CARS } from '../extension/pl';
import { cx, useApp } from '../lib/app';
import type { Car, House } from '../lib/data';
import { usePageOf } from '../lib/details';
import { houseShort, inHall, listOnly } from '../lib/house';
import { LISTS } from '../lib/light';
import { Icon } from './bits';

// The way from a car followed live to where it is really sold: its own page on its house's site. Online, the bids are made
// there; of a car of a hall, it is what its house says of it, the live room having its own button (JoinHall.tsx). A car whose
// page has no address to give leads to its house's list.

/** Each house's own list of its cars, on its site. */
export const HOUSE_CARS: Record<House, string> = { ea: EA_MOTORS, mh: MH_CARS, aw: AW_CARS, aq: AQ_CARS, pl: PL_CARS, cp: CP_CARS, gc: LISTS.gc };

/** What the way to a car's page says: the auction itself online, its listing for a car of a hall, else its house's cars. */
const wordsOf = (c: Pick<Car, 'house' | 'url'>) => (listOnly(c) ? 'h.listOn' : inHall(c.house) ? 'h.seeOn' : 'h.bidOn');

interface Props {
  car: Car;
  /** In the extension's panel, the tab beside it goes there; else a link, in a new tab. */
  onGo?: (car: Car) => void;
}

/** In words, on the card of the car being sold. */
export function HouseLink({ car, onGo, className }: Props & { className?: string }) {
  const { t } = useApp();
  const page = usePageOf(car);
  const said = (
    <>
      {t(wordsOf(car), { house: houseShort(car.house, t) })}
      <Icon name="ext" size={15} />
    </>
  );
  if (onGo)
    return (
      <button type="button" className={cx('hlink', className)} onClick={() => onGo(car)}>
        {said}
      </button>
    );
  if (!page) return null;
  return (
    <a className={cx('hlink', className)} href={page} target="_blank" rel="noopener noreferrer">
      {said}
    </a>
  );
}

/** By its sign alone, at the end of a row: its name says where it leads. */
export function HouseIcon({ car, onGo }: Props) {
  const { t } = useApp();
  if (!car.url) return null;
  const name = `${t(wordsOf(car), { house: houseShort(car.house, t) })} : ${car.name}`;
  return onGo ? (
    <button type="button" className="hicon" aria-label={name} title={name} onClick={() => onGo(car)}>
      <Icon name="ext" size={16} />
    </button>
  ) : (
    <a className="hicon" href={car.url} aria-label={name} title={name} target="_blank" rel="noopener noreferrer">
      <Icon name="ext" size={16} />
    </a>
  );
}
