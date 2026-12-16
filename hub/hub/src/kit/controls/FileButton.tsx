// A button that opens the browser's file picker. The picker is a visually hidden file input the button
// clicks (not display:none, so a programmatic click opens it in every browser). The chosen files go to `onFiles`;
// the input is cleared after every pick so the same file can be chosen again, and an empty pick calls nothing.
// No drop zone: a drop on a table is the DataTable's.
import { type Ref, useRef } from 'react';
import type { IconName } from '../icons';
import { Button, IconButton, type ButtonLook } from './Button';
import s from './FileButton.module.css';

export interface FileButtonProps {
  /** The button's text (a resolved string). */
  label: string;
  /** Called with the picked files, never with an empty list. */
  onFiles: (files: File[]) => void;
  /** The input's `accept` (a list of types or extensions), as given. */
  accept?: string;
  /** Several files at once (default one). */
  multiple?: boolean;
  /** The leading icon. With one, the button shows it and no end glyph. */
  icon?: IconName;
  /** Choose the visual treatment. */
  variant?: 'primary' | 'secondary' | 'ghost';
  /** Choose the component size for the available space. */
  size?: 'sm' | 'md';
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
  /** Why it cannot be used now (only read with `isDisabled`): Button's `disabledReason`. */
  disabledReason?: string;
  /** A busy pulse in place of the icon; no picker opens. */
  busy?: boolean;
  /** The button element (React 19 ref prop). */
  ref?: Ref<HTMLButtonElement>;
  /** Lines that describe the button (a Band attached to it, kit/states/Band.tsx `attach`). */
  'aria-describedby'?: string;
  /** Icon only (a narrow bar): the kit IconButton with `label` as its name and tooltip. Needs `icon`; without one the
   *  labelled button stays. */
  compact?: boolean;
  /** A name for the hidden file input (it stays out of the accessibility tree; tests and automation can reach it by
   *  this label, as "Files to upload"). */
  inputLabel?: string;
}

/** Open the file chooser and report the selected files. */
export function FileButton({ label, onFiles, accept, multiple = false, icon, variant = 'secondary', size = 'md', isDisabled = false, disabledReason, busy, ref, 'aria-describedby': describedBy, compact, inputLabel }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  const open = () => input.current?.click();
  return (
    <>
      {/* Its own icon names it (a paperclip, an upload tray), so the end glyph is left out; with no icon the glyph stays. */}
      {compact && icon ? (
        <IconButton ref={ref} icon={icon} label={label} variant={variant} size={size} isDisabled={isDisabled} disabledReason={disabledReason} busy={busy} onPress={open} aria-describedby={describedBy} />
      ) : (
        <Button ref={ref} {...({ variant, chip: icon ? false : undefined } as ButtonLook)} size={size} icon={icon} isDisabled={isDisabled} disabledReason={disabledReason} busy={busy} onPress={open} aria-describedby={describedBy}>
          {label}
        </Button>
      )}
      <input
        ref={input}
        className={s.input}
        type="file"
        accept={accept}
        multiple={multiple}
        tabIndex={-1}
        aria-hidden="true"
        aria-label={inputLabel}
        disabled={isDisabled || busy}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}
