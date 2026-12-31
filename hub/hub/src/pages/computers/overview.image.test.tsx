// Vitest: the fact "Image" of a computer (its place Settings, and the terminal's Overview): the Linux mark and "Linux", whatever the
// image is; the tip quotes the name as Hoody stores it. Not known = "—" with a tip saying so, never a blank.
import { definePage } from '@kit';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { findOpenedPlace } from './opened.testing';
import page from './page';
import { ImageFact } from './parts/Overview';
import strings from './strings.en.json';

const T = 30000;
const LINUX = strings['create.imageFixed'];

async function mount(node: ReactNode): Promise<HTMLElement> {
  const Harness = () => <div data-testid="cell">{node}</div>;
  const p = definePage({ id: 'computers', path: '/computers', title: 'title', description: 'harness', nav: { group: 'main', order: 20, icon: 'computer', label: 'nav' }, layout: 'list-detail', load: async () => ({ default: Harness }), status: 'preview', sensitive: false, strings });
  await renderPage(p, { path: '/computers' });
  return screen.findByTestId('cell', {}, { timeout: T });
}
const tipOf = (raw: string) => strings['fact.imageTip'].replace('{{raw}}', raw);

describe('the fact Image', () => {
  it.each(['debian/13', 'my-golden-image'])('%s reads "Linux" with its mark, and the tip quotes the stored name', async (image) => {
    const cell = await mount(<ImageFact image={image} />);
    expect(within(cell).getByText(LINUX)).toBeInTheDocument();
    expect(cell.textContent).not.toContain(image);
    expect(cell.querySelector('svg path')).not.toBeNull();
    await userEvent.click(within(cell).getByRole('button'));
    expect(await screen.findByText(tipOf(image), undefined, { timeout: T })).toBeInTheDocument();
  }, 60000);

  it('an opened computer shows it in Settings, never "—"', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=settings' });
    const place = await findOpenedPlace({ timeout: T });
    const fact = (await within(place).findByText(strings['fact.image'], { selector: 'li span' }, { timeout: T })).nextElementSibling;
    expect(fact).toHaveTextContent(LINUX);
  }, 60000);

  it('no image reads "—" with a tip saying it is not known, never a blank', async () => {
    const cell = await mount(<ImageFact image={undefined} />);
    expect(cell.textContent?.trim()).toBe('—');
    expect(cell.querySelector('svg path')).toBeNull();
    await userEvent.click(within(cell).getByRole('button'));
    expect(await screen.findByText(strings['fact.imageUnknown'], undefined, { timeout: T })).toBeInTheDocument();
  }, 60000);

  it('a long custom name is cut in the tip so the tip stays within the kit bound', async () => {
    const cell = await mount(<ImageFact image={'x'.repeat(400)} />);
    await userEvent.click(within(cell).getByRole('button'));
    const tip = await screen.findByText(new RegExp(`^${tipOf('')}x+…$`), undefined, { timeout: T });
    expect(tip.textContent!.length).toBeLessThanOrEqual(200);
  }, 60000);
});
