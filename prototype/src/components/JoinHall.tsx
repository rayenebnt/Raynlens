import { isStraight, wayTo } from '../extension/way';
import { cx, useApp } from '../lib/app';
import { inLane } from '../lib/block';
import type { Car, House } from '../lib/data';
import { isOver, saleLanes, useHalls, useRoom } from '../lib/halls';
import { houseShort } from '../lib/house';
import { Icon } from './bits';

// The way from Raynlens to the live room of a sale in the hall under way, on its house's own site: the reader bids there, with
// their account at that house. One click leads into the room itself (extension/way.ts), each lane of a sale on several at once by its
// own button, until it is over. While the number of a room of Al Qaryah is not known, it leads to the page of its sales, and the line
// under the button says what to click there. So it does for a live sale of Copart, held online alone: to its sales under way. The room of
// a sale of Gulf Cars Auction goes by the number of that sale.

interface Props {
  house: House;
  /** The number of the sale (lib/car.ts Hall.id), and its cars, which say its lanes. */
  sale: number;
  cars: readonly Car[];
  /** On the page of a car: its lane alone, once it is known. */
  car?: Car;
  /** The first thing to do where it stands. */
  main?: boolean;
  /** For every hall of a day that has several under way: the page that shows them all. */
  all?: boolean;
  /** In the extension's panel, which shows the room's tab when it is open already; else a link, in a new tab. */
  onGo?: (lane: string | null) => void;
}

export function JoinHall({ house, sale, cars, car, main = false, all = false, onGo }: Props) {
  const { t } = useApp();
  const halls = useHalls();
  const its = useRoom(house, sale);
  const room = all ? null : house === 'gc' ? String(sale) : its;
  const straight = isStraight(house, room);
  const known = saleLanes(house, { id: sale }, cars, halls);
  const every = known.filter((l) => !isOver(house, { id: sale }, l.lane, halls));
  const own = every.filter((l) => car?.hall && inLane(car.hall, l));
  const several = straight && known.length > 1;
  const lanes = own.length ? own : several ? every : every.slice(0, 1);
  const look = cx('btn btn--sm', main ? 'btn--pri' : 'btn--line');
  return (
    <div className="join">
      {(lanes.length ? lanes : [{ lane: null }]).map(({ lane }) => {
        const said = (
          <>
            {several && lane ? t('hb.joinLane', { lane: lane.toUpperCase() }) : t('hb.join')}
            <Icon name="out" size={16} />
          </>
        );
        return onGo ? (
          <button key={lane} type="button" className={look} onClick={() => onGo(lane)}>
            {said}
          </button>
        ) : (
          <a key={lane} className={look} href={wayTo(house, room, lane)} target="_blank" rel="noopener noreferrer">
            {said}
          </a>
        );
      })}
      <small>{t(straight ? 'hb.joinRoom' : house === 'cp' || house === 'gc' ? 'hb.joinCp' : 'hb.joinSite', { house: houseShort(house, t) })}</small>
    </div>
  );
}
