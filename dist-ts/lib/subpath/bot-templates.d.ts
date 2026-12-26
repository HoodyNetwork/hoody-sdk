import type { BotTemplate } from '../bot-templates-core.js';
/** What the catalogue says about a template; `slug` is also the name of its file. */
export interface BotTemplateEntry {
    id: string;
    slug: string;
    version: string;
    title: string;
    /** One line: what it does. */
    line: string;
    ask: BotTemplate['ask'];
    [field: string]: unknown;
}
/** All ready-made Bots of this package. */
export declare function listBotTemplates(): BotTemplateEntry[];
/** One ready-made Bot, whole, by its id such as `hoody/site-guard`. */
export declare function botTemplate(id: string): BotTemplate;
