// Installing the Hub as an app is the browser's offer: a terminal has none, so nothing is drawn and no section is told.
import type * as Web from './InstallApp';

export const InstallApp: typeof Web.InstallApp = () => <></>;

export const watchInstallSection: typeof Web.watchInstallSection = () => () => {};
