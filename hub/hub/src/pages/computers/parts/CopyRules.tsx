// The boxes of a copy form: the source's firewall rules and, when it has one, its network setting (a proxy or a block of its
// internet). The line of the row says, for each as its box stands now, what the copy keeps, what happens when that fails, or
// what the copy goes without.
import { Checkbox, CheckboxGroup, SettingGroup, SettingRow, useStrings } from '@kit';
import type { CopyRulesForm } from './CopyRules.pure';
import strings from './CopyRules.strings.en.json';

interface CopyRulesProps {
  form: CopyRulesForm;
  /** The source computer's name. */
  source: string;
  /** The files come from a snapshot: the API still copies the rules as they are set now, and the row says so. */
  snapshot?: boolean;
}

/** The row, for a form that is already a SettingGroup (Get a computer). */
export function CopyRulesRow({ form, source, snapshot = false }: CopyRulesProps) {
  const t = useStrings(strings);
  const label = snapshot ? t('group.now') : t('group');
  const { value, may, hasNetwork, set } = form;
  const picked = [...(value.firewall ? ['firewall'] : []), ...(hasNetwork && value.network ? ['network'] : [])];
  const firewall = !may.firewall ? t('firewall.cannot') : value.firewall ? t('firewall.on') : t('firewall.off', { name: source });
  const network = !may.network ? t('network.cannot') : value.network ? t('network.on') : t('network.off');
  return (
    <SettingRow label={label} help={hasNetwork ? `${firewall} ${network}` : firewall} align="start" data-create-row="rules">
      {(ids) => (
        <CheckboxGroup aria-label={label} aria-describedby={ids.helpId} value={picked} onChange={set}>
          <Checkbox value="firewall" label={t('firewall')} isDisabled={!may.firewall} />
          {hasNetwork ? <Checkbox value="network" label={t('network')} isDisabled={!may.network} /> : null}
        </CheckboxGroup>
      )}
    </SettingRow>
  );
}

/** The row on its own, for a drawer of plain fields (Copy, New computer from a snapshot). */
export function CopyRulesGroup(p: CopyRulesProps) {
  const t = useStrings(strings);
  return (
    <SettingGroup variant="field" label={t('group')}>
      <CopyRulesRow {...p} />
    </SettingGroup>
  );
}
