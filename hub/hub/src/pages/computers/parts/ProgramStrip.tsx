// The Home card's launch strip ("Your computer"): the four programs as joined cells, each a head (icon over name, a
// new-tab mark) that opens the program, and one menu that holds the rest by name: copy the address, its QR code, Put on
// Board. Its own file so the terminal can draw it its own way (ProgramStrip.term.tsx); the classes are the card's
// (parts.module.css .tiles).
import { ActionMenu, Icon, PixelSign, QrButton, useStrings, type PixelSignName, type MenuAction, openOutside, qrReachOf } from '@kit';
import { useCallback, useRef, useState } from 'react';
import { useBoardAddEntry } from '../../board/links';
import { subjectOf } from '../data';
import { boardSession } from '../links';
import { PROGRAMS, SLUG, type ProgramLink } from '../logic';
import strings from '../strings.en.json';
import type { Computer } from '../types';
import { programUrl } from '../urls';
import s from './parts.module.css';

/** The drawn signs of the left menu and of the cards. */
const SIGN: Record<ProgramLink, PixelSignName> = { terminal: 'terminal', screen: 'screen', files: 'folder', browser: 'browser' };

/** What acts on one program's address: four bare icons a row said nothing until they were hovered, so they are entries
 *  with their words in one menu. An open QR code keeps the row as its anchor. */
function StripMenu({ computer: c, program: p, url }: { computer: Computer; program: ProgramLink; url: string }) {
  const t = useStrings(strings);
  const what = t(`program.${p}`);
  const boardAdd = useBoardAddEntry();
  const at = useRef<HTMLDivElement>(null);
  const [qr, setQr] = useState<(() => void) | null>(null);
  const openRef = useCallback((f: (() => void) | null) => setQr(() => f), []);
  const items: MenuAction[] = [
    { id: 'copy', label: t('copy.what', { what }), icon: 'copy', copy: url, onAction: () => undefined },
    ...(qr ? [{ id: 'qr', label: t('use.qr'), icon: 'qr' as const, onAction: qr }] : []),
    ...boardAdd(subjectOf(c), { program: p, session: boardSession(p) }),
  ];
  return (
    <div ref={at} className={`${s.useActions} ${s.stripActions}`} role="group" aria-label={t('use.actions', { what })}>
      <ActionMenu plain items={items} label={t('menu.actions', { name: what })} about={{ name: what, sign: 'program' }} />
      <QrButton url={url} name={what} reach={qrReachOf(SLUG[p])} resetKey={c.id} anchor={at} openRef={openRef} />
    </div>
  );
}

export function ProgramStrip({ computer: c, running }: { computer: Computer; running: boolean }) {
  const t = useStrings(strings);
  return (
    <div className={s.tiles}>
      {PROGRAMS.map((p) => {
        const url = programUrl(c, p);
        return (
          <div key={p} className={s.stripCell}>
            <button type="button" className={s.stripTile} disabled={!running || !url} onClick={() => url && openOutside(url)}>
              <PixelSign name={SIGN[p]} size={24} />
              <span className={s.useText}>
                <strong>{t(`program.${p}`)}</strong>
              </span>
              {/* A press opens a new tab: the mark says so (decorative; the tile's name stays the program's). */}
              <Icon name="external" size="sm" className={s.stripGo} />
            </button>
            {running && url ? <StripMenu computer={c} program={p} url={url} /> : null}
          </div>
        );
      })}
    </div>
  );
}
