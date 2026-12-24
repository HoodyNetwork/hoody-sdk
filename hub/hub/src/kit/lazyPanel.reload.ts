// What lazyPanel asks of the browser when a panel's code did not arrive.

/** Whether a reload of the page can help: the browser does not know itself offline. */
export const canReload = (): boolean => navigator.onLine !== false;

export const reloadPage = (): void => window.location.reload();
