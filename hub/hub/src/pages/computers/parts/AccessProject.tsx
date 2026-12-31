// What the project's own rules let in, in the same table as the computer's, and the way to use them alone here.
// AccessPanel owns the confirmation and the pending change even when this section closes.
import { AnatomySection, Band, useStrings } from '@kit';
import pageStrings from '../strings.en.json';
import type { AccessRules, OwnState } from './access.logic';
import strings from './AccessDrawer.strings.en.json';
import { WhoList } from './AccessSites';

/** Show which project rules apply and offer to use those rules alone. */
export function AccessProject({ name, doc, rules, own, offer, note, busy, isDisabled, onUse }: {
  name: string;
  /** The computer's own rules: whether they leave everybody else to the project, and the addresses' switch. */
  rules: AccessRules;
  /** The project's own document as the person was shown it (read in this opening, set: projectFact). */
  doc: AccessRules;
  /** The computer's own document state read in this opening; undefined: not read, failed or older. */
  own: OwnState | undefined;
  /** "Use only the project's rules" is offered: the computer keeps a document of its own and may be changed here. */
  offer: boolean;
  /** What the last press found instead of a confirm. */
  note: 'readFailed' | 'parentChanged' | null;
  busy: boolean;
  isDisabled: boolean;
  onUse: () => void;
}) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const ownKey = own === 'missing' ? 'acc.proj.own.missing' : own !== 'default' && own !== 'applied' ? 'acc.proj.own.unknown' : rules.inherits ? 'acc.proj.own.inherits' : 'acc.proj.own.present';
  // The computer's own switch wins where it is set.
  const off = doc.proxyOff && rules.proxy !== true;
  return (
    <AnatomySection
      headingStyle="group"
      id="acc-project"
      title={t('acc.proj.title')}
      // Whether the computer keeps rules of its own beside the project's.
      description={t(ownKey, { name: name || tp(ownKey === 'acc.proj.own.inherits' ? 'computer.this' : 'computer.thisStart') })}
      // While a read or a change is out the offer does nothing: busy for its own read, else with the reason.
      {...(offer ? { actions: { secondary: [{ id: 'use-project', label: t('acc.proj.use.go'), opens: 'dialog' as const, busy, onPress: () => { if (!isDisabled) onUse(); }, ...(isDisabled && !busy ? { disabledReason: t('acc.change.busy') } : {}) }] } } : {})}
      notices={note ? <Band size="table" /* noDetails: what the press found (the rules were read again), not a rejection */>{t(`acc.proj.${note === 'parentChanged' ? 'parentChanged' : 'use.readFailed'}`)}</Band> : null}
      state={{ kind: 'ready' }}
    >
      {doc.proxyOff ? <Band size="table" tone="warn" /* noDetails: what the project's rules say, not a rejection */>{t('sum.offProject')}</Band> : null}
      {/* Read straight from the project's document (no AI), as the person was shown it. What holds for everybody else is the
          project's to say only where the computer leaves it to the project. */}
      <WhoList rules={doc} label={t('acc.proj.title')} beside={own === 'missing' ? 'no' : rules.inherits ? 'inherits' : 'own'} when={off ? 'off' : 'now'} />
    </AnatomySection>
  );
}
