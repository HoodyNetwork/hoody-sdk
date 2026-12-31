// Vitest: a computer's or a server's cores, by the hardware they are on. Shared hardware (a
// free slice, a paid slice of a shared host) counts vCPUs: "2 vCPU"; a whole machine counts its own dedicated cores:
// "16 dedicated cores". A kind the row does not say keeps the plain "cores", never a guess.
import { describe, expect, it } from 'vitest';
import { interpolate } from '@kit';
import { cleanup, render, screen, within } from '@app/testing';
import { serverOptions } from './create-logic';
import { computers } from './fixtures';
import { coresText, cpuKind, serverCpuKind, sizeParts, sizeText, specsText } from './logic';
import { ComputerCard } from './parts/ComputerCard';
import { ServerPicker } from './parts/create/Where';
import strings from './strings.en.json';
import type { Server } from './types';

const t = (k: string, v?: Record<string, unknown>) => {
  const plural = ['size.cores', 'card.cores', 'srv.cpu', 'size.dedicated', 'card.dedicated', 'server.specs', 'server.specsDedicated'].includes(k);
  const key = plural ? `${k}_${v?.count === 1 ? 'one' : 'other'}` : k;
  return interpolate((strings as Record<string, string>)[key] ?? k, v as never);
};
const srv = (over: Partial<Server>): Server => ({ id: 's', name: 'node', displayName: 'Swift Otter', place: '', cpu: 8, ram: 32, disk: null, free: false, days: null, status: 'active', cap: null, ...over }) as Server;
const desc = (over: Partial<Server>) => serverOptions([srv(over)], { t: t as never, computers: undefined, inRealm: true, market: false })[0]?.description;

describe('cores by hardware', () => {
  it('three kinds: shared counts vCPUs, a whole machine dedicated cores, a kind not known plain cores', () => {
    expect(['free', 'slice', 'subserver'].map((k) => cpuKind(k as never))).toEqual(['shared', 'shared', 'shared']);
    expect([cpuKind('metal'), cpuKind(null), cpuKind(undefined)]).toEqual(['dedicated', 'unknown', 'unknown']);
    expect(serverCpuKind({ free: true, kind: null })).toBe('shared');
    expect(serverCpuKind({ free: false, kind: 'subserver' })).toBe('shared');
    expect(serverCpuKind({ free: false, kind: 'metal' })).toBe('dedicated');
    expect(serverCpuKind({ free: false, kind: null })).toBe('unknown');
  });

  it('in words: "4 vCPU" shared, "8 dedicated cores" on a whole machine, "8 cores" or "1 core" when not known', () => {
    expect(coresText(4, 'shared', t as never)).toBe('4\u00a0vCPU');
    expect(coresText(8, 'dedicated', t as never)).toBe('8\u00a0dedicated cores');
    expect(coresText(1, 'dedicated', t as never)).toBe('1\u00a0dedicated core');
    expect(coresText(8, 'unknown', t as never)).toBe('8\u00a0cores');
    expect(coresText(1, 'unknown', t as never)).toBe('1\u00a0core');
    expect(sizeText({ cores: 2, ramGb: 4, kind: 'shared' }, t as never)).toBe('2\u00a0vCPU · 4\u00a0GB RAM');
    expect(sizeText({ cores: 16, ramGb: 64, kind: 'dedicated' }, t as never)).toBe('16\u00a0dedicated cores · 64\u00a0GB RAM');
    expect(sizeText({ cores: 16, ramGb: 64 }, t as never)).toBe('16\u00a0cores · 64\u00a0GB RAM');
    expect(specsText(1, '4 GB', 'unknown', t as never)).toBe('1\u00a0core, 4\u00a0GB RAM');
    expect(specsText(1, '4 GB', 'dedicated', t as never)).toBe('1\u00a0dedicated core, 4\u00a0GB RAM');
  });

  it("a computer's size follows its server: a slice says vCPU, a whole machine dedicated cores, no kind plain cores", () => {
    const on = (server: string) => computers.find((c) => c.server_name === server) as (typeof computers)[number];
    expect(sizeParts(on('fra-7')).kind).toBe('shared');
    expect(sizeParts(on('ash-3')).kind).toBe('shared');
    expect(sizeParts(on('n12')).kind).toBe('dedicated');
    expect(sizeParts({ ...on('n12'), server: { ...on('n12').server, is_free: undefined, paid_subserver: undefined } as never }).kind).toBe('unknown');
  });

  it('the new-computer server picker: vCPU on a shared server, dedicated cores on a whole machine, cores when not known', () => {
    expect(desc({ kind: 'subserver' })).toBe('8\u00a0vCPU, 32\u00a0GB RAM');
    expect(desc({ free: true, kind: 'free' })).toBe('8\u00a0vCPU, 32\u00a0GB RAM');
    expect(desc({ kind: 'subserver', ram: null })).toBe('8\u00a0vCPU');
    expect(desc({ kind: 'metal' })).toBe('8\u00a0dedicated cores, 32\u00a0GB RAM');
    expect(desc({ kind: 'metal', ram: null })).toBe('8\u00a0dedicated cores');
    expect(desc({ kind: null })).toBe('8\u00a0cores, 32\u00a0GB RAM');
    expect(desc({ kind: null, cpu: 1 })).toBe('1\u00a0core, 32\u00a0GB RAM');
  });
});

describe('cores by hardware, as drawn', () => {
  const base = { projects: undefined, realms: undefined, caps: 'all' as const, current: false, op: undefined, onAction: () => {}, check: null, menu: null, usage: undefined, showUsage: false };
  const unitOf = (computer: (typeof computers)[number]) => {
    cleanup();
    render(<ComputerCard {...base} computer={computer} />);
    const card = screen.getByRole('article', { name: computer.name });
    // The first tile is the cores one (its number, then its unit); the memory tile follows.
    const tile = within(card).getAllByText((_, e) => e?.tagName === 'B' && /^\d+$/.test(e.textContent ?? ''))[0]?.parentElement;
    return { text: tile?.textContent ?? '', span: tile?.querySelector('span') ?? null };
  };
  const unit = (name: string) => unitOf(computers.find((c) => c.name === name)!);

  it('a computer card: vCPU on the paid slice, dedicated cores on the bare-metal server, plain cores when not known', () => {
    expect(unit('borealis').text).toBe('2vCPU');
    expect(unit('atlas').text).toBe('4dedicated cores');
    const atlas = computers.find((c) => c.name === 'atlas')!;
    expect(unitOf({ ...atlas, server: { ...atlas.server, is_free: undefined, paid_subserver: undefined } as never }).text).toBe('4cores');
  });

  it('the vCPU unit keeps its own case; the other units take the label style', () => {
    expect(unit('borealis').span?.className).toMatch(/asWritten/);
    expect(unit('atlas').span?.className ?? '').not.toMatch(/asWritten/);
  });
});

describe('Get a computer: the size in each server row', () => {
  const serverRow = (over: Partial<Server>) => {
    cleanup();
    const server = srv({ cpu: 16, ram: 64, ...over });
    render(<ServerPicker servers={[server]} value={server.id} onChange={() => {}} inRealm />);
    // The picked server, with its size said under the closed field.
    return document.body;
  };

  it('a whole machine: dedicated cores, shared only by the user\'s own computers', () => {
    const p = serverRow({ kind: 'metal' });
    expect(p).toHaveTextContent('16');
    expect(p).toHaveTextContent(strings['card.dedicated_other']);
    expect(p).toHaveTextContent('64 GB');
  });

  it('a slice of a shared host keeps vCPU; a kind not known keeps plain cores', () => {
    const slice = serverRow({ kind: 'subserver' });
    expect(slice).toHaveTextContent('16');
    expect(slice).toHaveTextContent(strings['card.vcpu']);
    expect(slice).toHaveTextContent('64 GB');

    const unknown = serverRow({ kind: null });
    expect(unknown).toHaveTextContent('16');
    expect(unknown).toHaveTextContent(strings['card.cores_other']);
    expect(unknown).toHaveTextContent('64 GB');
  });
});
