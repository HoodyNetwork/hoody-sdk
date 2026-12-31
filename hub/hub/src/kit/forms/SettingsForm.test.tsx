// Vitest: in a SettingsForm the shared rows take the form's one shape, whatever surface they stand in, and MoreSettings is its folded
// group: closed at first, open by itself for what a person must see.
import { render, screen, userEvent } from '@app/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MoreSettings } from './MoreSettings';
import { SettingGroup, SettingSwitch } from './SettingGroup';
import { SettingRow } from './SettingRow';
import { SettingsForm } from './SettingsForm';
import { TextField } from './fields';
import form from './SettingsForm.module.css';
import group from './SettingGroup.module.css';

const rowOf = (text: string): HTMLElement => screen.getByText(text).closest('[data-sg-row]') as HTMLElement;

describe('SettingsForm', () => {
  it('its rows have the form\'s shape; the same row outside it keeps its own', () => {
    render(
      <>
        <SettingsForm><SettingGroup variant="field" title="Limits"><SettingRow label="Inside">4</SettingRow></SettingGroup></SettingsForm>
        <SettingGroup variant="field" label="Other"><SettingRow label="Outside">5</SettingRow></SettingGroup>
      </>,
    );
    // The field track is the shape a group has outside the form.
    const track = (text: string) => rowOf(text).closest(`.${group.field}`);
    expect(track('Inside')).toBeNull();
    expect(track('Outside')).not.toBeNull();
    expect(screen.getByRole('group', { name: 'Limits' })).toContainElement(rowOf('Inside'));
  });

  it('below and dependent mark their row, and only there', () => {
    render(
      <SettingsForm>
        <SettingGroup variant="field" label="Rules">
          <SettingRow below label="Text">{(ids) => <TextField aria-labelledby={ids.nameId} multiline />}</SettingRow>
          <SettingSwitch dependent label="Also" isSelected onChange={() => undefined} />
        </SettingGroup>
      </SettingsForm>,
    );
    expect(rowOf('Text')).toHaveClass(form.below as string);
    expect(rowOf('Text')).not.toHaveClass(form.dependent as string);
    expect(rowOf('Also')).toHaveClass(form.dependent as string);
    expect(screen.getByRole('textbox', { name: 'Text' })).toBeInTheDocument();
  });
});

describe('the fields of a form', () => {
  it('every kind of field has the one width: a text or a list, a list of things, a number', () => {
    const css = readFileSync(join(import.meta.dirname, 'SettingsForm.module.css'), 'utf8');
    const kinds = /\.value:has\(:where\(([^{]*)\)\)\s*\{\s*inline-size: 240px/.exec(css)?.[1] ?? '';
    for (const kind of ['[data-field-control]', '[data-pick-field]', "[role='group'] > input"]) expect(kinds).toContain(kind);
  });
});

describe('MoreSettings in a form', () => {
  const fold = () => screen.getByRole('button', { name: /^For programs/ });
  const more = (p: { mustSee?: boolean; startOpen?: boolean }) => (
    <SettingsForm><MoreSettings title="For programs" description="Rarely needed." {...p}><SettingGroup label="For programs"><SettingRow label="Port">80</SettingRow></SettingGroup></MoreSettings></SettingsForm>
  );
  it('closed at first; a press opens it, and its rows go on in the form\'s shape', async () => {
    render(more({}));
    expect(fold()).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(fold());
    expect(fold()).toHaveAttribute('aria-expanded', 'true');
    expect(rowOf('Port')).toHaveClass(form.row as string);
  });
  it('startOpen opens it, and it can be closed', async () => {
    render(more({ startOpen: true }));
    expect(fold()).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(fold());
    expect(fold()).toHaveAttribute('aria-expanded', 'false');
  });
  it('mustSee keeps it open', async () => {
    render(more({ mustSee: true }));
    await userEvent.click(fold());
    expect(fold()).toHaveAttribute('aria-expanded', 'true');
  });
});
