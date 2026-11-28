// IpAllowlistField: a lookup that answers after the field unmounted lands nowhere: the parent's
// change callback is never called for it.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { IpDetails } from '../data/IpInfo';
import { IpAllowlistField } from './IpAllowlistField';
import strings from './IpAllowlistField.strings.en.json';

const V4: IpDetails = { ip: '203.0.113.7', version: 4, country: 'PT', city: 'Lisbon' };

describe('kit IpAllowlistField: a late read after unmount', () => {
  it('does not call the parent once the field is gone', async () => {
    let answer: (d: IpDetails | null) => void = () => {};
    const readIp = () => new Promise<IpDetails | null>((r) => { answer = r; });
    const onChange = vi.fn();
    const { unmount } = render(<IpAllowlistField label="From addresses" description="One address or range a line." value="" onChange={onChange} readIp={readIp} locked={false} />);
    await userEvent.click(screen.getByRole('button', { name: strings['ipf.add'] }));
    unmount();
    await act(async () => {
      answer(V4);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});
