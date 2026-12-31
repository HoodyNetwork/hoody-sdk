// Web addresses for an account with no server: a domain can be found and bought now, so that is the page's first thing. Under it what a
// server adds, an address that opens a program (noserver ServerPitch), with its way on quiet.
import { Button, Drawing, Skeleton, artDomain, useGo, useStrings } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { Cut, CutPane, Desk, DeskWindow, ServerPitch, screens, usePitched } from '../../noserver/links';
import { links } from '../links';
import pageStrings from '../strings.en.json';
import s from './DomainPitch.module.css';
import strings from './pitch.strings.en.json';

const PROJECT = 'my-project.example';
const DOCS = 'docs.my-project.example';
const NEXT = 'next.my-project.example';

export function DomainPitch({ before }: { before: ReactNode }) {
  const t = useStrings(strings);
  const p = useStrings(pageStrings);
  const go = useGo();
  const pitched = usePitched();
  if (pitched === 'reading') return <Skeleton rows={4} />;
  const list = (
    <Rows label={t('list')}>
      <ThingRow sign="web" name={PROJECT} line={t('leads', { computer: 'web-app', port: 3000 })} state={{ tone: 'on', label: t('online') }} selected />
      <ThingRow sign="web" name={DOCS} line={t('leads', { computer: 'web-app', port: 4000 })} state={{ tone: 'on', label: t('online') }} />
      <ThingRow sign="web" name={NEXT} line={t('leads', { computer: 'try-out', port: 3000 })} state={{ tone: 'off', label: t('stopped') }} />
    </Rows>
  );
  return (
    <>
      {pitched && (
        <div className={s.first}>
          <Drawing art={artDomain} />
          <h2>{p('find.lead')}</h2>
          <p>{t('find')}</p>
          <Button variant="primary" icon="search" onPress={() => go(links.find)}>{p('find.go')}</Button>
        </div>
      )}
      <ServerPitch
        quiet
        title={t('title')}
        why={t('why')}
        now={['mail', 'board', 'ready', 'vault']}
        before={before}
        example={list}
        wide={(
          <Cut list={list}>
            <CutPane name={PROJECT} end={t('online')}>
              <Rows>
                <ThingRow sign="computer" name="web-app" line={t('row.computer')} />
                <ThingRow sign="terminal" name={t('row.port', { port: 3000 })} line={t('row.program')} />
                <ThingRow sign="lock" name={t('row.everybody')} line={t('row.who')} />
              </Rows>
            </CutPane>
            <CutPane name="web-app" flush third><Desk><DeskWindow screen={screens.DEV_SERVER} /></Desk></CutPane>
          </Cut>
        )}
      />
    </>
  );
}
