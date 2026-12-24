// Home under a theme: one screen drawn by the kit's <Composed> from Home's blocks. Home hands the kit its own
// arrangement of the screen (givenScreen: the theme's screen with the person's Customize over the theme's cards, each
// web widget a card of its own, the always-drawn blocks put back), which the kit checks against the catalogue, so what
// it draws is the theme's arrangement as the person adjusted it. Without a theme Home never comes here: view.tsx draws
// the default Hub itself.
import { Composed, type Blocks, type FaqSpec, type PageHeaderProps } from '@kit';
import type { ReactNode } from 'react';
import { givenScreen, type Entry, type HomeScreen } from './arrangement';
import type { HomeTheme } from './useHomeArrangement';

/** What HomePage draws on every screen: the header, the bands and the page's question. */
export interface PageParts {
  header: PageHeaderProps;
  bands: ReactNode;
  faq: FaqSpec | undefined;
}

export interface HomeComposedProps {
  theme: HomeTheme;
  screen: HomeScreen;
  parts: PageParts;
  /** The lead and cards slots as drawn (block ids of `blocks`), in order. */
  lead: readonly Entry[];
  cards: readonly Entry[];
  blocks: Blocks;
}

export function HomeComposed({ theme, screen, parts, lead, cards, blocks }: HomeComposedProps) {
  // A new object each draw is fine: the kit's boundary keys on the arrangement's content (arrangementKey).
  const arrangement = givenScreen(theme.raw, screen, lead, cards);
  const all: Blocks = { 'home.header': { header: parts.header }, 'home.bands': { node: () => parts.bands }, 'home.faq': { faq: parts.faq }, ...blocks };
  // The person orders the cards (Customize): what they see is that order, and so is Tab. Centred, 1440 px.
  return <Composed page="home" view="main" screen={screen} arrangement={arrangement} blocks={all} dashboard={{ flow: 'ordered', centered: true }} />;
}
