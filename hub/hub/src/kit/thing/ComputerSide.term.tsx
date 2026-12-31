// The computer something is on, in the terminal: its name with its state and place, its server, the room left on its disk, and the
// ways into it, each on a line of its own. What a card says on hover in the browser stands on the pages these lines open.
import { useRooms } from '@core';
import { useComputerStateWord } from '../data/ComputerRow.pure';
import { formatBinaryBytes } from '../format';
import { Rows, ThingRow, type ThingState } from '../look/parts';
import { usePagesOf } from '../pick/usePagesOf';
import { useStrings } from '../strings';
import { sideDisk } from './sideDisk';
import { useComputerWays, useSideComputer } from './useComputerWays';
import type * as Web from './ComputerSide';
import strings from './ComputerSide.strings.en.json';

export type { ComputerSideProps } from './ComputerSide';

const TONE: Readonly<Record<string, ThingState['tone']>> = { running: 'on', silent: 'unsure', failed: 'bad', expired: 'bad', starting: 'soon' };

/** Terminal ComputerSide: the same facts and ways as rows. */
export const ComputerSide: typeof Web.ComputerSide = ({ id, name, color, state: read, disk, noDisk = false, here }) => {
  const t = useStrings(strings);
  const { c, state, href } = useSideComputer(id, name, read);
  const word = useComputerStateWord();
  const ways = useComputerWays(c, here);
  const room = useRooms().find((r) => r.computers.includes(id));
  const d = noDisk ? null : sideDisk(disk === 'reading' ? undefined : disk, room);
  const place = c?.server?.city ?? c?.place;
  const server = usePagesOf().server(c?.id);
  return (
    <Rows label={name}>
      <ThingRow name={name} colour={c?.color ?? color ?? null} {...(href ? { href } : {})}
        {...(state ? { state: { tone: TONE[state] ?? 'off', label: word(state) } } : {})}
        {...(place ? { place: { country: c?.flag ?? null, name: place } } : {})} />
      {c?.server?.name && <ThingRow name={t('server')} end={c.server.name} {...(server ? { href: server } : {})} />}
      {d && (
        <ThingRow name={t('disk')} {...(href ? { href: `${href}&tab=storage` } : {})}
          end={t(d.sure ? 'free' : 'free.most', { free: formatBinaryBytes(d.free) })}
          {...(d.level === 'ok' ? {} : { state: { tone: 'wait' as const, label: t(d.level === 'full' ? 'full' : 'low') } })} />
      )}
      {ways.map((w) => <ThingRow key={w.id} name={w.label} {...(w.href ? { href: w.href } : { onPress: () => w.onPress?.() })} />)}
    </Rows>
  );
};
