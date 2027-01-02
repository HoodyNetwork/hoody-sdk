/**
 * Ready-made Bots, the core: make one from a template, tell how far it is, take it back. Every call
 * to the computer is handed in (BotTemplateCalls), and this file imports nothing, so that a caller
 * without the SDK's client can carry it as it stands. lib/bot-templates.ts builds the calls from the
 * client. Browser-safe. Maintained in lib/, not generated.
 *
 * A template is a Bot's texts plus the programs it works with. Making one means: the programs go
 * into the Bot's folder on its computer, then the Bot is created, then both are read back.
 *
 * One id per try. The caller chooses the Bot's id, and a repeated call with it finishes what is
 * missing instead of making a second Bot. What this module made is written down in a record in
 * the folder (RECORD), so that a repeat knows its own work from somebody else's Bot or folder,
 * and so that taking back removes exactly what was made. One gap: the Bot's realm is known only
 * from that record. Cut off before the creation was answered, or with the record deleted or another
 * folder passed, and the agent switched to another realm before the repeat, a second Bot is made there.
 *
 * The Bot's watch (its timer) is NOT made here: the Bot's helper sets it up after the first
 * message, because the person approves its schedule entry there. botTemplateStatus() says how far it is.
 */
/** A refusal of these three calls. Nothing is left behind when making a Bot rejects with one. */
export class BotTemplateError extends Error {
    code;
    field;
    constructor(code, message, field) {
        super(message);
        this.code = code;
        this.field = field;
        this.name = 'BotTemplateError';
    }
}
/** The agent knows a message key for at least 24 hours: for so long a message may be sent again. */
const KEY_KEPT_MS = 23 * 3_600_000;
const RECORD = '.hoody-template.json';
/** The record of a call that is just claiming the folder, for a moment: `.hoody-template.json.4711`. A pattern for grep. */
const CLAIMING = '^\\.hoody-template\\.json\\.[0-9]*$';
const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const FILE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,99}$/;
const FOLDER = /^(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*){2,}$/;
const ENTRY_ID = /^[A-Za-z0-9_-]{1,64}$/;
const TEXT_MAX = 4000;
const ANSWER_MAX = 500;
const NOT_GIVEN = '(not given)';
const shellQuote = (arg) => (/^[A-Za-z0-9_\-./=:@%+,]+$/.test(arg) ? arg : `'${arg.replace(/'/g, "'\\''")}'`);
function abortReason(signal) {
    return signal.reason ?? Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
}
function pause(ms, signal) {
    return new Promise((resolve) => {
        if (signal?.aborted)
            return resolve();
        const done = () => {
            clearTimeout(timer);
            signal?.removeEventListener('abort', done);
            resolve();
        };
        const timer = setTimeout(done, ms);
        signal?.addEventListener('abort', done, { once: true });
    });
}
const failed = (e) => {
    if (e === null || typeof e !== 'object' || typeof e.status !== 'number')
        return null;
    const { status, code, retryAfterMs } = e;
    return { status, ...(typeof code === 'string' ? { code } : {}), ...(typeof retryAfterMs === 'number' ? { retryAfterMs } : {}) };
};
const statusOf = (e) => failed(e)?.status;
const REFUSED_HERE = new Set(['ABORTED', 'REQUEST_REFUSED', 'PARSE_ERROR', 'RESPONSE_TOO_LARGE']);
const PASSING = new Set([408, 425, 429, 500, 502, 503, 504]);
/** Worth another try: a computer or kit that is starting, a file another operation holds, or a connection that was lost. */
function passing(e) {
    const f = failed(e);
    if (!f)
        return false;
    if (f.status === 0)
        return !REFUSED_HERE.has(f.code ?? '');
    return PASSING.has(f.status) || (f.status === 409 && (f.code === 'FILE_PATH_BUSY' || f.code === 'PATH_BUSY'));
}
/** How a step ended that failed: with a no, or without an answer that says so. */
function ending(e) {
    const f = failed(e);
    if (e instanceof BotTemplateError)
        return { state: 'refused', code: e.code };
    return f && f.status >= 400 && f.status < 500 && f.status !== 408 ? { state: 'refused', code: f.code ?? `HTTP_${f.status}` } : { state: 'unknown', ...(f?.code ? { code: f.code } : {}) };
}
/** Calls that may be repeated, for as long as the computer needs to answer. Every call made through it is safe to send twice. */
class Steady {
    signal;
    until;
    constructor(waitMs, signal) {
        this.signal = signal;
        this.until = Date.now() + waitMs;
    }
    async call(send) {
        for (let wait = 500;; wait = Math.min(wait * 2, 5_000)) {
            if (this.signal?.aborted)
                throw abortReason(this.signal);
            try {
                return await send();
            }
            catch (e) {
                if (this.signal?.aborted)
                    throw abortReason(this.signal);
                const next = Math.max(wait, failed(e)?.retryAfterMs ?? 0);
                if (!passing(e) || Date.now() + next > this.until)
                    throw e;
                await pause(next, this.signal);
            }
        }
    }
}
async function sha256(text) {
    // A browser has it on https pages and localhost only.
    const subtle = globalThis.crypto?.subtle;
    if (subtle === undefined)
        throw new Error('Ready-made Bots need Web Crypto: open this page over https.');
    const sum = await subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(sum), (b) => b.toString(16).padStart(2, '0')).join('');
}
/** The agent keeps both texts without the spaces and empty lines at their ends. */
const textsSum = (b) => sha256(`${b.role.trim()}\n\n${b.instructions.trim()}`);
/** Whether this is the Bot the record tells of. */
async function isMine(b, r) {
    if (!r)
        return false;
    if ((r.former !== undefined && r.former === b.uid) || r.uid === b.uid)
        return true;
    const texts = await textsSum(b);
    return (r.uid === undefined && r.texts === texts) || r.anew?.texts === texts;
}
/** Of a record that holds two, the one that counts: the new one once its Bot is there. */
async function recordFor(b, r) {
    if (!r?.anew)
        return r;
    const { anew, ...old } = r;
    return b !== null && b.uid !== old.uid && anew.texts === await textsSum(b) ? anew : old;
}
const sameTry = (a, b) => a.template === b.template && a.version === b.version && a.bot === b.bot && a.texts === b.texts;
const messageStateOf = (r) => (r?.sent ? 'sent' : r?.startedAt !== undefined ? 'unknown' : 'not_sent');
const fill = (text, values) => text.replace(/\{\{(\w+)\}\}/g, (whole, key) => (Object.prototype.hasOwnProperty.call(values, key) ? values[key] : whole));
/** The answers, checked against the questions; a question without an answer says so in the first message. */
function answersFor(t, given) {
    for (const key of Object.keys(given)) {
        if (!t.ask.some((q) => q.id === key))
            throw new BotTemplateError('ANSWER_UNKNOWN', `${t.template} has no question "${key}". It asks: ${t.ask.map((q) => q.id).join(', ') || 'nothing'}.`, key);
    }
    const out = {};
    for (const q of t.ask) {
        const raw = Object.prototype.hasOwnProperty.call(given, q.id) ? given[q.id] : undefined;
        if (raw !== undefined && typeof raw !== 'string')
            throw new BotTemplateError('ANSWER_INVALID', `The answer to "${q.text}" must be text.`, q.id);
        const a = (raw ?? '').trim();
        if (a === '') {
            if (q.required)
                throw new BotTemplateError('ANSWER_MISSING', `The question "${q.text}" needs an answer.`, q.id);
            out[q.id] = NOT_GIVEN;
            continue;
        }
        // One line of the message: a line break could make an answer look like a message of its own.
        if (a.length > ANSWER_MAX || /[\p{Cc}\u2028\u2029]/u.test(a))
            throw new BotTemplateError('ANSWER_INVALID', `The answer to "${q.text}" must be one line of at most ${ANSWER_MAX} characters.`, q.id);
        if (q.type === 'url' && !isWebAddress(a))
            throw new BotTemplateError('ANSWER_INVALID', `The answer to "${q.text}" must be a web address, such as https://example.com.`, q.id);
        // The Bot's helper puts the address into a shell command in double quotes, where these four mean something.
        if (q.type === 'url' && /[$`"\\]/.test(a))
            throw new BotTemplateError('ANSWER_INVALID', `The answer to "${q.text}" has a character that must be written percent-encoded in a web address: $ is %24, \` is %60, " is %22 and \\ is %5C.`, q.id);
        out[q.id] = a;
    }
    return out;
}
/** With or without https:// in front, as people write it. */
function isWebAddress(a) {
    try {
        const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(a) ? a : `https://${a}`);
        return (u.protocol === 'https:' || u.protocol === 'http:') && /\S/.test(u.hostname) && !/\s/.test(a);
    }
    catch {
        return false;
    }
}
function checkTemplate(t) {
    if (t === null || typeof t !== 'object' || typeof t.template !== 'string' || t.files === null || typeof t.files !== 'object' || !Array.isArray(t.ask))
        throw new BotTemplateError('TEMPLATE_UNKNOWN', 'This is not a whole template.');
    for (const [f, text] of Object.entries(t.files)) {
        if (!FILE_NAME.test(f))
            throw new BotTemplateError('TEMPLATE_UNKNOWN', `${t.template} names a file that is not a plain file name.`);
        // The package's own JSON file only names the texts that several templates share.
        if (typeof text !== 'string')
            throw new BotTemplateError('TEMPLATE_UNKNOWN', `${t.template} is not whole: the text of its file ${f} is not in it. Pass the result of botTemplate(id) from hoody-sdk/bot-templates, not a JSON file of the package.`);
    }
}
/** The three calls' common ground: one Bot id on one computer. */
class Place {
    calls;
    id;
    folder;
    steady;
    /** The realm the Bot was made in, from the record. */
    realm;
    constructor(calls, id, folder, steady) {
        this.calls = calls;
        this.id = id;
        this.folder = folder;
        this.steady = steady;
        if (typeof id !== 'string' || !ID.test(id))
            throw new BotTemplateError('BAD_ID', 'The id of a Bot has 1 to 64 small letters, digits, - or _, and starts with a letter or digit.', 'id');
        if (folder !== undefined && !FOLDER.test(folder))
            throw new BotTemplateError('BAD_FOLDER', 'The folder must be an absolute path such as /home/user/bots/my-bot, of letters, digits, dots, - and _.', 'folder');
    }
    get context() {
        const { signal } = this.steady;
        return { ...(signal ? { signal } : {}), ...(this.realm !== undefined ? { realm: this.realm } : {}) };
    }
    /** Runs a command that may run twice. */
    async run(command) {
        const r = await this.steady.call(() => this.calls.run(command, this.context));
        if (r.exitCode !== 0)
            throw new BotTemplateError('COMPUTER_REFUSED', `The computer could not do this: ${(r.stderr || r.stdout).trim().slice(0, 400) || `exit code ${String(r.exitCode)}`}`);
        return r.stdout;
    }
    get shellFolder() {
        return this.folder === undefined ? `"$HOME"/bots/${this.id}` : shellQuote(this.folder);
    }
    /** `files`: the names to sum beside those in the record. The person's own files are not read: they can be large. */
    async look(files = [], programs = [], withWatch = false) {
        const out = await this.run([
            `f=${this.shellFolder}`,
            `printf 'folder=%s\\nuser=%s\\n' "$f" "$(id -un)"`,
            ...programs.map((p) => `command -v ${shellQuote(p)} >/dev/null 2>&1 && printf 'program=%s\\n' ${shellQuote(p)}`),
            '[ -d "$f" ] || { [ ! -e "$f" ] || echo used=yes; exit 0; }',
            `[ -z "$(ls -A "$f" | grep -v '${CLAIMING}')" ] || echo used=yes`,
            'cd "$f" || exit 1',
            `[ ! -f ${RECORD} ] || printf 'record=%s\\n' "$(base64 <${RECORD} | tr -d '\\n')"`,
            // The record's names are the keys that have a sum. Only plain names fit the pattern, so none leads out of the folder.
            `{ printf '%s\\n' ${files.map(shellQuote).join(' ')}; grep -o '"[A-Za-z0-9_][A-Za-z0-9._-]*": *"[0-9a-f]\\{64\\}"' ${RECORD} 2>/dev/null | cut -d'"' -f2; } | sort -u | while IFS= read -r n; do [ ! -f "$n" ] || printf 'sum=%s %s\\n' "$(sha256sum <"$n" | cut -c1-64)" "$n"; done`,
            ...(withWatch ? [
                `[ ! -f state/timer.json ] || printf 'timer=%s\\n' "$(base64 <state/timer.json | tr -d '\\n')"`,
                `[ ! -f timers.ts ] || bun timers.ts show 2>/dev/null | sed 's/^/show:/'`,
            ] : []),
            'exit 0',
        ].join('\n'));
        const lines = out.split('\n');
        const all = (key) => lines.filter((l) => l.startsWith(key)).map((l) => l.slice(key.length));
        const folder = all('folder=')[0] ?? '';
        // The home folder comes from the computer: the same rule for it as for a folder the caller names.
        if (!FOLDER.test(folder))
            throw new BotTemplateError('BAD_FOLDER', `The Bot cannot live in ${folder || 'a folder without a name'}. Pass folder.`, 'folder');
        const sums = {};
        for (const l of all('sum='))
            sums[l.slice(65)] = l.slice(0, 64);
        const t = decoded(all('timer=')[0]);
        const timer = t && typeof t.dir === 'string' && t.dir !== '' ? { dir: t.dir, entries: textsOf(t.entries) } : null;
        const show = all('show:');
        return {
            folder, user: all('user=')[0] ?? '', used: all('used=').length > 0, record: recordOf(decoded(all('record=')[0])), sums, programs: new Set(all('program=')), timer,
            watch: !timer ? 'none' : show.some((l) => l.startsWith('ended=')) ? 'ended' : show.includes('ready=yes') ? 'running' : 'waits_for_approval',
        };
    }
    async getBot() {
        try {
            return await this.steady.call(() => this.calls.getBot(this.id, this.context));
        }
        catch (e) {
            if (statusOf(e) === 404)
                return null;
            throw e;
        }
    }
    /**
     * Whether a Bot that is not found may only rest: some do, or the agent's account does not serve the
     * Bot's realm now. Only the removal asks this; when a Bot is made, the agent's answer to the
     * creation tells it for sure. (Listing the Bots makes the agent's own default Bot when there is none.)
     */
    async mayRest() {
        try {
            return await this.steady.call(() => this.calls.restingBots(this.context)) > 0;
        }
        catch (e) {
            if (statusOf(e) === 404 && this.realm !== undefined)
                return true;
            throw e;
        }
    }
    resting(removing = false) {
        return new BotTemplateError('BOT_RESTING', removing
            ? `The Bot ${this.id} is not found, and it may only be resting: the agent on this computer hides some Bots because it is signed out, or signed in with another account. Nothing was changed. Sign the agent in with the Bot's account, then make the same call again. If the Bot was deleted, pass gone: true to take back the rest.`
            : `A Bot with the id ${this.id} is resting: the agent on this computer is signed out, or signed in with another account. Nothing was changed. Sign the agent in with the Bot's account, then make the same call again, or take another id.`, 'id');
    }
    async deleteBot(uid) {
        try {
            await this.steady.call(() => this.calls.deleteBot(this.id, uid, this.context));
        }
        catch (e) {
            if (statusOf(e) !== 404)
                throw e;
        }
    }
    async put(folder, name, text) {
        await this.steady.call(() => this.calls.writeFile(`${folder}/${name}`, text, this.context));
    }
    putRecord(folder, r) {
        return this.put(folder, RECORD, recordText(r));
    }
    /**
     * Puts the first record into a folder, in one step: of two calls for one folder one gets it.
     * Answers the record that is there then, which is another call's when that was quicker.
     */
    async claim(folder, r) {
        const bytes = new TextEncoder().encode(recordText(r));
        const b64 = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
        const out = await this.run([
            `mkdir -p -- ${shellQuote(folder)} && cd ${shellQuote(folder)} || exit 1`,
            // look() does not count a file of this name: whoever looks meanwhile sees the folder empty, or with its record.
            `t=${RECORD}.$$`,
            `printf %s '${b64}' | base64 -d >"$t" || exit 1`,
            `ln "$t" ${RECORD} 2>/dev/null`,
            'rm -f -- "$t"',
            `[ -f ${RECORD} ] || { echo 'the folder does not take files' >&2; exit 1; }`,
            `base64 <${RECORD} | tr -d '\\n'`,
        ].join('\n'));
        return recordOf(decoded(out.trim()));
    }
    /** Undoes a first try: removes the files it put there and its record, when that is still its own. */
    async takeBack(folder, mine) {
        const now = await this.look();
        if (!now.record || !sameTry(now.record, mine))
            return;
        const names = Object.keys(mine.next ?? {}).filter((n) => now.sums[n] === mine.next?.[n]);
        await this.run([
            `cd ${shellQuote(folder)} || exit 0`,
            ...(names.length > 0 ? [`rm -f -- ${names.map(shellQuote).join(' ')}`] : []),
            `rm -f -- ${RECORD}`, `cd / && rmdir -- ${shellQuote(folder)} 2>/dev/null`,
            'exit 0',
        ].join('\n'));
    }
    /** Ends the watch with the Bot's own program for it. False when that program is not there any more, or fails twice. */
    async stopWatch(folder) {
        const stop = async () => (await this.run(`cd ${shellQuote(folder)} || exit 1\n[ ! -f timers.ts ] || { bun timers.ts stop >&2 && echo stopped=yes; }`)).includes('stopped=yes');
        for (let last = false;; last = true) {
            try {
                return await stop();
            }
            catch (e) {
                if (!(e instanceof BotTemplateError))
                    throw e;
                // Busy at this moment, or broken. Its schedule entry is gone, so what stays does not run any more.
                if (last)
                    return false;
                await pause(1_000, this.steady.signal);
            }
        }
    }
    /** Ends the watch that `seen` tells of: its schedule entries first, because once it is stopped nothing knows their ids any more. */
    async endWatch(seen) {
        const removed = [];
        const kept = [];
        if (!seen.timer)
            return { removed, kept };
        const { dir, entries } = seen.timer;
        for (const entry of Object.values(entries)) {
            if (!ENTRY_ID.test(entry))
                continue;
            try {
                const e = await this.steady.call(() => this.calls.getEntry(seen.user, entry, this.context));
                // The id was written down by the Bot's helper: only an entry that runs this Bot's own programs is one of its own.
                if (!e.command.includes(`${dir}/`) && !e.command.includes(`${seen.folder}/`)) {
                    kept.push(`schedule entry ${entry}`);
                    continue;
                }
                await this.steady.call(() => this.calls.deleteEntry(seen.user, entry, this.context));
                removed.push(`schedule entry ${entry}`);
            }
            catch (e) {
                if (statusOf(e) !== 404)
                    throw e;
            }
        }
        (await this.stopWatch(seen.folder) ? removed : kept).push('watch');
        return { removed, kept };
    }
    /** What timers.ts knows of a watch that it could not stop. Without its entries it does not run, but it would keep a new Bot from setting up its own. */
    async forgetWatch(folder) {
        await this.run(`rm -f -- ${shellQuote(`${folder}/state/timer.json`)}`);
    }
    /** Removes the files whose sums are still those of the record, and the folder when nothing else is in it. */
    async removeFiles(seen, all) {
        const r = seen.record;
        if (!r)
            return { removed: [], kept: [] };
        const f = shellQuote(seen.folder);
        if (all) {
            await this.run(`rm -rf -- ${f}`);
            return { removed: ['folder'], kept: [] };
        }
        const names = Object.keys({ ...r.files, ...r.next });
        const mine = names.filter((n) => FILE_NAME.test(n) && seen.sums[n] !== undefined && (seen.sums[n] === r.files[n] || seen.sums[n] === r.next?.[n]));
        const out = await this.run([
            // Gone already: an earlier send of this very command did it and its answer was lost.
            `[ -e ${f} ] || { echo gone=yes; exit 0; }`,
            `cd ${f} || exit 1`,
            ...(mine.length > 0 ? [`rm -f -- ${mine.map(shellQuote).join(' ')}`] : []),
            `[ -n "$(ls -A | grep -vxF ${RECORD} | grep -v '${CLAIMING}')" ] || { rm -f -- ${RECORD} ${RECORD}.[0-9]*; cd / && rmdir -- ${f} && echo gone=yes; }`,
            'exit 0',
        ].join('\n'));
        const gone = out.includes('gone=yes');
        // The folder stays with the person's things in it. The record stays too, so that the same Bot can be made there again.
        if (!gone)
            await this.putRecord(seen.folder, { schema: 1, template: r.template, version: r.version, bot: r.bot, done: true, files: {} });
        return {
            removed: [...mine.map((n) => `file ${n}`), ...(gone ? ['folder'] : [])],
            kept: [...names.filter((n) => seen.sums[n] !== undefined && !mine.includes(n)).map((n) => `file ${n}`), ...(gone ? [] : ['folder'])],
        };
    }
}
function decoded(b64) {
    if (!b64)
        return null;
    try {
        return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
    }
    catch {
        return null;
    }
}
function textsOf(v) {
    const out = {};
    if (v !== null && typeof v === 'object')
        for (const [k, x] of Object.entries(v))
            if (typeof x === 'string')
                out[k] = x;
    return out;
}
function recordOf(v, inner = false) {
    const r = v;
    if (!r || r.schema !== 1 || typeof r.template !== 'string' || typeof r.version !== 'string' || typeof r.bot !== 'string')
        return null;
    const anew = inner ? null : recordOf(r.anew, true);
    return {
        ...(typeof r.formerWatch === 'string' ? { formerWatch: r.formerWatch } : {}), ...(anew ? { anew } : {}),
        schema: 1, template: r.template, version: r.version, bot: r.bot, done: r.done === true, files: textsOf(r.files),
        ...(typeof r.uid === 'string' ? { uid: r.uid } : {}), ...(typeof r.realm === 'string' ? { realm: r.realm } : {}), ...(typeof r.former === 'string' ? { former: r.former } : {}), ...(typeof r.texts === 'string' ? { texts: r.texts } : {}),
        ...(typeof r.startedAt === 'number' ? { startedAt: r.startedAt } : {}), ...(r.sent === true ? { sent: true } : {}), ...(r.next ? { next: textsOf(r.next) } : {}),
    };
}
const recordText = (r) => `${JSON.stringify(r, null, 1)}\n`; // reason: the record is a file in the Bot's folder
/**
 * Makes a ready-made Bot. `options.id` is the Bot's id and the key of the try: the same call again
 * finishes what is missing and never makes a second Bot in the same realm. Resolves also when only a
 * part could be made (`ready` false, `missing`, `reason`); rejects with a BotTemplateError when it was
 * refused, and then nothing is left behind. When the first look at the computer fails, it rejects with
 * what that call threw, and nothing was changed.
 */
export async function createBotFromTemplate(calls, t, options) {
    const place = new Place(calls, options?.id, options?.folder, new Steady(options?.waitMs ?? 60_000, options?.signal));
    checkTemplate(t);
    const firstMessage = fill(t.first_message, answersFor(t, options.answers ?? {}));
    // One step is open at a time; whatever leaves this function early ends it.
    let open;
    const end = (how) => {
        if (open !== undefined)
            options.onStep?.({ step: open, ...how });
        open = undefined;
    };
    const step = (s) => {
        end({ state: 'done' });
        open = s;
        options.onStep?.({ step: s, state: 'begun' });
    };
    try {
        return await make(place, t, options, firstMessage, step, end);
    }
    catch (e) {
        end(ending(e));
        throw e;
    }
}
async function make(place, t, options, firstMessage, step, end) {
    const { id, steady, calls } = place;
    const { signal } = steady;
    step('look');
    const before = await place.look(Object.keys(t.files), t.programs, true);
    const { folder } = before;
    const wanted = {
        ...(t.auto_approve ? { yolo: true } : {}),
        ...(options.model !== undefined ? { model: options.model } : {}),
        ...options.bot,
        id, name: options.name ?? t.name, role: t.role, guardrail_check: t.guardrail_check,
        instructions: fill(t.instructions, { folder }),
        guardrails: fill(t.guardrails, { folder }),
    };
    if (wanted.instructions.length > TEXT_MAX || wanted.guardrails.length > TEXT_MAX)
        throw new BotTemplateError('TEXT_TOO_LONG', 'The folder has too long a name: with it the Bot\'s texts are over their limit.', 'folder');
    const inUse = (by) => new BotTemplateError('FOLDER_IN_USE', `${folder} is in use by something else${by ? ` (the Bot ${by.bot} from ${by.template})` : ''}. Nothing was changed. Take another id or folder.`, 'folder');
    const kept = before.record;
    if (before.used && (!kept || kept.bot !== id || kept.template !== t.template))
        throw inUse(kept);
    place.realm = kept?.realm;
    let bot = await place.getBot();
    const taken = () => new BotTemplateError('BOT_EXISTS', `There already is another Bot with the id ${id}. It was not changed. Take another id.`, 'id');
    if (bot && !kept) {
        // An equal call at the same time may have made it after the folder was read.
        if ((await place.look()).record?.bot === id)
            return make(place, t, options, firstMessage, step, end);
        throw new BotTemplateError('BOT_EXISTS', `There already is a Bot with the id ${id}, and nothing in ${folder} says that it was made from a template. It was not changed. Take another id. If you made this Bot in another folder, pass that one as folder. Only if its folder was deleted since: delete the Bot with agent.bots.delete('${id}'), its log and archive are deleted with it, and make it again. Its watch may have left a schedule entry on the computer; delete that too.`, 'id');
    }
    if (bot && !(await isMine(bot, kept)))
        throw taken();
    const old = await recordFor(bot, kept);
    // It was made here and is not found: deleted, or hidden while the agent is signed out. The creation tells which.
    const former = bot ? old?.former : old?.uid ?? old?.former;
    const formerWatch = bot ? old?.formerWatch : former !== undefined ? before.timer?.dir : undefined;
    const sums = {};
    for (const [n, text] of Object.entries(t.files))
        sums[n] = await sha256(text);
    // `whole`: it was all there once and the Bot still is, so only what has gone missing since is put back.
    const whole = old?.done === true && bot !== null;
    // The programs of two versions do not fit together, nor with the texts the Bot was given.
    const otherVersion = bot !== null && old !== null && old.version !== t.version;
    // A file that is not as it was put there was changed by the person. It stays, also over a try that was cut off.
    const theirs = (n) => before.sums[n] !== undefined && before.sums[n] !== old?.files[n] && before.sums[n] !== old?.next?.[n];
    const wantedSums = otherVersion ? { ...old.files, ...old.next } : sums;
    const names = Object.keys(wantedSums);
    let record;
    if (old && (whole || otherVersion))
        record = old;
    else {
        const files = {};
        const next = {};
        for (const n of new Set([...Object.keys({ ...old?.files, ...old?.next }), ...Object.keys(sums)])) {
            const [now, wants] = [before.sums[n], sums[n]];
            if (theirs(n))
                files[n] = old?.files[n] ?? old?.next?.[n] ?? wants;
            else {
                if (now !== undefined)
                    files[n] = now;
                if (wants !== undefined)
                    next[n] = wants;
            }
        }
        record = {
            schema: 1, template: t.template, version: t.version, bot: id, done: false, files, next,
            texts: (bot ? old?.texts : undefined) ?? await textsSum(wanted),
            ...(old?.realm !== undefined ? { realm: old.realm } : {}),
            ...(bot && old?.uid !== undefined ? { uid: old.uid } : {}),
            ...(former !== undefined ? { former } : {}), ...(formerWatch !== undefined ? { formerWatch } : {}),
            ...(bot && old?.startedAt !== undefined ? { startedAt: old.startedAt } : {}),
            ...(bot && old?.sent ? { sent: true } : {}),
        };
    }
    const made = [];
    let reason;
    /** The agent said to this very call that it made the Bot: a watch that was in the folder before is not its own. */
    let newborn = false;
    /** `undo`: what a refusal takes back. */
    const create = async (undo) => {
        const tooOld = () => new BotTemplateError('AGENT_TOO_OLD', 'The agent on this computer is too old for ready-made Bots. Update it, then make the same call again.');
        let b;
        try {
            b = await steady.call(() => calls.createBot(wanted, place.context));
            newborn = true;
        }
        catch (e) {
            // The terminal answered, so the computer is there: the agent does not know this call, or its account does not serve the Bot's realm.
            if ([404, 405, 501].includes(statusOf(e) ?? 0)) {
                await undo();
                throw place.realm !== undefined ? place.resting() : tooOld();
            }
            if (failed(e)?.code !== 'bot_exists')
                throw e;
            // An earlier send of this very call made it and its answer was lost, or somebody else was quicker.
            b = await place.getBot();
            if (!b || !(await isMine(b, record))) {
                await undo();
                // Taken and not found at once: a Bot that only rests.
                throw b ? taken() : place.resting();
            }
        }
        // An older agent leaves out a field it does not know and says nothing. A Bot without its limits must not stay.
        if (wanted.guardrails.trim() !== '' && (!b.guardrails || !b.guardrail_check)) {
            await place.deleteBot(b.uid);
            await undo();
            throw tooOld();
        }
        return b;
    };
    /** Writes down whose folder this is now, and ends the watch of the Bot that was there before. */
    const settle = async (b) => {
        place.realm = b.realm ?? place.realm;
        if (record.uid !== b.uid) {
            // At once: from here on the Bot is known by its uid, whatever becomes of this call.
            record = { ...record, uid: b.uid, ...(place.realm !== undefined ? { realm: place.realm } : {}) };
            await place.putRecord(folder, record);
        }
        if (record.former === undefined && !(newborn && before.timer))
            return;
        // That watch would wake a session of the deleted Bot, and keep the new one from its own. Only that one: after a try that
        // was cut off, the new Bot may have set up its own meanwhile.
        const theirs = before.timer !== null && (newborn || (before.timer.dir === record.formerWatch && record.former !== b.uid));
        if (theirs && !(await place.endWatch(before)).removed.includes('watch'))
            await place.forgetWatch(folder);
        const { former: _, formerWatch: __, ...rest } = record;
        record = rest;
        await place.putRecord(folder, record);
    };
    try {
        // Written first: from here on a repeat, or a removal, knows what is ours.
        if (!old) {
            const there = await place.claim(folder, record);
            if (!there || !sameTry(there, record))
                throw inUse(there);
            record = there;
        }
        else if (!bot) {
            // The one that was here may only be resting, with a watch that goes on: its programs stay until the new Bot is there.
            step('bot');
            await place.putRecord(folder, { ...old, anew: record });
            bot = await create(() => place.putRecord(folder, kept));
            made.push('bot');
        }
        else if (record !== kept)
            await place.putRecord(folder, record);
        if (bot)
            await settle(bot);
        step('files');
        for (const [n, text] of Object.entries(t.files)) {
            if (otherVersion || before.sums[n] === sums[n] || theirs(n) || (whole && before.sums[n] !== undefined))
                continue;
            await place.put(folder, n, text);
            if (whole)
                record = { ...record, files: { ...record.files, [n]: sums[n] } };
            made.push(`file ${n}`);
        }
        if (!made.includes('bot'))
            step('bot');
        if (!bot) {
            bot = await create(() => place.takeBack(folder, record));
            made.push('bot');
            await settle(bot);
        }
        if (t.any_file_type && !bot.files?.any_type_owner) {
            const uid = bot.uid;
            await steady.call(() => calls.updateBot(id, { files: { any_type_owner: true } }, uid, place.context));
            made.push('any file type');
        }
    }
    catch (e) {
        if (signal?.aborted || e instanceof BotTemplateError)
            throw e;
        reason = e;
        end(ending(e));
    }
    step('check');
    let missing;
    let checked = false;
    try {
        const [after, there] = [await place.look(Object.keys(t.files)), await place.getBot()];
        missing = [
            ...names.filter((n) => after.sums[n] === undefined || (!whole && !theirs(n) && after.sums[n] !== wantedSums[n])).map((n) => `file ${n}`),
            ...(there && await isMine(there, record) ? [] : ['bot']),
            ...(t.any_file_type && there?.files?.any_type_owner !== true ? ['any file type'] : []),
        ];
        checked = true;
        if (otherVersion && missing.length > 0)
            reason ??= new BotTemplateError('OTHER_VERSION', `This Bot was made from version ${old.version} of ${t.template}, and this is version ${t.version}: its missing files were not put back. To have it whole again, take the Bot back with removeFromTemplate('${id}') and make it again. Its log and archive are deleted with it.`);
        // An equal call at the same time may have sent the first message meanwhile.
        if (after.record && after.record.uid === record.uid) {
            const { startedAt, sent } = after.record;
            record = { ...record, ...(startedAt !== undefined ? { startedAt } : {}), ...(sent ? { sent } : {}) };
        }
        if (missing.length === 0 && reason === undefined && (!whole || made.length > 0)) {
            const { next, ...rest } = record;
            record = { ...rest, done: true, files: { ...record.files, ...next } };
            await place.putRecord(folder, record);
        }
        end({ state: 'done' });
    }
    catch (e) {
        if (signal?.aborted)
            throw e;
        // Not read back: only what this call saw being made counts as there.
        reason ??= e;
        end(ending(e));
        missing = [
            ...names.filter((n) => !made.includes(`file ${n}`) && before.sums[n] === undefined).map((n) => `file ${n}`),
            ...(bot ? [] : ['bot']),
            ...(t.any_file_type && !made.includes('any file type') && bot?.files?.any_type_owner !== true ? ['any file type'] : []),
        ];
    }
    const uid = bot?.uid;
    /** The first message can neither be sent again nor be told as sent, and no repeat changes that: the Bot is not unfinished for it. */
    let tooLate = false;
    if (options.start === true && missing.length === 0 && reason === undefined && uid !== undefined && record.sent !== true) {
        step('first_message');
        // Whether an earlier send may have arrived although nothing said so.
        let unsure = record.startedAt !== undefined;
        try {
            if (record.startedAt !== undefined && Date.now() - record.startedAt > KEY_KEPT_MS) {
                throw new BotTemplateError('FIRST_MESSAGE_UNKNOWN', 'The first message was sent more than 23 hours ago and no answer came. Look into the chat with the Bot, and send it by hand when it is not there.');
            }
            if (record.startedAt === undefined) {
                // Written down before it is sent. Within the time the agent knows the key, sending it again is safe: the Bot takes it once.
                record = { ...record, startedAt: Date.now() };
                await place.putRecord(folder, record);
            }
            await steady.call(async () => {
                try {
                    await calls.sendMessage(id, firstMessage, `template-start-${uid}`, place.context);
                }
                catch (e) {
                    // The key was used with other answers: the first message is there already.
                    if (failed(e)?.code === 'idempotency_key_reused')
                        return;
                    if (ending(e).state === 'unknown')
                        unsure = true;
                    throw e;
                }
            });
            made.push('first message');
            end({ state: 'done' });
            record = { ...record, sent: true };
            // The message is out, whether this can be written down or not.
            await place.putRecord(folder, record).catch(() => undefined);
        }
        catch (e) {
            if (signal?.aborted)
                throw e;
            reason = e;
            tooLate = e instanceof BotTemplateError && e.code === 'FIRST_MESSAGE_UNKNOWN';
            if (!tooLate)
                missing.push('first message');
            end(e instanceof BotTemplateError ? { state: 'unknown', code: e.code } : ending(e));
            if (!unsure) {
                // Refused, and never sent before.
                const { startedAt: _, ...rest } = record;
                record = rest;
                await place.putRecord(folder, record).catch(() => undefined);
            }
        }
    }
    return {
        id, template: t.template, version: record.version, folder, made, missing, checked, firstMessage, messageState: messageStateOf(record),
        ready: missing.length === 0 && (reason === undefined || tooLate),
        programsMissing: t.programs.filter((p) => !before.programs.has(p)),
        ...(reason === undefined ? {} : { reason }),
    };
}
/** What of a ready-made Bot is there, read from the computer. */
export async function botTemplateStatus(calls, id, options = {}) {
    const place = new Place(calls, id, options.folder, new Steady(options.waitMs ?? 60_000, options.signal));
    const seen = await place.look([], [], true);
    const kept = seen.record?.bot === id ? seen.record : null;
    place.realm = kept?.realm;
    const bot = await place.getBot();
    const r = await recordFor(bot, kept);
    const sums = { ...r?.files, ...r?.next };
    const names = Object.keys(sums);
    // The deleted Bot's watch is not this Bot's.
    const former = bot !== null && r?.former !== undefined && r.former !== bot.uid && seen.timer?.dir === r.formerWatch;
    return {
        id, folder: seen.folder, watch: r && !former ? seen.watch : 'none',
        bot: bot !== null && await isMine(bot, r),
        ...(r ? { template: r.template, version: r.version } : {}),
        filesMissing: names.filter((n) => seen.sums[n] === undefined),
        filesChanged: names.filter((n) => seen.sums[n] !== undefined && seen.sums[n] !== sums[n]),
        firstMessage: messageStateOf(r),
    };
}
/** Takes back what createBotFromTemplate() made. What came later stays, unless `files: true` removes the whole folder. */
export async function removeBotFromTemplate(calls, id, options = {}) {
    const place = new Place(calls, id, options.folder, new Steady(options.waitMs ?? 60_000, options.signal));
    const seen = await place.look([], [], true);
    if (seen.record?.bot !== id)
        throw new BotTemplateError('NOT_FROM_TEMPLATE', `Nothing in ${seen.folder} says that the Bot ${id} was made from a template. Nothing was removed. If it was made in another folder, pass that one as folder. It can also be a Bot from a template whose folder was deleted since: then delete it with agent.bots.delete('${id}'). Its watch may have left a schedule entry on the computer; delete that too.`, 'id');
    place.realm = seen.record.realm;
    const bot = await place.getBot();
    const r = await recordFor(bot, seen.record) ?? seen.record;
    // Not found, and maybe only hidden: without its files it would come back broken after the sign-in.
    if (!bot && options.gone !== true && (r.uid !== undefined || r.texts !== undefined) && await place.mayRest())
        throw place.resting(true);
    const { removed, kept } = await place.endWatch(seen);
    const another = bot !== null && !(await isMine(bot, r));
    if (another)
        kept.push('bot');
    else if (bot) {
        await place.deleteBot(bot.uid);
        removed.push('bot');
    }
    // The folder of a Bot that stays is not removed as a whole.
    const files = await place.removeFiles({ ...seen, record: r }, options.files === true && !another);
    return { id, folder: seen.folder, filesLeft: !files.removed.includes('folder'), removed: [...removed, ...files.removed], kept: [...kept, ...files.kept] };
}
