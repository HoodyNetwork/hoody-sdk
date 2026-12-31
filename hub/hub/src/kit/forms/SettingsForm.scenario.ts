// Behaviour contract of SettingsForm, run on the web and in the terminal (src/term/scenario).
import { createElement as h } from 'react';
import { scenarios } from '../scenario-types';
import { SettingGroup } from './SettingGroup';
import { SettingRow } from './SettingRow';
import { SettingsForm } from './SettingsForm';

export default scenarios('SettingsForm', SettingsForm, {
  ignored: {},
  unsupported: {},
  cases: [
    {
      name: 'its groups are named and their rows read name, then value',
      props: { children: h(SettingGroup, { title: 'Limits', children: h(SettingRow, { label: 'At once', children: '4' }) }) },
      steps: [],
      expect: { nodes: [{ target: { role: 'group', name: 'Limits' } }, { target: { text: 'At once' } }, { target: { text: '4' } }] },
    },
  ],
});
