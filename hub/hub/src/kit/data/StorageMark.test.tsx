import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StorageMark } from './StorageMark';

const mark = (kind: string) => render(<StorageMark kind={kind} size={32} />).container.querySelector('svg')!;

describe('StorageMark', () => {
  it.each(['drive', 'dropbox', 'onedrive', 'mega', 's3:AWS', 'box'])('draws the own mark of %s', (kind) => {
    const svg = mark(kind);
    expect(svg.getAttribute('data-storage-mark')).toBe(kind);
    expect(svg.getAttribute('width')).toBe('32');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
  });

  it('uses one mark for a service under two values', () => {
    expect(mark('s3:Mega').getAttribute('data-storage-mark')).toBe('mega');
  });

  it.each(['sftp', 'webdav', 's3:Other', 'constructor'])('draws our pixel drive for %s', (kind) => {
    const svg = mark(kind);
    expect(svg.hasAttribute('data-storage-mark')).toBe(false);
    expect(svg.getAttribute('width')).toBe('32');
    expect(svg.querySelectorAll('path').length).toBeGreaterThan(1);
  });
});
