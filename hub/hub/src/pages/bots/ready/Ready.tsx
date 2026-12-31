// The ready-made Bots: the list (/bots/ready) and the page of one (/bots/ready/<publisher>/<slug>). The Bots page's view
// hands over here for those two addresses. The browser shows cards, each opening its Bot in a window, the terminal a list.
import { hostEnv } from '@core';
import { useSearchParam } from '@kit';
import { useEffect } from 'react';
import { ReadyBotPage } from './BotPage';
import { LINKED_KINDS } from './catalogue';
import { Everyone } from './Everyone';
import { ReadyList } from './List';

export function Ready({ publisher, slug }: { publisher?: string | undefined; slug?: string | undefined }) {
  if (publisher !== undefined && slug !== undefined) return <ReadyBotPage key={`${publisher}/${slug}`} publisher={publisher} slug={slug} />;
  return <List />;
}

/** The list. A kept link that names a finer kind opens the kind that holds it, and the address says so. */
function List() {
  const [kind, setKind] = useSearchParam('kind');
  const meant = kind !== undefined && Object.hasOwn(LINKED_KINDS, kind) ? LINKED_KINDS[kind] : undefined;
  useEffect(() => {
    if (meant !== undefined) setKind(meant, { replace: true });
  }, [meant, setKind]);
  if (meant !== undefined) return null;
  return hostEnv().browserPage ? <Everyone /> : <ReadyList />;
}
