// The shapes the chat app samples are made of, as types only: the samples load nothing of the page.
import type { Channel, ChannelKind, ChannelSetup } from '../../data';
import type { SettingsView } from '../../chatSettings';

export type { Channel, ChannelKind, ChannelSetup };
export type SettingsViewOf = (own?: Record<string, unknown>, home?: string | null) => SettingsView;
