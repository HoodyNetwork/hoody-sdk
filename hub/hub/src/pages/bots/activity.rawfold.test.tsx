// Vitest: a runtime row's raw line sits in the kit fold. "Advanced details" is a button that says whether it is open,
// and pressing it shows the line; there is no bare details element on the row any more.
import { render, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it } from 'vitest';
import type { LogRow } from './data';
import { LogItem } from './parts/ActivityTab';
import strings from './strings.en.json';

const row: LogRow = { seq: 1, kind: 'error', text: 'The model refused', at: '2026-11-06T10:00:00Z', raw: '[error] refused at step 3', delegateTitle: null, sessionId: null, sender: null } as never;

// English log text inside an Arabic page showed its full stop at the wrong end. The log's own text finds its direction; the
// Hub's words keep the interface's (an Arabic sentence may start with a Latin name).
describe('the direction of a runtime row\'s text', () => {
  const textOf = (r: LogRow) => render(<ol><LogItem row={r} reading /></ol>).container.querySelector('.runtimeText');

  it('the log\'s own text finds its own direction', () => {
    const text = textOf({ ...row, kind: 'note', text: 'Task "Read deploy log" started on atlas.', raw: null } as never);
    // A bdi (its direction is its own), not dir="auto" on the block: that also moved a short line off the row's start edge.
    expect(text?.querySelector('bdi')).toHaveTextContent('Task "Read deploy log" started on atlas.');
    expect(text).not.toHaveAttribute('dir');
  });

  it('the Hub\'s own words keep the interface\'s direction', () => {
    const text = textOf({ ...row, kind: 'compaction', text: 'compacted', raw: null } as never);
    expect(text).toHaveTextContent(strings['log.compaction']);
    expect(text?.querySelector('bdi')).toBeNull();
  });
});

describe('the raw line of a runtime row', () => {
  it('is behind a fold button, closed until pressed', async () => {
    const { container } = render(<ol><LogItem row={row} /></ol>);
    expect(container.querySelector('details, summary')).toBeNull();
    const fold = screen.getByRole('button', { name: strings['ui.advanced'] });
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(fold);
    await waitFor(() => expect(fold).toHaveAttribute('aria-expanded', 'true'));
    const raw = screen.getByText('[error] refused at step 3');
    expect(raw).toBeVisible();
    expect(raw.tagName, 'its direction is its own, as the row\'s text').toBe('BDI');
  });

  // The fold's touch centring (kit Disclosure `centred`) is the Bot chat's reading look only: the Board tile and the archive
  // draw the same rows without `reading` and keep the kit's default fold.
  it('is centred in its press only in the reading presentation (never the Board tile or the archive)', () => {
    const plain = render(<ol><LogItem row={row} /></ol>);
    expect(plain.container.querySelector('.rowFoldCentred'), 'the tile and the archive: the kit default').toBeNull();
    expect(plain.container.querySelector('.rowFold')).not.toBeNull();
    plain.unmount();
    const read = render(<ol><LogItem row={row} reading /></ol>);
    expect(read.container.querySelector('.rowFoldCentred'), 'the Activity tab on the web').not.toBeNull();
  });
});
