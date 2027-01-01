# Session

A session is one append-only JSONL file holding a header and a tree of entries; the current leaf picks which path is the conversation. `SessionManager` appends entries and writes through a storage backend; large payloads go to a content-addressed blob store and tool spill-over to a sibling artifacts directory. SQLite files beside the sessions (`history.db`, `agent.db`, `transcripts.db`, `stats.db`) are indexes and preferences, rebuilt or fed from those files. Resume, fork, move, export, gc, stats and foreign imports all read the same format. A port must first get the file format right (title slot, header, entry shapes, migrations, torn-line handling), so that sessions move both ways between upstream and the port, then durable writing and single-writer leases, so that nothing is lost or interleaved.

## Contracts

- Session file: `<sessions dir>/<encoded cwd>/<ISO timestamp with - for :.>_<id>.jsonl`; artifacts in the same path without `.jsonl`. First line a fixed 256-byte `title` slot, then the `session` header (version 3), then entries with `id`, `parentId`, `timestamp`. Exact fields: `packages/coding-agent/src/session/session-entries.ts`.
- Blob reference `blob:sha256:<64 hex>`, stored under `<agent dir>/blobs/<hash>`.
- Paths (default `~/.omp/agent`, XDG-aware, `packages/utils/src/dirs.ts:1134`): `sessions/`, `blobs/`, `agent.db`, `history.db`, `transcripts.db`, `terminal-sessions/`, `session-pins.json`, `gc.lock`; `archive/sessions/` for cold storage; `~/.omp/stats.db`; `~/.omp/wt` for worktrees.
- Session archive (`session pack`): tar of `manifest.json` `{version:1,id,cwd,omp}`, `session.jsonl`, `artifacts/`, `blobs/`.
- Export page data: base64 JSON `{header,entries,leafId,systemPrompt?,tools?,subSessions?,trace?}`. Share blob: 12-byte IV + AES-256-GCM of gzipped JSON.
- Config keys (default): `autoResume` (false), `session.worktreeScope` (repo), `session.warnCost`, `session.maxCost` (unset), `share.serverUrl` (`https://my.omp.sh/s`), `share.store` (blob), `share.redactSecrets` (true), `worktree.cleanSource` (false), `worktree.onStart` (off), `worktree.onExit` (keep), `worktree.base` (unset), `gc.blobs|archive|wal` (true), `gc.stale|compress|strip|autoCompress` (false), `gc.coldArchiveAfterDays` (30), `gc.retainNewestGlobal` (20), `gc.retainNewestPerCwd` (10), `gc.staleRetainNewest` (20), `gc.staleRetainDays` (30), `gc.compressAfterDays` (7), `gc.stripAfterDays` (30).
- CLI owned here: `--continue`, `--resume`, `--fork`, `--export`, `--from-claude|codex|agy`, `omp session pack|unpack|moved|lease|import-claude`, `omp gc`, `omp worktree`, `omp stats`.

## Reuse

Blood (`~/.local/share/omp-blood-swarm/blood`):

- `std/json`, `std/fs_ops.blood`, `std/path`: file format and atomic writes; `std/os.blood` `flock`: locks.
- `std/compress/gzip`, `std/compress/zstd`: cold store, archive, share, `.jsonl.zst` imports.
- `pkg/bsqlite` (with `fts5`): the four databases. Check expression indexes and tokenizers against upstream's DDL.
- `pkg/tar`, `pkg/zip`: pack and dump archives. `pkg/crypto`: SHA-256, AES-GCM. `pkg/http`, `pkg/tls`: share upload, stats server. `pkg/watch`, `pkg/walk`: live stats sync and scans. `pkg/git`: worktrees.

Sister port (`~/.t3/scratch/2026-12-31-how-many-locs-is-https-e87448c1/packages`). Its sessions live in SQLite, not JSONL, so copy techniques, not the store:

- `store/sqlite.blood`, `store/write.blood`, `store/rescue.blood`, `store/search.blood`: opening databases, busy retry, corruption rescue, FTS search.
- `store/export.blood`: secret hiding in exported JSON. `cli/session_export.blood`, `cli/session_markdown.blood`, `cli/session_slash.blood`, `cli/session_upkeep.blood`: export and session commands.
- `tui/history.blood`: prompt recall. `ops/worktree.blood`, `ops/worktree_state.blood`: worktree creation and safe removal. `migrate/import.blood`: import flow.

## Assets

Copy verbatim (sizes in bytes):

- `packages/coding-agent/src/export/html/`: `template.js` 76982, `template.css` 34475, `share-loader.js` 4263, `shell.html` 3415, `template.html.txt` 1297.
- The export viewer bundle is generated from `packages/collab-web/src/export-standalone.ts` by `packages/collab-web/scripts/build-export-viewer.ts` and is not in git; browser code, about which the port must decide (use upstream's hosted file or ship a built copy).
- `packages/coding-agent/src/export/html/web-palette.ts`: the web palette values.
- Session transfer notices (`transfer-arrived`, `transfer-departed`, `transfer-stale-fork` templates, imported by `session/session-transfer.ts`) and the other prompts that file and its neighbours import from `packages/coding-agent/src/prompts/`.
- `packages/stats/src/client/` (about 570 KB of React/TS source for the dashboard) and `packages/stats/src/prompts/judge/`.

## Rows

### Session file format

- [x] SESS-001 (P1) A session is one JSONL file, one JSON object per LF-terminated line: line 1 a 256-byte title slot, line 2 the header `{"type":"session","version":3,"id",…,"timestamp","cwd"}`, then entries in append order. packages/coding-agent/src/session/session-manager.ts:2198
- [x] SESS-002 (P1) The file name is `<ISO timestamp with ":" and "." replaced by "-">_<sessionId>.jsonl`; new session ids are lowercase UUIDv7. packages/coding-agent/src/session/session-manager.ts:207, packages/coding-agent/src/session/session-manager.ts:2848
- [x] SESS-003 (P1) The artifacts directory of a session is its file path without `.jsonl`. packages/coding-agent/src/session/session-manager.ts:230
- [x] SESS-004 (P1) Every entry has `type`, `id` (last 8 hex of a random UUID, retried up to 100 times on collision, then a snowflake), `parentId` (null for a root), ISO `timestamp`, and `runtime` (omp build identity) when this process wrote it; copies keep the original `runtime`. packages/coding-agent/src/session/session-entries.ts:216, packages/coding-agent/src/session/session-migrations.ts:5
- [x] SESS-005 (P1) The `parentId` chain makes the file a tree; the active leaf is the last entry's `id`, or its `activeLeafId` when present (null means cleared leaf); a recorded leaf that no longer exists falls back to the newest entry that selects itself. packages/coding-agent/src/session/session-entries.ts:622
- [x] SESS-006 (P1) Entry types written and read: `message`, `model_usage`, `thinking_level_change`, `model_change`, `service_tier_change`, `model_preset`, `sampling_change`, `compaction`, `branch_summary`, `custom`, `custom_message`, `label`, `title_change`, `ttsr_injection`, `session_init`, `mode_change`, `credential_pin`, `reset_boundary`; field names exactly as in the Contracts section. packages/coding-agent/src/session/session-entries.ts:601
- [x] SESS-007 (P1) `message.message.role` is persisted as produced: `user`, `assistant`, `toolResult`, `developer`, `custom`, `bashExecution`, `pythonExecution`, `fileMention`, `compactionSummary`, `branchSummary`, hook messages. packages/coding-agent/src/session/session-manager.ts:4813
- [ ] SESS-008 (P1) `model_change` stores `model` as `provider/modelId`, `role` (absent = `default`; `fallback`, `prewalk`, `temporary` mark switches no configured role made), `resolvedModelIsFallback` and, for retry fallbacks, `fallback:{from,trigger,reason?}` with trigger `request-error|agent-loop|usage-preflight|missing-credential`. packages/coding-agent/src/session/session-entries.ts:329
- [x] SESS-009 (P1) `thinking_level_change` stores both `thinkingLevel` (effective, null if none) and `configured` (`auto` or the concrete level); readers fall back to `thinkingLevel` when `configured` is missing. packages/coding-agent/src/session/session-entries.ts:318
- [ ] SESS-010 (P1) `model_usage` records model calls outside the transcript (`purpose`, `role?`, `api`, `provider`, `model`, `usage`, `stopReason`, `errorMessage?`, `cacheRefresh?`, `conversationReadAt?`, `duration?`, `ttft?`, `judgment?`, `completion?`); it counts in usage totals, never enters context, and when written off the active branch carries `activeLeafId` so the leaf does not move. packages/coding-agent/src/session/session-entries.ts:284, packages/coding-agent/src/session/session-manager.ts:4867
- [x] SESS-011 (P2) Entry `sampling_change` holds `{temperature?,topP?,topK?,doses?}`, is session-wide (latest in file wins, not branch-scoped) and does not move the leaf. packages/coding-agent/src/session/session-manager.ts:4948
- [x] SESS-012 (P2) Header optional keys: `title`, `titleSource` (`auto|user`), `origin` (`chrome`), `additionalDirectories`, `parentSession`, `forkTrigger` (`rewind|edit|retry|fork|btw|tan|transfer|collab|task|linked`), `forkedAt`, `branchOf`, `continuationOf`, `threadId`, `previousSessionFiles`, `providerPromptCacheKey`, `taskPromptCacheKey`, `inheritedThroughEntryId`, `forkBaseline:{own,subagents,aiu?}`; unknown `origin`/`forkTrigger` values read as absent. packages/coding-agent/src/session/session-entries.ts:86
- [x] SESS-013 (P2) `PI_SESSION_ORIGIN=chrome` stamps `origin` on every header the process creates; such a process writes no terminal breadcrumb. packages/coding-agent/src/session/session-manager.ts:1541, packages/coding-agent/src/session/session-manager.ts:1630
- [x] SESS-014 (P2) `session_init` records a subagent's `systemPrompt` (array; old files one string), `task`, `tools` and the other `PersistedSessionInit` fields; the latest one wins when a subagent is revived, and a string prompt is wrapped into a one-element array. packages/coding-agent/src/session/session-entries.ts:480, packages/coding-agent/src/session/session-manager.ts:6285

### Title slot

- [x] SESS-015 (P1) The first line is exactly 256 UTF-8 bytes including the newline: `{"type":"title","v":1,"title":…,"source":…,"updatedAt":…,"pad":"   "}` with `source` omitted when unset and `pad` filled with spaces. packages/coding-agent/src/session/session-title-slot.ts:117
- [x] SESS-016 (P1) A title too long for the slot is cut at the longest code-point prefix that fits (the header and `title_change` keep the full title). packages/coding-agent/src/session/session-title-slot.ts:46
- [x] SESS-017 (P1) On load the slot wins over the header: a non-empty slot title replaces `header.title`, an empty one deletes it, likewise `titleSource`; files without a slot (first line is the header) still load. packages/coding-agent/src/session/session-loader.ts:157, packages/coding-agent/src/session/session-loader.ts:168
- [x] SESS-018 (P1) A rename appends a `title_change` entry (`title`, `previousTitle?`, `source`, `trigger?`) and rewrites only the 256-byte slot in place; a file without a slot, or a stale one, is rewritten whole. packages/coding-agent/src/session/session-manager.ts:2706
- [x] SESS-019 (P1) Titles have control characters (U+0000–001F, U+007F–009F) turned into spaces, runs of spaces collapsed and ends trimmed; an empty result is refused; an `auto` title never replaces a `user` title. packages/coding-agent/src/session/session-manager.ts:3018, packages/coding-agent/src/session/session-manager.ts:4659
- [x] SESS-020 (P2) A slot line with `v` other than 1, a non-string `title`/`updatedAt`/`pad` or a `source` outside `auto|user` is not treated as a slot. packages/coding-agent/src/session/session-title-slot.ts:70

### Loading and migration

- [x] SESS-021 (P1) Loading skips malformed JSONL lines and counts them; a file that had any (or was migrated) is rewritten clean at the next write. packages/coding-agent/src/session/session-loader.ts:204, packages/coding-agent/src/session/session-manager.ts:3375
- [x] SESS-022 (P1) A non-empty file whose first record is not `{"type":"session","id":<string>}` is refused with `Cannot resume session "<path>": the session header is missing or malformed. The file was not modified.` packages/coding-agent/src/session/session-manager.ts:3306
- [x] SESS-023 (P1) Opening a missing or empty path starts a new session at that path; with "must exist" it fails with `Cannot resume session "<path>": the session file holds no entries. The file was not modified.` packages/coding-agent/src/session/session-manager.ts:3321
- [x] SESS-024 (P1) On load, an assistant message lacking `model` gets `"unknown"`, and missing usage counters and cost fields become 0 (`totalTokens` = sum including orchestration, `cost.total` = sum of parts). packages/coding-agent/src/session/session-loader.ts:60
- [x] SESS-025 (P2) Migration v1→v2: entries without ids get ids chained in file order, and compaction `firstKeptEntryIndex` becomes `firstKeptEntryId`; a v3 file whose entries all lack ids is treated the same. packages/coding-agent/src/session/session-migrations.ts:14, packages/coding-agent/src/session/session-migrations.ts:64
- [x] SESS-026 (P2) Migration v2→v3: message role `hookMessage` becomes `custom`; header `version` becomes 3. packages/coding-agent/src/session/session-migrations.ts:44
- [ ] SESS-027 (P2) Files of 8 MiB or more are parsed by streaming (64 KiB first read doubling to 1 MiB, yielding to the event loop every 1 MiB or 8192 entries), reading only the size the file had at open; a last record without newline still loads. packages/coding-agent/src/session/session-loader.ts:44, packages/coding-agent/src/session/session-loader.ts:378
- [x] SESS-028 (P2) Header probing reads 16 KiB, then up to 1 MiB, accepts a title slot before and a multi-line (pretty-printed) header. packages/coding-agent/src/session/session-header-id.ts:22
- [x] SESS-029 (P2) A lone UTF-16 surrogate in the retained user text of an old `openaiRemoteCompaction.replacementHistory` is replaced by U+FFFD on load. packages/coding-agent/src/session/session-loader.ts:730
- [x] SESS-030 (P2) OpenAI Responses replay metadata in loaded assistant messages is sanitised, and the file is then rewritten. packages/coding-agent/src/session/session-manager.ts:5356
- [x] SESS-031 (P2) Read-only loading of a transcript (peek, hub, export of another session) takes no lock and writes nothing, so it works on a file another process is writing. packages/coding-agent/src/session/session-loader.ts:821
- [x] SESS-032 (P3) Old compaction entries whose snapcompact frame data was truncated on disk are repaired on load: archive text replaces the frames, else the truncated frames are dropped. packages/coding-agent/src/session/session-loader.ts:709

### Writing and durability

- [x] SESS-033 (P1) No file is created until the history holds an assistant message (or the session is explicitly forced on disk: `/new`, fork, branch, move, draft, workspace change on an existing file); before that entries stay in memory. packages/coding-agent/src/session/session-manager.ts:2253, packages/coding-agent/src/session/session-manager.ts:2556
- [x] SESS-034 (P1) After the file exists each entry is appended synchronously as one line through a managed append writer; the whole file is rewritten only when stale (migration, repair, rename without slot, entry removal). packages/coding-agent/src/session/session-manager.ts:2631, packages/coding-agent/src/session/session-manager.ts:2651
- [x] SESS-035 (P1) Full rewrites are atomic (temporary file then rename) and order lines title slot, header, entries; a crash leaves the old or the new file, never a mix. packages/coding-agent/src/session/session-manager.ts:2409, packages/coding-agent/src/session/session-storage.ts:1
- [x] SESS-036 (P1) A session file deleted while open is rewritten from memory at the next append. packages/coding-agent/src/session/session-manager.ts:2678
- [x] SESS-037 (P1) A write error latches: it is reported once to the UI (`Session persistence error.` in the log) and the next write attempts a full rewrite. packages/coding-agent/src/session/session-manager.ts:1668, packages/coding-agent/src/session/session-manager.ts:2564
- [x] SESS-038 (P1) Each live session is claimed by one process per session id; a second process that opens it and writes moves to a new file (new id, `parentSession`+`continuationOf` = old id, same title and directory, artifacts copied) and tells the user with reason `open-elsewhere`. packages/coding-agent/src/session/session-manager.ts:1701, packages/coding-agent/src/session/session-manager.ts:1872
- [x] SESS-039 (P2) Before writing, the expected on-disk size is checked: foreign lines appended by the same session id are adopted (kept, leaf unchanged) and the write retried; a file replaced by something else, or 3 failed retries, moves the session to a new file (reason `replaced` or `contested`). packages/coding-agent/src/session/session-manager.ts:196, packages/coding-agent/src/session/session-manager.ts:1833
- [x] SESS-040 (P2) Orphaned rewrite backups `<name>.jsonl.<x>.bak` whose primary is missing are renamed back (newest per primary) when a session directory is listed. packages/coding-agent/src/session/session-listing.ts:860
- [ ] SESS-041 (P2) `close()` releases the claim, flushes, waits for artifact copies and, on a failed or unconfirmed write, republishes the whole body. packages/coding-agent/src/session/session-manager.ts:4095
- [ ] SESS-042 (P2) Batch appends that must be all-or-nothing roll back their entries (re-parenting survivors, restoring the leaf) and rewrite the file when the write fails; unrepairable state reports `Session persistence is indeterminate after "<cause>" and authoritative repair failed.` packages/coding-agent/src/session/session-manager.ts:3895, packages/coding-agent/src/session/session-manager.ts:1254
- [x] SESS-043 (P2) An in-memory (no-session) manager keeps entries and supports branch/tree but writes no file, blobs listing or breadcrumb. packages/coding-agent/src/session/session-manager.ts:6210

### What gets persisted (truncation and externalisation)

- [x] SESS-044 (P1) Any persisted string longer than 500,000 chars is cut (never inside a surrogate pair) and ends with `\n\n[Session persistence truncated large content]`, total 500,000. packages/coding-agent/src/session/session-persistence.ts:16, packages/coding-agent/src/session/session-persistence.ts:29
- [x] SESS-045 (P1) Image/audio base64 of 1024 chars or more in `content` blocks, `preview` images, `images`, `audios` and compaction `frames` is written as `blob:sha256:<64 hex>` referring to the decoded bytes. packages/coding-agent/src/session/session-persistence.ts:19, packages/coding-agent/src/session/session-persistence.ts:99
- [x] SESS-046 (P1) `data:image/…;base64,` / `data:audio/…` strings under `image_url`/`audio_url`, and `image_generation_call.result` (≥1024), are also externalised (URLs store the whole data URL as text). packages/coding-agent/src/session/session-persistence.ts:318
- [x] SESS-047 (P1) On load, blob refs are restored to base64 or data URL (8 concurrent reads, each distinct ref once); a missing blob leaves the ref string and logs a warning. packages/coding-agent/src/session/session-loader.ts:760, packages/coding-agent/src/session/blob-store.ts:461
- [x] SESS-048 (P2) Never truncated or altered: signed thinking/text/tool-call blocks and their `*Signature` fields, `redactedThinking`, reasoning with `encrypted_content`, valid Anthropic server-tool blocks, `anthropicCompaction`, `cursorHistory`, encrypted OpenAI compaction items. packages/coding-agent/src/session/session-persistence.ts:246, packages/coding-agent/src/session/session-persistence.ts:362
- [x] SESS-049 (P2) `jsonlEvents` keys are dropped from persisted entries; when a sibling `content` string is truncated, `lineCount` is recomputed. packages/coding-agent/src/session/session-persistence.ts:426
- [x] SESS-050 (P2) A thinking block's `thinkingSignature` that duplicates a reasoning item already in the `openaiResponsesHistory` payload is not written. packages/coding-agent/src/session/session-persistence.ts:635
- [x] SESS-051 (P2) MCP tool results spilled to an artifact are saved without `details.structuredContent`; `wait` results are saved without bash job `widget`. packages/coding-agent/src/session/session-persistence.ts:678, packages/coding-agent/src/session/session-persistence.ts:699
- [x] SESS-052 (P3) Cursor history records of 1024 chars or more go to the blob store; a lost record drops the turn's `providerPayload` on load. packages/coding-agent/src/session/session-persistence.ts:178, packages/coding-agent/src/session/session-loader.ts:632

### Blob store

- [x] SESS-053 (P1) Blobs live content-addressed as `<agent blobs dir>/<sha256 hex>`, written via a `.<name>.<snowflake>.tmp` file then rename, shared by all sessions; identical content is stored once. packages/coding-agent/src/session/blob-store.ts:29, packages/coding-agent/src/session/blob-store.ts:191
- [x] SESS-054 (P2) With a media type, a second name `<hash>.<ext>` is hardlinked (copy fallback) for OS viewers; audio extensions: mp3, wav, m4a, ogg, webm, pcm. packages/coding-agent/src/session/blob-store.ts:147, packages/coding-agent/src/session/blob-store.ts:404
- [x] SESS-055 (P2) Reusing a blob older than 60 s refreshes its mtime (protects it from gc). packages/coding-agent/src/session/blob-store.ts:22, packages/coding-agent/src/session/blob-store.ts:86
- [x] SESS-056 (P2) Only `blob:sha256:` + 64 lowercase hex resolves; anything else is rejected with a warning (no path traversal). packages/coding-agent/src/session/blob-store.ts:394
- [ ] SESS-057 (P2) Original pasted/attached images up to 16 MiB are kept in the blob store so a later request can use the full-size original. packages/coding-agent/src/session/blob-store.ts:360

### Artifacts, drafts

- [x] SESS-058 (P1) Spilled tool output is saved as `<artifacts dir>/<n>.<toolType>.log` with `n` numeric and sequential, scanning existing files to continue numbering after resume; `artifact://<n>` reads it. packages/coding-agent/src/session/artifacts.ts:1
- [ ] SESS-059 (P2) Subagents adopt the parent's artifact manager, so ids are unique across the whole agent tree and files land in the parent's directory. packages/coding-agent/src/session/session-manager.ts:4492
- [x] SESS-060 (P2) Unsent composer text is saved to `<artifacts dir>/draft.txt` on exit, read and deleted once on resume; empty text deletes it. packages/coding-agent/src/session/session-manager.ts:4518
- [x] SESS-061 (P2) A session that exists only because of a draft (only model/thinking/tier/preset/mode/credential/activation entries, marker `.draft-only-session`) is deleted with its artifacts on close after the draft is gone, unless unsent annotation drafts remain. packages/coding-agent/src/session/session-manager.ts:617, packages/coding-agent/src/session/session-manager.ts:4047

### Session directories and breadcrumbs

- [x] SESS-062 (P1) Default session directory is `<sessions root>/<encoded cwd>`: under the temp dir `-tmp-<rel>`, under home `-<rel>`, elsewhere `--<abs path>--`, with `/ \ :` replaced by `-`; symlink-equivalent paths are canonicalised first. packages/coding-agent/src/session/session-paths.ts:139
- [x] SESS-063 (P1) Each terminal has a breadcrumb file `<terminal-sessions dir>/<terminal id>`: line 1 cwd, line 2 session file, optional `fresh` and `cwdstat <dev> <ino>`; written on every session switch/move, read by `--continue`. packages/coding-agent/src/session/session-paths.ts:596, packages/coding-agent/src/session/session-paths.ts:652
- [x] SESS-064 (P2) Old directory names (`--<home>-…--`, the absolute `--…--` form, `<home|tmp|abs>-<basename≤80>-<sha256>`) are renamed or merged into the current one on first use; colliding files stay where they are with a warning. packages/coding-agent/src/session/session-paths.ts:64, packages/coding-agent/src/session/session-paths.ts:181, packages/coding-agent/src/session/session-paths.ts:377
- [x] SESS-065 (P2) Session files outside the managed store (custom `--session-dir`, explicit paths) are recorded one per file under the custom-session-files dir, named by path hash, so global listings and gc can find them. packages/coding-agent/src/session/session-paths.ts:516, packages/coding-agent/src/session/session-paths.ts:562

### Open, continue, resume

- [x] SESS-066 (P1) `--continue` opens the session in this terminal's breadcrumb when its cwd matches; otherwise the newest non-empty session in the directory, skipping ones another live process writes; none means a new session. packages/coding-agent/src/session/session-manager.ts:6061
- [x] SESS-067 (P1) After `/new` with nothing said yet, `--continue` in the same cwd starts a fresh session (the `fresh` breadcrumb), not the previous one. packages/coding-agent/src/session/session-manager.ts:6072
- [x] SESS-068 (P1) `--resume <arg>` matches case-insensitively a prefix of the session id, the file name or the id part of the file name; the current directory is searched first, then all directories (with `--session-dir` the global fallback is off). packages/coding-agent/src/session/session-listing.ts:2136, packages/coding-agent/src/session/session-listing.ts:2172
- [x] SESS-069 (P1) A resumed session adopts the header's cwd when that directory can be entered; otherwise it stays in the launch directory without rewriting the header. packages/coding-agent/src/session/session-manager.ts:3350
- [x] SESS-070 (P2) A breadcrumb pointing at a subagent transcript resolves up to the top-level session (parent directory `.jsonl`, at most 8 levels). packages/coding-agent/src/session/session-manager.ts:460
- [x] SESS-071 (P2) `--continue` after the project directory was renamed moves the session to the new cwd only when the recorded device and inode match; otherwise it logs `Not relocating session: project directory is unavailable and there is no evidence it moved here`. packages/coding-agent/src/session/session-manager.ts:6105, packages/coding-agent/src/session/session-paths.ts:440
- [x] SESS-072 (P2) Resuming or continuing a session that was continued in another file (`continuationOf`) opens the copy with the newest conversation turn (message, custom_message, branch_summary, reset_boundary; eval-state messages excluded). packages/coding-agent/src/session/session-listing.ts:1259, packages/coding-agent/src/session/session-listing.ts:1408, packages/coding-agent/src/session/session-listing.ts:1553
- [x] SESS-073 (P2) `--session-id <id>` requires a lowercase UUID (`Session id "<id>" is not a lowercase UUID.`) and refuses a taken or leased one (`Session id <id> is already in use.`), or resumes it where resume is allowed. packages/coding-agent/src/session/session-listing.ts:2057, packages/coding-agent/src/session/session-listing.ts:2083
- [x] SESS-074 (P2) A forked-from path that does not exist fails with `Session "<path>" not found.` packages/coding-agent/src/session/session-manager.ts:1296

### Listing and picker data

- [x] SESS-075 (P1) Listing reads only the first 4 KiB and last 32 KiB of each file to get id, cwd, title (slot over header, else compaction `shortSummary`), first user message (`(no messages)` if none), message count, modified time and size. packages/coding-agent/src/session/session-listing.ts:115, packages/coding-agent/src/session/session-listing.ts:647
- [x] SESS-076 (P1) Display name: title, else first line of the first message, else `Untitled · <HH:MM>`; control characters removed. packages/coding-agent/src/session/session-listing.ts:193, packages/coding-agent/src/session/session-listing.ts:222
- [x] SESS-077 (P1) Sessions sort newest first (mtime, then created, then path); pinned sessions come first. packages/coding-agent/src/session/session-listing.ts:843, packages/coding-agent/src/session/session-manager.ts:6224
- [x] SESS-078 (P1) The picker hides empty sessions (no assistant turn, no title, no user text, status pending/unknown) unless pinned, and sessions with an `origin`. packages/coding-agent/src/session/session-listing.ts:992, packages/coding-agent/src/session/session-listing.ts:1009
- [x] SESS-079 (P1) Status from the last message: `error`, `aborted`, `interrupted` (stop `length`, trailing tool call or tool result), `complete`, `pending` (ends with user), `unknown`; also the model `provider/model`, last prompt and last reply (240 chars). packages/coding-agent/src/session/session-listing.ts:243, packages/coding-agent/src/session/session-listing.ts:303
- [x] SESS-080 (P1) Relative times read `just now`, `<n>m ago`, `<n>h ago`, `<n>d ago` (<7), then the locale date; the start screen lists 4 recent sessions. packages/coding-agent/src/session/session-listing.ts:203, packages/coding-agent/src/session/session-listing.ts:2110
- [x] SESS-081 (P2) When the prefix holds no user text or assistant turn (huge first records, image prompts), the file is scanned further so such sessions are not treated as empty; a `/skill:` invocation counts as the first message. packages/coding-agent/src/session/session-listing.ts:500, packages/coding-agent/src/session/session-listing.ts:732
- [ ] SESS-082 (P2) Picker shows cached and title-indexed rows at once and completes the scan in the background; files are read with up to 16 workers above 64 files. packages/coding-agent/src/session/session-listing.ts:122, packages/coding-agent/src/session/session-listing.ts:1106
- [x] SESS-083 (P2) Repo scope (default) includes sessions of sibling git worktrees, including removed managed worktrees of the same repository; directory scope does not. packages/coding-agent/src/session/session-manager.ts:6249, packages/coding-agent/src/session/session-paths.ts:281
- [x] SESS-084 (P2) All-projects listing walks every bucket (not symlinked buckets, not subagent directories that sit beside `<name>.jsonl`), dedupes aliases by real path, and also top-level files of a custom root. packages/coding-agent/src/session/session-listing.ts:1064, packages/coding-agent/src/session/session-listing.ts:1795

### New, clear, drop, rename

- [x] SESS-085 (P1) `/new` flushes the current session and starts one with a new id; it is written immediately unless dropping; `/drop` deletes the current session file, artifacts, backups and database rows, then starts anew. packages/coding-agent/src/session/session-manager.ts:3403, packages/coding-agent/src/session/session-storage.ts:1173
- [x] SESS-086 (P1) Deleting a session removes the JSONL, its artifacts directory, `<file>.<x>.bak` leftovers, its rows in history (rebuilding FTS), recaps, titles, prediction offers, and its stats rows including nested subagent files. packages/coding-agent/src/session/session-storage.ts:1173, packages/coding-agent/src/session/session-db-purge.ts:73, packages/coding-agent/src/session/session-db-purge.ts:132
- [x] SESS-087 (P1) `/clear` appends `reset_boundary`: the model context and the collapsed transcript start after it, the file keeps the earlier history. packages/coding-agent/src/session/session-entries.ts:397, packages/coding-agent/src/session/session-manager.ts:5034
- [ ] SESS-088 (P2) A session left empty by a `/move` is deleted afterwards. packages/coding-agent/src/session/session-manager.ts:6329 Open on purpose: upstream never calls it.

### Tree, branch, fork

- [x] SESS-089 (P1) Branching to an entry only moves the leaf (`Entry <id> not found` otherwise); the next append becomes its sibling. Resetting the leaf to null starts a new root. packages/coding-agent/src/session/session-manager.ts:5442
- [x] SESS-090 (P1) `branchWithSummary` moves the leaf and appends `branch_summary` with `fromId` (`root` at the start), `summary`, `details`, `fromExtension`. packages/coding-agent/src/session/session-manager.ts:5515
- [x] SESS-091 (P1) The session tree lists every entry under its parent, children ordered by timestamp, orphans as roots, each with its label. packages/coding-agent/src/session/session-manager.ts:1035
- [x] SESS-092 (P1) `label` entries set or (with no label) clear a bookmark on an entry; the latest wins. packages/coding-agent/src/session/session-manager.ts:785, packages/coding-agent/src/session/session-manager.ts:5282
- [x] SESS-093 (P1) Creating a branched session copies only the root-to-leaf path (labels re-created at the end, `activeLeafId` stripped, latest sampling change kept), sets `parentSession` to the source file path, `forkTrigger`, and for rewind/edit/retry `forkedAt`/`branchOf`; title and extra directories carry over. packages/coding-agent/src/session/session-manager.ts:5542
- [x] SESS-094 (P1) `/fork` writes a new file with all entries, `parentSession` = old session id, `forkTrigger:"fork"`, inherited prompt-cache key and title, and returns old and new paths; no-op for in-memory sessions. packages/coding-agent/src/session/session-manager.ts:3499
- [x] SESS-095 (P1) `--fork <path|id>` copies another session into the current project (new id, parent = source id, extra directories minus the new cwd, artifacts copied without overwriting). packages/coding-agent/src/session/session-manager.ts:5729, packages/coding-agent/src/session/session-manager.ts:241
- [x] SESS-096 (P2) Tree position shown to the UI: index/count of the nearest fork among sibling branches that contain a user request, and number of user requests ahead of the leaf. packages/coding-agent/src/session/session-manager.ts:864
- [x] SESS-097 (P2) `branchOf` points at the nearest ancestor session whose own turns were gone back into, found by walking `branchOf`/`forkedAt` headers. packages/coding-agent/src/session/session-manager.ts:3439
- [x] SESS-098 (P2) Fork with cost reset zeroes copied usage cost, credits, premium requests and task-result billing and sets `inheritedThroughEntryId`; `forkBaseline` keeps earlier spend so counters restart at zero. packages/coding-agent/src/session/session-manager.ts:536, packages/coding-agent/src/session/session-manager.ts:5853, packages/coding-agent/src/session/session-manager.ts:4361
- [x] SESS-099 (P2) A fork of an interrupted tail appends synthetic interrupted tool results for unanswered tool calls unless a session-exit marker follows. packages/coding-agent/src/session/session-manager.ts:5876
- [x] SESS-100 (P2) The provider prompt-cache key of a fork is the parent's `providerPromptCacheKey` or id, dropped when a `taskPromptCacheKey` exists. packages/coding-agent/src/session/session-manager.ts:5374

### Move and workspace directories

- [x] SESS-101 (P1) `/move <path>` renames the session file (copy across devices) and artifacts into the target project's session directory, rewrites header `cwd`, appends the old path to `previousSessionFiles`, and rolls back both on failure. packages/coding-agent/src/session/session-manager.ts:3588
- [x] SESS-102 (P1) `/add-dir` and `/remove-dir` keep absolute, normalised, deduplicated `additionalDirectories` in the header; adding the primary cwd fails with `The current working directory is already the primary workspace root.` packages/coding-agent/src/session/session-manager.ts:4275, packages/coding-agent/src/session/session-workspace.ts:1
- [x] SESS-103 (P2) Moving into an existing artifacts directory merges without overwriting; entries whose name or spill id is taken stay at the source and are logged. packages/coding-agent/src/session/session-manager.ts:341, packages/coding-agent/src/session/session-manager.ts:416
- [x] SESS-104 (P2) A move is refused while another process writes the source or destination: `Cannot move session "<file>": another live omp process writes it. Nothing was moved.` packages/coding-agent/src/session/session-manager.ts:3605
- [ ] SESS-105 (P3) Moving a whole project live (`omp` project move) freezes every session's journal across processes through the lease daemon, remaps paths, then thaws; refused with `No cooperating journal owner for: <ids>` when a holder does not cooperate. packages/coding-agent/src/session/session-manager.ts:1550, packages/coding-agent/src/session/project-move.ts:1 — `omp mv` moves files and index rows and has the writers a daemon knows stand still; our own sessions at the screen stand still between two turns (`app/stand.blood`; a turn gets 20 s to end, background work and running subagents refuse the move as upstream does). Without a daemon `omp mv` asks our sessions itself (`broker.blood`). Open: upstream also pauses inside a turn, and runs with `-p`, RPC and ACP do not listen here. Recorded cases: mv-live, mv-live-busy.

### Alternative storage backends (SDK)

- [ ] SESS-106 (P3) Embedders can give any storage implementing the storage interface; in-memory is built in. packages/coding-agent/src/session/session-storage.ts:168, packages/coding-agent/src/session/session-storage.ts:1446
- [ ] SESS-107 (P3) Redis backend: keys `omp:sessions:file:<path>` (STRING), `omp:sessions:meta` and `omp:sessions:title` (HASH); prefix configurable. packages/coding-agent/src/session/redis-session-storage.ts:48, packages/coding-agent/src/session/redis-session-storage.ts:272
- [ ] SESS-108 (P3) SQL backend (postgres, mysql, sqlite): table `omp_session_files(path, content, mtime_ms, title, title_source, title_updated_at)`, created on request, table name must match `^[A-Za-z_][A-Za-z0-9_]{0,62}$`. packages/coding-agent/src/session/sql-session-storage.ts:113, packages/coding-agent/src/session/sql-session-storage.ts:131

### Session ownership (leases)

- [ ] SESS-109 (P2) Session claims go through the local daemon (per profile, keys `session:<id>` and `publish:<path>`); with no or an unresponsive daemon (10 s reply timeout, backoff 1–60 s) the process continues unclaimed and re-enrols every 500 ms. packages/coding-agent/src/session/lease-client.ts:33, packages/coding-agent/src/session/lease-client.ts:385
- [ ] SESS-110 (P2) A rewrite takes the publish lock of the file, else `Session publish lock unavailable for <path>: <detail>. The staged rewrite was discarded without publishing.` packages/coding-agent/src/session/session-storage.ts:144, packages/coding-agent/src/session/session-storage.ts:592

### Memory use

- [ ] SESS-111 (P3) Message content outside the model context (2048 chars or more) is spilled to an unlinked `.omp-cold-<pid>-<uuid>` file and reread on access, only for file storage. packages/coding-agent/src/session/cold-store.ts:24, packages/coding-agent/src/session/session-manager.ts:5065

### Prompt history (history.db)

- [x] SESS-112 (P1) Every submitted prompt is stored in `history.db` table `history(id, prompt UNIQUE, created_at, cwd, session_id, use_count)`; a repeat updates time, cwd, session and increments `use_count`. packages/coding-agent/src/session/history-storage.ts:167, packages/coding-agent/src/session/history-storage.ts:401
- [x] SESS-113 (P1) Prompts are normalised before storing: CRLF to LF, trailing spaces before newlines removed, trimmed; empty ones are not stored. packages/coding-agent/src/session/history-storage.ts:153
- [ ] SESS-114 (P1) Writes are batched and flushed after 100 ms (and at exit); reads include still-queued prompts (temporary negative ids). packages/coding-agent/src/session/history-storage.ts:72, packages/coding-agent/src/session/history-storage.ts:778
- [x] SESS-115 (P1) Recent prompts come newest first, filterable by cwd, session and time window, limit clamped to 0–1000. packages/coding-agent/src/session/history-storage.ts:661, packages/coding-agent/src/session/history-storage.ts:1078
- [x] SESS-116 (P1) History search matches all whitespace-separated terms (with a letter or digit) as case-insensitive substrings or by FTS5 word query, newest first, falling back to substring scan when FTS fails. packages/coding-agent/src/session/history-storage.ts:696, packages/coding-agent/src/session/history-storage.ts:726
- [ ] SESS-117 (P1) The same database holds `session_titles(session_id, title, updated_at)`, updated on every rename and by listing scans, used to name sessions before their files are read. packages/coding-agent/src/session/session-index.ts:42, packages/coding-agent/src/session/session-index.ts:160 — renames and listing scans keep it up to date; the lists read the files in one go and do not name sessions from it first.
- [x] SESS-118 (P2) Session search uses history to find sessions by prompt text and shows one matching excerpt per session (newest match, limit 500). packages/coding-agent/src/session/history-storage.ts:856
- [x] SESS-119 (P2) A history entry can be deleted by id, also while still queued. packages/coding-agent/src/session/history-storage.ts:642
- [x] SESS-120 (P2) Schema upgrade (`user_version` 0→1) merges duplicate normalised prompts (summed `use_count`, newest row wins) and rebuilds the FTS index; a missing `use_count` column is added. packages/coding-agent/src/session/history-storage.ts:946
- [x] SESS-121 (P2) `session_recaps(id, session_id, cwd, recap, created_at)` journals recaps, queried newest first by ids, cwd and time window; in-memory sessions record none. packages/coding-agent/src/session/session-index.ts:227, packages/coding-agent/src/session/session-index.ts:321, packages/coding-agent/src/session/session-manager.ts:4752 — duels recap-show, recap-draft, recap-off
- [ ] SESS-122 (P3) A corrupt history.db is preserved aside, recreated, and readable rows (prompts, titles, recaps, prediction data) are salvaged, including rows only in the WAL. packages/coding-agent/src/session/history-storage.ts:447, packages/coding-agent/src/session/history-storage.ts:544, packages/coding-agent/src/session/history-storage.ts:1023
- [ ] SESS-123 (P3) A failing history write is logged and reported to the UI once until a write succeeds again; a file replaced on disk is reopened. packages/coding-agent/src/session/history-storage.ts:500
- [ ] SESS-124 (P3) `composer_prediction_offers` / `composer_prediction_accepts` record suggested next prompts per turn and which were accepted. packages/coding-agent/src/session/session-index.ts:238 — wired in the chat and tested there; the comparison with upstream (`guess-kept`) is still to run.

### agent.db

- [x] SESS-125 (P1) `agent.db` (WAL, schema version 8, directory mode 0700, file 0600) holds `cache`, `model_usage`, `model_perf`, `command_usage`, `hint_usage`, `meta`, `notice_claims`, `schema_version`, `settings` and the auth credential tables. packages/coding-agent/src/session/agent-storage.ts:396, packages/coding-agent/src/session/agent-storage.ts:1123
- [x] SESS-126 (P1) `model_usage` records last use per model; the model picker orders by it, most recent first. packages/coding-agent/src/session/agent-storage.ts:748, packages/coding-agent/src/session/agent-storage.ts:762
- [x] SESS-127 (P1) Command and hint usage keep `count` and a frecency score with a 7-day half-life. packages/coding-agent/src/session/agent-storage.ts:186, packages/coding-agent/src/session/agent-storage.ts:780
- [x] SESS-128 (P1) `cache` is a key/value store with expiry in epoch seconds; expired rows read as absent. packages/coding-agent/src/session/agent-storage.ts:1099
- [x] SESS-129 (P2) `model_perf` keeps tokens-per-second and time-to-first-token sums per `provider/model` (`@tier` for non-default service tier), halved at 256 samples, flushed every 60 s. packages/coding-agent/src/session/agent-storage.ts:106, packages/coding-agent/src/session/agent-storage.ts:139, packages/coding-agent/src/session/agent-storage.ts:335
- [x] SESS-130 (P2) Once per profile, model speed is backfilled from stats.db (last 90 days, max 250,000 rows, error turns excluded). packages/coding-agent/src/session/agent-storage.ts:901, packages/coding-agent/src/session/agent-storage.ts:948
- [x] SESS-131 (P2) `claimNotice(key, expiry)` returns true only the first time until expiry, across processes. packages/coding-agent/src/session/agent-storage.ts:795
- [x] SESS-132 (P2) Legacy `settings` tables (single JSON row, or schema before 5) are migrated; rows are handed to the config migration and then deleted. packages/coding-agent/src/session/agent-storage.ts:447, packages/coding-agent/src/session/agent-storage.ts:586, packages/coding-agent/src/session/agent-storage.ts:718, packages/coding-agent/src/session/agent-storage.ts:740
- [x] SESS-133 (P3) Schema 6 clears `model_perf`; 7 and 8 add or repair the frecency columns seeded from `count`. packages/coding-agent/src/session/agent-storage.ts:522
- [ ] SESS-134 (P3) A corrupt agent.db is quarantined and recreated, salvaging credentials. packages/coding-agent/src/session/agent-storage.ts:290, packages/coding-agent/src/session/agent-storage.ts:314

### Importing Claude, Codex and Antigravity sessions

- [x] SESS-135 (P2) `--from-claude`, `--from-codex`, `--from-agy` open a picker titled `Import <Claude|Codex|Antigravity> Session` (this folder first, Tab for all, no delete), then copy the chosen session into a new omp file; `No <Name> sessions found` / `No <Name> session selected` end the run. packages/coding-agent/src/main.ts:2040
- [x] SESS-136 (P2) They are refused in protocol modes (`--from-<src> is not supported in <mode> mode`) and cannot be combined with `--continue`, `--resume`, `--fork` or each other. packages/coding-agent/src/main.ts:1010, packages/coding-agent/src/cli/args.ts:89
- [x] SESS-137 (P2) `/resume @claude|@codex|@agy` imports from inside the TUI. packages/coding-agent/src/slash-commands/builtin-lifecycle.ts:705
- [x] SESS-138 (P2) An import appends custom entry `foreign_session_import` `{source,sourceId,sourcePath,sourceCwd?,sourceForkedFrom?}`; if the source cwd no longer exists the session moves to the current directory; the source file is never modified. packages/coding-agent/src/session/foreign-session-import.ts:75
- [x] SESS-139 (P2) Claude sessions come from `<claude config>/projects|.projects/<dir>/*.jsonl`; id = file name; cwd from `history.jsonl`, else the first `cwd` in the first 64 KiB, else the registered project whose encoded name matches; title from `<id>/custom-title.json`; newest first. packages/coding-agent/src/session/claude-session-store.ts:466, packages/coding-agent/src/session/claude-session-store.ts:182
- [x] SESS-140 (P2) Claude conversion keeps the uuid/parentUuid tree, skips sidechains, maps text, images, thinking (with signature), tool_use and tool_result, usage fields, and stop reasons (`tool_use`→toolUse, `max_tokens`→length, end/stop/pause→stop, other→error); API error records become error turns. packages/coding-agent/src/session/claude-session-store.ts:324
- [x] SESS-141 (P2) Claude harness text (`system-reminder`, `command-*`, `local-command-*`, `task-notification`, `user-prompt-submit-hook`, `ide_*`) and meta records become hidden `claude-context` messages; a slash command with arguments shows as `/<name> <args>`. packages/coding-agent/src/session/claude-session-store.ts:227, packages/coding-agent/src/session/claude-session-store.ts:264
- [x] SESS-142 (P2) Claude `!` command records (`<bash-input>`, `<bash-stdout>`, `<bash-stderr>`) fold into one `bashExecution` message, marked cancelled after `[Request interrupted by user]`. packages/coding-agent/src/session/claude-session-store.ts:53, packages/coding-agent/src/session/claude-session-store.ts:620
- [x] SESS-143 (P2) A `model_change anthropic/<model>` is inserted when the model changes; title = sidecar/custom title (`user`) else `ai-title` (`auto`). packages/coding-agent/src/session/claude-session-store.ts:597, packages/coding-agent/src/session/claude-session-store.ts:671
- [x] SESS-144 (P2) `omp session import-claude <transcript.jsonl> --cwd <dir>` imports without a turn and prints the new file; errors: `Not a Claude transcript file: …`, `Working directory is missing or cannot be entered: …`, `No conversation messages in Claude transcript: …`. packages/coding-agent/src/commands/session.ts:153, packages/coding-agent/src/session/claude-session-store.ts:506
- [x] SESS-145 (P2) Codex list reads `~/.codex/state_<highest>.sqlite` table `threads`; if unusable, scans `sessions`, `.sessions`, `archived_sessions` for `*.jsonl[.zst]` with a `session_meta` first record, names from `session_index.jsonl`. packages/coding-agent/src/session/codex-session-store.ts:630
- [x] SESS-146 (P2) Codex conversion maps response items and events (messages, reasoning, function/custom/local-shell/web-search/tool-search/MCP calls and outputs), drops events duplicated by canonical items, keeps injected user-role text as hidden `codex-context`, and applies `thread_rolled_back`. packages/coding-agent/src/session/codex-session-store.ts:254, packages/coding-agent/src/session/codex-session-store.ts:357, packages/coding-agent/src/session/codex-session-store.ts:564
- [x] SESS-147 (P2) Codex model changes become `openai-codex/<model>`; `compacted` records become compaction entries (`Context compacted by Codex.` if empty, shortSummary `Imported Codex compaction`, replacement history kept for remote replay). packages/coding-agent/src/session/codex-session-store.ts:739
- [x] SESS-148 (P2) Antigravity sessions come from `$ANTIGRAVITY_GEMINI_DIR` or `~/.gemini`, `/antigravity-cli`: `conversation_summaries.db`, `history.jsonl`, `brain/<id>`; subagent, side-question and hidden trajectories are not listed. packages/coding-agent/src/session/agy-session-store.ts:171, packages/coding-agent/src/session/agy-session-store.ts:560
- [x] SESS-149 (P2) The transcript used is `transcript_full.jsonl`, else `chunks/transcript_full/`, else `transcript.jsonl` (JSON-encoded tool arguments decoded), steps ordered by `step_index` with later duplicates winning. packages/coding-agent/src/session/agy-session-store.ts:313, packages/coding-agent/src/session/agy-session-store.ts:362, packages/coding-agent/src/session/agy-session-store.ts:402
- [x] SESS-150 (P2) Antigravity steps map to user, assistant (thinking, text, tool calls, usage, stop reason), tool results (`(output cleared by Antigravity)`), `agy-system` messages and checkpoints as compactions; model and thinking level resolve through the catalog. packages/coding-agent/src/session/agy-session-store.ts:660
- [x] SESS-151 (P2) Imported tool calls are translated to native ones (Claude `Bash/Read/Write/Edit/MultiEdit/Grep/Glob/Lpackages/coding-agent/src/session/WebFetch/WebSearch/TodoWrite/Task/Agent`, Codex shell/apply_patch/exec) so they render and replay as omp `bash`, `read`, `write`, `edit`, `grep`, `glob`, `web_search`, `todo`, `task`, `eval`. packages/coding-agent/src/session/foreign-tools.ts:471, packages/coding-agent/src/session/foreign-tools.ts:545, packages/coding-agent/src/session/foreign-tools.ts:633, packages/coding-agent/src/session/foreign-tools.ts:664
- [x] SESS-152 (P2) Imported exit codes, file contents with line numbers, edit diffs and MCP names are carried into the native result details. packages/coding-agent/src/session/foreign-tools.ts:429, packages/coding-agent/src/session/foreign-tools.ts:276, packages/coding-agent/src/session/foreign-tools.ts:527
- [x] SESS-153 (P3) Antigravity media: images inside the session's media directory are embedded; others become `[attachment: <mime> <file>]` / `[attachment unavailable: <mime>]`. packages/coding-agent/src/session/agy-session-store.ts:427

### Moving sessions between machines (pack, unpack, moved)

- [x] SESS-154 (P3) `omp session pack <session> <out.tar>` writes a tar with `manifest.json` `{version:1,id,cwd,omp}`, `session.jsonl`, `artifacts/<rel>` (recursive) and `blobs/<sha256>` for every `blob:sha256:` reference in the journal and artifact transcripts; written atomically, missing blobs only warned. packages/coding-agent/src/session/session-transfer.ts:267
- [x] SESS-155 (P3) Pack, replace and moved refuse a session another live process writes: `Cannot <action> <file>: another live omp process writes this session. Exit it first. Nothing was changed.` packages/coding-agent/src/session/session-transfer.ts:210
- [x] SESS-156 (P3) Unpack rejects bad archives with `Bad session archive <path>: …` (manifest, members outside the three kinds, unsafe paths, id mismatch, id not `[A-Za-z0-9_-]{1,128}`, blob hash mismatch), 2 GiB limit, newer version hint ` Update omp on this machine.` packages/coding-agent/src/session/session-transfer.ts:377
- [x] SESS-157 (P3) Unpack into `--cwd`: no local copy → created; local copy that is a prefix of the archive (ignoring `departed` notices) → replaced, old files set aside and restored on failure; diverged → imported as a fork. A `session-transfer` `arrived` notice is appended. packages/coding-agent/src/session/session-transfer.ts:449, packages/coding-agent/src/session/session-transfer.ts:576
- [x] SESS-158 (P3) `omp session moved <file> --to <label>` appends a `departed` notice; resuming such a session later forks it and appends a `forked` notice, leaving the original untouched. packages/coding-agent/src/session/session-transfer.ts:654, packages/coding-agent/src/session/session-transfer.ts:681

### HTML export, dump, share

- [x] SESS-159 (P1) `/dump` copies a plain-text transcript (system prompt, model, thinking level, tools, messages) and writes the next LLM request as JSON to a temp file whose path it reports with a secrets warning; empty: `No messages to dump yet.` packages/coding-agent/src/slash-commands/builtin-collaboration.ts:255, packages/coding-agent/src/session/session-dump-format.ts:320
- [x] SESS-160 (P2) `/export [--themes] [path]` and `omp --export <session> [out]` write one HTML file, default `omp-session-<basename>.html` in the cwd, and print `Session exported to: <path>` / `Exported to: <path>`; more than one path gives `Usage: /export [--themes] [path]`. packages/coding-agent/src/export/html/index.ts:280, packages/coding-agent/src/export/html/args.ts:16
- [x] SESS-161 (P2) `/export copy|--copy|clipboard` answers `Use /dump to copy the session to clipboard.`; an in-memory session gives `Cannot export in-memory session to HTML`. packages/coding-agent/src/slash-commands/builtin-collaboration.ts:219, packages/coding-agent/src/export/html/index.ts:296
- [x] SESS-162 (P2) The page embeds base64 JSON `{header,entries,leafId,systemPrompt?,tools?,subSessions?,trace?}`; header drops `previousSessionFiles` and prompt-cache keys, committed-head data is removed; subagent and advisor transcripts (also compressed) are included. packages/coding-agent/src/export/html/index.ts:175, packages/coding-agent/src/export/html/index.ts:185, packages/coding-agent/src/export/html/index.ts:222
- [x] SESS-163 (P2) The viewer script (with shell, CSS, transcript tree, filters Default/No tools/User/Labeled/All, search, trace view, light/dark) loads from `https://build.stencil.so/web/omp/<version>/<file>` with an integrity hash; marked and highlight.js load from pinned URLs. packages/coding-agent/src/export/html/index.ts:47, packages/collab-web/scripts/build-export-viewer.ts:36
- [ ] SESS-164 (P2) Default palette is the web one (dark and light); `--themes` uses the user's dark and light themes. packages/coding-agent/src/export/html/index.ts:159, packages/coding-agent/src/export/html/index.ts:244 — built and tested in session, nothing calls it yet.
- [x] SESS-165 (P2) `/dump all` writes a zip with `session.md`, the LLM request JSON and one transcript per subagent; unknown argument: `Usage: /dump [all|anon]`. packages/coding-agent/src/session/agent-session.ts:20700, packages/coding-agent/src/slash-commands/builtin-collaboration.ts:276
- [x] SESS-166 (P2) `/dump anon` writes a zip of `session.jsonl` and subagent files with contents redacted and structure, sizes and metadata kept. packages/coding-agent/src/session/session-anonymizer.ts:1872
- [x] SESS-167 (P2) `/share` gzips the session JSON, encrypts with AES-256-GCM (IV prefixed), uploads by `POST <share.serverUrl>` (octet-stream, reply `{id}`), and prints `Share URL: <base>/<id>#<base64url key>`. packages/coding-agent/src/export/share.ts:512, packages/coding-agent/src/export/share.ts:578, packages/coding-agent/src/export/share.ts:688
- [x] SESS-168 (P2) `share.store: gist` creates a secret gist `session.ompshare.txt` (base64) with `gh` when authenticated, else falls back to the server; output adds `Gist: <url>`. packages/coding-agent/src/export/share.ts:635
- [x] SESS-169 (P2) With `share.redactSecrets` (default on) secrets are obfuscated and provider payloads, tool details, custom data, redacted thinking and reasoning signatures are dropped. packages/coding-agent/src/export/share.ts:266, packages/coding-agent/src/export/share.ts:397
- [x] SESS-170 (P2) Oversized shares (1,000,000 bytes server, 5,000,000 gist) drop images, then cap strings at 32768/8192/2048/512, then drop the oldest half of entries; adds `Note: large content was trimmed…`, else `Session too large to share: …`. packages/coding-agent/src/export/share.ts:551
- [x] SESS-171 (P3) Session JSON is written in 3 MiB chunks so large sessions export without a whole-string copy; a failed write removes the output. packages/coding-agent/src/export/html/payload.ts:38, packages/coding-agent/src/export/html/index.ts:243
- [ ] SESS-172 (P3) A user script `share.ts|share.js|share.mjs` in the agent dir replaces the upload: it gets the exported HTML path and returns a URL or `{url,message}`; load error `Failed to load share script: …`. packages/coding-agent/src/export/custom-share.ts:26, packages/coding-agent/src/export/custom-share.ts:47

### Session slash commands

- [x] SESS-173 (P1) `/session` (or `/session info`) shows session id, title, cwd, mode rows and, in the TUI, usage stats. packages/coding-agent/src/slash-commands/builtin-session.ts:492
- [x] SESS-174 (P1) `/new` starts a new session; `/delete` and `/session delete` delete the current one and start fresh (`Session deleted: <file>. New session: <id> (<file>).`), refused while streaming. packages/coding-agent/src/slash-commands/builtin-session.ts:511, packages/coding-agent/src/slash-commands/builtin-lifecycle.ts:628
- [x] SESS-175 (P1) `/resume` opens the picker; `/resume <id prefix|path>` switches directly, else `Session "<arg>" not found`. packages/coding-agent/src/slash-commands/builtin-lifecycle.ts:706
- [x] SESS-176 (P1) `/branch` (alias `/rewind`) picks an earlier user message; `/tree` navigates the entry tree; `/fork [pane|window|tab]` forks, optionally into a new multiplexer pane or window. packages/coding-agent/src/slash-commands/builtin-session.ts:797
- [x] SESS-177 (P2) `/move <path>` (alias `/cd`) aborts a running turn, relocates the session file and artifacts to the new directory, tells the model, prints `Moved to <cwd>.` packages/coding-agent/src/slash-commands/builtin-lifecycle.ts:895
- [x] SESS-178 (P2) `/pin [id]` and `/unpin [id]` keep sessions at the top of the resume list (`Session pinned to the top of the resume list.`, `Session unpinned.`, `Session is not pinned.`). packages/coding-agent/src/slash-commands/builtin-lifecycle.ts:740

### Session worktrees (`/wt`, `omp worktree`)

- [x] SESS-179 (P2) `/wt [branch]` (default `wt/YYYYMMDD-HHMMSS`) creates a linked worktree with uncommitted changes, moves the session there and prints `Moved to worktree <path> on branch <b> (…)`. packages/coding-agent/src/session/session-worktree.ts:51, packages/coding-agent/src/slash-commands/builtin-lifecycle.ts:933
- [x] SESS-180 (P2) `/wt` errors: `Not inside a git repository: …`, `Invalid branch name: …`, `Branch '<b>' already exists; pick another name.`, `Cannot create a worktree: <cwd> has no commits.`, prefixed `Worktree creation failed:`. packages/coding-agent/src/session/session-worktree.ts:161
- [x] SESS-181 (P2) `worktree.cleanSource` (off) runs `reset --hard` and `clean` in the source after carrying changes over. packages/coding-agent/src/session/session-worktree.ts:77
- [x] SESS-182 (P2) The post-checkout hook runs afterwards; failures are warnings `Worktree created, but …`, then skills and commands are rescanned. packages/coding-agent/src/session/session-worktree.ts:108
- [x] SESS-183 (P2) `worktree.onStart` `off|ask|create` (default off) starts fresh interactive sessions in a new worktree when the repo has a commit and is not already a managed worktree. packages/coding-agent/src/task/settings.ts:116, packages/coding-agent/src/session/session-worktree.ts:44
- [x] SESS-184 (P2) `worktree.onExit` `keep|ask|remove|force` (default keep): `remove` deletes clean unmoved worktrees and asks otherwise (`Remove worktree?`), `force` never asks; a worktree changed during shutdown is kept. packages/coding-agent/src/task/settings.ts:135, packages/coding-agent/src/session/session-worktree.ts:36, packages/coding-agent/src/session/session-worktree.ts:296
- [x] SESS-185 (P2) `omp worktree list` (alias `wt`, default action, `--json`) shows managed worktrees under `worktree.base` (default `~/.omp/wt`, env `OMP_WORKTREE_DIR`) tagged live or orphaned with a count line. packages/coding-agent/src/cli/worktree-cli.ts:109, packages/coding-agent/src/task/settings.ts:242
- [x] SESS-186 (P2) `omp worktree clear` removes orphaned ones (`--all` also live, `-n` dry run). packages/coding-agent/src/cli/worktree-cli.ts:132
- [x] SESS-187 (P3) `omp worktree add [-b|-B <branch>] [-d] [-q] <path> [commit]` mimics `git worktree add`, cloning the checkout copy-on-write when possible. packages/coding-agent/src/cli/worktree-cli.ts:34

### Maintenance (`omp gc`)

- [x] SESS-188 (P2) `omp gc` is a dry run unless `--apply`; flags `--blobs --archive --wal --stale --compress --strip` select actions, none selected uses `gc.*` (blobs, archive, wal on; stale, compress, strip off); `--json`, `--agent-dir`. packages/coding-agent/src/commands/gc.ts:14, packages/coding-agent/src/cli/gc-cli.ts:315
- [x] SESS-189 (P2) Only one gc runs: `<agent dir>/gc.lock` holds pid and time, a dead owner's lock is broken, else `GC already running: <path>`. packages/coding-agent/src/cli/gc-cli.ts:2416
- [x] SESS-190 (P2) Blob sweep deletes blobs older than 5 minutes that no transcript, archive, backup, registered or breadcrumbed session references, plus old staging files; a blob reused during the sweep is restored. packages/coding-agent/src/cli/gc-cli.ts:648, packages/coding-agent/src/cli/gc-cli.ts:602
- [x] SESS-191 (P2) Archive moves sessions older than 30 days (beyond newest 20 overall and 10 per directory, not active, not leased, no newer subagent) to `archive/sessions/<dir>/<file>.jsonl.gz` with artifacts, rolling back on failure. packages/coding-agent/src/cli/gc-cli.ts:1825, packages/coding-agent/src/cli/gc-cli.ts:1075
- [x] SESS-192 (P2) Archiving also removes the sessions' prompt-history and stats rows (rebuilding FTS) and old `.jsonl.*.tmp` staging files. packages/coding-agent/src/cli/gc-cli.ts:1123, packages/coding-agent/src/cli/gc-cli.ts:1698
- [x] SESS-193 (P2) WAL action runs `wal_checkpoint(TRUNCATE)` on history and model databases, failing if busy after 5 s. packages/coding-agent/src/cli/gc-cli.ts:2221
- [x] SESS-194 (P3) Stale sweep removes day-old dangling session markers and breadcrumbs, and debug reports and collab replicas beyond the newest 20 older than 30 days. packages/coding-agent/src/cli/gc-cli.ts:777
- [ ] SESS-195 (P3) Compress uses filesystem compression (APFS, NTFS only) on sessions idle 7 days; `gc.autoCompress` starts it in the background at most daily, logging to `gc-auto-compress.log`. packages/coding-agent/src/cli/gc-compress.ts:72, packages/coding-agent/src/cli/gc-auto-compress.ts:39
- [x] SESS-196 (P3) Strip removes signatures, encrypted reasoning and provider response caches from sessions idle 30 days, keeping the conversation replayable. packages/coding-agent/src/cli/gc-strip.ts:236

### Usage stats (`omp stats`)

- [x] SESS-197 (P2) `omp stats` syncs session files and serves a web dashboard at `http://127.0.0.1:3847` (`-p`, `--host`), opening a browser; ctrl+c stops it. packages/coding-agent/src/commands/stats.ts:10, packages/coding-agent/src/cli/stats-cli.ts:105
- [x] SESS-198 (P2) `-s/--summary` prints overall requests, errors, tokens, cache rate and savings, cost estimate, premium requests, AI credits, duration, TTFT, tokens/s, then per model and folder; `-j/--json` prints the dashboard JSON. packages/stats/src/index.ts:68
- [x] SESS-199 (P2) `/stats [--port p] [--host h]` launches the same dashboard from a session; `/trace` opens `#/traces?s=<session file>` (`No session file yet — send a message first.`). packages/coding-agent/src/slash-commands/builtin-session.ts:614, packages/coding-agent/src/slash-commands/builtin-collaboration.ts:230
- [x] SESS-200 (P2) Sync parses every transcript under the sessions tree (subagents and advisors too, not `local`, `node_modules` or compression scratch) incrementally from stored file offsets, into `stats.db` rows for assistant messages, user messages and tool calls. packages/stats/src/parser.ts:836, packages/stats/src/parser.ts:1064
- [x] SESS-201 (P2) Each row carries folder (decoded from the directory name), agent type (main, subagent, advisor by path), model, provider, usage, cost, duration, TTFT, stop reason and service tier. packages/stats/src/parser.ts:58, packages/stats/src/parser.ts:73
- [x] SESS-202 (P2) Turns copied by fork or `/tan` are not counted twice. packages/stats/src/parser.ts:680, packages/stats/src/parser.ts:734
- [x] SESS-203 (P2) Sync runs under a lock per database, so concurrent processes do not ingest twice. packages/stats/src/aggregator.ts:80
- [ ] SESS-204 (P2) Versioned rollup tables kept current by triggers and dirty buckets serve range queries. packages/stats/src/rollup.ts:60, packages/stats/src/rollup.ts:240
- [ ] SESS-205 (P2) JSON API: `/api/stats` plus `overview, model-dashboard, costs, frustration, tools, provider-windows, providers, recent, errors, models, folders, timeseries, gain, spotlight`, `/api/status`, `/api/request/<id>`, `/api/sync`, `/api/sessions`, `/api/session/trace|entry`, `/api/close`; ranges filter by time. packages/stats/src/server.ts:220, packages/stats/src/aggregator.ts:555
- [x] SESS-206 (P2) The dashboard serves at once while sync runs behind it: a directory watcher re-syncs changed files (800 ms debounce, 5 s maximum wait) and pushes status on `/api/events` (SSE, 15 s heartbeat). packages/stats/src/live.ts:40, packages/stats/src/server.ts:533
- [x] SESS-207 (P2) Requests with a Host other than loopback, the bind name or `OMP_STATS_ALLOWED_HOSTS` get 403; POST actions need header `X-Omp-Stats-Action: 1`. packages/stats/src/server.ts:447, packages/stats/src/server.ts:512, packages/stats/src/server.ts:264
- [x] SESS-208 (P2) A second start on the same port reuses a running dashboard of the same security version; a stale omp one is stopped; a foreign holder means an ephemeral port. packages/stats/src/port-conflict.ts:308, packages/stats/src/server.ts:690
- [ ] SESS-209 (P2) Dashboard pages: Overview, Requests, Errors, Models, Providers, Costs, Projects, Tools, Traces, Gain, Frustration, Spotlight. packages/stats/src/client/routes/index.ts:1
- [x] SESS-210 (P2) Session traces are built from transcript and subagents as timeline spans, with ETag caching; session list limit 100 with a text filter. packages/stats/src/trace.ts:903, packages/stats/src/trace.ts:1290
- [x] SESS-211 (P2) Provider views show subscription usage windows from the usage snapshots stored in agent.db. packages/stats/src/usage-windows.ts:72, packages/stats/src/usage-windows.ts:279
- [ ] SESS-212 (P3) The frustration page estimates and runs an LLM judge over user messages (cancellable), storing verdicts. packages/stats/src/frustration.ts:200, packages/stats/src/frustration.ts:233
- [ ] SESS-213 (P3) The gain page aggregates token savings per project. packages/stats/src/gain-aggregator.ts:263
- [ ] SESS-214 (P3) Spotlight analyses experiment sessions into its own tables in a worker, results cached 60 s. packages/stats/src/spotlight-aggregator.ts:1, packages/stats/src/server.ts:172
- [x] SESS-215 (P3) `omp stats --predictions` reports acceptance across logged prompt predictions. packages/coding-agent/src/commands/stats.ts:15

### Session totals, pins and family tree

- [x] SESS-216 (P1) Session totals (messages by role, tool calls, tokens, cost, premium requests) come from the entries and include subagent spend for the cost display and `session.maxCost`. packages/coding-agent/src/session/session-stats.ts:1, packages/coding-agent/src/session/session-spend.ts:1
- [x] SESS-217 (P2) Pinned ids live in `<agent dir>/session-pins.json` (JSON array, mode 0600, lock, atomic replace); unreadable means none. packages/coding-agent/src/session/session-pins.ts:9
- [x] SESS-218 (P2) The session picker groups forked sessions by shared entry ids into a conversation tree showing first prompt and newest reply per branch (240 chars). packages/coding-agent/src/session/conversation-tree.ts:5, packages/coding-agent/src/session/conversation-tree.ts:235
- [x] SESS-219 (P2) `session.warnCost` / `session.maxCost` (unset; `--max-cost`) warn, then stop sending model requests at the session-tree spend. packages/coding-agent/src/session/settings.ts:1934
- [x] SESS-220 (P2) `session.worktreeScope` `repo|directory` (default repo) decides whether sibling worktrees' sessions count as this folder. packages/coding-agent/src/session/settings.ts:47
- [x] SESS-221 (P2) `autoResume` (default false) reopens the newest session of the directory; an unrestorable model without fallback warns and starts fresh. packages/coding-agent/src/modes/settings.ts:36

### Transcript search and renderings

- [x] SESS-222 (P2) `transcripts.db` (WAL, FTS5) indexes user and assistant text of top-level sessions (`files`, `messages`, `meta.synced_at`) and powers searching sessions by content and filling counts and cwd in listings. packages/coding-agent/src/session/transcript-index.ts:34, packages/coding-agent/src/session/transcript-index.ts:400, packages/coding-agent/src/session/transcript-index.ts:443
- [ ] SESS-223 (P2) Sync is incremental (16 MiB steps), newest first, one process per store under `transcripts.db.sync` lock (others get `busy`), and runs on a worker or in the daemon, never the UI thread. packages/coding-agent/src/session/transcript-index.ts:67, packages/coding-agent/src/session/transcript-index.ts:220, packages/coding-agent/src/session/transcript-index-client.ts:36
- [x] SESS-224 (P2) Compact history rendering of a transcript (one line per tool call, primary argument clipped to 120 chars; expanded tool IO capped at 8 KiB / 80 lines, diffs 300) is what `history://` and advisors read. packages/coding-agent/src/session/session-history-format.ts:94

### Command-line session flags and resume picker

- [x] SESS-225 (P1) `--resume` without a value opens the session picker; with a value containing `/`, `\` or ending `.jsonl` it opens that file, else an id match; failure prints `Session "<arg>" not found.` and the hint to run `omp --resume` or `omp`. packages/coding-agent/src/main.ts:1042, packages/coding-agent/src/main.ts:1415
- [x] SESS-226 (P1) `--continue` with nothing to resume starts a plain new session. packages/coding-agent/src/main.ts:1447
- [x] SESS-227 (P1) Resuming a session of another existing project changes the process directory to it and reloads project resources; if that fails the launch directory is kept and reported. packages/coding-agent/src/main.ts:1135
- [x] SESS-228 (P1) The picker lists this folder's sessions, Tab switches to all projects (`Loading all projects…`, loaded once), keeping the selection when possible. packages/coding-agent/src/ui/overlays/pickers/session-selector.tsx:588
- [x] SESS-229 (P1) Typing filters sessions by fuzzy match on their metadata and by prompt history hits (from 2 characters, 150 ms debounce), pinned ones first. packages/coding-agent/src/ui/overlays/pickers/session-selector.tsx:115, packages/coding-agent/src/ui/overlays/pickers/session-selector.tsx:328
- [x] SESS-230 (P1) Backspace or Delete (`app.session.delete`) removes a session after a yes/no confirmation; Backspace or Ctrl+W/U edit a non-empty query instead. packages/coding-agent/src/ui/overlays/pickers/session-selector.tsx:673
- [x] SESS-231 (P2) `--no-session` runs in memory; with `--resume`, `--continue` or `--fork` it fails `--resume requires session persistence` (likewise the others). packages/coding-agent/src/main.ts:1343
- [x] SESS-232 (P2) `--session-dir <dir>` stores and searches sessions only there; a session started with it or `--session-id` never auto-resumes. packages/coding-agent/src/main.ts:1457
- [x] SESS-233 (P2) Resuming a session whose directory no longer exists moves it here (silently when it was filed under this folder or its removed worktree, else after asking; non-interactive: `Session "<arg>" belongs to a directory that no longer exists (<cwd>); run interactively to move it into the current project.`). packages/coding-agent/src/main.ts:1088
- [x] SESS-234 (P2) Session path arguments of other tools resolve the same way (`Session file not found: …`, `Session "<id>" not found.`, `No sessions found for <cwd>. Pass a session file or id.` when omitted). packages/coding-agent/src/cli/session-arg.ts:8
- [x] SESS-235 (P2) F2 renames the selected session in place; Alt+K pins, Alt+Shift+K unpins, Alt+E shows its fork tree; Up/Down, PageUp/Down, Home/End move. packages/coding-agent/src/ui/overlays/pickers/session-selector.tsx:681
- [x] SESS-236 (P2) Picker rows show why a session was forked (Rewind, Edit, Retry, Fork, Transfer, Collab, Task, Linked) and the folder. packages/coding-agent/src/ui/overlays/pickers/session-selector.tsx:170

### Usage database

- [x] SESS-237 (P2) `stats.db` (WAL, `synchronous=NORMAL`, busy timeout overridable by `OMP_STATS_BUSY_TIMEOUT_MS`) holds `messages` unique by (session_file, entry_id), `user_messages`, `tool_calls` unique by (session_file, tool_call_id), `file_offsets` with parser state, `frustration_verdicts`, `meta`. packages/stats/src/db.ts:240, packages/stats/src/db.ts:199
- [x] SESS-238 (P2) Older stats databases are upgraded in place by adding columns and, where derived values changed, clearing offsets so the next sync re-reads; judge verdicts are never wiped. packages/stats/src/db.ts:481, packages/stats/src/db.ts:572
- [x] SESS-239 (P2) User messages are scored for length, words, yelling, profanity, anguish, negation, repetition and blame, and their prose hashed. packages/stats/src/db.ts:297, packages/stats/src/user-metrics.ts:1
- [x] SESS-240 (P2) Missing provider costs are filled from the catalogue; calls with no price are marked unpriced. packages/stats/src/db.ts:135, packages/stats/src/db.ts:265

## Gaps

- Read only in outline (names, DDL, a sample of lines): `session-anonymizer.ts` field rules, `session-dump-format.ts`, `session-history-format.ts`, `session-stats.ts`, `conversation-tree.ts`, `session-workspace.ts`, `gc-strip.ts`, `gc-compress.ts`, the session picker and `/tree` components (`ui/overlays/pickers`, `cli/session-picker.tsx`).
- `packages/stats`: only outlines of `parser.ts`, `server.ts`, `index.ts` and the main tables in `db.ts`. Rollup SQL, Spotlight, traces, frustration judge and the React client need their own pass before porting; their rows here are coarse.
- Not read: the export viewer sources (`template.js`, `packages/collab-web`), the auth credential tables inside `agent.db` (`pi-ai`), the daemon's lease and transcript modules, `btw-history.ts`.
- Upstream tests were mostly not read; no behaviour was run against the real upstream binary (`$S/bin/old`).
- Sister-port files under Reuse were matched by name and header comment, not read through.
