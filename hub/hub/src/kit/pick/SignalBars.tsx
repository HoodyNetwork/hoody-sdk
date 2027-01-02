// Five small bars for how good a connection is, in the place of a state's dot (shell/bar/SignalBars.tsx). Words beside them always say the same.
import { cx } from '../controls/Button';
import s from './SignalBars.module.css';

/** The colour by the bars that are lit (SignalBars.module.css), and the word for it. */
export const SIGNAL_LEVEL = { 5: 'best', 4: 'good', 3: 'fair', 2: 'slow', 1: 'worst' } as const;

/** 14 by 11 px: bars of 2 px with 1 px between them. */
export const SignalBars = ({ lit }: { lit: keyof typeof SIGNAL_LEVEL }) => <svg className={cx(s.bars, s[SIGNAL_LEVEL[lit]])} viewBox="0 0 14 11" width={14} height={11} aria-hidden="true" focusable="false" shapeRendering="crispEdges">
  {[0, 1, 2, 3, 4].map((i) => <rect key={i} className={i < lit ? s.on : s.off} x={i * 3} y={8 - i * 2} width={2} height={3 + i * 2} />)}
</svg>;
