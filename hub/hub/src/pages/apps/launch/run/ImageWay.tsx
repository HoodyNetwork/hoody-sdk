// "Run a program", Docker image: what the computer's own search answers with (images already on it, and those of a registry
// its owner switched on). Two parts, both drawn inside Programs' form (../../../programs/runwin/docker), which holds the image's
// name and starts one that is kept running:
//   - ImageFound: the images there that fit what is typed; a press writes one into the field.
//   - ImageTerminal: the rest of the form for one opened in a terminal, gone when it stops. It opens only an image the search
//     found, because the launcher opens what the computer resolves and a computer as it comes looks in no registry.
import type { Target } from '@core';
import { useStrings } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { useFind } from '../../data';
import { FIND_MIN, findView, type Item } from '../../logic';
import { FIND_DEBOUNCE_MS } from '../FindPane';
import { itemKey } from '../pick';
import { AppForm, Quiet, type WayProps } from './AppWay';
import { RunRows } from './parts';
import strings from './strings.en.json';

const SHOWN = 5;

/** "redis:7": the computer finds images by name, and only that version is meant. Another one is never offered in its place.
 *  The list has no version on an image that is the latest. */
const split = (image: string): { name: string; tag: string | undefined } => {
  const [, name, tag] = /^(\S+):([A-Za-z0-9_][A-Za-z0-9._-]*)$/.exec(image) ?? [];
  return name === undefined ? { name: image, tag: undefined } : { name, tag: tag === 'latest' ? undefined : tag };
};
const refOf = (i: Item): string => (i.version && i.version !== 'latest' ? `${i.name}:${i.version}` : i.name);

function useImages(image: string, target: Target | null) {
  const typed = image.trim();
  const [asked, setAsked] = useState(typed);
  useEffect(() => {
    const id = setTimeout(() => setAsked(typed), FIND_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [typed]);
  const { name, tag } = split(asked);
  const { find } = useFind(name, target);
  const list = useMemo(
    () => (find?.oci ? findView(name, [], { oci: find.oci }, { all: true }).list.filter((i) => tag === undefined || i.version === tag) : []),
    [find, name, tag],
  );
  const long = typed.length >= FIND_MIN;
  const looking = long && (asked !== typed || !find?.oci || find.oci.state === 'searching' || find.oci.warming);
  return { list: looking || !long ? [] : list, long, looking, failed: long && !looking && find?.oci?.state === 'failed' };
}

export function ImageFound({ image, target, onPick }: { image: string; target: Target | null; onPick: (image: string) => void }) {
  const t = useStrings(strings);
  const { list } = useImages(image, target);
  const more = list.filter((i) => refOf(i) !== image.trim()).slice(0, SHOWN);
  if (!more.length) return null;
  return (
    <RunRows label={t('run.image.which')} items={more.map((i) => ({ id: itemKey(i), name: refOf(i), line: i.description || i.version }))}
      onPick={(id) => { const i = more.find((x) => itemKey(x) === id); if (i) onPick(refOf(i)); }} />
  );
}

export function ImageTerminal({ image, a, target, computer, block, onFoot, press }: Omit<WayProps, 'computerField'> & { image: string }) {
  const t = useStrings(strings);
  const { list, long, looking, failed } = useImages(image, target);
  const { name, tag } = split(image.trim());
  const item = list.find((i) => i.name === name && (tag !== undefined || !i.version || i.version === 'latest'));
  if (item) return <AppForm key={`${itemKey(item)}|${a.cid ?? ''}`} a={a} item={item} target={target} image computerField={null} computer={computer} block={block} onFoot={onFoot} press={press} />;
  const note = !image.trim() ? null
    : !long || (!looking && !failed) ? t('run.image.nothing', { name: image.trim(), computer })
    : t(looking ? 'run.image.looking' : 'run.image.failed', { computer });
  return <Quiet onFoot={onFoot} foot={{ label: t('run.open'), icon: 'play', line: block ?? note ?? t('run.image.none'), mark: 'info', missing: !block && !image.trim() }} />;
}
