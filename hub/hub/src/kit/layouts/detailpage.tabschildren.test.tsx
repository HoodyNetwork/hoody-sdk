// A DetailPage with tabs takes no children: it shows only its tabs' content, so children would never be seen (a
// drawer or dialog given that way never opened). The type refuses them; tsc runs this file, and a passed child fails it.
import { describe, expect, it } from 'vitest';
import type { DetailPageProps } from './Layouts';

const tabs = [{ id: 'a', label: 'A', content: null }];

describe('DetailPage tabs and children', () => {
  it('tabs with children is refused by the type; either alone is fine', () => {
    // @ts-expect-error a tabbed page takes no children
    const both: DetailPageProps = { header: { title: 'x' }, tabs, children: 'hidden' };
    const tabbed: DetailPageProps = { header: { title: 'x' }, tabs };
    const plain: DetailPageProps = { header: { title: 'x' }, children: 'body' };
    const maybe: DetailPageProps = { header: { title: 'x' }, tabs: Math.random() > 2 ? tabs : undefined };
    expect([both, tabbed, plain, maybe].length).toBe(4);
  });
});
