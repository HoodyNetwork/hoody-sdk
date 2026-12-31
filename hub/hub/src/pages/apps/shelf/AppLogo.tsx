// An app's own logo, the same on the shelf, in its view and in every row; one of our signs where it has none here. The
// shelf's logos are shapes kept in this repository (logos.json) and drawn as elements; the programs' logos are files
// beside them (../logos), shown as pictures, each loaded only when it is on the page. Nothing comes from another site.
import { PixelSign } from '@kit/PixelSign';
import { createElement, type CSSProperties, type ReactNode } from 'react';
import logos from './logos.json';
import { NO_LOGO, markOf } from './things';
import s from './shelf.module.css';

type Shape = readonly [tag: string, props: Readonly<Record<string, unknown>>, inside?: readonly Shape[]];
const LOGOS = logos as unknown as Readonly<Record<string, Shape>>;
const draw = ([tag, props, inside]: Shape, key: number): ReactNode => createElement(tag, { ...props, key }, inside?.map(draw));
const URLS = import.meta.glob<string>(['../logos/*.svg', '../logos/*.webp'], { eager: true, import: 'default' });

export function AppLogo({ names, size }: { names: readonly (string | undefined)[]; size: number }) {
  const mark = markOf(...names);
  const box = { ['--logo' as string]: `${size}px` } as CSSProperties;
  const kept = mark && 'logo' in mark ? mark.file : undefined;
  const shape = mark && 'logo' in mark ? LOGOS[mark.logo] : undefined;
  // The same drawing in white or turned over on the dark ground: the style makes it (shelf.module.css), no second file.
  const made = kept?.dark === 'white' || kept?.dark === 'invert' ? kept.dark : undefined;
  const twin = made ? undefined : kept?.dark;
  const pic =(name: string, on?: string) => <img src={URLS[`../logos/${name}`]} alt="" width={size} height={size} loading="lazy" decoding="async" draggable={false} data-on={on} />;
  return (
    <span className={s.logo} style={box} data-plate={kept?.plate} data-made={made} aria-hidden="true">
      {mark && 'logo' in mark && kept ? <>{pic(`${mark.logo}.${kept.file}`, twin ? 'light' : undefined)}{twin ? pic(`${mark.logo}.dark.${twin}`, 'dark') : null}</>
        : shape ? draw(shape, 0)
          : <PixelSign name={mark && 'sign' in mark ? mark.sign : NO_LOGO} size={size} />}
    </span>
  );
}
