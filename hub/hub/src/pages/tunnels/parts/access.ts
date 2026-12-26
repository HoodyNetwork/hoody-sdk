// The two ways to change who can open a web address, as the kit's actions: this computer's access settings, then Keys.
// The open address (Detail) and the end of Connect a device (Setup) show the same two under the same sentence.
import type { ActionSpec, Translate } from '@kit';
import type strings from '../strings.en.json';

/** The access links the page has, in order; none for a page that has neither. */
export function accessActions(t: Translate<typeof strings>, access?: (() => void) | undefined, keys?: (() => void) | undefined): ActionSpec[] {
  return [
    ...(access ? [{ id: 'access', label: t('access.settings'), onPress: access }] : []),
    ...(keys ? [{ id: 'keys', label: t('access.keys'), onPress: keys }] : []),
  ];
}
