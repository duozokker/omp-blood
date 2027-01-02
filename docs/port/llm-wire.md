# LLM wire

`packages/ai` turns one `Context` (system prompt, messages, tools) plus a catalog `Model` into provider wire requests and turns the replies back into one `AssistantMessage`, streamed as `AssistantMessageEvent`s. `streamSimple` is the entry: it wraps the request in the loop guard, credential rotation, markup defusing and the in-flight limiter, maps the unified options to the provider's options, and dispatches on `model.api` (or a provider hook, or the `pi-native` gateway transport). Every provider first rewrites history (`transform-messages`), sanitizes tool schemas for its dialect, then emits the same event sequence and sets `stopReason`, `usage`, `errorMessage`, `errorStatus` and the `errorId` bit flags that retry, fallback and compaction read. A port must get four things right first: the event and message shapes (they are persisted in sessions), history replay per provider (signatures, ids, orphaned tool calls), the error classification bits, and SSE/partial-JSON parsing with its timeouts and replay-safe retries.

## Contracts

- `StopReason` = `stop | length | toolUse | error | aborted`. Roles: `user`, `developer`, `assistant`, `toolResult`.
- Content blocks: `text{text,textSignature?}`, `thinking{thinking,thinkingSignature?,itemId?,summary?,narration?,titles?,duration?}`, `redactedThinking{data}`, `fallback{from,to}`, `anthropicServerTool{block}`, `image{data,mimeType,detail?,providerFile?,url?,original?}`, `audio{data,mimeType,format?}`, `video{videoId,sourcePath,mimeType,preview?,data?,metadata?}`, `toolCall{id,name,arguments,thoughtSignature?,intent?,rawBlock?,customWireName?,namespace?,providerMetadata?}` (`packages/ai/src/types.ts:1279`).
- `AssistantMessage`: `content, api, provider, model, usage, stopReason, timestamp(ms)` plus optional `credentialId, responseId, requestId, upstreamProvider, upstreamModel, serviceTier, stopDetails, errorMessage, errorStatus, errorId, errorModelScoped, errorRequiresCompaction, disabledFeatures, inputTransformations, requestControls, responsesToolControls, providerPayload, duration, ttft, providerRetries` (`types.ts:1943`).
- `ToolResultMessage`: `toolCallId, toolName, content[], details?, isError, prunedAt?, compactedAt?, collapsedAt?, collapsedStub?, useless?, noop?`.
- `Usage`: `input, output, cacheRead, cacheWrite, totalTokens, cost{input,output,cacheRead,cacheWrite,total}` (USD), plus provider extras (reasoning tokens, premium requests, server tool counts) from `pi-catalog`.
- Events: `start`, `text_start|delta|end`, `thinking_start|delta|end`, `image_end`, `toolcall_start|delta|end`, `done{reason: stop|length|toolUse, message}`, `error{reason: aborted|error, error}`; content events carry `contentIndex` and `partial`.
- `Tool`: `name, description, parameters (JSON Schema), strict?, deferLoading?, customFormat{syntax: lark|regex, definition}?, customWireName?, native{computer|video_read}?, editPayload?, examples?`.
- `ToolChoice`: `auto|none|any|required`, `{type:"function",name}`, `{type:"function",function:{name}}`, `{type:"tool",name}`, `{type:"computer"}`.
- `errorId` bits: class `0x1000`, ThinkingLoop `0x10000`, Transient `0x20000`, Timeout `0x40000`, UsageLimit `0x80000`, StaleResponsesItem `0x100000`, MalformedFunctionCall `0x200000`, ProviderFinishError `0x400000`, ContextOverflow `0x800000`, AuthFailed `0x1000000`, SilentAbort `0x2000000`, UserInterrupt `0x4000000`, Abort `0x8000000`, Grammar `0x10000000`, FastModeUnsupported `0x20000000`, OAuthExpiry `0x40000000`, PayloadRejected `0x80000000`, EmptyResponse `0x2000`, AccountPolicy `0x4000`, ContentBlocked `0x8000`, CacheControlUnsupported `0x800`, RetriesExhausted `0x400`. An id without the class bit is a raw HTTP status (`error/flags.ts:22`).
- `ServiceTier` = `auto|default|flex|scale|priority|ultrafast`, chosen per family `openai|anthropic|google|devin`. `CacheRetention` = `none|short|long`.
- `Model.api` values dispatched: `anthropic-messages, openai-completions, openai-responses, openrouter, azure-openai-responses, openai-codex-responses, google-generative-ai, google-vertex, google-interactions, bedrock-converse-stream, ollama-chat, kiro-api, cursor-agent, devin-agent, antigravity-acp, apple-foundation-models, gitlab-duo-agent`; `transport: "pi-native"` bypasses all of them.

## Reuse

Blood (`$S/blood`):
- `pkg/http`: client (`client/client.blood`), SSE decoding (`sse.blood`), SSE writing for the wire servers (`sse_writer.blood`), WebSocket client (`client/ws_client.blood`), HTTP/2 (`h2/`), server (`server/`).
- `pkg/tls`: TLS 1.3 for client and WebSocket.
- `pkg/proto` (`reader.blood`, `writer.blood`, `types.blood`): protobuf for Cursor and Devin; `pkg/grpc` (`envelope.blood`, `compression.blood`) has length-prefixed framing close to Connect.
- `std/json`: parsing and writing, incremental framer (`framer.blood`), schema emission (`schema.blood`, emission only, not validation).
- `std/crypto` (`sha256.blood`, `hmac.blood`) and `pkg/crypto` for SigV4 and service-account signing (`pkg/tls/rsa_sign.blood`); `std/compress/gzip` for Devin and request compression.
- `std/url` for base URL handling.

Sister port (`~/.t3/scratch/2026-12-31-how-many-locs-is-https-e87448c1/packages`):
- `llm/wire/`: Anthropic (`anthropic.blood`, `anthropic_request.blood`, `anthropic_stream.blood`), Responses (`responses.blood`, `responses_input.blood`, `responses_stream.blood`, `responses_text.blood`), Bedrock (`converse.blood`, `converse_request.blood`, `aws.blood` with SigV4 and event-stream frames), Gemini (`gemini.blood`, `gemini_request.blood`, `vertex_auth.blood`), `azure_auth.blood`, `args.blood` (JSON closing and repair, runaway watch), `think.blood` (inline think tags), `replay.blood`, `effort.blood`, `schema.blood`, `image.blood`, `speech.blood`, `value.blood`.
- `llm/`: chat completions (`chat_request.blood`, `chat_stream.blood`, `chat_quirks.blood`, `chat_timeouts.blood`), `events.blood` (SSE stream with watchdog), `retry*.blood`, `error.blood`, `route*.blood`, Codex (`provider_codex.blood`, `provider_codex_rpc.blood`), `ollama.blood`, `provider_proxy*.blood` (serving a wire API locally).
- `web/transcription.blood`, `web/images.blood`, `web/image_providers.blood`, `web/fal_images.blood`, `dashboard/speech.blood`.
- `tools/guards.blood` and `mcp/guard.blood`: tool call loop and result guards.

Not found in either by file name: dialect scanners, embeddings, rerank and video clients, Cursor, Devin, GitLab Duo, Kiro and Antigravity transports, a JSON Schema validator.

## Assets

Paths are below `packages/ai/src`; sizes in bytes. Copy verbatim.

- `dialect/`: `anthropic.md` 1444, `deepseek.md` 1357, `gemini.md` 1482, `gemma.md` 1523, `glm.md` 1495, `harmony.md` 1431, `hermes.md` 993, `kimi.md` 1408, `minimax.md` 1478, `prompt-template.md` 301, `qwen3.md` 1123, `xml.md` 1169
- `images/`: `antigravity-cli-agent.md` 214, `antigravity-cli-request.md` 203, `codex-format-directive.md` 144
- `judgment/`: `openai-decisions-predicate.md` 114, `text-judge-retry.md` 168, `text-judge-state.md` 540, `text-judge.md` 1525
- `prompts/`: `thinking-loop-continuation.md` 420, `thinking-planning-continuation.md` 523, `thinking-probe.md` 50
- `prompts/judge/`: `systemone.json` 68
- `providers/`: `cursor-dynamic-tools-rule.md` 328, `cursor-external-tool-handoff.md` 166, `gitlab-duo-workflow-chatml-note.md` 485
- `providers/antigravity-cli/`: `agent.md` 175, `late-tool-result.md` 269, `resume-turn.md` 245, `tool-result-block.md` 112, `tool-result-reference.md` 206, `transcript.md` 237
- `providers/kiro/prompts/`: `continuation.md` 30, `historical-tool-description.md` 35, `joined-content.md` 64, `tool-result-truncated.md` 164
- `utils/`: `glyph-notice.md` 597
- `providers/cursor/proto/agent.proto` 120817 (Cursor wire schema)
- `providers/devin/proto/`: 52 `.proto` files, 700988 bytes in total (Devin wire schema)
- Tables written in code rather than files, to copy as data: Claude Code fingerprint and headers (`providers/claude-code-fingerprint.ts`, `providers/anthropic-headers.ts`), error classification patterns (`error/flags.ts`, `error/rate-limit.ts`), stream markup tokens (`utils/stream-markup-healing.ts`), Cursor error status table (`providers/cursor.ts`).

## Rows

### Dispatch, keys and options

- [x] WIRE-001 (P1) `streamSimple`/`completeSimple` accept `apiKey` as a string or a resolver; with neither a stored nor an environment key (and the provider not `allowsMissingApiKey`, Vertex or Bedrock) they fail with a MissingApiKey error naming the provider. packages/ai/src/stream.ts:623
- [ ] WIRE-002 (P1) Dispatch order: `transport: "pi-native"` first, then a provider stream hook, then an extension-registered custom API, then Vertex/Bedrock, then keyless providers, then `gitlab-duo`, `gitlab-duo-agent`, Kimi Code endpoint, `synthetic`, else the `model.api` switch. packages/ai/src/stream.ts:1157
- [x] WIRE-003 (P1) An unknown `model.api` fails with `Unhandled API: <api>` (`Unhandled API in mapOptionsForApi: <api>` from the option mapper). packages/ai/src/stream.ts:750
- [x] WIRE-004 (P1) A provider disabled by its auth rules is never called, even with an explicit key. packages/ai/src/stream.ts:596
- [x] WIRE-005 (P1) Without a `sessionId`, `streamSimple` generates a random UUID for the request. packages/ai/src/stream.ts:840
- [x] WIRE-006 (P1) The default `maxTokens` is `options.maxTokens ?? model.maxTokens`; with `cacheReplay` on a Responses surface it is 16. packages/ai/src/stream.ts:1664 Tests — `WIRE-006 Responses defaults to the model limit and replay overrides both limits`.
- [x] WIRE-007 (P1) Sampling options are dropped when `compat.supportsSamplingParams === false` (all seven), and `temperature`/`top_p`/`top_k` individually when the route's allowed list omits them. packages/ai/src/stream.ts:854
- [x] WIRE-008 (P1) Tool choice mapping: Anthropic/Bedrock `required`→`any`, named → `{type:"tool",name}`; OpenAI `any`→`required`, named → `{type:"function",function:{name}}`; Google `required`→`any`, named → `{mode:"ANY",allowedFunctionNames:[name]}`; `computer` maps to nothing. packages/ai/src/stream.ts:1378
- [x] WIRE-009 (P1) A requested effort is clamped/mapped to the model: listed efforts pass, `compat.reasoningEffortMap`/`thinking.effortMap` entries pass, an unsupported one raises the catalog's unsupported-effort error; a model with `reasoning` but no `thinking` metadata sends no effort. packages/ai/src/stream.ts:1472
- [x] WIRE-010 (P1) Without a requested effort (or with `disableReasoning`/`forceReasoningOff`) unverified thinking controls stay off the wire. packages/ai/src/stream.ts:912
- [x] WIRE-011 (P1) Models with mandatory reasoning (`thinking.requiresEffort`, not `suppressWhenOff`) clamp "off" to the default/lowest supported effort. packages/ai/src/stream.ts:1517
- [x] WIRE-012 (P1) Anthropic thinking budgets by effort: minimal 1024, low 4096, medium 8192, high 16384, xhigh 32768, max 32768; `thinkingBudgets[effort]` overrides; a budget <= 0 disables thinking. packages/ai/src/stream.ts:1322
- [x] WIRE-013 (P1) With a caller `maxTokens` the thinking budget is added on top (capped at the model max; 64000 when the caller gave none on budget models); if the cap leaves less than budget+4000 the budget shrinks, and below 1024 thinking is disabled. packages/ai/src/stream.ts:1319
- [x] WIRE-014 (P1) `PI_NO_INTERLEAVED_THINKING=1` turns off the interleaved-thinking budget path. packages/ai/src/stream.ts:1320
- [x] WIRE-015 (P1) `hideThinkingSummary` sends Anthropic `thinking.display: "omitted"` and no Responses reasoning summary; else `thinkingTitles` → `titles`, then `thinkingProgressUpdates` → `updates`. packages/ai/src/stream.ts:1721
- [x] WIRE-016 (P1) Google thinking: `google-level` models send a thinking level and grow `maxOutputTokens` by the effort budget; budget models send `thinkingBudget` (custom, catalog, else -1 dynamic), shrink it to `maxTokens-1024`, and turn thinking off if that is <= 0. packages/ai/src/stream.ts:1573
- [x] WIRE-017 (P1) Thinking off on Google sends budget 0 for budget models that allow it, level `MINIMAL` for suppress-when-off level models. packages/ai/src/stream.ts:1494
- [x] WIRE-018 (P1) API `openrouter` goes to the Responses adapter unless `PI_OPENROUTER_RESPONSES=0`, which selects chat completions. packages/ai/src/stream.ts:668
- [x] WIRE-019 (P1) `resolveHeaders` models resolve their headers before every request, including retries. packages/ai/src/stream.ts:512
- [x] WIRE-020 (P2) Bedrock-Claude budgets: minimal 1024, low 2048, medium 8192, high 16384, xhigh 16384, max 32768; the output cap is raised to budget+1024 when possible, else the budget is cut to cap-1024. packages/ai/src/stream.ts:1359
- [ ] WIRE-021 (P2) Effort `persistent` is allowed only on Codex models that support it (`Persistent reasoning requires a supported Codex model`); with reasoning disabled it is cleared. packages/ai/src/stream.ts:1461
- [ ] WIRE-022 (P2) Explicit OpenAI prompt caching on a model without `supportsPromptCacheBreakpoints` fails with `OpenAI explicit prompt caching is unsupported for <provider>/<id>; enable compat.supportsPromptCacheBreakpoints only for a compatible endpoint.` packages/ai/src/stream.ts:1565
- [ ] WIRE-023 (P2) `providers.maxInFlightRequests[provider]` (floored, >=1), capped by the auth rule's plan ceiling, queues requests FIFO per process and through an installed cross-process slot broker; aborting while queued rejects with `Provider request aborted before dispatch`. packages/ai/src/stream.ts:255
- [ ] WIRE-024 (P2) Plan-capped providers queue per credential: lane `shared:<provider>:<first 22 chars of base64url sha256 of the bearer>` (`anonymous` without one). packages/ai/src/stream.ts:235
- [ ] WIRE-025 (P2) `requiresGlyphTokenization` models get the request glyph-encoded and the reply (and Cursor exec calls) decoded. packages/ai/src/stream.ts:571
- [ ] WIRE-026 (P2) Vertex-hosted OpenAI/Anthropic endpoints authenticate with an ADC bearer, substitute `{project}`/`{location}` in the URL, strip `/v1/messages` or `/chat/completions` after `:streamRawPredict`, and for Claude replace body `model` with `anthropic_version: "vertex-2023-10-16"`. packages/ai/src/stream.ts:431
- [ ] WIRE-027 (P2) A model-configured Bedrock `User-Agent` is forwarded to the pi-native gateway unless the caller set one; Bedrock guardrail fields and merged `requestMetadata` travel with it. packages/ai/src/stream.ts:941

### Credential rotation and auth retry

- [x] WIRE-028 (P1) Before anything replay-unsafe was emitted (only `start` buffered), a 401, a 403 (not a concurrency cap), a usage limit or a model-entitlement denial asks the key resolver for another credential and re-sends; after the first content event the error is surfaced. packages/ai/src/stream.ts:970
- [x] WIRE-029 (P1) Signed-content rejections, "client access disabled" messages and the OpenCode free-tier gate never rotate credentials. packages/ai/src/stream.ts:784
- [x] WIRE-030 (P1) A resolver that throws fails with `Failed to resolve API key for provider <p>: <cause>`; a sealed-credential error passes through unchanged. packages/ai/src/stream.ts:1078
- [x] WIRE-031 (P1) When every credential fails, the most informative of the failures is reported and its buffered events are flushed first. packages/ai/src/stream.ts:1115
- [ ] WIRE-032 (P2) Each attempt's `credentialId` is stamped on the partial and final message; a credential known not to offer the requested service tier has the tier withheld and `disabledFeatures` records it. packages/ai/src/stream.ts:981
- [ ] WIRE-033 (P2) An aborted signal stops rotation and emits the captured failure. packages/ai/src/stream.ts:1098

### Event stream, timeouts and aborts

- [ ] WIRE-034 (P1) Events are delivered in push order; `done`/`error` resolves `result()`; pushes after the terminal event are dropped; ending without a result fails with `Stream ended without a final result`. packages/ai/src/utils/event-stream.ts:19
- [x] WIRE-035 (P1) Each thinking block gets `duration` (ms from `thinking_start` to `thinking_end`) on the partial and final message. packages/ai/src/utils/event-stream.ts:240
- [x] WIRE-036 (P1) Every error message is classified (`errorId`) as it enters the stream. packages/ai/src/utils/event-stream.ts:243
- [x] WIRE-037 (P1) First-event timeout default 900000 ms: `streamFirstEventTimeoutMs`, else `PI_STREAM_FIRST_EVENT_TIMEOUT_MS`; 0 disables; error `Provider stream timed out while waiting for the first event`. packages/ai/src/providers/register-builtins.ts:44
- [x] WIRE-038 (P1) Idle timeout default 900000 ms: `streamIdleTimeoutMs`, else `compat.streamIdleTimeoutMs`, else `PI_STREAM_IDLE_TIMEOUT_MS`/`PI_OPENAI_STREAM_IDLE_TIMEOUT_MS`; 0 disables; error `Provider stream stalled while waiting for the next event`; `start` events do not count as progress. packages/ai/src/providers/register-builtins.ts:43
- [x] WIRE-039 (P1) OpenAI-family timeouts: `PI_OPENAI_STREAM_FIRST_EVENT_TIMEOUT_MS` wins, and the first-event budget is never below the idle budget. packages/ai/src/utils/idle-iterator.ts:80
- [x] WIRE-040 (P1) Time the consumer spends on local work the provider waits for (tool bridges) does not count as provider silence. packages/ai/src/utils/event-stream.ts:207
- [x] WIRE-041 (P1) A caller abort yields an `error` event with `stopReason: "aborted"`, message = the abort reason text or `Request was aborted`, zero usage and the Abort flag. packages/ai/src/providers/register-builtins.ts:175
- [x] WIRE-042 (P1) Aborting `stallSignal` ends the request as a retryable stream-timeout error, not a caller abort. packages/ai/src/providers/register-builtins.ts:106 Tests — `events: without a limit before the first one, the one between events still counts`, `raw bytes: the limit before the first event counts until the answer begins, then the one between events`.
- [x] WIRE-043 (P2) Google Interactions uses 300000 ms for both timeouts. packages/ai/src/providers/register-builtins.ts:81
- [x] WIRE-044 (P2) `onProviderRetry` receives `{at, attempt, maxAttempts?, status?, reason (first line, 200 chars), delayMs}`; observer errors are ignored. packages/ai/src/utils/retry-wait.ts:15
- [ ] WIRE-045 (P3) Extensions can register custom API streams and replace the Bedrock/Cursor implementation; `createAssistantMessageEventStream()` is public. packages/ai/src/providers/register-builtins.ts:30

### Retry

- [x] WIRE-046 (P1) A provider stop with no text/tool call/image, `usage.output <= 1`, no error and not `pause_turn`/`compaction` is retried up to 2 times with 500 ms, 1000 ms backoff, unless `acceptEmptyResponse`. packages/ai/src/utils/empty-completion-retry.ts:29
- [x] WIRE-047 (P1) A replay-safe retry only happens while nothing meaningful (non-empty delta/end or image) was forwarded; earlier events are buffered and dropped with the failed attempt. packages/ai/src/utils/empty-completion-retry.ts:49
- [x] WIRE-048 (P1) Discarded attempts that billed tokens are reported through `onDiscardedAttempt(message, "empty-completion"|"provider-error")`. packages/ai/src/utils/empty-completion-retry.ts:234
- [x] WIRE-049 (P1) Provider-retryable = not a usage limit/policy refusal/retries-exhausted/blocked/payload error; `x-should-retry: true|false` decides; other 4xx except 408/429 are final (except the Aliyun multimodal 400); else transient transport, stream-parse, socket-drop, envelope and errno patterns retry. packages/ai/src/error/retryable.ts:55
- [x] WIRE-050 (P1) Retry delay hints: the largest of `retry-after-ms`, `retry-after` (seconds or HTTP date), `x-ratelimit-reset-ms`, `x-ratelimit-reset` (epoch or delta) is used, and appended to the message as ` retry-after-ms=N`. packages/ai/src/utils/retry-after.ts:45
- [x] WIRE-051 (P1) A server delay above `maxRetryDelayMs` (default 60000, 0 = no cap) fails at once with the delay in the error so the caller handles it. packages/ai/src/types.ts:794
- [x] WIRE-052 (P2) `maxHttpAttempts` caps HTTP attempts for chat completions, Responses SSE and Anthropic. packages/ai/src/types.ts:746
- [x] WIRE-053 (P2) A `x-ratelimit-limit-*: 0` header is reported as `(<header>: 0 — this plan grants no allowance for the model; switch models or upgrade the plan)`. packages/ai/src/error/rate-limit.ts:155

### Error classification and messages

- [x] WIRE-054 (P1) Context overflow is flagged by the provider code `context_length_exceeded|context_window_exceeded|model_context_window_exceeded` or by any of the listed message patterns (Anthropic "prompt is too long", Bedrock, OpenAI "exceeds the context window", Google, xAI, Groq, OpenRouter, llama.cpp, LM Studio, MiniMax, Kimi, Ollama, message-count caps), but not on 429/402. packages/ai/src/error/flags.ts:101
- [x] WIRE-055 (P1) `400 (no body)`/`413 (no body)` and a 400 `read body failed` count as overflow. packages/ai/src/error/flags.ts:172
- [x] WIRE-056 (P1) A 413 or "payload/entity too large"/byte-limit message without token wording is PayloadRejected: never retried and not treated as token overflow. packages/ai/src/error/flags.ts:174
- [x] WIRE-057 (P1) Transient: 429, 5xx, errno codes, overload/capacity/rate-limit/network/timeout wording; a terminal 4xx on the outer error keeps wrapped transport phrases non-retryable. packages/ai/src/error/flags.ts:253
- [x] WIRE-058 (P1) Usage limit: quota/balance/spend/subscription-cap wording (English and Chinese), `usage_limit_reached`, `insufficient_quota`, 402 billing bodies, opaque 429; concurrency caps and TPM/RPM throttles are transient instead. packages/ai/src/error/rate-limit.ts:423
- [x] WIRE-059 (P1) Rate-limit reasons and backoffs: quota 30 min, rate limit 30 s, concurrency 5 s, capacity 45 s + up to 30 s jitter, server error 20 s, unknown 30 min. packages/ai/src/error/rate-limit.ts:17
- [x] WIRE-060 (P1) Google `RESOURCE_EXHAUSTED` bodies are read from `ErrorInfo`/`QuotaFailure`/`RetryInfo` (per-day or zero quota = exhausted; per-minute = rate limit unless the delay is >= 5 min). packages/ai/src/error/rate-limit.ts:182
- [x] WIRE-061 (P1) 401/403 are AuthFailed, except a 403 concurrency cap. packages/ai/src/error/flags.ts:255
- [x] WIRE-062 (P1) HTTP status is taken from `status`/`statusCode`/`errorStatus`/`response.status`/cause (depth 2), else parsed from message text (`status: N`, `HTTP N`, `API error (N)`, ...). packages/ai/src/error/flags.ts:581
- [x] WIRE-063 (P1) `retriable(id)` is false for content-blocked, payload-rejected, retries-exhausted or replay-unsafe turns; true for transient, usage limit, thinking loop, stale item, provider finish error, empty response, malformed function call. packages/ai/src/error/flags.ts:600
- [x] WIRE-064 (P1) A transient failure with `x-should-retry: false` gets RetriesExhausted. packages/ai/src/error/finalize.ts:110
- [x] WIRE-065 (P1) A blank provider error becomes `<provider> request failed: HTTP <status>, <code>, <cause>` (`... HTTP <status> (no body)` for a usage limit). packages/ai/src/error/finalize.ts:130
- [x] WIRE-066 (P1) Lost connections read `connection lost after <t>, <n>MB request body, no response received` and `Connection error: <cause>.`/`Request timed out.` packages/ai/src/error/classes.ts:255
- [x] WIRE-067 (P1) HTTP error detail comes from `error.message` / `error` / `message` of the body, else the raw text; the machine code from `error.code`/`type`. packages/ai/src/error/classes.ts:53
- [x] WIRE-068 (P1) HTML error pages are summarized to the `<title>` (or stripped text, max 200 chars; `HTTP <n> HTML error page`). packages/ai/src/error/html-body.ts:43
- [x] WIRE-069 (P1) Errors delivered inside a 200 stream are turned into HTTP-like errors: known codes map to 429/503, message `<status> <detail> (<code>)`, detail stripped of tags/control chars and capped at 4096; quota/invalid-request/context codes are not retryable. packages/ai/src/error/body-error.ts:275
- [ ] WIRE-070 (P2) Account-policy denials (Codex `cyber_policy` / ChatGPT-account model refusal, Cursor plan, Anthropic `oauth_not_allowed_for_organization`/`permission_error`, Google AI plan required, Gemini verification) flag AccountPolicy so another account is tried. packages/ai/src/error/flags.ts:267
- [x] WIRE-071 (P2) Strict-tool/grammar rejections, fast-mode-unsupported and `cache_control` rejections get their own flags so the provider drops that feature and retries. packages/ai/src/error/flags.ts:418
- [x] WIRE-072 (P2) Model-entitlement denials (including `Unknown model ID: X`, per-user quota model refusal) rotate credentials only when the named model matches the requested one. packages/ai/src/error/flags.ts:1154
- [x] WIRE-073 (P2) A limit worded "limit for this model" blocks only that model on the credential (`errorModelScoped`). packages/ai/src/error/rate-limit.ts:635
- [ ] WIRE-074 (P2) OAuth refresh failures are definitive on `invalid_grant|invalid_token|unauthorized_client|revoked|refresh token expired` or a non-transient 401. packages/ai/src/error/flags.ts:510
- [ ] WIRE-075 (P2) Provider-specific error text is rewritten: GitHub Copilot, ClinePass, llama.cpp malformed tool JSON (`Local Ollama model emitted malformed tool-call JSON ...`), OpenCode free-tier gate. packages/ai/src/error/format.ts:41
- [ ] WIRE-076 (P2) Network failures are labelled offline / unreachable / refused / tls with host and code. packages/ai/src/error/network-cause.ts:14

### Service tier and premium accounting

- [x] WIRE-077 (P2) Family of a model: Devin lane models → `devin`; OpenRouter/Stencil by model class; `openai`/`openai-codex` → openai; `anthropic-messages` → anthropic; `google`/`google-vertex` → google; OpenAI models on other relays (not Fireworks, not Copilot) → openai. packages/ai/src/types.ts:244
- [x] WIRE-078 (P2) `service_tier` is sent only where realized: never `auto`; OpenAI all; OpenRouter flex/scale/priority; Google flex/priority; Vertex/Fireworks priority; Codex gates `priority`/`scale`/`ultrafast` by the model's advertised list; unsupported `ultrafast` degrades to `priority`. packages/ai/src/types.ts:309
- [ ] WIRE-079 (P2) Anthropic `priority` becomes `speed:"fast"` on first-party hosts; fast-mode SKUs always send it; Stencil never. packages/ai/src/types.ts:184
- [ ] WIRE-080 (P2) A served/realized `priority` (and OpenAI `ultrafast`) counts 1 premium request; cost multiplier is the catalog's `serviceTierCost`, else 0.5 flex / 2 priority for OpenAI. packages/ai/src/types.ts:474
- [x] WIRE-081 (P2) Legacy persisted scalar tiers load as family maps: `priority` → openai+anthropic+google, `openai-only`, `claude-only`, other values → openai; echoed `fast` parses as `priority`. packages/ai/src/types.ts:508

### Tool argument validation

- [x] WIRE-082 (P1) Calling an unknown tool raises the tool-not-found error for that name. packages/ai/src/utils/validation.ts:1972
- [x] WIRE-083 (P1) Arguments that did not parse fail with `Validation failed for tool "X": Tool call arguments are not valid JSON.\nParse Error: …\nRaw JSON:\n…` (raw JSON bounded). packages/ai/src/utils/validation.ts:2024
- [x] WIRE-084 (P1) Final failure text: `Validation failed for tool "X":\n<issues>` + `\n\nExpected parameters: a (required), b (optional)` (only for missing/unknown root argument) + `\n\nReceived arguments:\n<pretty JSON>`, strings cut at 256 chars with `… [truncated N chars]`; `{original, normalized}` when repairs changed them. packages/ai/src/utils/validation.ts:2168
- [x] WIRE-085 (P1) Repair rounds are limited to 5 and run only after the first validation fails (except the always-on normalizations). packages/ai/src/utils/validation.ts:1963
- [x] WIRE-086 (P1) Optional fields sent as `null`/`"null"` are removed, optional `""` removed only when the property schema rejects it, and schema defaults are substituted, even for valid calls. packages/ai/src/utils/validation.ts:708
- [x] WIRE-087 (P1) Numeric strings become numbers, `true/1/yes/on` and `false/0/no/off` become booleans, booleans become 1/0 where a number is expected, scalars become strings, objects are JSON-stringified when only a string is accepted. packages/ai/src/utils/validation.ts:76
- [x] WIRE-088 (P1) JSON-string containers are parsed where an object/array is expected (nesting up to 3); a non-array value where an array is required is wrapped in an array. packages/ai/src/utils/validation.ts:395
- [x] WIRE-089 (P1) Nearly-valid JSON strings are healed by deleting or swapping one bracket within the last 7 characters; raw control characters and literal escapes in strings are repaired. packages/ai/src/utils/validation.ts:362
- [x] WIRE-090 (P1) Unknown keys in closed schemas are dropped (kept for tools with their own lenient refusal). packages/ai/src/utils/validation.ts:1611
- [x] WIRE-091 (P1) Trailing CR/LF is trimmed from `path, paths, file, file_path, filePath, filepath, url, uri, title, label`, never inside `content, input, body, text, command, code, payload`. packages/ai/src/utils/validation.ts:1029
- [x] WIRE-092 (P1) A tool with one required string parameter adopts the only other string field when the model misnamed it (not when ambiguous). packages/ai/src/utils/validation.ts:1364
- [x] WIRE-093 (P1) Double-JSON-encoded keys (`"\"op\""`) are unwrapped (depth 3) and enum strings are whitespace-trimmed to match. packages/ai/src/utils/validation.ts:1134
- [x] WIRE-094 (P2) Flattened keys like `questions[0].id` are rebuilt into arrays/objects (index limit 100000). packages/ai/src/utils/validation.ts:1408
- [x] WIRE-095 (P2) A JSON-stringified array for a `string | string[]` field is decoded. packages/ai/src/utils/validation.ts:1278
- [ ] WIRE-096 (P2) A custom-format tool called as a JSON function has its `input` read through the custom format. packages/ai/src/utils/validation.ts:2037
- [x] WIRE-097 (P2) Leaked `<arg_key>/<arg_value>` markup inside a string argument is split back into the separate arguments when validation fails. packages/ai/src/utils/validation.ts:1941

### Tool schema normalization

- [x] WIRE-098 (P1) Zod/ArkType/JSON Schema tool parameters are turned into wire JSON Schema: empty schemas normalized, nullable-scalar `anyOf` collapsed, const unions folded to enums, declared objects closed, root exclusive-required unions flattened. packages/ai/src/utils/schema/wire.ts:600
- [x] WIRE-099 (P1) OpenAI strict mode: every object gets `additionalProperties:false` and all keys required; optional ones become nullable (`anyOf` with `{type:"null"}`); validation keywords are stripped and `default` is appended to the description as ` (default: X)`; `const` becomes `enum`. packages/ai/src/utils/schema/normalize.ts:1649
- [x] WIRE-100 (P1) A schema that cannot be made strict is sent unchanged with `strict:false`; `strict:true` only when enforcement succeeded; an explicit `tool.strict:false` stays on the wire where the provider allows the key. packages/ai/src/utils/schema/normalize.ts:2073
- [x] WIRE-101 (P1) `PI_NO_STRICT` disables strict mode everywhere and keeps the `strict` key off the wire. packages/ai/src/utils/schema/adapt.ts:14
- [x] WIRE-102 (P1) OpenAI Responses schemas: `oneOf`, unsupported regex lookarounds (`(?=`, `(?!`, `(?<=`, `(?<!`) and `unevaluatedItems` are rewritten or removed; unsupported `patternProperties` patterns fall back to `.*`; bare open objects are kept valid. packages/ai/src/utils/schema/normalize.ts:1188
- [x] WIRE-103 (P1) Google schemas drop the unsupported keyword set, turn `type:["T","null"]` into `nullable`, multi-types into `anyOf`, `const` into `enum`, add `properties:{}` to bare objects, and append dropped constraints to the description as `{key: value}`. packages/ai/src/utils/schema/normalize.ts:858
- [x] WIRE-104 (P1) `$ref`/`$defs` are inlined locally (cycles kept safe) where a provider needs it. packages/ai/src/utils/schema/dereference.ts:123
- [x] WIRE-105 (P1) Tool schemas that fail the strict meta-check report the first violation instead of being sent broken. packages/ai/src/utils/schema/strict-tool-validation.ts:85 Tests — `WIRE-105 invalid enum and const report the first upstream schema path`, `WIRE-105 a reply reports the offending tool once across retries`.
- [x] WIRE-106 (P2) MCP, Moonshot/Kimi (MFJS), Ollama, Cursor and grammar-constrained hosts each have their own sanitizer (keyword sets in `fields.ts`). packages/ai/src/utils/schema/normalize.ts:923
- [x] WIRE-107 (P2) Ollama schemas are reduced to the keywords its template understands, open subschemas widened. packages/ai/src/utils/schema/normalize.ts:1012
- [x] WIRE-108 (P2) Grammar-based hosts get a schema without the keywords their grammar compiler rejects. packages/ai/src/utils/schema/normalize.ts:1102
- [ ] WIRE-109 (P2) Foundation-model (Apple) schemas are converted to its restricted form. packages/ai/src/utils/schema/foundation-models.ts:22
- [ ] WIRE-110 (P2) Tool descriptions and schema descriptions can be stripped (deferred/description-in-prompt modes). packages/ai/src/utils/schema/wire.ts:687

### Loop guards

- [x] WIRE-111 (P1) The loop guard is on unless `PI_NO_THINKING_LOOP_GUARD=1` or `loopGuard.enabled:false`; it cuts a streaming reply with `Thinking loop detected: the model repeated near-identical content (<detail>). Treating as a stream stall and retrying.` and the ThinkingLoop flag. packages/ai/src/utils/thinking-loop.ts:216
- [x] WIRE-112 (P1) Exact-cycle detection: 4096-char tail, checked every 128 chars, units <=60 need >=180 repeated chars, longer (<=1024) need >=1024. packages/ai/src/utils/thinking-loop.ts:97
- [x] WIRE-113 (P1) Semantic detection: >=4 near-identical segments (trigram Jaccard 0.8) among the last 16, or a run of 8 low-novelty segments; code, tables and JSON are excluded; `exactOnly` disables this. packages/ai/src/utils/thinking-loop.ts:117
- [x] WIRE-114 (P1) 16 identical tool calls in a row within one reply are cut as a loop. packages/ai/src/utils/thinking-loop.ts:506
- [x] WIRE-115 (P1) On a cut the request is continued with the reasoning so far plus the `thinking-loop-continuation` (or planning) system interrupt, and usage of both attempts is added. packages/ai/src/utils/thinking-loop.ts:816
- [x] WIRE-116 (P1) Cross-turn guard: identical tool-call turns (keys sorted, intent `i` ignored), or same text with calls differing only in digits, reach a configured threshold and are reported with tool name, count, result (200) and argument (400) summaries. packages/ai/src/utils/tool-call-loop-guard.ts:130
- [x] WIRE-117 (P2) Gemini: 64 consecutive titled planning headers without a tool call cut the reasoning (`loopGuard.toolCallReminder`, default on). packages/ai/src/utils/thinking-loop.ts:445
- [ ] WIRE-118 (P2) Exempt tools reset the count unless the result is `noop` (empty polls count) or `useless`; turns with unresolved calls are counted separately; path and paging arguments keep their digits. packages/ai/src/utils/tool-call-loop-guard.ts:156
- [ ] WIRE-119 (P2) A tool input that repeats a 1..8-line period >=16 times over >=1024 lines or 64 KiB is detected while streaming. packages/ai/src/utils/tool-input-loop.ts:37

### Leaked markup, text tool calls and control tokens

- [x] WIRE-120 (P1) On non-official endpoints, reasoning tags leaked into visible text are moved into thinking blocks while streaming. packages/ai/src/utils/leaked-thinking-stream.ts:96
- [x] WIRE-121 (P1) A tool call written as text (Kimi, DeepSeek DSML, Qwen XML grammars) does not run unless `textToolCalls:true`; it becomes a failed call saying `Nothing ran: this tool call was written as text, not made through the tool-calling interface. …`. packages/ai/src/utils/stream-markup-healing.ts:25
- [x] WIRE-122 (P1) With `textToolCalls` on, a text call lacking the intent argument is still refused. packages/ai/src/utils/stream-markup-healing.ts:29
- [x] WIRE-123 (P1) A healed tool call turns `stop` into `toolUse`. packages/ai/src/utils/leaked-thinking-stream.ts:64
- [x] WIRE-124 (P1) Markup the reply would be parsed for (dialect tags, thinking tags, DeepSeek encoder tokens, edit headers `@@:open|find|rep`) is defused in the request with a zero-width space and restored in the reply (offsets kept in `restoredMarkup`). packages/ai/src/utils/tool-markup-defuse.ts:438
- [x] WIRE-125 (P2) Harmony-dialect models: `<|start|>`-style control tokens in input are escaped. packages/ai/src/utils/harmony-leak.ts:33
- [ ] WIRE-126 (P2) Harmony leaks in replies (`to=functions.X` plus signal classes) are detected, the tool call recovered where possible and an audit event produced. packages/ai/src/utils/harmony-leak.ts:191
- [ ] WIRE-127 (P2) Glyph codec: private-use characters are sent as `⟦Uxxxx⟧` tokens with the `glyph-notice.md` text, literals escaped `⟦E⟧`, and decoded in text, thinking and tool arguments while streaming. packages/ai/src/utils/glyph-codec.ts:61

### HTTP transport, proxy and diagnostics

- [x] WIRE-128 (P1) Proxy per provider from `PI_PROXY_<PROVIDER>` (uppercased, non-alphanumerics `_`) or `PI_PROXY`, else `HTTPS_PROXY`/`HTTP_PROXY`/`ALL_PROXY` (and lowercase). packages/ai/src/utils/proxy.ts:134 Tests — `requests take the proxy that upstream takes`.
- [x] WIRE-129 (P1) Loopback, private, link-local, `*.localhost` and metadata hosts never use a proxy; `NO_PROXY` supports `*`, `.suffix`, `host:port`. packages/ai/src/utils/proxy.ts:63 Tests — `requests take the proxy that upstream takes`.
- [x] WIRE-130 (P1) OpenAI-style streaming POST makes up to 6 attempts, honoring `x-should-retry:false`, zero-allowance 429, `max_parallel_requests` admission rejections and policy refusals as final. packages/ai/src/utils/openai-http.ts:40
- [x] WIRE-131 (P1) Non-2xx becomes `<status> <detail>` (detail <=4096 chars) or `<status> status code (no body)`; non-JSON non-HTML frames in the stream are checked for in-band errors. packages/ai/src/utils/openai-http.ts:238
- [ ] WIRE-132 (P2) Request bodies >=1024 bytes are zstd/gzip compressed for hosts whose catalog rule allows it; a 400/403/415 refusal retries plain and remembers the rejected encoding per origin. packages/ai/src/utils/request-compression.ts:143
- [ ] WIRE-133 (P2) `PI_REQ_DEBUG=1` writes each request and raw response to numbered files with secret headers (`key|token|secret|auth|credential|cookie`) redacted. packages/ai/src/utils/request-debug.ts:6
- [x] WIRE-134 (P2) Rejected requests are dumped under `logs/http-400-requests` (7 days, 64 MiB) and the path is mentioned in the error. packages/ai/src/utils/http-inspector.ts:149
- [ ] WIRE-135 (P2) The delta tunnel (`deltaTunnel`, default off) sends `/messages`, `/responses`, `/chat/completions`, `/pi/stream` requests over a `/v1/tunnel` WebSocket (10 s connect), uploading only the delta. packages/ai/src/utils/tunnel-fetch.ts:7
- [ ] WIRE-136 (P2) `onSseEvent` observes every raw SSE frame (with comments); `onResponse` observes status/headers/request id; `onPayload` may replace the outgoing body; observer errors never break the stream. packages/ai/src/types.ts:976
- [ ] WIRE-137 (P3) Extensions register provider hooks and custom APIs by source id and unregister them together. packages/ai/src/api-registry.ts:80

### One-shot requests, probing and side features

- [ ] WIRE-138 (P2) One-shot side requests retry up to 3 times, 500 ms doubling to 8 s (server delay up to 30 s). packages/ai/src/oneshot-retry.ts:98
- [x] WIRE-139 (P2) Credential retry is bounded at 64 attempts, then the preferred (most informative) error is shown. packages/ai/src/auth-retry.ts:247
- [x] WIRE-140 (P2) Unknown OpenAI-compatible models are probed for thinking controls (45 s, 1024 output tokens; disable probe 128) with the prompt `What is 17 times 23? Answer with only the number.`; the result is cached in the models database. packages/ai/src/thinking-probe.ts:20
- [x] WIRE-141 (P2) Image blocks that are unresolved `blob:sha256:` refs are replaced by `[image omitted: unresolved blob reference]`. packages/ai/src/utils/blob-ref.ts:25
- [ ] WIRE-142 (P2) Narration thinking blocks are presented as answer text to users. packages/ai/src/utils/narration.ts:10
- [ ] WIRE-143 (P3) `/provider` details list provider, API, auth and transport facts. packages/ai/src/provider-details.ts:29


### History replay (transform-messages)

- [x] WIRE-144 (P1) Every assistant tool call gets exactly one result directly after its turn; a missing one is synthesized as `No result provided` (error). packages/ai/src/providers/transform-messages.ts:1675
- [x] WIRE-145 (P1) Errored/aborted turns keep their calls; missing results are synthesized as `aborted` (error). packages/ai/src/providers/transform-messages.ts:1699
- [x] WIRE-146 (P1) Orphaned tool results (call compacted away) become a synthetic user message `<stale-tool-result tool="…" id="…" is-error="true">…</stale-tool-result>`, or are dropped while a call window is open. packages/ai/src/providers/transform-messages.ts:1827
- [x] WIRE-147 (P1) Delayed or duplicate results for one call are sent once. packages/ai/src/providers/transform-messages.ts:1656
- [x] WIRE-148 (P1) Truncated (`length`/`error`/`aborted`) assistant turns with only thinking are dropped; `stop` thinking-only turns stay. packages/ai/src/providers/transform-messages.ts:550
- [x] WIRE-149 (P1) Tool call ids are reduced to `[a-zA-Z0-9_-]{1,64}`; on Anthropic an id still invalid becomes `toolu_<hash>`; results are renamed to match. packages/ai/src/providers/transform-messages.ts:49
- [x] WIRE-150 (P1) Repeated tool call ids get `_dup<N>` suffixes (within the length limit) and their results follow. packages/ai/src/providers/transform-messages.ts:235
- [x] WIRE-151 (P1) Calls with an empty id or a name outside the target's charset/length (default `[a-zA-Z0-9_-]`, 128; Google allows `.:`; declared tool names always pass) are dropped with their results. packages/ai/src/providers/transform-messages.ts:360
- [x] WIRE-152 (P1) Responses composite ids `call_id|item_id` pair by `call_id` across providers. packages/ai/src/providers/transform-messages.ts:79
- [x] WIRE-153 (P1) Thinking signatures are stripped on aborted turns (last block only) and on turns that made calls without `toolUse` (all blocks), except the target's own latest turn. packages/ai/src/providers/transform-messages.ts:1288
- [x] WIRE-154 (P1) Same model: signed thinking replays natively; on signing Anthropic endpoints unsigned same-model thinking is dropped. packages/ai/src/providers/transform-messages.ts:1409
- [x] WIRE-155 (P1) Cross-model reasoning is replayed natively only for the same model on another host (non-summary, target has a plaintext slot), else demoted to text in the target's thinking dialect; Claude-to-Claude unsigned reasoning from non-Anthropic wires is dropped (narration becomes text). packages/ai/src/providers/transform-messages.ts:1402
- [x] WIRE-156 (P1) `redactedThinking` survives only same-model/same-deployment replay; `thoughtSignature` is cleared for another model; assistant images are never replayed. packages/ai/src/providers/transform-messages.ts:1468
- [x] WIRE-157 (P1) Signed thinking from another credential, or before a history rewrite on prefix-binding models, is dropped (non-Claude plain reasoning is kept as text). packages/ai/src/providers/transform-messages.ts:1239
- [x] WIRE-158 (P1) Models without vision get `[image omitted: model does not support vision]` (audio/video have the same kind of placeholder; video may fall back to its preview image). packages/ai/src/providers/vision-guard.ts:15
- [x] WIRE-159 (P2) `server_tool_use`/search results replay only to the same Anthropic provider; `fallback` markers only to Anthropic targets. packages/ai/src/providers/transform-messages.ts:1493
- [x] WIRE-160 (P2) `splitToolCalls` hosts get one assistant message per call followed by its result. packages/ai/src/providers/transform-messages.ts:1871
- [x] WIRE-161 (P2) `foldUserAfterToolResult` hosts get following user text appended to the tool result. packages/ai/src/providers/transform-messages.ts:1904
- [ ] WIRE-162 (P2) With credential redaction on, GitHub/GitLab/OpenAI/Anthropic tokens in outbound history become `[github_token_redacted]` etc. packages/ai/src/providers/transform-messages.ts:856
- [ ] WIRE-163 (P2) Audio is sent inline only to Google, completions and Responses APIs, video only to Google and completions, within a 20 MiB default media budget. packages/ai/src/providers/vision-guard.ts:145

### Anthropic Messages: request, headers and auth

- [x] WIRE-164 (P1) API-key requests to api.anthropic.com send `x-api-key`, `anthropic-version`, `anthropic-dangerous-direct-browser-access: true`, `x-app: cli`, `Accept: text/event-stream`; other hosts get `Authorization: Bearer` (none for the no-auth sentinel); Cloudflare AI Gateway uses `cf-aig-authorization`. packages/ai/src/providers/anthropic-headers.ts:166
- [ ] WIRE-165 (P1) OAuth tokens send `Authorization: Bearer`, the `claude-cli/<version> (external, cli)` User-Agent, `X-Stainless-*` headers, `X-Claude-Code-Session-Id`, a fresh `x-client-request-id` and the Claude Code beta list. packages/ai/src/providers/anthropic-headers.ts:245 (What poses as Claude Code stays out: D19.)
- [ ] WIRE-166 (P1) OAuth beta list: `claude-code-20250219` (agent requests), `oauth-2025-04-20`, interleaved-thinking, context-management, prompt-caching-scope, per-capability betas, effort, extended-cache-ttl, cache-diagnosis, fallback-credit; de-duplicated, comma-joined. packages/ai/src/providers/anthropic-headers.ts:124 (What poses as Claude Code stays out: D19.)
- [ ] WIRE-167 (P1) Caller/model headers cannot override enforced headers (auth, version, beta, User-Agent, x-app, stainless), except per the compat override rule on non-official OAuth hosts. packages/ai/src/providers/anthropic-headers.ts:362 (What poses as Claude Code stays out: D19.)
- [ ] WIRE-168 (P1) OAuth requests prepend a billing system block (`cc_version=<v>.<3 hex>; cc_entrypoint=cli; cch=…;`) and the Claude Code identity block; the `cch` value is computed over the sent body. packages/ai/src/providers/anthropic.ts:536 (What poses as Claude Code stays out: D19.)
- [ ] WIRE-169 (P1) `cch` patching rewrites the `cch=00000` placeholder only in the billing system block. packages/ai/src/providers/anthropic.ts:556 (What poses as Claude Code stays out: D19.)
- [ ] WIRE-170 (P1) OAuth requests prefix tool names (`applyClaudeToolPrefix`) and map replies back. packages/ai/src/providers/anthropic.ts:617 (What poses as Claude Code stays out: D19.)
- [ ] WIRE-171 (P1) `metadata.user_id` is the Claude-style JSON id bound to session and account; Kimi Code uses the prompt-cache key. packages/ai/src/providers/anthropic.ts:4476 (What poses as Claude Code stays out: D19.)
- [x] WIRE-172 (P1) Body: `model, messages, system, tools, max_tokens = min(model max or 64000, requested), thinking, output_config{effort,task_budget}, context_management, metadata, stream:true`. packages/ai/src/providers/anthropic.ts:4604
- [x] WIRE-173 (P1) `temperature/top_p/top_k` are sent only when the model supports them and thinking is off. packages/ai/src/providers/anthropic.ts:4634
- [ ] WIRE-174 (P1) At most 4 `stop_sequences`; extras are dropped with one warning. packages/ai/src/providers/anthropic.ts:378
- [x] WIRE-175 (P1) A forced tool choice (`any`/`tool`) becomes `auto` where unsupported; otherwise it removes `thinking` and thinking context edits (adaptive-only models get effort `low`). packages/ai/src/providers/anthropic.ts:3677
- [x] WIRE-176 (P1) Budget thinking raises `max_tokens` to at least budget+4000 within the model cap, else cuts the budget; too small fails with `Anthropic thinking budget requires max_tokens greater than 4000; got N`. packages/ai/src/providers/anthropic.ts:3710
- [x] WIRE-177 (P1) Thinking requests with context management send `clear_thinking_20251015 keep:"all"` (not on Vertex). packages/ai/src/providers/anthropic.ts:4525
- [x] WIRE-178 (P1) Cache breakpoints: at most 4 in total; last non-deferred tool, the system prompt anchor, the latest one or two messages, then every 15th user turn further back; per-call context messages are skipped. packages/ai/src/providers/anthropic.ts:3756
- [x] WIRE-179 (P1) Cache TTL: `long` (1h) is the default for OAuth on capable hosts, `short` otherwise; `none` sends no `cache_control`; `PI_CACHE_RETENTION` overrides the default. packages/ai/src/providers/anthropic.ts:518
- [x] WIRE-180 (P1) An empty message list is refused with `anthropic: refusing to send a request with no messages for model …`. packages/ai/src/providers/anthropic.ts:2076
- [x] WIRE-181 (P2) `speed: "fast"` for priority tier/fast SKUs. packages/ai/src/providers/anthropic.ts:4652
- [ ] WIRE-182 (P2) `CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS` on hosts that honour it removes experimental fields (context management, compaction, strict, deferred, eager streaming, block binding, task budget). packages/ai/src/providers/anthropic.ts:3334
- [ ] WIRE-183 (P2) `ANTHROPIC_CUSTOM_HEADERS` (newline or comma `Name: value`) is added for non-official or Foundry base URLs. packages/ai/src/providers/anthropic-headers.ts:387
- [ ] WIRE-184 (P2) The represented Claude Code version is `PI_AI_CLAUDE_CODE_VERSION`, else the version adopted from a `claude_code_version_too_old` rejection, else 2.1.336. packages/ai/src/providers/claude-code-fingerprint.ts:15
- [x] WIRE-185 (P2) GitHub Copilot's Anthropic route uses bearer auth and Copilot dynamic headers. packages/ai/src/providers/anthropic.ts:3454 (Without changing the client's name after a refusal: D20.)

### Anthropic Messages: message and tool encoding

- [x] WIRE-186 (P1) Empty user messages and empty text blocks are omitted; images are `base64`, `url` or uploaded `file` sources; an image-only result gets `(see attached image)`. packages/ai/src/providers/anthropic.ts:640
- [x] WIRE-187 (P1) Unsupported image types in the newest user turn fail with `<mime> attachments are not supported here; send JPEG, PNG, GIF or WebP images instead`; older ones become `[unsupported image: <mime>]`. packages/ai/src/providers/anthropic.ts:670
- [x] WIRE-188 (P1) Consecutive tool results share one user message; images from error results are moved after them under `Attached image(s) from the tool result(s) above:`. packages/ai/src/providers/anthropic.ts:5100
- [x] WIRE-189 (P1) An error result with no content reads `Tool failed with no output.` packages/ai/src/providers/anthropic.ts:4737
- [x] WIRE-190 (P1) `tool_use` blocks are moved after text in an assistant turn; two adjacent assistant turns or a trailing assistant get a `Continue.` user message between/after. packages/ai/src/providers/anthropic.ts:5197
- [x] WIRE-191 (P1) Unsigned thinking is sent with `signature:""` on hosts that replay it, otherwise as demoted text; hosts requiring a thinking block get `(no reasoning was returned for this turn)`. packages/ai/src/providers/anthropic.ts:5080
- [x] WIRE-192 (P1) Developer messages become `system` role messages where the model supports mid-conversation system and the position allows, else user messages. packages/ai/src/providers/anthropic.ts:5126
- [x] WIRE-193 (P1) All strings are made well-formed UTF-16 before sending. packages/ai/src/providers/anthropic.ts:4772
- [x] WIRE-194 (P1) Tool input schemas keep only the accepted keyword set per type, root combinators are folded, string formats are limited to the allow-list. packages/ai/src/providers/anthropic.ts:5433
- [x] WIRE-195 (P1) `strict:true` is used only for `python, edit, find, yield`, at most 20 tools, 24 optional and 16 union parameters. packages/ai/src/providers/anthropic.ts:5256
- [x] WIRE-196 (P1) `eager_input_streaming` is set on supporting hosts except for `yield`; hosts without it get the fine-grained-tool-streaming beta. packages/ai/src/providers/anthropic.ts:5268
- [ ] WIRE-197 (P1) Images above 8000 px (2000 px when more than 20 images) or beyond the 10 MiB payload budget are downscaled, with cached results. packages/ai/src/providers/anthropic-images.ts:17
- [ ] WIRE-198 (P2) Mid-conversation tool changes and per-message effort are recorded in `requestControls` and replayed so the cached prefix stays byte-identical. packages/ai/src/providers/anthropic.ts:4014
- [ ] WIRE-199 (P2) Server tool blocks (web/tool search) and server-side compaction summaries are replayed verbatim; compaction file lists are re-injected in time order. packages/ai/src/providers/anthropic.ts:1265

### Anthropic Messages: streaming and recovery

- [x] WIRE-200 (P1) SSE events `message_start, content_block_start/delta/stop, message_delta, message_stop, ping, error`; unknown event types are ignored. packages/ai/src/providers/anthropic.ts:782
- [x] WIRE-201 (P1) Deltas `text_delta, thinking_delta, input_json_delta, signature_delta`; tool arguments are parsed incrementally and finally with JSON repair. packages/ai/src/providers/anthropic.ts:2762
- [x] WIRE-202 (P1) Stop reasons: `end_turn/pause_turn/stop_sequence/compaction`→stop, `max_tokens/model_context_window_exceeded/server_timeout`→length, `tool_use`→toolUse, `refusal/sensitive/schema_enforcement_failed`→error; unknown→stop. packages/ai/src/providers/anthropic.ts:5658
- [x] WIRE-203 (P1) Refusal errors read `Refusal (<category>): <explanation>` or `Refusal (no details provided)`; `sensitive` reads `Content flagged by safety filters`. packages/ai/src/providers/anthropic.ts:2837
- [x] WIRE-204 (P1) An `error` SSE event reads `Anthropic stream error (<type>): <message>`; `rate_limit_error`=429, `overloaded_error`=529; mid-message retryable ones become envelope errors. packages/ai/src/providers/anthropic.ts:831
- [x] WIRE-205 (P1) A stream ending before `message_start`, or with neither stop reason nor `message_stop`, is an error; a missing `message_stop` after a stop reason is tolerated and open blocks are closed. packages/ai/src/providers/anthropic.ts:2863
- [x] WIRE-206 (P1) Up to 10 provider retries (`maxHttpAttempts` overrides), backoff 0.5 s doubling to 8 s with 25% jitter, server hints honoured up to `maxRetryDelayMs` (60 s); only while no replay-unsafe content was streamed. packages/ai/src/providers/anthropic.ts:1098
- [x] WIRE-207 (P1) Errors: `Anthropic stream timed out while waiting for the first event` / `Anthropic stream stalled while waiting for the next event`. packages/ai/src/providers/anthropic.ts:2176
- [x] WIRE-208 (P1) Pings count as progress only after real events and only up to 3x the idle timeout; thinking heartbeats at most 60 minutes. packages/ai/src/providers/anthropic.ts:1101
- [x] WIRE-209 (P1) Usage: input, output, cache read/write from `message_start` and `message_delta`, plus cache TTL breakdown, server tool counts and cost. packages/ai/src/providers/anthropic.ts:1203
- [x] WIRE-210 (P1) Strict-grammar rejection disables strict tools for the session and retries (`disabledFeatures`). packages/ai/src/providers/anthropic.ts:2942
- [x] WIRE-211 (P1) Invalid thinking signature: retry demoting unsigned thinking, then dropping all thinking; latched for the session. packages/ai/src/providers/anthropic.ts:3077
- [x] WIRE-212 (P1) A rejected `cache_control` retries without TTL, then without caching (`prompt-cache`, `prompt-cache-retention` disabled features). packages/ai/src/providers/anthropic.ts:3268
- [x] WIRE-213 (P2) A 400 naming unexpected `anthropic-beta` values retries without them. packages/ai/src/providers/anthropic-headers.ts:455
- [x] WIRE-214 (P2) Fast mode unsupported retries without `speed` and reports `priority` disabled. packages/ai/src/providers/anthropic.ts:3110
- [ ] WIRE-215 (P2) Rejected inline tool definitions are disabled for the session and retried. packages/ai/src/providers/anthropic.ts:2949
- [ ] WIRE-216 (P2) Thinking prefix-binding rejections remember the dropped blocks (`inputTransformations`) and drop them on later requests. packages/ai/src/providers/anthropic.ts:1479
- [ ] WIRE-217 (P2) A refusal with a fallback credit token yields a handle valid 5 minutes; redeeming replays the frozen body on the fallback model. packages/ai/src/providers/anthropic.ts:283
- [ ] WIRE-218 (P2) Server-side `fallbacks`: `fallback` blocks mark the model switch, `model` and per-iteration cost reflect the serving model, tool events are held until safe. packages/ai/src/providers/anthropic.ts:1375
- [x] WIRE-219 (P2) A thinking block wrapped in `<thinking>` text is unwrapped and unsigned; signatures name `upstreamModel` and mark narration. packages/ai/src/providers/anthropic.ts:1121
- [ ] WIRE-220 (P2) Message threads (`statefulResponses`/`PI_ANTHROPIC_MESSAGE_THREADS`) continue with `previous_message_id` for 270 s and replay unthreaded on thread errors. packages/ai/src/providers/anthropic-threads.ts:57
- [x] WIRE-221 (P2) Subscription slow mode reads `anthropic-ratelimit-unified-slow-*` headers, sends `anthropic-usage-limit: slow` and waits for capacity. packages/ai/src/providers/anthropic-slow-mode.ts:120
- [ ] WIRE-222 (P2) Cache keepalive touches `/v1/messages/cache_touch` every 30 s within 60 min of activity, giving up after 3 failures. packages/ai/src/providers/anthropic-cache-keepalive.ts:29
- [ ] WIRE-223 (P2) `prewarm` sends a non-streaming `max_tokens:0` request and returns usage with `stopReason:"length"`; budget thinking, forced tool choice or structured output are errors. packages/ai/src/providers/anthropic.ts:954
- [ ] WIRE-224 (P2) On-demand compaction (`compact-2026-09-04`) returns a signed summary payload, stop details `compaction`. packages/ai/src/providers/anthropic.ts:1295
- [ ] WIRE-225 (P2) `dumpRefusals` saves refused requests and attaches a payload-free arrival timeline. packages/ai/src/types.ts:768

### OpenAI Chat Completions: request
- [x] WIRE-226 (P1) The body always carries model, messages and `stream: true`; `stream_options.include_usage` unless compat says streaming usage is unsupported; `store: false` when compat supports store. packages/ai/src/providers/openai-completions.ts:2487
- [x] WIRE-227 (P1) System prompts use role `developer` for reasoning models that support it, else `system`; they stay separate messages when compat allows several, otherwise they are joined with a blank line. packages/ai/src/providers/openai-completions.ts:2956
- [x] WIRE-228 (P1) The output cap goes into `max_tokens` or `max_completion_tokens` as compat says, clamped to the model and provider maximum; omitted when the model sets omitMaxOutputTokens, and omitted on OpenRouter unless the caller set it explicitly or compat always sends it. packages/ai/src/providers/openai-shared.ts:841
- [x] WIRE-229 (P1) Tools are sent as function tools; `strict: true` is added per tool when the provider supports strict mode, the tool does not opt out and its schema can be adapted; in all-strict mode one unadaptable tool turns strict off for all. packages/ai/src/providers/openai-completions.ts:3502
- [x] WIRE-230 (P1) Assistant history with tool calls sends `content: null` when there is no text, `tool_calls` with the arguments as a JSON string, followed by one `tool` message per result. packages/ai/src/providers/openai-completions.ts:3262
- [x] WIRE-231 (P1) Stored thinking is replayed in the field the backend expects (`reasoning_content`, `reasoning`, `reasoning_text`, a thinking content part, or plain text) according to compat; backends that require reasoning on tool-call turns get the stored text, a synthetic fallback or a placeholder rather than nothing. packages/ai/src/providers/openai-completions.ts:3103
- [x] WIRE-232 (P2) A sampling parameter (temperature, top_p, top_k) is sent only if the model accepts it; min_p and the penalties follow compat; stop sequences go as a string for one and as at most 4 entries otherwise. packages/ai/src/providers/openai-completions.ts:2523
- [x] WIRE-233 (P2) When the history holds tool traffic but the caller gave no tool list at all, `tools: []` is still sent. packages/ai/src/providers/openai-completions.ts:2532
- [x] WIRE-234 (P2) Forced tool choice degrades by compat: a named choice without named support keeps only that tool and becomes `required`; without forced support it becomes `auto`; a choice naming a tool not in the list, or any forced or `none` choice without tools, is dropped. packages/ai/src/providers/openai-completions.ts:2553
- [x] WIRE-235 (P2) Compat `cacheControlFormat: anthropic` puts `cache_control: {type: ephemeral}` on the last non-empty text part of the newest user, assistant, developer or tool message. packages/ai/src/providers/openai-completions.ts:2761
- [x] WIRE-236 (P2) Images go as `image_url` with a data URL (or the given URL) and `detail` unless it is `original`; a model without image input gets a placeholder note instead, an unresolved blob reference gets its own placeholder, and empty user messages are skipped. packages/ai/src/providers/openai-completions.ts:3020
- [x] WIRE-237 (P2) Backends that reject a user turn right after tool results get an assistant message `I have processed the tool results.` in between. packages/ai/src/providers/openai-completions.ts:2980
- [x] WIRE-238 (P2) Tool call ids are made unique and backend-safe: empty ids are generated as `call_<hash>`, ids are limited to 40 characters where required, Mistral ids are reshaped, and the matching results are remapped to the same ids. packages/ai/src/providers/openai-completions.ts:188
- [x] WIRE-239 (P2) Compat extraBody keys are merged into the request body, and gateway routing preferences (OpenRouter `provider`, Vercel `providerOptions.gateway`) are added from the model's compat. packages/ai/src/providers/openai-shared.ts:875
- [x] WIRE-240 (P3) Gemini behind an OpenAI-compatible endpoint: thought signatures on tool calls and messages are stored and sent back in `extra_content` / `thought_signature`, and encrypted `reasoning_details` are replayed exactly as received. packages/ai/src/providers/openai-completions.ts:399
- [x] WIRE-241 (P3) LiteLLM `thinking_blocks` with signatures are collected and replayed as `thinking_blocks`. packages/ai/src/providers/openai-completions.ts:461

### OpenAI Chat Completions: streaming and recovery
- [x] WIRE-242 (P1) Deltas build text, thinking and tool-call blocks; reasoning is read from `reasoning_content`, `reasoning` or `reasoning_text` without duplicating mirrored fields; tool-call argument fragments accumulate per call index/id and are parsed leniently. packages/ai/src/providers/openai-completions.ts:1498
- [x] WIRE-243 (P1) finish_reason maps: stop/end to stop; length/max_tokens/model_length to length; tool_calls/function_call to toolUse; null to stop. A stop with tool calls in the message becomes toolUse. packages/ai/src/providers/openai-completions.ts:3604
- [x] WIRE-244 (P1) Other finish reasons are errors with exact texts: `Provider finish_reason: content_filter`, `Provider finish_reason: network_error`, `Provider returned error finish_reason` (also `: insufficient_system_resource`, `: unknown`, `: other`, `: unspecified`), else `Provider finish_reason: <reason>`. packages/ai/src/providers/openai-completions.ts:3626
- [x] WIRE-245 (P1) Usage: cache reads are taken from cached_tokens, prompt_cache_hit_tokens, prompt_tokens_details.cached_tokens or cachedContentTokenCount (else the `fireworks-cached-prompt-tokens` header when the body does not report zero); reasoning and cache-write tokens are split out and cost is computed. packages/ai/src/providers/openai-completions.ts:2691
- [x] WIRE-246 (P1) A stream that produced content but ended with neither finish_reason nor `[DONE]` fails with `OpenAI completions stream closed before a finish_reason was received`; `[DONE]` alone counts as a normal stop. packages/ai/src/providers/openai-completions.ts:2123
- [x] WIRE-247 (P1) Timeouts: `OpenAI completions stream timed out while waiting for the first event` and `OpenAI completions stream stalled while waiting for the next event`; after finish_reason the reader waits at most 2500 ms for usage and `[DONE]`. packages/ai/src/providers/openai-completions.ts:971
- [x] WIRE-248 (P2) An error object or message inside the stream fails the turn; a numeric code 400-599 or type SERVICE_UNAVAILABLE/TOO_MANY_REQUESTS/REQUEST_TIMEOUT/SERVER_ERROR turns it into an HTTP error with that status (503/429/408/500). packages/ai/src/providers/openai-completions.ts:995
- [x] WIRE-249 (P2) `finish_reason` or `stop_reason` of `repetition`/`repetition_detected` empties the content and fails with `Provider reported a repetition stop: …`, classified as a thinking loop. packages/ai/src/providers/openai-completions.ts:3587
- [x] WIRE-250 (P2) Ollama-style hosts that end with `length` and no visible content are reported as an error telling the user the context is too small. packages/ai/src/providers/openai-completions.ts:2189
- [x] WIRE-251 (P2) A 400/422 that blames strict mode or tool schemas (or OpenRouter's bare `Provider returned error` without raw metadata) is retried once without strict tools, and the provider session stays non-strict. packages/ai/src/providers/openai-shared.ts:1596
- [x] WIRE-252 (P2) A `compiled grammar … too large` rejection likewise retries without strict tools when compat enables that retry. packages/ai/src/providers/openai-shared.ts:1542
- [x] WIRE-253 (P2) A rejected reasoning effort value is mapped to a supported one (or dropped), retried, and remembered per endpoint and model for the session unless it was an explicit disable. packages/ai/src/providers/openai-completions.ts:1253
- [x] WIRE-254 (P2) A 400 `thinking prefix changed` style rejection strips the bound thinking from the offending message and retries, remembering the dropped entries for the session. packages/ai/src/providers/openai-completions.ts:1224
- [x] WIRE-255 (P3) MiniMax-style hosts that stream `function.arguments` as objects have the fragments deep-merged into one argument object. packages/ai/src/providers/openai-completions.ts:796
- [x] WIRE-256 (P3) Encrypted reasoning traces and `reasoning_opaque` replay are held until the turn succeeds; failed or aborted turns do not persist them. packages/ai/src/providers/openai-completions.ts:2137
- [x] WIRE-257 (P3) Compat modelRouter records the model the router actually chose from the chunk's `model`. packages/ai/src/providers/openai-completions.ts:1725

### OpenAI Responses: request and history
- [x] WIRE-258 (P1) The body has model, input, stream, store, instructions (or developer messages when compat wants the developer role), prompt_cache_key and `max_output_tokens` under the same output-cap rules as chat completions. packages/ai/src/providers/openai-responses.ts:2026
- [x] WIRE-259 (P1) prompt_cache_key is promptCacheKey or the session id, hashed to `pc_<hash>` above 64 characters, and absent when cache retention is none; `prompt_cache_retention: "24h"` for long retention where supported. packages/ai/src/providers/openai-shared.ts:602
- [x] WIRE-260 (P1) Tool call ids are `callId|itemId`; a missing item id becomes `fc_<hash of callId>`; foreign, over-long (>64) or unsafe ids are sanitised and rehashed on replay. packages/ai/src/providers/openai-shared.ts:1668
- [x] WIRE-261 (P1) Own-provider reasoning items (with encrypted_content) and message ids are stored on the assistant message and replayed natively; reasoning from another provider is not sent as reasoning items. packages/ai/src/providers/openai-shared.ts:2571
- [x] WIRE-262 (P1) Every tool call in the input gets an output: a call without one gets `[No tool output recorded: the tool call was interrupted before it produced a result.]` (computer calls become an assistant note). packages/ai/src/providers/openai-shared.ts:1870
- [ ] WIRE-263 (P2) Images, audio and video in tool results that cannot sit in the output are moved into a following user message (`Attached audio from <tool>:`) with a pointer text in the output; unsupported kinds become placeholders. packages/ai/src/providers/openai-shared.ts:3265
- [x] WIRE-264 (P2) Models with freeform apply_patch get it as a custom (grammar) tool under its wire name; calls come back as custom_tool_call with the raw input in `arguments.input`, and replay keeps the custom form. packages/ai/src/providers/openai-responses.ts:2240
- [ ] WIRE-265 (P2) Tools introduced mid-conversation are sent as an `additional_tools` input item (role developer) where supported, so the tool list at the head stays cacheable. packages/ai/src/providers/openai-responses.ts:1986
- [x] WIRE-266 (P2) textVerbosity is sent as `text.verbosity` only to the official OpenAI endpoint; `include_obfuscation: false` where supported. packages/ai/src/providers/openai-responses.ts:2060
- [x] WIRE-267 (P2) Prompt cache breakpoints (for models that support them) are placed on instructions, user and tool-output boundaries instead of using prompt_cache_key. packages/ai/src/providers/openai-responses.ts:1862

### OpenAI Responses: streaming, chaining and recovery
- [x] WIRE-268 (P1) Events created, output_item.added/done, reasoning summary and reasoning text deltas, output_text and refusal deltas, function_call and custom_tool_call argument deltas, completed/incomplete/done build the same message events as other APIs. packages/ai/src/providers/openai-shared.ts:4120
- [x] WIRE-269 (P1) Status maps completed to stop, incomplete to length, failed/cancelled to error; tool calls turn a stop into toolUse; `end_turn: false` marks the turn paused. packages/ai/src/providers/openai-shared.ts:4926
- [x] WIRE-270 (P1) `error`, `response.failed` and incomplete events fail with `<code>: <message>`, `incomplete: <reason>`, `Error Code <code>: <message>` or `Unknown error (no error details in response)`. packages/ai/src/providers/openai-shared.ts:5370
- [x] WIRE-271 (P1) Stream stalls fail with `OpenAI responses stream timed out while waiting for the first event` or `… stalled while waiting for the next event`. packages/ai/src/providers/openai-responses.ts:239
- [x] WIRE-272 (P1) A transient stream failure is retried once after 500 ms, only while nothing replay-unsafe (text, reasoning, argument deltas, finished items) has been emitted; a malformed function call is not retried. packages/ai/src/providers/openai-responses.ts:242
- [x] WIRE-273 (P2) Stateful chaining (on for official endpoints; option statefulResponses or PI_OPENAI_STATEFUL override) sets store and sends `previous_response_id` with only the new items when the history is a strict extension of the last request; otherwise the chain resets and the full history goes. packages/ai/src/providers/openai-responses.ts:641
- [x] WIRE-274 (P2) A stale previous_response_id rejection replays the full context; three in a row disable chaining for the session, and a Zero Data Retention rejection disables it at once with store off. packages/ai/src/providers/openai-responses.ts:241
- [x] WIRE-275 (P2) A refusal of replayed encrypted reasoning (`invalid_encrypted_content`, not issued to this caller, expired) retries with encrypted reasoning removed. packages/ai/src/providers/openai-shared.ts:5360
- [ ] WIRE-276 (P2) A socket drop after only reasoning on a stored response polls the response by id every 5 s (up to 24 polls, 120 s, 30 s per attempt) and finishes the turn from it. packages/ai/src/providers/openai-responses.ts:377
- [x] WIRE-277 (P2) Incomplete turns still execute tool calls only when every call's arguments are complete JSON (custom and computer calls need their done event). packages/ai/src/providers/openai-shared.ts:4861
- [x] WIRE-278 (P2) Hosted `web_search_call` and `image_generation_call` results in the output are recorded on the message (images appended as image content). packages/ai/src/providers/openai-shared.ts:4101
- [x] WIRE-279 (P2) The served service_tier from the response adjusts cost and premium request count on OpenAI. packages/ai/src/providers/openai-shared.ts:470
- [x] WIRE-280 (P3) The WebSocket transport to the Responses API chains on the connection, rejects an injected previous_response_id or `background: true`, and falls back to SSE when nothing was sent yet. packages/ai/src/providers/openai-responses.ts:737
- [ ] WIRE-281 (P3) OpenRouter responses without error detail are looked up in the generation API to recover the upstream error text. packages/ai/src/providers/openai-responses.ts:1445
- [ ] WIRE-282 (P3) Computer-use calls keep their actions and pending safety checks as provider metadata and are replayed as computer_call items. packages/ai/src/providers/openai-shared.ts:4090

### OpenAI Codex (ChatGPT sign-in): request and transport
- [x] WIRE-283 (P1) Requests go to `<base>/codex/responses` with `Authorization: Bearer <oauth token>`, the account id, session and thread headers, a version header and User-Agent; `x-api-key` is removed; logged headers redact authorization, account, session, thread and turn values. packages/ai/src/providers/openai-codex-responses.ts:4519
- [x] WIRE-284 (P1) The body has model, input, stream, prompt_cache_key, the first system prompt as `instructions` and further ones as developer messages; unsupported sampling and output-cap parameters are not sent. packages/ai/src/providers/openai-codex-responses.ts:1619
- [x] WIRE-285 (P1) Input is replayed without item_reference and without item ids (computer/video calls keep theirs); call ids are sanitised to at most 64 characters with a hash. packages/ai/src/providers/openai-codex/request-transformer.ts:259
- [x] WIRE-286 (P1) Unpaired items are repaired: a call without output gets the interrupted-result text; an output without a call becomes an assistant message `[Previous <tool> result; call_id=…]: …` cut at 16000 characters with `...[truncated]`. packages/ai/src/providers/openai-codex/request-transformer.ts:212
- [x] WIRE-287 (P1) Effort maps to none/minimal/low/medium/high/xhigh/max through the model's effort map; an invalid mapped value is an error; reasoning summary defaults to `auto` when supported. packages/ai/src/providers/openai-codex/request-transformer.ts:148
- [x] WIRE-288 (P1) WebSocket is the preferred transport (handshake header `OpenAI-Beta` for responses websockets), turned off by model preferWebsockets false, the websocket env override or option preferWebsockets false, and for the rest of the session after a fallback; otherwise HTTP SSE. packages/ai/src/providers/openai-codex-responses.ts:3734
- [x] WIRE-289 (P2) Over WebSocket, an append-only follow-up sends only new input with previous_response_id; any other history change sends the full transcript. packages/ai/src/providers/openai-codex-responses.ts:4005
- [ ] WIRE-290 (P2) WebSocket limits: connect 10 s, ping every 10 s, pong 60 s, idle and first event 300 s, queue 4096, reuse only if idle under 30 s; each overridable by its PI_CODEX_WEBSOCKET_* variable. packages/ai/src/providers/openai-codex-responses.ts:298 (Open: the queue limit of 4096 and `PI_CODEX_WEBSOCKET_MESSAGE_QUEUE_CAPACITY`; the other limits are tested.)
- [x] WIRE-291 (P2) The `x-codex-turn-state` response header is stored and sent back only within the same turn; `x-models-etag` is remembered and sent on later requests. packages/ai/src/providers/openai-codex-responses.ts:1115
- [x] WIRE-292 (P2) Client metadata and a turn metadata blob (installation, thread, window, turn ids) accompany each request; caller clientMetadata is merged in. packages/ai/src/providers/openai-codex-responses.ts:658
- [x] WIRE-293 (P2) Responses-lite mode is chosen by the option or PI_CODEX_RESPONSES_LITE and marked by a header (client metadata on WebSocket). packages/ai/src/providers/openai-codex/request-transformer.ts:112
- [x] WIRE-294 (P2) Accounts whose model entry grants it send `access_programs: {cyber: "daybreak_blue"}` (setting can turn this off); a rejection drops it, warns and retries, and it stays off for that account and model. packages/ai/src/providers/openai-codex/access-programs.ts:48
- [ ] WIRE-295 (P2) A connection can be prewarmed before the first prompt so the first turn skips the handshake. packages/ai/src/providers/openai-codex-responses.ts:3562
- [ ] WIRE-296 (P3) Computer and video tool items are rewritten into the message forms Codex accepts on replay. packages/ai/src/providers/openai-codex-responses.ts:1173

### OpenAI Codex: streaming, retry and errors
- [x] WIRE-297 (P1) HTTP errors: usage_limit_reached/usage_not_included read `You have hit your ChatGPT usage limit (<plan> plan). Try again in ~N min.`; 429 or rate_limit_exceeded read `ChatGPT rate limit exceeded. Try again in ~N min.` using the x-codex primary/secondary reset headers. packages/ai/src/providers/openai-codex/response-handler.ts:78
- [x] WIRE-298 (P1) A stream that ends without a terminal event fails with `Codex stream ended before terminal completion event` and is retried. packages/ai/src/providers/openai-codex-responses.ts:2336
- [x] WIRE-299 (P1) Provider errors are retried up to 5 times from 500 ms: codes model_error, server_error, internal_error, upstream_stream_break/truncated, or messages about retrying, overload or internal errors; a 5-minute budget bounds rate-limit waits. packages/ai/src/providers/openai-codex-responses.ts:340
- [x] WIRE-300 (P1) WebSocket transport failures (closed, send/ping failed, pong or idle or first-event timeout, queue overflow, bad JSON) are retried within the websocket retry budget and then fall back to SSE; failures are prefixed `Codex websocket transport error`. packages/ai/src/providers/openai-codex-responses.ts:1086
- [x] WIRE-301 (P2) An expired previous_response_id is retried with the full transcript; the connection-limit error reconnects; a busy native turn lane retries as an independent turn. packages/ai/src/providers/openai-codex-responses.ts:3226
- [ ] WIRE-302 (P2) Tool arguments degenerating into whitespace (256 delta events or 16384 characters) abort the response and retry at most 2 times, 250 ms apart. packages/ai/src/providers/openai-codex-responses.ts:373
- [ ] WIRE-303 (P2) Messages typed while the model is answering can be steered into the running response; accepted steering is carried into the follow-up request, a rejected or unacknowledged one is sent normally, and lanes without support are remembered for 4 hours. packages/ai/src/providers/openai-codex/live-steering.ts:61
- [x] WIRE-304 (P2) Usage and cost follow the served service tier; a tier that was not offered is dropped from the record. packages/ai/src/providers/openai-codex-responses.ts:1265
- [ ] WIRE-305 (P2) Compaction for Codex and Responses models streams through the provider's own compaction request, reusing the live input prefix. packages/ai/src/providers/openai-codex-responses.ts:1762
- [ ] WIRE-306 (P2) Changing effort mid-session keeps the cached prefix: the request head keeps the original effort and the change is carried as a configuration update anchored in history. packages/ai/src/providers/openai-configuration-update.ts:204
- [ ] WIRE-307 (P2) A 400 pointing at an `additional_tools` input item disables that form for the provider/model and resends all tools at the head. packages/ai/src/providers/responses-tool-controls.ts:18

### Azure OpenAI Responses
- [x] WIRE-308 (P2) Base URL comes from azureBaseUrl, AZURE_OPENAI_BASE_URL, AZURE_OPENAI_RESOURCE_NAME (`https://<name>.openai.azure.com/openai/v1`) or the model; none set is `Azure OpenAI base URL is required. …`. packages/ai/src/providers/azure-openai-responses.ts:279
- [x] WIRE-309 (P2) Requests go to `<base>/responses?api-version=<v1 by default>` with the key in the `api-key` header, never Bearer. packages/ai/src/providers/azure-openai-responses.ts:339
- [x] WIRE-310 (P2) The deployment name is the option, else the AZURE_OPENAI_DEPLOYMENT_NAME_MAP entry for the model id, else the model id. packages/ai/src/providers/azure-openai-responses.ts:55
- [x] WIRE-311 (P2) Streaming, history, effort fallback and timeouts behave as OpenAI Responses (`Azure OpenAI responses stream timed out while waiting for the first event`). packages/ai/src/providers/azure-openai-responses.ts:53

### OpenRouter, Copilot and attribution headers
- [x] WIRE-312 (P1) OpenRouter requests send HTTP-Referer, X-OpenRouter-Title, `X-OpenRouter-Categories: cli-agent`, `X-OpenRouter-Cache: true` with TTL 3600 and the omp User-Agent. packages/ai/src/utils/openrouter-headers.ts:3
- [x] WIRE-313 (P2) The openrouterVariant setting is appended to the model id, and Responses requests carry `session_id` (parent session first, hashed above 256 characters). packages/ai/src/providers/openai-shared.ts:606
- [x] WIRE-314 (P2) OpenRouter-reported cost overrides computed cost where given. packages/ai/src/providers/openai-shared.ts:496
- [x] WIRE-315 (P2) GitHub Copilot requests add the editor headers, `X-Initiator` user or agent from the last message, a vision header when images are present, and count premium requests. packages/ai/src/providers/github-copilot-headers.ts:305 (Without changing the client's name after a refusal: D20.)
- [x] WIRE-316 (P2) Copilot's billed usage (AI units) reported in the stream is recorded on usage. packages/ai/src/providers/github-copilot-billing.ts:26
- [ ] WIRE-455 (P2) When an organization refuses a Copilot client, the request goes out again under the name of another GitHub client, and the name that got through is remembered. packages/ai/src/providers/github-copilot-headers.ts:191 (Left out on purpose: D20. The refusal names the HTTP status and the organization's policy.)

### Amazon Bedrock
- [x] WIRE-317 (P2) Uses the Converse stream over HTTPS at `bedrock-runtime.<region>.amazonaws.com`; region comes from the ARN in the model id, an inference-profile geography, the environment, the guardrail ARN or the base URL, else us-east-1. packages/ai/src/providers/amazon-bedrock.ts:422
- [x] WIRE-318 (P2) Auth: a Bedrock API key (option or AWS_BEARER_TOKEN_BEDROCK) goes as Bearer and wins; otherwise SigV4 with resolved credentials; AWS_BEDROCK_SKIP_AUTH disables real signing. packages/ai/src/providers/amazon-bedrock.ts:270
- [x] WIRE-319 (P2) Credential chain: environment keys, then the profile (shared credentials and config files: static keys, role_arn with source_profile/credential_source/web identity, SSO, credential_process), then web identity, container and IMDS (off with AWS_EC2_METADATA_DISABLED=true); role chain cycles are errors. packages/ai/src/providers/aws-credentials.ts:127
- [x] WIRE-320 (P2) SSO tokens are read from `~/.aws/sso/cache`, refreshed and written back; missing or expired says to run `aws sso login`. packages/ai/src/providers/aws-credentials.ts:450
- [x] WIRE-321 (P2) Temporary credentials are cached until their Expiration (a missing or invalid one is an error) and dropped after an auth failure so the next try resolves afresh. packages/ai/src/providers/aws-credentials.ts:69
- [x] WIRE-322 (P2) Requests are SigV4-signed with host, x-amz-date, content hash and security token; caller headers cannot override those or content-type, accept, authorization, content-length. packages/ai/src/providers/aws-sigv4.ts:167
- [x] WIRE-323 (P2) The binary AWS event stream is decoded with prelude and message CRC32 checks. packages/ai/src/providers/aws-eventstream.ts:46
- [x] WIRE-324 (P2) Stream exceptions fail with `<code>: <message>` and a status from the exception name (400 by default). packages/ai/src/providers/amazon-bedrock.ts:97
- [x] WIRE-325 (P2) Stop reasons: end_turn/stop_sequence to stop; max_tokens/model_context_window_exceeded to length; tool_use to toolUse; anything else error, `guardrail_intervened` with `Response blocked by Amazon Bedrock guardrail (stop reason: …).`. packages/ai/src/providers/amazon-bedrock.ts:1133
- [x] WIRE-326 (P2) Cache points (at most 2, ttl 1h for long retention) are used for models with explicit prompt caching or AWS_BEDROCK_FORCE_CACHE, none when retention is none. packages/ai/src/providers/amazon-bedrock.ts:1449
- [x] WIRE-327 (P2) Thinking: adaptive models send `thinking: {type: adaptive}` with an effort; budget models send budget_tokens (1024/2048/8192/16384/32768/32768 for minimal…max, overridable), interleaved-thinking beta when asked. packages/ai/src/providers/amazon-bedrock.ts:1798
- [x] WIRE-328 (P2) tool choice `none` with tool blocks in history and no tools sends a placeholder `__no_tools__` tool so Bedrock accepts the request. packages/ai/src/providers/amazon-bedrock.ts:562
- [ ] WIRE-329 (P3) Guardrails: identifier, version (default DRAFT) and trace are sent as config and headers. packages/ai/src/providers/amazon-bedrock.ts:1771
- [ ] WIRE-330 (P3) Request metadata (at most 16 sanitised entries) is sent in `x-amzn-bedrock-request-metadata`. packages/ai/src/providers/amazon-bedrock.ts:627
- [ ] WIRE-331 (P3) Anthropic compaction on Bedrock uses InvokeModelWithResponseStream with the Anthropic body; a stream ending before message_stop is an error. packages/ai/src/providers/amazon-bedrock.ts:733
- [ ] WIRE-332 (P3) Bedrock Mantle endpoints are reached with their own bearer or SigV4 fetch wrapper. packages/ai/src/providers/bedrock-mantle.ts:19

### Google Generative AI, Vertex and Gemini interactions
- [x] WIRE-333 (P1) Generative AI posts to `/models/<id>:streamGenerateContent?alt=sse` with `x-goog-api-key`; a missing key is a missing-API-key error. packages/ai/src/providers/google.ts:41
- [x] WIRE-334 (P1) History maps to contents with model/user roles, functionCall and functionResponse parts; thought signatures are replayed only for the same provider and model and only when valid base64, with a skip-validator sentinel where Gemini demands one. packages/ai/src/providers/google-shared.ts:166
- [x] WIRE-335 (P1) STOP maps to stop (toolUse with calls), MAX_TOKENS to length; safety, blocklist, recitation, malformed call and other reasons fail with `Generation failed with finish reason: <reason>`. packages/ai/src/providers/google-shared.ts:1071
- [x] WIRE-336 (P1) A stream without finishReason fails with `Google API stream ended without a finish reason (connection dropped or response truncated)`. packages/ai/src/providers/google-shared.ts:1091
- [x] WIRE-337 (P1) STOP with no meaningful content is retried twice (500 ms, 1000 ms) then fails with `Google API returned an empty response (finishReason STOP with no content) after 3 attempts`. packages/ai/src/providers/google-shared.ts:1424
- [x] WIRE-338 (P1) Usage comes from usageMetadata (prompt, cached, candidates, thoughts) with cost computed from the catalog. packages/ai/src/providers/google-shared.ts:571
- [x] WIRE-339 (P1) Tool choice maps auto/none/any; tool parameters are converted to Google's schema subset. packages/ai/src/providers/google-shared.ts:456
- [x] WIRE-340 (P2) `finishReason: CONTINUATION` with a token resends the request to continue, at most 4 times, summing usage. packages/ai/src/providers/google-shared.ts:517
- [x] WIRE-341 (P2) In-stream error objects become API errors with their code; a provider error is retried once. packages/ai/src/providers/google-shared.ts:1454
- [x] WIRE-342 (P2) Thinking config sends level or budget tokens according to the model, and includes thoughts when asked. packages/ai/src/providers/google-shared.ts:1172
- [x] WIRE-343 (P2) cachedContent must not be blank and replaces the parts of the request it caches. packages/ai/src/providers/google-shared.ts:1189
- [x] WIRE-344 (P2) Vertex with an API key uses the express endpoint `publishers/google/models/<id>`; otherwise project and location are required (`Vertex AI requires a project ID. …`, `Vertex AI requires a location. …`) and a Bearer token is used. packages/ai/src/providers/google-vertex.ts:130
- [x] WIRE-345 (P2) Application Default Credentials: GOOGLE_CLOUD_ACCESS_TOKEN, GOOGLE_APPLICATION_CREDENTIALS (missing file is an error) or the gcloud file; service account, user refresh and impersonation types; none says to run `gcloud auth application-default login`. packages/ai/src/providers/google-auth.ts:318
- [x] WIRE-346 (P2) Access tokens are cached and refreshed 60 s before expiry (GOOGLE_VERTEX_REFRESH_SKEW_MS). packages/ai/src/providers/google-auth.ts:11
- [x] WIRE-347 (P3) Gemini interactions transport (`/interactions:createPerUserQuota`, store false) for the AI Ultra plan; non-subscribers get the upgrade message; a non-completed status fails with `Gemini interaction ended with status <status>`. packages/ai/src/providers/google-interactions.ts:78
- [x] WIRE-348 (P3) Partial streamed function-call arguments are assembled by path, and contradictory fragments are errors. packages/ai/src/providers/google-partial-args.ts:96

### Ollama
- [x] WIRE-349 (P1) Native chat posts to `<base>/api/chat` streaming, with messages, tools (sanitised schemas), `think` and `options` (num_predict, temperature, top_p, top_k; num_predict capped at 65536 on ollama-cloud). packages/ai/src/providers/ollama.ts:320
- [x] WIRE-350 (P1) Images are sent as base64 in the message `images` array. packages/ai/src/providers/ollama.ts:193
- [x] WIRE-351 (P1) Errors read `HTTP <status> from <base>/api/chat` or `Ollama stream error: …`; retries wait 2 s, 5 s, 10 s. packages/ai/src/providers/ollama.ts:464
- [x] WIRE-352 (P1) Empty `length` result says `Model returned no content: prompt filled the context window; raise Ollama num_ctx or shorten the prompt.` packages/ai/src/providers/ollama.ts:452
- [x] WIRE-353 (P2) `done_reason: load` with no output says the model was loaded but generated nothing because there was no user-role message. packages/ai/src/providers/ollama.ts:454
- [x] WIRE-354 (P2) A 5xx llama.cpp tool-call parse failure is not retried blindly at the transport level. packages/ai/src/providers/ollama.ts:362
- [x] WIRE-355 (P2) A forced tool choice is emulated by sending only the selected tool. packages/ai/src/providers/ollama.ts:323

### Kiro
- [x] WIRE-356 (P2) Requests go to the regional Kiro runtime with the OAuth or API-key credential (profileArn for OAuth) and are read as an AWS event stream; missing credential is 401 `Kiro credential is missing`. packages/ai/src/providers/kiro/stream.ts:390
- [x] WIRE-357 (P2) Timeouts read `Kiro stream timed out while waiting for the first visible output` and `… for the next event`. packages/ai/src/providers/kiro/stream.ts:41
- [x] WIRE-358 (P2) Tool events are validated (missing toolUseId or name, data after completion, malformed JSON are errors). packages/ai/src/providers/kiro/stream.ts:279
- [x] WIRE-359 (P2) History is reshaped into alternating user/assistant turns with the embedded prompts for continuation, joined content, historical tool descriptions; old images become `(image omitted from history)`. packages/ai/src/providers/kiro/transform.ts:71
- [x] WIRE-360 (P2) Size limits: tool results over 800000 bytes are truncated; the request budget is 850000 bytes per 200k context, older then current results shrink to 25000, else `Kiro request exceeds local limit of N UTF-8 bytes` (a context overflow). packages/ai/src/providers/kiro/transform.ts:77
- [x] WIRE-361 (P2) Context tokens come from the context usage percentage and credits are recorded; without token usage the counts stay unknown. packages/ai/src/providers/kiro/stream.ts:350

### Cursor agent
- [ ] WIRE-362 (P2) One run is a bidirectional Connect/protobuf (`agent.v1`) stream to the Cursor API over HTTP/2, carrying history as content-addressed blobs the server asks for by id. packages/ai/src/providers/cursor.ts:2016
- [ ] WIRE-363 (P2) Without HTTP/2 (`h2 is not supported`, e.g. a TLS-intercepting proxy) it uses the HTTP/1.1 RunSSE plus BidiAppend transport, remembered for 10 minutes; a transport option can force either. packages/ai/src/providers/cursor.ts:613
- [ ] WIRE-364 (P2) The server drives tools: read, ls, grep, write, delete, shell (also streaming), diagnostics, MCP calls and resources, and the pi* variants are executed by the host's handlers and answered with typed results, rejections or errors. packages/ai/src/providers/cursor.ts:2241
- [ ] WIRE-365 (P2) Requests the client does not support are answered `Not implemented by this client`, so the run never hangs. packages/ai/src/providers/cursor.ts:296
- [ ] WIRE-366 (P2) Server-executed tools show in the transcript as tool calls paired with their results. packages/ai/src/providers/cursor.ts:4082
- [ ] WIRE-367 (P2) Host tools are advertised as MCP tools; the allowed-tools header and dynamic tools rule tell the server which native tools are bridged. packages/ai/src/providers/cursor.ts:228
- [ ] WIRE-368 (P2) Caller headers that would override protocol or identity headers are dropped. packages/ai/src/providers/cursor.ts:140
- [ ] WIRE-369 (P2) Structured errors read `Cursor <NAME>: title: detail` with a status from the code table (401/403/404/413/429, else 503 if retryable or 400); others read `Connect error <code>: <message>`. packages/ai/src/providers/cursor.ts:474
- [ ] WIRE-370 (P2) Retryable failures retry up to 5 times from 500 ms; unknown model and rejected conversation are told apart. packages/ai/src/providers/cursor.ts:294
- [ ] WIRE-371 (P2) A run waiting on host tools is parked and resumed with the results on the next step (idle limit 30 minutes). packages/ai/src/providers/cursor.ts:1868
- [ ] WIRE-372 (P2) Todo updates, turn-ended usage and conversation checkpoints from the server update the todo list, token usage and stored state. packages/ai/src/providers/cursor.ts:4438
- [ ] WIRE-373 (P2) Max mode and the wire model id are derived from the chosen model and effort. packages/ai/src/providers/cursor.ts:5281
- [ ] WIRE-374 (P3) pi* tool arguments are mapped onto local tools (path with line ranges, grep skip and limits, shell timeouts) and results report truncation. packages/ai/src/providers/cursor-pi-args.ts:37

### GitLab Duo
- [x] WIRE-375 (P2) GitLab Duo exchanges the GitLab token for a direct-access token (cached 25 minutes) and routes the model through cloud.gitlab.com's Anthropic or OpenAI proxy. packages/ai/src/providers/gitlab-duo.ts:18
- [x] WIRE-376 (P2) Errors: `Missing GitLab access token. Run /login gitlab-duo or set GITLAB_TOKEN.`, `Unsupported GitLab Duo model: <id>`, missing token or headers in the direct-access response. packages/ai/src/providers/gitlab-duo.ts:104
- [x] WIRE-377 (P3) Duo Agent Platform workflows run over a WebSocket: create the workflow, send the goal, answer tool actions with host MCP tools, and map checkpoints to stream events. packages/ai/src/providers/gitlab-duo-workflow.ts:42
- [x] WIRE-378 (P3) The root namespace is discovered per account and workspace (or pinned by option/env) and the Duo settings it needs are enabled. packages/ai/src/providers/gitlab-duo-workflow.ts:137
- [x] WIRE-379 (P3) Idle 90 s; step-limit restarts up to 4, stall restarts up to 2 then `GitLab Duo Agent stopped making progress (…)`, generic errors retried once. packages/ai/src/providers/gitlab-duo-workflow.ts:72
- [x] WIRE-380 (P3) A goal over 1 MiB (soft) or 2000000 bytes (hard) is reported as `prompt is too long: …` so compaction runs. packages/ai/src/providers/gitlab-duo-workflow.ts:125
- [x] WIRE-381 (P3) Prompt text is sanitised of the reserved goal/system/truncation tags before it is put into the flow. packages/ai/src/providers/gitlab-duo-workflow.ts:600
- [x] WIRE-382 (P3) GITLAB_DUO_WORKFLOW_TRACE writes a protocol trace file. packages/ai/src/providers/gitlab-duo-workflow.ts:36

The tests in `packages/llm/wire/duo_tests.blood` compare the inline flow, settings and REST bodies with upstream. The scripted socket checks checkpoint deltas, the tool reply, tracing and both goal limits (377, 380–382). The failure cases count fresh workflows for each restart limit (379). The namespace cases cover a linked worktree, GraphQL root ancestry, paginated groups, overrides and account isolation (378).

### Devin
- [x] WIRE-383 (P2) Devin chat posts gzip-able Connect protobuf to `/exa.api_server_pb.ApiServerService/GetChatMessage` after GetUserJwt and AssignModel. packages/ai/src/providers/devin.ts:91
- [x] WIRE-384 (P2) HTTP and trailer errors are reported with bounded detail (4096 and 2000 characters; HTML bodies summarised); an empty body and empty JWT are errors. packages/ai/src/providers/devin.ts:121
- [x] WIRE-385 (P2) Frames are limited to 16 MiB; tool call ids to 40 characters; large histories over 512 KiB have a recovery path. packages/ai/src/providers/devin.ts:120
- [x] WIRE-386 (P3) Connect frames are 5-byte prefixed with gzip and end-of-stream flags; error details decode Cursor/Devin error info. packages/ai/src/providers/connect-frame.ts:11

### Antigravity CLI and Apple on-device
- [x] WIRE-387 (P2) Antigravity CLI runs Google's `agy` binary as an agent-protocol child; without sign-in it says `Antigravity CLI requires sign-in. Run /login antigravity-cli.`. packages/ai/src/providers/antigravity-cli.ts:81
- [x] WIRE-388 (P2) The binary is downloaded from Google's release manifest (checked daily, stall limit 60 s, only Google's HTTPS storage); unsupported platforms are named. packages/ai/src/providers/antigravity-cli/binary.ts:7
- [x] WIRE-389 (P2) Credentials are staged into a per-account directory and refreshed with 60 s skew. packages/ai/src/providers/antigravity-cli/credentials.ts:168
- [x] WIRE-390 (P2) Host tools are served to the child through a local MCP bridge (protocol 2025-06-18, frames up to 32 MiB, duplicate names rejected); results over 8 KiB are delivered as prompt blocks. packages/ai/src/providers/antigravity-cli/mcp-bridge.ts:40
- [x] WIRE-391 (P2) Conversations are resumed from the child's store when the transcript digest matches, else forked or replayed (text capped at 150000); stores older than 14 days are swept. packages/ai/src/providers/antigravity-cli/reconcile.ts:69
- [x] WIRE-392 (P2) Timeouts: startup 60 s, tool hold 165 s with late results delivered next turn, cancel 5 s, steer 120 s, idle process stopped after 10 minutes. packages/ai/src/providers/antigravity-cli/host.ts:63
- [x] WIRE-393 (P2) Quota and auth notices become 429 `Antigravity CLI rate limited: …` and 401 `Antigravity CLI is not signed in. …`; retry notices printed by the child are not shown as answer text. packages/ai/src/providers/antigravity-cli/acp.ts:30
- [ ] WIRE-394 (P3) Apple Foundation Models run on device (availability is queried first), label images `image-N`, and report blocked content as content-blocked errors. packages/ai/src/providers/apple-foundation-models.ts:115

The fake ACP child in `packages/llm/wire/antigravity_tests.blood` checks chat, image dispatch, sign-in, retry notices and MCP replies (387, 390, 393, 429, 437). Tool continuations cover steering, cancellation, late results and idle expiry (040, 392). The checkpoint test compares the upstream SQLite fingerprint, rewinds a copy and rejects changed history (391). The loopback installer test and `packages/auth/agy_tests.blood` cover manifest checks, daily reuse and the refresh skew (388, 389).

### Dialects (text-encoded tool calling)
- [ ] WIRE-395 (P2) For models used without native tool calling, a dialect renders the tool catalog and calling instructions into the system prompt from its embedded markdown and template. packages/ai/src/dialect/catalog.ts:24
- [ ] WIRE-396 (P2) History tool calls and results are rewritten into the dialect's own text blocks; consecutive results are merged into one turn. packages/ai/src/dialect/history.ts:16
- [x] WIRE-397 (P2) A streaming scanner turns the dialect's markup in the reply text into normal thinking, text and tool-call events, holding back partial opening tags. packages/ai/src/dialect/owned-stream.ts:72
- [ ] WIRE-398 (P2) At stream end an unfinished in-band call gets invalid arguments `Incomplete in-band tool call`; the stop reason is toolUse with calls, length if truncated, else stop. packages/ai/src/dialect/owned-stream.ts:358
- [ ] WIRE-399 (P2) String parameter values are coerced to the schema's types (numbers, booleans, objects, arrays) while schema strings stay strings; call ids are minted. packages/ai/src/dialect/coercion.ts:85
- [ ] WIRE-400 (P2) `glm` dialect: `<tool_call>name` with `<arg_key>/<arg_value>` pairs. packages/ai/src/dialect/glm.ts:76
- [ ] WIRE-401 (P2) `hermes` and `qwen3` dialects: JSON `{name, arguments}` inside `<tool_call>`, results in `<tool_response>`. packages/ai/src/dialect/hermes.ts:32
- [ ] WIRE-402 (P2) `anthropic`, `minimax` and `xml` dialects: `<invoke>`/`<parameter>` blocks with their wrappers. packages/ai/src/dialect/anthropic.ts:80
- [x] WIRE-403 (P2) `kimi` and `deepseek` dialects: their special-token tool sections, with `functions.NAME:INDEX` ids for Kimi. packages/ai/src/dialect/kimi.ts:44
- [x] WIRE-404 (P2) Thinking tags and fences in plain text are split into thinking blocks, including an implied closing tag. packages/ai/src/dialect/thinking.ts:63
- [ ] WIRE-405 (P2) Tool examples can be rendered into the prompt in the dialect's call syntax. packages/ai/src/dialect/examples.ts:14
- [ ] WIRE-406 (P3) `harmony`, `gemma`, `gemini` and `qwen-xml` scanners parse their formats. packages/ai/src/dialect/harmony.ts:46

### Glyphs, grammar, prewarm and debug
- [ ] WIRE-407 (P2) Private-use-area glyphs in model-bound text are encoded as `⟦U<hex>⟧` (literal `⟦` forms as `⟦E⟧`), a notice is appended once, and replies are decoded live in text, tool arguments and the final message. packages/ai/src/utils/glyph-codec.ts:44
- [ ] WIRE-408 (P2) A tool can carry an argument grammar (`x-grammar`, lark or regex) used for constrained decoding where supported; definitions are compacted. packages/ai/src/providers/grammar.ts:34
- [x] WIRE-409 (P2) Harmony control tokens in replayed or tool text are escaped for Harmony-family models. packages/ai/src/utils/harmony-leak.ts:33
- [ ] WIRE-410 (P2) A reply that is only narration can be presented as the answer. packages/ai/src/utils/narration.ts:10
- [ ] WIRE-411 (P2) The provider connection is prewarmed (at most every 30 s, timeout 10 s) before the first request. packages/ai/src/providers/connection-prewarm.ts:48
- [ ] WIRE-412 (P2) Two tool names that encode to the same wire name are an error `Tool names "a" and "b" both encode as "x"`. packages/ai/src/utils/tool-names.ts:17
- [ ] WIRE-413 (P3) Leaked Harmony markers or glitch tokens in output are detected. packages/ai/src/utils/harmony-leak.ts:66
- [ ] WIRE-414 (P3) PI_REQ_DEBUG writes each request and response to debug files. packages/ai/src/utils/request-debug.ts:6

### Shims, gateway client and wire servers
- [ ] WIRE-415 (P2) Session and attribution headers per provider: x-session-id, Claude/Codex session and thread ids, OpenCode affinity, referer/title, User-Agent, never overwriting caller headers where "if absent". packages/ai/src/providers/inference-headers.ts:128
- [ ] WIRE-416 (P2) Kimi Code models route to the OpenAI or Anthropic form by the model's resolved format; none resolved is an error. packages/ai/src/providers/kimi.ts:39
- [ ] WIRE-417 (P2) pi-native gateway client posts to `<base>/v1/pi/stream` and re-emits its events; errors become gateway errors, empty body is `auth-gateway returned empty body`, stalls have their own timeout texts. packages/ai/src/providers/pi-native-client.ts:159
- [ ] WIRE-418 (P2) Anthropic Messages server: parses requests into a context and encodes responses, SSE events and errors in Anthropic form. packages/ai/src/providers/anthropic-messages-server.ts:379
- [ ] WIRE-419 (P2) OpenAI Chat server: same for chat completions, keeping replayed opaque reasoning. packages/ai/src/providers/openai-chat-server.ts:83
- [ ] WIRE-420 (P2) OpenAI Responses server: same for the Responses API. packages/ai/src/providers/openai-responses-server.ts:352
- [ ] WIRE-421 (P3) Synthetic models route to the OpenAI or Anthropic form the same way. packages/ai/src/providers/synthetic.ts:26
- [ ] WIRE-422 (P3) The delta tunnel (`/v1/tunnel`, subprotocol `omp-tunnel.v1`) sends request bodies as differences over one socket. packages/ai/src/providers/delta-tunnel-frame.ts:19
- [ ] WIRE-423 (P3) pi-native server side parses the context and streams frames. packages/ai/src/providers/pi-native-server.ts:55
- [ ] WIRE-424 (P3) Embeddings, images, rerank, speech, transcription and System One servers parse their request forms and encode responses. packages/ai/src/providers/embeddings-server.ts:57
- [ ] WIRE-425 (P3) Video server encodes gateway job ids and submit/poll responses. packages/ai/src/providers/video-server.ts:225
- [ ] WIRE-426 (P3) Scripted mock provider for tests records calls and refuses models not made by it. packages/ai/src/providers/mock.ts:258
- [ ] WIRE-427 (P3) Claude Cowork transport adds diagnostic headers and reports a connection lost before the response. packages/ai/src/providers/cowork-fetch.ts:317
- [ ] WIRE-428 (P3) Codex attestation header and Stencil speed/served-tier headers are applied when their providers are active. packages/ai/src/providers/openai-codex-attestation.ts:12

### Images, embeddings and rerank
- [x] WIRE-429 (P2) Image generation dispatches by model API (openai-images, openrouter-images, google-generative-ai, Responses/Codex hosted, antigravity); others say `Image generation does not support model API <api>`. packages/ai/src/images/index.ts:49
- [x] WIRE-430 (P2) OpenAI-style images post to `/images/generations` or `/images/edits` with b64 replies, size/aspect handling per backend, edit image limits (xAI 3, Stencil 5), falling back on 404. packages/ai/src/images/openai-images.ts:29
- [x] WIRE-431 (P2) Hosted image generation needs a carrier model (`Hosted image generation requires an explicit carrier model`) and streams the image tool result. packages/ai/src/images/openai-hosted.ts:170
- [x] WIRE-432 (P2) OpenRouter images post to `<base>/images`; a model without base URL is an error. packages/ai/src/images/openrouter-images.ts:5
- [x] WIRE-433 (P2) Gemini images come from generateContent; malformed JSON is an error. packages/ai/src/images/google-generative-ai.ts:18
- [x] WIRE-434 (P2) Downloaded image URLs must succeed and be an image type, else `Image download failed (<status>)` or `Image URL returned unsupported content type`. packages/ai/src/images/shared.ts:145
- [x] WIRE-435 (P2) Embeddings post model, input, encoding_format, dimensions, user to `<base>/embeddings`, decode float or base64 vectors and usage; bad shape is `… embeddings response is malformed`. packages/ai/src/embeddings/openai-embeddings.ts:87
- [x] WIRE-436 (P2) Rerank posts model, query, documents, top_n, return_documents to `<base>/rerank`. packages/ai/src/rerank/openrouter-rerank.ts:87
- [x] WIRE-437 (P3) Antigravity images run the CLI agent with its image prompts; no image is `<provider>/<model> returned no image`. packages/ai/src/images/antigravity-cli.ts:41

### Speech, transcription and video
- [ ] WIRE-438 (P2) Speech APIs are xai-tts, openai-speech and xiaomi-tts; requests time out after 60 s (150 s Stencil) and error bodies without status count as 502. packages/ai/src/speech/transport.ts:10
- [x] WIRE-439 (P2) openai-speech posts `/audio/speech` and rejects sampleRate and bitRate. packages/ai/src/speech/openai-speech.ts:12
- [x] WIRE-440 (P2) xai-tts posts `/tts`, voice `eve`, language auto, 24000 Hz, 128000 bps, at most 60000 characters, mp3/wav/pcm, no instructions. packages/ai/src/speech/xai-tts.ts:11
- [x] WIRE-441 (P2) Transcription posts audio to `/audio/transcriptions` and decodes text, usage and seconds; other APIs are refused. packages/ai/src/transcription/openai-transcriptions.ts:78
- [x] WIRE-442 (P2) xai-stt posts `/stt` and rejects prompt, temperature and segment timestamps with named errors. packages/ai/src/transcription/xai-stt.ts:36
- [x] WIRE-443 (P3) xiaomi-tts speaks over `/chat/completions`, rejects rate and speed options, and a reply without audio is an error. packages/ai/src/speech/xiaomi-tts.ts:27
- [x] WIRE-444 (P3) Video generation submits to `/videos`, polls `/videos/<id>` and downloads `/videos/<id>/content`; no body is an error. packages/ai/src/video/openrouter-video.ts:164

### Judgment backends
- [x] WIRE-445 (P2) Judgments can run on a chat model: the state and question are rendered as a text prompt (max 4096 tokens) and the reply is parsed to one of the labels. packages/ai/src/judgment/chat.ts:28
- [x] WIRE-446 (P2) Reply parsing for choices and yes/no is tolerant and returns nothing when unparseable, which triggers the retry prompt. packages/ai/src/judgment/text.ts:175
- [ ] WIRE-447 (P2) Native judgment posts questions to the model's judgment endpoint: 10 s timeout, 3 attempts, backoff 500 ms to 5 s, errors `<label> API error (<status>): …`. packages/ai/src/judgment/native.ts:276
- [ ] WIRE-448 (P3) TypeSafe is the default native provider (model `jev-latest`, base URL and model overridable). packages/ai/src/judgment/native.ts:75
- [x] WIRE-449 (P3) Wire forms per backend: TypeSafe, OpenRouter, Stencil, Workers AI, Liquid, NACE, Ollama, SubQ, OpenAI Decisions and Gemini Decisions (no box questions). packages/ai/src/judgment/systemone.ts:163
- [ ] WIRE-450 (P3) Image and box inputs are validated against what the backend accepts, with named errors. packages/ai/src/judgment/native.ts:157

### Mid-conversation tools, Cursor queries and blobs
- [ ] WIRE-451 (P2) Tools added or redefined during a conversation are planned per model (carried as additional tools, or redeclared at the head) and recorded on the assistant message so replay matches. packages/ai/src/utils/tool-changes.ts:51
- [ ] WIRE-452 (P2) Which models can carry additional tools, and whether only new or any tool may be redefined, is decided by the model's compat. packages/ai/src/utils/tool-carry.ts:36
- [ ] WIRE-453 (P2) Cursor's interaction queries (web search, Exa, web fetch, ask question, switch mode, create plan, VM setup) are each answered so the run continues. packages/ai/src/providers/cursor/interaction-query.ts:107
- [x] WIRE-454 (P2) Images stored as blob references are not sent as data when unresolved; a placeholder goes instead. packages/ai/src/utils/blob-ref.ts:45

## Gaps

Read selectively (function lists, constants, error strings and main paths), not line by line: `providers/anthropic.ts` and its helpers, `openai-shared.ts`, `openai-completions.ts`, `openai-responses.ts`, `openai-codex-responses.ts`, `amazon-bedrock.ts`, `google-shared.ts`, `google-interactions.ts`, `cursor.ts` and `cursor/`, `gitlab-duo-workflow.ts`, `devin.ts`, `antigravity-cli/`, `dialect/`, `judgment/`, the media clients and the wire servers. Rows for dialect scanners, wire servers, the delta tunnel, glyph and grammar handling rest largely on names and signatures; read the file before writing its test.

Barely or not opened: `*-wire.ts` and `*-server-schema.ts` type files, `.proto` files, `aws-sigv4.ts` and `aws-eventstream.ts` bodies, `anthropic-compaction.ts`, `openai-codex-compaction.ts`, `openai-responses-state.ts` and `-session.ts`, `utils/schema/` beyond its constraints document and function list. Upstream tests were not mined for edge cases. Partial JSON parsing lives mostly in the `pi-utils` package and is not covered. `auth/`, `auth-broker/`, `auth-gateway/`, `registry/` and `usage/` belong to other areas.
