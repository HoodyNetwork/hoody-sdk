// A picker's read failure shows the rejection's mapped words and Details, not the title alone.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { errorSentence, infoOf } from '../states/ErrorDetails';
import stateStrings from '../states/strings.en.json';
import { PickerPanel } from './PickerPanel';

const REJECTION = { kind: 'failed', code: 'unavailable', status: 503, retryAfter: null, details: {} };

describe('PickerPanel: a read failure carries its rejection', () => {
  it('the mapped sentence after the title, and a Details button', () => {
    render(<PickerPanel label="Realms" items={undefined} mode="single" value={[]} onChange={() => undefined} status={{ error: REJECTION, onRetry: () => undefined }} />);
    expect(screen.getByRole('alert')).toHaveTextContent(errorSentence(infoOf(REJECTION)));
    expect(screen.getByRole('button', { name: stateStrings['err.details'] })).toBeInTheDocument();
  });
});
