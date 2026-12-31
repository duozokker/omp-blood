# Code intelligence and execution

## Rows

### lsp: tool shape, approval, timeouts

- [ ] CODE-000 (P1) Tool `lsp` (label `LSP`, load mode `discoverable`, strict schema) takes `action` (diagnostics, definition, references, hover, symbols, rename, rename_file, code_actions, type_definition, implementation, status, reload, capabilities, request), optional `file`, `line` (1-indexed), `symbol`, `query`, `new_name`, `apply` (bool), `timeout` (5–300 s), `payload` (string). C/lsp/types.ts:10
- [ ] CODE-000 (P1) The description is `prompts/tools/lsp.md` with `defaultTimeoutSec`, `defaultWaitSec`, `maxTimeoutSec` filled from `lsp.requestTimeout` and `tools.maxTimeout`. C/lsp/tool.ts:401
- [ ] CODE-000 (P1) Approval tier is `read` for diagnostics, definition, type_definition, implementation, references, hover, symbols, status, capabilities; every other action is `write`; the prompt shows `Action: <a>` (or `(missing)`) and `File: <f>`. C/lsp/tool.ts:385, C/lsp/servers.ts:27
- [ ] CODE-000 (P1) Without `timeout` the call deadline is max(20 s, `lsp.requestTimeout`=10) and the diagnostics wait is `lsp.requestTimeout`; with `timeout` both equal it; both are clamped to 5–300 and `tools.maxTimeout`. C/tools/tool-timeouts.ts:46
- [ ] CODE-000 (P1) The call's own deadline fails with "LSP <action> timed out after <N>s on <server>. The server may still be indexing; try again or pass timeout=<larger>."; a user cancel stays an abort. C/lsp/tool.ts:455
- [ ] CODE-000 (P1) Every action but `reload` without `file` (and without the workspace form) fails with "Error: file parameter required. Use `*` for workspace scope where supported.". C/lsp/tool.ts:1352
- [ ] CODE-000 (P1) `--no-lsp` removes the tool and all write/edit LSP work for the run; an untrusted project never enables LSP. C/main.ts:1769, C/sdk.ts:2937
- [ ] CODE-000 (P2) A call waits for earlier calls of the same batch that change files, so it sees their results. C/lsp/tool.ts:430
- [ ] CODE-000 (P2) In a read-only LSP session any write action fails with "LSP action <a> is disabled in this read-only session". C/lsp/tool.ts:446
- [ ] CODE-000 (P2) A result with `details.success=false` is marked as a tool error. C/lsp/tool.ts:435

### lsp: server table and configuration

- [ ] CODE-000 (P1) The built-in server table is `lsp/defaults.json` (55 servers: command, args, fileTypes, rootMarkers, initOptions, settings, capabilities, isLinter, warmupTimeoutMs), copied verbatim. C/lsp/defaults.json:1
- [ ] CODE-000 (P1) A server is active only when one of its `rootMarkers` exists in the session directory (markers with `*` are globbed against the directory listing) and its command resolves. C/lsp/config.ts:216, C/lsp/config.ts:519
- [ ] CODE-000 (P1) A bare command name is looked up first in project bin folders (`node_modules/.bin`, `.venv`/`venv`/`.env` `bin` or `Scripts`, `vendor/bundle/bin`, `bin`), each only when its markers exist, then on PATH. C/lsp/config.ts:274
- [ ] CODE-000 (P1) A file picks servers by extension or whole file name, case-insensitively, with or without the dot; non-linter servers rank before `isLinter` ones. C/lsp/config.ts:670, C/lsp/config.ts:764
- [ ] CODE-000 (P1) No server for a file yields "No language server handles <ext> files", or "No language server for <ext>:" with lines "<name>: `<cmd>` not found on PATH" / "<name>: no <markers> in the file's directory or its parents". C/lsp/config.ts:789
- [ ] CODE-000 (P1) `tsc` 7+ (no `lib/tsserver.js`) replaces `typescript-language-server` by `typescript-native`; otherwise `typescript-native` is dropped and the workspace `tsserver.js` is passed as `initOptions.tsserver.fallbackPath` unless set. C/lsp/config.ts:351
- [ ] CODE-000 (P2) User and project `lsp.json`/`.lsp.json`/`lsp.yaml`/`.yml` files (config dirs `.omp`, `.claude` and the rest of the config-file source list, plus plugins) are merged over the defaults, later layers winning per server key; both `{servers:{...}}` and a flat map are accepted, plus `idleTimeoutMs`. C/lsp/config.ts:90, C/lsp/config.ts:519
- [ ] CODE-000 (P2) A new server needs `command`, `fileTypes`, `rootMarkers` ("Ignoring invalid LSP server config (missing required fields)."); an override keeps the old entry when the merged one is invalid; `disabled: true` removes a server. C/lsp/config.ts:119, C/lsp/config.ts:166
- [ ] CODE-000 (P2) Claude-style entries work: `extensionToLanguage` keys become fileTypes (rootMarkers `["."]`), `initializationOptions` aliases `initOptions`; marketplace `marketplace.json` `lspServers` (object or a path inside the plugin) is read. C/lsp/config.ts:113, C/lsp/config.ts:423
- [ ] CODE-000 (P2) `lsp.projectConfig=false` ignores project-level LSP files; `lsp.localBinaries=false` resolves from PATH only; neither can be set by project settings. C/lsp/config.ts:497, C/lsp/settings.ts:44
- [ ] CODE-000 (P2) Below the session directory a server whose marker is in a nested folder is activated on first use of a matching file, preferring that folder's local binaries. C/lsp/config.ts:591
- [ ] CODE-000 (P2) For a file outside the session directory servers come from its nearest marker folder, from PATH only (no project-local binaries). C/lsp/config.ts:633
- [ ] CODE-000 (P2) `$PID` in omnisharp args is the omp process id. C/lsp/config.ts:190
- [ ] CODE-000 (P2) A rustup proxy rust-analyzer is resolved to the active toolchain's binary before spawning. C/lsp/client.ts:1796
- [ ] CODE-000 (P2) A project virtual environment overlays the server's environment (`virtualEnvOverlay`). C/lsp/client.ts:1818
- [ ] CODE-000 (P3) Windows also tries `.exe`, `.cmd`, `.bat` for project-local binaries. C/lsp/config.ts:291

### lsp: client lifecycle and protocol

- [ ] CODE-000 (P1) Servers talk JSON-RPC 2.0 over stdio with `Content-Length` framing; `initialize` sends processId, rootUri, rootPath, workspaceFolders, initializationOptions and the client capabilities table; then `initialized` and `workspace/didChangeConfiguration {settings}`. C/lsp/client.ts:434, C/lsp/client.ts:1835
- [ ] CODE-000 (P1) Clients are cached per server config and cwd and shared by concurrent callers; an init failure is remembered 3 minutes: "LSP server <cmd> failed to initialize recently: <msg>". C/lsp/client.ts:1886
- [ ] CODE-000 (P1) Start failure reads "Failed to initialize LSP server <cmd>: <cause>"; a server exit rejects pending requests with "LSP server exited (code N): <stderr>" or "LSP server exited unexpectedly (code N)" (dotnet-style INF/DBG/VRB stderr lines dropped). C/lsp/client.ts:1975
- [ ] CODE-000 (P1) Initialize is bounded by the caller's signal (max 300 s) or 30 s; default request timeout is 30 s when no signal is given. C/lsp/client.ts:1979, C/lsp/client.ts:2904
- [ ] CODE-000 (P1) Error `ContentModified` (-32801) is retried after 0, 50, 100, 200, 400, 800 ms, not for `workspace/executeCommand`. C/lsp/client.ts:2909
- [ ] CODE-000 (P1) Server requests are answered: `workspace/configuration` (settings[section] or null), `workspace/workspaceFolders`, `workspace/applyEdit` (applied/failureReason "No edit provided"), progress create, (un)registerCapability, showMessageRequest (null), showDocument (`{success:false}`), `*/refresh` (null); others get -32601 "Method not found: <m>". C/lsp/client.ts:1424
- [ ] CODE-000 (P1) Documents are opened with `didOpen` (languageId from config or file name, version 1), changed with full-text `didChange`, saved with `didSave` (with text when the server asks `includeText`). C/lsp/client.ts:2156, C/lsp/client.ts:2470
- [ ] CODE-000 (P1) Before a query, open documents that changed on disk are re-synced; deleted or unreadable ones are closed (or the operation fails when it will write edits). C/lsp/client.ts:2268, C/lsp/client.ts:2405
- [ ] CODE-000 (P1) Opening refuses non-regular files: "Cannot open '<path>': it is a <kind>, not a regular file or directory.". C/lsp/utils.ts:26
- [ ] CODE-000 (P1) Shutdown sends `shutdown` (5 s) then `exit`, waits 1 s, kills; all clients are shut down when omp exits. C/lsp/client.ts:2843, C/lsp/client.ts:3097
- [ ] CODE-000 (P2) Documents unused for 5 minutes get `didClose` and reopen with a higher version. C/lsp/client.ts:2125
- [ ] CODE-000 (P2) Idle servers are shut down after `idleTimeoutMs` (default 15 minutes), checked every 60 s. C/lsp/config.ts:495, C/lsp/client.ts:404
- [ ] CODE-000 (P2) `$/progress` tracks indexing; the project counts as loaded 500 ms after progress goes quiet, after 2 s without progress once a file is open, or after 15 s at the latest. C/lsp/client.ts:905, C/lsp/client.ts:1625
- [ ] CODE-000 (P2) Server `watchFiles` registrations are served by the client's own watcher (flush after 50 ms quiet, 250 ms at most; `node_modules` and `.git/objects` excluded; at most a quarter of the inotify limit), sending `workspace/didChangeWatchedFiles`; `watchFiles:false` leaves watching to the server. C/lsp/watched-files.ts:35, C/lsp/client.ts:546
- [ ] CODE-000 (P2) Writes by omp's own tools are announced with `didChangeWatchedFiles` to clients of that cwd (2 s limit); created/deleted files also refresh open documents. C/lsp/client.ts:2580
- [ ] CODE-000 (P2) Extra workspace folders are added for files in sibling git worktrees of the same repository; a server that cannot load that checkout gets the note "note: <server> indexes <cwd> only and cannot load the checkout <dir>; these results may describe <cwd>'s copy of the code". C/lsp/client.ts:972, C/lsp/tool.ts:2090
- [ ] CODE-000 (P2) typescript-language-server "tsserver exited" log messages surface as an error ending "Run lsp reload to restart TypeScript analysis.". C/lsp/client.ts:772
- [ ] CODE-000 (P2) clangd is started with `clangdFileStatus: true` and its file status is tracked. C/lsp/client.ts:763
- [ ] CODE-000 (P2) With `lsp.shared` (default true) servers run behind a per-project daemon broker: each connection gets its own server, a released one stays warm while another omp instance runs; it falls back to a private process. C/lsp/client.ts:282, C/lsp/mux/protocol.ts:1
- [ ] CODE-000 (P3) When `lspmux` is installed and `lspmux status` answers within 1 s, rust-analyzer is started through it (`client` with `LSPMUX_SERVER`); `PI_DISABLE_LSPMUX` turns this off. C/lsp/lspmux.ts:1
- [ ] CODE-000 (P2) `lsp.lazy` (default true) starts servers on first use; when false they are warmed at session start (5 s each, per-server `warmupTimeoutMs`) and the UI shows each as connecting, ready or error. C/lsp/servers.ts:78, C/sdk.ts:7310

### lsp: position and result formatting

- [ ] CODE-000 (P1) `symbol` is a substring on `line` (identifiers need word boundaries); `name#N` picks the Nth match; with a line but no symbol the column is the first non-blank; without a line the first occurrence in the file is used and output starts "<symbol> at line N:". C/lsp/utils.ts:676, C/lsp/tool.ts:1618
- [ ] CODE-000 (P1) Failures: `Symbol "s" not found on line N; nearest: line(s) …`, `Symbol "s" occurrence K is out of bounds on line N (found M)`, the same two for a whole file, `File not found: <path>`; a case-insensitive or partial-name hint ("only part of \"name\" on line N") is offered. C/lsp/utils.ts:655
- [ ] CODE-000 (P1) `references`, `rename` and `definition` with `line` but no `symbol` on a non-linter server fail: "symbol is required for project-aware <action>; pass symbol=<name>, optionally symbol#N for repeated occurrences". C/lsp/tool.ts:1600
- [ ] CODE-000 (P1) Locations print as `path:line:col` (relative to cwd, 1-indexed); definition/type_definition/implementation show one context line each side as "    N: text". C/lsp/utils.ts:236, C/lsp/diagnostics.ts:200
- [ ] CODE-000 (P1) Each single-file action goes to the first server (rank order) that advertises it; if none does, the first that started is still asked; when nothing can, "No configured language server for <ext> supports <action>:" plus "<name>: does not implement <method>" or "failed to start (…)". C/lsp/tool.ts:268
- [ ] CODE-000 (P1) Other server errors come back as "LSP error: <message>". C/lsp/tool.ts:2110
- [ ] CODE-000 (P2) While progress is active, cross-file results end "note: <server> is still indexing; results may be incomplete". C/lsp/tool.ts:2076

### lsp: definition, references, hover, symbols

- [ ] CODE-000 (P1) `definition` returns "Found N definition(s):" or "No definition found"; LocationLinks use `targetSelectionRange`. C/lsp/tool.ts:1653, C/lsp/diagnostics.ts:183
- [ ] CODE-000 (P1) `type_definition` and `implementation` return "Found N type definition(s):"/"Found N implementation(s):" or "No type definition found"/"No implementation found". C/lsp/tool.ts:1680
- [ ] CODE-000 (P1) `references` includes the declaration; the first 50 have context, the rest follow "  ... N additional reference(s) shown without context"; empty is "No references found". C/lsp/tool.ts:1731, C/lsp/diagnostics.ts:166
- [ ] CODE-000 (P1) `hover` returns the joined hover text (strings, `{value}`, arrays joined by a blank line) or "No hover information". C/lsp/tool.ts:1791, C/lsp/utils.ts:573
- [ ] CODE-000 (P1) `symbols` with a file lists "Symbols in <path>:" (hierarchy indented, kind icon, detail, "@ line N"); `query` filters names case-insensitively, shows "(in A.B)" containers; "No symbols found" / `No symbols matching "q" in <path>`. C/lsp/tool.ts:1962, C/lsp/utils.ts:341
- [ ] CODE-000 (P1) `symbols` with `file:"*"` or no file needs `query` ("Error: query parameter required for workspace symbol search"), asks all servers, filters on name/container/path, dedupes, shows 200 then "[…N symbols elided…]", lists "Server failures:". C/lsp/tool.ts:1366
- [ ] CODE-000 (P2) A project-aware `references` answer that is empty or only the queried declaration is retried twice, 250 ms apart, after project load. C/lsp/tool.ts:1731
- [ ] CODE-000 (P2) Results lines that do not contain the symbol add "⚠ N location(s) do not mention <name> (a, b, c)", with "; clangd has no compile_commands.json and is parsing with fallback flags" when true. C/lsp/tool.ts:298
- [ ] CODE-000 (P2) A text search (same extension, 3 s, 2000 matches) adds "⚠ N textual occurrence(s) of <name> in M file(s) are not in the result (comments and strings included; the server's index may be incomplete): <5 examples>". C/lsp/completeness.ts:1
- [ ] CODE-000 (P2) rust-analyzer empty lookups on a file in no crate add "note: rust-analyzer loaded no crate that contains this file, so it cannot resolve its symbols; check `cargo metadata` in its checkout and whether a `mod` declares the file". C/lsp/tool.ts:2078
- [ ] CODE-000 (P2) Project-aware queries wait for project load first (rust-analyzer: workspace ready, 5 s, settle 2 s). C/lsp/client.ts:1578, C/lsp/tool.ts:1640

### lsp: rename, rename_file, code_actions

- [ ] CODE-000 (P1) `rename` needs `new_name` ("Error: new_name parameter required for rename"), applies unless `apply:false`; output "Applied rename:" or "Rename preview:" with "<file>: N edit(s)", `CREATE:`, `RENAME: a → b`, `DELETE:` lines; null answer "Rename returned no edits". C/lsp/tool.ts:2014, C/lsp/utils.ts:250
- [ ] CODE-000 (P1) Workspace edits apply document changes in order (create, rename, delete, text edits); edits are applied back to front; overlapping edits fail "overlapping LSP edits: l:c-l:c conflicts with …; LSP produced inconsistent edits"; snippet edits fail "snippet-formatted LSP edits are unsupported"; a rename onto an existing target fails "rename target already exists: <path>". C/lsp/edits.ts:1
- [ ] CODE-000 (P1) Files changed by LSP edits are recorded in the session's file-change journal (undo/review). C/lsp/edits.ts:360, C/lsp/client.ts:1181
- [ ] CODE-000 (P1) `rename_file` needs `file` and `new_name` ("Error: rename_file requires both `file` (source path) and `new_name` (destination path)"); a bare name stays in the source folder; errors "source and destination paths are identical", "source path does not exist: <p>", "destination already exists: <p>". C/lsp/tool.ts:792
- [ ] CODE-000 (P1) `rename_file` sends `workspace/willRenameFiles` to every server handling the files, applies the returned edits, renames on disk, sends `didClose` and `workspace/didRenameFiles`; header "Renamed <src> → <dest>" with "<server>: applied N edit(s) to <file>". C/lsp/tool.ts:956
- [ ] CODE-000 (P1) If `willRenameFiles` fails on any server nothing moves: "Error: aborted rename; workspace/willRenameFiles failed on <names>, so semantic references would not be updated. No files were moved."; with no capable server the header says "imports NOT rewritten: … do not implement workspace/willRenameFiles" or "no language server handles these files". C/lsp/tool.ts:1060
- [ ] CODE-000 (P2) A folder rename pairs every file inside it, at most 1000: "Error: directory contains more than 1000 files; rename in smaller batches to keep LSP edits accurate"; empty folder "Error: no files to rename". C/lsp/tool.ts:154
- [ ] CODE-000 (P2) Overlapping edits from two servers keep the non-linter's and note "discarded N overlapping edit(s) from <others> (kept <server>)". C/lsp/tool.ts:1100
- [ ] CODE-000 (P2) `rename_file` with `apply:false` prints "Rename preview: <src> → <dest>", per-server edits or "No LSP edits would be applied", and "Server notes:". C/lsp/tool.ts:1040
- [ ] CODE-000 (P1) `code_actions` lists "N code action(s):" as "<i>: [kind] title (preferred) (disabled: reason)", or "No code actions available"; it asks both unfiltered and `only:["source"]` and merges; `query` without apply filters by kind. C/lsp/tool.ts:1810, C/lsp/utils.ts:419
- [ ] CODE-000 (P1) `apply:true` picks by index or case-insensitive title substring (empty query: the only or only preferred action, else "apply=true needs query (an action's title or index) to choose among"); unmatched: `No code action matches "q". Available actions:`. C/lsp/tool.ts:1880
- [ ] CODE-000 (P1) Applying resolves the action if needed (`codeAction/resolve`), applies its edit, runs its command, and prints `Applied "title":` with "Workspace edit:" and "Executed command(s):"; neither present: `Action "t" has no workspace edit or command to apply`. C/lsp/utils.ts:457
- [ ] CODE-000 (P2) The request carries the diagnostics at the position (with a symbol) or on the line, waiting for fresh ones first while keeping 1 s of the budget for the request. C/lsp/tool.ts:1810, C/lsp/utils.ts:117

### lsp: diagnostics action

- [ ] CODE-000 (P1) `diagnostics` takes a path, a glob or a `;` list (at most 20 files: "Pattern matched more than 20 files; showing first 20. Narrow the glob or use workspace diagnostics."); none: "No files matched pattern: <p>". C/lsp/tool.ts:536, C/lsp/utils.ts:521
- [ ] CODE-000 (P1) One clean file answers "OK"; with findings "2 error(s), 1 warning(s):" then lines `path:line:col [severity] [source] message (code)`, deduplicated and sorted; several files are prefixed with status glyphs and "<path>: no issues". C/lsp/tool.ts:700, C/lsp/utils.ts:175
- [ ] CODE-000 (P1) Lines "for further information visit …" and bare URLs are removed from diagnostic messages. C/lsp/utils.ts:157
- [ ] CODE-000 (P1) A server that sends no fresh report never counts as clean: "<path>: no diagnostics report yet from <names>; retry once it finishes analyzing"; indexing ones say "is still indexing (<progress>); diagnostics not available yet"/"may be incomplete"; all failing "all language servers failed (<names>)". C/lsp/tool.ts:640
- [ ] CODE-000 (P1) Waiting: pull (`textDocument/diagnostic`) when supported, else publish matching the document version or quiet for 250 ms; single-file servers get 3 s, project-aware ones the wait budget after project load; an empty unversioned publish from a server younger than 12 s is not trusted. C/lsp/diagnostics.ts:42, C/lsp/diagnostics.ts:328
- [ ] CODE-000 (P2) Pull errors -32801, or -32802 without `retriggerRequest:false`, are retried; a `null` report ends the wait one settle window later; a failed pull with no publish is an error, not "OK". C/lsp/diagnostics.ts:277
- [ ] CODE-000 (P2) Files are re-synced before diagnosing: pull servers from disk, build-status servers by `rebuild`, version-publishing ones by reopen. C/lsp/tool.ts:620
- [ ] CODE-000 (P2) Past the deadline in a multi-file run: "Deadline reached; unverified: <files>". C/lsp/tool.ts:580
- [ ] CODE-000 (P2) `file:"*"` runs project checkers in cwd, two at a time: `cargo check --message-format=short`, `tsc --noEmit`, `go build ./...` (go.work modules), `pyright`; header "Workspace diagnostics (Rust (cargo check) + …):", sections "=== d ===", 50 lines then "[…Nln elided…]". C/lsp/workspace-diagnostics.ts:1
- [ ] CODE-000 (P2) Workspace texts: "No issues found"; "Failed to run <cmd>: the checker exited with code N without reporting anything, so the workspace was not verified"; "Cannot detect project type. Supported: …"; "TypeScript check skipped: no `tsc` …". C/lsp/workspace-diagnostics.ts:20
- [ ] CODE-000 (P2) `lsp.workspaceDiagnostics=false` (operator layers only) answers 'Workspace diagnostics are disabled (lsp.workspaceDiagnostics). Pass a file path or glob instead of "*".'. C/lsp/tool.ts:540

### lsp: status, reload, capabilities, request

- [ ] CODE-000 (P1) `status` prints "Language servers: name (ready|indexing: …|configured, not started|unusable: <rustup error>)" plus the explanatory note, or "No language servers configured for this project"; with lspmux its state; a daemon-shared split is named. C/lsp/tool.ts:476
- [ ] CODE-000 (P2) `reload` re-reads LSP config, stops servers whose config changed ("Stopped N server(s) with superseded configuration: …"), clears the failure backoff, then per server: TypeScript restarts, rust-analyzer `rust-analyzer/reloadWorkspace` (restart if Cargo manifests changed), others `didChangeConfiguration` + refresh; "Reloaded <n>"/"Restarted <n>"/"Failed to reload <n>: …". C/lsp/tool.ts:1487, C/lsp/servers.ts:267
- [ ] CODE-000 (P2) `capabilities` prints each server's capability JSON (file optional) or "<name>: failed to start (…)". C/lsp/tool.ts:1193
- [ ] CODE-000 (P2) `request` needs `query` as method name; params are `payload` JSON ("Error: invalid JSON in payload: …"), else textDocument/position built from file/line/symbol; output "<server> ← <method>:" + pretty JSON; errors "LSP error from <s> on <m>: <msg>\n  params: <400 chars>"; `workspace/executeCommand` journals the server's edits. C/lsp/tool.ts:1245

### lsp: format and diagnostics on write/edit

- [ ] CODE-000 (P1) `lsp.diagnosticsOnWrite` (true) makes `write` return diagnostics; `lsp.diagnosticsOnEdit` (false) does so for `edit`; `lsp.formatOnWrite` (false) formats both; `lsp.enabled=false` turns all off. C/edit/index.ts:212, C/tools/write.ts:464, C/lsp/settings.ts:94
- [ ] CODE-000 (P1) The write pipeline syncs the new text to servers, formats in memory, writes the final text, announces watched files, sends didSave, then collects diagnostics; a result reports `formatter` formatted/unchanged/failed/unsupported. C/lsp/writethrough.ts:420
- [ ] CODE-000 (P1) If sync and format exceed 5 s the file is still written unformatted and diagnostics come later. C/lsp/writethrough.ts:470
- [ ] CODE-000 (P1) Edits wait at most 500 ms inline for diagnostics; later ones are injected as a `lsp-late-diagnostic` message (template lsp-late-diagnostic.md), fetched up to max(12 s, requestTimeout), and dropped as stale when the file changed again. C/lsp/diagnostics.ts:54, C/lsp/deferred-diagnostics.ts:1, C/sdk.ts:3200
- [ ] CODE-000 (P1) Formatting prefers linter/formatter servers, then any with `documentFormattingProvider`; options come from `.editorconfig`, else detected indentation, else 2 spaces, plus trim trailing whitespace and final-newline rules. C/lsp/diagnostics.ts:736, C/lsp/format-options.ts:1
- [ ] CODE-000 (P2) `lsp.diagnosticsDeduplicate` (true) reports per file only diagnostics not shown before (identity ignores line:column); an emptied set resets it. C/lsp/diagnostics-ledger.ts:1
- [ ] CODE-000 (P2) Writethrough shows at most 50 messages; each server pipeline is cut at wait + 10 s so a wedged server never blocks an edit. C/lsp/diagnostics.ts:41, C/lsp/diagnostics.ts:73
- [ ] CODE-000 (P2) Multi-file edits are batched: files are written at once and format/diagnostics run when the last one flushes, merged into one result. C/lsp/writethrough.ts:180
- [ ] CODE-000 (P2) TypeScript codes 1375, 1378, 2307, 2580, 2591, 2792, 2867 are dropped for files with no project root marker above them. C/lsp/diagnostics.ts:130
- [ ] CODE-000 (P2) Creating a file makes typescript-language-server run `reloadProjects` through `typescript.tsserverRequest`. C/lsp/writethrough.ts:40
- [ ] CODE-000 (P2) `biome` is run as a CLI (`lint --reporter=json`, `format --write`) instead of LSP, severity error/warning/info/hint mapped. C/lsp/clients/biome-client.ts:1
- [ ] CODE-000 (P2) `swiftlint` runs `lint --quiet --reporter json` for diagnostics and does not format. C/lsp/clients/swiftlint-client.ts:1

### debug: tool shape and errors

- [ ] CODE-000 (P1) Tool `debug` (label `Debug`, strict, load mode `discoverable`, description tools/debug.md, three examples) has `action` with 28 values and the optional parameters of the schema (program, args, adapter, cwd, file, line, function, name, condition, hit_condition, expression, context, frame_id, scope_id, variable_ref, pid, port, host, levels, memory_reference, instruction_reference, instruction_count, instruction_offset, count, data, data_id, access_type, command, arguments, offset, resolve_symbols, allow_partial, start_module, module_count, timeout). C/tools/debug.ts:66
- [ ] CODE-000 (P1) `debug.enabled` (default true) controls whether the tool exists. C/tools/settings.ts:911
- [ ] CODE-000 (P1) Approval is `read` for output, threads, stack_trace, scopes, variables, disassemble, read_memory, loaded_sources, modules, sessions; else `exec`; prompt lines `Action:` and `Program:`. C/tools/debug.ts:551
- [ ] CODE-000 (P1) `timeout` defaults to 30 s, clamped 5–300 and by `tools.maxTimeout`, and bounds every request of the call. C/tools/debug.ts:617, C/tools/tool-timeouts.ts:16
- [ ] CODE-000 (P1) A debug call waits for every earlier call of its batch. C/tools/debug.ts:610
- [ ] CODE-000 (P1) Only one root session at a time: "Debug session <id> is still active. Terminate it before launching another."; dead ones are cleared first. Ids are `debug-N`. C/dap/session.ts:1277
- [ ] CODE-000 (P1) Without a session: "No active debug session. Launch or attach first.". C/tools/debug.ts:516
- [ ] CODE-000 (P1) Required-argument errors: "program is required for launch", "attach requires pid or port" (unless adapter given), "set_breakpoint requires file+line or function" (same for remove), "expression is required for evaluate", "variables requires variable_ref or scope_id", "name is required for data_breakpoint_info", "data_id is required for …", "instruction_reference is required for …", "instruction_count is required for disassemble", "memory_reference is required for …", "count is required for read_memory", "data is required for write_memory", "command is required for custom_request". C/tools/debug.ts:620
- [ ] CODE-000 (P2) Missing adapter capability: "Current adapter does not support instruction breakpoints | data breakpoints | disassembly | memory reads | memory writes | module introspection | loaded sources". C/tools/debug.ts:524

### debug: adapters and configuration

- [ ] CODE-000 (P1) `dap/defaults.json` (15 adapters: gdb, lldb-dap, codelldb, debugpy, dlv, js-debug-adapter, netcoredbg, kotlin, rdbg, php, bash, dart, flutter, elixir) is copied verbatim; an adapter exists when its command resolves. C/dap/defaults.json:1
- [ ] CODE-000 (P1) Launch picks by program extension, then root marker in the program's ancestry, then gdb, lldb-dap, then name; extensionless programs consider gdb, lldb-dap and root-matched adapters. C/dap/config.ts:300
- [ ] CODE-000 (P1) Errors: "No debugger adapter available. Installed adapters: a, b|none"; unavailable ones give the fixed text for debugpy (python), dlv (go install …), rdbg (gem install debug), js-debug-adapter (download URL), "configured command 'x' did not resolve. Check the DAP adapter config for this workspace.", else "adapter 'n' is not available. Installed adapters: …". C/tools/debug.ts:461
- [ ] CODE-000 (P1) A directory program needs an adapter with `acceptsDirectoryProgram`: "launch program resolves to a directory: <path>/. Pass an executable file path or choose an adapter that supports package directories.". C/tools/debug.ts:503
- [ ] CODE-000 (P1) Launch arguments are launchDefaults + overrides + program, cwd, args; defaults stop on entry. `dlv` uses `mode: debug` for directories and `.go`, else `exec`. C/dap/session.ts:307, C/dap/config.ts:448
- [ ] CODE-000 (P1) debugpy runs `python -m debugpy.adapter`; a "No module named debugpy" failure reads "adapter 'debugpy' is not available: install with 'pip install debugpy'". C/dap/session.ts:172
- [ ] CODE-000 (P2) `dap.json`/`.dap.*` files from the config dirs merge per adapter (`{adapters:{}}` or flat; launch/attach defaults merged key by key); invalid entries are ignored with a warning. C/dap/config.ts:65
- [ ] CODE-000 (P2) Relative adapter commands (`./`, `../`) resolve against cwd; bare ones may come from project-local bin folders of the program's root. C/dap/config.ts:110
- [ ] CODE-000 (P2) js-debug is found through `JS_DEBUG_DAP_SERVER`, mason's package or `~/.local/opt/js-debug`, run as `node dapDebugServer.js <port> 127.0.0.1` (TCP). C/dap/config.ts:126
- [ ] CODE-000 (P2) Attach without `adapter`: by the pid's executable (node/deno/electron, python, dotnet, ruby, php), by port (V8 inspector probe `/json/version` 1 s → js-debug, else debugpy), else gdb, lldb-dap, first available. C/dap/config.ts:405
- [ ] CODE-000 (P2) `attach` sends attachDefaults + cwd, pid/processId, port, host; `skipAttachRequest` only completes configuration. C/dap/session.ts:335

### debug: transport and session lifecycle

- [ ] CODE-000 (P1) DAP messages are Content-Length framed; stdio is the default transport; adapters are spawned detached with the non-interactive environment. C/dap/client.ts:98
- [ ] CODE-000 (P1) Initialize sends clientID/Name `omp`, adapterID, locale en-US, lines and columns from 1, pathFormat path, and supports runInTerminal, startDebugging, memoryReferences, variableType, invalidatedEvent. C/dap/session.ts:1418
- [ ] CODE-000 (P1) Start sends launch/attach, completes `configurationDone` (when supported) and pending breakpoints, waits up to 5 s for an initial stop and fetches the top frame. C/dap/session.ts:389, C/dap/session.ts:1440
- [ ] CODE-000 (P1) If both fail: "DAP launch failed: <a>\nDAP configurationDone also failed: <b>"; a failed start disposes the adapter. C/dap/session.ts:140, C/dap/session.ts:365
- [ ] CODE-000 (P1) `stopped`, `continued`, `exited`, `terminated` and `output` events update session status, stop location, exit code and output; output is kept to 128 KiB. C/dap/session.ts:1361
- [ ] CODE-000 (P1) `runInTerminal` reverse requests spawn the command detached (cwd and env applied, null env dropped), capture stdout into session output and return processId; empty args fail "runInTerminal request did not include a command". C/dap/session.ts:1323
- [ ] CODE-000 (P1) `terminate` sends `terminate` (if supported) and `disconnect {terminateDebuggee:true}` for the whole tree; "Debug session terminated." or "No debug session to terminate.". C/dap/session.ts:1083
- [ ] CODE-000 (P2) dlv (socket mode) listens on a `/tmp/dap-dlv-*.sock` unix socket on Linux, elsewhere dials back with `--client-addr`; ready timeout 10 s ("<name> did not connect within 10000ms"). C/dap/client.ts:233
- [ ] CODE-000 (P2) TCP mode substitutes `${port}` with a free port and waits for the adapter to announce listening. C/dap/client.ts:187
- [ ] CODE-000 (P2) `startDebugging` opens a child session on the same TCP server with root breakpoints; non-TCP adapters fail "DAP adapter <n> cannot accept child session connections". C/dap/session.ts:1145
- [ ] CODE-000 (P2) Breakpoint changes are serialised per session and mirrored to child sessions. C/dap/session.ts:460
- [ ] CODE-000 (P2) Sessions idle 10 minutes or with a dead adapter are removed (checked every 30 s; liveness every 5 s); all are ended at exit. C/dap/session.ts:111
- [ ] CODE-000 (P2) Request and write timeouts default to 30 s; a closed transport fails waiting requests with the adapter's stderr. C/dap/client.ts:39

### debug: actions and output

- [ ] CODE-000 (P1) `launch`/`attach`/`pause`/`terminate` print the session snapshot (id, status, adapter, cwd, program, stop reason, location); `pause` appends "Program paused." and returns at once if already stopped. C/tools/debug.ts:642, C/dap/session.ts:889
- [ ] CODE-000 (P1) `set_breakpoint`/`remove_breakpoint` by file+line print "Breakpoints for <file>:" with "- line N: verified|pending if <cond> (<msg>)" or "(none)"; by function "Function breakpoints:" likewise. C/tools/debug.ts:170
- [ ] CODE-000 (P1) `continue`, `step_over` (DAP `next`), `step_in`, `step_out` wait for stop/exit: "<Verb> stopped at <loc>.", "Program terminated with exit code N.", "Program is running.", or "Program is still running after Ns. Use pause to interrupt and inspect state.". C/tools/debug.ts:435
- [ ] CODE-000 (P1) `evaluate` uses context `repl` by default and the stopped frame: "Result:", "Type:", "Variables ref:". C/tools/debug.ts:847
- [ ] CODE-000 (P1) `stack_trace` (`levels`) prints "- #id name @ path:line:col" (`<unknown>` without source) or "(empty)". C/tools/debug.ts:198
- [ ] CODE-000 (P1) `threads` merges all live sessions of the tree: "- id: name". C/tools/debug.ts:213, C/dap/session.ts:940
- [ ] CODE-000 (P1) `scopes` uses `frame_id` or the current frame ("No active stack frame. Run stack_trace first or supply frame_id."): "- name: ref=R, expensive=yes|no, hint=…". C/tools/debug.ts:225, C/dap/session.ts:1016
- [ ] CODE-000 (P1) `variables` prints "- name = value (type) [ref=R]". C/tools/debug.ts:239
- [ ] CODE-000 (P1) `output` returns captured program output or "(no output captured)". C/tools/debug.ts:991
- [ ] CODE-000 (P2) `sessions` lists "debug-1: status" with adapter, cwd, program, location, reason, or "No debug sessions.". C/tools/debug.ts:407
- [ ] CODE-000 (P2) A pause answered `notStopped` reads "The debug adapter refused to pause (notStopped): the target is still running."; no threads: "Debugger reported no threads.". C/dap/session.ts:914, C/dap/session.ts:1631
- [ ] CODE-000 (P2) `disassemble` (memory_reference or the stop's instruction pointer: else "disassemble requires memory_reference unless the current stop location has an instruction pointer reference") prints aligned address, bytes, instruction, `<symbol>`, `[src:line:col]`. C/tools/debug.ts:264, C/tools/debug.ts:535
- [ ] CODE-000 (P2) `read_memory` prints "Memory at <addr>:" 16 bytes per row with hex and `|ascii|`, "(no readable bytes)", "Unreadable bytes: N"; `write_memory` "Memory write completed.", "Bytes written:", "Offset:". C/tools/debug.ts:295, C/tools/debug.ts:930
- [ ] CODE-000 (P2) Instruction breakpoints list "- ref+offset: verified|pending if c after h"; data_breakpoint_info shows description, "Data ID:", "Access types:", "Persistent:"; data breakpoints "- id: verified (access) if c after h". C/tools/debug.ts:356
- [ ] CODE-000 (P2) `modules` prints an ID/Name/Path/Symbols/Range table (`start_module`, `module_count`); `loaded_sources` "- path [ref=N]". C/tools/debug.ts:324
- [ ] CODE-000 (P2) `custom_request` prints "<command> response:" and pretty JSON. C/tools/debug.ts:397

### eval: tool shape and results

- [ ] CODE-000 (P1) Tool `eval` (label `Eval`, essential, strict, approval `exec`) takes `language` ('py'|'js'), `code`, optional `title`, `timeout` (seconds, default 30, clamped 1–3600, 0 disables or means the `tools.maxTimeout` ceiling), `reset` (wipes only that kernel). C/tools/eval.ts:66
- [ ] CODE-000 (P1) The description is `prompts/tools/eval.md` rendered for enabled languages, spawn permission, preludes, tool names, wait tool, eager delegation, per-call model and auto-provision; `language` lists only enabled runtimes. C/tools/eval.ts:100, C/tools/eval.ts:300
- [ ] CODE-000 (P1) `eval.py`, `eval.js` (default true; env `PI_PY`, `PI_JS`) gate the runtimes: "Python backend is disabled (PI_PY=0 or eval.py = false).", "JavaScript backend is disabled (PI_JS=0 or eval.js = false).". C/tools/eval.ts:150
- [ ] CODE-000 (P1) Without a usable Python: 'Python backend is unavailable in this session. Pass language: "js", or provide a working Python 3.8+ on PATH (or set python.interpreter).' plus the probe reason; the advertised languages drop `py` after a failed probe. C/tools/eval.ts:158, C/tools/eval-backends.ts:18
- [ ] CODE-000 (P1) State persists across calls per session (id from session file + cwd) and across compaction; subagents get their own kernels. C/eval/session-id.ts:1
- [ ] CODE-000 (P1) Output is stdout+stderr plus the echoed last expression; empty is "(no output)" or "(N image(s); no text output)"; long output keeps head/tail windows and spills to an artifact, lines cut at `tools.outputMaxColumns`. C/tools/eval.ts:720
- [ ] CODE-000 (P1) A non-zero or cancelled cell is an error result with the output, an exit-code notice, or "[aborted]". C/tools/eval.ts:780
- [ ] CODE-000 (P1) `log()` lines are appended under "log():" within the artifact threshold; dropped earlier lines say "… earlier log() lines not shown; print() to read them". C/tools/eval.ts:905
- [ ] CODE-000 (P1) Images and figures printed or returned by tools are resized and attached (WebP excluded for models that refuse it) with "image N: …" dimension notes. C/tools/eval.ts:720
- [ ] CODE-000 (P1) The deadline counts only the cell's own work: it pauses during `agent()`, `wait()`, `tool.task` and similar bridge calls and restarts after. C/eval/idle-timeout.ts:1, C/eval/bridge-timeout.ts:1
- [ ] CODE-000 (P1) A long cell is auto-backgrounded as an async job (label: title or first line, 120 chars), returning the preview and job notice; the result delivers later; an incoming user message also detaches; abort cancels. C/tools/eval.ts:560
- [ ] CODE-000 (P2) A clamped timeout is announced in the output. C/tools/eval.ts:480
- [ ] CODE-000 (P2) Live output updates at most every 50 ms; `phase()`, `read`, `write`, `env`, `output` and tool calls show as status events. C/tools/eval.ts:100, C/tools/eval.ts:640
- [ ] CODE-000 (P2) `display`-style rich values emit table (pandas, polars), JSON and Markdown views for the UI (32 KiB per view, 256 KiB per cell) next to the plain text. C/tools/eval.ts:890, C/eval/py/runner.py:1424
- [ ] CODE-000 (P2) Files changed by a cell (writes, `sh`, tools) are collected into the result's file changes. C/tools/eval.ts:800, C/eval/touch-log.ts:1
- [ ] CODE-000 (P2) Without a session file, user-approval preview shows "Language: python|javascript" and "Code:" cut for the prompt. C/tools/eval.ts:220

### eval: percent commands and environments

- [ ] CODE-000 (P1) A whole cell `%load <path>` runs that script in the kernel (quoted paths, `local://`; source not echoed; "Usage: %load <script path>. Quote paths containing spaces.", "Cannot load eval script f: …"). C/eval/input.ts:20
- [ ] CODE-000 (P2) Remote URLs are refused: "Eval scripts must be local. Download and inspect remote scripts before executing them."; percent commands must be alone: "Use %load, %pip, %bun, and %environment as standalone cells; run subsequent code in another eval call.". C/eval/input.ts:28
- [ ] CODE-000 (P2) JS `%bun add <reqs>` installs into the managed per-project environment with lifecycle scripts disabled ("Usage: %bun add <package requirements...>. …"); `%pip` in JS says "Use %bun add for JavaScript dependencies."; a successful change ends "Eval environment: managed|project.". C/eval/input.ts:45, C/eval/js/package-installer.ts:100
- [ ] CODE-000 (P2) JS `%environment managed|project` picks the dependency root ("Usage: %environment managed|project. Project selection permits project dependency changes."); `eval.autoProvision=false` refuses to create the managed one with the fixed message. C/eval/input.ts:35, C/eval/js/package-installer.ts:75
- [ ] CODE-000 (P2) Package installs time out after 10 minutes, hold a lock (6000 × 100 ms) and never restart the retained worker on failure. C/eval/js/executor.ts:71, C/eval/js/package-installer.ts:38

### eval: Python kernel

- [ ] CODE-000 (P1) The kernel is `python -u runner.py` (asset, copied verbatim) speaking NDJSON: requests `{id,code,cwd,filename,env}`, `tool`, `tool_cancel`, `memory`, `interrupt`, `exit`; frames started, stdout, stderr, view, image, status, reply, error, done{status,executionCount,cancelled}. C/eval/py/runner.py:1
- [ ] CODE-000 (P1) Interpreter order: `python.interpreter` (exact), active `VIRTUAL_ENV`/`CONDA_PREFIX`, `./.venv`, `./venv`, `~/.omp/python-env`, `python`, `python3`; a working one must pass the version probe (≥3.9) before use. C/eval/py/runtime.ts:200, C/eval/py/kernel.ts:173
- [ ] CODE-000 (P1) The kernel environment is filtered by an allow list (PATH, HOME, locale, TERM, TMPDIR, XDG_*, SSH_*, CONDA_*, VIRTUAL_ENV, PYTHONPATH, LD_LIBRARY_PATH, `LC_`/`XDG_`/`PI_` prefixes, Windows set) minus provider API keys; `eval.envPassthrough.names/prefixes` add more. C/eval/py/runtime.ts:1
- [ ] CODE-000 (P1) Startup times out after 10 s. C/eval/py/kernel.ts:62
- [ ] CODE-000 (P1) Top-level `await` works and `asyncio.run` runs on a worker thread; user code reading stdin gets EOF, subprocess output on fd 1 is captured as stdout. C/eval/py/runner.py:75, C/eval/py/runner.py:2074
- [ ] CODE-000 (P1) IPython-style `%`, `%%` and `!cmd` are rewritten: line magics pip, cd, pwd, ls, env, set_env, time, timeit, who, whos, reset, load, run; cell magics bash, capture, timeit, writefile; unknown "UsageError: Line magic function '%x' not found.". C/eval/py/runner.py:416, C/eval/py/runner.py:723
- [ ] CODE-000 (P1) Timeout or cancel interrupts (SIGINT), escalating after 5 s to kill: notes "…; kernel interrupted, state kept" or "…; kernel killed, state gone" ("interrupted; …", "kernel died before cell ran; state gone"). C/eval/py/kernel.ts:69, C/eval/kernel-session-registry.ts:121
- [ ] CODE-000 (P1) A dead kernel is restarted and the next result starts "[Python kernel restarted; earlier state gone]". C/eval/executor-base.ts:178
- [ ] CODE-000 (P2) `python.kernelMode` `session` (default) keeps the kernel; `per-call` starts a fresh one each call. C/eval/settings.ts:99
- [ ] CODE-000 (P2) After 5 unused turns a kernel over 2 GiB has `functools` caches cleared and `gc.collect()`; over 4 GiB the model is told to reset; both as hidden `python-memory-notice` messages. C/eval/py/memory-guard.ts:1
- [ ] CODE-000 (P2) Shell escapes are limited to 1 MiB / 3000 lines with a truncation notice and kill their process tree on interrupt. C/eval/py/runner.py:562
- [ ] CODE-000 (P2) Matplotlib figures are flushed as PNG after the cell; image dicts `{type:"image"}` and PIL-like values emit images. C/eval/py/runner.py:1311, C/eval/py/runner.py:1831
- [ ] CODE-000 (P2) The runner exits when its parent dies (watchdog) and the host shuts kernels down with 1 s grace at dispose. C/eval/py/runner.py:2515, C/eval/py/kernel.ts:61
- [ ] CODE-000 (P2) `omp setup python --check` verifies the interpreter; on first launch with eval exposed a missing Python warns "Python eval unavailable (<reason>); eval will run JavaScript only. …" or "Eval tool unavailable: …". C/eval/startup-warning.ts:1
- [ ] CODE-000 (P3) Windows interrupts use a named event (`PI_PYTHON_INTERRUPT_EVENT`); busy-kernel tool calls fail with the fixed Windows message. C/eval/py/windows-interrupt.ts:1, C/eval/py/kernel.ts:73
- [ ] CODE-000 (P3) `PI_PYTHON_IPC_TRACE`, `PI_PYTHON_SKIP_CHECK` trace frames and skip the probe. C/eval/py/kernel.ts:59

### eval: JavaScript kernel

- [ ] CODE-000 (P1) `js` cells run under Bun in an isolated subprocess (fallback: worker) with persistent top-level bindings, top-level `await`/`return`, `Bun.*` APIs; init timeout 15 s ("Failed to initialize isolated JS eval worker: …"). The runtime (runtime.ts, rewrite-imports.ts, prelude.txt) is an asset for an outside interpreter. C/eval/js/context-manager.ts:192, C/eval/js/context-manager.ts:700
- [ ] CODE-000 (P1) Cells are rewritten so `import` declarations and dynamic imports work, TypeScript syntax is stripped, and declarations persist to later cells. C/eval/js/shared/rewrite-imports.ts:264
- [ ] CODE-000 (P1) Syntax errors show the location with 2 context lines, and for an early-closed template literal the backtick hint "… closes the template literal before it; escape a backtick inside the template". C/eval/js/shared/rewrite-imports.ts:212
- [ ] CODE-000 (P1) The last expression is printed; `print` and `console.*` stream to the cell output. C/eval/js/shared/runtime.ts:1
- [ ] CODE-000 (P1) Abort or timeout unwinds within 1 s keeping state ("JS state kept") else kills the worker ("JS worker killed, state gone"); a crash reads "JS worker crashed while <x> ran: …; earlier state gone". C/eval/js/executor.ts:77, C/eval/js/context-manager.ts:770
- [ ] CODE-000 (P2) Unhandled rejections are reported as "Unhandled rejection (missing await?): <msg>" (at most 10 late notices). C/eval/js/worker-core.ts:72
- [ ] CODE-000 (P2) Without Bun on PATH a `bun` stub prints "bun: not installed; install bun from https://bun.sh to use it from an omp eval cell". C/eval/js/kernel-env.ts:28
- [ ] CODE-000 (P2) Local modules imported by cells are reloaded when changed. C/eval/js/shared/local-module-loader.ts:1

### eval: prelude helpers and tool bridge

- [ ] CODE-000 (P1) Both runtimes provide `print`, `log`, `phase`, `env(key?, value?)`, `read(path, offset?, limit?)`, `write(path, content)`, `output(...)`, `wait`, `sh`, `tool.<name>(args)`; Python takes kwargs, JS positional or one trailing options object; wrong JS arguments throw with an example. C/eval/py/prelude.py:16, C/eval/js/shared/prelude.txt:1
- [ ] CODE-000 (P1) `read` reads local files and allowed roots directly and delegates other URL schemes to the `read` tool with a line selector; `write` supports internal URL roots. C/eval/py/prelude.py:107, C/eval/js/shared/prelude.txt:61
- [ ] CODE-000 (P1) `tool.<name>` calls any session tool through the bridge with its approval rules; errors raise; images attach on return; tools not bridgeable: "`n` cannot run through the eval bridge; call the direct `n` tool.", unknown "Unknown tool from js runtime: n". C/eval/js/tool-bridge.ts:90, C/eval/js/tool-bridge.ts:400
- [ ] CODE-000 (P1) Python reaches the host through a loopback HTTP bridge (`PI_TOOL_BRIDGE_URL/TOKEN/SESSION`); JS through worker messages; an interrupted cell fails pending calls "bridge call \"n\" aborted: eval cell was interrupted". C/eval/py/tool-bridge.ts:89
- [ ] CODE-000 (P1) `sh(command, timeout?)` runs in the session's embedded shell to completion from the session cwd, returns combined output (cap 16 MiB), raises ShellError with exit code on failure. C/eval/shell-bridge.ts:38, C/eval/js/shared/prelude.txt:94
- [ ] CODE-000 (P1) `output(*ids, format?, query?, offset?, limit?)` reads agent/tool artifacts; errors for no session, no ids, `query` with offset/limit, invalid JSON; `query` is a jq-like path. C/eval/py/prelude.py:184
- [ ] CODE-000 (P1) `agent(prompt, agent?, label?, schema?, schema_mode?, isolated?, apply?, merge?, tools?, model?)` spawns a background subagent and returns a handle (`id`, `handle` agent://id, status, done, wait, send, cancel, output); unwaited results auto-deliver; awaiting it returns the result. C/eval/agent-bridge.ts:29, C/eval/py/prelude.py:1080
- [ ] CODE-000 (P1) `wait(handles, timeout?, raise_errors?=True)` is an ordered barrier; errors "wait() requires an items array", "unknown agent handle <id>; result expired — read agent://<id>"; handles live 30 minutes. C/eval/handle-bridge.ts:52, C/eval/agent-bridge.ts:38
- [ ] CODE-000 (P2) `workpool(agent?, name?, context?, tools?, model?, fresh_agents?)` with push/status/peek/close; first full drain closes it; `eval.workpool.freshAgents` (false) default. C/eval/workpool-bridge.ts:30, C/eval/settings.ts:62
- [ ] CODE-000 (P2) `completion(prompt, model?="default"|smol|slow|m<N>|@role, system?, schema?)` is a stateless one-shot model call with fallback chains, at most 32 handles at once; schema uses a `respond` tool; errors "completion() …". C/eval/completion-bridge.ts:460
- [ ] CODE-000 (P2) `judge(state, questions, images?)` answers choice, bool, score and box questions through TypeSafe or a small chat model, returning probabilities/confidence. C/eval/judgment-bridge.ts:100
- [ ] CODE-000 (P2) `judge_batch`/`judgeBatch` runs host-owned over many states (concurrency ≤32, retries 1, min_ok 1, intent "Judging") with drain, drain_iter, status, results, failed, cancel, close, attach, as an async job. C/eval/judgment-batch-bridge.ts:40
- [ ] CODE-000 (P2) `budget.total/spent/remaining` reports the token ceiling (`+Nk` advisory, `+Nk!` hard). C/eval/budget-bridge.ts:15
- [ ] CODE-000 (P2) With `eval.tools.enabled` (false), `@tool`/`tool(fn)` defines kernel-hosted tools (schema from type hints) usable by subagents and pools, with `tool.defined()`/`undefine`; refused in plan mode. C/eval/py/prelude.py:605, C/eval/agent-bridge.ts:268
- [ ] CODE-000 (P2) Enabled feature preludes are listed in the description; their guide follows the first call once per conversation; `help://eval/<topic>` serves helpers, judge, agents and prelude docs, inlined when docs cannot be read. C/tools/eval-doc-topics.ts:1, C/eval/preludes.ts:58
- [ ] CODE-000 (P2) Prelude host calls go through approval: denial "Eval prelude call denied by user|extension: n" or "requires approval but no interactive UI is available". C/eval/preludes.ts:94
- [ ] CODE-000 (P2) Extensions/SDK can run eval through a proxy executor. C/tools/eval.ts:330

### disasm: settings and binary reads

- [ ] CODE-000 (P2) `disassembler.backend` (auto, ghidra, ida, binja, none; default auto): auto prefers an IDA install with idalib, else Ghidra, never Binary Ninja. C/disasm/settings.ts:4
- [ ] CODE-000 (P2) `disassembler.maxOpen` (4) limits databases per project, evicting the least recently used unreferenced one; `disassembler.idleCloseSec` (900, 0 never) saves and closes idle ones. C/disasm/settings.ts:45
- [ ] CODE-000 (P2) A bare read of an ELF, Mach-O, fat or PE file (MZ needs a 64-byte DOS header with e_lfanew ≥ 64) shows on-disk metadata with the analysis hint "Analysis (explicit opt-in): <p>:overview, <p>:<func|0xaddr>, <p>:<func>:asm, :imports, :exports, :strings, :xrefs:…", or the "Analysis disabled: set disassembler.backend to …" line. C/tools/read-binary.ts:117, C/disasm/store.ts:50
- [ ] CODE-000 (P2) Metadata reports format, architecture, entry, segments/sections and universal slices, bounded (4 MiB tables, 8192 rows, 8 MiB read), with "Malformed binary/Mach-O/ELF: …" errors and "Binary metadata requires a regular file". C/disasm/metadata.ts:7
- [ ] CODE-000 (P2) `<bin>:@<arch>` picks a universal slice with lipo names (host arch default): "no <arch> slice; available: …", "<p> is not a universal binary; drop :@<arch>", "empty slice name: use <binary>:@<arch>". C/disasm/store.ts:11, C/disasm/store.ts:140
- [ ] CODE-000 (P2) Analysis selectors overview, imports, exports, strings, `<func|0xaddr>`(decompile), `:asm`, `xrefs:<t>` ("xrefs needs a target: <binary>:xrefs:<func|0xaddr>"), 120 s limit; disabled: "Binary analysis is disabled or unavailable; set disassembler.backend to …". C/tools/read-binary.ts:34
- [ ] CODE-000 (P2) Existing database files (`.i64`/`.idb`, Ghidra and Binary Ninja ones) open with their own backend; a mismatch says "<Label> database <p> cannot be opened with the active <X> backend; set disassembler.backend to <id>."; other files "Not an executable or supported database: <p>". C/disasm/backend.ts:45, C/disasm/prelude-definition.ts:175

### disasm: dsm namespace and workers

- [ ] CODE-000 (P2) When a backend is set, eval gets the `dsm` prelude (docs dsm.md, guidance dsm-guidance.md): `open(path|handle)`, `list()`, `get(ref?)`; database `view(view="overview")`, `exec(code, timeout)`, `rename`, `comment(repeatable)`, `set_type`, `make_function`, `save`, `close(save=True)`, `handle()`. C/disasm/prelude-definition.ts:279, C/disasm/prelude.py:1
- [ ] CODE-000 (P2) Approval: exec → `exec`; list, get, view → `read`; others → `write`. C/disasm/prelude-definition.ts:287
- [ ] CODE-000 (P2) Errors: "Database reference is closed or expired; reopen with dsm.open(path or handle).", "Multiple databases open (…); pass dsm.get(ref).", "Disassembler backend changed; reopen …", "dsm is disabled in the current session.", "dsm received invalid arguments: …". C/disasm/prelude-definition.ts:90
- [ ] CODE-000 (P2) Sessions hold leases, released (with save) on session change, dispose or backend change. C/disasm/prelude-definition.ts:30
- [ ] CODE-000 (P2) Each database is a daemon "disasm" unit with a Python worker (ida/ghidra/binja `worker.py`, assets) speaking token-authenticated line JSON: view, exec, rename, comment, set_type, make_function, save; visible in `omp ps` with `omp ps logs <id>`. C/disasm/protocol.ts:59, C/disasm/supervisor.ts:23
- [ ] CODE-000 (P2) Limits: connect 30 s, open wait 120 s (3 attempts), autosave after 10 s idle, interrupt grace 5 s, close 120 s; errors name the worker, exit code and log tail (20 lines). C/disasm/supervisor.ts:23, C/disasm/client.ts:43
- [ ] CODE-000 (P2) Ghidra is provisioned on first analysis (Ghidra 12.2, JDK 25, PyGhidra) when not installed; IDA and Binary Ninja are only discovered. C/ghidra/install.ts:1, C/disasm/python-runtime.ts:1

### debug menu and `omp debug`

- [ ] CODE-000 (P2) The debug selector lists 13 entries (open artifacts, performance, work, dump, memory, logs, system, terminal, protocols, live requests, raw SSE, remote debugger, export transcript, clear artifact cache) with their labels and details. C/debug/menu.ts:5
- [ ] CODE-000 (P2) Report bundle `omp-report-<ts>.tar.gz` in the reports dir: system.json, env.json, config.json, agents.md, raw-sse/<id>, session.jsonl, artifacts/, logs.txt (1000 lines per same-day process), session-logs.txt, profile/memory/work files when taken. C/debug/report-bundle.ts:105
- [ ] CODE-000 (P2) Environment values whose names match key, secret, token, pass, auth, credential, api, private are "[REDACTED]". C/debug/system-info.ts:100
- [ ] CODE-000 (P2) Performance report profiles CPU (100 µs sampling) until submit, then bundles; memory report warns "Review before sharing: session data, artifacts, logs and settings may contain secrets.". C/debug/index.tsx:250, C/debug/profiler.ts:42
- [ ] CODE-000 (P2) Clear artifact cache asks, then removes saved tool outputs of sessions unused 30 days; transcripts stay; "Artifact cache is empty.". C/debug/index.tsx:490
- [ ] CODE-000 (P2) Logs view shows today's recent entries ("No log entries found for today."); system info and terminal state print inline; transcript export writes a temp txt; artifacts folder opens ("Artifact folder does not exist yet."). C/debug/index.tsx:345
- [ ] CODE-000 (P2) Live provider requests view refreshes every second with each agent's request phase, timing, retries, headers ("No request yet: …"). C/debug/index.tsx:120
- [ ] CODE-000 (P2) Raw SSE viewer keeps 1000 events / 512,000 chars (64,000 per event), eliding long tool schemas and descriptions (200 chars). C/debug/raw-sse-buffer.ts:4
- [ ] CODE-000 (P3) Terminal protocol test emits styled text, links, sizing, graphics, notification; work profile opens a flamegraph of the last 30 s ("No work profile data (N samples)"). C/debug/index.tsx:290, C/debug/index.tsx:420
- [ ] CODE-000 (P3) JS remote debugger starts a WebKit inspector socket ("Listening on host:port"), one-way. C/debug/remote-debugger.ts:1
- [ ] CODE-000 (P3) `omp debug profile|report|memory <pid>` (`-s` seconds default 10 max 600, `--timeout` 60+seconds, `-j`) writes `<pid>.json`, sends SIGUSR2, polls `<pid>.done` every 100 ms; prints "<action> saved: <path>" and summary. C/commands/debug.ts:8, C/cli/debug-cli.ts:30
- [ ] CODE-000 (P3) It refuses pid ≤0 or non-integer, itself, dead pids, and processes without a `<pid>.ready` record matching pid and start time (stale records removed): never signals them; errors for not picked up, not finished, exited. C/cli/debug-cli.ts:40, C/debug/debug-request.ts:120
- [ ] CODE-000 (P3) The target handles one action at a time (extra SIGUSR2 ignored); no request file means a 10 s profile; profile writes `<thread>.cpuprofile`, `.folded`, `summary.md`; memory writes `omp-memory-<pid>-<ts>.json` plus a bundle. C/debug/debug-signal.ts:40

