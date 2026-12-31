// What "Default" says beside a model for easy or for hard tasks. Without a level the agent sends none there, so the model thinks as it
// does by itself: "the least, cheapest" would promise a saving that nobody gets.
import { render, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import levels from '@kit/agent/ThinkLevel.strings.en.json';
import type { ModelRow } from '../data';
import { openModels } from '../modelField.testing';
import { PerTask } from './HelperModels';
import strings from '../strings.en.json';

const DEEP: ModelRow = { spec: 'acme/deep-9', label: 'Deep 9', provider: 'acme', providerLabel: 'Acme', source: 'provider', ready: 'ready', computerDefault: false, reasoning: true, efforts: ['low', 'high'] };

describe('the level for easy and for hard tasks', () => {
  it.each(['light', 'heavy'] as const)('%s: Default is the model’s own setting, not the least it can do', async (tier) => {
    const model = { model: DEEP.spec, thinking: '' as const };
    render(<PerTask form={{ mode: 'auto', light: model, heavy: model }} onChange={() => undefined} models={[DEEP]} disabled={false} problem={undefined} suggest />);
    // The level stands in the model's own list.
    const list = await openModels(strings[`routing.${tier}`]);
    expect(within(list).getByRole('button', { name: levels['tl.default'] })).toHaveAttribute('aria-pressed', 'true');
    expect(within(list).getAllByText(levels['tl.default.line']).length).toBeGreaterThan(0);
    expect(document.body).not.toHaveTextContent(levels['tl.defaultLeast.line']);
  });
});
