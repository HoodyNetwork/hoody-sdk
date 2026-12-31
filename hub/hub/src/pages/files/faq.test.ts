// Vitest: the Files page's questions. The builder is the one list the page shows: eleven questions in a fixed
// order, each answered from its own strings. The answers that repeat a number or a list the page enforces elsewhere are
// checked against that source (the upload, copy and depth limits; the storage services; the dialog's lines), so a
// change there fails here instead of leaving the answer stale.
import { said } from '@kit/layouts/faq.testing';
import { describe, expect, it } from 'vitest';
import { pageFaq } from './faq';
import { MAX_DEPTH } from './logic';
import { linkFaq } from './places/linkFaq';
import { SEVERAL_FOLDERS_MAX, SEVERAL_MAX } from './several';
import { LIMITS } from './upload';
import mountStrings from './Mount.strings.en.json';
import linkStrings from './link/link.strings.en.json';
import { PROVIDERS } from './storage/providers';
import pcStrings from './pc/pc.strings.en.json';
import placesStrings from './places/strings.en.json';
import storageStrings from './storage/strings.en.json';
import strings from './strings.en.json';

const IDS = ['older', 'deleted', 'sameName', 'who', 'mountDevice', 'pcNeeds', 'pcShare', 'storageConnect', 'storageUploadWait', 'limits', 'full'] as const;
const t = (k: keyof typeof strings) => strings[k] as string;
const GiB = 1024 ** 3;
const thousands = (n: number) => n.toLocaleString('en-US');

describe('files pageFaq', () => {
  const { items, byId } = pageFaq(t as never);

  it('lists the eleven questions in order, each id once, each read from its own strings', () => {
    expect(items.map((i) => i.id)).toEqual([...IDS]);
    for (const i of items) {
      expect(i.q).toBe(strings[`faq.${i.id}.q` as keyof typeof strings]);
      expect(i.a).toBe(strings[`faq.${i.id}.a` as keyof typeof strings]);
    }
  });

  it('byId names the same item objects the list holds', () => {
    for (const id of IDS) expect(byId[id]).toBe(items.find((i) => i.id === id));
  });

  it('every question is a question under a heading, and every answer is short: 45 words at most, no markup but blocks and bold', () => {
    for (const i of items) {
      expect(i.q.endsWith('?')).toBe(true);
      expect(i.group, i.id).toBeTruthy();
      expect(i.a.length, i.id).toBeGreaterThan(40);
      expect(i.a.length, i.id).toBeLessThanOrEqual(330);
      expect(i.a.split(/\s+/).filter((w) => w !== '-').length, i.id).toBeLessThanOrEqual(45);
      expect(i.a).not.toMatch(/<|\{\{/);
    }
  });

  it('the limits answer names the bounds the upload, copy and depth checks use; the search says its own', () => {
    const a = byId.limits.a;
    expect(a).toContain(`${thousands(LIMITS.files)} files`);
    // Binary units, as the bounds are counted (LIMITS / GiB) and as the upload panel says them: "50 GiB", "10 GiB a file".
    expect(a).toContain(`${LIMITS.batchBytes / GiB} GiB`);
    expect(a).toContain(`${LIMITS.fileBytes / GiB} GiB a file`);
    expect(a).toContain(`${SEVERAL_MAX} items, at most ${SEVERAL_FOLDERS_MAX} folders when copying`);
    expect(a).toContain(`${MAX_DEPTH} levels deep`);
    // The search bound stands in the search's own result line, both forms alike.
    for (const k of ['find.count_one', 'find.count_other'] as const) expect(strings[k]).toContain('A search looks at up to 50,000 items');
    // The link limits are the window's own numbers. It says GB, as its free disk beside them; this answer counts in GiB throughout.
    const [, size, hours] = /up to (\d+) GB and take up to (\d+) hours\./.exec(linkStrings['opt.limits'])!;
    expect(a).toContain(`${size} GiB and ${hours} hours`);
  });

  it('a terminal\'s limits answer is the same but for the size of one file (its bound: term/jsx/filePick.term.test.tsx)', () => {
    const term = pageFaq(t as never, true);
    expect(term.items.map((i) => i.id)).toEqual([...IDS]);
    expect(term.byId.limits.a).toBe(byId.limits.a.replace('10 GiB a file', '1 GiB a file'));
    const others = (list: typeof items) => list.filter((i) => i.id !== 'limits');
    expect(others(term.items)).toEqual(others(items));
  });

  it('the storage answer names every hand-made service of the Add storage picker', () => {
    const own = PROVIDERS.filter((p) => !p.label);
    expect(own.length).toBeGreaterThanOrEqual(11);
    for (const p of own) {
      // The picker says "SFTP server", "Microsoft OneDrive", "Windows share (SMB)": the answer keeps the name itself.
      const name = storageStrings[`prov.${p.id}` as keyof typeof storageStrings]
        .replace(/ \(.*\)$/, '').replace(' or compatible', '').replace(/ server$/, '').replace(/^Microsoft /, '');
      expect(byId.storageConnect.a).toContain(name);
    }
    expect(byId.storageConnect.a).toContain(storageStrings.add);
  });

  it('beside the list of places the same answer names the button that is there', () => {
    const beside = pageFaq(t as never, false, true);
    expect(beside.items.map((i) => i.id)).toEqual([...IDS]);
    expect(beside.byId.storageConnect.a).toBe(byId.storageConnect.a.replace(storageStrings.add, placesStrings.add));
    expect(beside.items.filter((i) => i.id !== 'storageConnect')).toEqual(items.filter((i) => i.id !== 'storageConnect'));
  });

  it('an answer that names a place gets the way there; the others, and the list itself, stay as they are', () => {
    const action = { label: pcStrings['tab.pc'], href: '/files?a=atlas.00a1&tab=pc' };
    const linked = linkFaq(items, { pcShare: action });
    expect(linked.find((i) => i.id === 'pcShare')).toEqual({ ...byId.pcShare, action });
    expect(linked.filter((i) => i.id !== 'pcShare')).toEqual(items.filter((i) => i.id !== 'pcShare'));
    expect(items.some((i) => i.action)).toBe(false);
  });

  it('the mount answers keep the per-system limits and that the address gives access', () => {
    expect(mountStrings['mount.davfs']).toContain('sudo apt install davfs2, or sudo dnf install davfs2');
    expect(mountStrings['mount.key']).toContain('anyone with it can open and change these files');
    expect(byId.mountDevice.a).toContain('**Anyone with the address** can open and change these files.');
    expect(byId.mountDevice.a).toContain(pcStrings['tab.pc']);
    expect(byId.mountDevice.a).toContain(pcStrings['way.drive']);
    expect(mountStrings['mount.step.mac']).toContain('read-only');
    expect(said(byId.mountDevice.a)).toContain('Mac: read-only');
    expect(said(byId.mountDevice.a)).toContain('Windows: files up to about 50 MB');
    // A phone needs an app: said in the Mount dialog's phone steps.
    expect(mountStrings['mount.step.phone']).toContain('Use a WebDAV app');
  });

  it('the PC answers name the tab and the rclone floor, and that deleting there deletes on the PC', () => {
    expect(byId.pcShare.a).toContain(pcStrings['tab.pc']);
    expect(pcStrings['need.rclone']).toContain('v1.61.0');
    expect(byId.pcNeeds.a).toContain('rclone 1.61 or newer');
    expect(byId.pcNeeds.a).toContain(`${pcStrings['need.mac']} (Mac)`);
    expect(byId.pcShare.a).toContain('Deleting a file there **deletes it on your PC**, unless the share is read-only.');
    expect(pcStrings['share.deletes']).toContain('Deleting there deletes the files on your PC');
  });

  it('a stopped upload can replace a newer copy, and the answer says so', () => {
    expect(byId.storageUploadWait.a).toContain('**replaces the copy in the storage**, even a newer one');
    expect(said(byId.storageUploadWait.a)).toContain(`press ${storageStrings['pu.deliver']} under ${storageStrings['pu.title']}`);
  });
});
