// Under an agent's message box, behind one button: what else can be made here (what the menu's own "New" of AI & Bots names besides,
// shell AreasMake `work`: the same words, the same addresses). Nothing is made or sent.
import { ActionMenu, Button, usePageLink, useStrings, type MenuAction } from '@kit';
import strings from './start.strings.en.json';

/** The page's title; null where this Hub shows no Bots: the page is New chat alone then, and its question is its title. */
export function useStartWords(): { title: string } | null {
  const t = useStrings(strings);
  return usePageLink('bots') ? { title: t('title') } : null;
}

/** A page this Hub does not show has no row; with no row there is no button. */
export function Else() {
  const t = useStrings(strings);
  const ai = usePageLink('ai'), schedules = usePageLink('schedules'), feed = usePageLink('feed');
  const row = (id: 'workflow' | 'schedule' | 'feed' | 'role', sign: 'steps' | 'clock' | 'bolt' | 'ai', href: string | null | undefined): MenuAction[] =>
    // The address alone leads there.
    href ? [{ id, label: t(id), description: t(`${id}.says`), sign, href, onAction: () => undefined }] : [];
  const items = [
    ...row('workflow', 'steps', ai && `${ai.href}/auto/workflows?win=new-workflow`),
    ...row('schedule', 'clock', schedules && `${schedules.href}?edit=new`),
    ...row('feed', 'bolt', feed && `${feed.href}?begin=1`),
    ...row('role', 'ai', ai && `${ai.href}/agents?new=1`),
  ];
  if (!items.length) return null;
  return <ActionMenu label={t('else')} placement="bottom start" items={items} trigger={<Button variant="ghost" size="sm" iconEnd="chevron-down">{t('else')}</Button>} />;
}
