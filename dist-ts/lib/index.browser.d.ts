/**
 * Hoody SDK — Browser-Specific Entry Point
 *
 * This file is the browser counterpart of ./index.ts (the Node.js entry point).
 * During browser builds (see build.config.ts), esbuild's `browser-http-client`
 * plugin transparently rewrites any `import ... from './http-client.js'` to
 * resolve `lib/http-client.browser.ts` instead of the Node.js HTTP client.
 * That substitution, combined with this entry point, produces a self-contained
 * browser bundle that:
 *
 *  - Uses fetch() instead of Node's http module for HTTP calls
 *  - Bundles socket.io-client for real-time WebSocket events
 *  - Exposes response-signature helpers for X-Hoody-Signature parsing
 *  - Re-exports the full generated SDK plus hand-written lib utilities
 *
 * build.config.ts references this file as the entryPoint for all three browser
 * output formats (IIFE, minified IIFE, ESM).
 *
 * Maintained in lib/ — not auto-generated.
 */
export * from '../generated/index.js';
export type * from './websocket-types.js';
export { HoodyClient, } from './hoody-client.js';
export type { DaemonProgramRef, ProgramTerminalConnectOptions, ProgramTerminalConnection, } from './hoody-client.js';
export { EventsClient } from './events-client.js';
export { EventsManager } from './events-manager.js';
export type { HoodyClientConfig } from '../generated/client.js';
export type { HoodyCredentials } from '../generated/client.js';
export { ApiError, isApiError, isRetryableApiError, ValidationError, RetiredOptionError, isApiErrorCode, } from '../generated/errors.js';
export type { ApiErrorOutcome, ApiErrorRequestContext, ApiErrorResponseDetails, RetryableApiError, RetryableStatus, } from '../generated/errors.js';
export type { IHttpClientConfig, IRequestData, IHttpClientMiddleware, IHttpClientMiddlewareRequestContext, IHttpClientMiddlewareResponseContext, IHttpClientMiddlewareErrorContext, } from '../generated/http-client.js';
export { listKits, } from './kit-catalog.js';
export type { KitCatalogEntry, KitCatalogKind, KitCatalogOptions, } from './kit-catalog.js';
export { normalizeComputerStatsResponse, normalizeProjectStatsResponse, } from './metrics.js';
export type { ExecDeleteFileOptions, ExecListFilesOptions, ExecReadJsonFileResponse, ExecReadFileOptions, ExecScriptFileKind, ExecScriptJsonKind, ExecScriptsRequestOptions, ExecScriptsTemplateVars, ExecWriteJsonFileOptions, ExecWriteFileOptions, } from './exec-scripts.js';
export type { ExecExecutionRequestOptions, ExecExecutionTemplateVars, } from './exec-script-execution.js';
export type { TerminalExecOptions, TerminalExecResult } from './terminal-run.js';
export type { SshTerminalOptions, LocalTerminalOptions, DesktopTerminalOptions, SshExecOptions, TerminalCreateResult, SshExecResult, } from './terminal-ssh.js';
export { isWebSocketUpgradeRefusedError, isWebSocketUpgradeFailedError, isWebSocketCredentialNotSentError, } from './websocket-errors.js';
export type { WebSocketUpgradeRefusedError, WebSocketUpgradeFailedError, WebSocketCredentialNotSentError, } from './websocket-errors.js';
export { encrypt, decrypt, isEncrypted, parseEnvelope, VaultCryptoError } from './vault-crypto.js';
export type { EncryptedEnvelope } from './vault-crypto.js';
export { streamAgentPrompt } from './agent-client.js';
export type { AgentPromptEvent, AgentPromptResult, AgentPromptHandle, AgentPromptKitAuth, StreamAgentPromptArgs, } from './agent-client.js';
export { parseSseEvent, parseSseStream } from './sse-stream.js';
export type { SseEvent } from './sse-stream.js';
export { formatEd25519SshPublicKey, parseEd25519SshPublicKey, generateEd25519SshKeyPair, } from './ssh-keys.js';
export { getHoodySignatureHeader, parseHoodySignatureHeader, parseHoodySignatureFrom, verifyHoodySignatureHeader, verifyHoodySignatureFrom, verifyHoodySignatureFromContext, hoodySignaturePath, } from './signing.js';
export type { HoodySignatureResponseContext, HoodySignatureHeader, HoodySignatureHeaderCarrier, VerifyHoodySignatureInput, VerifyHoodySignatureOptions, } from './signing.js';
export { listCallableScripts, scriptPathToName, isValidToolName, sanitizeDescription, extractParamsFromSchema, extractPathParams, } from './exec-dynamic-discovery.js';
export type { CallableScript, CallableScriptParam, CallableScriptsCache, ListCallableScriptsOptions, } from './exec-dynamic-discovery.js';
export { clearCallableScriptsCache, } from './exec-dynamic-client.js';
export type { CallScriptOptions, ExecDynamicServices, } from './exec-dynamic-client.js';
export { filterAgentScripts, } from './exec-dynamic-skills.js';
export { parseRawScriptEntry, parseRawScriptEntries, } from './exec-dynamic-parse.js';
export type { RawScriptEntry, } from './exec-dynamic-parse.js';
export { ExecRemoteError, ExecRemoteTokenError, ExecRemotePermissionError, ExecRemoteThrewError, ExecRemoteTimeoutError, ExecRemoteUnsupportedError, ExecRemoteConnectionError, isExecRemoteError, formatExecRemoteFix, createExecRemoteConnection, } from './exec-remote.js';
export type { ExecRemoteFactory, ExecRemoteConnection, ExecRemoteOptions, ExecRemoteOpOptions, ExecRemoteEvaluateOptions, ExecRemoteEvaluateContext, ExecRemoteRunKind, ExecRemoteStreamEventsOptions, ExecRemoteTailLevel, ExecRemoteSendResult, ExecRemoteCallResult, ExecRemoteEvaluateResult, ExecRemoteLogLine, ExecRemoteCapabilities, ExecRemoteFrame, ExecRemoteFix, ExecRemoteSession, ExecRemoteCloseInfo, ExecRemoteTransport, ExecRemoteRawAnswer, } from './exec-remote.js';
import { io } from 'socket.io-client';
export { io };
export { NotificationDisplayClient } from './notification-display-client.js';
export type { NotificationDisplayClientConfig } from './notification-display-client.js';
export { parseNotificationData, createNotificationPresenter } from './notification-presenter.js';
export type { NotificationPresenter, NotificationPresenterConfig, ParsedNotification, } from './notification-presenter.js';
export type { ProxyAuth, ProxyAuthPolicy, KitProgram, ProxyAuthJwt, ProxyAuthPassword, ProxyAuthToken, ProxyAuthComputerClaim, ProxyAuthIp, } from './proxy-auth.js';
export { isProxyAuthPolicy, withTokenQueryParam } from './proxy-auth.js';
export type { EventServerMessage, EventClientMessage, HoodyEvent, PersistedHoodyEvent, EventsStreamGap, HoodyStreamEvent, EphemeralHoodyEvent, EventActor, EventVisibility, EventHistoryItem, EventWireFrame, WelcomeFrame, TickFrame, ErrorFrame, RevokedFrame, ScopeChangedFrame, ServerFrame, } from './events-types.js';
export { EventsSocketTransport } from './events-types.js';
export type { EventsClientOptions, EventsOnOptions, EventsWaitOptions, EventsStreamOptions, EventsWaitFilter } from './events-client.js';
export type { EventFilter, EventsLifecycleState, EventsConnectionEvent, EventsStateEvent, EventsManagerOptions, EventsTransport } from './events-manager.js';
export { EventsError, EventsAuthError, EventsClosedError, EventsSessionChangedError, EventsTimeoutError, EventsGapError, socketActionFor, historyActionFor, } from './events-errors.js';
export type { EventsGapReason, EventsSocketAction, EventsHistoryAction } from './events-errors.js';
export { EventIdLru, EventsRecovery } from './events-replay.js';
export type { EventsHistoryPage, EventsHistoryReader } from './events-replay.js';
export { EventsSession } from './events-session.js';
export { EVENT_TYPES, EVENT_CATALOG, isEventType, isEventPattern, isEphemeralEventType, isPersistedEventType, isReservedEventType, expandEventPattern, eventCatalogInfo, } from './events-catalog.js';
export type { EventType, EventPattern, EventTypesMatching, EventPayload, HoodyEventMap, PersistedEventType, EphemeralEventType, ReservedEventType, EventCatalogInfo, ResourceTypeFor, ResourceType as EventResourceType, } from './events-catalog.js';
export type { FilesReadOptions, FilesExistsOptions } from './files-service-extensions.js';
export type { SqliteBindValue, SqliteParams, SqliteSqlRequest, SqliteQueryResult, SqliteRunResult, } from './sqlite-helpers.js';
export type { KvReadOptions, KvExistsOptions, KvSetTextOptions, KvReadArgs, KvKeyArgs, KvKeyValueArgs, KvKeyMethod, KvKeyValueMethod, KvStoreObjectForms, SqliteKvStore, KvArraysKeyMethod, KvArraysKeyValueMethod, KvArraysKeyArgs, KvArraysKeyValueArgs, KvArraysObjectForms, SqliteKvArraysStore } from './kv-helpers.js';
export { generateNotesFileId, encodeTusMetadata, NOTES_UPLOAD_CHUNK_BYTES, } from './notes-upload.js';
export type { NotesUploadData, NotesUploadProgress, NotesChunkOptions, NotesUploadFileOptions, NotesUploadResult, NotesUploadFileResult, } from './notes-upload.js';
export { exportStream as notesExportStream } from './notes-export.js';
export type { NotesExportQuery, NotesExportOptions } from './notes-export.js';
export { NotesPageError } from './notes-pages.js';
export type { NotesPages, NotesPageErrorCode, NotesPlace, NotesPageOptions, NotesReadOptions, NotesPageText, NotesWriteOptions, NotesAppendOptions, NotesEditOptions, NotesUndoOptions, NotesEdited, NotesRepair, NotesWritten, NotesMoveOptions, NotesMoved, } from './notes-pages.js';
export { BOT_MESSAGE_IDEMPOTENCY_CAPABILITY } from './bot-chat.js';
export type { BotAskFile, BotAskOptions, BotAskResult, BotFollowLogsOptions, BotLogRow, BotMessageReceipt, BotStreamFrame, } from './bot-chat.js';
export { BotTemplateError } from './bot-templates-core.js';
export type { BotFromTemplateOptions, BotTemplateBotFields } from './bot-templates.js';
export type { BotFromTemplateResult, BotTemplate, BotTemplateCallOptions, BotTemplateErrorCode, BotTemplateMessageState, BotTemplateProgress, BotTemplateQuestion, BotTemplateRemoval, BotTemplateRemovalOptions, BotTemplateStatus, BotTemplateStep, BotTemplateWatch, } from './bot-templates-core.js';
import './bot-templates.js';
export { runOpenCore } from './run-open.js';
export type { RunOpenCanOpenResult, RunOpenCatalogEntry, RunOpenCloseOptions, RunOpenFailure, RunOpenFindOptions, RunOpenFindResult, RunOpenHandle, RunOpenOptions, RunOpenRequest, RunOpenResult, RunOpenState, RunOpenGetStatusOptions, RunOpenWaitOptions, RunOpenWaitResult, RunOpenWhere, } from './run-open.js';
export { BotUrlClient, BotUrlError, isBotUrlError, isGateHandle, BOT_URL_ERRORS } from './bot-url-client.js';
export { isValidBotLabel, isValidBotZone, botLabelOfHost, botLabelOfUrl, botZoneFor, botUrlZones, BOT_URL_ZONE } from './bot-label.js';
export type { BotLabelOfUrlOptions } from './bot-label.js';
export type { BotUrlAnswer, BotUrlAskOptions, BotUrlChatFileMessage, BotUrlChatMessage, BotUrlChatOptions, BotUrlChatPart, BotUrlChatResult, BotUrlErrorInfo, BotUrlEvent, BotUrlStreamEventsOptions, BotUrlEventStream, BotUrlGateAnswer, BotUrlLocalCode, BotUrlModel, BotUrlClientOptions, BotUrlRetryOptions, BotUrlStatus, BotUrlUpdate, BotUrlUpdates, } from './bot-url-client.js';
export { allowBotPeer, botMessagingSupported, botPeerTransport, BotPeerError, BOT_MESSAGING_CAPABILITY, BOT_PEER_ERROR_TEXT, BOT_PEER_REASON_TEXT, BOT_PEER_STEP_NUMBER, BOT_PEER_KEY_SETTLE_MS, cleanupBotPeerContacts, finishBotPeer, formatBotFingerprint, getBotMessaging, getBotPeer, isBotPeerError, listBotPeers, pauseBotPeer, removeBotPeer, resumeBotPeer, setBotMessaging, } from './bot-peers.js';
export type { AgentBotMessaging, AgentBotMessagingKeys, AgentBotMessagingSet, AgentBotMessagingUnavailable, AgentBotPeerContact, AgentBotPeerContactIn, AgentBotPeerContactList, AgentBotPeerContactWithAck, AgentBotPeerIn, AgentBotPeerUnusableCode, AllowBotPeerOptions, BotDetachReason, BotMessagingChange, BotMessagingState, BotPeerAck, BotPeerAction, BotPeerActivateRequest, BotPeerAnswererSide, BotPeerCallOptions, BotPeerChange, BotPeerCleanupReceipt, BotPeerCleanupResult, BotPeerCleanupSide, BotPeerConfirmed, BotPeerConfirmedBot, BotPeerContactState, BotPeerCreateRequest, BotPeerDenyTarget, BotPeerEffect, BotPeerErrorCode, BotPeerHalfStep, BotPeerHostsState, BotPeerHttp, BotPeerHttpCall, BotPeerKeyInfo, BotPeerMethod, BotPeerNextAction, BotPeerOtpProvider, BotPeerPair, BotPeerPairingResult, BotPeerPairList, BotPeerPausedReason, BotPeerProgress, BotPeerPropagation, BotPeerRemoveReason, BotPeerRemoveResult, BotPeerSide, BotPeerSideCleanup, BotPeerSideView, BotPeerStatus, BotPeerStep, BotPeerStoppedStep, BotPeerTransport, BotPeerClock, BotPeerVerificationOptions, BotPeerVerificationRequest, BotPeerVerificationStep, BotPeerView, BotRef, ListBotPeersOptions, ResumeBotPeerOptions, SetBotMessagingOptions, } from './bot-peers.js';
export { PipeMedia, mediaStreamToReadableStream } from './pipe-media.js';
export type { PipeMediaConfig, MediaSession, ReceiveSession, ShareScreenOptions, ShareWebcamOptions, ShareAudioOptions, ReceiveMediaOptions, PipePage, PipePageOptionsMap, PipeOpenPageOptions, PipeSendPageOptions, PipeSharePageOptions, PipeReceivePageOptions, PipeVideoPageOptions, PipeNoscriptPageOptions, } from './pipe-media.js';
export { PipeBrowser, PipeTransferError } from './pipe-browser.js';
export type { PipeBrowserConfig, PipeSendData, PipeSendFileOptions, PipeSendFileResult, PipeUploadProgress, PipeStatusMessage, PipeReceiveOptions, PipeReceiveResult, PipeDownloadOptions, PipeDownload, PipeProgressEvent, PipeStatus, } from './pipe-browser.js';
export { pipeTransportFromClient } from './pipe-transport.js';
export { PipeWsError, PIPE_WS_MAX_MESSAGE_BYTES } from './pipe-ws.js';
export type { PipeDuplex, PipeConnectOptions } from './pipe-ws.js';
export type { PipeTransport, PipeTransportRequest } from './pipe-transport.js';
export { CurlChannel, CurlChannelStream, createCurlFetch, ChannelError as CurlChannelError, AbortError as CurlAbortError, createAbortError as createCurlAbortError, SSE_EVENT_QUEUE_CAP as CURL_SSE_EVENT_QUEUE_CAP, MAX_INBOUND_FRAME_BYTES as CURL_MAX_INBOUND_FRAME_BYTES, } from './curl-channel-client.js';
export type { CurlRequest, ExecutionMode as CurlExecutionMode, SseEvent as CurlSseEvent, ChannelHello as CurlChannelHello, ChannelHooks as CurlChannelHooks, ChannelOptions as CurlChannelOptions, ReconnectOptions as CurlChannelReconnectOptions, RequestOptions as CurlChannelRequestOptions, CurlFetch, CurlFetchOptions, ChannelClientMessage as CurlChannelClientMessage, ChannelServerMessage as CurlChannelServerMessage, } from './curl-channel-client.js';
export type { CurlChannelHelperOptions } from './curl-channel-helper.js';
export { buildEmbedUrl, getEmbedCatalog, listEmbedViews, deriveComputersDomain, EmbedValidationError, } from './embeds/runtime.js';
export type { EmbedErrorCode, EmbedParamValue, EmbedQuery, EmbedComputerTarget, EmbedAliasTarget, EmbedTarget, EmbedBuildOptions, EmbedBuildContext, } from './embeds/runtime.js';
export { createEmbeds } from './embeds/attach.js';
export type { HoodyEmbeds, EmbedTargetArg, EmbedsHost } from './embeds/attach.js';
export type { EmbedKit, EmbedViewId, EmbedViewParams, EmbedViewQuery, EmbedWrapperOptions, EmbedWrappers, EmbedsCatalog, } from '../generated/embeds.generated.js';
export { UsbError } from './usb-service.js';
export type { UsbDevice, UsbErrorCode, UsbService, UsbShare, UsbShareEnd, UsbShareInfo, UsbShareOptions, } from './usb-service.js';
