// The terminal draws a SettingsForm with the same groups and the same order as the web: a group's name, then its rows; a `below` value
// under its name also where it would fit beside it; a `dependent` row right under the one it belongs to; the folded group closed.
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { MoreSettings } from './MoreSettings';
import { SettingGroup } from './SettingGroup';
import { SettingRow } from './SettingRow';
import { SettingsForm } from './SettingsForm';

async function draw(startOpen: boolean): Promise<string[]> {
  const t = await drawTest(
    <FocusRoot><Box dir="column" width={90}>
      <SettingsForm>
        <SettingGroup title="Limits">
          <SettingRow label="At once">four</SettingRow>
          <SettingRow dependent label="Wait">nine</SettingRow>
          <SettingRow below label="Rules">none yet</SettingRow>
        </SettingGroup>
        <MoreSettings title="For programs" startOpen={startOpen}>
          <SettingGroup label="For programs"><SettingRow label="Port">eighty</SettingRow></SettingGroup>
        </MoreSettings>
      </SettingsForm>
    </Box></FocusRoot>, { width: 93, height: 30 });
  const f = await t.settle();
  t.renderer.destroy();
  return f.split('\n').map((r) => r.trimEnd());
}

test('groups and rows in order; below under its name, dependent with no gap', async () => {
  const rows = await draw(false);
  const at = (text: string) => rows.findIndex((r) => r.includes(text));
  expect(at('Limits')).toBeGreaterThanOrEqual(0);
  expect(at('At once')).toBeGreaterThan(at('Limits'));
  expect(rows[at('At once')]).toContain('four');
  expect(at('Wait')).toBe(at('At once') + 1);
  expect(at('none yet')).toBe(at('Rules') + 1);
  expect(at('For programs')).toBeGreaterThan(at('none yet'));
  expect(at('eighty')).toBe(-1);
});

test('startOpen shows what the folded group holds', async () => {
  const rows = await draw(true);
  expect(rows.some((r) => r.includes('Port') && r.includes('eighty'))).toBe(true);
});
