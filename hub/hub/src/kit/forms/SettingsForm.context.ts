import { createContext, useContext } from 'react';

/** `form`: the rows stand in a SettingsForm. `fold`: in its folded group, whose frame they share. */
export type SettingsFormPlace = 'form' | 'fold' | null;

export const SettingsFormContext = createContext<SettingsFormPlace>(null);

export const useSettingsForm = (): SettingsFormPlace => useContext(SettingsFormContext);
