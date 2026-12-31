// One computer, chosen: the Hub's own dropdown on the web page; a terminal keeps its picker.
import { ComputerPicker, type ComputerPickerProps } from '@kit';
import { hostEnv } from '@core';
import { ComputerPick } from '../../../kit/pick';

/** The country of a computer's place (a two-letter code), when its row says it: the dropdown draws the flag. */
export function countryOf(row: unknown): { country?: string } {
  const country = (row as { server?: { country?: unknown } | null } | null)?.server?.country;
  return typeof country === 'string' && country !== '' ? { country } : {};
}

export function ComputerChoice(props: ComputerPickerProps) {
  return hostEnv().browserPage === true ? <ComputerPick {...props} /> : <ComputerPicker {...props} />;
}
