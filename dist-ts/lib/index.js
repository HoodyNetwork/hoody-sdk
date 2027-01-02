/**
 * Hoody SDK — Main Library Entry Point (Node.js)
 *
 * This barrel file aggregates all hand-written library modules that augment
 * the auto-generated SDK (./generated/). It is the primary import target for
 * Node.js consumers:
 *
 *   import { HoodyClient, EventsManager, encrypt } from 'hoody-sdk';
 *
 * Subsystem grouping of exports below:
 *
 * -- Core client --
 *   HoodyClient
 *
 * -- Real-time events (Socket.IO) --
 *   EventsClient, EventsManager
 *
 * -- Interactive terminal (WebSocket Duplex stream over the byte-prefix
 *    protocol; full ProxyAuth + getKitAuth/getToken provider callbacks
 *    for credential rotation across reconnect) --
 *   TerminalClient + TerminalClientOptions / TerminalPreferences /
 *   ShellType / ConnectionState (the typed-only client without the Duplex
 *   shim is the generated TerminalSessionsConnectWebSocket)
 *
 * -- WebSocket upgrade errors (generated WebSocket clients, TerminalClient) --
 *   WebSocketUpgradeRefusedError, WebSocketUpgradeFailedError, WebSocketCredentialNotSentError +
 *   isWebSocketUpgradeRefusedError, isWebSocketUpgradeFailedError, isWebSocketCredentialNotSentError
 *
 * -- Vault crypto (encrypt/decrypt secrets) --
 *   encrypt, decrypt, isEncrypted, parseEnvelope, EncryptedEnvelope
 *
 * -- SSH key utilities --
 *   formatEd25519SshPublicKey, parseEd25519SshPublicKey,
 *   generateEd25519SshKeyPair + related types
 *
 * -- Response signing helpers --
 *   getHoodySignatureHeader, parseHoodySignatureHeader, parseHoodySignatureFrom,
 *   verifyHoodySignatureHeader, verifyHoodySignatureFrom
 *
 * -- Metrics normalisation --
 *   normalizeComputerStatsResponse, normalizeProjectStatsResponse
 *
 * -- Exec helpers (prototype augmentation + dynamic script support) --
 *   filterAgentScripts + types (the prototype patches run at import; they are not exported)
 *
 * -- Embed URLs for every kit UI (client.embeds) --
 *   buildEmbedUrl, getEmbedCatalog, listEmbedViews, deriveComputersDomain,
 *   EmbedValidationError, createEmbeds + types
 *
 * Safe from regeneration — add new custom exports here.
 */
export { EventsClient } from './events-client.js';
export { EventsManager } from './events-manager.js';
// The socket.io-client `io` factory. Symmetry with the browser entry
// (lib/index.browser.ts) so consumers that directly use Socket.IO don't need a
// separate `socket.io-client` dependency import. Outside a browser its default
// websocket transport is the SDK's, as for the events client
// (lib/socketio-node-transport.ts).
export { io } from './socketio-node-transport.js';
export { TerminalClient } from './terminal-client.js';
// Errors of a WebSocket upgrade the server answered with an HTTP status
// (generated WebSocket clients and TerminalClient).
export { isWebSocketUpgradeRefusedError, isWebSocketUpgradeFailedError, isWebSocketCredentialNotSentError, } from './websocket-errors.js';
export { encrypt, decrypt, isEncrypted, parseEnvelope, VaultCryptoError } from './vault-crypto.js';
export { streamAgentPrompt } from './agent-client.js';
export { formatEd25519SshPublicKey, parseEd25519SshPublicKey, generateEd25519SshKeyPair, } from './ssh-keys.js';
export { getHoodySignatureHeader, parseHoodySignatureHeader, parseHoodySignatureFrom, verifyHoodySignatureHeader, verifyHoodySignatureFrom, verifyHoodySignatureFromContext, hoodySignaturePath, } from './signing.js';
export { HoodyClient, } from './hoody-client.js';
// Public API surface: errors, config, middleware contract.
export { ApiError, isApiError, isRetryableApiError, ValidationError, RetiredOptionError, isApiErrorCode, } from '../generated/errors.js';
// Session lifecycle: the two-factor challenge HoodyClient.login() raises, the token
// shape adoptSession() takes, and the enriched realm-scope 403.
export { TwoFactorRequiredError, isRealmScopeError } from '../generated/client.js';
// The transport class, for the same parity with the browser entry (which
// re-exports the whole generated index).
export { HttpClient } from '../generated/http-client.js';
// Whether this process sends through the SDK's own undici transport (Node 22.19+), as the README describes.
export { nodeTransportInUse } from '../generated/http-client.js';
export { listKits, } from './kit-catalog.js';
export { normalizeComputerStatsResponse, normalizeProjectStatsResponse, } from './metrics.js';
// -- Exec dynamic discovery & skills --
export { listCallableScripts, scriptPathToName, isValidToolName, sanitizeDescription, extractParamsFromSchema, extractPathParams, } from './exec-dynamic-discovery.js';
export { clearCallableScriptsCache, } from './exec-dynamic-client.js';
export { filterAgentScripts, } from './exec-dynamic-skills.js';
export { parseRawScriptEntry, parseRawScriptEntries, } from './exec-dynamic-parse.js';
export { readFileCache as readExecFileCache, writeFileCache as writeExecFileCache, deleteFileCache as deleteExecFileCache, pruneStaleCache as pruneExecStaleCache, } from './exec-dynamic-cache.js';
// -- Screenshot save helpers --
export { ScreenshotSaveError, } from './screenshot-save.js';
// -- Mount module (rclone+WebDAV filesystem mount) --
export { mount, unmount, unmountById, unmountAll, unmountByComputer, listMounts, pruneStaleMounts, probeKit, resolveKitUrl, parseCliTarget, UnmountError, PendingUploadsError, } from './mount.js';
// -- Share module (a local folder served into a computer) --
export { share, listShares, stopShare, ShareError, AmbiguousShareError, UndeliveredWritesError, } from './share.js';
// -- Notification display helpers --
export { NotificationDisplayClient } from './notification-display-client.js';
export { createNotificationPresenter, parseNotificationData, } from './notification-presenter.js';
export { isProxyAuthPolicy } from './proxy-auth.js';
export { EventsSocketTransport } from './events-types.js';
export { EventsError, EventsAuthError, EventsClosedError, EventsSessionChangedError, EventsTimeoutError, EventsGapError, socketActionFor, historyActionFor, } from './events-errors.js';
export { EventIdLru, EventsRecovery } from './events-replay.js';
export { EventsSession } from './events-session.js';
export { EVENT_TYPES, EVENT_CATALOG, isEventType, isEventPattern, isEphemeralEventType, isPersistedEventType, isReservedEventType, expandEventPattern, eventCatalogInfo, } from './events-catalog.js';
// -- Pipe stream helpers (Node — generic byte-stream send/receive/forward) --
export { PipeStream, PipeReceiveEmptyBodyError, PipeIntegrityError, PipeTransferError, encodePipePath, validatePipePath, coerceToReadableStream, parseStatusLine, parseStatusStream, parseSseEvent, parseSseStream, boolQuery as pipeBoolQuery, } from './pipe-stream.js';
// -- Pipe WebSocket relay (?ws): connect() duplex --
export { PipeWsError, PIPE_WS_MAX_MESSAGE_BYTES } from './pipe-ws.js';
// -- Pipe helpers for a web page --
// The browser entry exports them too. They are here because TypeScript reads the types of THIS entry in a web project,
// unless its tsconfig sets `customConditions: ["browser"]`, and because a server-side render loads this entry: without
// them `import { PipeBrowser } from 'hoody-sdk'` was an error in both. Loading them touches no browser global; a call
// that needs one fails when it is made. PipeStatusMessage, PipeReceiveOptions, PipeReceiveResult and PipeProgressEvent
// name PipeStream's types here and PipeBrowser's in the browser entry.
export { PipeBrowser } from './pipe-browser.js';
export { PipeMedia, mediaStreamToReadableStream } from './pipe-media.js';
// -- Tunnel target parsing --
export { parseLocalTarget as parseTunnelTarget, parseComputerPort as parseTunnelPort, } from './tunnel-parse-target.js';
// -- Tunnel client (WebSocket binary protocol + high-level expose/pull API) --
export { expose as exposeTunnel, pull as pullTunnel, serve as serveTunnel, tunnelConnectUrl, TunnelSession, } from './tunnel-client.js';
// Keeping a tunnel up across drops, and resuming a dropped session by hand.
export { keepTunnelAlive, resumeExpose as resumeTunnelExpose, resumePull as resumeTunnelPull, TunnelSessionError, TunnelResumeAbortedError, } from './tunnel-client.js';
export { FrameType as TunnelFrameType, ResetCode as TunnelResetCode, HEADER_SIZE as TUNNEL_HEADER_SIZE, MAX_PAYLOAD_SIZE as TUNNEL_MAX_PAYLOAD_SIZE, MAX_FRAME_SIZE as TUNNEL_MAX_FRAME_SIZE, isExtensionRange as isTunnelExtensionRange, isMandatoryUnknown as isTunnelMandatoryUnknown, isControlFrame as isTunnelControlFrame, } from './tunnel-protocol-types.js';
// -- Tunnel protocol codec (low-level frame encode/decode) --
export { encodeFrame as encodeTunnelFrame, encodeFrames as encodeTunnelFrames, decodeFrame as decodeTunnelFrame, decodeFrames as decodeTunnelFrames, dataFrame as tunnelDataFrame, pingFrame as tunnelPingFrame, pongFrame as tunnelPongFrame, windowFrame as tunnelWindowFrame, eofFrame as tunnelEofFrame, CodecError as TunnelCodecError, MAX_MESSAGE_SIZE as TUNNEL_MAX_MESSAGE_SIZE, MAX_FRAMES_PER_MESSAGE as TUNNEL_MAX_FRAMES_PER_MESSAGE, } from './tunnel-protocol-codec.js';
// -- Tunnel HTTP/TCP pump (stream handlers for custom session users) --
export { handleHttpStream as handleTunnelHttpStream, handleTcpStream as handleTunnelTcpStream, setupAutoForwarding as setupTunnelAutoForwarding, destroyAllLocalAgents as destroyAllTunnelLocalAgents, } from './tunnel-http-pump.js';
// -- Local exit proxy (publish a computer's HTTPS proxy, exit from this machine) --
// `startLocalExit` is the one-call entry point the CLI uses. The layers
// below it are exported too, because the pieces are independently useful: the
// SOCKS5 machine runs on any transport implementing `Socks5Stream`, and the
// destination gate is the same authorization used by every outbound dial.
export { startLocalExit, fetchThroughProxy, LocalExitStartupError, } from './local-exit.js';
export { startTunnelSocks5 } from './tunnel-socks5.js';
export { handleSocks5Stream, createServerState as createSocks5ServerState, } from './socks5-server.js';
export { resolveAndAuthorize as resolveAndAuthorizeDestination, isPrivateAddress, clearDnsCache as clearDestinationDnsCache, DestinationDeniedError, } from './net-destination-policy.js';
// -- curl-channel (WebSocket-multiplexed fetch over Hoody curl kit) --
// Vendored from the upstream Hoody curl client. Public surface is `client.curl.channel.connect()`;
// the lower-level `CurlChannel` / `createCurlFetch` are re-exported for
// callers that want direct control.
export { CurlChannel, CurlChannelStream, createCurlFetch, ChannelError as CurlChannelError, AbortError as CurlAbortError, createAbortError as createCurlAbortError, SSE_EVENT_QUEUE_CAP as CURL_SSE_EVENT_QUEUE_CAP, MAX_INBOUND_FRAME_BYTES as CURL_MAX_INBOUND_FRAME_BYTES, } from './curl-channel-client.js';
// Helpers the browser entry already exports (index.browser.ts); the Node entry
// must not be the smaller one.
export { generateNotesFileId, encodeTusMetadata, NOTES_UPLOAD_CHUNK_BYTES, } from './notes-upload.js';
export { exportStream as notesExportStream } from './notes-export.js';
// -- Notes pages by id or path (box.notes.pages) --
export { NotesPageError } from './notes-pages.js';
// -- Bot chat (box.agent.bots.ask / followLogs) --
export { BOT_MESSAGE_IDEMPOTENCY_CAPABILITY } from './bot-chat.js';
// -- Ready-made Bots (box.agent.bots.createFromTemplate / templateStatus / removeFromTemplate); the templates: hoody-sdk/bot-templates --
export { BotTemplateError } from './bot-templates-core.js';
import './bot-templates.js';
// -- Open an app (box.run.open / status / watch / findOpen / canOpen / close): the shared core is lib/run-open-core.js --
export { runOpenCore } from './run-open.js';
// -- Bot URLs, caller side (`new BotUrlClient({ url, key })`): a Bot's public doors, by named key --
export { BotUrlClient, BotUrlError, isBotUrlError, isGateHandle, BOT_URL_ERRORS } from './bot-url-client.js';
export { isValidBotLabel, isValidBotZone, botLabelOfHost, botLabelOfUrl, botZoneFor, botUrlZones, BOT_URL_ZONE } from './bot-label.js';
// -- Bot-to-Bot pairs (one helper for the Hub and the CLI): messaging on a Bot, allow / finish / pause / resume / remove --
export { allowBotPeer, botMessagingSupported, botPeerTransport, BotPeerError, BOT_MESSAGING_CAPABILITY, BOT_PEER_ERROR_TEXT, BOT_PEER_REASON_TEXT, BOT_PEER_STEP_NUMBER, BOT_PEER_KEY_SETTLE_MS, cleanupBotPeerContacts, finishBotPeer, formatBotFingerprint, getBotMessaging, getBotPeer, isBotPeerError, listBotPeers, pauseBotPeer, removeBotPeer, resumeBotPeer, setBotMessaging, } from './bot-peers.js';
export { pipeTransportFromClient } from './pipe-transport.js';
// -- Remote control of a live exec script: `exec.remote(url, { token })` --
export { ExecRemoteError, ExecRemoteTokenError, ExecRemotePermissionError, ExecRemoteThrewError, ExecRemoteTimeoutError, ExecRemoteUnsupportedError, ExecRemoteConnectionError, isExecRemoteError, formatExecRemoteFix, createExecRemoteConnection, } from './exec-remote.js';
export { withTokenQueryParam } from './proxy-auth.js';
// -- Embed URLs for every kit UI: `client.embeds.<kit>.<view>(computer, opts)` --
// Same block as the browser entry. `client.embeds` is installed below, never by hoody-client.ts.
export { buildEmbedUrl, getEmbedCatalog, listEmbedViews, deriveComputersDomain, EmbedValidationError, } from './embeds/runtime.js';
export { createEmbeds } from './embeds/attach.js';
// -- USB devices on this machine, shared with a computer: `box.usb` --
export { UsbError } from './usb-service.js';
// Patch HoodyClient prototype with screenshot-save methods.
// Must run after all modules are loaded to avoid circular-import TDZ errors.
import { HoodyClient as _HC } from './hoody-client.js';
import { patchScreenshotSavePrototype as _patchSS } from './screenshot-save.js';
import { patchCurlChannelPrototype as _patchCurl } from './curl-channel-helper.js';
import { patchAgentConfigSyncPrototype as _patchACS } from './agent-config-sync.js';
import { patchEmbedsPrototype as _patchEmbeds } from './embeds/attach.js';
import { patchTunnelServiceExtensions as _patchTunnel } from './tunnel-service-extensions.js';
import { patchUsbPrototype as _patchUsb } from './usb-service.js';
import { adbPhones as _adbPhones } from './usb-share/adb-server.js';
// Methods a published release had, kept deprecated (api.auth.tokens.listAll / listIterator).
import { patchDeprecatedMethods as _patchDeprecated } from './deprecated-methods.js';
_patchSS(_HC);
_patchTunnel();
_patchDeprecated();
_patchCurl();
_patchACS();
_patchEmbeds(_HC);
_patchUsb(_HC, _adbPhones());
// Agent config sync (Node-only; stubbed for browser in build.config.ts).
export { AGENT_CONFIG_TOOLS, DEFAULT_SYNC_CATEGORIES, } from './agent-config-sync.js';
