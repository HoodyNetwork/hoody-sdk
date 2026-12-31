// The lists of the menu's area Apps: the person's Boards, the one used last first, and the apps that run, each with its
// computer and the Board it stands on.
import { useCurrentComputer } from '@core';
import { ComputerLink, useStringParts } from '@kit';
import { useMemo, type ReactNode } from 'react';
import { links as boardLinks } from '../board/links';
import { useStoredBoards } from '../board/data';
import { tileName } from '../board/parts/tileInfo.pure';
import { useT } from '../board/parts/text';
import { useLaunchComputer } from './data';
import { tilePlace } from './launch/placed';
import { useApps } from './launch/useApps';
import { AppLogo } from './shelf/AppLogo';
import strings from './shelf/strings.en.json';
import { appHref } from './shelf/things';
import { appOnBoard, boardsInOrder, placeOnBoard } from './onBoards';

export interface MenuBoard { id: string; name: string; holds: string; href: string }
export interface MenuApp { key: string; name: string; logo: ReactNode; where: ReactNode; href: string }

export function AppLists({ draw }: { draw: (boards: readonly MenuBoard[], open: readonly MenuApp[]) => ReactNode }) {
  const bt = useT();
  const target = useCurrentComputer();
  const tp = useStringParts(strings);
  const on = useLaunchComputer().data;
  const computer = <ComputerLink plain name={on?.name ?? ''} id={target?.container.id} />;
  // On a computer that is known to be off nothing runs, whatever was read while it ran.
  const off = !!on && on.status !== 'running';
  const state = useStoredBoards();
  const boards = useMemo(() => boardsInOrder(state), [state]);
  const a = useApps({ keepCodes: true, nav: { select: () => undefined } });
  const nameOf = (id: string) => boards.find((b) => b.id === id)?.name || bt('board.main');
  const open = !target || off ? [] : a.rows.filter((r) => r.state === 'ready' || r.state === 'running').sort((x, y) => y.startedAt - x.startedAt).map((r): MenuApp => {
    const place = tilePlace(a, target, r);
    const held = placeOnBoard(boards, target.container.id, place);
    // One with no place a tile can show (a GitHub program that is no page, a file) shows on its own page.
    const href = place || r.agent || r.catalogId ? appOnBoard(boards, target.container.id, `run:${r.key}`, place) : appHref.run(r.key);
    return { key: r.key, name: r.name, logo: <AppLogo names={[r.agent, r.catalogId, r.name]} size={20} />, where: held ? tp('menu.where', { computer, board: nameOf(held.board.id) }) : computer, href };
  });
  return draw(boards.map((b) => ({ id: b.id, name: nameOf(b.id), holds: Object.values(b.tiles).flatMap((x) => (x ? [tileName(x, bt)] : [])).join(', '), href: boardLinks.boardById(b.id) })), open);
}
