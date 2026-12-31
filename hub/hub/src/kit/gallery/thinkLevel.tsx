// The thinking level of a message box in the gallery (/_kit?tab=pieces, alone with &part=think): kit/agent/ThinkLevel for a new chat
// (a press changes the sample at once), on a level, locked while an approval waits, not read yet, and as the icon a narrow box
// shows; under them the line in a model's row (a Bot's helpers, and a level that model does not have), and the list of a settings page:
// in a group of its own, as a row under its model, and alone. Nothing is sent anywhere.
import { useState } from 'react';
import type { ThinkingLevel } from '../pickers/modelPickLogic';
import { ThinkLevel, ThinkLevelField, ThinkLevelLine, ThinkLevelRow, ThinkLevelSelect, type ThinkLevelProps } from '../agent/ThinkLevel';
import { SettingGroup } from '../forms/SettingGroup';
import { AnatomySection } from '../layouts/anatomy/Section';
import { Row } from '../layouts/Stack';
import { useStrings } from '../strings';
import strings from './thinkLevel.strings.en.json';

const LEVELS: ThinkLevelProps['levels'] = ['low', 'medium', 'high', 'xhigh', 'max'];
/** A model with fewer levels, on which one is still set that it does not have. */
const FEWER: ThinkLevelProps['levels'] = ['low', 'medium', 'high'];
const MODEL = 'Claude Sonnet 5.6';
const noop = () => undefined;

export function ThinkLevelPieces() {
  const t = useStrings(strings);
  const [level, setLevel] = useState<ThinkingLevel>('');
  return (
    <AnatomySection id="think-level" title={t('title')} description={t('desc')} state={{ kind: 'ready' }}>
      <Row gap={3} wrap>
        <ThinkLevel of="start" levels={LEVELS} value={level} onPick={setLevel} />
        <ThinkLevel levels={LEVELS} value="high" onPick={noop} />
        <ThinkLevel levels={LEVELS} value="medium" onPick={noop} why={t('waits')} />
        <ThinkLevel levels={LEVELS} value={null} onPick={noop} />
        <ThinkLevel levels={FEWER} value="max" onPick={noop} />
        <ThinkLevel bare levels={LEVELS} value="high" onPick={noop} />
      </Row>
      <ThinkLevelLine helpersOn={MODEL} levels={LEVELS} value="low" onPick={noop} />
      <ThinkLevelField next levels={LEVELS} value={level} onPick={setLevel} />
      {/* Not right under the line above: in a model's row nothing to press stands where the line's press reaches out. */}
      <ThinkLevelLine levels={FEWER} value="max" onPick={noop} />
      <SettingGroup label={MODEL}>
        <ThinkLevelRow of={MODEL} levels={LEVELS} value="high" onPick={noop} />
        <ThinkLevelRow of={MODEL} levels={FEWER} value="max" onPick={noop} />
      </SettingGroup>
      <ThinkLevelSelect aria-label={t('title')} levels={LEVELS} value={null} onPick={noop} />
    </AnatomySection>
  );
}
