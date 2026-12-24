import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useComputerChoice } from './computerChoice';

it('stays the same function between renders, so rows made from it are kept', () => {
  const { result, rerender } = renderHook(useComputerChoice);
  const first = result.current;
  rerender();
  expect(result.current).toBe(first);
});

it('uses only presentation fields for place and preserves the caller’s target', () => {
  const { result } = renderHook(useComputerChoice);
  const row = { name: 'design', id: 'computer', server_name: 'node-den-1', server_label: 'paid-2e0a34ab83ef451127a91b0c',
    server: { city: 'Denver', paid_subserver: true, display_name: 'Bright Lynx' } };
  expect(result.current(row, { id: 'target' })).toMatchObject({ id: 'target', place: 'Denver · Bright Lynx' });
  expect(result.current({ ...row, server: { ...row.server, display_name: row.server_label } })).toMatchObject({ id: 'computer', place: 'Paid · Denver' });
});
