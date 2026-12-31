# Orchestration

## Rows

### Task tool: parameters and dispatch
- (P1) Tool `task` (label "Task", summary "Spawn subagents to complete delegated tasks", approval `exec`, strict off, essential) spawns subagents; with `task.batch` (default true) the wire shape is `{context, tasks[]}`, otherwise one flat spawn. @/task/index.ts:770
- (P1) Spawn item fields: `name?`, `agent` (schema default = first allowed spawn, normally `task`), `task`, `solutionSpace` (required string), `wake?` ("each"|"all", batch only, also accepted at call level); undeclared keys are deleted. @/task/types.ts:175
- (P1) `outputSchema` (object|boolean|string|null) and `schemaMode` ("permissive"|"strict") are declared only with `task.structured` (default false); `effort` ("lo"|"med"|"hi") only with `task.enableEffort` (default false); `tools` (string[]) only while eval-defined tools are enabled; `isolated` only with `task.isolation.enabled` and outside plan mode; `model` only when `task.perCallModel` is `on`; `steps` (string[]) replaces `task` when `task.steps` is on. @/task/types.ts:151
- (P1) Validation errors are returned as an error result, not a schema failure: "Missing `tasks`. Provide a `tasks` array (one subagent per item) with a shared `context`."; "Missing `tasks`. Provide at least one task item with `task`."; "Top-level `task` or `steps` is not part of the batch shape. Put the work in `tasks[]` items."; "Missing `context`. Provide the shared background for this batch — goal, constraints, and any contract the tasks share." @/task/index.ts:358
- (P1) A `tasks` sent as a JSON string is refused with "`tasks` must be an array of task items, not a JSON string. Pass a real JSON array, e.g. [{\"task\":\"instructions\",\"solutionSpace\":\"Open-ended\"}]."; an empty item task gives "Task N (`name`) is missing `task`. Every task needs complete, self-contained instructions." (flat: "Missing `task`. Provide complete, self-contained instructions for the agent."). @/task/index.ts:333
- (P1) Duplicate batch names (case-insensitive) are refused: "Duplicate task name `X`. Provided names must be unique within a call (case-insensitive)." (two spellings shown as `a` / `A`). @/task/index.ts:387
- (P1) Every batch item is preflighted before any starts; any failure starts none. Batch text is one line per failure "Task <name or #N> failed preflight: <error>"; flat is "Task execution failed: <error>". @/task/index.ts:1228
- (P1) Nonblocking spawns become background jobs (type `task`, id = agent id, owner = caller, state queued then running) and the call returns at once; agents with `blocking: true`, or hosts without a job manager, run inline; a mixed batch runs both and returns inline results followed by the spawn notice. @/task/index.ts:1260
- (P1) Spawn notice texts: "Spawned agent `Id` (job `Id`)." or "Spawned N background agents using <types>." with a list of ids; "Running `A` inline; N background agents spawned..." while mixed. @/prompts/tools/task-spawn-feedback.md:1
- (P1) The first spawn result of a session also explains the job lifecycle (`proc://`, kill via empty write, ~30s delivered / ~5min unconsumed expiry, `agent://`, `history://`); later ones omit it. All end with "Results auto-deliver; NEVER poll." plus the `wait` hint when the tool exists. @/task/index.ts:1451
- (P1) Each session runs at most `task.maxConcurrency` (32; 0 = unlimited) subagents across parallel calls; extra spawns wait queued; a change of the setting resizes the live limit. @/task/index.ts:1118
- (P1) `task.maxRecursionDepth` (1; -1 unlimited, 0 disables) counts subagent generations; at the limit the child has no `task` tool and a spawn fails "Cannot spawn another agent at task depth D; maximum depth is M." @/task/spawn-policy.ts:60
- (P1) Spawn allowlist comes from the parent agent's `spawns` ("*", list, or none); a disallowed type fails "Cannot spawn 'x'. Allowed: a,b" (or "none (spawns disabled for this agent)"), and the first listed name is the default agent. @/task/spawn-policy.ts:22
- (P1) Unknown agent type: `Unknown agent "x". Available: … Searched: …`; a type in `task.disabledAgents`: `Agent "x" is disabled in settings. Enable it via /agents, or use a different agent type. Available: …`. @/task/structured-subagent.ts:520
- (P1) The tool description is rendered from settings and the agent list: each agent line shows configured models (or role), read-only, tool list without `yield`, BLOCKING and STRUCTURED marks; disabled and non-allowed agents are omitted; "Agent spawning is currently disabled." when none may spawn. @/task/index.ts:167
- (P1) Agent ids come from `name` reduced to `[A-Za-z0-9_-]` max 48 chars, else a random AdjectiveNoun; collisions get `-2`, `-3`… case-insensitively, also against ids already in the session's artifacts directory, so resumed sessions do not overwrite outputs. @/task/output-manager.ts:30
- (P2) Reserved ids (main/system names, the advisor transcript stem, Windows device names) are never handed out; an all-digit name becomes `Agent<n>` when `task.crossInstance` is on. @/task/output-manager.ts:150
- (P2) A nested agent's ids are `Parent.Child`. @/task/output-manager.ts:110
- (P2) `wake: "all"` (item overrides call) puts the call's results into one delivery wave: results that land close together arrive as one follow-up; the notice says "N of them share one wave" when more than one. @/task/index.ts:1403
- (P2) When ≥2 items resolve to generic `task`/`sonic` and depth remains, a specialization tip is appended; with ≥2 async siblings and messaging on, a coordination tip is appended; neither blocks. @/task/index.ts:602
- (P2) Lenient argument repair: double-escaped strings from the model are repaired before validation; blank `model` counts as absent; a stale `schema` field errors "The task tool uses `outputSchema`; rename the stale `schema` field."; `tasks`/`context` with batch off errors naming `task.batch`. @/task/index.ts:286
- (P2) Approval prompt lists Agent, Name, Model, Task, steps, Context, "Batch agents: scout ×2", the first task and "+N more tasks". @/task/index.ts:773
- (P2) Recursion guard: env `PI_BLOCKED_AGENT` refuses that type with "Cannot spawn X agent from within itself (recursion prevention). Use a different agent type." @/task/spawn-policy.ts:66
- (P2) `task.speculativeLaunch` (true): batch items start as soon as each finishes streaming, only when the approval is auto-allowed and no extension hooks tool calls; a call that fails validation, is blocked or changes arguments kills the early agents. @/task/speculative-launch.ts:32
- (P2) In plan mode spawned agents get only the plan-mode tool set (plus `ast_grep` if they had it), no `spawns`, a plan-mode system preamble; isolation fields fail "Subagent isolation, apply, and merge controls are unavailable in plan mode." and eval tools "Eval-defined tools are unavailable in plan mode." @/task/structured-subagent.ts:336
- (P2) `tools` names eval-defined tools run in the parent's kernel; errors "Unknown eval tool(s): … Define them with @tool (Python) or tool(fn, {…}) (JS) in an eval cell first. Available: …", "Eval-defined tools are disabled; set eval.tools.enabled=true to expose them to subagents.", and a name defined in both kernels is refused. @/task/eval-tools.ts:90
- (P2) `task.eager` (`default`|`preferred`|`always`) adds delegation guidance to the system prompt, `always` also a first-turn reminder. @/task/settings.ts:263
- (P2) `task.autoParallel` (`off`|`suggest`|`on`) asks the judge role which parts of a new top-level prompt can run concurrently; `suggest` reports, `on` tells the agent to delegate. @/task/settings.ts:286
- (P3) `task.steps` sends at most 4 prompts per agent (more steps are grouped), one after each delivered stage; earlier stages' reports reach the parent as progress messages, the last result is returned; progress persists in `task-steps` entries. @/task/steps.ts:25
- (P3) `task.perCallModel` (`off`|`eval`|`on`) plus `task.perCallModelAllow`: a per-call `provider/model-id[@upstream][:level]` must be a chat model approved by a non-project chat role, the agent's own frontmatter or the parent model; errors name the reason and forbid substitution; retry fallback, context promotion and prewalk are off for it. @/task/model-approval.ts:340
- (P3) `/`-command files for workflows are discovered and expanded with arguments (task commands). @/task/commands.ts:1

### Agent definitions
- (P1) Bundled agents `scout`, `reviewer`, `security-reviewer`, `task` (model `@task`, thinking auto, spawns `*`) and `sonic` (model `@smol`, thinking medium) with upstream descriptions and prompts. @/task/agents.ts:40
- (P1) Custom agents are `*.md` files with YAML frontmatter; search order: nearest project `agents` config dir, `<agentDir>/agents`, extension packages' `agents/`, Claude plugin `agents/` (project scope first); first name wins and overrides bundled ones; files read in name order, symlinks included. @/task/discovery.ts:150
- (P1) Frontmatter requires `name` and `description`; optional `tools` (list or CSV), `spawns` ("*", list, CSV; implied "*" when tools has `task`), `model` (list), `thinkingLevel`/`thinking`, `output`, `blocking`, `structured`, `readSummarize`, `memory`, `prewalk`, `advisor`, `mcp`, `autoloadSkills`, `skills`; the body is the system prompt. @/discovery/helpers.ts:285
- (P2) Names `main` and `sub` (any case) are rejected; a `tools` value that names nothing yields an empty allowlist, never full access; an empty or malformed `skills` allows none. @/discovery/helpers.ts:298
- (P2) A broken agent file is logged and skipped, the others still load. @/task/discovery.ts:90
- (P2) Claude-dialect plugin agents: `model` ignored, Claude tool names mapped, `skills` dropped, `${CLAUDE_PLUGIN_ROOT}`-style placeholders substituted in the prompt. @/task/discovery.ts:118
- (P2) Read-only badge: an agent whose non-empty tool list is within read, wait, grep, glob, find, web_search, ast_grep, yield, ask, todo, recall, reflect, retain, memory_edit, checkpoint, rewind. @/task/read-only-policy.ts:4
- (P2) Model for a spawn: `task.agentModelOverrides.<agent>` over frontmatter `model` over the parent's model; candidates tried in order, a model without credentials falls back to the parent's; a user-tagged `^model` agent never substitutes ("is pinned by the user to … It was not started, because a user-tagged model never runs as another model. Tell the user."). @/task/executor.ts:5890
- (P2) Per-agent settings maps by exact agent name: agentServiceTierOverrides, agentCompactionThresholdOverrides, agentCacheRetentionOverrides, agentSpotlightOverrides, agentAccountPools, agentPrewalk, agentPrewalkAuto, agentAdvisor, agentMcp ("*", "none", list), agentSoftRequestBudget; invalid values error "Invalid task.<key>…". @/task/settings.ts:781
- (P2) `agents` hub / `/agents` creates an agent from a description with a model-written spec (architect prompt). @/prompts/system/agent-creation-architect.md:1
- (P3) Discovered definitions are cached on disk by file identity and in memory per cwd+extension roots; an explicit reload rescans and updates live tool descriptions. @/task/discovery-cache.ts:1

### Subagent sessions
- (P1) Child system prompt = agent body wrapped with Role, shared Context, approved plan (if any), working directory or worktree, peer roster and completion rules from `subagent-system-prompt.md`. @/prompts/system/subagent-system-prompt.md:1
- (P1) Children run with approval mode `yolo` (user `tools.approval` policies still apply), no advisor, their own tool set, parent cwd, and an empty history: only assignment plus context. @/task/executor.ts:1531
- (P1) The child's tool set is the agent's `tools` (all when unset); `yield` is added only when an output schema applies; `task` only if depth and `spawns` allow. @/task/executor.ts:890
- (P1) Without a schema the child's last assistant message is the result verbatim; an empty one fails with "SYSTEM WARNING: Subagent ended without a final message." @/task/executor.ts:1017
- (P1) Schema precedence: caller `outputSchema`, else agent `output`, else the parent session's; with `task.structured` off all are ignored unless the agent says `structured: true`; an unusable schema fails preflight "Invalid <scope> output schema: …". @/task/structured-subagent.ts:300
- (P1) Each run writes `<artifacts>/<id>.jsonl` (transcript) and `<id>.md` (output), plus `<id>.json` for structured output; in-memory sessions use a temp `omp-task-<id>` directory kept until both the result is delivered and the agent released. @/task/executor.ts:3752
- (P1) Returned output is tail-truncated at 500000 bytes / 5000 lines (`PI_TASK_MAX_OUTPUT_BYTES`, `PI_TASK_MAX_OUTPUT_LINES`). @/task/executor.ts:3729
- (P1) The parent sees `<task-result id agent status model fallback duration>` with `<output>`, or over 11500 chars a `<preview full-output="agent://id">` of the first 5000 chars (cut at a newline when past half) with `<meta lines size>`; harness tags inside output are escaped. @/task/result-summary.ts:24
- (P1) Status is `completed`, `failed (exit N)`, `merge failed` or `cancelled`; a failed run with output also carries `<error>`; a cancelled one `<abort-reason>`, saying a resumable agent can be messaged via `write agent://id`; empty output reads "(no output) after N req". @/task/result-summary.ts:55
- (P1) Job delivery appends a follow-up hint: idle and messageable, stopped but resumable, isolated and not resumable, or not messageable, each pointing at `history://<id>`. @/prompts/tools/task-follow-up.md:1
- (P1) A failed spawn marks its job failed (not completed), including merge failures; a cancel before start reads "Cancelled before start" / "Aborted before execution". @/task/index.ts:1769
- (P1) Live progress per agent (status pending|running|completed|failed|aborted, current tool and args preview, recent tools/output, tool count, requests, tokens, context, cost, model) updates at most every 150 ms with a 5 s heartbeat. @/task/executor.ts:2068
- (P1) Cancelling the call or job aborts the child and reports its cause ("Cancelled by caller" by default); cleanup gets 10 s before "Task aborted. Cleanup did not finish within 10000 ms." plus whether changes may remain. @/task/executor.ts:6599
- (P2) `task.maxRuntimeMs` (0 = off) aborts with "Subagent runtime limit exceeded (task.maxRuntimeMs=N)". @/task/executor.ts:2029
- (P2) Soft request budget: `task.softRequestBudget` 200, ceilings scout/sonic 100, others 200 (`task.agentSoftRequestBudget.<name>` replaces; 0 disables); at the budget one steer "[budget notice] You have used N requests in this run (soft budget: B). Wrap up now: … At 1.5B requests the run is force-stopped…" (off with `task.softRequestBudgetNotice`). @/task/executor.ts:252
- (P2) At 1.5× the budget the turn stops and one forced final turn (yield only, or tools disabled) is run; 5 more requests without a result hard-aborts "Soft request budget exceeded (R requests; budget B) — agent did not yield when force-stopped". @/task/executor.ts:2374
- (P2) `task.pendingJobs` = `handoff` (default): a finished child's running bash jobs move to the parent and are listed in `<handed-off-jobs>` with deadline; `block`: the child is re-prompted to wait or cancel before it may end; isolated children never hand off. @/task/executor.ts:3145
- (P2) A background result that lands after a child's yield re-opens it for a refreshed yield; if none comes the run fails "Background job results arrived after the subagent's last yield; it did not submit a refreshed yield covering them." @/task/executor.ts:3575
- (P2) A prompt dropped before dispatch is retried 4 times with backoff, waiting up to 5 s for idle each time. @/task/executor.ts:3128
- (P2) Child effort: caller `effort`, capped by `task.maxEffort` (max), `task.maxEffortByModel` patterns, and the parent's level (`task.capEffortAtParent` true); user-tagged levels are never capped. @/task/settings.ts:715
- (P2) Child service tier follows `tier.subagent` (inherit) per family; children always compact mid-turn. @/task/executor.ts:1531
- (P2) LSP write-through (format, diagnostics) is off in children unless `task.enableLsp`; the `lsp` tool stays available. @/task/settings.ts:504
- (P2) Children get MCP tools proxied from the parent's connections, narrowed by the agent's `mcp`; a gone tool answers "MCP error: tool X no longer available"; unknown server names are warned. @/task/executor.ts:1224
- (P2) `memory: false` agents get no recall, memory tools or autolearn. @/task/executor.ts:1526
- (P2) `autoloadSkills` load into the child; `skills` is a glob/name allowlist of parent skills. @/task/executor.ts:5529
- (P2) `prewalk` (frontmatter, task.agentPrewalk, or `task.prewalk` for `task`) starts on the resolved model and switches to the target (default smol) at the first edit/write; skipped when unavailable or identical. @/task/executor.ts:6120
- (P2) `task.completionProbe` (true): interactive sessions ask a running direct child after 2, 5, 10, 30 min then hourly for `{"pct","stage"≤80,"watch"≤200}` via a side request; shown in wait and task views; never in print/RPC/ACP/SDK. @/task/completion-probe.ts:39
- (P2) A short UI label for each assignment is generated by the tiny title model. @/task/label.ts:13
- (P2) Extension hooks can block a spawn ("Subagent spawn blocked by extension.") and receive subagent start/end events. @/task/structured-subagent.ts:680
- (P2) EventBus channels `task:subagent:event`, `:progress`, `:lifecycle` feed RPC/SDK observers. @/task/types.ts:30
- (P3) `task.promptCacheFanout` (false): siblings on OpenAI GPT-5.6+ wait for the first to write the shared prompt cache (head considered fresh 25 min). @/task/prompt-cache-fanout.ts:34
- (P3) `task.workerThreads` (4): beyond 8 concurrent agents, more workers join at 18, 36, 72; idle workers stop after a minute. @/task/settings.ts:482

### Yield tool
- (P1) Tool `yield` (label "Submit Result", approval read) takes `{data?, error?, type?}`; `data` carries the output schema (strict when the schema allows, else loose); unknown root fields are refused; description from `yield.md`. @/tools/yield.ts:420
- (P1) `error` alone ends the run as aborted (`{"aborted":true,"error":…}` output); `data`+real `error` is refused; filler errors (ignore, ignored, n/a, none, not applicable, null, placeholder, undefined, unused) beside data are dropped. @/tools/yield.ts:300
- (P1) Invalid data is rejected with the issues and a retries-left hint up to 3 times, then accepted with "SYSTEM WARNING: Subagent exhausted schema-retry budget; result was accepted despite failing the output schema." (strict mode then fails the run). @/tools/yield.ts:333
- (P1) An empty yield errors "… Submit success as {\"data\":<your output>} or failure as {\"error\":\"message\"}. Empty result retries remaining before abort: N."; the 4th aborts the child. @/tools/yield.ts:341
- (P1) A child that stops without yielding is reminded up to 3 times (last one forces `toolChoice` yield); not after a user interrupt or a terminal model error. @/task/yield-driver.ts:69
- (P1) With no yield after reminders, valid JSON in the final text that passes the schema is accepted; otherwise output is prefixed "SYSTEM WARNING: Subagent exited without calling yield tool after 3 reminders." and fails when a schema exists. @/task/executor.ts:1025
- (P1) Schema failure at finalize gives exit 1 and JSON `{error:"schema_violation", message, missingRequired, data(≤500 chars)}`, stderr "schema_violation: missing required fields: a, b". @/task/executor.ts:895
- (P1) A successful terminal yield ends the child's turn at once; it waits first for earlier tool calls of the same message. @/tools/yield.ts:470
- (P2) `type: ["label"]` submits an incremental section (arrays accumulate, scalars keep the last); unknown labels are refused listing the valid ones; a data-less `type:"result"` finalizes them; a later complete result replaces them. @/task/yield-assembly.ts:1
- (P2) A JSON-encoded string that fails validation but parses to a valid value is accepted; otherwise the hint says to send the decoded value, or describes the malformed JSON (trailing text, parse error). @/tools/yield.ts:360
- (P2) 6 consecutive failed yield calls stop the run: "Subagent submitted invalid yield results 6 times; stopping to avoid an infinite submit loop. Last yield error: …". @/task/executor.ts:2610
- (P2) Null data at finalize prefixes "SYSTEM WARNING: Subagent called yield with null data." (strict: schema violation). @/task/executor.ts:940
- (P2) Workpool workers yield `{key, data|error}` once per numbered item: errors "workpool item N was already submitted", "workpool yield requires exactly one of data or error", "No workpool batch is active, so there is no item to submit; nothing was submitted. Wait for the next batch message." @/tools/yield.ts:520

### Workpool (eval `agent()`/`workpool()`)
- (P2) A workpool is a named job that feeds pushed items to a bounded set of agents in batches (`<name>-b<n>` ids), reports "Pool `x` drained: N item(s), M batch(es)." and on completion each item's status, with transcript/output links; output over 6000 chars is truncated with "[output truncated to 6000 characters]". @/task/workpool.ts:110
- (P2) Errors: "workpool() needs the session's async job manager; unavailable here", `workpool job id "x" already exists`, "workpool x is closed", `workpool "x" already exists`. @/task/workpool.ts:146
- (P2) Eval `agent()` runs through the same policy, honouring schemas regardless of `task.structured`, with isolation/apply/merge options; artifacts prefix `omp-eval-agent-`. @/task/structured-subagent.ts:725

### Agent lifecycle, park and revive
- (P1) The registry tracks every agent: id, kind main|sub|advisor, parent, status running|idle|parked|aborted, activity, session file; the root is `Main`; `aborted` is terminal for status updates. @/registry/agent-registry.ts:200
- (P1) A finished child stays `idle` and messageable; it is parked (session disposed, transcript kept) after `task.agentIdleTtlMs` (420000; 0 off) or when more than `task.maxIdleAgents` (16; 0 off) are idle, oldest first. @/registry/agent-lifecycle.ts:323
- (P1) Messaging or resuming a parked agent reopens its transcript and revives it with the same prompt, tools, settings and model. @/registry/agent-lifecycle.ts:540
- (P2) Revival errors: `Unknown agent "x" — it was never registered or has been released. If a transcript exists, read history://x.`; being removed / still shutting down after kill; "has no persisted session contract"; "has no message history (truncated to header/session_init)"; isolated or workspace gone. @/registry/agent-lifecycle.ts:540
- (P2) Killing an agent (operator or `proc://id/kill`) releases it and leaves a tombstone; a later message can reopen it when its transcript can be resumed, else says why and points at history. @/registry/agent-lifecycle.ts:601
- (P2) Resuming a session scans its artifacts for persisted subagent transcripts and re-registers them as parked (roster lists them; ids not reused). @/registry/persisted-scan.ts:1
- (P2) A per-call-model worker revives only on its exact saved model, else "Cannot revive subagent … The agent was not revived." @/task/persisted-revive.ts:332
- (P2) Restored subagents are announced to the model after resume with `restored-subagents.md`. @/task/restore.ts:1
- (P2) Ending the parent releases all its agents within a grace period. @/registry/agent-lifecycle.ts:834

### Background jobs
- (P1) A session job manager runs bash, task and eval jobs; at most `async.maxJobs` (100, hard cap 100; library default 15) run at once, else "Background job limit reached (N). Running: \"Main\" 20, … Wait for running jobs to finish or cancel one." (8 holders listed). @/async/job-manager.ts:820
- (P1) A finished job's result is injected as a follow-up `async-result` message: "Background job <id> has completed." / "N background jobs have completed." with each result, `agent://`/`history://` links and structured-output status; it starts a turn when the agent is idle. @/prompts/tools/async-result.md:1
- (P1) Foreground window: a command gets 60 s (or its timeout minus 1 s) before it is auto-backgrounded; a steer or abort also ends the foreground wait. @/async/auto-background.ts:9
- (P2) Delivery retries with 500 ms base doubling to 30 s with 200 ms jitter; a result already read by `wait` or a snapshot is not pushed again. @/async/job-manager.ts:17
- (P2) Settled rows are kept 5 min (30 s once consumed); up to 256 evicted records still answer lookups with "id [type] status Xago — label; …". @/async/job-manager.ts:52
- (P2) Results over 12000 chars are not inlined in the follow-up (preview + pointer). @/session/async-job-delivery.ts:37
- (P2) Job ids are the requested name, suffixed `-2`, … on collision (agent id stays unsuffixed); labels are collapsed to one line, max 120 chars. @/async/job-manager.ts:30
- (P1) Writing empty content to `proc://<id>/kill` cancels a job or kills an agent: "Cancelled background job X.", "Background job X is already completed.", "Background job not found: X", "Cannot cancel yourself (X).", "Agent X was not spawned by you and cannot be cancelled.", "Killed agent X; its transcript stays at history://X."; waits up to 2 s for it to settle. @/async/job-control.ts:697
- (P1) `read proc://` lists own jobs and running agents: sections Cancelled / Completed / Still Running (age, deadline, last output, progress `· 90 req · $18.40 · ctx 160K/1M · ~40% · stage:`) and "Running Agents (n) — not job-backed", flagging an agent whose result was accepted but still runs. @/async/job-control.ts:590
- (P2) Delivery-wave members are held until siblings land or a hold time derived from the slowest run expires. @/async/job-manager.ts:59
- (P2) Print mode: `async.printWake` (true) lets job results start turns before exit; owner jobs are drained on shutdown and cancelled with reason "Async job manager shutdown". @/tools/settings.ts:1367
- (P2) `async.widgets` (true) shows live widgets for running jobs in the TUI. @/tools/settings.ts:1380
- (P2) Switching, clearing or replacing a session cancels its owner's jobs and drops queued deliveries. @/async/job-manager.ts:1298

### wait tool
- (P1) Tool `wait` (no parameters, strict, interruptible, essential) blocks until a result of a job or service the caller started, or a reply it asked for; description varies by host, subagent and `wait.idleTimeout`. @/tools/wait.ts:280
- (P1) Returns at once with undelivered results if any; with nothing to wait for: "Nothing to wait for: <reason>" plus "Finished earlier:" (up to 3 jobs evicted in the last 10 min). @/tools/wait.ts:420
- (P1) Pending messages are handed over first and the result is "Wait interrupted by message."; a user steer or new message also interrupts. @/tools/wait.ts:200
- (P1) Idle ladder: first wait 5 s, back-to-back waits (within 60 s) up to 4 min, or cache TTL minus 1 min capped at 10 min; `wait.idleTimeout` = `ladder` (default), `none`, or a duration such as `90s`, `30m`, `1h30m` (else "wait.idleTimeout takes ladder, none, or a duration such as 90s, 30m or 1h30m"). @/tools/wait.ts:49
- (P1) An elapsed wait returns a still-running snapshot with new complete output lines as `<tail src offset>`: 11 lines/job, 110 lines and 32 KiB per wait, 240 columns; binary output and exhausted budget are noted. @/async/wait-output.ts:7
- (P2) Deadlock answers: waited agent blocked on the caller ("`X` is waiting on you (via `Y`), so its job cannot finish before you act…"), idle with nothing to wake it, waiting on the user, stopped without replying, or running outside the session, each with its own text. @/tools/wait.ts:150
- (P2) A wait settles 1.5 s after the first result so near-simultaneous ones come together; wave members are returned as one. @/tools/wait.ts:54
- (P2) Progress updates to the UI are coalesced to 500 ms. @/tools/wait.ts:55
- (P2) When an interactive main agent ends its turn while agents are blocked on it and nothing will wake it, a `stalled-waiters` notice lists them and what they asked or were promised. @/prompts/system/stalled-waiters.md:1

### Agent messaging (irc)
- (P1) Messaging is on for a subagent when `task.peerMessaging` (true), for the main agent when it can spawn; a message is `write agent://<id>` and needs a recipient ("A recipient is required.") and content ("A non-empty message is required."); "Cannot send a message to yourself." @/irc/messaging.ts:28
- (P1) Results: "Delivered to X.", "Queued for X (was parked; revived).", "Failed: X is not running. <error>" or "could not receive the message"; unknown id "Unknown agent \"x\" — check the subagent roster or read history:// for known peers."; advisors cannot be messaged. @/irc/messaging.ts:39
- (P1) The recipient sees `<irc>` "Incoming IRC message from agent `X`" with reply instructions (and reply-to); a message to an idle agent starts a turn, a busy one gets it as an interrupting or queued steer, a parked one is revived. @/prompts/system/irc-incoming.md:1
- (P1) `?progress` sends an interim note that does not satisfy the sender's wait. @/irc/bus.ts:203
- (P1) A woken agent's final output is relayed back to the sender who expects a reply; failures say "Wake turn failed: …", "was cancelled", "Wake turn produced no output. See history://X for details." @/task/executor.ts:4052
- (P2) A parent's message to a running child arrives as `<irc from="parent">` after "[Wait interrupted by message]". @/prompts/steering/parent-irc.md:1
- (P2) Only the main agent may broadcast to `all`: "Broadcast delivered to N of M peer(s)." with one line per peer, or "No live peers to broadcast to."; others get "Only the main agent can broadcast. Message the one agent that can answer via `agent://<id>`." @/irc/messaging.ts:60
- (P2) Undelivered mail queues per agent (cap 100, oldest dropped); messages to a queued not-yet-started spawn answer "Queued for X (not started yet; delivered when it starts)." and are discarded if it never starts. @/irc/bus.ts:59
- (P2) Messages between other agents are mirrored into the main UI as "[IRC `a` → `b`]". @/irc/bus.ts:566
- (P2) A later turn of a finished agent (woken by a message) gets its own background job and reports on the original task row. @/task/executor.ts:4266
- (P2) The child's peer roster lists live peers (running before idle, newest first) capped at 32 with omitted and parked counts. @/task/executor.ts:471
- (P2) `task.crossInstance` (true): omp processes on one machine share a roster through the broker daemon (room `agents`, protocol version 3, JSON lines: state, send, receipt, roster, peer, deliver); peers are addressed `agent://<pid>[/<id>]`, `agent://peers[?all|?json]` lists them grouped by project. @/irc/mesh-link.ts:213
- (P2) A peer instance may wake this one 20 times per 10 min until the local user types, then "Refused: instance <pid> accepts at most 20 messages per 10 minutes from one peer until its user types."; receipts time out after 40 s; lost connections rejoin after 1 s. @/irc/mesh-link.ts:32

### todo tool
- (P1) Tool `todo` with `{op: init|start|done|rm|drop|append|view, list?: [{phase, items[]}], task?: string|string[], phase?, items?: string[]}`; tasks are {content, status pending|in_progress|completed|abandoned} in named phases; enabled by `todo.enabled` (true). @/tools/todo.ts:812
- (P1) After every mutation at most one task is in_progress; when none is, the first pending one becomes it. `start` takes one task ("start takes a single task: only one task can be in progress"). @/tools/todo.ts:126
- (P1) `init` accepts `list` or flat `items` (+`phase`, default "Tasks"); errors "Missing list for init operation; init wants list: […]", "Duplicate phase \"x\" in init list", "Duplicate task \"x\" in init list". @/tools/todo.ts:395
- (P1) `done`/`drop` act on named tasks or a whole phase; `rm` removes a task or empties a phase; without targets "<op> needs a task, items or a phase". @/tools/todo.ts:472
- (P1) `append` adds to the given phase, else the active task's phase, else the last, else `Tasks`, creating it; "Missing items for append operation", "Task \"x\" already exists". @/tools/todo.ts:433
- (P1) Unknown task text: `Task "x" not found` plus "Tasks are referenced by their exact text, not by index or ID (task-1)." / "`task` must be a task's exact text.", up to 5 open tasks listed; empty list: "The todo list is empty — was it replaced or not yet created?" @/tools/todo.ts:273
- (P1) The result summarizes errors, remaining items with status and phase, "Overall: D/T done, N open.", the active phase and every phase's tasks; details carry `{op, phases}` and drive the TUI todo panel with completion transitions. @/tools/todo.ts:812
- (P1) The list is restored from the branch's last non-view, non-error `todo` result or `user_todo_edit` entry (old `blocked` becomes pending). @/tools/todo.ts:200
- (P1) `todo.reminders` (true): a turn ending with open items gets "You stopped with N incomplete todo item(s): … (Reminder i/3)" up to `todo.remindersMax` (3); silent when waiting on the user, background work will resume the run, or the previous reminder got no action. @/session/todo-tracker.ts:268
- (P2) `todo.midRunNudges` (off|capped|backoff, capped): after 12 mutating tool results without a todo update, a hidden `mid-run-todo-nudge` (max 2 per cycle; backoff doubles up to 4 times). @/session/todo-tracker.ts:40
- (P2) `todo.eager` (default|preferred|always): first non-question prompt of a session (not ending ? or !, not plan mode) gets a reminder, `always` forcing a `todo` call where the model supports it. @/session/todo-tracker.ts:200
- (P2) Lenient arguments: JSON-encoded `op` unwrapped (3 levels), missing op inferred from `list`/`items`; unknown fields on init/append and JSON-object task strings are refused with the expected shape. @/tools/todo.ts:584
- (P2) `/todo` command: edit (Markdown in editor), copy, export (default `TODO.md`), import, append, start, done, drop, rm with fuzzy task/phase matching; Markdown uses `# phase` and `- [ ] [x] [/] [-]`, parse errors name the line. @/modes/controllers/todo-command-controller.ts:89
- (P2) The todo panel can be dismissed/revealed, remembered per snapshot (`todo_hud_state`). @/tools/todo.ts:180
- (P3) `todo.backend` selects a todo backend other than native. @/tools/settings.ts:674

### ask tool
- (P1) Tool `ask` takes `{html}`: one `<form>` of plain HTML (radio, checkbox, select, text/number/date/email/url, textarea, img/svg/mermaid); only offered when the user can be prompted; `ask.enabled` true; approval read, discoverable. @/tools/ask.ts:540
- (P1) The answer is "User answers:" + JSON `{name: value}` (radio/select value, checkbox or multi-select array, unchecked omitted, numbers as numbers), plus "Option notes:" lines. @/prompts/tools/ask-result.md:1
- (P1) Radio and checkbox groups always offer "Other" free text; preselected values are the defaults. @/tools/ask.ts:300
- (P1) Cancel aborts the turn with "Ask tool was cancelled by the user"; a user message while open gives "Ask interrupted by message" including answers already given. @/tools/ask.ts:630
- (P1) Without a UI: abort "Ask tool requires interactive mode" (background-session hosts get the headless text telling the model to decide itself). @/tools/ask.ts:585
- (P1) Form errors: "Error: ask takes one `html` string holding a <form>.", "Error: the form has no named controls. …", a fieldset of differently named radios is refused with the shared-name example. @/tools/ask.ts:600
- (P2) `ask.timeout` seconds (0 = off, never in plan mode) submits current values as "No answer before the timeout; submitted the form's current values:"; unmet required fields give "The ask timed out before the user answered its required fields; no answer was given." @/tools/ask.ts:625
- (P2) `ask.notify` (on) sends a terminal notification "Waiting for input". @/tools/ask.ts:560
- (P2) `<booldeck yes no>` of `<card name>` swipes yes/no/skip with notes; mixing with other controls, unnamed or duplicate card names is refused. @/tools/ask.ts:154
- (P2) Old `questions[{id,question,options,multi,recommended}]` arguments are converted to the form. @/tools/ask.ts:101
- (P2) Hosts without the rich form UI ask field by field (select with "Other (type your own)", "Done selecting" for multi, input/editor with validation, Skip on cards). @/tools/ask.ts:400
- (P2) Images attached to answers are returned as image blocks, with text descriptions for text-only models. @/tools/ask.ts:560

### resolve / reject / propose
- (P1) `resolve <reason>` applies and `reject <reason>` discards the single pending preview (as tools or bash commands); outcome "Discarded: <label>. Reason: …"; a failing apply says "Apply failed: …". @/tools/resolve.ts:98
- (P1) After a preview a reminder "PREVIEW — no files changed. Finalize now…" is appended; while pending, a `bash` command that is not exactly resolve/reject is not executed and says so. @/prompts/system/resolve-unsatisfied.md:1
- (P2) With nothing pending: resolve errors "No pending action to apply — `resolve` is only valid while a staged preview is pending."; reject succeeds "Nothing to reject; no pending action remains." (plan mode adds the `propose` hint). @/tools/resolve.ts:166

### checkpoint / rewind
- (P2) `checkpoint.enabled` (false) adds `checkpoint {goal}` ("Checkpoint: <goal>\nFinish exploration and formulate findings.") and `rewind {report}`; subagents only if their `tools` lists one (the other is added). @/tools/checkpoint.ts:42
- (P2) Errors: "Checkpoint already active.", "No active checkpoint. Create a checkpoint before calling rewind.", "Checkpoint already completed; continue from the retained rewind report instead of calling rewind again.", "Report cannot be empty." @/tools/checkpoint.ts:67
- (P2) After rewind the exploration messages leave the context (still in the transcript) and a `rewind-report` message carries the report. @/session/agent-session.ts:3386
- (P2) While active the model is told it must rewind; ending a turn with an active checkpoint forces a rewind before yielding. @/session/agent-session.ts:16988
- (P2) Checkpoint/rewind state is rebuilt from persisted entries on resume or branch. @/session/checkpoint-entries.ts:60
