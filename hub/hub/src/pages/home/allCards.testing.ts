// For terminal tests (renderPage's afterBoot): a person who has every card on their first page, where some start put away
// (parts/terminalCards.ts). core is read after the boot, as the other afterBoot helpers do.
export const showEveryCard = async (): Promise<void> => {
  const { accountPref } = await import('../../core/prefs');
  const { cryptReady } = await import('../../core/cryptStore');
  const { parsePrefs } = await import('./logic');
  const shown = ['home:actions', 'home:realms', 'home:keys', 'billing:billing', 'notifications:notifications', 'mail:mail'];
  // While the account's saved choices still open, a change is refused.
  await cryptReady();
  const pref = accountPref('hub_home_v1', parsePrefs);
  if (!pref.set({ ...pref.get(), shown })) throw new Error('showEveryCard: the cards were not stored');
};
