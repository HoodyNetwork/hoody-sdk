// Your realms: a compact switcher for an account with two or more realms. Each row switches the shell's realm
// (its own switch, so its rules apply); "Showing" marks the realm the shell reports as shown, never the one just
// pressed. A count that is not known is left out (never 0). The top-bar realm menu stays the full control. A row is
// named by the words it shows (no aria-label over them), so its name starts with its visible text.
import { ActionMenu, Button, SignText, Widget, compactFootprint, useCardFootprint, useShellData, useStrings, type MenuEntry } from '@kit';
import { isRealmId, realmLabel, useRealms, type RealmName } from '@core';
import strings from '../strings.en.json';
import s from './home.module.css';
import { RealmSwatch } from './RealmSwatch';

const nameOf = (id: string, name: RealmName): string => ('text' in name ? name.text : id.slice(0, 8));

export function RealmsCard({ title }: { title: string }) {
  const t = useStrings(strings);
  const realms = useRealms();
  const setRealm = useShellData().setRealm;
  const compact = compactFootprint(useCardFootprint());
  const rows = realms.rows ?? [];
  if (!setRealm || rows.length < 2) return null;
  const all = { id: 'all', label: t('realms.all'), tint: '' as const, computers: null as number | null };
  const named = rows.map((r) => ({ id: r.id, label: 'text' in r.name ? r.name.text : r.id.slice(0, 8), tint: r.tint, computers: r.computers }));
  if (compact) {
    // The compact form (a theme's xs footprint): no level rows. The realm shown is the button, and it opens the switch
    // (the same rows as a menu: each switches, the shown one does nothing).
    // A realm shown but missing from a partial list keeps its own name: never "All realms" while the page is scoped to it.
    const shown = [all, ...named].find((r) => r.id === realms.selected) ?? (isRealmId(realms.selected) ? { ...all, id: realms.selected, label: nameOf(realms.selected, realmLabel(realms.selected)) } : all);
    const items: MenuEntry[] = [all, ...named].map((r) => ({
      id: r.id,
      label: r.label,
      description: typeof r.computers === 'number' ? t('realms.count', { count: r.computers }) : undefined,
      checked: realms.selected === r.id,
      onAction: () => (realms.selected === r.id ? undefined : setRealm(r.id)),
    }));
    return (
      <Widget size="s" title={title}>
        <ActionMenu
          label={title}
          items={items}
          placement="bottom start"
          trigger={
            <Button variant="ghost" size="sm" iconEnd="chevron-down" literal>
              {shown.id !== 'all' && <RealmSwatch tint={shown.tint} />}
              <SignText sign={shown.id === 'all' ? { icon: 'realm' } : undefined}>{shown.label}</SignText>
            </Button>
          }
        />
      </Widget>
    );
  }
  return (
    <Widget size="s" level="rows" title={title} description={t('realms.body')}>
      <ul className={s.realms}>
        {[all, ...named].map((r) => {
          const showing = realms.selected === r.id;
          return (
            <li key={r.id} className={r.id === 'all' ? s.realmAll : undefined}>
              <button
                type="button"
                className={s.realmRow}
                aria-current={showing ? 'true' : undefined}
                onClick={() => (showing ? undefined : setRealm(r.id))}
                data-realm={r.id}
              >
                {r.id !== 'all' && <RealmSwatch tint={r.tint} />}
                <span className={s.realmName}><SignText cut sign={r.id === 'all' ? { icon: 'realm' } : undefined}>{r.label}</SignText></span>
                {typeof r.computers === 'number' && <span className={s.realmCount}>{t('realms.count', { count: r.computers })}</span>}
                {showing && <span className={s.realmShowing}>{t('realms.showing')}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </Widget>
  );
}
