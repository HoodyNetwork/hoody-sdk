// What a Feed goes on without: a folder that can't be read, a thinking level that does not count. One line at a time, each with its way.
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { feedOf } from './parse';
import { forgetNotices, useNotice } from './parts/notices';
import strings from './parts/notices.strings.en.json';
import { SAMPLE_MODELS, SampleEngine } from './sampleEngine';
import type { Feed } from './types';

const note = { field: 'models.work_effort', asked: 'xhigh', efforts: ['low', 'medium'], message: 'm' };
const feed = (over: Record<string, unknown>): Feed => feedOf({ ...new SampleEngine().create({ name: 'A', goal: 'b', folder: '/work/site', models: SAMPLE_MODELS.auto }), ...over });

const ways = { folder: vi.fn(), level: vi.fn() };
function Line({ of }: { of: Feed }) {
  const n = useNotice(of, ways);
  return n ? <p data-testid="line">{n.text}{n.button}</p> : <p>nothing</p>;
}
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const line = () => screen.queryByTestId('line')?.textContent ?? '';

afterEach(() => { forgetNotices(); vi.clearAllMocks(); });

describe('what a Feed goes on without', () => {
  it('says nothing while all is well', () => {
    render(<Line of={feed({ unread: null, effort_notes: [] })} />);
    expect(screen.getByText('nothing')).toBeTruthy();
  });
  it('names the folder that can not be read, and leads to it', () => {
    render(<Line of={feed({ unread: { folder: true, bots: [] } })} />);
    expect(line()).toContain('/work/site');
    press(strings['folder.do']);
    expect(ways.folder).toHaveBeenCalledOnce();
    expect(ways.level).not.toHaveBeenCalled();
  });
  it('names the level and the model, and leads to the level', () => {
    render(<Line of={feed({ effort_notes: [note] })} />);
    expect(line()).toContain('does not count');
    expect(line()).not.toContain('{{');
    press(strings['level.do']);
    expect(ways.level).toHaveBeenCalledOnce();
  });
  it('leads to another model where this one thinks at no level', () => {
    render(<Line of={feed({ effort_notes: [{ ...note, efforts: [] }] })} />);
    press(strings['level.model']);
    expect(ways.level).toHaveBeenCalledOnce();
  });
  it('says it again when it was mended and is back', () => {
    const bad = feed({ unread: { folder: true, bots: [] } });
    const { rerender } = render(<Line of={bad} />);
    press(strings.ok);
    const { folderUnread: _, ...good } = bad;
    rerender(<Line of={good as Feed} />);
    rerender(<Line of={bad} />);
    expect(line()).toContain('/work/site');
  });
  it('says one at a time, and one that was read not again, until it is about something else', () => {
    const both = { unread: { folder: true, bots: [] }, effort_notes: [note] };
    const first = feed(both);
    const { rerender } = render(<Line of={first} />);
    expect(line()).toContain('/work/site');
    press(strings.ok);
    expect(line()).toContain('does not count');
    press(strings.ok);
    expect(screen.getByText('nothing')).toBeTruthy();
    rerender(<Line of={{ ...first, folder: '/work/other' }} />);
    expect(line()).toContain('/work/other');
  });
});
