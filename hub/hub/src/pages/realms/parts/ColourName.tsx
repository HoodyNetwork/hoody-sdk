// A realm colour as the summary shows it: its swatch and its name, never one without the other. Its own part because the
// terminal (ColourName.term.tsx) draws the swatch from the shell's realm hex.
import { ComputerMark, Row, useDocumentTheme } from '@kit';
import type { RealmColor } from '@core';
import { hexOf } from './realmHex';

export function ColourName({ color, label }: { color: RealmColor; label: string }) {
  // Read again when the theme changes: its tokens are the swatch's colour.
  useDocumentTheme();
  return (
    <Row gap={2} align="center" justify="end">
      <ComputerMark color={hexOf(color)} />
      {label}
    </Row>
  );
}
