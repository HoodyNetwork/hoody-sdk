// The still picture of a page: the thing it is about and the Bot beside it, on one line of ground. 126 by 52 squares.
import { PixelSign, type PixelSignName } from '../PixelSign';
import { Bot } from './Bot';
import type { SceneName } from './sceneNames';
import s from './look.module.css';

/** Where a sign stands: its left and lower edge, and its size (32 beside the Bot, 16 further back). */
type Thing = readonly [sign: PixelSignName, x: number, foot: number, size: 16 | 32];
interface View {
  things: readonly Thing[];
  /** Small Bots further back: x, foot. */
  friends?: readonly (readonly [x: number, foot: number])[];
}

const VIEWS: Record<SceneName, View> = {
  computers: { things: [['computer', 104, 60, 16], ['computer', 124, 60, 32]] },
  bots: { things: [], friends: [[126, 60]] },
  ai: { things: [['computer', 122, 60, 32]] },
  files: { things: [['folder', 122, 60, 32]] },
  notes: { things: [['book', 122, 60, 32]] },
  mail: { things: [['mail', 122, 60, 32]] },
  vault: { things: [['lock', 122, 60, 32]] },
  schedules: { things: [['clock', 122, 60, 32]] },
  scripts: { things: [['terminal', 122, 60, 32]] },
  domains: { things: [['web', 122, 60, 32]] },
  programs: { things: [['window', 122, 60, 32], ['terminal', 102, 60, 16]] },
  vms: { things: [['server', 122, 60, 32], ['screen', 102, 60, 16]] },
  board: { things: [['board', 122, 60, 32]] },
  browsers: { things: [['window', 122, 60, 32]] },
  api: { things: [['key', 122, 60, 32]] },
  guide: { things: [['map', 122, 60, 32]] },
  support: { things: [['headset', 122, 60, 32]] },
  billing: { things: [['wallet', 122, 60, 32]] },
  referrals: { things: [['referrals', 124, 60, 32]] },
  account: { things: [['account', 122, 60, 32]] },
  feed: { things: [['screen', 122, 60, 32], ['list', 102, 60, 16]] },
  home: { things: [['home', 122, 60, 32]] },
};

/** The middle of the ground, and where the Bot's right hand ends. */
const MIDDLE = 161;
const HAND = 216;

/** How far the figures move so that they stand in the middle of their ground together, however many there are: from the first one's edge
 *  (a sign has about one of its 16 columns free there, a small Bot's hand reaches 6 out) to the Bot's hand. Whole squares, so they stay sharp. */
const toMiddle = ({ things, friends = [] }: View) =>
  Math.round(MIDDLE - (Math.min(...things.map(([, x, , size]) => x + size / 16), ...friends.map(([x]) => x - 6)) + HAND) / 2);

/** `sign`: this one thing beside the Bot instead of what `name` has (kit/states/EmptyPicture). */
export default function Scene({ name, sign: only, className }: { name: SceneName; sign?: PixelSignName; className?: string }) {
  const view: View = only === 'bot' ? VIEWS.bots : only ? { things: [[only, 122, 60, 32]] } : VIEWS[name];
  const { things, friends = [] } = view;
  return (
    <svg className={className} viewBox="98 11 126 52" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      <path fill="var(--hx-line-strong)" d="M98 61h126v1h-126z" />
      <g transform={`translate(${toMiddle(view)} 0)`}>
        {friends.map(([x, foot]) => <Bot key={x} x={x} y={foot - 22} scale={1} />)}
        {things.map(([sign, x, foot, size]) => <g key={`${sign}${x}`} className={s.thing} transform={`translate(${x} ${foot - size})`}><PixelSign name={sign} size={size} /></g>)}
        <Bot x={170} y={16} />
      </g>
    </svg>
  );
}
