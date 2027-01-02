import { type Phones } from './phones.js';
type Env = Readonly<Record<string, string | undefined>>;
/** The phones of the adb server on this machine, which is started if none runs. */
export declare function adbPhones(env?: Env): Phones;
export {};
