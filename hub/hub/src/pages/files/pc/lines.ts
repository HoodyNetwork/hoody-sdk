// The commands and calls of "Use from your PC", as text: what is shown (the computer's id and address masked) and what Copy gives
// (whole). One place for the web's guide (PcGuide.tsx) and the terminal's panel (PcPanel.tsx).
import { maskAddress } from '@core';
import { maskId, type useStrings } from '@kit';
import type { FilesComputer } from '../data';
import { mountFolderName, mountPathOk, partsOf } from '../logic';
import type strings from './pc.strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
/** A captioned line: shown, and copied whole where that differs. */
export interface PcLine { caption: string; code: string; copy?: string }

/** A shell word: as is when it needs no quoting, else in single quotes. */
export const sh = (w: string): string => (/^[A-Za-z0-9_./:@%+=,-]+$/.test(w) ? w : `'${w.replace(/'/g, `'\\''`)}'`);

/** The ways to use a computer's files from a PC, in the order the choice shows them. The first is the default: it
 *  leaves the URL clean. */
export const WAYS = ['folder', 'drive', 'share', 'code'] as const;
export type Way = (typeof WAYS)[number];
/** The way the URL names; the first when it names none or one that does not exist. */
export const wayOf = (v: string | undefined): Way => WAYS.find((w) => w === v) ?? WAYS[0];

/** Every way to get the hoody command (the SDK's README, "Ways to use Hoody"). */
export const CLI_INSTALL = {
  unix: 'curl -fsSL https://install.hoody.com | sh',
  windows: 'irm https://install.hoody.com/install.ps1 | iex',
  npm: 'npm install -g hoody-sdk',
} as const;
/** Without installing: this stands where a line says hoody. */
export const NPX = 'npx hoody-sdk';
/** The package in a project (the SDK's README, "Install the package"). */
export const SDK_INSTALL = { npm: 'npm install hoody-sdk', bun: 'bun add hoody-sdk' } as const;
/** The SDK's mount takes the files address (kitUrl). */
export const SDK_IMPORT = "import { mount } from 'hoody-sdk/mount';";
export const sdkOf = (u: string): string => `await mount({ kitUrl: '${u}', localPath: './hoody' });`;

/** The CLI by the files address: its folder on the PC and its mount line. */
const ADDRESS_DIR = './hoody';
const byAddress = (u: string): string => `hoody mount ${u} ${ADDRESS_DIR}`;

/** The mount lines of one computer: the session's own first (read-only when it cannot change files), then the open folder alone or
 *  read-only, unmount, and every other variant. The PC folder stays under ~/hoody/ (logic mountFolderName), and a path that is not
 *  one the page opens, or holds a ' or a control character, gets no folder-only line (logic mountPathOk). */
export function mountLinesOf(t: T, c: Pick<FilesComputer, 'id' | 'name'>, path: string, canChange: boolean, address: string) {
  const id = c.id, m = maskId(c.id);
  const tail = c.id.slice(-4);
  const dir = `~/hoody/${sh(mountFolderName(c.name, tail))}`;
  const leaf = mountPathOk(path) ? partsOf(path).at(-1) : undefined;
  const both = (caption: string, rest: string, at = ''): PcLine => ({ caption, code: `hoody mount ${m}${at} ${rest}`, copy: `hoody mount ${id}${at} ${rest}` });
  const readOnly = both(t('mount.readOnly'), `${dir} --read-only`);
  const folderDir = leaf ? `~/hoody/${sh(mountFolderName(leaf, tail))}` : '';
  // The folder-only mount has its own PC folder: its unmount lines name it (the whole computer's would not find it).
  const folderOff: PcLine[] = leaf && folderDir !== dir ? [
    { caption: t('mount.unmountFolder', { folder: leaf }), code: `hoody unmount ${folderDir}` },
    { caption: t('mount.forceFolder', { folder: leaf }), code: `hoody unmount ${folderDir} --force` },
  ] : [];
  const whole = both(t('mount.whole'), dir);
  const folder = leaf ? both(t('mount.folder', { folder: leaf }), folderDir, `:${sh(path)}`) : undefined;
  const stop: PcLine = { caption: t('mount.unmount'), code: `hoody unmount ${dir}` };
  const first = canChange ? whole : readOnly;
  const second = canChange ? folder ?? readOnly : whole;
  const more: PcLine[] = [
    ...[readOnly, whole, ...(folder ? [folder] : [])].filter((l) => l !== first && l !== second),
    both(t('mount.background'), `${dir} --background`),
    { caption: t('mount.list'), code: 'hoody mount --list' },
    { caption: t('mount.force'), code: `hoody unmount ${dir} --force` },
    ...folderOff,
    // By the files address: no sign-in, the address is the key; masked on screen, copied whole.
    ...(address ? [
      { caption: t('address.mount'), code: byAddress(maskAddress(address)), copy: byAddress(address) },
      { caption: t('address.unmount'), code: `hoody unmount ${ADDRESS_DIR}` },
    ] : []),
  ];
  return { dir, first, second, stop, more, quoted: [first, second, stop, ...more].some((l) => (l.copy ?? l.code).includes(`'\\''`)) };
}

/** The share lines: the session's own first (read-only when it cannot change files). */
export function shareLinesOf(t: T, c: Pick<FilesComputer, 'id'>, canChange: boolean) {
  const line = (caption: string, rest: string): PcLine => ({ caption, code: `hoody -c ${maskId(c.id)} share ${rest}`, copy: `hoody -c ${c.id} share ${rest}` });
  const start = line(t('share.start'), '~/Projects/site');
  const readOnly = line(t('share.readOnly'), '~/Projects/site --read-only');
  return {
    first: canChange ? start : readOnly,
    second: canChange ? readOnly : start,
    list: { caption: t('share.list'), code: 'hoody share list' } satisfies PcLine,
    stop: { caption: t('share.stop'), code: 'hoody share stop site' } satisfies PcLine,
  };
}
