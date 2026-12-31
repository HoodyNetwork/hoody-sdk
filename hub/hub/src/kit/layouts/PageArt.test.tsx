// Vitest: the drawn object before a page's title (PageArt.tsx). A head shows its page's own without being asked, a head about one
// thing shows what it is given, and to assistive technology and the keyboard there is nothing there.
// Sizes and places need a real browser: headart.spec.ts.
// drawn: which object a head shows comes from the page around it, by a context that only a drawn head reads
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ART_LARGE, ART_LONGEST, artBox } from './artBox';
import { ART, PageArtProvider, type PageArtName } from './PageArt';
import { PageHeader } from './PageHeader';

const art = () => document.querySelector('[data-page-art]');
const inPage = (name: PageArtName | undefined, el: React.ReactNode) => render(<PageArtProvider art={name}>{el}</PageArtProvider>);

describe('PageArt in a page head', () => {
  it('is the page’s own, before the title', () => {
    inPage('plane', <PageHeader title="Email" />);
    expect(art()).toHaveAttribute('data-page-art', 'plane');
    expect(art()!.compareDocumentPosition(screen.getByRole('heading', { level: 1 })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('gives way where the head is about one thing', () => {
    inPage('bot', <PageHeader title="Scout" leading={<i data-testid="face" />} />);
    expect(screen.getByTestId('face')).toBeInTheDocument();
    expect(art()).toBeNull();
  });

  it('leaves no empty place on a page without one', () => {
    const { container } = inPage(undefined, <PageHeader title="Vault" />);
    expect(art()).toBeNull();
    const line = screen.getByRole('heading', { level: 1 }).parentElement!;
    expect(line.previousElementSibling).toBeNull();
    // Only the ruler the head measures with, which takes no place.
    const before = line.parentElement!.previousElementSibling!;
    expect(before).toHaveAttribute('data-head-gap');
    expect(before.previousElementSibling).toBeNull();
    expect(readFileSync(join(__dirname, 'PageHeader.module.css'), 'utf8')).toMatch(/\n\.gap \{\s*position: absolute;/);
    expect(container.querySelector('[style*="--art"]')).toBeNull();
  });

  it('is decoration: the head reads as its title alone, and nothing in it takes the focus', () => {
    inPage('chain', <PageHeader title="Domains" />);
    expect(art()).toHaveAttribute('aria-hidden', 'true');
    expect(art()).toBeEmptyDOMElement();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleName('Domains');
  });
});

describe('the size of an object', () => {
  it('is the same area for every shape, and no side is longer than the head has room for', () => {
    for (const [name, [w, h]] of Object.entries(ART)) {
      const box = artBox(w / h);
      expect(box.w / box.h, name).toBeCloseTo(w / h, 5);
      expect(Math.max(box.w, box.h) * ART_LARGE, name).toBeLessThanOrEqual(72);
      expect(Math.max(box.w, box.h) * 30, `${name} on a phone`).toBeLessThanOrEqual(44);
      if (Math.max(box.w, box.h) < ART_LONGEST - 0.001) expect(box.w * box.h, name).toBeCloseTo(1, 5);
    }
    expect(artBox(4)).toEqual({ w: ART_LONGEST, h: ART_LONGEST / 4 });
  });
});
