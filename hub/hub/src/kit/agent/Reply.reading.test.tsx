// Vitest: Prose's reading presentation (presentation="reply" | "sent", the Bot chat on the web). The words, the headings
// and the table's region are the shared presentation's; only the look classes and the number columns differ. Without it
// (the AI tab, the Ask dock) the shared presentation keeps its own look classes. The CSS is pinned in
// pages/bots/activity.rhythm.test.ts.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Prose } from './Reply';
import { numericColumns } from './Reply.pure';
import { parseMd, type MdBlock } from './md';
import strings from './Conversation.strings.en.json';
import cs from './Conversation.module.css';

const TABLE = '| Folder | Files | Note |\n| --- | --- | --- |\n| /usr | 218,346 | system |\n| /home | 12% | |\n| /opt | -3.5 | v2 |';
const tableOf = (md: string) => parseMd(md).find((b): b is Extract<MdBlock, { k: 'table' }> => b.k === 'table')!;

describe('numericColumns: a column of plain numbers only', () => {
  it('grouped, signed, decimal and percent numbers are numbers; words, units and versions are not; empty cells do not count', () => {
    expect(numericColumns(tableOf(TABLE))).toEqual([false, true, false]);
    expect(numericColumns(tableOf('| a | b |\n| --- | --- |\n| 28 MB | 1.2.3 |'))).toEqual([false, false]);
    expect(numericColumns(tableOf('| a | b |\n| --- | --- |\n| 1 | |\n| 2 | |'))).toEqual([true, false]);
    expect(numericColumns(tableOf('| a |\n| --- |\n| 1,23 |'))).toEqual([false]);
  });
});

describe('Prose presentation', () => {
  it('absent: the shared presentation, no reading class and no number column', () => {
    const { container } = render(<Prose text={TABLE} />);
    const prose = container.firstElementChild as HTMLElement;
    expect(prose.classList.contains(cs.prose as string)).toBe(true);
    expect(prose.classList.contains(cs.proseReading as string)).toBe(false);
    expect(container.querySelectorAll(`.${cs.num}`)).toHaveLength(0);
  });

  it('reply: the reading class, number columns at the end edge, the same region and words', () => {
    const { container } = render(<Prose text={TABLE} presentation="reply" />);
    const prose = container.firstElementChild as HTMLElement;
    expect(prose.classList.contains(cs.proseReading as string)).toBe(true);
    expect(prose.classList.contains(cs.proseSent as string)).toBe(false);
    const region = screen.getByRole('region', { name: strings['agent.table'] });
    expect(region.querySelectorAll('th[scope="col"]')).toHaveLength(3);
    const files = [...container.querySelectorAll('tr')].map((tr) => tr.children[1] as HTMLElement);
    expect(files.every((c) => c.classList.contains(cs.num as string))).toBe(true);
    const folders = [...container.querySelectorAll('tr')].map((tr) => tr.children[0] as HTMLElement);
    expect(folders.some((c) => c.classList.contains(cs.num as string))).toBe(false);
    expect(container.textContent).toContain('218,346');
  });

  it('sent: the person\'s plate on top of the reading presentation', () => {
    const { container } = render(<Prose text="approve" presentation="sent" />);
    const prose = container.firstElementChild as HTMLElement;
    expect(prose.classList.contains(cs.proseReading as string)).toBe(true);
    expect(prose.classList.contains(cs.proseSent as string)).toBe(true);
    expect(prose.textContent).toBe('approve');
  });

  it('sets its words\' own direction on its box in every presentation (the host\'s row keeps the interface\'s); only a presentation names itself', () => {
    for (const presentation of ['reply', 'sent'] as const) {
      const { container, unmount } = render(<Prose text="هل يمكنك إعادة تشغيل الخادم؟" presentation={presentation} />);
      expect((container.firstElementChild as HTMLElement).getAttribute('dir')).toBe('auto');
      expect((container.firstElementChild as HTMLElement).getAttribute('data-presentation')).toBe(presentation);
      unmount();
    }
    const { container } = render(<Prose text="plain" />);
    expect((container.firstElementChild as HTMLElement).getAttribute('dir')).toBe('auto');
    expect((container.firstElementChild as HTMLElement).hasAttribute('data-presentation')).toBe(false);
  });

  it('headings keep their level and classes in every presentation', () => {
    render(<Prose text={'## Two\n\n### Three\n\nbody'} presentation="reply" />);
    const hs = screen.getAllByRole('heading');
    expect(hs.map((h) => h.getAttribute('aria-level'))).toEqual(['2', '3']);
    expect(hs[1]!.classList.contains(cs.h3 as string)).toBe(true);
  });
});
