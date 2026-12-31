// The page reads nothing of its own: the shell hands it the pages, the device keeps the pins.
import { defineFixtures } from '@core';

export default defineFixtures({ default: 'ready', states: { ready: [] } });
