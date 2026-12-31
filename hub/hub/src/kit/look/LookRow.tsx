// The Hub's looks to choose from. LookChoice: each look as a small piece of itself with its name, light or dark under them;
// a press changes the whole Hub at once, and a quiet button leads back to what was there before. LookButton: one button
// for a page's head, with the present look as its sign, that opens the choice and leaves it open while one tries. LookPopover:
// the same choice, opened by the account menu's row.
// Web only: a terminal has one palette.
import { type ReactElement, useState } from 'react';
import { ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { Button } from '../controls/Button';
import { Disclosure } from '../controls/Disclosure';
import { SegmentedControl } from '../controls/SegmentedControl';
import { Popover, type PopoverProps } from '../overlays/Popover';
import { SignOfLook } from '../PixelSign';
import { useStrings } from '../strings';
import shellStrings from '../../shell/strings.en.json';
import { LOOK_CORNERS, LOOK_PIECES, type LookCorner } from './lookPieces';
import { OFFERED, useShellPrefs, type LookName } from './looksOf';
import { tuneIn, tuneSwatch } from '../theme/tune';
import strings from './looks.strings.en.json';
import tuneStrings from './tune.strings.en.json';
import { setTune, useTune } from './tuneSheet';
import { ReadyColors, TuneSliders } from './TuneSliders';
import s from './LookRow.module.css';

/** The card of a piece, 56 by 42 at 27, 7, with the look's own corner at 70 % of its size: large enough to tell looks apart. */
function cardPath({ kind, size }: LookCorner): string {
  const [l, t, r, b] = [27, 7, 83, 49];
  const c = Math.round(size * 7) / 10;
  if (kind === 'cut') return `M${l} ${t}H${r}V${b - c}L${r - c} ${b}H${l}Z`;
  if (kind === 'step') {
    const e = c / 3;
    return `M${l + c} ${t}H${r - c}v${e}H${r - e}V${t + c}h${e}V${b - c}h${-e}V${b - e}H${r - c}v${e}H${l + c}v${-e}H${l + e}V${b - c}h${-e}V${t + c}h${e}V${t + e}H${l + c}Z`;
  }
  const a = `a${c} ${c} 0 0 1`;
  return `M${l + c} ${t}H${r - c}${a} ${c} ${c}V${b - c}${a} ${-c} ${c}H${l + c}${a} ${-c} ${-c}V${t + c}${a} ${c} ${-c}Z`;
}

interface PieceProps {
  look: LookName;
  theme: 'light' | 'dark';
}

/** What stands on a piece's card, in signs: the places everybody knows. */
const SIGNS = ['home', 'folder', 'notes'] as const;

/** A screen of the look, 88 by 56: ground, strip with the chosen row, a card with three signs in its ink, the main
 *  button and a link. `plain`: words in place of the signs, for a piece too small to tell them apart. */
function Screen({ look, theme, plain }: PieceProps & { plain?: boolean }) {
  const tune = useTune();
  const own = look === 'objects' ? tuneSwatch(tuneIn(tune, theme), theme) : null;
  const piece = LOOK_PIECES[look][theme];
  const { ground, strip, card, ink, link, action } = own ? { ...piece, ...own, link: own.main } : piece;
  const corner = LOOK_CORNERS[look];
  const soft = corner.size === 0 ? 0 : 2;
  return (
    <>
      <rect width="88" height="56" rx="4" fill={ground} />
      <path d="M21 0H4a4 4 0 0 0-4 4v48a4 4 0 0 0 4 4h17z" fill={strip} />
      <rect x="4" y="8" width="13" height="8" rx={soft} fill={link} />
      <path d="M4 22h13v3H4zM4 31h13v3H4zM4 40h9v3H4z" fill={ink} fillOpacity="0.35" />
      <path d={cardPath(corner)} fill={card} stroke={ink} strokeOpacity="0.45" />
      {plain ? (
        <>
          <rect x="38" y="15" width="32" height="4" fill={ink} />
          <rect x="38" y="23" width="20" height="3" fill={link} />
          <rect x="38" y="32" width="24" height="9" rx={soft} fill={action} />
        </>
      ) : (
        <>
          <g color={ink}>
            {SIGNS.map((name, i) => <SignOfLook key={name} name={name} size={24} x={32 + i * 16} y={13} width={14} />)}
          </g>
          <rect x="33" y="34" width="22" height="8" rx={soft} fill={action} />
          <rect x="60" y="36.500" width="16" height="3" fill={link} />
        </>
      )}
      <rect x="0.5" y="0.5" width="87" height="55" rx="3.5" fill="none" stroke={ink} strokeOpacity="0.4" />
    </>
  );
}

/** A look as a small piece of itself, as wide as its place. */
export const LookPicture = (props: PieceProps & { plain?: boolean }): ReactElement | null => <svg className={s.piece} viewBox="0 0 88 56" aria-hidden="true"><Screen {...props} /></svg>;

/** How many looks stand there at first, the default one first (shell/looks.ts keeps the order); the rest unfold. */
const FIRST = 4;

type Before = Pick<ReturnType<typeof useShellPrefs>, 'look' | 'choice'>;
/** What was drawn when the part came up: where the way back leads. */
function useBefore(): Before {
  const { look, choice } = useShellPrefs();
  return useState({ look, choice })[0];
}

/** The colors of the look Objects: ready ones to press, and folded under them the sliders for one's own. */
function Colors({ mode }: { mode: 'light' | 'dark' }) {
  const t = useStrings(tuneStrings);
  const tune = useTune();
  return (
    <div className={s.part}>
      <ReadyColors own={tune} mode={mode} onPick={setTune} />
      <Disclosure title={t('adjust')} heading={false}>
        <div className={s.choice}>
          <TuneSliders value={tuneIn(tune, mode)} onChange={setTune} mode={mode} />
          {tune && <div className={s.foot}><Button variant="ghost" size="sm" onPress={() => setTune(null)}>{t('reset')}</Button></div>}
        </div>
      </Disclosure>
    </div>
  );
}

function Choice({ before }: { before: Before }) {
  const t = useStrings(strings);
  const h = useStrings(shellStrings);
  const c = useStrings(tuneStrings);
  const { look, choice, theme, setLook, setTheme } = useShellPrefs();
  const changed = before.look !== look || before.choice !== choice;
  // The chosen look is always seen: one of the others unfolds them all.
  const [all, setAll] = useState(!OFFERED.slice(0, FIRST).includes(look));
  return (
    <div className={s.choice}>
      <SegmentedControl fullWidth label={t('mode')} value={choice} onChange={setTheme}
        items={[{ id: 'light', label: h('theme.light'), icon: 'sun' }, { id: 'dark', label: h('theme.dark'), icon: 'moon' }, { id: 'system', label: h('theme.system'), icon: 'devices' }]} />
      {look === 'objects' && <Colors mode={theme} />}
      <div className={s.part}>
        <p className={s.title}>{c('style')}</p>
        <ToggleButtonGroup className={s.looks!} aria-label={t('looks')} selectionMode="single" disallowEmptySelection
          selectedKeys={[look]} onSelectionChange={(keys) => { const [next] = keys; if (next !== undefined) setLook(next as LookName); }}>
          {(all ? OFFERED : OFFERED.slice(0, FIRST)).map((name) => (
            <ToggleButton key={name} id={name} className={s.look!}>
              <LookPicture look={name} theme={theme} plain />
              <span className={s.name}>{h(`look.${name}`)}</span>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </div>
      <div className={s.foot}>
        {OFFERED.length > FIRST && (
          <Button variant="ghost" size="sm" aria-expanded={all} iconEnd={all ? 'chevron-up' : 'chevron-down'} onPress={() => setAll(!all)}>
            {t(all ? 'fewer' : 'more')}
          </Button>
        )}
        {changed && (
          <Button variant="ghost" size="sm" onPress={() => { setLook(before.look); setTheme(before.choice); }}>
            {t('back', { name: before.look === look ? h(`theme.${before.choice}`) : h(`look.${before.look}`) })}
          </Button>
        )}
      </div>
    </div>
  );
}

export function LookChoice() {
  const before = useBefore();
  return OFFERED.length > 1 ? <Choice before={before} /> : null;
}

export function LookButton() {
  const t = useStrings(strings);
  const { look, theme } = useShellPrefs();
  if (OFFERED.length < 2) return null;
  return (
    <Popover label={t('looks')} placement="bottom end" width="lg" trigger={
      <Button variant="ghost">
        <span className={s.face}>
          <svg className={s.sign} width="28" height="18" viewBox="0 0 88 56" aria-hidden="true"><Screen look={look} theme={theme} plain /></svg>
          {t('button')}
        </span>
      </Button>
    }>
      {/* Drawn anew at each opening, so "Back to" leads to the look before this one. */}
      <LookChoice />
    </Popover>
  );
}

/** The same choice opened by a row of a menu (the account menu's Look): it stands where the menu stood, so the page behind shows the look. */
export function LookPopover(at: Pick<PopoverProps, 'anchor' | 'isOpen' | 'onOpenChange' | 'placement'>): ReactElement | null {
  const t = useStrings(strings);
  return <Popover {...at} trigger={null} label={t('looks')} title={t('looks')} width="lg"><LookChoice /></Popover>;
}
