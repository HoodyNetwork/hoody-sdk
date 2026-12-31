import { Select } from '@kit';
import type * as Web from './ServerChoice';

export const ServerChoice: typeof Web.ServerChoice = ({ t, servers, value, onChange }) => (
  <Select<string>
    aria-label={t('plans.pickServer')}
    placeholder={t('plans.pickServer')}
    size="toolbar"
    options={servers.map((x) => ({ value: x.id, label: x.words }))}
    value={value}
    onChange={onChange}
  />
);
