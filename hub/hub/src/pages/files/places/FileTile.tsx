// What a row of the list is, as a picture: a photo shows itself, everything else its kind's sign, both in a tile of one
// size that stands there from the start, so nothing moves when a photo arrives.
import { hostEnv } from '@core';
import { PixelSign } from '@kit';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { displayKind } from '../kind';
import type { Entry } from '../logic';
import { previewKind } from '../ro';
import { KindSign } from './KindSign';
import type { Thumbs } from './thumbs';
import s from './FileTile.module.css';

const cannotWatch = (): boolean => hostEnv().browserPage !== true || typeof IntersectionObserver === 'undefined';

/** `label`: its kind in words, which a screen reader hears before the name. `path`: where it is, or null for one that can't be
 *  opened. `at`: 'large' beside both lines of a list row; 'small' in the name's own line, where the table has columns; 'art' the
 *  picture of an Icons tile, where the kind's sign stands without a plate, as large as the kit draws it. */
export function FileTile({ entry, label, path, thumbs, at }: { entry: Entry; label: string; path: string | null; thumbs: Thumbs | null; at: 'large' | 'small' | 'art' }): ReactNode {
  const kind = displayKind(entry);
  const photo = path !== null && thumbs !== null && kind === 'image' && previewKind(entry.name) === 'image';
  const { size, modified } = entry;
  const key = photo ? `${path}|${size}|${modified}` : '';
  const box = useRef<HTMLSpanElement>(null);
  const [got, setGot] = useState<{ of: string; url: string } | null>(null);
  // Bytes the browser could not draw: the sign stands again.
  const [broken, setBroken] = useState('');
  useEffect(() => {
    if (!photo || broken === key) return undefined;
    let back: (() => void) | null = null;
    const near = () => { back ??= thumbs.ask({ path, size, modified }, (url) => setGot({ of: key, url })); };
    const away = () => { back?.(); back = null; };
    const el = box.current;
    if (!el || cannotWatch()) { near(); return away; }
    const eye = new IntersectionObserver((all) => { if (all.at(-1)?.isIntersecting) near(); else away(); }, { rootMargin: '20% 0%' });
    eye.observe(el);
    return () => { eye.disconnect(); away(); };
  }, [photo, broken, key, thumbs, path, size, modified]);
  const url = !photo || broken === key ? null : got?.of === key ? got.url : thumbs.has({ path, size, modified }) ?? null;
  // A folder is as large as the files beside it.
  const px = at === 'art' ? 48 : at === 'large' ? 24 : 16;
  return (
    <span ref={box} className={at === 'large' ? s.tile : at === 'small' ? s.small : s.art} data-file-tile={at}>
      {url !== null
        ? <img className={s.photo} src={url} alt={label} draggable={false} decoding="async" onError={() => setBroken(key)} />
        : kind === 'folder' ? <span role="img" aria-label={label}><PixelSign name="folder" size={px} /></span>
        : <KindSign kind={kind} label={label} size={px} />}
    </span>
  );
}
