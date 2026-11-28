// SecretInput's label-line action, its invalid state named by outside text, and `maskKey` (a value the page wrote is
// masked in the same render, without being cleared). Used by the one-file Hub's sign-up.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutEffect, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SecretInput } from './Secret';

afterEach(cleanup);

/** Every commit's input, as the DOM holds it right after the commit (before the browser could paint it). */
function Harness({ onCommit }: { onCommit?: (seen: { value: string; type: string | null }) => void }) {
  const [value, setValue] = useState('typed-by-hand');
  const [key, setKey] = useState(0);
  useLayoutEffect(() => {
    const el = document.querySelector('input');
    if (el) onCommit?.({ value: el.value, type: el.getAttribute('type') });
  });
  return (
    <>
      <SecretInput kind="new-password" label="Password" value={value} onChange={setValue} maskKey={key} />
      <button type="button" onClick={() => { setValue('written-by-page'); setKey((k) => k + 1); }}>write</button>
    </>
  );
}

describe('SecretInput extras', () => {
  it('maskKey: a new key masks a shown value in the same render and keeps the value', async () => {
    const seen: { value: string; type: string | null }[] = [];
    render(<Harness onCommit={(c) => seen.push(c)} />);
    const field = screen.getByLabelText('Password') as HTMLInputElement;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Show/ })); });
    expect(field.type).toBe('text');
    seen.length = 0;
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'write' })); });
    expect(field.value).toBe('written-by-page');
    expect(field.type).toBe('password');
    // No commit drew the written value in clear: every commit that held it had the field masked.
    const written = seen.filter((c) => c.value === 'written-by-page');
    expect(written.length).toBeGreaterThan(0);
    expect(written.every((c) => c.type === 'password')).toBe(true);
    // Show still works afterwards.
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Show/ })); });
    expect(field.type).toBe('text');
  });

  it('isInvalid with aria-describedby: marked invalid, named by the outside text, no error line of its own', () => {
    render(
      <>
        <p id="why">Wrong password.</p>
        <SecretInput label="Password" value="" onChange={vi.fn()} isInvalid aria-describedby="why" description="Hint" />
      </>,
    );
    const field = screen.getByLabelText('Password');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    const ids = field.getAttribute('aria-describedby')?.split(' ') ?? [];
    expect(ids).toContain('why');
    expect(ids.length).toBeGreaterThan(1); // the kit's own description stays
  });

  it('labelAction: on the label line, outside the label, a button of its own', () => {
    const onPress = vi.fn();
    render(<SecretInput label="Password" value="" onChange={vi.fn()} labelAction={<button type="button" onClick={onPress}>Generate</button>} />);
    const label = screen.getByText('Password');
    const action = screen.getByRole('button', { name: 'Generate' });
    expect(label.contains(action)).toBe(false);
    expect(label.parentElement?.contains(action)).toBe(true);
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    fireEvent.click(action);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
