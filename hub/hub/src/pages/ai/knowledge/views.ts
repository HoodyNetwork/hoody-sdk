import { createElement, type ReactNode } from 'react';
import { useGo, useStrings, type PageViews } from '@kit';
import { links } from '../links';
import pane from '../parts/Pane.strings.en.json';
import { KNOWLEDGE_KINDS, type KnowledgeKind } from './shelves/kinds';
import { Shelves } from './shelves/Shelves';

/** `top`: the shelves, which the page of a place draws under its head (place/Place.tsx). */
export function useKnowledgeViews(value: KnowledgeKind): PageViews<KnowledgeKind> & { top: ReactNode } {
  const t = useStrings(pane);
  const go = useGo();
  return {
    label: t('knowledge.label'),
    value,
    items: KNOWLEDGE_KINDS.map((id) => ({ id, label: t(`knowledge.${id}`) })),
    hrefOf: (id) => links[id],
    onChange: (id) => go(links[id]),
    top: createElement(Shelves),
  };
}
