// "Ask the team" at the end of every page's open "Questions" row (page.ts questionsAside; the shell loads and places it):
// one text field over the page the person is on, sent as an ordinary ticket (OneField.tsx). The page and its computer
// go along and are named under the field; category and subject are set here (logic.ts askTeam). No button where a
// ticket cannot be written: a session without the account, an account Support refuses, Support switched off.
import { capture, useCore, type Ctx, type SourceError } from '@core';
import { Button, useGo, useLiveLocation, useSearch, useStrings, useWindow, type QuestionsAsideProps } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { useAccount, useLimits } from '../data';
import { askTeam, noAccessOf, type AskedFrom } from '../logic';
import pageStrings from '../strings.en.json';
import strings from './AskTeam.strings.en.json';
import { OneField, useOneField } from './OneField';

/** A read Support refused for good: this account has no tickets, or Support is off. Any other failure (the network, a
 *  busy API) leaves the button: the send answers for itself. */
const refused = (e: SourceError | null): boolean =>
  e !== null && (noAccessOf(e.code, e.status) !== null || e.status === 401 || e.code === 'SUPPORT_UNAVAILABLE');

export default function AskTeam({ onOpen }: QuestionsAsideProps) {
  const t = useStrings(strings);
  const core = useCore();
  const account = useAccount();
  const limits = useLimits();
  const allowed = account && core.account && !core.loggingOut && !limits.isPending && !refused(limits.error);
  const [requested] = useWindow('ask-team');
  const location = useLiveLocation();
  const go = useGo();
  const opened = useRef(false);
  useEffect(() => {
    if (!requested) opened.current = false;
    else if (allowed && !opened.current) {
      opened.current = true;
      onOpen();
    }
  }, [requested, allowed, onOpen]);
  if (!allowed) return null;
  const ask = () => {
    if (requested) return onOpen();
    // The shell mounts this entry only while Questions is expanded. Keep that section in a copied link.
    const { pathname, searchStr } = location();
    const params = new URLSearchParams(searchStr);
    params.set('win', 'ask-team');
    go(`${pathname}?${params}#faq`, { keepScroll: true });
  };
  return <Button size="sm" variant="secondary" icon="message" onPress={ask}>{t('open')}</Button>;
}

/** The open form. It belongs to the account it was opened under, and to the place: on Support itself, following a link to
 *  a ticket ends it (any other page is left, and the shell closes it). */
export function Form({ onClose, ...from }: Omit<QuestionsAsideProps, 'onOpen'> & { onClose: () => void }) {
  const core = useCore();
  const account = useAccount();
  const search = useSearch();
  const [requested, setRequested] = useWindow('ask-team');
  const [ctx] = useState(() => capture());
  const at = from.pageId === 'support' ? `${search.new ?? ''}|${search.sel ?? ''}` : '';
  const [opened] = useState(at);
  const open = requested && account && !core.loggingOut && ctx.account === core.account && ctx.gen === core.gen && at === opened;
  useEffect(() => {
    if (!open) onClose();
  }, [open, onClose]);
  return open ? <AskForm ctx={ctx} from={from} onClose={() => { onClose(); setRequested(false); }} /> : null;
}

function AskForm({ ctx, from, onClose }: { ctx: Ctx; from: AskedFrom; onClose: () => void }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const form = useOneField({ ctx, origin: 'askTeam', place: () => from, compose: askTeam });
  const { page, computer } = form.place;
  return (
    <OneField
      form={form}
      overlayId="support-ask-team"
      resizeKey="support-ask-team"
      title={t('open')}
      label={t('label')}
      help={computer ? t('withComputer', { page, computer }) : t('withPage', { page })}
      send={tp('action.send')}
      sentTitle={t('open')}
      sent={t('sent')}
      onClose={onClose}
    />
  );
}
