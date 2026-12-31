// The AI page's part of the menu: its list of chats. Loaded, and read, only while the menu shows the area it stands in.
import { lazy, Suspense } from 'react';
import type { ChatsMenuProps } from '../pages/ai/menu';

interface Contribution { ChatsMenu: (props: ChatsMenuProps) => React.ReactNode }

const load = Object.values(import.meta.glob<Contribution>('../pages/ai/menu.tsx'))[0];
const Loaded = load && lazy(async () => {
  const page = await load().catch(() => null);
  return { default: page?.ChatsMenu ?? (() => null) };
});

export function ChatsMenuSlot(props: ChatsMenuProps) {
  return Loaded ? <Suspense fallback={null}><Loaded {...props} /></Suspense> : null;
}
