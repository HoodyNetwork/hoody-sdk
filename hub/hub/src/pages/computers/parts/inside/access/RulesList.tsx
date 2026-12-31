// The firewall's rules in the rows of the Hub's other lists: a grey mark for what the rule does (blocking is no fault, so it is
// neither red nor yellow), the rule as its name, where and the note under it. Edit shows on hover and with the
// keyboard; the "..." has it too, which is its way on a touch screen.
import { ActionMenu, Button, Drawing, EmptyState, IconMark, artShield, useStrings, type IconName, type RowActionEntry } from '@kit';
import { Rows, ThingRow } from '@kit/look';
import { ruleParts, type Action, type Direction, type FwList, type FwRule } from '../../Firewall.logic';
import fwStrings from '../../Firewall.strings.en.json';
import { isNoInternetRule } from '../../NoInternet.logic';
import s from './calm.module.css';

const MARK: Record<Action, IconName> = { drop: 'lock', reject: 'reply', allow: 'check' };

export interface RulesListProps {
  name: string;
  l: FwList;
  /** What can be done with a rule; absent for a sign-in that can't change the firewall. */
  actions?: ((rule: FwRule) => RowActionEntry[]) | undefined;
}

export function RulesList({ name, l, actions }: RulesListProps) {
  const t = useStrings(fwStrings);
  if (l.ingress.length === 0 && l.egress.length === 0 && l.unreadable === 0)
    return <EmptyState size="sm" icon="shield" picture={<Drawing art={artShield} />} title={t('fw.empty.title')} body={t('fw.empty.body', { name })} />;
  const part = (d: Direction) => {
    // Blocks before allows, as the host applies them. The rules Internet access set are counted, not listed.
    const own = l[d].filter((r) => !isNoInternetRule(r));
    const rules = [...own.filter((r) => r.action !== 'allow'), ...own.filter((r) => r.action === 'allow')];
    const group = l[d].length - own.length;
    const bad = d === 'ingress' ? l.unreadableIn : l.unreadableOut;
    const label = t(d === 'ingress' ? 'fw.inbound' : 'fw.outbound');
    return (
      <div key={d} className={s.rules}>
        <h4 className={s.rulesHead}>{label}{rules.length > 0 ? <span className={s.count}>{rules.length}</span> : null}</h4>
        {group > 0 ? <p className={s.quiet}>{`${t('ni.group', { count: group })} (${t('ni.setBy')})`}</p> : null}
        {bad > 0 ? <p className={s.quiet}>{t('fw.dir.unreadable', { count: bad })}</p> : null}
        {rules.length === 0 && group === 0 && bad === 0 ? <p className={s.quiet}>{d === 'ingress' ? t('fw.inbound.none', { name }) : t('fw.outbound.none')}</p> : null}
        {rules.length > 0 ? <Rows label={label}>{rules.map((r, i) => <Rule key={`${d}-${i}`} r={r} actions={actions?.(r)} />)}</Rows> : null}
      </div>
    );
  };
  return <>{part('ingress')}{part('egress')}</>;
}

function Rule({ r, actions }: { r: FwRule; actions: RowActionEntry[] | undefined }) {
  const t = useStrings(fwStrings);
  const p = ruleParts(r, t);
  const name = `${p.verb} ${p.what}`;
  const where = p.sourcePorts ? `${p.where} ${t('fw.sourcePorts', { ports: p.sourcePorts })}` : p.where;
  const edit = actions?.find((a) => a !== '-' && a.id === 'edit');
  return (
    <ThingRow
      mark={<IconMark icon={MARK[r.action]} />}
      name={name}
      line={[where, r.description].filter(Boolean).join(' · ')}
      {...(r.state === 'disabled' ? { state: { tone: 'off' as const, label: t('fw.off') } } : {})}
      {...(actions ? {
        actions: (
          <>
            {edit && edit !== '-' && !edit.isDisabled ? (
              <span className={s.onPoint}><Button size="sm" variant="ghost" aria-label={`${edit.label}: ${name}`} onPress={edit.onAction}>{edit.label}</Button></span>
            ) : null}
            <ActionMenu size="sm" items={actions} label={t('fw.row.more', { rule: name })} about={{ name, sign: 'shield' }} />
          </>
        ),
      } : {})}
    />
  );
}
