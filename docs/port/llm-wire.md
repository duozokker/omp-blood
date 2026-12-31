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

## Rows

### Dispatch, keys and options

- [ ] WIRE-000 (P1) `streamSimple`/`completeSimple` accept `apiKey` as a string or a resolver; with neither a stored nor an environment key (and the provider not `allowsMissingApiKey`, Vertex or Bedrock) they fail with a MissingApiKey error naming the provider. packages/ai/src/stream.ts:623
- [ ] WIRE-000 (P1) Dispatch order: `transport: "pi-native"` first, then a provider stream hook, then an extension-registered custom API, then Vertex/Bedrock, then keyless providers, then `gitlab-duo`, `gitlab-duo-agent`, Kimi Code endpoint, `synthetic`, else the `model.api` switch. packages/ai/src/stream.ts:1157
- [ ] WIRE-000 (P1) An unknown `model.api` fails with `Unhandled API: <api>` (`Unhandled API in mapOptionsForApi: <api>` from the option mapper). packages/ai/src/stream.ts:750
- [ ] WIRE-000 (P1) A provider disabled by its auth rules is never called, even with an explicit key. packages/ai/src/stream.ts:596
- [ ] WIRE-000 (P1) Without a `sessionId`, `streamSimple` generates a random UUID for the request. packages/ai/src/stream.ts:840
- [ ] WIRE-000 (P1) The default `maxTokens` is `options.maxTokens ?? model.maxTokens`; with `cacheReplay` on a Responses surface it is 16. packages/ai/src/stream.ts:1664
- [ ] WIRE-000 (P1) Sampling options are dropped when `compat.supportsSamplingParams === false` (all seven), and `temperature`/`top_p`/`top_k` individually when the route's allowed list omits them. packages/ai/src/stream.ts:854
- [ ] WIRE-000 (P1) Tool choice mapping: Anthropic/Bedrock `required`→`any`, named → `{type:"tool",name}`; OpenAI `any`→`required`, named → `{type:"function",function:{name}}`; Google `required`→`any`, named → `{mode:"ANY",allowedFunctionNames:[name]}`; `computer` maps to nothing. packages/ai/src/stream.ts:1378
- [ ] WIRE-000 (P1) A requested effort is clamped/mapped to the model: listed efforts pass, `compat.reasoningEffortMap`/`thinking.effortMap` entries pass, an unsupported one raises the catalog's unsupported-effort error; a model with `reasoning` but no `thinking` metadata sends no effort. packages/ai/src/stream.ts:1472
- [ ] WIRE-000 (P1) Without a requested effort (or with `disableReasoning`/`forceReasoningOff`) unverified thinking controls stay off the wire. packages/ai/src/stream.ts:912
- [ ] WIRE-000 (P1) Models with mandatory reasoning (`thinking.requiresEffort`, not `suppressWhenOff`) clamp "off" to the default/lowest supported effort. packages/ai/src/stream.ts:1517
- [ ] WIRE-000 (P1) Anthropic thinking budgets by effort: minimal 1024, low 4096, medium 8192, high 16384, xhigh 32768, max 32768; `thinkingBudgets[effort]` overrides; a budget <= 0 disables thinking. packages/ai/src/stream.ts:1322
- [ ] WIRE-000 (P1) With a caller `maxTokens` the thinking budget is added on top (capped at the model max; 64000 when the caller gave none on budget models); if the cap leaves less than budget+4000 the budget shrinks, and below 1024 thinking is disabled. packages/ai/src/stream.ts:1319
- [ ] WIRE-000 (P1) `PI_NO_INTERLEAVED_THINKING=1` turns off the interleaved-thinking budget path. packages/ai/src/stream.ts:1320
- [ ] WIRE-000 (P1) `hideThinkingSummary` sends Anthropic `thinking.display: "omitted"` and no Responses reasoning summary; else `thinkingTitles` → `titles`, then `thinkingProgressUpdates` → `updates`. packages/ai/src/stream.ts:1721
- [ ] WIRE-000 (P1) Google thinking: `google-level` models send a thinking level and grow `maxOutputTokens` by the effort budget; budget models send `thinkingBudget` (custom, catalog, else -1 dynamic), shrink it to `maxTokens-1024`, and turn thinking off if that is <= 0. packages/ai/src/stream.ts:1573
- [ ] WIRE-000 (P1) Thinking off on Google sends budget 0 for budget models that allow it, level `MINIMAL` for suppress-when-off level models. packages/ai/src/stream.ts:1494
- [ ] WIRE-000 (P1) API `openrouter` goes to the Responses adapter unless `PI_OPENROUTER_RESPONSES=0`, which selects chat completions. packages/ai/src/stream.ts:668
- [ ] WIRE-000 (P1) `resolveHeaders` models resolve their headers before every request, including retries. packages/ai/src/stream.ts:512
- [ ] WIRE-000 (P2) Bedrock-Claude budgets: minimal 1024, low 2048, medium 8192, high 16384, xhigh 16384, max 32768; the output cap is raised to budget+1024 when possible, else the budget is cut to cap-1024. packages/ai/src/stream.ts:1359
- [ ] WIRE-000 (P2) Effort `persistent` is allowed only on Codex models that support it (`Persistent reasoning requires a supported Codex model`); with reasoning disabled it is cleared. packages/ai/src/stream.ts:1461
- [ ] WIRE-000 (P2) Explicit OpenAI prompt caching on a model without `supportsPromptCacheBreakpoints` fails with `OpenAI explicit prompt caching is unsupported for <provider>/<id>; enable compat.supportsPromptCacheBreakpoints only for a compatible endpoint.` packages/ai/src/stream.ts:1565
- [ ] WIRE-000 (P2) `providers.maxInFlightRequests[provider]` (floored, >=1), capped by the auth rule's plan ceiling, queues requests FIFO per process and through an installed cross-process slot broker; aborting while queued rejects with `Provider request aborted before dispatch`. packages/ai/src/stream.ts:255
- [ ] WIRE-000 (P2) Plan-capped providers queue per credential: lane `shared:<provider>:<first 22 chars of base64url sha256 of the bearer>` (`anonymous` without one). packages/ai/src/stream.ts:235
- [ ] WIRE-000 (P2) `requiresGlyphTokenization` models get the request glyph-encoded and the reply (and Cursor exec calls) decoded. packages/ai/src/stream.ts:571
- [ ] WIRE-000 (P2) Vertex-hosted OpenAI/Anthropic endpoints authenticate with an ADC bearer, substitute `{project}`/`{location}` in the URL, strip `/v1/messages` or `/chat/completions` after `:streamRawPredict`, and for Claude replace body `model` with `anthropic_version: "vertex-2023-10-16"`. packages/ai/src/stream.ts:431
- [ ] WIRE-000 (P2) A model-configured Bedrock `User-Agent` is forwarded to the pi-native gateway unless the caller set one; Bedrock guardrail fields and merged `requestMetadata` travel with it. packages/ai/src/stream.ts:941

### Credential rotation and auth retry

- [ ] WIRE-000 (P1) Before anything replay-unsafe was emitted (only `start` buffered), a 401, a 403 (not a concurrency cap), a usage limit or a model-entitlement denial asks the key resolver for another credential and re-sends; after the first content event the error is surfaced. packages/ai/src/stream.ts:970
- [ ] WIRE-000 (P1) Signed-content rejections, "client access disabled" messages and the OpenCode free-tier gate never rotate credentials. packages/ai/src/stream.ts:784
- [ ] WIRE-000 (P1) A resolver that throws fails with `Failed to resolve API key for provider <p>: <cause>`; a sealed-credential error passes through unchanged. packages/ai/src/stream.ts:1078
- [ ] WIRE-000 (P1) When every credential fails, the most informative of the failures is reported and its buffered events are flushed first. packages/ai/src/stream.ts:1115
- [ ] WIRE-000 (P2) Each attempt's `credentialId` is stamped on the partial and final message; a credential known not to offer the requested service tier has the tier withheld and `disabledFeatures` records it. packages/ai/src/stream.ts:981
- [ ] WIRE-000 (P2) An aborted signal stops rotation and emits the captured failure. packages/ai/src/stream.ts:1098

### Event stream, timeouts and aborts

- [ ] WIRE-000 (P1) Events are delivered in push order; `done`/`error` resolves `result()`; pushes after the terminal event are dropped; ending without a result fails with `Stream ended without a final result`. packages/ai/src/utils/event-stream.ts:19
- [ ] WIRE-000 (P1) Each thinking block gets `duration` (ms from `thinking_start` to `thinking_end`) on the partial and final message. packages/ai/src/utils/event-stream.ts:240
- [ ] WIRE-000 (P1) Every error message is classified (`errorId`) as it enters the stream. packages/ai/src/utils/event-stream.ts:243
- [ ] WIRE-000 (P1) First-event timeout default 900000 ms: `streamFirstEventTimeoutMs`, else `PI_STREAM_FIRST_EVENT_TIMEOUT_MS`; 0 disables; error `Provider stream timed out while waiting for the first event`. packages/ai/src/providers/register-builtins.ts:44
- [ ] WIRE-000 (P1) Idle timeout default 900000 ms: `streamIdleTimeoutMs`, else `compat.streamIdleTimeoutMs`, else `PI_STREAM_IDLE_TIMEOUT_MS`/`PI_OPENAI_STREAM_IDLE_TIMEOUT_MS`; 0 disables; error `Provider stream stalled while waiting for the next event`; `start` events do not count as progress. packages/ai/src/providers/register-builtins.ts:43
- [ ] WIRE-000 (P1) OpenAI-family timeouts: `PI_OPENAI_STREAM_FIRST_EVENT_TIMEOUT_MS` wins, and the first-event budget is never below the idle budget. packages/ai/src/utils/idle-iterator.ts:80
- [ ] WIRE-000 (P1) Time the consumer spends on local work the provider waits for (tool bridges) does not count as provider silence. packages/ai/src/utils/event-stream.ts:207
- [ ] WIRE-000 (P1) A caller abort yields an `error` event with `stopReason: "aborted"`, message = the abort reason text or `Request was aborted`, zero usage and the Abort flag. packages/ai/src/providers/register-builtins.ts:175
- [ ] WIRE-000 (P1) Aborting `stallSignal` ends the request as a retryable stream-timeout error, not a caller abort. packages/ai/src/providers/register-builtins.ts:106
- [ ] WIRE-000 (P2) Google Interactions uses 300000 ms for both timeouts. packages/ai/src/providers/register-builtins.ts:81
- [ ] WIRE-000 (P2) `onProviderRetry` receives `{at, attempt, maxAttempts?, status?, reason (first line, 200 chars), delayMs}`; observer errors are ignored. packages/ai/src/utils/retry-wait.ts:15
- [ ] WIRE-000 (P3) Extensions can register custom API streams and replace the Bedrock/Cursor implementation; `createAssistantMessageEventStream()` is public. packages/ai/src/providers/register-builtins.ts:30

### Retry

- [ ] WIRE-000 (P1) A provider stop with no text/tool call/image, `usage.output <= 1`, no error and not `pause_turn`/`compaction` is retried up to 2 times with 500 ms, 1000 ms backoff, unless `acceptEmptyResponse`. packages/ai/src/utils/empty-completion-retry.ts:29
- [ ] WIRE-000 (P1) A replay-safe retry only happens while nothing meaningful (non-empty delta/end or image) was forwarded; earlier events are buffered and dropped with the failed attempt. packages/ai/src/utils/empty-completion-retry.ts:49
- [ ] WIRE-000 (P1) Discarded attempts that billed tokens are reported through `onDiscardedAttempt(message, "empty-completion"|"provider-error")`. packages/ai/src/utils/empty-completion-retry.ts:234
- [ ] WIRE-000 (P1) Provider-retryable = not a usage limit/policy refusal/retries-exhausted/blocked/payload error; `x-should-retry: true|false` decides; other 4xx except 408/429 are final (except the Aliyun multimodal 400); else transient transport, stream-parse, socket-drop, envelope and errno patterns retry. packages/ai/src/error/retryable.ts:55
- [ ] WIRE-000 (P1) Retry delay hints: the largest of `retry-after-ms`, `retry-after` (seconds or HTTP date), `x-ratelimit-reset-ms`, `x-ratelimit-reset` (epoch or delta) is used, and appended to the message as ` retry-after-ms=N`. packages/ai/src/utils/retry-after.ts:45
- [ ] WIRE-000 (P1) A server delay above `maxRetryDelayMs` (default 60000, 0 = no cap) fails at once with the delay in the error so the caller handles it. packages/ai/src/types.ts:794
- [ ] WIRE-000 (P2) `maxHttpAttempts` caps HTTP attempts for chat completions, Responses SSE and Anthropic. packages/ai/src/types.ts:746
- [ ] WIRE-000 (P2) A `x-ratelimit-limit-*: 0` header is reported as `(<header>: 0 — this plan grants no allowance for the model; switch models or upgrade the plan)`. packages/ai/src/error/rate-limit.ts:155

### Error classification and messages

- [ ] WIRE-000 (P1) Context overflow is flagged by the provider code `context_length_exceeded|context_window_exceeded|model_context_window_exceeded` or by any of the listed message patterns (Anthropic "prompt is too long", Bedrock, OpenAI "exceeds the context window", Google, xAI, Groq, OpenRouter, llama.cpp, LM Studio, MiniMax, Kimi, Ollama, message-count caps), but not on 429/402. packages/ai/src/error/flags.ts:101
- [ ] WIRE-000 (P1) `400 (no body)`/`413 (no body)` and a 400 `read body failed` count as overflow. packages/ai/src/error/flags.ts:172
- [ ] WIRE-000 (P1) A 413 or "payload/entity too large"/byte-limit message without token wording is PayloadRejected: never retried and not treated as token overflow. packages/ai/src/error/flags.ts:174
- [ ] WIRE-000 (P1) Transient: 429, 5xx, errno codes, overload/capacity/rate-limit/network/timeout wording; a terminal 4xx on the outer error keeps wrapped transport phrases non-retryable. packages/ai/src/error/flags.ts:253
- [ ] WIRE-000 (P1) Usage limit: quota/balance/spend/subscription-cap wording (English and Chinese), `usage_limit_reached`, `insufficient_quota`, 402 billing bodies, opaque 429; concurrency caps and TPM/RPM throttles are transient instead. packages/ai/src/error/rate-limit.ts:423
- [ ] WIRE-000 (P1) Rate-limit reasons and backoffs: quota 30 min, rate limit 30 s, concurrency 5 s, capacity 45 s + up to 30 s jitter, server error 20 s, unknown 30 min. packages/ai/src/error/rate-limit.ts:17
- [ ] WIRE-000 (P1) Google `RESOURCE_EXHAUSTED` bodies are read from `ErrorInfo`/`QuotaFailure`/`RetryInfo` (per-day or zero quota = exhausted; per-minute = rate limit unless the delay is >= 5 min). packages/ai/src/error/rate-limit.ts:182
- [ ] WIRE-000 (P1) 401/403 are AuthFailed, except a 403 concurrency cap. packages/ai/src/error/flags.ts:255
- [ ] WIRE-000 (P1) HTTP status is taken from `status`/`statusCode`/`errorStatus`/`response.status`/cause (depth 2), else parsed from message text (`status: N`, `HTTP N`, `API error (N)`, ...). packages/ai/src/error/flags.ts:581
- [ ] WIRE-000 (P1) `retriable(id)` is false for content-blocked, payload-rejected, retries-exhausted or replay-unsafe turns; true for transient, usage limit, thinking loop, stale item, provider finish error, empty response, malformed function call. packages/ai/src/error/flags.ts:600
- [ ] WIRE-000 (P1) A transient failure with `x-should-retry: false` gets RetriesExhausted. packages/ai/src/error/finalize.ts:110
- [ ] WIRE-000 (P1) A blank provider error becomes `<provider> request failed: HTTP <status>, <code>, <cause>` (`... HTTP <status> (no body)` for a usage limit). packages/ai/src/error/finalize.ts:130
- [ ] WIRE-000 (P1) Lost connections read `connection lost after <t>, <n>MB request body, no response received` and `Connection error: <cause>.`/`Request timed out.` packages/ai/src/error/classes.ts:255
- [ ] WIRE-000 (P1) HTTP error detail comes from `error.message` / `error` / `message` of the body, else the raw text; the machine code from `error.code`/`type`. packages/ai/src/error/classes.ts:53
- [ ] WIRE-000 (P1) HTML error pages are summarized to the `<title>` (or stripped text, max 200 chars; `HTTP <n> HTML error page`). packages/ai/src/error/html-body.ts:43
- [ ] WIRE-000 (P1) Errors delivered inside a 200 stream are turned into HTTP-like errors: known codes map to 429/503, message `<status> <detail> (<code>)`, detail stripped of tags/control chars and capped at 4096; quota/invalid-request/context codes are not retryable. packages/ai/src/error/body-error.ts:275
- [ ] WIRE-000 (P2) Account-policy denials (Codex `cyber_policy` / ChatGPT-account model refusal, Cursor plan, Anthropic `oauth_not_allowed_for_organization`/`permission_error`, Google AI plan required, Gemini verification) flag AccountPolicy so another account is tried. packages/ai/src/error/flags.ts:267
- [ ] WIRE-000 (P2) Strict-tool/grammar rejections, fast-mode-unsupported and `cache_control` rejections get their own flags so the provider drops that feature and retries. packages/ai/src/error/flags.ts:418
- [ ] WIRE-000 (P2) Model-entitlement denials (including `Unknown model ID: X`, per-user quota model refusal) rotate credentials only when the named model matches the requested one. packages/ai/src/error/flags.ts:1154
- [ ] WIRE-000 (P2) A limit worded "limit for this model" blocks only that model on the credential (`errorModelScoped`). packages/ai/src/error/rate-limit.ts:635
- [ ] WIRE-000 (P2) OAuth refresh failures are definitive on `invalid_grant|invalid_token|unauthorized_client|revoked|refresh token expired` or a non-transient 401. packages/ai/src/error/flags.ts:510
- [ ] WIRE-000 (P2) Provider-specific error text is rewritten: GitHub Copilot, ClinePass, llama.cpp malformed tool JSON (`Local Ollama model emitted malformed tool-call JSON ...`), OpenCode free-tier gate. packages/ai/src/error/format.ts:41
- [ ] WIRE-000 (P2) Network failures are labelled offline / unreachable / refused / tls with host and code. packages/ai/src/error/network-cause.ts:14

### Service tier and premium accounting

- [ ] WIRE-000 (P2) Family of a model: Devin lane models → `devin`; OpenRouter/Stencil by model class; `openai`/`openai-codex` → openai; `anthropic-messages` → anthropic; `google`/`google-vertex` → google; OpenAI models on other relays (not Fireworks, not Copilot) → openai. packages/ai/src/types.ts:244
- [ ] WIRE-000 (P2) `service_tier` is sent only where realized: never `auto`; OpenAI all; OpenRouter flex/scale/priority; Google flex/priority; Vertex/Fireworks priority; Codex gates `priority`/`scale`/`ultrafast` by the model's advertised list; unsupported `ultrafast` degrades to `priority`. packages/ai/src/types.ts:309
- [ ] WIRE-000 (P2) Anthropic `priority` becomes `speed:"fast"` on first-party hosts; fast-mode SKUs always send it; Stencil never. packages/ai/src/types.ts:184
- [ ] WIRE-000 (P2) A served/realized `priority` (and OpenAI `ultrafast`) counts 1 premium request; cost multiplier is the catalog's `serviceTierCost`, else 0.5 flex / 2 priority for OpenAI. packages/ai/src/types.ts:474
- [ ] WIRE-000 (P2) Legacy persisted scalar tiers load as family maps: `priority` → openai+anthropic+google, `openai-only`, `claude-only`, other values → openai; echoed `fast` parses as `priority`. packages/ai/src/types.ts:508

### Tool argument validation

- (P1) Calling an unknown tool raises the tool-not-found error for that name. @@ utils/validation.ts|export function validateToolCall(
- (P1) Arguments that did not parse fail with `Validation failed for tool "X": Tool call arguments are not valid JSON.\nParse Error: …\nRaw JSON:\n…` (raw JSON bounded). @@ utils/validation.ts|Tool call arguments are not valid JSON
- (P1) Final failure text: `Validation failed for tool "X":\n<issues>` + `\n\nExpected parameters: a (required), b (optional)` (only for missing/unknown root argument) + `\n\nReceived arguments:\n<pretty JSON>`, strings cut at 256 chars with `… [truncated N chars]`; `{original, normalized}` when repairs changed them. @@ utils/validation.ts|const errorMessage = `Validation failed for tool
- (P1) Repair rounds are limited to 5 and run only after the first validation fails (except the always-on normalizations). @@ utils/validation.ts|const MAX_COERCION_PASSES
- (P1) Optional fields sent as `null`/`"null"` are removed, optional `""` removed only when the property schema rejects it, and schema defaults are substituted, even for valid calls. @@ utils/validation.ts|function normalizeOptionalNullsForSchema
- (P1) Numeric strings become numbers, `true/1/yes/on` and `false/0/no/off` become booleans, booleans become 1/0 where a number is expected, scalars become strings, objects are JSON-stringified when only a string is accepted. @@ utils/validation.ts|function tryCoerceBoolean(
- (P1) JSON-string containers are parsed where an object/array is expected (nesting up to 3); a non-array value where an array is required is wrapped in an array. @@ utils/validation.ts|const MAX_NESTED_JSON_STRING_PARSE_DEPTH
- (P1) Nearly-valid JSON strings are healed by deleting or swapping one bracket within the last 7 characters; raw control characters and literal escapes in strings are repaired. @@ utils/validation.ts|function tryHealMalformedJson
- (P1) Unknown keys in closed schemas are dropped (kept for tools with their own lenient refusal). @@ utils/validation.ts|issue.keyword === "unrecognized"
- (P1) Trailing CR/LF is trimmed from `path, paths, file, file_path, filePath, filepath, url, uri, title, label`, never inside `content, input, body, text, command, code, payload`. @@ utils/validation.ts|const IDENTIFIER_STRING_KEYS
- (P1) A tool with one required string parameter adopts the only other string field when the model misnamed it (not when ambiguous). @@ utils/validation.ts|function normalizeSingleStringField(
- (P1) Double-JSON-encoded keys (`"\"op\""`) are unwrapped (depth 3) and enum strings are whitespace-trimmed to match. @@ utils/validation.ts|const MAX_KEY_DECODE_DEPTH
- (P2) Flattened keys like `questions[0].id` are rebuilt into arrays/objects (index limit 100000). @@ utils/validation.ts|const MAX_FLATTENED_INDEX
- (P2) A JSON-stringified array for a `string | string[]` field is decoded. @@ utils/validation.ts|function normalizeStringEncodedArrayUnions
- (P2) A custom-format tool called as a JSON function has its `input` read through the custom format. @@ utils/validation.ts|A custom-format payload sent as a JSON function call
- (P2) Leaked `<arg_key>/<arg_value>` markup inside a string argument is split back into the separate arguments when validation fails. @@ utils/validation.ts|function healInbandArgSpill

### Tool schema normalization

- (P1) Zod/ArkType/JSON Schema tool parameters are turned into wire JSON Schema: empty schemas normalized, nullable-scalar `anyOf` collapsed, const unions folded to enums, declared objects closed, root exclusive-required unions flattened. @@ utils/schema/wire.ts|export function toolWireSchema
- (P1) OpenAI strict mode: every object gets `additionalProperties:false` and all keys required; optional ones become nullable (`anyOf` with `{type:"null"}`); validation keywords are stripped and `default` is appended to the description as ` (default: X)`; `const` becomes `enum`. @@ utils/schema/normalize.ts|export function sanitizeSchemaForStrictMode
- (P1) A schema that cannot be made strict is sent unchanged with `strict:false`; `strict:true` only when enforcement succeeded; an explicit `tool.strict:false` stays on the wire where the provider allows the key. @@ utils/schema/normalize.ts|export function tryEnforceStrictSchema
- (P1) `PI_NO_STRICT` disables strict mode everywhere and keeps the `strict` key off the wire. @@ utils/schema/adapt.ts|export const NO_STRICT
- (P1) OpenAI Responses schemas: `oneOf`, unsupported regex lookarounds (`(?=`, `(?!`, `(?<=`, `(?<!`) and `unevaluatedItems` are rewritten or removed; unsupported `patternProperties` patterns fall back to `.*`; bare open objects are kept valid. @@ utils/schema/normalize.ts|export function sanitizeSchemaForOpenAIResponses
- (P1) Google schemas drop the unsupported keyword set, turn `type:["T","null"]` into `nullable`, multi-types into `anyOf`, `const` into `enum`, add `properties:{}` to bare objects, and append dropped constraints to the description as `{key: value}`. @@ utils/schema/normalize.ts|export function normalizeSchemaForGoogle
- (P1) `$ref`/`$defs` are inlined locally (cycles kept safe) where a provider needs it. @@ utils/schema/dereference.ts|export function dereferenceJsonSchema
- (P1) Tool schemas that fail the strict meta-check report the first violation instead of being sent broken. @@ utils/schema/strict-tool-validation.ts|export function findStrictToolSchemaViolation
- (P2) MCP, Moonshot/Kimi (MFJS), Ollama, Cursor and grammar-constrained hosts each have their own sanitizer (keyword sets in `fields.ts`). @@ utils/schema/normalize.ts|export function normalizeSchemaForMoonshot
- (P2) Ollama schemas are reduced to the keywords its template understands, open subschemas widened. @@ utils/schema/normalize.ts|export function sanitizeSchemaForOllama
- (P2) Grammar-based hosts get a schema without the keywords their grammar compiler rejects. @@ utils/schema/normalize.ts|export function sanitizeSchemaForGrammar
- (P2) Foundation-model (Apple) schemas are converted to its restricted form. @@ utils/schema/foundation-models.ts|export
- (P2) Tool descriptions and schema descriptions can be stripped (deferred/description-in-prompt modes). @@ utils/schema/wire.ts|export function stripToolDescriptions

### Loop guards

- (P1) The loop guard is on unless `PI_NO_THINKING_LOOP_GUARD=1` or `loopGuard.enabled:false`; it cuts a streaming reply with `Thinking loop detected: the model repeated near-identical content (<detail>). Treating as a stream stall and retrying.` and the ThinkingLoop flag. @@ utils/thinking-loop.ts|export function loopGuardLevel
- (P1) Exact-cycle detection: 4096-char tail, checked every 128 chars, units <=60 need >=180 repeated chars, longer (<=1024) need >=1024. @@ utils/thinking-loop.ts|const EXACT_TAIL_WINDOW
- (P1) Semantic detection: >=4 near-identical segments (trigram Jaccard 0.8) among the last 16, or a run of 8 low-novelty segments; code, tables and JSON are excluded; `exactOnly` disables this. @@ utils/thinking-loop.ts|const SEGMENT_CHAR_CAP
- (P1) 16 identical tool calls in a row within one reply are cut as a loop. @@ utils/thinking-loop.ts|const TOOL_CALL_REPEAT_LIMIT
- (P1) On a cut the request is continued with the reasoning so far plus the `thinking-loop-continuation` (or planning) system interrupt, and usage of both attempts is added. @@ utils/thinking-loop.ts|function continuationContext
- (P2) Gemini: 64 consecutive titled planning headers without a tool call cut the reasoning (`loopGuard.toolCallReminder`, default on). @@ utils/thinking-loop.ts|export const GEMINI_HEADER_RUNAWAY_THRESHOLD
- (P1) Cross-turn guard: identical tool-call turns (keys sorted, intent `i` ignored), or same text with calls differing only in digits, reach a configured threshold and are reported with tool name, count, result (200) and argument (400) summaries. @@ utils/tool-call-loop-guard.ts|export class ToolCallLoopGuard
- (P2) Exempt tools reset the count unless the result is `noop` (empty polls count) or `useless`; turns with unresolved calls are counted separately; path and paging arguments keep their digits. @@ utils/tool-call-loop-guard.ts|#isExemptCall(call
- (P2) A tool input that repeats a 1..8-line period >=16 times over >=1024 lines or 64 KiB is detected while streaming. @@ utils/tool-input-loop.ts|export class ToolInputLoopDetector

### Leaked markup, text tool calls and control tokens

- (P1) On non-official endpoints, reasoning tags leaked into visible text are moved into thinking blocks while streaming. @@ utils/leaked-thinking-stream.ts|export function wrapLeakedThinkingStream(
- (P1) A tool call written as text (Kimi, DeepSeek DSML, Qwen XML grammars) does not run unless `textToolCalls:true`; it becomes a failed call saying `Nothing ran: this tool call was written as text, not made through the tool-calling interface. …`. @@ utils/stream-markup-healing.ts|const TEXT_TOOL_CALL_REFUSED
- (P1) With `textToolCalls` on, a text call lacking the intent argument is still refused. @@ utils/stream-markup-healing.ts|const TEXT_TOOL_CALL_WITHOUT_INTENT
- (P1) A healed tool call turns `stop` into `toolUse`. @@ utils/leaked-thinking-stream.ts|function healedStopReason
- (P1) Markup the reply would be parsed for (dialect tags, thinking tags, DeepSeek encoder tokens, edit headers `@@:open|find|rep`) is defused in the request with a zero-width space and restored in the reply (offsets kept in `restoredMarkup`). @@ utils/tool-markup-defuse.ts|export function withDefusedToolMarkup(
- (P2) Harmony-dialect models: `<|start|>`-style control tokens in input are escaped. @@ utils/harmony-leak.ts|export function escapeHarmonyControlTokens(
- (P2) Harmony leaks in replies (`to=functions.X` plus signal classes) are detected, the tool call recovered where possible and an audit event produced. @@ utils/harmony-leak.ts|export function detectHarmonyLeak(
- (P2) Glyph codec: private-use characters are sent as `⟦Uxxxx⟧` tokens with the `glyph-notice.md` text, literals escaped `⟦E⟧`, and decoded in text, thinking and tool arguments while streaming. @@ utils/glyph-codec.ts|export function applyGlyphCodec

### HTTP transport, proxy and diagnostics

- (P1) Proxy per provider from `PI_PROXY_<PROVIDER>` (uppercased, non-alphanumerics `_`) or `PI_PROXY`, else `HTTPS_PROXY`/`HTTP_PROXY`/`ALL_PROXY` (and lowercase). @@ utils/proxy.ts|export function getProxyForProvider
- (P1) Loopback, private, link-local, `*.localhost` and metadata hosts never use a proxy; `NO_PROXY` supports `*`, `.suffix`, `host:port`. @@ utils/proxy.ts|export function shouldBypassProxy
- (P1) OpenAI-style streaming POST makes up to 6 attempts, honoring `x-should-retry:false`, zero-allowance 429, `max_parallel_requests` admission rejections and policy refusals as final. @@ utils/openai-http.ts|const DEFAULT_MAX_ATTEMPTS
- (P1) Non-2xx becomes `<status> <detail>` (detail <=4096 chars) or `<status> status code (no body)`; non-JSON non-HTML frames in the stream are checked for in-band errors. @@ utils/openai-http.ts|export async function captureOpenAIHttpError
- (P2) Request bodies >=1024 bytes are zstd/gzip compressed for hosts whose catalog rule allows it; a 400/403/415 refusal retries plain and remembers the rejected encoding per origin. @@ utils/request-compression.ts|export function wrapFetchForRequestCompression
- (P2) `PI_REQ_DEBUG=1` writes each request and raw response to numbered files with secret headers (`key|token|secret|auth|credential|cookie`) redacted. @@ utils/request-debug.ts|const REQUEST_DEBUG_ENV
- (P2) Rejected requests are dumped under `logs/http-400-requests` (7 days, 64 MiB) and the path is mentioned in the error. @@ utils/http-inspector.ts|const HTTP_DUMP_DIR_NAME
- (P2) The delta tunnel (`deltaTunnel`, default off) sends `/messages`, `/responses`, `/chat/completions`, `/pi/stream` requests over a `/v1/tunnel` WebSocket (10 s connect), uploading only the delta. @@ utils/tunnel-fetch.ts|const TUNNELED_SUFFIXES
- (P2) `onSseEvent` observes every raw SSE frame (with comments); `onResponse` observes status/headers/request id; `onPayload` may replace the outgoing body; observer errors never break the stream. @@ types.ts|onSseEvent?: (event: RawSseEvent
- (P3) Extensions register provider hooks and custom APIs by source id and unregister them together. @@ api-registry.ts|export function registerCustomApi(

### One-shot requests, probing and side features

- (P2) One-shot side requests retry up to 3 times, 500 ms doubling to 8 s (server delay up to 30 s). @@ oneshot-retry.ts|const DEFAULT_MAX_ATTEMPTS
- (P2) Credential retry is bounded at 64 attempts, then the preferred (most informative) error is shown. @@ auth-retry.ts|export const AUTH_RETRY_MAX_ATTEMPTS
- (P2) Unknown OpenAI-compatible models are probed for thinking controls (45 s, 1024 output tokens; disable probe 128) with the prompt `What is 17 times 23? Answer with only the number.`; the result is cached in the models database. @@ thinking-probe.ts|const PROBE_TIMEOUT_MS
- (P2) Image blocks that are unresolved `blob:sha256:` refs are replaced by `[image omitted: unresolved blob reference]`. @@ utils/blob-ref.ts|UNRESOLVED_BLOB_IMAGE_PLACEHOLDER =
- (P2) Narration thinking blocks are presented as answer text to users. @@ utils/narration.ts|export function presentNarrationAsAnswer
- (P3) `/provider` details list provider, API, auth and transport facts. @@ provider-details.ts|export function getProviderDetails
