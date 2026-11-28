// chooseLanguage in the terminal: the terminal Hub is in English only, so there is nothing to change and no page to
// reload. Its language menu lists the other languages as coming soon and never calls this with one of them.
import type * as Web from './chooseLanguage';

export const languageChangeReloads: typeof Web.languageChangeReloads = () => false;

export const languageChangeSignsOut: typeof Web.languageChangeSignsOut = () => false;

export const addressWithLanguage: typeof Web.addressWithLanguage = (href) => href;

export const chooseLanguage: typeof Web.chooseLanguage = () => undefined;
