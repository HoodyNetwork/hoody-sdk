// A held helper model nobody lists follows the one name rule: a Hoody AI spec with no name to show never shows.
import { render, screen } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { PerTask, SecondModel } from './HelperModels';
import type { WorkersForm } from '../logic';
import { modelField } from '../modelField.testing';
import strings from '../strings.en.json';

const perTask = (model: string) =>
  render(<PerTask form={{ mode: 'auto', light: { model, thinking: '' }, heavy: { model: 'acme/other', thinking: '' } }} onChange={() => undefined} models={[]} disabled={false} problem={undefined} suggest />);
const easy = () => modelField(strings['routing.light']);
/** Claude first, and this ordinary model beside it. */
const second = (hModel: string) => {
  const form: WorkersForm = { llm: true, acp: true, backend: 'acp', model: 'claude-sonnet-5-5', hModel, hThinking: '', effort: '', pMode: '', pMax: null };
  render(<SecondModel form={form} onChange={() => undefined} models={[]} plans={[]} disabled={false} />);
  return screen.getByRole('button', { name: new RegExp(`${strings['helpers.second']}$`) });
};

describe('a held model no row names', () => {
  it('a Hoody AI spec with no name to show reads the word', () => {
    perTask('hoody-ai/upstream');
    expect(easy()).toHaveTextContent('A model');
    expect(document.body.innerHTML).not.toMatch(/upstream/i);
  });
  it('another provider: the name after its prefix, written as a name, never the raw path', () => {
    perTask('acme/widget-pro');
    expect(easy()).toHaveTextContent('Widget Pro');
    expect(easy()).not.toHaveTextContent(/acme|widget-pro/);
  });
  it('the second model follows the same rule', () => {
    expect(second('hoody-ai/upstream')).toHaveTextContent('A model');
    expect(document.body.innerHTML).not.toMatch(/upstream/i);
  });
});
