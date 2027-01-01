# Agent loop and session runtime

This area turns a prompt into model requests and tool runs: `packages/agent` owns the loop, message queues, token budgets and compaction; `AgentSession` wraps it with prompt preparation, persistence, maintenance, retry and fallback, and helpers that watch the stream (stream rules, advisors, prewalk, goals). The two layers talk through agent events, the steering and follow-up queues, and hooks (before and after tool call, turn end, before yield). Every front end drives only the session and reads its events. A port must first get the loop's turn and stop-reason rules right (every tool call gets exactly one result, also on abort), then queue delivery order, then context accounting with compaction, then retry without replaying side effects.

## Contracts

- Messages: roles user, developer, assistant, toolResult, plus session roles bashExecution, pythonExecution, custom, hookMessage, compactionSummary, branchSummary, fileMention. Assistant `stopReason`: stop, length, toolUse, error, aborted.
- Agent events: `agent_start`, `agent_end`, `turn_start`, `turn_end{message,toolResults}`, `message_start`, `message_update{message,assistantMessageEvent}`, `message_end`, `tool_execution_start{toolCallId,toolName,args,intent?}`, `tool_execution_update{partialResult}`, `tool_stream_update{update}`, `tool_execution_end{result,isError?}`.
- Session events add: `agent_pause`, `auto_compaction_start{reason: threshold|overflow|idle|incomplete, action: context-full|remote|handoff|shake|spotlight|smolscan|snapcompact}`, `auto_compaction_end{action,result,aborted,willRetry,errorMessage?,skipped?}`, `manual_compaction_start/end`, `auto_retry_start/end`, `cache_warming_start/end`, `retry_fallback_applied/succeeded`, `model_changed`, `config_warnings_changed`, `advisor_cost_changed`, `advisor_yielded`, `advisor_catchup_start/end`, `ttsr_triggered{rules}`, `todo_reminder`, `todo_auto_clear`, `todo_updated`, `irc_message`, `notice{level,message,source?}`, `thinking_level_changed`, `goal_updated`, `queue_update`.
- Tool: `goal{op: create|get|complete|pause|resume|drop, objective?: string, token_budget?: integer}`. Advisor-only tool: `advise{note, severity?: nit|concern|blocker}`.
- Session entries written by this area (format owned by the session list): model_change (roles include temporary, ephemeral, prewalk), thinking level and service tier changes, compaction, custom_message (`ttsr-injection`, `<keyword>-notice`, `tool-call-loop-redirect`), `ttsr_injection`, mode_change (goal, goal_paused, none), model_usage.
- Files read: `WATCHDOG.md`, `WATCHDOG.yml|yaml`, `SYSTEM.md`, `SYSTEM_TEMPLATE.md`, `APPEND_SYSTEM.md`, `TITLE_SYSTEM.md`, `PERSONALITY.md`, `model-instructions/*.md`. Written: `__advisor.<slug>.jsonl`.
- Config keys (defaults): `compaction.enabled` true, `.methodOrder` [remote,handoff,snapcompact,spotlight,shake,smolscan,soft], `.thresholdPercent` -1, `.thresholdTokens` -1, `.keepRecentTokens` 20000, `.midTurnEnabled` true, `.asyncEnabled` true, `.idleEnabled` true, `.idleThresholdTokens` 200000, `.idleTimeoutSeconds` 300, `.supersedeReads` true, `.dropUseless` true, `.handoffSaveToDisk` false; `contextPromotion.enabled` false; `branchSummary.enabled` false; `retry.enabled`, `.maxRetries` 10, `.baseDelayMs` 500, `.maxDelayMs` 300000, `.modelFallback` true, `.fallbackChains` {}, `.fallbackOn` any, `.fallbackRevertPolicy` cooldown-expiry; `steeringMode`/`followUpMode` one-at-a-time; `interruptMode` immediate; `steeringTarget` steer; `model.loopGuard.enabled` true; `model.toolCallLoopGuard.enabled` true, `.threshold` 5; `defaultThinkingLevel` high; `temperature`/`topP` -1; `personality` default; `includeModelInPrompt` true; `tools.intentTracing` true; `todo.enabled`/`.reminders` true, `.remindersMax` 3; `magicKeywords.enabled` true; `advisor.enabled` false, `.syncBacklog` off, `.immuneTurns` 3, `.continueSeverity` concern; `goal.enabled` true; `ttsr.enabled` true, `.contextMode` discard, `.interruptMode` always, `.repeatMode` once, `.repeatGap` 10; `prewalk.enabled` false, `.from` @default, `.into` @smol, `.auto` off; `features.unexpectedStopDetection` mechanical, `features.yieldToAsk` auto; `session.warnCost`/`maxCost` unset.

## Reuse

Blood `pkg/` (under the Blood checkout): `http`, `jsonrpc`, `regex`, `yaml`, `walk`, `diff`, `text`, `log`, `ratelimit`, `tui`, `pty`, `tree_sitter`, `syntax`. `std`: `json`, `tasks` (cancel, timeouts, linear join), `sync`, `time`, `path`, `uuid`. No tokenizer package was found in `pkg/`.

Sister port packages (files to read first):
- `agent/`: `turn.blood`, `round.blood`, `calls.blood` (loop and tool dispatch), `control.blood`, `guards.blood`, `failures.blood`, `outgoing.blood`, `reply.blood`, `titles.blood`, `roster.blood`.
- `compact/`: `compact.blood`, `cut.blood`, `summary.blood`, `tokens.blood`, `prune.blood`, `overflow.blood`, `ahead.blood` (speculative), `handoff.blood`, `manual.blood`, `policy.blood`.
- `llm/`: `retry.blood`, `retry_notice.blood`, `retry_recovery.blood`, `retry_outage.blood`, `credential_pool.blood`, `route.blood`, `effort_choice.blood`, `usage_limits.blood`, `events.blood`.
- `goals/`: `goal.blood`, `loop.blood`, `judge.blood`, `command.blood`.
- `prompt/`: `build.blood`, `context.blood`, `environment.blood`, `references.blood` (@mentions), `personality.blood`, `patches.blood`.
- `rules/`: not the same thing as stream rules; check before using.

This repo: `packages/core/message.blood` (Message, Block, ToolCall, Usage, StopReason with JSON), `packages/core/tool.blood`, `model.blood`, `seams.blood` (settings and session effects).

## Assets

Copy verbatim (bytes, `du -b`), paths under `packages/`:
- `agent/src/compaction/prompts/` (15 files, 7.5 kB): compaction, handoff, branch and turn-prefix summaries.
- `coding-agent/src/prompts/system/` (about 160 kB): system-prompt.md, project-prompt.md, custom-system-prompt.md, keyword notices, retry reminders, loop redirects, TTSR, prewalk, title and subagent prompts, `personalities/` (3 kB). Other area lists use some of these files too.
- `coding-agent/src/prompts/steering/` (333 B), `prompts/goals/` (5.9 kB), `prompts/advisor/` (7.1 kB), `prompts/session/` (2.9 kB).
- The built-in stream rules (`builtin-defaults`) are data to copy; locate them through the rule capability loader.

## Rows

### Agent loop: turns and stop reasons

- [x] AGENT-001 (P1) A run emits `agent_start`, then per turn `turn_start`, input `message_start`/`message_end`, assistant `message_start`/`message_update*`/`message_end`, tool events, `turn_end{message,toolResults}`, and finally `agent_end{messages}`. packages/agent/src/agent-loop.ts:783
- [x] AGENT-002 (P1) Input messages of a turn are only emitted once the provider request is prepared and about to be sent; if preparation fails, `turn_start` and the inputs are emitted first and the error propagates. packages/agent/src/agent-loop.ts:1613 agent/prepared_tests observes the absence of input events during prepare and their order at send. Preparation in Blood returns messages without an error channel.
- [x] AGENT-003 (P1) The loop continues while the assistant reply carries tool calls and `stopReason` is `toolUse` or `stop`; tool calls under `stop` (end_turn) are executed too. packages/agent/src/agent-loop.ts:1907
- [x] AGENT-004 (P1) Reply with `stopReason` `error` or `aborted`: every tool call in it gets a synthetic error result (keeps tool_use/result pairing), `turn_end` then `agent_end`, run ends without further polls. packages/agent/src/agent-loop.ts:1838
- [x] AGENT-005 (P1) Synthetic result texts: aborted `Tool execution was aborted`; skipped `Tool call was not executed because the assistant ended its turn`; error `Tool call was not executed because the provider stream ended with an error before the tool could run`; each followed by `: <errorMessage>` or `.`. `details` = `{__synthetic:true, source:"assistant_stop_aborted|error|skipped|length", executed:false, upstreamError?}`. packages/agent/src/agent-loop.ts:4438
- [x] AGENT-006 (P1) `stopReason:"length"` with tool calls: none run; each gets `Tool call was not executed because the assistant hit its output token limit (stop_reason: length) before the arguments could complete; the recorded arguments are truncated and unsafe to run. Do NOT retry by re-emitting the same large payload — split the work into several smaller tool calls (e.g. for `write`/`edit`, write the first chunk then append the rest with subsequent `edit` insert ops, or break the file into multiple `write` targets).` and the model is called again. packages/agent/src/agent-loop.ts:4446
- [x] AGENT-007 (P1) At each would-be stop the loop drains, in one batch and in this order: late steering, non-interrupting asides, follow-ups; if any is non-empty another turn runs. packages/agent/src/agent-loop.ts:2134
- [x] AGENT-008 (P1) Between turns inside a run, queued steering (and, while work continues, asides) is folded into the next request; after an external abort nothing is dequeued, so queued messages stay queued. packages/agent/src/agent-loop.ts:2086
- [x] AGENT-009 (P1) Aborted reply `errorMessage` is the abort reason text (e.g. the user-interrupt label), else `Request was aborted`; only tool calls that reached `toolcall_end` are kept in the partial message. packages/agent/src/agent-loop.ts:3208
- [x] AGENT-010 (P1) Continuing a transcript requires a non-empty context whose last message is not an assistant, else `Cannot continue: no messages in context` / `Cannot continue from message role: assistant`. packages/agent/src/agent-loop.ts:857
- [x] AGENT-011 (P2) The automatic continuation after a length-cut tool call happens at most 3 times in a row; the count resets on new input, on a tool that starts executing, or on a tool-less reply with visible content. packages/agent/src/agent-loop.ts:174
- [x] AGENT-012 (P2) `stopReason:"stop"` with `stopDetails.type:"pause_turn"` and no tool calls re-samples with the reply replayed, at most 8 times in a row (reset by any reply with tool calls). packages/agent/src/agent-loop.ts:2059
- [x] AGENT-013 (P2) A run started with an already-queued steering message includes it in the first request (not when the signal is already aborted). packages/agent/src/agent-loop.ts:1498
- [x] AGENT-014 (P2) A deadline (`--max-time`) aborts the run with a `TimeoutError` "Deadline exceeded" signal; past the deadline no new model call or tool batch starts and pending tool calls get `Tool execution was aborted: Deadline exceeded`. Deadlines beyond 2147483647 ms must not fire early. packages/agent/src/agent-loop.ts:1442
- [x] AGENT-015 (P2) A process-wide pause gate (`/pause`) parks the loop at the turn boundary, before the provider call and before each not-yet-started tool; running tools are never aborted by it; abort releases the park. packages/agent/src/agent-loop.ts:1585
- [ ] AGENT-016 (P2) `beforeModelCall` returning `stop` ends the run without calling the provider; if the turn was already open an empty assistant message with `stopReason:"aborted"` and `errorMessage` = reason or `Stopped before model call` is appended. packages/agent/src/agent-loop.ts:1676
- [x] AGENT-017 (P2) Abort before the first request: queued messages never delivered are removed from context (stay queued), and an empty assistant message with `stopReason:"aborted"` is emitted. packages/agent/src/agent-loop.ts:1471
- [x] AGENT-018 (P2) A dropped partial tool call on error/abort sets `stopDetails.type:"stream_interrupted_after_content"` (category = previous type, explanation = previous explanation or error message). packages/agent/src/agent-loop.ts:3088
- [x] AGENT-019 (P2) A reply with `stopReason:"error"` whose complete tool calls all name available tools, and whose error is a transient stream read/envelope/parse error (not refusal/sensitive), is turned into `toolUse` and the calls run. packages/agent/src/agent-loop.ts:3115
- [x] AGENT-020 (P2) Soft tool requirement: reminder messages are appended once per requirement id; a reply calling anything else has every call answered `Not executed: call the `<tool>` tool to resolve the pending action before using other tools.` and the next call forces `tool_choice` to that tool. packages/agent/src/agent-loop.ts:1941
- [ ] AGENT-021 (P2) Exception to the above: a trailing assistant (`toolUse`/`stop`) with tool calls without results resumes by executing them first; `agent_start` carries `resumedToolCallIds`; queued steering waits until after that batch. packages/agent/src/agent-loop.ts:1533
- [ ] AGENT-022 (P2) Live steering: providers that can inject into a running response receive queued text-only user steering mid-response; image-bearing steering waits for the boundary; delivered messages are marked `liveSteered`. packages/agent/src/agent-loop.ts:2268
- [ ] AGENT-023 (P2) `turnEnd` hooks are skipped for aborted or errored turns, but run for a graceful terminal-tool abort (subagent `yield`), after which no further model call is made. packages/agent/src/agent-loop.ts:938
- [x] AGENT-024 (P3) After 3 forced retries the run fails with `Soft tool requirement '<tool>' was not satisfied after 3 retries; aborting to avoid an unbounded retry loop.` packages/agent/src/agent-loop.ts:1975
- [ ] AGENT-025 (P3) GPT-5 Harmony protocol leakage in a reply is detected; the partial is discarded and either the call is truncated-and-resumed (max 2) or retried with temperature +0.05 (max 2), then fails `GPT-5 Harmony leak persisted after N retries (<signals>).` / `GPT-5 Harmony leak recurred after truncate-and-resume recovery (<signals>).` packages/agent/src/agent-loop.ts:1779
- [ ] AGENT-026 (P3) Provider-executed (Cursor exec) tool calls are never re-run by the loop; their buffered results are appended after the assistant message. packages/agent/src/agent-loop.ts:2510

### Agent loop: request building

- [x] AGENT-027 (P1) Each request is built as: `transformContext(messages)` → `convertToLlm` → provider normalisation → tools → `transformProviderContext`; model, system prompt, tools, reasoning, service tier and cwd are re-read per call so mid-run changes apply to the next call. packages/agent/src/agent-loop.ts:2305 agent/prepared_tests and resume_tests capture consecutive requests across model, effort, service tier and tool changes. app/extensions wraps preparation and the final provider payload.
- [x] AGENT-028 (P1) Intent tracing: every tool schema gets a first string property `i` (description `concise intent`, required unless the tool's intent mode is `optional`; omitted for `omit`/custom intent functions); union-only schemas get it per branch. packages/agent/src/agent-loop.ts:1138
- [x] AGENT-029 (P1) The `i` argument is split off before the tool sees arguments; it is trimmed, trailing periods removed, and carried as `intent` on the tool call and `tool_execution_start`. packages/agent/src/agent-loop.ts:1268
- [ ] AGENT-030 (P2) For `openai-completions` models with `compat.stripThinkingHistory`, thinking blocks are removed from replayed assistant messages. packages/agent/src/agent-loop.ts:1073
- [ ] AGENT-031 (P2) `PI_NO_INTENT=1` disables the `i` field; `PI_INTENT_DESC` overrides its description; a tool whose own schema declares `i` gets no injection and keeps it as an argument. packages/agent/src/agent-loop.ts:1206
- [ ] AGENT-032 (P2) Tool examples are appended to each tool description; when descriptions are pruned (catalog rendered in system prompt) wire tools carry empty descriptions and schema annotations stripped. packages/agent/src/agent-loop.ts:1206
- [ ] AGENT-033 (P2) In-band (text) tool dialect, only with `textToolCalls` allowed (`PI_DIALECT` or config): tools are rendered into the system prompt, history is re-encoded, replies are parsed back into tool calls, and a fabricated `<tool_response>` aborts the stream. packages/agent/src/agent-loop.ts:2323
- [ ] AGENT-034 (P2) Tool definitions already sent in this session but no longer active are re-declared as inactive tools so the prompt prefix stays cached. packages/agent/src/agent-loop.ts:2353
- [ ] AGENT-035 (P2) The API key is resolved per call (refreshable resolver), with the requested service tier; `metadata` is resolved after credential selection. packages/agent/src/agent-loop.ts:2453
- [ ] AGENT-036 (P3) `video_read` native tools are offered only to models with `compat.supportsVideoRead`. packages/agent/src/agent-loop.ts:2336

### Agent loop: tool dispatch

- [x] AGENT-037 (P1) All tool calls of one reply start concurrently; result messages are emitted in call order regardless of completion order. packages/agent/src/agent-loop.ts:3892
- [x] AGENT-038 (P1) A tool may wait for earlier calls of the same batch (`earlierSettled`) according to its effect (read/write/exec classification). packages/agent/src/agent-loop.ts:3779
- [x] AGENT-039 (P1) Each tool emits `tool_execution_start{toolCallId,toolName,args,intent}`, `tool_execution_update{partialResult}`*, `tool_execution_end{result,isError}`. packages/agent/src/agent-loop.ts:4013
- [ ] AGENT-040 (P1) Arguments are validated (and `beforeToolCall` run) before the assistant `message_end`, so a hook's argument rewrite is what history, events and execution all see; a validation failure becomes an error result with the validation text. packages/agent/src/agent-loop.ts:3499
- [x] AGENT-041 (P1) Unknown tool: `Tool <name> not found`, plus `. Did you mean <x>?` or `. Closest available: a, b, c` for names sharing the last `__`/`_` segment (≥3 chars). packages/agent/src/agent-loop.ts:3342
- [x] AGENT-042 (P1) A blocked call (hook) errors with the block reason; a thrown error becomes an error result whose text is the error message. packages/agent/src/agent-loop.ts:4051
- [x] AGENT-043 (P1) A user interrupt (abort) reaches every running tool; a call aborted before start answers `Tool was not executed because the run was aborted: <reason>.` packages/agent/src/agent-loop.ts:4500
- [ ] AGENT-044 (P1) Queued steering during a batch aborts only `interruptible` (pure wait) tools and skips unstarted ones; other tools get a cooperative steering signal (auto-backgroundable work detaches) and are never killed. packages/agent/src/agent-loop.ts:3847
- [x] AGENT-045 (P1) Skipped text: `Skipped due to queued user message. Do not count this skipped result as completed work or verification. After the queued message is handled on the next step, retry the skipped tool if it is still needed.` with variants for parent steering, system advisory, peer interrupt, queued aside and background completion. packages/agent/src/agent-loop.ts:4511
- [ ] AGENT-046 (P2) Tools are matched by `name`, then `customWireName`, then a host fallback resolver; a fallback alias is recorded in history under the canonical name. packages/agent/src/agent-loop.ts:3298
- [ ] AGENT-047 (P2) Malformed tool results are repaired: non-array content → `Tool returned an invalid result: missing content array.`; bad blocks → `Tool returned an invalid result: N content block(s) had an unsupported shape.`; an error result without substantive content → `Tool failed with no output.`; text blocks are sanitised. packages/agent/src/agent-loop.ts:687
- [x] AGENT-048 (P2) Empty or duplicate tool call ids (within the reply or earlier in the run) are replaced: duplicates get `_dupN` within the id length limit, blank ones a minted id. packages/agent/src/agent-loop.ts:3447
- [ ] AGENT-049 (P2) `interruptMode` `immediate` (default) or `wait`: `wait` leaves side-effecting tools unsignalled by steering but still cuts interruptible waits; peer IRC escalates in both. packages/agent/src/agent-loop.ts:3705
- [ ] AGENT-050 (P2) Peer IRC, queued asides and finished background jobs cut interruptible waits (polled every 250 ms); only IRC raises the cooperative detach signal. packages/agent/src/agent-loop.ts:3813
- [ ] AGENT-051 (P2) Extra context returned by hooks or reported by tools is appended once after the batch as one context message; hook context is dropped when that call errored or was skipped. packages/agent/src/agent-loop.ts:4338
- [x] AGENT-052 (P2) A tool that completed before an interrupt landed keeps its real result. packages/agent/src/agent-loop.ts:4170
- [ ] AGENT-053 (P3) Detached tools keep reporting progress through a separate callback after the run's stream has ended. packages/agent/src/agent-loop.ts:4103

### Agent object, queues, pause, tool arguments

- [x] AGENT-054 (P1) The agent refuses a second concurrent run: `Agent is already processing. Use steer() or followUp() to queue messages, or wait for completion.` (`continue` while busy likewise). packages/agent/src/agent.ts:138
- [x] AGENT-055 (P1) Two queues: steering (delivered at the next boundary inside the run) and follow-up (delivered only when the agent would stop). Each has mode `one-at-a-time` (default) or `all`. packages/agent/src/agent.ts:611
- [ ] AGENT-056 (P1) Queued messages can be popped back last-in-first-out per queue (edit/dequeue key) and cleared per queue or all; clearing all also drops pending tool-choice directives. packages/agent/src/agent.ts:1972
- [x] AGENT-057 (P1) A queued batch dequeued but not yet in the transcript is restored to the front of its queue when the run aborts, and stays listed as pending until the request opens. packages/agent/src/agent.ts:1400 agent/prepared_tests aborts in prepare with another message already waiting. modes/rpc_tests checks pending visibility until message recording.
- [x] AGENT-058 (P1) Tool arguments are validated against the tool schema (coercions from the validator); validation errors become the tool's error result. packages/agent/src/tool-arguments.ts:24
- [x] AGENT-059 (P2) In `one-at-a-time` mode adjacent records that belong together (grouping predicate) are delivered as one unit. packages/agent/src/agent.ts:1906
- [ ] AGENT-060 (P2) Esc can withdraw undelivered queued input (live-steered first, then per-batch, oldest first) so the aborted run neither records nor requeues it. packages/agent/src/agent.ts:1469
- [ ] AGENT-061 (P2) Promoting queued follow-ups to steering / prioritising steering keeps relative order within both groups. packages/agent/src/agent.ts:1785
- [ ] AGENT-062 (P2) `abort(reason, {detachTools:true})` first raises the cooperative signal so backgroundable tools detach into jobs, then aborts the run. packages/agent/src/agent.ts:2031
- [x] AGENT-063 (P2) Continuing with queued messages: when the transcript ends on an assistant reply, the next queued steering/follow-up starts the run; with nothing queued: `No messages to continue from`. packages/agent/src/agent.ts:2160
- [ ] AGENT-064 (P2) A tool result that arrives after a request already went out without it is delivered as a separate user-role late-result notice, never by rewriting the earlier call slot. packages/agent/src/agent.ts:1993
- [ ] AGENT-065 (P2) Wire tool definitions are pinned per session/model so tool changes mid-session do not rewrite the cached prompt prefix; withdrawn tools remain declared as inactive. packages/agent/src/sent-tool-definitions.ts:8
- [x] AGENT-066 (P2) A side request (for `/btw`, handoff, recaps) is built from the same system prompt, tools and stream options as the main conversation so it hits the prompt cache. packages/agent/src/agent.ts:1236
- [x] AGENT-067 (P2) A tool marked `lenientArgValidation` keeps unknown root keys and, on schema mismatch, receives raw arguments with `__parseError`/`__rawJson` removed; unparseable provider JSON is never lenient. packages/agent/src/tool-arguments.ts:24
- [x] AGENT-068 (P2) API-level refusals (`stopDetails.type` `refusal`/`sensitive` with `stopReason:error`) are not replayed to the provider; a provider-error tool placeholder is replayed as `Tool call was not executed because the provider stream ended with an error before the tool could run.` without the provider's error text. packages/agent/src/replay-policy.ts:13
- [ ] AGENT-069 (P3) Process pause: `pause()` returns false if already paused; host holds are independent of the user pause; resume wakes every parked loop. packages/agent/src/pause.ts:20
- [ ] AGENT-070 (P3) Speculative execution: a tool may open a stream session while its arguments stream; the session is committed only if the final (hook-revised) call matches, else discarded; launching effects needs host authorisation (`host does not authorize speculative launches`). packages/agent/src/speculative-execution.ts:100
- [x] AGENT-071 (P3) `excludeFromContext` messages (`!!` bash, excluded custom rows) are saved and drawn but never sent. packages/agent/src/message-context.ts:7
- [ ] AGENT-072 (P3) A proxy stream function: POSTs to a proxy server with a bearer token and rebuilds the partial message from delta events `start`, `text_*`, `thinking_*`, `toolcall_*`, `done`, `error`. packages/agent/src/proxy.ts:40

### Token counting and output budget

- [x] AGENT-073 (P1) Local token counts use the model's catalog tokenizer family (`claude-v3/v47/v5/v5-sonnet`, `qwen2/3`, `deepseek-v3`, `kimi-k2`, `glm5`, `minimax`, `llama4`, `gemma3/4`, `gemini4`, `cl100k`, `o200k`), else `o200k_base`; unknown encoding falls back to bytes (strict) or bytes/4 (approximate). packages/agent/src/tokenizer.ts:40
- [ ] AGENT-074 (P2) Images are priced by the model's image rule from header dimensions (unknown size = most expensive); snapcompact frames by frame price; audio 32 tokens/s, video 263 tokens/s on top. packages/agent/src/image-tokens.ts:50
- [ ] AGENT-075 (P2) Replayed reasoning is counted only when the reader replays it (signed thinking, Responses history, demoted thinking text); compaction floor excludes encrypted reasoning bytes. packages/agent/src/tokenizer.ts:204
- [x] AGENT-076 (P2) `max_tokens` is lowered to fit `contextWindow - prompt - headway(64)` (floor 1024) for providers that reject prompt+output overflow; prompt = last provider usage + local tail × 1.1 + 16 tokens per message. packages/agent/src/output-budget.ts:100
- [ ] AGENT-077 (P3) A request whose local count alone leaves no room for 1024 output tokens in the window is refused before sending with the estimate. packages/agent/src/output-budget.ts:180

### Run collector and telemetry

- [ ] AGENT-078 (P2) With telemetry on, `agent_end` carries a run summary (per-chat and per-tool records, tool status `ok/error/skipped/blocked/timeout/aborted`, token/cost totals) and coverage (tools available/invoked). packages/agent/src/run-collector.ts:22
- [ ] AGENT-079 (P3) OpenTelemetry GenAI spans `invoke_agent`, `chat <model>`, `execute_tool <tool>` (plus handoff/judgment) with `gen_ai.*` and `omp.gen_ai.*` attributes; off when no telemetry is configured. packages/agent/src/telemetry.ts:197
- [ ] AGENT-080 (P3) Message content is captured on spans only with `OTEL_INSTRUMENTATION_GENAI_CAPTURE_MESSAGE_CONTENT` (or `captureMessageContent`). packages/agent/src/telemetry.ts:74
- [ ] AGENT-081 (P3) Subagent run summaries aggregate into the parent's counters. packages/agent/src/run-collector.ts:445

### Compaction: triggers and thresholds

- [x] AGENT-082 (P1) `compaction.enabled` (default true) gates automatic maintenance; an empty method order also disables it. packages/coding-agent/src/session/context-settings.ts:122
- [x] AGENT-083 (P1) Default trigger: context tokens > min(window − reserve, 690000); reserve = max(15% of window, `reserveTokens` default 16384); a defaulted reserve impossible for a small window becomes 15% (min 1). packages/agent/src/compaction/compaction.ts:437
- [x] AGENT-084 (P1) Context tokens for the decision = max(provider-reported usage (`contextTokens`, else total minus orchestration), local estimate of stored conversation). packages/agent/src/compaction/compaction.ts:422
- [x] AGENT-085 (P1) Checked after each finished turn (and `agent_end`), before a new prompt is sent (with pending message tokens), and mid-turn between tool results and the next request (`compaction.midTurnEnabled` default true; subagents always). packages/coding-agent/src/session/session-maintenance.ts:4195
- [x] AGENT-086 (P1) Context overflow error from the current model: drop the failed turn from context, try promotion, else run overflow maintenance and retry the turn automatically. packages/coding-agent/src/session/session-maintenance.ts:4578
- [x] AGENT-087 (P2) `compaction.thresholdTokens` > 0 wins (clamped to [1, window−1]; at or past the window falls back to the prompt budget); else `compaction.thresholdPercent` > 0 clamped 1–99% of window; both default -1. packages/agent/src/compaction/compaction.ts:437
- [x] AGENT-088 (P2) Per-model thresholds (`compaction.modelThresholds`, enabled by `modelThresholdsEnabled` default true) rescale from a model base window without capping requests. packages/coding-agent/src/session/model-compaction-threshold.ts:1
- [x] AGENT-089 (P2) Stale usage from before the latest compaction is ignored so a fresh compaction does not immediately retrigger; after a pass pressure counts as resolved only at ≤ 0.8×threshold. packages/coding-agent/src/session/session-maintenance.ts:4406
- [x] AGENT-090 (P2) If system prompt plus always-sent tool schemas alone exceed the recovery band: `Compaction cannot create headroom. The system prompt and always-sent tool schemas alone exceed the recovery band; …` and no automatic continuation. packages/coding-agent/src/session/session-maintenance.ts:228
- [x] AGENT-091 (P2) If a pass frees too little and the last turn is irreducible: `Compaction freed too little context to make progress. The most recent turn alone is too large to reduce further; … or switch to a larger-context model.` packages/coding-agent/src/session/session-maintenance.ts:5948
- [x] AGENT-092 (P2) Failed compaction leaves a notice `Compaction failed: context is still ~N tokens, over the M-token ceiling. …` and suppresses further LLM passes (shake only) until usage drops below the recovery band or the model changes. packages/coding-agent/src/session/session-maintenance.ts:3873
- [ ] AGENT-093 (P2) Overflow errors from a different model or older than the latest compaction do not trigger maintenance; overflow right after a promotion retries on the promoted model. packages/coding-agent/src/session/session-maintenance.ts:4724
- [x] AGENT-094 (P2) `stopReason:length`: if the window still had room and something was delivered keep it and warn `Response hit the <provider>/<model> output limit (N tokens) and was truncated.` packages/coding-agent/src/session/session-maintenance.ts:4797
- [x] AGENT-095 (P2) `length` with nothing delivered and room left: drop the turn, append a developer retry note (output tokens, attempt n of 3) and continue; window exhausted: compact and retry. packages/coding-agent/src/session/session-maintenance.ts:4862
- [x] AGENT-096 (P2) After 3 empty `length` recoveries: `Length-stop recovery gave up after 3 consecutive \`length\` responses from <provider>/<model> with no text or tool call. Try switching models or raising the model's max output tokens.` packages/coding-agent/src/session/session-maintenance.ts:4853
- [x] AGENT-097 (P2) HTTP 413/payload rejection with local headroom is not compacted: notice `The provider rejected the request size or media budget (HTTP 413), but ~N tokens of headroom remain locally — this is NOT necessarily a token-context problem. …`; usage-backed overflow without a method says it IS a token-context problem and names the settings. packages/coding-agent/src/session/session-maintenance.ts:408
- [x] AGENT-098 (P2) `contextPromotion.enabled` (default false): before compacting, switch temporarily to the model's configured promotion target if it has a strictly larger window and credentials. packages/coding-agent/src/session/session-maintenance.ts:5057
- [ ] AGENT-099 (P2) Automatic maintenance emits `auto_compaction_start{reason: overflow|threshold|idle|incomplete, action: context-full|handoff|snapcompact|remote…}` and `auto_compaction_end{result,aborted,willRetry,errorMessage?,skipped?}`. packages/coding-agent/src/session/session-maintenance.ts:7085
- [x] AGENT-100 (P2) After a successful automatic pass, an agent-authored auto-continue prompt resumes work (`compaction.autoContinue` default true), not when the last turn was a terminal text answer with nothing queued. packages/coding-agent/src/session/session-maintenance.ts:8375
- [x] AGENT-101 (P2) A user prompt submitted while compaction runs waits for it; Esc aborts the automatic pass (`aborted:true`, no commit). packages/coding-agent/src/session/session-maintenance.ts:2921
- [ ] AGENT-102 (P3) Provider error flagged "requires compaction" recovers at most 2 times, then `Stopped automatic compaction recovery after N attempts: the provider still requires a shorter history. Run /compact, /shake, or /new, …` packages/coding-agent/src/session/session-maintenance.ts:4594

### Compaction: method chain

- [x] AGENT-103 (P1) `compaction.methodOrder` default `["remote","handoff","snapcompact","spotlight","shake","smolscan","soft"]`; unusable or failing methods advance to the next; error text `… ; trying the next preferred compaction method.`; final `Context overflow recovery failed: …` / `Incomplete response recovery failed: …` / `Auto-compaction failed: …`. packages/coding-agent/src/session/compaction/registry.ts:1 agent/prepared_tests pins the default order. agent/compact_tests checks skipped methods, handoff failure, retry and exhausted recovery.
- [ ] AGENT-104 (P1) Usability: `remote` needs a remote endpoint or provider-native route; `snapcompact` an image-capable model (excluded for byte-limit 413); `handoff` never for overflow; `spotlight` only when the service is available. packages/coding-agent/src/session/compaction/registry.ts:150
- [x] AGENT-105 (P1) `soft`: local LLM summary of old history; keeps about `compaction.keepRecentTokens` (20000) of recent turns verbatim, never cutting before a tool result; a split turn gets its own turn-prefix summary. packages/agent/src/compaction/compaction.ts:580
- [x] AGENT-106 (P1) Summary request: system = summarization system prompt, user = `<conversation>…</conversation>` + `<previous-summary>` (update prompt when present) + extra context + prompt + `Additional focus: <instructions>`. packages/agent/src/compaction/compaction.ts:1134
- [x] AGENT-107 (P2) Legacy `compaction.strategy` (+`remoteEnabled`) is migrated to `methodOrder`: context-full→[remote,soft], handoff→[handoff,remote,soft], shake/shake-summary→[shake,…], snapcompact→[snapcompact,…], off→[]. packages/coding-agent/src/config/settings.ts:3625
- [ ] AGENT-108 (P2) `handoff` is skipped when the request would miss the prompt cache and a later method can run; `remote` is skipped when stored history exceeds the window. packages/coding-agent/src/session/session-maintenance.ts:7260
- [x] AGENT-109 (P2) The kept tail is shrunk to land within 0.8×threshold, and scaled down when real prompt tokens exceed local estimates. packages/agent/src/compaction/compaction.ts:1680
- [x] AGENT-110 (P2) Conversation serialisation: `[User]:`, `[Think]:`, `[Assistant]:`, `[Tool Call]: name(k=json, …); …`, `[Tool Result]:` (cut at 2000 chars with `[... N more characters truncated]`); useless call pairs omitted; boundary tags escaped. packages/agent/src/compaction/utils.ts:100
- [x] AGENT-111 (P2) Summary max output = min(0.8×reserve, 16384) or `compaction.summaryMaxTokens`; input too large is folded over windows, halving on context-overflow; empty → `Summarization failed: empty summary`; length stop → `Summarization failed: model output ended incomplete (stopReason: length)`. packages/agent/src/compaction/compaction.ts:969
- [x] AGENT-112 (P2) A short PR-style summary is generated too and shown in the UI; read/modified file lists are collected from read/write/edit calls, carried across compactions and appended to the summary. packages/agent/src/compaction/compaction.ts:1361
- [x] AGENT-113 (P2) Compaction model candidates: active model then role fallbacks; auth failure → `Compaction requires usable credentials for <provider>/<id>. Configure <provider> credentials or assign an authenticated fallback role such as modelRoles.smol.` packages/coding-agent/src/session/session-maintenance.ts:5116
- [x] AGENT-114 (P2) Summarizer errors retry with `retry.baseDelayMs`×2^n up to `retry.maxRetries` (provider retry-after honoured; >30 s with other candidates moves on); overflow and auth errors are not retried. packages/coding-agent/src/session/session-maintenance.ts:8055
- [ ] AGENT-115 (P2) OpenAI Responses remote compaction V2 (streamed `compaction_trigger`, retained message budget `v2RetainedMessageBudget` 64000, `remoteStreamingV2Enabled` true) with V1 `/responses/compact` fallback; history stored in entry `preserveData` and replayed natively. packages/agent/src/compaction/openai.ts:412
- [ ] AGENT-116 (P2) Anthropic (incl. Bedrock) server compaction beta, with instructions prompt and native replay of the compaction block. packages/agent/src/compaction/anthropic.ts:1
- [ ] AGENT-117 (P2) A native summary a newly selected model cannot replay is not reused; history behind it is re-read. packages/agent/src/compaction/compaction.ts:1521
- [x] AGENT-118 (P2) `handoff`: a side request with the live system prompt and tools (`toolChoice:none`) writes a handoff document that must contain `## Goal`, else `Handoff generation produced no content|an invalid document` (auto: try next method). packages/coding-agent/src/session/compaction/handoff.ts:90
- [ ] AGENT-119 (P2) `snapcompact`: history archived as images without an LLM call; a result that would not reduce or fit falls to the next method with a warning; dead ends rebuild at a smaller frame budget or drop attached images with a `Compaction dead-end recovery: …` notice. packages/coding-agent/src/session/session-maintenance.ts:6214
- [x] AGENT-120 (P2) `shake`: elides useless/superseded results, compacts then elides low-relevance tool results and blocks, keeping newest user message and last reply; auto protects 16000 recent tokens and needs ≥4000 savings. packages/agent/src/compaction/shake.ts:100
- [ ] AGENT-121 (P2) Shaken content is saved to an artifact and placeholders point at it; `shake could not save a recovery artifact` when a required save fails; if not enough is freed the next method runs. packages/coding-agent/src/session/session-maintenance.ts:1701
- [x] AGENT-122 (P2) `/shake` modes: default (protect 4000 tokens, no minimum), images, thinking; returns counts of results/blocks/images dropped and tokens freed. packages/coding-agent/src/session/session-maintenance.ts:1278
- [ ] AGENT-123 (P2) `smolscan`: the `@smol` model marks key turns kept verbatim and writes a digest; errors `smolscan requires a configured @smol model`, `smolscan: no API key available for <model>`; <2 turns or too little freed tries the next method. packages/coding-agent/src/session/session-maintenance.ts:8596
- [ ] AGENT-124 (P3) `compaction.remoteEndpoint`: POST `{systemPrompt,prompt}` → `{summary,shortSummary?}`; 300 s timeout. packages/agent/src/compaction/openai.ts:95
- [ ] AGENT-125 (P3) `compaction.handoffTimeoutSeconds` (0 = none) → `Handoff timed out after Ns (compaction.handoffTimeoutSeconds)`; `handoffSaveToDisk` writes auto handoffs to `handoff-<iso>.md` in artifacts. packages/coding-agent/src/session/compaction/handoff.ts:30
- [ ] AGENT-126 (P3) `snapcompact.systemPrompt` (none/agents-md/all, default none) and `snapcompact.toolResults` (false) move those into images per request; `snapcompact.shape` auto; archive re-rendered for readers with other image rules. packages/coding-agent/src/session/context-settings.ts:517
- [x] AGENT-127 (P3) `spotlight`: ranks regions against the follow-up query via the remote Spotlight service (`spotlight.url`, `model`, `thinking` med, `timeoutMs` 5000) and trims to `compaction.spotlightTargetTokens` (64000). packages/coding-agent/src/session/compaction/spotlight.ts:535

### Compaction: manual, idle, speculative, pruning

- [x] AGENT-128 (P1) `/compact [mode] [focus]`: mode one of remote, snapcompact, handoff, spotlight, shake, smolscan, soft; non-mode first word means focus text; `/compact snapcompact|shake` with focus → `/compact <mode> does not take focus instructions.` packages/coding-agent/src/session/compaction/registry.ts:300
- [x] AGENT-129 (P1) Manual compaction aborts a live turn, emits `manual_compaction_start`/`_end`, ends the order with `soft` if missing, and resumes an interrupted turn afterwards. packages/coding-agent/src/session/session-maintenance.ts:1719 agent/prepared_tests checks manual method selection and soft fallback. agent/compact_tests checks manual event boundaries and resumption.
- [x] AGENT-130 (P1) Manual no-ops: `Already compacted`, `Nothing to compact (session too small)`, `Nothing to shake`; concurrent: `Compaction already in progress`; no model: `No model selected`. packages/coding-agent/src/session/session-maintenance.ts:2060
- [ ] AGENT-131 (P2) Cancelling yields `Compaction cancelled`; a session that changed while summarising discards with `Conversation changed while compacting; discarded the summary`. packages/coding-agent/src/session/session-maintenance.ts:2297
- [ ] AGENT-132 (P2) Idle compaction (`compaction.idleEnabled` true, methods `["spotlight","shake"]`, ≥`idleThresholdTokens` 200000, after `idleTimeoutSeconds` 300 clamped 60–3600, or 5 s before a long-cache refresh); never while streaming. packages/coding-agent/src/session/compaction/idle-gate.ts:60
- [ ] AGENT-133 (P2) Cold resume: on the next user turn after the cache expired, idle timeout passed or model switched, prefix-free methods run before sending; a pending chip previews method and tokens and can be cancelled. packages/coding-agent/src/session/session-maintenance.ts:3999
- [ ] AGENT-134 (P2) Models with persistent prompt caches skip idle compaction unless the model was switched; a warm cache skips it. packages/coding-agent/src/session/compaction/idle-gate.ts:80
- [x] AGENT-135 (P2) Per-turn pruning independent of compaction: `compaction.supersedeReads` (true) replaces older reads of a re-read file with `[Superseded by a newer read of this file]`; `compaction.dropUseless` (true) with `[Uneventful result elided]`. packages/agent/src/compaction/pruning.ts:60
- [ ] AGENT-136 (P2) Age pruning keeps 40000 recent tokens, needs ≥20000 savings, never prunes `skill` results, `skill://` reads or `ask` answers; pruned text `[Output truncated - N tokens]`; respects the warm cache suffix (8000 tokens, flush after idle). packages/agent/src/compaction/pruning.ts:40
- [ ] AGENT-137 (P2) The compaction is stored as a session entry (summary, shortSummary, firstKeptEntryId, tokensBefore, details, preserveData); context after it = summary message + kept tail + later entries; provider sessions are reset and todo phases/plan reference re-synced. packages/coding-agent/src/session/session-maintenance.ts:3603
- [ ] AGENT-138 (P2) Extensions get `session_before_compact` (may cancel or supply the result) and a post-compaction event. packages/coding-agent/src/session/session-maintenance.ts:5330
- [ ] AGENT-139 (P2) Memory backends contribute extra context to the summary. packages/coding-agent/src/session/session-maintenance.ts:2795
- [x] AGENT-140 (P2) Branch summaries (tree navigation, `branchSummary.enabled` false, reserve 16384) summarise the abandoned path; `No content to summarize` / `No summary generated`. packages/agent/src/compaction/branch-summarization.ts:294
- [ ] AGENT-141 (P2) `/auto-compact` toggle sets `compaction.enabled` for the session and optionally persists. packages/coding-agent/src/session/session-maintenance.ts:8991
- [ ] AGENT-142 (P3) Speculative compaction (`compaction.asyncEnabled` true): near the threshold a background remote/handoff/soft summary is prepared and committed instantly at the next boundary; discarded if branch/model/headroom changed; disabled when an extension handles `session_before_compact`. packages/coding-agent/src/session/session-maintenance.ts:3003
- [ ] AGENT-143 (P3) Cache bridge: during a long tool call a compaction can be started before the prompt-cache entry expires and applied when the result lands. packages/coding-agent/src/session/session-maintenance.ts:3152
- [ ] AGENT-144 (P3) `compaction.experimentalContextManagement` (false): notes-backed context windows with a `new_context` request and reminder instead of summaries. packages/coding-agent/src/session/session-maintenance.ts:2467

### Automatic retry

- [x] AGENT-145 (P1) `retry.enabled`, `retry.maxRetries` (10), `retry.baseDelayMs` (500), `retry.maxDelayMs` (300000, 0 = uncapped). Delay = min(base×2^(n−1), 8000) with up to 25% downward jitter. packages/coding-agent/src/session/retry-fallback-chains.ts:117
- [x] AGENT-146 (P1) Retried: turns with `stopReason:error` classified transient, timeout, usage limit, malformed call or account policy; not context overflow, request-body read timeouts or signed-content rejections. packages/coding-agent/src/session/turn-recovery.ts:2357
- [x] AGENT-147 (P1) A turn is not replayed once it produced tool calls, images, server tools or committed visible text; thinking-only, whitespace and buffered text are replayable; unrun calls with synthetic `executed:false` results are replay-safe for refusals, malformed calls and transport errors. packages/coding-agent/src/session/turn-recovery.ts:2405
- [x] AGENT-148 (P1) The failed assistant turn is removed from context, `auto_retry_start{attempt,maxAttempts,delayMs,errorMessage,errorId}` is emitted, then the run continues without a new user message; success ends with `auto_retry_end{success:true}`. packages/coding-agent/src/session/turn-recovery.ts:4255
- [x] AGENT-149 (P1) Esc during the wait cancels the retry, emits `auto_retry_end{success:false}` and resolves the pending prompt. packages/coding-agent/src/session/turn-recovery.ts:4462
- [x] AGENT-150 (P1) Out of budget: final error `Retry budget exhausted after N retry|retries: <error>`. packages/coding-agent/src/session/turn-recovery.ts:4154
- [x] AGENT-151 (P1) Server-provided retry-after wins over backoff; a wait above `maxDelayMs` with no other credential/model fails at once: `Provider requested|Retry requires Nms wait, exceeds retry.maxDelayMs (Mms). Original error: …`. packages/coding-agent/src/session/turn-recovery.ts:4210
- [x] AGENT-152 (P1) Empty stop (no text, no tool call): drop it from the transcript, add a developer reminder, retry up to 3; then errors `Assistant returned empty stop after retry cap; try switching models or \`/shake images\` to remove archived frames` (variants for output tokens without content, and `no final output`). packages/coding-agent/src/session/turn-recovery.ts:1488
- [x] AGENT-153 (P2) Rate/concurrency/capacity errors without retry-after use reason-specific minimum backoffs. packages/coding-agent/src/session/turn-recovery.ts:3735
- [ ] AGENT-154 (P2) Usage-limit error: rotate to another credential of the provider and retry immediately; else wait for the earliest unblock; `retry.waitForUsageReset` (false) allows sleeping past the cap when the provider states the reset; billing-cap errors fail at once. packages/coding-agent/src/session/turn-recovery.ts:3770
- [x] AGENT-155 (P2) Empty provider aborts (`Request was aborted`, `The operation was aborted`) not caused by the user are retried, at most 2 in a row. packages/coding-agent/src/session/turn-recovery.ts:2286
- [x] AGENT-156 (P2) Stream failure after rendered text only (stall, HTTP/2 reset, premature close, socket closed): keep the partial, add a developer resume reminder and continue (max 3); the turn is marked continued so its error is hidden. packages/coding-agent/src/session/turn-recovery.ts:1040
- [x] AGENT-157 (P2) Stream failure after all tool calls have results keeps the turn and continues (no re-execution). packages/coding-agent/src/session/turn-recovery.ts:2443
- [x] AGENT-158 (P2) Responses request-body read timeout: one shake-and-retry per prompt, else terminal with `Could not safely reduce this request before retrying it.` packages/coding-agent/src/session/turn-recovery.ts:2315
- [x] AGENT-159 (P2) Malformed function call / strict-schema enforcement failure: developer correction reminder, retry up to 3. packages/coding-agent/src/session/turn-recovery.ts:974
- [ ] AGENT-160 (P2) Unexpected-stop detection (`features.unexpectedStopDetection` none/mechanical/smart, default mechanical): thinking-only stops are retried; smart mode asks a judge model (15 s, needs score ≥ threshold) whether a text-only stop quit early; max 3 reminders. packages/coding-agent/src/session/turn-recovery.ts:1586
- [ ] AGENT-161 (P2) Precise mode: a side turn checks a final text answer against the turn's facts and can inject up to a capped number of corrections. packages/coding-agent/src/session/turn-recovery.ts:1693
- [ ] AGENT-162 (P2) Yield-to-ask (`features.yieldToAsk` auto/on/off, default auto; interactive main agent): a judge detects a question ending in plain text, a form is extracted and shown, the answer starts the next turn. packages/coding-agent/src/session/turn-recovery.ts:1871
- [x] AGENT-163 (P2) Tool-call loop guard (`model.toolCallLoopGuard.enabled` true, `threshold` 5, `exemptTools` ["wait","vibe_wait"]): the same call with the same result repeated injects a `tool-call-loop-redirect` message (tool, count, args, result summary); unresolved calls use a variant prompt. packages/coding-agent/src/session/settings-tool-call-loop-guard.ts:20
- [x] AGENT-164 (P2) Thinking/assistant text loop guard (`model.loopGuard.enabled`, `checkAssistantContent`, `toolCallReminder`, all true) cuts looping streams and continues on the same model (no fallback for thinking loops). packages/coding-agent/src/session/settings.ts:387
- [ ] AGENT-165 (P2) Manual retry (`/retry`): only when idle; removes the failed turn and synthetic results with a fresh budget; if a fully failed tool batch had complete arguments, the tools are re-executed without a model call. packages/coding-agent/src/session/turn-recovery.ts:4604
- [x] AGENT-166 (P2) Bare resume after Esc before any output re-sends the unanswered prompt, dropping cut-off thinking-only turns. packages/coding-agent/src/session/turn-recovery.ts:4651
- [x] AGENT-167 (P2) Retry settings can be toggled for the session (`set_auto_retry`) and persisted. packages/coding-agent/src/session/turn-recovery.ts:4533
- [ ] AGENT-168 (P3) Account-policy denial rotates through each stored credential at most once. packages/coding-agent/src/session/turn-recovery.ts:3855
- [ ] AGENT-169 (P3) Stale OpenAI Responses item errors reset the provider session and retry immediately; some known thinking-then-close routes and stencil failures retry only once. packages/coding-agent/src/session/turn-recovery.ts:3705
- [ ] AGENT-170 (P3) Classifier refusal with category `reasoning_extraction`: retry without replayed foreign reasoning, resample once mid-stream, then lower effort once; final error suggests `Use /handoff --local …`. packages/coding-agent/src/session/turn-recovery.ts:4000
- [ ] AGENT-171 (P3) Anthropic fallback-credit handle from a refusal is redeemed on an allowed target model by replaying the frozen request. packages/coding-agent/src/session/turn-recovery.ts:3260

### Model fallback chains

- [ ] AGENT-172 (P2) `retry.fallbackChains` maps a role name, `provider/model[:effort]` or `provider/[prefix/]*` to an ordered list of selectors; `retry.modelFallback` (true) enables it. packages/coding-agent/src/session/retry-fallback-chains.ts:468
- [ ] AGENT-173 (P2) Chain key precedence: exact model+effort, normalised effort, any-effort model key, longest wildcard, hinted role, role whose assigned model matches (`default` first), then `default`. packages/coding-agent/src/session/retry-fallback-chains.ts:468
- [ ] AGENT-174 (P2) Candidates are those after the current entry; a wildcard entry keeps the model id (drops vendor prefix when the target lacks it); a `default` chain applies to roles without their own. packages/coding-agent/src/session/retry-fallback-chains.ts:664
- [ ] AGENT-175 (P2) A candidate is skipped when cooling down, already tried this turn, a no-op switch, without credentials, too small for the context (`Fallback skipped for context fit: …`), above the effort ceiling, or another provider in offline mode. packages/coding-agent/src/session/turn-recovery.ts:3180
- [ ] AGENT-176 (P2) On switch emit `retry_fallback_applied{from,to,role,reason}` (warning `Fallback: <from> -> <to>` + reason `Request failed: …`/`Turn stopped: …`), record an ephemeral model change, reset the retry budget, delay 0. packages/coding-agent/src/session/turn-recovery.ts:3030
- [ ] AGENT-177 (P2) `retry.fallbackRevertPolicy` `cooldown-expiry` (default) returns to the primary before a later turn once its cooldown expired (`never` keeps the fallback); refusal fallbacks are pinned. packages/coding-agent/src/session/turn-recovery.ts:3481
- [x] AGENT-178 (P2) Cooldown of a failed selector = retry-after, else reason-based, else 5 minutes. packages/coding-agent/src/session/turn-recovery.ts:2714
- [ ] AGENT-179 (P2) `retry.fallbackOn` any/usage-limit/except-usage-limit filters which failures walk the chain; non-retryable errors also consult the chain. packages/coding-agent/src/session/turn-recovery.ts:3394
- [ ] AGENT-180 (P2) `retry.usageAwareFallback` (false): before a request, if quota is at/below `usageReservePct`, apply `usageReservePolicy` confirm/auto/fail-closed (`Usage preflight blocked: …; reserve policy is fail-closed.`); returns with notice `Back on <model>: its usage recovered.` packages/coding-agent/src/session/turn-recovery.ts:2817
- [ ] AGENT-181 (P2) Invalid chains warn at startup, e.g. `retry.fallbackChains must be a mapping…`, `…references unknown model: X`, `…unknown provider`; revalidated after model discovery. packages/coding-agent/src/session/retry-fallback-chains.ts:290
- [ ] AGENT-182 (P3) `retry.rateLimitWalksChain` (false) walks the chain on rate limits even with signed thinking; otherwise same-provider Anthropic switches are deferred while the signer can still be retried. packages/coding-agent/src/session/turn-recovery.ts:3220
- [ ] AGENT-183 (P3) A primary with no credential can use a keyed fallback at startup. packages/coding-agent/src/session/turn-recovery.ts:2922
- [ ] AGENT-184 (P3) A Fireworks `-fast` model failing before content degrades to the base model for the session, even with retries off. packages/coding-agent/src/session/turn-recovery.ts:3449
- [ ] AGENT-185 (P3) Fallback state is shown as `Standing in for <model> while its usage is low; …`; serving-model attribution is kept in the session. packages/coding-agent/src/session/retry-fallback-reason.ts:60

### Prompt submission

- [x] AGENT-186 (P1) A prompt starting with `/` runs extension commands, then custom commands (which may return replacement text; empty = handled), then file slash commands and prompt templates; locally handled prompts never reach the model. packages/coding-agent/src/session/agent-session.ts:11906 Proof from round 56 — p1a-slash and p1a-slash-print (extension shadowing, handled commands, file arguments and templates).
- [x] AGENT-187 (P1) A prompt while a run streams needs `streamingBehavior` steer/followUp/aside, else it fails with the agent-busy error; turns the agent started itself are waited out instead. packages/coding-agent/src/session/agent-session.ts:12034 modes/rpc_tests exercises the busy reply, steer, follow-up and aside. rpc.place waits out runs without another prompt ticket.
- [x] AGENT-188 (P1) Without a model: error `No model selected.` + hint to use /login, set an API key or create the agent db, then /model. packages/coding-agent/src/session/agent-session.ts:12753
- [x] AGENT-189 (P1) Without a key (and no fallback): `No API key found for <provider>.` + same hint; the typed text is handed back. packages/coding-agent/src/session/agent-session.ts:12779
- [ ] AGENT-190 (P1) A prompt dropped before dispatch (Esc, preflight refusal, cost cap, preparation error) is returned to the editor with its follow-ups and not persisted. packages/coding-agent/src/session/agent-session.ts:12220
- [ ] AGENT-191 (P1) Per turn the message list is: plan reference, plan/goal/vibe mode messages, roster/tool/skill notices, preludes and keyword notices, the user message, pending next-turn messages, @file mention messages, extension `before_agent_start` messages. packages/coding-agent/src/session/agent-session.ts:12799
- [x] AGENT-192 (P1) `@path` mentions are read automatically and attached as messages (hashline rows when that display mode is on; images auto-resized unless `images.noAutoResize`). packages/coding-agent/src/session/agent-session.ts:12845
- [ ] AGENT-193 (P1) If the previous assistant turn ended `error` or `length`, compaction is checked before the new prompt is sent; every prompt also runs pre-prompt threshold compaction on the pending size. packages/coding-agent/src/session/agent-session.ts:12792
- [x] AGENT-194 (P1) Resume (`.`/`c`): a running turn is interrupted first (queued input takes over); an unanswered prompt is re-run as is; otherwise a hidden manual-continue directive; empty conversation errors `Nothing to resume`. packages/coding-agent/src/session/agent-session.ts:11644
- [ ] AGENT-195 (P2) Synthetic prompts become hidden `developer` messages (auto-continue, plan, reminders); they do not trigger keywords, budgets or todo preludes. packages/coding-agent/src/session/agent-session.ts:12146
- [x] AGENT-196 (P2) Todo and task "eager" preludes (`todo.eager`, `task.eager`) add a hidden reminder (todo may force the todo tool once) on a fresh user prompt. packages/coding-agent/src/session/agent-session.ts:12068
- [ ] AGENT-197 (P2) `external thinking` setting forces the `think` tool once at turn start on supporting models. packages/coding-agent/src/session/agent-session.ts:12060
- [ ] AGENT-198 (P2) Subagent sessions execute user-typed built-in slash commands locally and write the output to their transcript. packages/coding-agent/src/session/agent-session.ts:13078
- [ ] AGENT-199 (P2) A turn budget written in the prompt is parsed into a per-turn (soft/hard) budget. packages/coding-agent/src/session/agent-session.ts:11557

### Steering, follow-ups and queues

- [x] AGENT-200 (P1) Enter while streaming queues a steer (delivered at the next tool/model boundary); the follow-up key queues a message delivered after the run would stop. packages/coding-agent/src/session/agent-session.ts:13299
- [x] AGENT-201 (P1) Queued chips stay listed until the transcript records them; `queue_update{steering,followUp,liveSteered}` is emitted only when the visible queue changes. packages/coding-agent/src/session/agent-session.ts:14697 modes/rpc_tests checks queue_update frames, including a message taken before the transcript records it.
- [x] AGENT-202 (P1) Dequeue shortcut pops the newest steer, else newest follow-up, with its hidden companions, back into the editor. packages/coding-agent/src/session/agent-session.ts:14855
- [ ] AGENT-203 (P1) Esc takes queued user messages back to the editor (restoring text, rich text, images); queued non-user work (advisor cards, custom messages) is recorded in the transcript without starting a turn. packages/coding-agent/src/session/agent-session.ts:14618
- [x] AGENT-204 (P1) Submitting with an empty editor while streaming and input queued interrupts and sends the queue now. packages/coding-agent/src/session/agent-session.ts:14689
- [ ] AGENT-205 (P2) Extension commands cannot be queued with steer/follow-up (error). packages/coding-agent/src/session/agent-session.ts:14099
- [x] AGENT-206 (P2) Messages queued while idle are drained automatically into a new turn. packages/coding-agent/src/session/agent-session.ts:13900
- [ ] AGENT-207 (P2) Aside-mode messages (`steeringTarget: aside`) fold in non-interrupting and do not re-enable advisor auto-resume. packages/coding-agent/src/session/agent-session.ts:13660
- [x] AGENT-208 (P2) ACP `_session/steering` admits a message only into a live client-owned run and otherwise returns it to the caller. packages/coding-agent/src/session/agent-session.ts:13437
- [ ] AGENT-209 (P2) Prompts may carry follow-ups that queue right behind them once the run is live. packages/coding-agent/src/session/prompt-follow-ups.ts:23

### Abort and session transitions

- [ ] AGENT-210 (P1) Esc/abort cancels retry wait, compaction, bash/eval, setup, title generation and pending post-prompt tasks, persists finished tool results, then waits for idle. packages/coding-agent/src/session/agent-session.ts:15730
- [x] AGENT-211 (P1) A user interrupt suppresses advisor and background-job auto-resume until the next typed prompt, steer or follow-up. packages/coding-agent/src/session/agent-session.ts:15755
- [ ] AGENT-212 (P1) `/new` aborts the run, cancels own background jobs, clears queues, closes provider sessions, and starts a new session file (`/delete` removes the old one); extensions may cancel via `session_before_switch`. packages/coding-agent/src/session/agent-session.ts:15979
- [ ] AGENT-213 (P2) Interrupt-with-queued-input lets running bash/eval move to background jobs instead of killing them. packages/coding-agent/src/session/agent-session.ts:15743

### Magic keywords

- [x] AGENT-214 (P2) Standalone lowercase prose words in a typed prompt add a hidden user-attributed `<id>-notice` before it: `ultrathink`, `chillax`, `orchestrate` (needs `task` tool), `workflowz` (needs `task`+`eval`), `jevify` (needs `eval`). packages/coding-agent/src/modes/magic-keywords.ts:87
- [x] AGENT-215 (P2) A keyword does not match inside paths, identifiers, `::x`, `x(`, `x.ext`, or code/non-prose spans; synthetic turns never trigger. packages/coding-agent/src/session/magic-keywords.ts:5
- [x] AGENT-216 (P2) Each keyword has a `magicKeywords.<id>` toggle under `magicKeywords.enabled` (true). packages/coding-agent/src/modes/settings.ts:1918
- [x] AGENT-217 (P2) `ultrathink` raises auto thinking to the maximum; `chillax` drops to the lowest effort for the turn (even mid-turn on models with per-message effort). packages/coding-agent/src/session/agent-session.ts:12885

### Cost gate

- [x] AGENT-218 (P2) `session.warnCost` warns once per session tree: `Cost warning: this session has spent $X, past its $Y warning threshold (--warn-cost / session.warnCost).` (4 decimals below $0.01). packages/coding-agent/src/session/cost-gate.ts:128
- [x] AGENT-219 (P2) `session.maxCost`: before every request of the tree (subagents, side requests), refuse with `Cost cap reached: this session spent $X of its $Y cap (--max-cost / session.maxCost), so the next model request was not sent.` packages/coding-agent/src/session/cost-gate.ts:106
- [ ] AGENT-220 (P2) A capped prompt is handed back before judges or setup run; spend is seeded from the resumed session and reseeded on session switch; setting changes apply to the next request. packages/coding-agent/src/session/agent-session.ts:4980

### Todo reminders

- [x] AGENT-221 (P2) A run that stops with pending/in-progress todos gets a developer `<system-reminder>You stopped with N incomplete todo item(s): … (Reminder i/max)` and continues (`todo.reminders` true, `remindersMax` 3). packages/coding-agent/src/session/todo-tracker.ts:198
- [ ] AGENT-222 (P2) No reminder if the answer asks the user a question, background jobs will wake the run, a forced tool choice served the turn, or the previous reminder is still unanswered. packages/coding-agent/src/session/todo-tracker.ts:244
- [x] AGENT-223 (P2) Mid-run nudge after 12 mutating tool calls without a todo update (max 2 per cycle; `todo.midRunNudges` off/capped/backoff). packages/coding-agent/src/session/todo-tracker.ts:24
- [x] AGENT-224 (P3) `todo.eager`/`task.eager` `preferred`/`always`: on the first prompt not ending in `?`/`!` add an eager reminder (`always` forces the todo tool); re-added after compaction. packages/coding-agent/src/session/todo-tracker.ts:136

### Model selection and thinking

- [ ] AGENT-225 (P1) Switching model (`/model`, setModel) needs credentials (`No API key for p/id`), records a model_change entry (optionally persists the role), clears fallback state, resets provider sessions and reapplies the thinking level (model default). packages/coding-agent/src/session/model-controls.ts:284
- [x] AGENT-226 (P1) Cycle model forward/backward: through `--models` scoped models when set, else available models; role cycling walks the configured role order. packages/coding-agent/src/session/model-controls.ts:430
- [x] AGENT-227 (P1) Cycle thinking level through the model's supported levels (off, minimal, low, medium, high, xhigh, max, persistent, auto); emits `thinking_level_changed{thinkingLevel,configured}` and persists a thinking entry. packages/coding-agent/src/session/model-controls.ts:754
- [ ] AGENT-228 (P1) Level selectors accept unique prefixes; unsupported levels are clamped to the model; `off` on a model that requires effort becomes its lowest; metadata labels min/low(~2k)/medium(~8k)/high(~16k)/xhigh(~32k). packages/coding-agent/src/thinking/levels.ts:1
- [ ] AGENT-229 (P1) New session level: role's level, else `defaultThinkingLevel` (`high`) if auto/persistent, else the model default. packages/coding-agent/src/thinking/levels.ts:1
- [ ] AGENT-230 (P2) Temporary switches (prewalk, fallback, agent) are recorded with temporary/ephemeral roles and do not persist. packages/coding-agent/src/session/model-controls.ts:330
- [x] AGENT-231 (P2) `auto` thinking classifies each user prompt's difficulty (4 s timeout, fallback to previous/provisional level); floor low, provisional cap xhigh. packages/coding-agent/src/session/model-controls.ts:779
- [ ] AGENT-232 (P2) Fast/priority/ultrafast service tiers per family (`tier.openai|anthropic|google`; toggle fast mode); persisted as service-tier entries; a withheld tier is re-armed. packages/coding-agent/src/session/model-controls.ts:1035
- [ ] AGENT-233 (P2) Agent-kind model changes try patterns in order, skipping disabled/offline providers and effort-ceiling misfits; error `Agent kind "X" has no available model for this session.` packages/coding-agent/src/session/model-controls.ts:391
- [ ] AGENT-234 (P2) After login, adopt a default model when none is configured. packages/coding-agent/src/session/model-controls.ts:623
- [ ] AGENT-235 (P3) Codex/OpenAI-responses provider sessions are closed on model switch and history rewrite. packages/coding-agent/src/session/agent-session.ts:17310

### Prewalk

- [ ] AGENT-236 (P2) Off by default: `prewalk.enabled` false, `from` "@default", `into` "@smol"; CLI `--prewalk`, `--no-prewalk` (conflicts with the others), `--prewalk-into <pattern|role>`; configured setting arms only new sessions. packages/coding-agent/src/session/settings.ts:104
- [ ] AGENT-237 (P2) Target resolution takes the first authenticated enabled candidate (discovering provider models if needed); else warning `prewalk disabled — no API key for p/id` / `provider "x" is disabled` / `model "x" not found`. packages/coding-agent/src/session/prewalk-target.ts:20
- [x] AGENT-238 (P2) `/prewalk [into]` arms (`Prewalk: armed for … — will switch at the first edit/write once the todo list exists.`); `/prewalk off` disarms keeping the current model; `/prewalk restart [from] [into]` returns and re-arms. packages/coding-agent/src/session/prewalk.ts:703
- [x] AGENT-239 (P2) After the first completed assistant turn a planning nudge is injected (todo tool added even if disabled); any successful todo call opens the gate. packages/coding-agent/src/session/prewalk.ts:506
- [x] AGENT-240 (P2) At the turn end with the first `edit`/`write` (file-changing; write-tier bash dispatch) switch to target, emit `Prewalk: switched to p/id after first <tool> call.`, remove the nudge, steer an implementation checklist; continue nudges max 2. packages/coding-agent/src/session/prewalk.ts:630
- [ ] AGENT-241 (P2) A user model/thinking choice during or after the switch wins (`Prewalk: cancelled the switch …`); same model and thinking → `already matches…; nothing to switch`. packages/coding-agent/src/session/prewalk.ts:622
- [ ] AGENT-242 (P2) `/new` restores the planner model after a handoff and re-arms per settings; resume keeps the handoff model; offline mode disarms cross-provider handoff. packages/coding-agent/src/session/prewalk.ts:256
- [ ] AGENT-243 (P3) Auto-prewalk `prewalk.auto` off/suggest/on/escalate: a native judge routes each new user task prewalk/primary/direct, arms at probability ≥0.70, `Auto-prewalk: …` notices; fails open (4 s timeout; escalate 1000 ms). packages/coding-agent/src/session/prewalk.ts:346
- [ ] AGENT-244 (P3) Plan-yolo: plan approval switches to the target model, optionally autosaves the plan, replies `Plan approved. Implementing now with <id>.` packages/coding-agent/src/session/prewalk.ts:805

### Stream rules (TTSR)

- [ ] AGENT-245 (P2) `ttsr.enabled` true; rules come from rule files with `condition` (regex), `astCondition` (ast-grep) or `question`; `ttsr.builtinRules` true, `ttsr.disabledRules`, `agents` globs filter; duplicate names first-wins; invalid regex warns and is skipped. packages/coding-agent/src/export/ttsr-settings.ts:9
- [x] AGENT-246 (P2) Default scope is assistant text and all tool arguments, not thinking; `scope` tokens pick text/thinking/tool/named tool with path globs; `globs` gate by file path. packages/coding-agent/src/export/ttsr.ts:155
- [x] AGENT-247 (P2) Regex conditions are matched against the stream buffer on each delta (linear time, no catastrophic backtracking) and once on block end; edit/write match reconstructed added source per file. packages/utils/src/regex/linear-regexp.ts:1
- [x] AGENT-248 (P2) `interruptMode` always (default)/prose-only/tool-only/never (rule overrides): an interrupting match aborts the request, waits 50 ms, drops the partial turn (`contextMode` discard; keep retains it), appends hidden `ttsr-injection` from ttsr-interrupt.md and continues. packages/coding-agent/src/session/ttsr-coordinator.ts:850
- [x] AGENT-249 (P2) Sibling tool calls aborted by another call's rule report `TTSR interrupt on another tool call`. packages/coding-agent/src/session/ttsr-coordinator.ts:818
- [x] AGENT-250 (P2) Non-interrupting tool match: tool runs, a developer `<system-reminder reason="rule_violation" rule path>` follows the tool results (result unchanged). packages/coding-agent/src/session/ttsr-coordinator.ts:391
- [x] AGENT-251 (P2) Non-interrupting text/thinking match: after a successful message queue ttsr-prose-notice.md as follow-up and continue. packages/coding-agent/src/session/ttsr-coordinator.ts:28
- [x] AGENT-252 (P2) AST conditions are checked on finalized tool arguments before execution; an interrupt blocks the call before side effects. packages/coding-agent/src/session/ttsr-coordinator.ts:779
- [x] AGENT-253 (P2) `repeatMode` once (default, survives resume, reset by /new), after-gap (`repeatGap` 10 turns), per-rule `always` (at most once per turn). packages/coding-agent/src/export/ttsr-settings.ts:9
- [ ] AGENT-254 (P2) Injected rule names persist as `ttsr_injection` entries and are restored on resume; `ttsr_triggered{rules}` reaches subscribers/extensions and the TUI shows a notification instead of an error. packages/coding-agent/src/session/ttsr-coordinator.ts:563
- [ ] AGENT-255 (P3) Judged `question` rules (`ttsr.judge` auto/on/off): after a message completes, one judge request per output (≤32000 tokens), probability ≥0.7 delivers ttsr-warning.md as aside; the run waits ≤5 s before stopping. packages/coding-agent/src/session/ttsr-outputs.ts:71

### Advisor

- [ ] AGENT-256 (P2) `advisor.enabled` false; `--advisor` for one run; `/advisor [on|off|status|dump [raw]|configure]` are session-scoped; RPC/ACP use protocol defaults (off). packages/coding-agent/src/advisor/settings.ts:13
- [ ] AGENT-257 (P2) Without roster: one advisor on the `advisor` role (else `slow`, else built-in preferences), effort medium (`:auto` follows primary), tools read/grep/glob (+recall) plus `advise`. packages/coding-agent/src/session/session-advisors.ts:92
- [x] AGENT-258 (P2) `WATCHDOG.yml`/`.yaml` roster: instructions, advisors[{name,enabled,model,tools,instructions,reviewMode,reviewInterval,syncBacklog,maxNotesPerUpdate,scope main/subagent/all,includeReasoning}]; bad entries skipped with warnings. packages/coding-agent/src/advisor/config.ts:194
- [x] AGENT-259 (P2) `WATCHDOG.md` (agent dir, then each dir up to repo root and its .omp) with `@` imports (5 hops) is appended as `<attention>` blocks. packages/coding-agent/src/advisor/watchdog.ts:140
- [ ] AGENT-260 (P2) Each update sends only the new transcript delta (with thinking, obfuscated secrets; advisor's own notes filtered; plan context verbatim; project context files in system prompt). packages/coding-agent/src/advisor/delta-split.ts:53
- [x] AGENT-261 (P2) `reviewMode` turn/agent-end, `reviewInterval` 1: skipped updates accumulate; enabling mid-session starts at the current end; compaction/switch/branch resets and re-primes. packages/coding-agent/src/advisor/config.ts:52
- [x] AGENT-262 (P2) `advise(note, severity?)`: nit = aside card; concern = steer/continuation; blocker = steer even mid-run; rendered `<advisory advisor severity guidance="weigh, don't blindly obey">`. packages/coding-agent/src/advisor/advise-tool.ts:55
- [x] AGENT-263 (P2) `continueSeverity` (concern) decides continuation after a terminal answer; `immuneTurns` 3 demotes further concerns to asides; plan mode, user interrupt and deferred ACP keep notes as cards. packages/coding-agent/src/session/session-advisors.ts:1089
- [x] AGENT-264 (P2) While work is in progress only blockers interrupt; nits/concerns wait for the final boundary. packages/coding-agent/src/advisor/advise-tool.ts:205
- [x] AGENT-265 (P2) Emission guard: normalised duplicate notes dropped unless higher severity, content-free phrases dropped, non-blocker budget `maxNotesPerUpdate` 4 (1-32), history 4096. packages/coding-agent/src/advisor/emission-guard.ts:164
- [x] AGENT-266 (P2) `syncBacklog` off/1/3/5/strict: primary waits (≤30 s, strict unbounded) for backlog; released by abort/failure. packages/coding-agent/src/session/session-advisors.ts:820
- [ ] AGENT-267 (P2) Advisor failures walk its fallback chain, retry 3 times then drop; 3 dropped cycles halt it; quota pauses it until a usable credential appears. packages/coding-agent/src/advisor/runtime.ts:398
- [ ] AGENT-268 (P3) Advisor turns with destructive/injection output are quarantined and discarded; twice in a row warns and resets; repeated tool calls aborted by the loop guard. packages/coding-agent/src/advisor/runtime.ts:179
- [x] AGENT-269 (P3) Advisor transcripts persist as `__advisor.<slug>.jsonl` with cost/usage; `/advisor status` shows state, model, context, tokens, cost. packages/coding-agent/src/advisor/transcript-recorder.ts:38
- [ ] AGENT-270 (P3) Print mode waits up to 10 min for final reviews (30 s on error exit), late notes preserved without new turns. packages/coding-agent/src/session/agent-session.ts:9971

### Goal mode

- [x] AGENT-271 (P2) `goal.enabled` (true): `goal` tool {op create/get/complete/pause/resume/drop, objective?, token_budget?}; errors `objective is required when op=create`, `token_budget must be a positive integer when provided`, `cannot create a new goal because this session already has a goal`; `get` is read-tier. packages/coding-agent/src/goals/tools/goal-tool.ts:62
- [x] AGENT-272 (P2) Tool text: `Goal: …\nStatus: …\nTokens: N used[ / B budget]\nRemaining tokens: …`, completion report `Goal achieved. Report final budget usage to the user: …`, or `No active goal.` packages/coding-agent/src/goals/tools/goal-tool.ts:112
- [x] AGENT-273 (P2) Usage counts input+cacheWrite+output deltas (not cacheRead) plus wall seconds, flushed after tool calls and at run end; crossing the budget sets `budget-limited` and steers goal-budget-limit.md once. packages/coding-agent/src/goals/runtime.ts:66
- [x] AGENT-274 (P2) Statuses active/paused/budget-limited/complete/dropped; persisted as mode_change goal/goal_paused/none; resuming a session pauses an active goal; user interrupt pauses it; raising the budget reactivates. packages/coding-agent/src/goals/runtime.ts:248
- [x] AGENT-275 (P2) While active, each prompt carries the goal-mode context (objective escaped in `<objective>`, budget, todo context). packages/coding-agent/src/session/agent-session.ts:11396
- [ ] AGENT-276 (P2) Auto-continuation in `goal.continuationModes` (["interactive"], "rpc"): at agent_end send goal-continuation.md; stops when a continuation turn had no tool activity or repeated the previous one. packages/coding-agent/src/goals/state.ts:54
- [x] AGENT-277 (P3) Guided goal interview turns a rough idea into an objective before creating the goal. packages/coding-agent/src/goals/guided-interview.ts:10

### System prompt

- [x] AGENT-278 (P1) The system prompt is an ordered block list: instruction block, eval-prelude guidance, then one trailing `<project-context>` footer (workstation, context files with paths, optional workspace tree/roots, nested repo, completion rules, append text); the Anthropic cache breakpoint precedes the footer. packages/coding-agent/src/system-prompt.ts:1219
- [x] AGENT-279 (P1) Default block is system-prompt.md rendered with a Jinja-style template language (if/for/set/slot/filters/`??`) over live tool names, skills, rules, internal URLs, personality, settings flags. packages/coding-agent/src/system-prompt.ts:1191
- [x] AGENT-280 (P1) Context files (AGENTS.md, CLAUDE.md, one user + one per directory depth) are included with paths, deduplicated when contained in another; subagents drop AGENTS.md. packages/coding-agent/src/system-prompt.ts:345
- [x] AGENT-281 (P1) Skills are listed only when a tool can read `skill://`; `hide: true` skills omitted. packages/coding-agent/src/system-prompt.ts:1077
- [x] AGENT-282 (P1) Always-apply rules are injected unless already contained in a context file or prompt; other rules are listed for on-demand reading. packages/coding-agent/src/system-prompt.ts:144
- [x] AGENT-283 (P2) Environment block lists OS, CPU/memory limits (cgroup-aware wording) and, with `includeModelInPrompt` (true), the model; `includeWorkspaceTree` false. packages/coding-agent/src/system-prompt.ts:184
- [x] AGENT-284 (P2) `SYSTEM.md` (project then user) replaces the instruction block via custom-system-prompt.md, keeping skills, rules, secrets; `--system-prompt` wins over discovery. packages/coding-agent/src/system-prompt.ts:268
- [x] AGENT-285 (P2) `SYSTEM_TEMPLATE.md`/`--system-prompt-template` is raw template (CLI file strict; discovered empty/invalid falls back with warning); mutually exclusive with `--system-prompt`; literal beats template in a scope. packages/coding-agent/src/system-prompt.ts:796
- [x] AGENT-286 (P2) `systemPromptTemplates` setting maps model patterns to template files, only when no other override. packages/coding-agent/src/system-prompt.ts:821
- [x] AGENT-287 (P2) `APPEND_SYSTEM.md`/`--append-system-prompt` adds text (file path or literal, `@` imports) at the footer end; after generated memory/MCP text it goes under `## User Instructions`. packages/coding-agent/src/system-prompt.ts:234
- [x] AGENT-288 (P2) `personality` default/friendly/pragmatic/none; `PERSONALITY.md` in the agent dir overrides (empty warns); subagents and print runs use none. packages/coding-agent/src/system-prompt.ts:69
- [x] AGENT-289 (P2) model-instructions/*.md place per-model text at a named section. packages/coding-agent/src/system-prompt.ts:1194
- [ ] AGENT-290 (P2) Preparation steps share a 5 s deadline; a late step uses a minimal fallback and warns `system prompt preparation steps timed out after 5000ms (…)`. packages/coding-agent/src/system-prompt.ts:869
- [ ] AGENT-291 (P2) The prompt is rebuilt on tool/model/skill/settings changes and `/reload`, and resent only if it differs (one cache break). packages/coding-agent/src/session/session-tools.ts:2126
- [x] AGENT-292 (P3) `TITLE_SYSTEM.md` overrides the title prompt; `NULL_PROMPT=true` sends no system prompt. packages/coding-agent/src/system-prompt.ts:241

### Message conversion and context usage

- [x] AGENT-293 (P1) Steering messages reach the model wrapped by user-interjection.md (`<system-notice>` "User interjection during work: priority; …") around the text; images kept. packages/coding-agent/src/session/messages.ts:857
- [x] AGENT-294 (P1) `!cmd` results enter context as user text "Ran `cmd`" + fenced output or "(no output)", "(command cancelled)", exit-code notice; excluded runs (`!!`) do not. packages/coding-agent/src/session/messages.ts:1031
- [x] AGENT-295 (P1) Models without vision (or `images.blockImages`) get image blocks replaced by a placeholder, consecutive placeholders collapsed; history keeps images. packages/coding-agent/src/session/messages.ts:1001
- [x] AGENT-296 (P1) compactionSummary, branchSummary, fileMention, custom and hook messages convert to their LLM forms; `excludeFromContext` messages are dropped. packages/coding-agent/src/session/messages.ts:465
- [x] AGENT-297 (P1) Context tokens of a response: provider `contextTokens`, else total (or bucket sum) minus orchestration tokens. packages/coding-agent/src/session/messages.ts:700
- [x] AGENT-298 (P1) Context breakdown (`/context`, footer): System prompt, System tools, System context, Instruction files, Skills, Messages; anchored on last provider usage plus estimates for newer messages. packages/coding-agent/src/session/context-usage.ts:551 agent/resume_tests checks all six labels and amounts. agent/request_tests checks the provider anchor and newer messages.
- [x] AGENT-299 (P2) `$python` results: "Ran Python:" block, "Output:", "(execution cancelled)", "Execution failed with code N". packages/coding-agent/src/session/messages.ts:1050
- [x] AGENT-300 (P2) Gauge markers: compaction threshold percent and speculation start percent; none when compaction off or window unknown. packages/coding-agent/src/session/context-usage.ts:99
- [ ] AGENT-301 (P2) Snapcompact savings estimate shown when `snapcompact` settings enabled. packages/coding-agent/src/session/context-usage-runtime.ts:46

### Session tools

- [x] AGENT-302 (P1) The active tool set can change mid-session (settings, mode, MCP, extensions): the model is told via roster/mount notices with the next user prompt and the system prompt/tool schemas are rebuilt (`context.applyToolChangesImmediately` false defers head changes to protect the cache). packages/coding-agent/src/session/session-tools.ts:2540 Proof from round 56 — p1a-tools-change (the next two requests offer read and bash, then also the inactive extension tool extra).
- [x] AGENT-303 (P1) Tool calls are gated by approval mode/per-tool policy: ACP asks permission (`Tool call rejected by user (preference)`, `Permission request cancelled`), otherwise `Tool "X" requires approval, but <reason>.` packages/coding-agent/src/session/session-tools.ts:1649
- [ ] AGENT-304 (P1) A forced tool choice (plan decision, todo, external thinking, user force) is queued and served once; an aborted turn requeues or rejects it. packages/coding-agent/src/session/tool-choice-queue.ts:87
- [ ] AGENT-305 (P2) MCP tools and server instructions refresh live; changed instructions are announced by a notice. packages/coding-agent/src/session/session-tools.ts:2663
- [ ] AGENT-306 (P2) New skills found on an unknown-name lookup or `/reload` are adopted and announced; skills can be hidden per session. packages/coding-agent/src/session/session-tools.ts:2843
- [x] AGENT-307 (P2) A queued action (e.g. ast_edit preview) awaits a `resolve`/`reject` invocation via a pending-invoker stack. packages/coding-agent/src/session/tool-choice-queue.ts:236
- [ ] AGENT-308 (P2) `edit.streamingAbort` (false): a streamed patch whose preview fails aborts the request and retries with the error, at most 2 times per prompt, then `stopped auto-recovery`. packages/coding-agent/src/session/stream-guards.ts:141
- [ ] AGENT-309 (P2) Background results (jobs, IRC, launch, advisor) queue in a yield queue: folded into the next step while running, or injected in one batch that wakes an idle session; stale entries dropped. packages/coding-agent/src/session/yield-queue.ts:47

### Session events and side turns

- [ ] AGENT-310 (P1) Session subscribers (TUI, print `--mode json`, RPC, extensions) receive agent events plus the session events listed under Contracts, in emission order; extension handlers are queued and drained in order. packages/coding-agent/src/session/agent-session-events.ts:25
- [ ] AGENT-311 (P1) Messages are persisted at `message_end` (tool results too, even for runs ended while disconnected); interrupted thinking-only output is demoted on user interrupt. packages/coding-agent/src/session/agent-session.ts:6039
- [ ] AGENT-312 (P2) `agent_pause{messages,yielded,awaiting}` is emitted when a run stops but background jobs/subagents will wake it; `waitForRunEnd` covers the whole run including wakes. packages/coding-agent/src/session/agent-session.ts:7683
- [ ] AGENT-313 (P2) Side turns (`/btw`, `/omfg`, IRC replies) run on a snapshot with tools restricted, without touching history; Esc cancels only the side turn; a finished /btw can be branched into a new session. packages/coding-agent/src/session/agent-session.ts:17995
- [ ] AGENT-314 (P2) IRC messages and peer wakes are delivered as asides while busy and start an observed wake turn when idle. packages/coding-agent/src/session/agent-session.ts:2497
- [x] AGENT-315 (P2) A power assertion (prevent sleep) is held while a run is in flight and released on pause or end. packages/coding-agent/src/session/agent-session.ts:2075
- [ ] AGENT-316 (P2) Titles are generated from the first prompt and refreshed on replan (`title.generator` fork, `refreshOnReplan` true); abort cancels generation. packages/coding-agent/src/session/agent-session.ts:15163
- [ ] AGENT-317 (P2) Dispose/quit: stop retries and compaction, cancel own jobs, release browser/computer/MCP resources, flush the session. packages/coding-agent/src/session/agent-session.ts:9319

## Gaps

Read by signature, string search or upstream docs only, so their rows are coarser and a few line numbers point at the file top (`:1`): `agent/src` telemetry, run collector, proxy, live steering, speculative execution and wire-tools internals; provider-specific compaction (`openai`, `anthropic`, `bedrock`, streaming V2); shake, pruning and spotlight/smolscan internals; the snapcompact package; `session-advisors.ts` and `advisor/*.ts` (rows follow docs/advisor-watchdog.md); `ttsr-coordinator.ts`, `export/ttsr.ts` (rows follow docs/ttsr-injection-lifecycle.md); `goals/guided-interview.ts`; large parts of `agent-session.ts` (session switch, fork, branch, tree navigation, credentials, usage resets, cache warming, secrets, video attachments); `session-provider-boundary.ts`, `session-memory.ts`, `session-stats.ts`, `settings-stream-fn.ts`; extension hook order. Upstream tests were not read. Session file format, slash commands, tools and TUI belong to other area lists.
