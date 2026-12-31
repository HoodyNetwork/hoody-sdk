// "Look it up", in two steps. The overview (#lookup): a question, all parts, and the computer the commands are for. A part
// (#connect ...): that part alone over the full width. J and K go to the next and the previous part.
import { Button, Kbd, LinkButton, SearchField, useStrings } from '@kit';
import { useState, type ReactNode } from 'react';
import { Area, Areas, LookPage, PageLead, ThingTiles } from '../../../kit/look';
import type { GuideFactsResult, GuideTopic } from '../data';
import { links } from '../links';
import strings from '../strings.en.json';
import type { AimId } from './aims';
import { AnswerList } from './AnswerList';
import { useAnswers } from './answers';
import { Here } from './Here';
import { PART_SIGN, type PartId } from './parts';
import s from './start.module.css';

interface LookupProps {
  parts: readonly PartId[];
  topics: readonly GuideTopic[];
  facts: GuideFactsResult;
  onAsk?: (text: string) => void;
  onAim: (aim: AimId) => void;
}

export function Lookup({ parts, topics, facts, onAsk, onAim }: LookupProps) {
  const t = useStrings(strings);
  const [text, setText] = useState('');
  const question = text.trim();
  const found = useAnswers(question, topics);
  return (
    <LookPage>
      <PageLead
        sign="lens"
        title={t('parts.title')}
        why={t('subtitle')}
        // The field filters this page; the agent is the first row of what it finds, so no second main action stands here.
        more={<LinkButton variant="ghost" icon="chevron-left" href={links.guide}>{t('aims.back')}</LinkButton>}
      >
        <div className={s.field}>
          <SearchField width="full" label={t('parts.search')} placeholder={t('parts.search')} value={text} onChange={setText} />
        </div>
      </PageLead>
      <Areas>
        {question ? (
          <AnswerList question={question} answers={found} back={t('parts.all')} onAim={onAim} onAsk={onAsk} onClear={() => setText('')} />
        ) : (
          <Area sign="book" title={t('sections.label')} count={parts.length}>
            <div className={s.partTiles}>
              <ThingTiles label={t('sections.label')} items={parts.map((id) => ({ id, sign: PART_SIGN[id], name: t(`ix.${id}`), words: t(`part.${id}`), href: links.section(id) }))} />
            </div>
          </Area>
        )}
        <Here facts={facts.data} error={facts.error} onRetry={() => void facts.refetch()} onAsk={onAsk} />
      </Areas>
    </LookPage>
  );
}

export function Reference({ onAsk, children }: { onAsk?: (text: string) => void; children: ReactNode }) {
  const t = useStrings(strings);
  return (
    <LookPage>
      <PageLead
        low
        sign="book"
        title={t('title')}
        why={<><Kbd>{t('ix.key.j')}</Kbd> <Kbd>{t('ix.key.k')}</Kbd> {t('ix.hintAfter')}</>}
        more={<LinkButton variant="ghost" icon="chevron-left" href={links.section('lookup')}>{t('parts.title')}</LinkButton>}
        action={onAsk && <Button variant="primary" icon="sparkle" onPress={() => onAsk('')}>{t('ask.title')}</Button>}
      />
      <div className={s.part}>{children}</div>
    </LookPage>
  );
}
