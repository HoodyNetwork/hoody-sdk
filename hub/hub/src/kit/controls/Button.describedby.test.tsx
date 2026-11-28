// Button, LinkButton and IconButton keep the caller's aria-describedby beside their own description:
// a shown disabled reason or an IconButton description adds its id, it never replaces the caller's.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Button, IconButton, LinkButton } from './Button';
import { joinDescribedBy } from './Button.pure';

const ids = (el: HTMLElement) => (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);

describe('aria-describedby keeps the caller’s ids', () => {
  it('Button with a disabled reason', () => {
    render(
      <>
        <span id="own-help">Help</span>
        <Button isDisabled disabledReason="Nothing to save yet." aria-describedby="own-help">Save</Button>
      </>,
    );
    const list = ids(screen.getByRole('button', { name: 'Save' }));
    expect(list).toContain('own-help');
    expect(list).toHaveLength(2);
  });

  it('LinkButton with a disabled reason', () => {
    render(
      <>
        <span id="own-help">Help</span>
        <LinkButton href="/keys" isDisabled disabledReason="Sign in first." aria-describedby="own-help">Open</LinkButton>
      </>,
    );
    const list = ids(screen.getByText('Open').closest('[aria-describedby]') as HTMLElement);
    expect(list).toContain('own-help');
    expect(list).toHaveLength(2);
  });

  it('IconButton with a description', () => {
    render(
      <>
        <span id="own-help">Help</span>
        <IconButton icon="trash" label="Delete" description="Deletes the key." aria-describedby="own-help" />
      </>,
    );
    const el = screen.getByRole('button', { name: 'Delete' });
    const list = ids(el);
    expect(list).toContain('own-help');
    expect(list).toHaveLength(2);
    const own = list.find((x) => x !== 'own-help') as string;
    expect(document.getElementById(own)?.textContent).toBe('Deletes the key.');
  });

  it('joinDescribedBy keeps each id once and is undefined for none', () => {
    expect(joinDescribedBy('a b', undefined, 'b', 'c')).toBe('a b c');
    expect(joinDescribedBy(undefined, '', null)).toBeUndefined();
  });
});
