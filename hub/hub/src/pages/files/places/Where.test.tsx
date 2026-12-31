// The place line of the Files windows: a drive or shared folder by its name, the home folder and the disk by their path alone.
// drawn: the drive's name and its logo stand in the drawn line, taken from the places the page around it knows
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FilesComputer } from '../data';
import { PlaceRoots, type PlaceRoot } from './frame';
import { Where } from './Where';

const C = { id: 'c-atlas', name: 'atlas' } as FilesComputer;
const at = (key: string, path: string, name: string, more: Partial<PlaceRoot> = {}): PlaceRoot => ({ key, computer: C.id, path, name, ...more });
// A home folder outside /home, and a share that lies in /home: neither is told by its path.
const ROOTS = [at('top', '/', 'atlas disk'), at('home', '/workspace', 'Home folder'), at('m:1', '/srv/media', 'Photos', { service: 'mega' }), at('s:1', '/home/shared', 'Team files')];
const line = (folder: string, roots = ROOTS) => {
  render(<PlaceRoots value={roots}><Where c={C} folder={folder} /></PlaceRoots>);
  return within(screen.getByRole('group', { name: 'Where' }));
};

describe('Where', () => {
  it('names a drive, with its logo, for its first folder and for one deep in it', () => {
    const l = line('/srv/media/2026/summer');
    expect(l.getByText('Photos')).toBeInTheDocument();
    expect(l.getByText('Photos').parentElement!.querySelector('[data-storage-mark]')).not.toBeNull();
    expect(l.getByTitle('/srv/media/2026/summer')).toBeInTheDocument();
  });
  it('names a shared folder that lies in /home', () => {
    expect(line('/home/shared').getByText('Team files')).toBeInTheDocument();
  });
  it('says the home folder and the disk by their path alone, wherever home is', () => {
    const l = line('/workspace/site');
    expect(l.queryByText('Home folder')).toBeNull();
    expect(l.getByTitle('/workspace/site')).toBeInTheDocument();
  });
  it('says the whole path where no place is known', () => {
    expect(line('/srv/media', []).getByTitle('/srv/media')).toBeInTheDocument();
  });
});
