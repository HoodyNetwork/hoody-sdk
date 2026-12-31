// On sample data the computers' colours stand with the Notes sample: the menu, the list and the windows all take them here.
import { fixtureModeActive } from '@core';
import { fixturePageOf } from '../fixtureApiSeam';

export const sampleColour = (name: string): string | undefined => (__HUB_FIXTURES__ && fixtureModeActive() ? fixturePageOf()?.colours?.[name] : undefined);
