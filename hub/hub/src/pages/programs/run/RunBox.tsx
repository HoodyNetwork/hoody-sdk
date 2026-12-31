// "Run something": the one field that leads the page. While words stand in it, the ways that fit them stand below, the first
// one taken by Enter or Run. With nothing in it, three quiet ways to start.
import { Button, PixelSign, TextButton, TextField, useContainerNarrow, useStrings } from '@kit';
import { useMemo, useState, type ReactNode } from 'react';
import { Rows, ThingRow } from '../../../kit/look';
import strings from './strings.en.json';
import { waysOf, type Way } from './ways';
import s from './run.module.css';

export interface RunBoxProps {
  computer: string;
  onWay: (w: Way) => void;
  onGithub: () => void;
  onApps: () => void;
  /** The way to keep a command running (keep/Keep.tsx, ?win=keep). */
  command: ReactNode;
}

export function RunBox({ computer, onWay, onGithub, onApps, command }: RunBoxProps) {
  const t = useStrings(strings);
  const small = useContainerNarrow(700);
  const [text, setText] = useState('');
  const { ways, bad } = useMemo(() => waysOf(text), [text]);
  const first = ways[0];
  const go = () => (first ? onWay(first) : text.trim() === '' ? onApps() : undefined);
  const words = (w: Way) => (w.kind === 'github'
    ? { sign: 'projects' as const, name: t('way.github', { repo: w.key }), line: t('way.github.line', { computer }) }
    : w.kind === 'command'
      ? { sign: 'terminal' as const, name: t('way.command'), line: t('way.command.line') }
      : w.kind === 'image'
        ? { sign: 'program' as const, name: t('way.image', { image: w.q }), line: t('way.image.line', { computer }) }
      : { sign: 'lens' as const, name: t('way.find', { q: w.q }), line: t('way.find.line', { computer }) });
  return (
    <section className={s.run} aria-label={t('run.label')}>
      <div className={s.runLine}>
        <TextField
          className={s.runField ?? ''}
          aria-label={t('run.label')}
          prefix={<PixelSign name="terminal" size={22} />}
          placeholder={t(small ? 'run.hintShort' : 'run.hint')}
          value={text}
          onChange={setText}
          onEnter={go}
          autoComplete="off"
          spellCheck="false"
        />
        <Button variant="primary" chip={false} onPress={go}>{t('run.go')}</Button>
      </div>
      {bad ? <p className={s.takes} role="status">{t('way.bad')}</p> : ways.length ? (
        <div className={s.ways}>
          <Rows label={t('run.ways')}>
            {ways.map((w, i) => <ThingRow key={w.kind} {...words(w)} onPress={() => onWay(w)} {...(i === 0 && !small ? { end: <kbd className={s.enter}>{t('run.enter')}</kbd> } : {})} />)}
          </Rows>
        </div>
      ) : null}
      {/* Always in the page: the form behind the last one opens from its own address too. */}
      <div className={s.takes} hidden={bad || ways.length > 0}>
        <span>{t(small ? 'run.takesShort' : 'run.takes')}</span>
        <TextButton onPress={onGithub}>{t(small ? 'run.githubShort' : 'run.github')}</TextButton>
        <TextButton onPress={onApps}>{t(small ? 'run.appShort' : 'run.app')}</TextButton>
        {command}
      </div>
    </section>
  );
}
