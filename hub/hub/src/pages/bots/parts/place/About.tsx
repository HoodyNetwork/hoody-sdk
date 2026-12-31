// What a Bot is set to, behind its job in the head line: nobody needs it at every visit, and each line opens its own setting.
import { Button, Popover, useStrings } from '@kit';
import { useState, type ReactNode } from 'react';
import strings from '../../strings.en.json';
import s from './desk.module.css';

export interface AboutRow {
  id: string;
  label: string;
  value: ReactNode;
}

interface Props {
  name: string;
  /** What it is for, in its person's words; '' when nobody wrote it. The model stands in the message box. */
  job: string;
  rows: readonly AboutRow[];
  /** The computer and what lives there, under the settings. */
  children?: ReactNode;
}

export function About({ name, job, rows, children }: Props) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  const label = t('place.about', { bot: name });
  return (
    <Popover
      label={label} title={label} width="picker" phone="sheet" isOpen={open} onOpenChange={setOpen}
      trigger={(
        <Button variant="ghost" size="sm" shrink literal iconEnd="chevron-down" className={s.about} aria-label={job ? `${label}: ${job}` : label} nameTooltip>
          {job || label}
        </Button>
      )}
    >
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a press on any line inside opens its place; this only closes the summary behind it, for the keyboard too (a click follows Enter) */}
      <div className={s.aboutBody} onClickCapture={(e) => { if ((e.target as Element).closest('a, button')) setTimeout(() => setOpen(false)); /* after the press: a button gone before its press ends does nothing */ }}>
        <dl className={s.facts}>
          {rows.map((r) => <div key={r.id}><dt>{r.label}</dt><dd>{r.value}</dd></div>)}
        </dl>
        {children}
      </div>
    </Popover>
  );
}
