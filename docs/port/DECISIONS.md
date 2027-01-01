# Decisions

Settled by the orchestrator so that no worker has to guess. Reopen one only with evidence, in your report.

| # | Question | Decision |
|---|---|---|
| D1 | Toolchain | Blood 0.0.28, `tls.awslc` for every real connection, never the pure Blood TLS for keys. |
| D2 | Messages and events | `omp.core.Message`, `Event`, `Entry` are upstream's JSON shapes. What only one package reads stays in `carry`. |
| D3 | Toolsets | Two plain functions per package, `specs(ctx)` and `call(call, ctx)` (plus `risk` where calls differ), with `needs`. One layer in `app/` joins them. No layer around a layer. |
| D4 | Model catalogue | Upstream's generated `models.json` and `rules.json` are embedded as assets (compressed). The rule resolver is ported, the KDL sources are not needed at run time. |
| D5 | Prompts | Upstream's `.md` prompt files are copied verbatim to `packages/*/assets/` and rendered by the ported Jinja-style template engine in `omp.util`. |
| D6 | JavaScript extensions, hooks, custom tools and commands in TS/JS | They run in the user's own `bun` (else `node`) as a child process: one host script in `packages/ext/assets/` offers upstream's `ExtensionAPI` and speaks JSON lines with the port. Without either program a clear message names the extension that was not loaded. |
| D7 | `eval` | Python cells run in the user's `python3` with upstream's runner script as an asset. JavaScript cells run in `bun` or `node` the same way. |
| D8 | Tree-sitter | Blood's `tree_sitter` package. A language without a grammar there answers "not ported yet: <language> grammar". |
| D9 | SQLite | `bsqlite`. A database file of upstream that it cannot open is never changed; the port says so and keeps its own file beside it. `agent.db` is shared: one store, one lease, one compare-and-swap for both programs. `bsqlite` cannot parse the upsert in upstream's two `auth_codex_shared_*_to_meters` triggers, so the port replaces them once with two that do the same without it (`omp.auth.make_writable`); upstream leaves existing triggers alone. Where that fails (no write-ahead log, a broken file, the schema still only in the log of a running upstream) the logins are only borrowed: used while they last, never renewed, and the person is asked to sign in here. |
| D10 | Bash engine | The engine is ported (`omp.shell`), builtin utilities included. Until a construct works in it, the tool falls back to the system `bash` for that command; the fallback is a setting-free, silent detail like upstream's own. |
| D11 | TUI | Blood's `terminal` package for raw mode, input and size; layout, components and painting are ours after upstream's look. Colours come from upstream's theme files. |
| D12 | Desktop control, voice, local tiny models | Linux first. What needs an outside program or a model download says so by name. |
| D13 | Session files | Byte-compatible with upstream: a session written here opens there and the other way round. |
| D14 | OAuth clients | As upstream has them, client ids included. |
| D15 | Error texts | Upstream's words. Own words only where upstream shows a JavaScript stack or a Bun message. |
| D16 | Concurrency inside a turn | Never `fork` a block that calls services inside a turn; use `omp.core.beside`. |
| D17 | HTML export viewer | The exported page loads the viewer script from the same hosted address as upstream; the port ships no copy of its own. |
| D18 | Token counts | `omp.util.tokens` counts with the model's own tokenizer. `omp.agent.text_tokens(model, text)` and `message_tokens(m, model)` say how large something is in a request; they need `omp.util.tokens.TokenCount`, which `app/` provides once (`Embedded`, with `omp.agent.Remembered` over it, so that a long text is counted once). Tests provide `omp.agent.Estimated`, four bytes a token, as upstream's tests do. `omp.core.token_estimate` is for nothing else. |
| D19 | Posing as Claude Code | Not ported: only what claims that a request comes from Anthropic's own client. That is the sentence "You are Claude Code…", the billing block with its computed `cch`, the `claude-code-…` beta and the headers that go with it, and `_` before tool names as part of it. Everything else of the wire is ported or an open row: Claude logins, API keys, custom `anthropic-messages` hosts. In plain words: with a Claude subscription the port signs in as omp. Whether Anthropic accepts that is untested; it may refuse such requests or bill them differently from Claude Code's. API keys are not affected. The `_` that the umans gateway needs (`escapeBuiltinToolNames`) is ported. |
| D20 | GitHub Copilot, other names after a refusal | Not ported: upstream tries a request again under the name of another GitHub client when an organization refuses the first one, and remembers which name got through. In the port a refusal stays a refusal, and the person is told to ask the administrator. `COPILOT_INTEGRATION_ID` still sets the name by hand. The name the port sends from the start is, as in upstream, that of GitHub's own Copilot CLI (`copilot/1.0.82`, `copilot-developer-cli`): in the headers of every Copilot model and when it asks GitHub about the account. Only where a login switches the account's models on it is `copilot-chat`, also as upstream. Whether that stays is the user's decision. Address of the plan, `X-Initiator`, pictures, premium requests and credits are ported. |
| D21 | Google's OAuth clients | Not in the repository: no client id or secret for Google AI Ultra or Antigravity. They are read at run time from `OMP_GOOGLE_AI_ULTRA_CLIENT_ID`/`_SECRET` and `OMP_ANTIGRAVITY_CLIENT_ID`/`_SECRET`, in the environment or an `.env` file omp reads (`~/.omp/agent/.env`). Without them a sign-in to Google AI Ultra and a renewal of either login say what to set, and keep the login. Signing in to Antigravity itself works without them, because `agy` does it. Never commit such a value, encoded ones included: a GitHub push stops on them, and that check is not to be worked around. |
| D22 | Shell and GNU bash | The shell stays whole. `THIRD-PARTY.md` says which parts upstream calls ports of GNU bash (GPL 3 or later), that upstream has no notice, and that the question is open. |

## Packages

| Package | Folder | Owns | Lists |
|---|---|---|---|
| `omp.core` | `packages/core` | contracts, JSON helpers, folders | |
| `omp.util` | `packages/util` | template engine, frontmatter, KDL, glob, ANSI width/wrap/truncate, sanitizing, durations, ids, logger, time texts | CLI |
| `omp.config` | `packages/config` | settings schema, `config.yml`, overlays, project settings, keybindings file, secrets obfuscation, `omp config` | EXT |
| `omp.catalog` | `packages/catalog` | models, rules, discovery, `models.yml`, roles, model patterns, thinking levels, prices | CAT |
| `omp.llm` | `packages/llm` | `Llm` layer, wires, retries, stream repair, schema normalizing | WIRE |
| `omp.auth` | `packages/auth` | credential store, env keys, OAuth flows, account usage, broker, gateway | AUTH |
| `omp.agent` | `packages/agent` | agent loop, retries and fallbacks, compaction, steering, TTSR, advisor, goals, prewalk | AGENT |
| `omp.prompt` | `packages/prompt` | system prompt, context files, skills, rules, slash command files, discovery of other tools' project files | AGENT, EXT |
| `omp.session` | `packages/session` | session files, tree, listing, blobs, artifacts, history, `agent.db`, export, import, gc, stats | SESS |
| `omp.files` | `packages/files` | read, write, edit, grep, glob, ast tools, archives, documents, internal URLs, approval rules of paths | FILE |
| `omp.shell` | `packages/shell` | bash engine, builtin utilities, PTY, background jobs, `bash` tool, output minimizer | SHELL |
| `omp.code` | `packages/code` | lsp, debug, eval, security scan | CODE |
| `omp.web` | `packages/web` | web search, fetch and reader, sites, browser, computer, media, github tool | WEB |
| `omp.voice` | `packages/voice` | tts, stt, live | WEB |
| `omp.mcp` | `packages/mcp` | MCP client, config, OAuth, `omp mcp` | EXT |
| `omp.ext` | `packages/ext` | extension host, hooks, custom tools and commands, plugins, marketplace | EXT |
| `omp.tasks` | `packages/tasks` | task, wait, todo, ask, resolve, checkpoint, irc, async jobs, plan mode, vibe, autoresearch, worktrees | TASK |
| `omp.git` | `packages/git` | git and jj access, `omp commit`, review helpers | TASK |
| `omp.memory` | `packages/memory` | retain, recall, reflect, learn, skills management, backends | MEM |
| `omp.tui` | `packages/tui` | terminal driver, keys, layout, painting, text, markdown, images, theme, editor, lists | TUI |
| `omp.ui` | `packages/ui` | the interactive program: transcript, composer, tool renderers, overlays, slash commands, settings screen | APP |
| `omp.modes` | `packages/modes` | print, json, rpc, rpc-ui, acp, collab | CLI |
| `omp.cli` | `packages/cli` | arguments, help, subcommands, completions, update | CLI |
| `omp` | `app` | wiring only, orchestrator | |

## Signals of the daemon (`omp ps`)

`omp ps stop` and the daemon end what upstream ends: processes they started, units and leftovers of an earlier daemon, and processes a user handed over.
For everything that is not an unreaped child, the start time kept in omp's own store is compared with the running process directly before every signal.
No record, no start time or a different one means no signal and a clear message. Ids 0, 1, the own process and its ancestors are refused, and a group is
signalled only when its id is that proven process itself. Everywhere else the rule stays: signal only a process this code started and has not reaped.

`o2ctl services` only asks the daemon, so the same holds there: `add` hands a process over, and `stop` ends it after that comparison. `add` also refuses 0, 1, omp itself and
those above it. At the end of a session its services end, and so does what its own shell had started; a process that was only handed over is let go and runs on
(`onIdle: detach`, a word that only this daemon knows).

## Units of the daemon, for other packages

One daemon per user hosts what several sessions share. `packages/daemon` knows nothing of its guests; there are two ways in.

**A program that needs only starting, holding and ending** (a server, a browser) is a unit of kind `proc` and needs no change in `packages/daemon`:

1. `Client.reach(Place.here(), caller)` connects and starts the daemon when none runs; `Client.probe` only looks. `app/` gives the caller (`daemon_caller()`),
   because only the program knows its own build. A package that must not know the daemon asks through a service of its own, as
   `omp.shell.Shells.daemon` does, and `app/services.blood` answers it.
2. `c.open(Order { scope, key, program, policy, owner })` finds the unit that runs under this scope and key or starts it. Two callers with the same order get the same
   unit. `waits` answers when it is ready.
3. The lease of an open ends with the connection, so a holder keeps its `Client`. A connection that broke is opened again with the same order, and the answer
   counts only when it names the same unit id. What lives on without holders says so in its policy (`hold: persist` or `detached`).
4. `c.ask("subscribe", …)` with owners, then `c.take_events()`, tells how units ended. Events stay with the daemon until they are acknowledged.

**Something that speaks with its clients itself** is a kind: one file in `packages/daemon` and one line in each `match` of `kinds.blood` (`disasm.blood` is the
example). Clients reach it with `c.into_tunnel(kind, key)` for a raw line or `c.call(module, method, params, unit)` for one answer, and it keeps its files in
`Place.module(kind)`. Its functions run in the daemon's loop and must not wait. What the kind needs from outside `packages/daemon`, like the worker programs of the
disassemblers, comes in as a parameter of `run_daemon`.

Nobody but the daemon signals a unit; clients ask it with `stop` and `send`, and the rules of the section above hold there.

## Ctrl+Z

Ctrl+Z stops omp as upstream does: the terminal is handed back, then `SIGSTOP` goes to omp's own process group, and after `fg` the screen is drawn again.
This is the one place that signals group 0. It is a function of its own without parameters, so that no id from elsewhere can reach it, its signal is always
`SIGSTOP`, and it runs only from the key, while omp's group is the foreground group of its terminal (`tcgetpgrp` equals `getpgrp`). Otherwise it sends nothing
and the chat goes on. It is tested only inside `box`, in a pty with a shell that has job control: stop, `fg`, redraw, and a launcher in the same group.

## Restricted folders and `ast_edit`

As in upstream, `tools.restrictedFolders` does not see the paths of `ast_edit`: only the working directory of the call counts.
A rewrite of files in a restricted folder from a working directory outside it is therefore not asked about. This gap is known and kept on purpose.

## Recordings and the source

The program the recordings come from is the published npm package 19.9.1. The pinned source (commit ec57302d) carries the same version number but is newer
in places: it marks an answer that was cut off and continued with `retryRecovery.status: "continued"`, which the published program never writes.
Where the two differ, the pinned source is the spec, and the recording's difference is noted on the row. Before the port is changed to fit a recording, the source is read.

## No preview of the first frame

Upstream draws a remembered composer (`cache/composer.db`) to bridge the 3.3 to 3.5 s until it has loaded. The port's real composer stands after 0.13 s
(both measured in a pty inside `box`), so that cache is not built, and APP-556 and APP-557 stay open.

## `styles()` of a tab with a word instead of a list

`styles` takes a list of properties. Upstream fails with `t.map is not a function` when it gets a single word, as in
`tab.styles("#a", "display")`. Here that counts as no list, and the usual properties come back.

## Where new versions come from

omp-blood looks for its own versions only: the GitHub releases of its repository, never upstream's releases or npm, because both number theirs in the same
line. `stable` is the newest release, `canary` the newest prerelease. A release carries the bare programs under upstream's names (`omp-linux-x64`), its build
sets `VERSION` to its tag and `IS_RELEASE`. A build without `IS_RELEASE` is a source build and never asks. A file counts only with the size and SHA-256 that
GitHub names for it. `omp update` replaces the program that runs, not the first `omp` on the PATH, which may be upstream's. bun, npm, Homebrew and mise do not
have omp-blood, so their routes are left out. Upstream's patches between builds and its signed manifest belong to its own build service and are left out too.

## A trusted extension that does not load

When a module given with `--trusted-extension` is missing or fails to load, upstream ends with exit code 1 and the runtime's own dump of the error:
source lines, a stack and the version of the runtime. omp-blood ends with the same exit code and says the same reason in one line. The dump describes
upstream's own bundle and helps nobody who wrote the extension.

## `gc.compressAfterDays` has nothing to count for

Upstream compresses old sessions only where the file system does it by itself, on APFS and NTFS. Everywhere else `gc --compress` says
"unsupported on this filesystem (APFS or NTFS only)" and never reads the setting. The port runs on Linux and says the same. `gc.autoCompress` writes that line
once a day to `gc-auto-compress.log`, as upstream does there.

## No digest of processor samples

`dev.perfPush.endpoint` and `dev.perfPush.token` send a digest of `perf.db` every 12 hours. Upstream's daemon fills that database with the sampler of its
JavaScript runtime. The port has no sampler and only shows a database that is there, so it has nothing of its own to send and never uses the address or the token.
