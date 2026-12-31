// The look of the New script steps in the browser; a terminal keeps the kit's own.
import { hostEnv } from '@core';
import f from './Flow.module.css';

export const WEB = hostEnv().browserPage === true;
/** A list of facts without a frame: names left, values at one straight edge. */
export const SHEET = WEB ? ({ layout: 'spec', className: f.facts } as const) : {};
