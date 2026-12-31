// The window under the computer in the bar: a computer past the first page of the list is read like any other, and one that cannot be read says so.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GlanceNow } from '../../pages/computers/glance';

const reads = vi.hoisted(() => ({ page: undefined as unknown, all: {} as object, asked: [] as unknown[] }));
vi.mock('@core', async (load) => ({ ...(await load<object>()),
  computersPage: { use: () => ({ data: reads.page }) },
  useComputersAll: (o: { enabled?: boolean }) => { reads.asked.push(o); return o.enabled ? reads.all : { rows: null, loading: true, more: false, refreshing: false }; },
}));
vi.mock('../../pages/computers/data', async (load) => ({ ...(await load<object>()), usePrograms: () => ({ data: undefined }), useUsage: () => ({ data: { cpu: 12 }, isPending: false }) }));
import { useGlance } from '../../pages/computers/glance';
import { Now } from './ComputerPart';

const far = { id: 'far', name: 'far', status: 'running' };
const now = { value: undefined as GlanceNow | null | undefined };
function Probe({ id }: { id: string }) { now.value = useGlance(id); return null; }
afterEach(cleanup);

describe('one computer of many', () => {
  it('is found past the first page', () => {
    reads.page = { rows: [], complete: false };
    reads.all = { rows: [far], loading: false, more: false };
    render(<Probe id="far" />);
    expect(now.value?.usage?.cpu).toBe(12);
    expect(reads.asked.at(-1)).toEqual({ enabled: true, throughId: 'far' });
  });

  it('is still on its way while pages come, and not there once they are all read', () => {
    reads.page = { rows: [], complete: false };
    reads.all = { rows: [], loading: false, more: true };
    render(<Probe id="far" />);
    expect(now.value).toBeUndefined();
    reads.all = { rows: [], loading: false, more: false };
    cleanup();
    render(<Probe id="far" />);
    expect(now.value).toBeNull();
  });

  it('on the first page asks for no other', () => {
    reads.page = { rows: [far], complete: false };
    render(<Probe id="far" />);
    expect(now.value).toBeTruthy();
    expect(reads.asked.at(-1)).toMatchObject({ enabled: false });
  });

  it('that cannot be read says so instead of holding the places of its figures', async () => {
    reads.page = { rows: [], complete: true };
    reads.all = { rows: [], loading: false, more: false };
    render(<Now computer={{ id: 'gone', name: 'gone', state: 'running' } as never} />);
    expect(await screen.findByText('The readings did not arrive.')).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(4);
  });
});
