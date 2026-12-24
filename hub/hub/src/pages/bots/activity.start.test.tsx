// Vitest: an empty Activity log tells a person what to do next. On the Bot's own page the chat box is right below it, so it
// says to write there; where there is no chat box (a Board tile) it only says that nothing has happened yet.
import { cleanup, render, screen } from '@app/testing';
import { boot } from '@core/test/env';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { LogPage } from './data';
import { ActivityLog } from './parts/ActivityTab';
import strings from './strings.en.json';

const EMPTY: LogPage = { rows: [], live: 'up_to_date', hasOlder: false, archiveRows: 0 };
const props = { page: EMPTY, loading: false, error: false, onRetry: () => undefined, onLoadOlder: () => undefined, loadingOlder: false, olderFailed: false, hideTasks: false, onHideTasks: () => undefined };

beforeEach(() => boot({ realm: 'aaaaaaaaaaaaaaaaaaaaaaa1' }));
afterEach(() => cleanup());

describe('the empty Activity log', () => {
  it('with a chat box: says to write below, with an example', () => {
    render(<ActivityLog {...props} chatBox={{ current: null }} />);
    expect(screen.getByText(strings['activity.start'])).toBeInTheDocument();
    expect(screen.getByText(strings['activity.startBody'])).toBeInTheDocument();
    expect(screen.queryByText(strings['activity.empty'])).toBeNull();
  });

  it('without a chat box: never points at one', () => {
    render(<ActivityLog {...props} />);
    expect(screen.getByText(strings['activity.empty'])).toBeInTheDocument();
    expect(screen.queryByText(strings['activity.start'])).toBeNull();
    expect(screen.queryByText(strings['activity.startBody'])).toBeNull();
  });
});
