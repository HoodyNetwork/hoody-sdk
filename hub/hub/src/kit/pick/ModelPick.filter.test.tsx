// The filters of the full model list: they narrow it by what a model can do, its price, what it reads at once, whether it answers and whose
// it is; what isn't known of a model fits no filter; and "The chat's model" is no model, so it stays.
// drawn: which control has the keyboard after a filter goes, and that the choices stand in the list's place, is only known to the drawn window
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { fits, NO_FILTER, offerOf, priceBandOf, type Filtered } from './modelFilter.pure';
import { ModelPick, type ModelPickProps, type PickModel } from './ModelPick';

beforeEach(() => {
  boot();
});

const model = (spec: string, label: string, more: Partial<PickModel> = {}): PickModel => ({ spec, label, providerId: spec.split('/')[0]!, providerLabel: spec.split('/')[0]!, ready: 'ready', source: 'provider', ...more });
const PLAIN = Array.from({ length: 10 }, (_, i) => model(`alpha/a${i}`, `Alpha ${i}`));
const MANY: PickModel[] = [
  model('hoody-ai/hoody-free', 'Hoody Free', { priceIn: 0, priceOut: 0, window: 200_000, can: [] }),
  model('openai/gpt-5', 'GPT-5', { can: ['thinking', 'images', 'tools'], window: 400_000, priceIn: 1.25, priceOut: 10 }),
  model('openai/gpt-5-mini', 'GPT-5 mini', { can: ['thinking', 'tools'], window: 128_000, priceIn: 0.25, priceOut: 2 }),
  model('zeta/z1', 'Zeta 1', { can: ['images'], window: 1_000_000, priceIn: 20, priceOut: 40, ready: 'needs_key' }),
  ...PLAIN,
];

const mount = async (p: Partial<ModelPickProps> = {}) => {
  render(<ModelPick label="Model" models={MANY} value="alpha/a0" onChange={vi.fn()} {...p} />);
  await userEvent.click(screen.getByRole('button', { name: /Model$|^Model/ }));
  const dialog = await screen.findByRole('dialog');
  const names = () => within(dialog).queryAllByRole('option').map((o) => o.querySelector('bdi')?.textContent);
  const press = (name: string | RegExp) => userEvent.click(within(dialog).getByRole('button', { name }));
  /** The rows after "Done", and the filters open again. */
  const left = async () => { await press('Done'); const n = names(); await press(/^Filters/); return n; };
  return { dialog, names, press, left };
};
const full = async (p: Partial<ModelPickProps> = {}) => {
  const m = await mount(p);
  await m.press(/^All models/);
  await m.press('Filters');
  return m;
};

describe('the rules', () => {
  const of = (more: Partial<Filtered>): Filtered => ({ ready: 'ready', can: [], from: { id: 'x', name: 'X' }, ...more });

  it('what is not known of a model fits no filter that asks for it', () => {
    expect(fits(of({}), NO_FILTER)).toBe(true);
    expect(fits(of({}), { ...NO_FILTER, price: 'free' })).toBe(false);
    expect(fits(of({ window: null }), { ...NO_FILTER, window: 128_000 })).toBe(false);
    expect(fits(of({ ready: undefined }), { ...NO_FILTER, ready: 'setup' })).toBe(false);
  });

  it('the price goes by what is read, and 0 alone is free', () => {
    expect([0, 0.99, 1, 5, 5.01, null].map(priceBandOf)).toEqual(['free', 'lt1', '1to5', '1to5', 'gt5', undefined]);
  });

  it('a choice that no model has is not offered', () => {
    expect(offerOf([of({ can: ['tools'] })])).toEqual({ ready: ['ready'], can: ['tools'], windows: [], prices: [], from: [] });
    // One that is on stays, to be taken off again.
    expect(offerOf([of({})], { ...NO_FILTER, price: 'free' }).prices).toEqual(['free']);
    expect(offerOf([of({})], { ...NO_FILTER, from: ['gone'] }).from).toEqual([{ id: 'x', name: 'X' }, { id: 'gone', name: 'gone' }]);
  });

  it('a provider without a name goes by its id, and one with neither is no blank button', () => {
    expect(offerOf([of({ from: { id: 'deepseek', name: '' } }), of({ from: { id: 'xai', name: '' } }), of({ from: { id: 'xai', name: 'xAI' } }), of({ from: { id: '', name: '' } })]).from)
      .toEqual([{ id: 'deepseek', name: 'deepseek' }, { id: 'xai', name: 'xAI' }]);
  });
});

describe('in the window', () => {
  it('stand in the full list only, folded, and a short list of models has none', async () => {
    const { dialog, press } = await mount();
    expect(within(dialog).queryByRole('button', { name: 'Filters' })).toBeNull();
    await press(/^All models/);
    expect(within(dialog).getByRole('button', { name: 'Filters' })).toHaveAttribute('aria-expanded', 'false');
    expect(within(dialog).queryByRole('button', { name: 'Reads images' })).toBeNull();
  });

  it('a list of twelve has no filters', async () => {
    const { dialog, press } = await mount({ models: MANY.slice(2) });
    await press(/^All models/);
    expect(within(dialog).queryByRole('button', { name: 'Filters' })).toBeNull();
  });

  it('two abilities both have to be there, and "Clear filters" brings every model back with the keyboard still in the window', async () => {
    const { dialog, names, press, left } = await full();
    await press('Thinks');
    expect(await left()).toEqual(['GPT-5', 'GPT-5 mini']);
    await press('Reads images');
    expect(await left()).toEqual(['GPT-5']);
    expect(within(dialog).getByRole('button', { name: 'Filters (2)' })).toBeInTheDocument();
    expect(within(dialog).getByText('1 of 14 models')).toBeInTheDocument();
    await press('Clear filters');
    expect(within(dialog).getByRole('button', { name: 'Filters' })).toHaveFocus();
    await press('Done');
    expect(names()).toHaveLength(14);
    expect(within(dialog).getByRole('combobox')).toHaveFocus();
  });

  it('price, what it reads at once, whether it answers, and the provider', async () => {
    const { dialog, press, left } = await full();
    await press('Free');
    expect(await left()).toEqual(['Hoody Free']);
    await press('Free');
    await press('1M or more');
    expect(await left()).toEqual(['Zeta 1']);
    await press('1M or more');
    await press('Needs setup');
    expect(await left()).toEqual(['Zeta 1']);
    await press('Needs setup');
    await press('zeta');
    // Its tile over the list has the same name.
    await userEvent.click(within(within(dialog).getByRole('group', { name: 'Filters' })).getByRole('button', { name: 'OpenAI' }));
    expect(await left()).toEqual(['GPT-5', 'GPT-5 mini', 'Zeta 1']);
  });

  it('Escape right after opening them leads back to the list, and the window stays', async () => {
    const { dialog, names } = await full();
    expect(names()).toHaveLength(0);
    await userEvent.keyboard('{Escape}');
    expect(names()).toHaveLength(14);
    expect(within(dialog).getByRole('combobox')).toHaveFocus();
  });

  it('Escape on "Done" does the same', async () => {
    const { dialog, names } = await full();
    within(dialog).getByRole('button', { name: 'Done' }).focus();
    await userEvent.keyboard('{Escape}');
    expect(names()).toHaveLength(14);
  });

  it('one provider\'s short list has no filters of its own, one that is on holds there and in a search over all', async () => {
    const { dialog, names, press } = await full();
    const openai = () => userEvent.click(within(dialog).getAllByRole('button', { name: /^OpenAI/ })[0]!);
    await openai();
    expect(names()).toEqual(['GPT-5', 'GPT-5 mini']);
    expect(within(dialog).queryByRole('button', { name: 'Filters' })).toBeNull();
    await openai();
    await press('Filters');
    await press('Reads images');
    await openai();
    expect(names()).toEqual(['GPT-5']);
    expect(within(dialog).getByText('1 of 2 models')).toBeInTheDocument();
    await press('Filters (1)');
    expect(within(dialog).queryByRole('button', { name: 'Free' })).toBeNull();
    await press('Done');
    await userEvent.type(within(dialog).getByRole('combobox'), 'zeta');
    await waitFor(() => expect(names()).toEqual(['Zeta 1']));
  });

  it('taking the last one off in one provider\'s short list keeps the line there, and the keyboard on it', async () => {
    const { dialog, names, press } = await full();
    await press('Reads images');
    await userEvent.click(within(dialog).getAllByRole('button', { name: /^OpenAI/ })[0]!);
    await press('Clear filters');
    expect(within(dialog).getByRole('button', { name: 'Filters' })).toHaveFocus();
    expect(names()).toEqual(['GPT-5', 'GPT-5 mini']);
    // The same with the choices open: they stay until "Done".
    await press('Filters');
    await press('Reads images');
    await press('Reads images');
    expect(within(dialog).getByRole('button', { name: 'Reads images' })).toHaveFocus();
    await press('Done');
    expect(names()).toEqual(['GPT-5', 'GPT-5 mini']);
  });

  it('a list that its page closes and opens again starts without them', async () => {
    const at = (isOpen: boolean) => <ModelPick label="Model" models={MANY} value="alpha/a0" onChange={vi.fn()} isOpen={isOpen} />;
    const { rerender } = render(at(true));
    await userEvent.click(await screen.findByRole('button', { name: /^All models/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Filters' }));
    await userEvent.click(screen.getByRole('button', { name: 'Free' }));
    rerender(at(false));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    rerender(at(true));
    await screen.findByRole('dialog');
    expect(screen.queryByRole('button', { name: /^Filters \(/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Done' })).toBeNull();
  });

  it('hold for the search', async () => {
    const { dialog, names, press } = await full();
    await press('Reads images');
    await press('Done');
    await userEvent.type(within(dialog).getByRole('combobox'), 'gpt');
    await waitFor(() => expect(names()).toEqual(['GPT-5']));
  });

  it('nothing fits: it says so, and not that there are no models', async () => {
    const { dialog, press } = await full();
    await press('Free');
    await press('Reads images');
    await press('Done');
    expect(within(dialog).getByText('No model matches.')).toBeInTheDocument();
  });

  it('"The chat\'s model" is a choice and stays', async () => {
    const { press, left } = await full({ inherit: { label: 'The chat\'s model' } });
    await press('Reads images');
    expect(await left()).toEqual(['The chat\'s model', 'GPT-5', 'Zeta 1']);
  });

  it('go with the full list: the short one and a list opened again are whole', async () => {
    const { names, press } = await full();
    await press('Free');
    await press('Back to the short list');
    expect(names()).toContain('Alpha 0');
    await press(/^All models/);
    expect(names()).toHaveLength(14);
    await press('Filters');
    await press('Free');
    await userEvent.keyboard('{Escape}');
    // The first one leads back to the list, the next closes.
    expect(names()).toEqual(['Hoody Free']);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: /Model$|^Model/ }));
    await userEvent.click(await screen.findByRole('button', { name: /^All models/ }));
    expect(screen.getAllByRole('option')).toHaveLength(14);
  });

  it('a model says what it can do', async () => {
    const { dialog } = await mount({ value: 'openai/gpt-5' });
    const side = within(dialog).getByRole('complementary');
    expect(within(side).getByText('Can').nextElementSibling).toHaveTextContent('Thinks, Reads images, Calls tools');
  });
});
