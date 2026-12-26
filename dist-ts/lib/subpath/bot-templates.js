/**
 * Subpath entry for `hoody-sdk/bot-templates`: the ready-made Bots this package carries, for
 * `box.agent.bots.createFromTemplate()`.
 *
 *     import { botTemplate } from 'hoody-sdk/bot-templates';
 *     await box.agent.bots.createFromTemplate(botTemplate('hoody/site-guard'), { id: 'my-guard', answers: { address: 'example.com' } });
 *
 * It reads JSON files from the package's folder bot-templates/, so it needs a file system (Node, Bun,
 * Deno). For a browser, let your server send the result of botTemplate(id) as JSON, not the package's
 * file: that one is not whole. The main entries never import this file.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { wholeBotTemplate } from '../bot-template-whole.js';
/** From lib/subpath/ in the sources, from dist-ts/lib/subpath/ in the package. */
const PLACES = ['../../bot-templates/', '../../../bot-templates/'];
function read(name) {
    const place = PLACES.map((p) => new URL(p, import.meta.url)).find((u) => existsSync(new URL('catalogue.json', u)));
    if (!place)
        throw new Error('The folder bot-templates/ of the package hoody-sdk is missing.');
    return JSON.parse(readFileSync(fileURLToPath(new URL(name, place)), 'utf8'));
}
/** All ready-made Bots of this package. */
export function listBotTemplates() {
    return read('catalogue.json').templates;
}
/** One ready-made Bot, whole, by its id such as `hoody/site-guard`. */
export function botTemplate(id) {
    const all = listBotTemplates();
    const entry = all.find((t) => t.id === id);
    if (!entry)
        throw new RangeError(`There is no ready-made Bot ${JSON.stringify(id)}. There are: ${all.map((t) => t.id).join(', ')}.`);
    return wholeBotTemplate(read(`${entry.slug}.json`), read('shared.json'));
}
