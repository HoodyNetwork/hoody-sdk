// Draw the Hub mark on the maintenance screen.
import { useId } from 'react';
import { BRAND_MARK_PATH } from '@kit/data/BrandMark';
import s from './Maintenance.module.css';

/** The original mark on a registration line, with its upper corner lifted out of its seat. */
export function MaintenanceArt() {
  const rest = useId();
  return (
    <svg className={s.art} viewBox="0 0 320 96" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={rest}>
          <path d="M0 0h32v32h32v32H0z" />
        </clipPath>
      </defs>
      <g fill="none" stroke="var(--hx-rule)">
        <path d="M0 48.5h114m92 0h114M.5 45v7m319-7v7" />
        <path d="M119.5 25v-16h16m65 63v16h-16m-49 0h-16V72" />
      </g>
      <g transform="translate(128 16)">
        <path d="M32 .5h31.5V32" fill="none" stroke="var(--hx-rule)" />
        <path d={BRAND_MARK_PATH} fillRule="evenodd" fill="var(--hx-ink)" clipPath={`url(#${rest})`} />
        {/* The lifted corner is a piece of the mark: --hx-mark-lit, ink on the light ground and the accent on the dark
            one (never a yellow or white mark on a near-white ground). */}
        <rect x="40" y="-8" width="32" height="32" fill="var(--hx-mark-lit)" />
      </g>
    </svg>
  );
}
