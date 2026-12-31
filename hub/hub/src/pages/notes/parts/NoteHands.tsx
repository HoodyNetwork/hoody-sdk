// Whose hands are in the open note: people, Bots and agents, who wrote and who only read. The note's one head line shows its place, when
// it changed and their faces (NoteAbout); a press on the faces opens Details, which has every name with its time (HandsList).
// Asked once per open note; a Notes that does not say (today's does not) leaves the line with the note's place and time alone.
import { computerSel } from '@core';
import { BotMark, Button, Link, PixelSign, When, usePageLink, useStrings } from '@kit';
import { useEffect, useState } from 'react';
import { links as bots } from '../../bots/links';
import type { Api, NoteHand } from '../api';
import strings from '../strings.en.json';
import type { Computer, Row } from '../types';
import s from './desk.module.css';

const Face = ({ hand }: { hand: NoteHand }) =>
  hand.kind === 'bot' ? <BotMark name={hand.name} size="reply" /> : hand.kind === 'agent' ? <PixelSign name="terminal" size={20} /> : <i className={s.person} aria-hidden="true">{hand.name.slice(0, 1).toLocaleUpperCase()}</i>;

const NONE: readonly NoteHand[] = [];
/** Faces in the line; how many more there are stands behind them, and Details has all. */
const FACES = 5;

export function useHands(api: Api, computer: Computer, nb: string | undefined, id: string): readonly NoteHand[] {
  const [found, setFound] = useState<{ key: string; list: readonly NoteHand[] } | null>(null);
  const key = `${computer.id}|${nb ?? ''}|${id}`;
  useEffect(() => {
    if (nb === undefined) return;
    let on = true;
    void api.hands?.(computer, nb, id).then((list) => { if (on && list) setFound({ key, list }); });
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the computer, the notebook and the note
  }, [api, key]);
  return found?.key === key ? found.list : NONE;
}

function Faces({ hands, onPress }: { hands: readonly NoteHand[]; onPress: () => void }) {
  const t = useStrings(strings);
  const names = (did: NoteHand['did']) => {
    const mine = hands.filter((h) => h.did === did).map((h) => h.name);
    return mine.length ? `${t(did === 'wrote' ? 'hands.wrote' : 'hands.read')} ${mine.join(', ')}` : '';
  };
  const rest = hands.length > FACES ? `+${hands.length - FACES}` : '';
  return (
    <Button literal size="sm" variant="ghost" aria-label={[names('wrote'), names('read')].filter(Boolean).join('. ')} nameTooltip onPress={onPress}>
      <span className={s.faces}>{hands.slice(0, FACES).map((h) => <Face key={`${h.did}${h.name}`} hand={h} />)}{rest && <span>{rest}</span>}</span>
    </Button>
  );
}

/** Beside the title, quiet, on one line: where the note is, when it changed, who was in it. What finds no room is cut, the title last. */
export function NoteAbout({ row, computer, hands, onHands }: { row: Row; computer: Computer; hands: readonly NoteHand[]; onHands: () => void }) {
  const t = useStrings(strings);
  return (
    <span className={s.about}>
      <span className={s.where}>{[row.section, computer.name].filter(Boolean).join(' · ')}</span>
      {row.at !== null && <span className={s.did}>{t('col.changed')} <When at={row.at} /></span>}
      {hands.length > 0 && <Faces hands={hands} onPress={onHands} />}
    </span>
  );
}

/** In Details, among its facts (a `dl`): every name with its time, and the way to a Bot. */
export function HandsList({ computer, hands }: { computer: Computer; hands: readonly NoteHand[] }) {
  const t = useStrings(strings);
  const botsLink = usePageLink('bots');
  const part = (did: NoteHand['did']) => {
    const mine = hands.filter((h) => h.did === did);
    if (!mine.length) return null;
    return (
      <div className={s.hands}>
        <dt>{t(did === 'wrote' ? 'hands.wrote' : 'hands.read')}</dt>
        {mine.map((h) => <dd key={h.name} className={s.hand}><Face hand={h} />{h.kind === 'bot' && botsLink?.kind === 'hub' ? <Link href={bots.byComputer(computerSel(computer))}>{h.name}</Link> : h.name}<small><When at={h.at} /></small></dd>)}
      </div>
    );
  };
  return <>{part('wrote')}{part('read')}</>;
}
