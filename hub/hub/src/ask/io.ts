// io.ts: @ask/io, the one way a page reaches Ask's agent IO: the routes, liveIO, the
// readiness/preflight and body helpers of data.ts and logic.ts, re-exported read-only. No React and no components;
// app/conformance/ask-io.conformance.test.ts fails a page that names src/ask any other way.
export * from './data';
export * from './logic';
// What became of a Bot message, by its Idempotency-Key (a read; no retire exists for a Bot message).
export { readBotMessage, classifyBotMessage, botMessageByKey, type BotMessageRead } from './recover';
// The journal's send door for the GitHub run, whose hold already stores its requests (ask/journal/held.ts).
export { held, heldVerdict, guardIO, SendToken, type HeldOp, type NotSent, type Ticket } from './journal';
// event.pause_state from the open chats' streams: a page that shows a computer's pause listens here (read-only).
export { subscribePause } from './pauseBus';
// A workflow run in one line, with the way to it: a Bot's task says its run in the chat's own words.
export { listedRun, type RunView } from './run';
export { runLine, runningWords, runsElsewhere } from './runLine';
// How long something took, as the chat says it ("5 m 0 s", "2 h 0 m").
export { duration } from './columnText';
// The messages the person sent in a chat, from its transcript (the clock in the message boxes).
export { sentIn, type SentMessage } from './sent';
export * as attach from './attach';
export { readFiles, revoke } from './attachio';
// A picture of a kind a model cannot be shown, drawn as one it can: the Bots' message boxes send theirs in their own way.
export * as picture from './picture';
// Tests only (conformance: named only by test files and a page's testing.ts): what a page's scripted agent and holds need of the journal.
export { bindDestForTests, resetPageForTests } from './journal/pageReset';
