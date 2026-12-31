// "Run a program", A command: one line to type, its folder, its computer, and how long. Everything else has a default that fits
// and stands in Keep a program running (../keep), the one form with every setting: a press takes all that is typed there and
// back. What was set there is named here, for it is sent from here too. State, checks and send are useAdd's, shared by both.
import { Button, Row, RowNote, TextField, WindowColumn, WindowColumns, useStrings } from '@kit';
import type { Target } from '@core';
import type { ReactNode } from 'react';
import { PickTiles } from '../../../kit/pick';
import type { RunParts } from '../../apps/links';
import { Folder } from '../keep/KeepForm';
import { ENTER_SENDS } from '../parts/listPlan';
import { HeldAdd } from '../sandbox/AddFields';
import { withMode, type AddMode } from '../sandbox/addform';
import type { Add } from '../sandbox/useAdd';
import { setElsewhere } from './also.pure';
import strings from './strings.en.json';

/** Commands to begin with: a press writes one into the field. */
const COMMANDS = ['bun start', 'npm run dev', 'python3 main.py', 'cargo run'];

export interface CommandFormProps {
  add: Add;
  target: Target | null;
  /** To Keep a program running, with everything typed. */
  onMore: () => void;
  parts: RunParts;
  computerField: ReactNode;
  hint: (command: string) => ReactNode;
}

export function CommandForm({ add, target, onMore, parts, computerField, hint }: CommandFormProps) {
  const t = useStrings(strings);
  const np = add.t;
  const { typed, keep, busy, inputOf, onEnter } = add;
  const also = setElsewhere(add).map(([k, v]) => t(`cmd.also.${k}`, v));
  const { RunField, RunTwo, RunLabel, RunTiles, RunForm } = parts;
  return (
    <div ref={add.formRef} data-np-form>
      <RunForm>
        {add.pend ? <HeldAdd add={add} overlayId="run-program-dismiss" /> : null}
        <WindowColumns>
        <WindowColumn>
        <RunField>
          <TextField
            label={t('cmd.which')} mono placeholder="node server.js" value={typed.command} onChange={add.set('command')} inputRef={inputOf('command')}
            onKeyDown={(e) => {
              if (ENTER_SENDS || e.key !== 'Enter') onEnter(e);
            }}
            errorMessage={add.errOf('command')} isDisabled={busy}
          />
          <RunTiles label={t('cmd.which')} items={COMMANDS.map((c) => ({ id: c, name: c, mono: true }))} picked={typed.command.trim()} onPick={add.set('command')} isDisabled={busy} />
          {typed.command.trim() && !busy ? hint(typed.command) : null}
        </RunField>
        </WindowColumn>
        <WindowColumn>
        <RunTwo>
          {computerField}
          <Folder add={add} target={target} computer="" />
        </RunTwo>
        <RunField>
          <RunLabel>{t('cmd.long')}</RunLabel>
          <PickTiles<AddMode>
            label={t('cmd.long')}
            value={typed.mode}
            onChange={(m) => {
              add.setForm((f) => withMode(f, m, add.policyTouched));
              add.setShown(null);
            }}
            isDisabled={busy}
            options={[
              { value: 'keep', label: t('cmd.long.keep'), description: t(typed.boot ? 'cmd.long.keep.d' : 'cmd.long.keep.saved') },
              { value: 'once', label: t('cmd.long.once'), description: t('cmd.long.once.d') },
            ]}
          />
        </RunField>
        <Row gap={3} align="center" wrap>
          <Button size="sm" icon="sliders" onPress={onMore} isDisabled={busy}>{t('cmd.more', { window: np('np.title') })}</Button>
          {also.length ? <RowNote>{t('cmd.also', { list: also.join(' · ') })}</RowNote> : null}
        </Row>
        </WindowColumn>
        </WindowColumns>
      </RunForm>
    </div>
  );
}
