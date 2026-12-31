// Vitest: where a press on an app leads. The Board it stands on, else the Board shown last, which opens the app itself.
import { expect, it } from 'vitest';
import type { Board, RealmBoards } from '../board/model/boards';
import { appOnBoard, boardsInOrder } from './onBoards';

const board = (id: string, tiles: Record<string, unknown>) => ({ id, name: '', tiles, layout: { slot: 's1' }, active: 's1', max: null }) as unknown as Board;
const jupyter = { project: 'p1', computer: 'c1', protocol: 'http', port: 18888 };
const state = (active: string, ...boards: Board[]) => ({ v: 1, active, boards, recents: [] }) as unknown as RealmBoards;

it('the Board shown last stands first; a single empty one is none, an empty one beside others is one', () => {
  expect(boardsInOrder(null)).toEqual([]);
  expect(boardsInOrder(state('b1', board('b1', { s1: null })))).toEqual([]);
  expect(boardsInOrder(state('b2', board('b1', { s1: jupyter }), board('b2', { s1: null }))).map((b) => b.id)).toEqual(['b2', 'b1']);
});

it('an app that stands on a Board leads to its tile there, on its own computer only', () => {
  const boards = boardsInOrder(state('b1', board('b1', { s1: null }), board('b2', { s1: jupyter })));
  const at = { kind: 'port', port: 18888, path: '/' } as const;
  expect(appOnBoard(boards, 'c1', 'jupyterlab', at)).toBe('/board?b=b2&slot=s1');
  expect(appOnBoard(boards, 'c2', 'jupyterlab', at)).toBe('/board?app=jupyterlab&cid=c2');
});

it('one that does not run is handed to the Board, which opens it', () => {
  expect(appOnBoard([], 'c1', 'agent:claude', undefined)).toBe('/board?app=agent%3Aclaude&cid=c1');
});
