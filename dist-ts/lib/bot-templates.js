/**
 * Ready-made Bots on the client: `box.agent.bots.createFromTemplate()`, `templateStatus()` and
 * `removeFromTemplate()`. The work is done in bot-templates-core.ts, which takes its calls handed in;
 * this file hands in the client's. Browser-safe (no Node imports). Maintained in lib/, not generated.
 *
 * The templates themselves are not part of the library: `hoody-sdk/bot-templates` reads them.
 */
import { BotsService } from '../generated/agent/bots.service.js';
import { botTemplateStatus, createBotFromTemplate, removeBotFromTemplate, } from './bot-templates-core.js';
import { ownerOf } from './service-owner.js';
const withSignal = ({ signal }) => (signal ? { signal } : {});
const ofBot = (o) => ({ ...withSignal(o), ...(o.realm !== undefined ? { agentRealm: o.realm } : {}) });
function callsOf(bots, label) {
    const box = ownerOf(bots, label);
    return {
        run: (command, o) => box.terminal.run(command, { timeout: 60, ...withSignal(o) }),
        writeFile: (path, text, o) => box.files.upload(path, text, withSignal(o)),
        getBot: async (id, o) => (await bots.get(id, ofBot(o))).data,
        // An agent from before Bots could rest does not send the number.
        restingBots: async (o) => (await bots.list({ limit: 1, cache: false, ...ofBot(o) })).data.suspended_count ?? 0,
        createBot: async (bot, o) => (await bots.create(bot, ofBot(o))).data,
        updateBot: (id, changes, expectUid, o) => bots.update(id, changes, { expect_uid: expectUid, ...ofBot(o) }),
        deleteBot: (id, expectUid, o) => bots.delete(id, { expect_uid: expectUid, ...ofBot(o) }),
        getEntry: async (user, id) => (await box.cron.entries.get(user, id)).data,
        deleteEntry: (user, id, o) => box.cron.entries.delete(user, id, withSignal(o)),
        sendMessage: (id, text, key, o) => box.agent.bots.messages.send(id, { text }, { idempotencyKey: key, ...ofBot(o) }),
    };
}
const PATCHED = Symbol.for('hoody.bot-templates.patched');
/** Install the three calls on the generated Bots service. Runs once when this module loads; calling it again does nothing. */
export function patchBotTemplateExtensions() {
    const proto = BotsService.prototype;
    if (proto[PATCHED])
        return;
    proto[PATCHED] = true;
    proto.createFromTemplate = async function (template, options) {
        return createBotFromTemplate(callsOf(this, 'agent.bots.createFromTemplate'), template, options);
    };
    proto.templateStatus = async function (id, options) {
        return botTemplateStatus(callsOf(this, 'agent.bots.templateStatus'), id, options);
    };
    proto.removeFromTemplate = async function (id, options) {
        return removeBotFromTemplate(callsOf(this, 'agent.bots.removeFromTemplate'), id, options);
    };
}
patchBotTemplateExtensions();
