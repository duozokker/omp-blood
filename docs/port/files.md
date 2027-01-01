# File tools

The model reads, searches and changes files with `read`, `write`, `edit`, `grep`, `glob`, `ast_grep` and `ast_edit`. One path syntax serves all of them: a path, a web address or an internal address (`scheme://…`), optionally followed by a selector such as `:10-20` or `:raw`. `read` turns text, folders, images, PDF, Office files, notebooks, archives and SQLite into text; what it shows is recorded as a snapshot with a tag, and `edit` checks the model's change against that snapshot before it writes. Long output is cut and the whole text goes to a numbered file that the model opens as `local://<N>.log`. A shared file-system layer (walking, ignore rules, search, address provider) sits below the tools and the built-in shell, and approval rules sit in front of both.

A port must first get right: the selector grammar and the order in which a literal file name wins over it; the exact line format with line numbers and tags, because `edit` parses what `read` printed; the default edit mode `sloppy` with its matching rules and refusals; atomic writes that keep line endings, BOM, mode and symbolic links; the cut limits and notices.

Short names below: "sister port" is hermes-agent-blood, "Blood" is the pinned Blood source.

## Contracts

### Tool parameters

| Tool | Parameters |
|---|---|
| `read` | `path` |
| `write` | `path`, `content` |
| `grep` | `pattern`, `path?`, `case?`, `gitignore?`, `skip?` |
| `glob` | `path?`, `hidden?`, `gitignore?`, `limit?` |
| `ast_grep` | `pat`, `lang?`, `path?`, `skip?` |
| `ast_edit` | `ops: [{pat, out}]`, `paths` |
| `edit`, modes `sloppy` (default), `hashline`, `apply_patch`, `magic` | `input`: one text in the format of the mode |
| `edit`, mode `replace` | `path`, `old_string`, `new_string`, `replace_all?` |
| `edit`, mode `patch` | `path`, `edits: [{op?, rename?, diff?}]` |

### Formats

- Hashline header: `[path#TAG]`. TAG is 4 upper-case hex digits: the low 16 bits of xxh32 over the text with trailing spaces, tabs and CR removed from every line.
- Selectors: `:N`, `:N-`, `:N-M`, `:N+K`, `:N..M`, `:-N`, comma lists, `:raw`, `:conflicts`, `:img`.
- Spill files: `<session file without .jsonl>/local/<N>.log`, numbers from 0, claimed exclusively, never overwritten; address `local://<N>.log`.
- Stored images: `<blobs folder>/<sha256>`, referenced in the session file as `blob:sha256:<64 lower-case hex digits>`; an optional twin with extension lies beside it.
- Scheme description: backing (`file`, `virtual`, `remote`, `device`), selectors (`lines`, `none`, `opaque`), `immutable`, `unbounded`, `linkable`, read tier, write rule (`file` or `handler`; payload `text` or `verbatim`; scope `sandbox`, `workspace` or `coordination`; tier).
- Schemes: `agent`, `attachment`, `cfg`, `conflict`, `git`, `help`, `history`, `issue`, `local`, `mcp`, `memory`, `mr`, `omp`, `pr`, `proc`, `rule`, `security`, `session`, `skill`, `ssh`, `vault`.
- Result details for front ends: `packages/coding-agent/src/tools/details/{read,write,edit,grep,glob,ast-grep,ast-edit,fetch}.ts`.
- Image address index: `urls-index-<destination>-<project hash>.json`, `{version: 2, entries, counters, recentFetches}`; savings: `image-savings-<project hash>.jsonl`.

### Settings with defaults

| Key | Default |
|---|---|
| `edit.mode` | `sloppy` |
| `edit.fuzzyMatch` / `edit.fuzzyThreshold` | true / 0.95 |
| `edit.enforceSeenLines` | true |
| `edit.autoRepair.enabled`, `edit.blackbox.enabled` | false |
| `readLineNumbers` | false |
| `grep.enabled`, `glob.enabled`, `astEdit.enabled`, `fetch.enabled` | true |
| `astGrep.enabled`, `vault.enabled`, `security.enabled`, `github.enabled`, `gitlab.enabled` | false |
| `grep.contextBefore` / `grep.contextAfter` | 0 / 0 |
| `toolInterceptor.enabled` | false |
| `images.questionTimeoutMs` | 300000 |
| `images.urls.enabled` | false |
| `images.urls.backends` | `provider-files`, `tailscale`, `cloudflared`, `litterbox` |
| `images.urls.ttlHours`, `.bindHost`, `.sshRemotePort` | 72, `127.0.0.1`, 8787 |
| `read.defaultLimit` | 300 |
| `read.renderMarkdown`, `read.toolResultPreview`, `read.summarize.prose` | false |
| `read.summarize.enabled` | true |
| `read.summarize.minTotalLines`, `.minBodyLines`, `.minCommentLines` | 100, 4, 6 |
| `read.summarize.unfoldUntil`, `.unfoldLimit` | 50, 100 |
| `tools.artifactSpillThreshold`, `.artifactHeadBytes`, `.artifactTailBytes` (KB) | 50, 20, 20 |
| `tools.artifactTailLines`, `tools.outputMaxColumns` | 500, 768 |
| `tools.artifactMaxBytes` (MB) | 16 |
| `tools.approvalMode`, `tools.approvalKeys` | `yolo`, `default` |
| `tools.approval`, `tools.restrictedFolders` | empty |
| `archive.enabled` | true |

Source: `packages/coding-agent/src/tools/settings.ts:151` to `:539` and `packages/coding-agent/src/edit/settings.ts`.

## Reuse

### Blood packages

| Need | Package | What is missing for this area |
|---|---|---|
| Walking, globs, ignore files | `pkg/walk` (`walk`, `glob`, `ignore`, `par_walk`) | upstream's own glob dialect, listing cache, network mounts |
| Content search | `pkg/regex` (`regex.blood`, `pcre.blood`) | lookaround and backreferences only in the PCRE engine; it has a step budget |
| Fuzzy names | `pkg/fuzzy` | scoring differs from upstream |
| Diffs, patches | `pkg/diff` (`patch`, `render`, `edit_match`, `merge3`, `jsdiff`) | upstream's preview format |
| Syntax trees | `pkg/tree_sitter` | grammars must be converted to `.bstb` first; only the JavaScript outside scanner exists |
| Colouring | `pkg/syntax` | 13 languages |
| SQLite | `pkg/sql/sqlite`, `pkg/bsqlite` | |
| PDF text | `pkg/pdf` | embedded, Type0 and ToUnicode fonts, LZW and encrypted files fail with `Unsupported`; no page images |
| Office, EPUB, zip | `pkg/zip`, `pkg/xml`, `pkg/html` | the converters themselves |
| Archives | `pkg/tar`, `std.compress` (gzip, zstd), `pkg/xz`, `pkg/brotli` | |
| Images | `pkg/image` (`probe`, `resize`, PNG, JPEG, WebP, GIF, TIFF) | WebP is written lossless only |
| File watching | `pkg/watch` | |
| Text forms | `std.enc`, `std.url`, `std.mime`, `std.json`, `pkg/yaml`, `pkg/md` | |
| Hashes | `pkg/lz4/xxh32.blood` (edit tags), `std.hash` | |

### Sister port packages

| File | Covers |
|---|---|
| `tools/files.blood`, `tools/tracking.blood` | writes with approval, one writer per file, re-check before writing |
| `tools/read.blood`, `tools/spans.blood`, `tools/encoding.blood`, `tools/binary.blood` | text reading, ranges, encodings, binary check |
| `tools/search.blood` | file and content search with limits |
| `tools/fuzzy.blood`, `tools/normalize.blood`, `tools/diff.blood` | tolerant matching with original offsets, diffs |
| `tools/v4a.blood` | the `apply_patch` format |
| `tools/documents.blood`, `tools/archives.blood` | Office text, kept originals |
| `tools/budget.blood`, `plugins/output_spill.blood` | cutting and spilling long output |
| `tools/guards.blood`, `tools/preview.blood`, `safety/file_rules.blood`, `safety/approvals.blood`, `safety/gate.blood` | protected paths, approval, preview |
| `safety/redact_output.blood` | secrets in output |
| `terminal/ssh.blood` | shared `ssh` connection |
| `mcp/result.blood` | resource contents to text |
| `git/run.blood` | git without foreign hooks or filters |
| `web/extract.blood`, `net/client.blood` | page fetching |

## Assets

Copy verbatim. Sizes in bytes.

| Path | Size |
|---|---|
| `crates/edit/prompts/`: `sloppy.md`, `hashline.md`, `patch.md`, `apply_patch.md`, `replace.md` | 1456, 1961, 3219, 2473, 1136 |
| `crates/edit/grammars/`: `sloppy.lark`, `hashline.lark`, `apply_patch.lark` | 1068, 674, 578 |
| `crates/edit/tests/fixtures/`: `apply_patch`, `hashline`, `notebooks`, `patch`, `replace`, `sloppy` (test data) | 12025, 172461, 1479, 49918, 4161, 43292 |
| `packages/coding-agent/src/edit/`: `hashline-compact.md`, `auto-repair.md`, `magic-apply.md`, `magic-apply-system.md`, `magic-apply-feedback.md` | 1688, 903, 288, 685, 764 |
| `packages/coding-agent/src/prompts/tools/`: `read.md`, `read-sources.md`, `write.md`, `grep.md`, `glob.md`, `ast-grep.md`, `ast-edit.md`, `magic-edit.md` | 1883, 2020, 409, 664, 883, 1488, 1124, 459 |
| same folder: `approve.md`, `approval-folder.md`, `root-search-refused.md`, `rewrite.md`, `image-question-system.md`, `pdf-text-incomplete.md` | 282, 156, 453, 673, 654, 192 |
| same folder: `agent-url-progress.md`, `agent-url-superseded.md`, `cfg-approval-timeout.md`, `cfg-entry-configured.md`, `cfg-env-shadowed.md`, `cfg-write-result.md`, `archive.md` | 731, 246, 213, 233, 267, 2259, 9752 |
| `packages/coding-agent/src/prompts/internal-urls/*.md` (23 files) | 6088 together |
| `packages/coding-agent/src/archive/`: `prelude.js`, `prelude.py` (for the outside interpreters) | 2073, 6082 |
| `packages/coding-agent/src/markit/NOTICE` (keep with the converters) | 1653 |
| `crates/ast/src/language/wasm_grammars.rs` (table of loadable grammars with sha256 and size) | 8819 |
| `packages/coding-agent/src/blob-broker/destinations.ts:77` (table of image destinations) | 59 entries |

## Rows

### read: tool shape and approval

- [x] FILE-001 (P1) The `read` tool takes exactly one parameter `path` (string, described "Local path, internal URI, or URL; selectors inline."); label `Read`, load mode `essential`, strict schema. packages/coding-agent/src/tools/read.ts:1015
- [x] FILE-002 (P1) The tool description is `prompts/tools/read.md` rendered with `IS_HL_MODE` (hashline display on) and `HAS_LINE_NUMBERS`, so the `:raw` line and the "Selected file: `[foo.ts#1A2B]`" bullet change with the edit mode. packages/coding-agent/src/tools/read.ts:1669
- [x] FILE-003 (P1) Approval tier of a read is `read`; an internal URL uses the tier of its scheme; a PDF page image path (`x.pdf:page3.png`) without a selector is `exec`. packages/coding-agent/src/tools/read.ts:1595
- [x] FILE-004 (P1) The approval prompt shows `Path: <path>` cut for the prompt, or `Path: (missing)` when `path` is empty. packages/coding-agent/src/tools/read.ts:1639
- [x] FILE-005 (P2) Remembered approvals for a read are keyed by its folder (file or missing selector stripped); public http(s) URLs are never remembered; a PDF page image keeps its own key. packages/coding-agent/src/tools/read.ts:1615
- [ ] FILE-006 (P2) A read waits for earlier calls of the same batch that touch the same file (a read after a write in one turn sees the write); a single web URL waits for nothing; a `;` list waits for everything. packages/coding-agent/src/tools/read.ts:1648
- [ ] FILE-007 (P2) `help://read/sources` returns `read-sources.md` (binary-view lines only when `disassembler.backend` is set) and `help://read/urls` returns one `- ` line per registered URL scheme. packages/coding-agent/src/tools/read-doc-topics.ts:7

### read: foreign range arguments

- [x] FILE-008 (P1) Other harnesses' arguments (`offset`, `limit`, `start_line`, `end_line`, `startLine`, `endLine`, `from`, `to`, `lines`, `line_range`, `lineRange`, `view_range`, `viewRange`, `range`, `raw`) are folded into the path selector instead of failing: `{path:"a.ts",offset:10,limit:5}` reads `a.ts:10-14`. packages/coding-agent/src/tools/read.ts:1020
- [x] FILE-009 (P1) Ambiguous or invalid range arguments fail with "read takes no `offset`, `limit` argument. Put the line range in path instead: a.ts:A-B" (all sent names, a usable example). packages/coding-agent/src/tools/read.ts:1235
- [x] FILE-010 (P2) Integers may arrive as numeric strings; `end_line: -1` or null means to the end; end before start, 0 and other negatives are refused. packages/coding-agent/src/tools/read.ts:1051
- [x] FILE-011 (P2) Range values may be a string (`"20-24"`, `"L20-L24"`, `"20..24"`, `"20+5"`, `"-20"`, `"5-10,20-30"`, spaces allowed), a `[a,b]` or `[a]` array, or an object with start/end/from/to/offset/limit names. packages/coding-agent/src/tools/read.ts:1069
- [x] FILE-012 (P2) A negative `offset` without `limit` is a tail read of that many lines; `limit` alone reads from line 1. packages/coding-agent/src/tools/read.ts:1110
- [x] FILE-013 (P2) Several range arguments must agree after normalizing, and an existing path selector must name the same range; otherwise the refusal above is raised. packages/coding-agent/src/tools/read.ts:1200
- [x] FILE-014 (P2) `raw: true` or `"true"` adds `:raw`; any other value fails with "read takes no `raw` argument. Put `:raw` in path instead: <path>:raw". packages/coding-agent/src/tools/read.ts:1144
- [ ] FILE-015 (P2) A `;` list, a scheme without line selectors, `:conflicts` and `:img` refuse added ranges; a `?q=` question stays behind the new selector; a bare web host gets a trailing `/` before the selector. packages/coding-agent/src/tools/read.ts:1249

### read: selector grammar

- [x] FILE-016 (P1) `:N` one line, `:N-` from N to the end, `:N-M` inclusive, `:N+K` K lines from N, `:N..M` same as `N-M`; an `L` before numbers is accepted; matching ignores case. packages/utils/src/read-selector.ts:12
- [x] FILE-017 (P1) `:-N` reads the last N lines (a trailing newline does not count as a line); `:-0` fails with "Tail selector -0 is invalid; use :-N with N >= 1 to read the last N lines.". packages/coding-agent/src/tools/path-utils.ts:191
- [x] FILE-018 (P1) Commas join ranges and single lines (`:5-16,960-973`, `:19,59`, `:1-5,-10`); overlapping and adjacent ranges are sorted and merged. packages/coding-agent/src/tools/line-ranges.ts:35
- [x] FILE-019 (P1) `:raw`, `:conflicts`, `:img` are keywords; `raw` combines with a range on either side (`:raw:2-4`, `:2-4:raw`). packages/coding-agent/src/tools/read-selector.ts:43
- [x] FILE-020 (P1) Errors: "Line selector 0 is invalid; lines are 1-indexed. Use :1.", "Invalid range 5+0: count must be >= 1.", "Invalid range 10-5: end must be >= start.". packages/coding-agent/src/tools/line-ranges.ts:13
- [x] FILE-021 (P1) Two selector-like chunks that cannot combine fail with "Invalid selector ':<sel>'. Use :N, :N-M, :N+K, :N- (open-ended), :-N (last N lines), a comma-separated list of ranges, :raw, :img for SVG rendering, or a range combined with raw (e.g. :raw:50-100).". packages/coding-agent/src/tools/read-selector.ts:93
- [x] FILE-022 (P1) A file whose real name ends like a selector (`a:12`) wins over the selector: the literal path is probed first (`lstat`; ENOENT, ENOTDIR and ENAMETOOLONG mean missing). packages/coding-agent/src/tools/path-utils.ts:271
- [x] FILE-023 (P2) List chunks joined by colons are folded: `f:10:20` becomes range 10-20 only inside a list, `f:1-5,:9-12` drops the repeated colon, and `raw` on each chunk (`:raw:1-5,raw:9-12`) is hoisted to one `:raw`. packages/utils/src/read-selector.ts:49
- [x] FILE-024 (P2) When the folded path does not exist but the unfolded one does, the unfolded split is used. packages/coding-agent/src/tools/path-utils.ts:279
- [x] FILE-025 (P2) `f:12:40` on an existing `f` fails with "Invalid line selector ':12:40'. Use :12 for a single line or :12-40 for a range." (range hint only when the second number is larger). packages/coding-agent/src/tools/read.ts:3121
- [x] FILE-026 (P2) Internal URLs peel selectors only when the scheme declares `selectors: lines`; a scheme with a port authority and no path (`ssh://host:22`) keeps the colon as port. packages/utils/src/read-selector.ts:107
- [ ] FILE-027 (P2) An unknown selector on an internal URL fails with "Invalid selector ':<sel>' on '<url>'. Use :N, …". packages/coding-agent/src/tools/read.ts:2773

### read: path resolution

- [x] FILE-028 (P1) Relative paths resolve against the session working directory; `~`, `~/`, `file://` URLs, a leading `@` before an absolute/home/URL path and a stray leading `:` before a path are expanded. packages/coding-agent/src/tools/path-utils.ts:118
- [x] FILE-029 (P1) `/` alone (or only slashes) means the workspace root for file tools, not the filesystem root. packages/coding-agent/src/tools/path-utils.ts:353
- [x] FILE-030 (P1) Unicode spaces in a path are normalized to a plain space. packages/coding-agent/src/tools/path-utils.ts:42
- [x] FILE-031 (P1) A missing path is searched as a unique suffix in the workspace (`**/<path>`, hidden files included, 5 s limit); exactly one hit is read and the text starts with "[Path 'x' not found; resolved to 'y' via suffix match]". packages/coding-agent/src/tools/path-utils.ts:1369, packages/coding-agent/src/tools/read-format.ts:781
- [x] FILE-032 (P1) A path that is found nowhere fails with "Path '<path>' not found" (plus a recovery hint when the name comes from a compacted conversation). packages/coding-agent/src/tools/read.ts:3141 Tests — `FILE-032 only visible calls in the snapcompact span offer a missing path`, `binary files, wide lines, missing files and files found by their end`.
- [x] FILE-033 (P1) Devices, FIFOs and sockets fail with "Cannot read '<path>': it is a FIFO, not a regular file or directory." (kinds: character device, block device, FIFO, socket, special file). packages/coding-agent/src/tools/read.ts:3147
- [x] FILE-034 (P2) When a path does not exist the variants are tried in order: shell-escaped characters unescaped, narrow no-break space before AM/PM (macOS screenshots), NFD form, curly apostrophe, NFD plus curly. packages/coding-agent/src/tools/path-utils.ts:1321
- [x] FILE-035 (P2) With `:raw` the suffix-match line is not put into the text, only into details. packages/coding-agent/src/tools/read-format.ts:65
- [ ] FILE-036 (P2) A path in the working directory whose file name equals the approved plan's file name reads the plan file. packages/coding-agent/src/tools/read.ts:1703
- [ ] FILE-037 (P2) Paths below the remote mount folder never use suffix search. packages/coding-agent/src/tools/read-path-resolution.ts:8
- [x] FILE-038 (P2) Output shows paths relative to the working directory with `/`, absolute when outside, `.` for the directory itself. packages/coding-agent/src/tools/path-utils.ts:528
- [ ] FILE-039 (P3) On Windows `/c/x`, `/mnt/c/x` map to `C:\x`; in WSL `C:\x` maps to `/mnt/c/x`; MSYS `/tmp` is mapped. packages/coding-agent/src/tools/path-utils.ts:175

### read: several paths in one call

- [x] FILE-040 (P1) `a.ts;b.ts` (also comma lists when at least one part exists, blank-separated lists when all exist) reads every part; the text starts with "Note: interpreted as 2 paths: a.ts, b.ts" and parts are separated by a blank line. packages/coding-agent/src/tools/read.ts:1738, packages/coding-agent/src/tools/path-utils.ts:825
- [x] FILE-041 (P1) A part that fails becomes "[Could not read <part>: <message>]" and the others are still returned. packages/coding-agent/src/tools/read.ts:1778
- [x] FILE-042 (P2) An existing literal path containing the delimiter is never split; quotes around the whole entry are stripped. packages/coding-agent/src/tools/path-utils.ts:751
- [x] FILE-043 (P2) URL and file parts mix with `;` only when every non-URL part exists; paths with a `?query` split only at `;` outside quotes and brackets. packages/coding-agent/src/tools/path-utils.ts:842, packages/coding-agent/src/tools/read.ts:1381
- [x] FILE-044 (P2) Images and other non-text parts keep their place between the text parts. packages/coding-agent/src/tools/read.ts:1421
- [x] FILE-045 (P3) Blank-separated entries with a bare glob inside a word are not split. packages/coding-agent/src/tools/path-utils.ts:688

### read: text output and limits

- [x] FILE-046 (P1) A bare read returns at most `read.defaultLimit` lines (default 300, clamped 1..3000) and ends with "[N more lines in file. Use :301- to continue]". packages/coding-agent/src/tools/read.ts:1692, packages/coding-agent/src/tools/read.ts:3892
- [x] FILE-047 (P1) A single range shows 1 line before (when it starts after line 1) and 3 lines after; `:raw` shows exactly the asked lines. packages/coding-agent/src/tools/read-format.ts:359
- [x] FILE-048 (P1) An open range or bare read never returns more than 3000 lines. packages/coding-agent/src/tools/streaming-output.ts:13
- [x] FILE-049 (P1) The byte budget is max(50 KiB, lines*512) capped by the artifact threshold (default 50 KB) minus room for line prefixes (at most half the threshold). packages/coding-agent/src/tools/read.ts:3567
- [x] FILE-050 (P1) Lines wider than `tools.outputMaxColumns` (default 768) are cut and end in `…`, and the result notes "Some lines truncated to 768 chars. Use :raw:12-12 to read line 12 whole; cut lines run to line 40, each read the same way". packages/coding-agent/src/tools/read.ts:4040, packages/coding-agent/src/tools/output-meta-format.ts:249
- [x] FILE-051 (P1) A start line past the end returns "Line 900 is beyond end of file (120 lines total). Use :1- to read from the start, or :120 to read the last line."; an empty file says "The file is empty.". packages/coding-agent/src/tools/read.ts:3654
- [x] FILE-052 (P1) Truncated results end with a bracket notice such as "[Showing lines 1-300 of 900 (50KB limit). Use :301- to continue]". packages/coding-agent/src/tools/output-meta-format.ts:187
- [x] FILE-053 (P1) With line prefixes on, a cut block shows its opening or closing line as well (tree-sitter block boundaries, else a bracket scanner that skips strings and comments), gaps are shown as `…`. packages/coding-agent/src/utils/block-context.ts:313
- [x] FILE-054 (P1) In hashline mode the text starts with the header `[path#TAG]` (4 upper-case hex digits); files outside the working directory use the `~`-shortened absolute path. packages/coding-agent/src/tools/read-format.ts:80
- [x] FILE-055 (P1) A file with a NUL byte or invalid UTF-8 in its first 8192 bytes returns "[Cannot read binary file '<path>' (12KB); not valid UTF-8 text. Use ':raw' to read bytes verbatim.]". packages/coding-agent/src/tools/read.ts:3400, packages/utils/src/binary.ts:33
- [x] FILE-056 (P2) A first line larger than the budget shows a byte-cut preview with "Showing line 1 (partial, 50KB of 2MB) of 1"; in hashline mode "[Line 1 is 2MB, exceeds 50KB limit. Hashline output requires full lines; cannot emit an editable numbered preview for a truncated line.]". packages/coding-agent/src/tools/read.ts:3815
- [x] FILE-057 (P2) When the one context line before a range eats the budget, the read retries without it; if the asked line still does not fit the note is "[Line N is X and could not fit after preceding context in the Y read budget. Use :raw:N-N to read that line without context …]". packages/coding-agent/src/tools/read.ts:3619, packages/coding-agent/src/tools/read.ts:377
- [ ] FILE-058 (P2) Files over 4 MiB are streamed and not scanned to the end: "[More lines in file (12MB total; not scanned to EOF). Use :301- to continue]". packages/coding-agent/src/tools/read.ts:3851
- [x] FILE-059 (P2) Several ranges are joined by a line `…`; a range past the end gives "[Range 900-950 is beyond end of file (120 lines total); skipped]"; when all are past the end only the notices are returned. packages/coding-agent/src/tools/read.ts:2436
- [x] FILE-060 (P2) A listed range cut by the budget or 3000-line limit gives "[Range 1-9000 stopped before line 3001 at the 3000-line limit (9000 lines total). Use :3001-9000 to continue]". packages/coding-agent/src/tools/read.ts:2459
- [x] FILE-061 (P2) Line prefixes: hashline mode `N:text`, `readLineNumbers` mode `N|text`, otherwise none. packages/coding-agent/src/tools/read-format.ts:148
- [x] FILE-062 (P2) `:raw` returns the bytes of the file: CRLF and BOM kept, trailing newline kept when the window ends at a terminated line, notes go to details only. packages/coding-agent/src/tools/read.ts:3695, packages/coding-agent/src/tools/read-format.ts:45
- [x] FILE-063 (P2) The third identical read of a path in one conversation appends "[You have received this identical output 3 times. Re-reading '<path>' will not change it — use a narrower selector (path:A-B), or proceed with the edit.]". packages/coding-agent/src/tools/read.ts:1505
- [x] FILE-064 (P2) When the client offers a readTextFile bridge (ACP) that shares the filesystem, text comes from the editor buffer instead of the disk; an error falls back to disk. packages/coding-agent/src/tools/read-summary.ts:32
- [x] FILE-065 (P2) Details carry `resolvedPath`, `totalLines`, `truncation`, `displayContent {text,startLine,lineNumbers}`, `rowPrefixes`, `raw`, `fileSize`, `contentType`, `suffixResolution`, `notes`, `conflictCount`, `summary`. packages/coding-agent/src/tools/details/read.ts
- [ ] FILE-066 (P2) `read.renderMarkdown` (default false) sets `contentType: text/markdown` for Markdown files and converted documents. packages/coding-agent/src/tools/read-format.ts:797

### read: structural summary

- [x] FILE-067 (P1) A bare read of a code file of at least `read.summarize.minTotalLines` (100) lines returns declarations with bodies elided when `read.summarize.enabled` (true) and the parser supports the language. packages/coding-agent/src/tools/read-summary.ts:42
- [x] FILE-068 (P1) The summary ends with "[…480ln elided; re-read needed ranges with <path>:20-95]", or ", e.g. <path>:20-95,120-180" when more than two ranges are elided. packages/coding-agent/src/tools/read-format.ts:330
- [x] FILE-069 (P2) Bodies shorter than `minBodyLines` (4) and comments shorter than `minCommentLines` (6) stay; spans unfold breadth-first until `unfoldUntil` (50) visible lines, never above `unfoldLimit` (100). packages/coding-agent/src/tools/settings.ts:353
- [ ] FILE-070 (P2) Markdown and `.txt` are summarized only with `read.summarize.prose` (default false). packages/coding-agent/src/tools/read.ts:3433
- [ ] FILE-071 (P2) No summary above 2 MiB or 20,000 lines; the result of the last 48 parses is reused by path and content hash. packages/coding-agent/src/tools/read-summary.ts:23
- [x] FILE-072 (P2) A parse failure silently gives the plain read. packages/coding-agent/src/tools/read-summary.ts:78

### read: directories

- [x] FILE-073 (P1) A directory read lists two levels: `.` first, then `  - name/ 3h` and `  - file.ts 1.2KB 5m` (relative age), newest first, hidden and ignored files included. packages/coding-agent/src/tools/read.ts:4210, packages/coding-agent/src/workspace-tree.ts:304
- [x] FILE-074 (P1) The root listing is complete; each child directory shows at most 12 entries: the 11 newest, `- … N more`, then the oldest. packages/coding-agent/src/workspace-tree.ts:248, packages/coding-agent/src/workspace-tree.ts:320
- [x] FILE-075 (P1) An empty directory returns "(empty directory)"; failures "Cannot read directory: <message>". packages/coding-agent/src/tools/read.ts:4229 Tests — `reads answers like upstream`.
- [x] FILE-076 (P2) `:N-M` and `:-N` page the listing: "[N more lines in listing. Use :M- to continue]", past the end "Line N is beyond end of listing (M lines total). …"; several ranges fail with "Multi-range line selectors are not supported for directory listings.". packages/coding-agent/src/tools/read.ts:4246, packages/coding-agent/src/tools/read.ts:3158
- [ ] FILE-077 (P3) Unreadable child directories show ` [unreadable: <reason>]`; sockets, FIFOs and devices show their kind (`socket`, `fifo`, `char-device`, `block-device`) in place of the size. packages/coding-agent/src/workspace-tree.ts:304, packages/coding-agent/src/workspace-tree.ts:378

### read: images

- [x] FILE-078 (P1) Reading a raster image returns text `Read image file [image/png]` (plus a dimension note when resized) and the image block; the type is recognised by magic bytes, whatever the extension. packages/coding-agent/src/tools/read.ts:2226, packages/coding-agent/src/utils/image-loading.ts:233
- [x] FILE-079 (P1) An image file above 20 MiB fails with `Image file too large: <size> exceeds <limit> limit.` packages/coding-agent/src/tools/read.ts:2228, packages/coding-agent/src/utils/image-input.ts:5
- [x] FILE-080 (P1) A model without image input gets a text block `Image metadata:` with `- MIME:`, `- Bytes:`, `- Dimensions:`, `- Channels:`, `- Alpha:` and the hint to read `<path>?q=<question>`; the hint is left out when `images.questionRouting` is `active`. packages/coding-agent/src/tools/read.ts:2202
- [x] FILE-081 (P1) Images are shrunk to at most 1568x1568 and 500 KiB (JPEG quality 80, smallest side not below 200) and left untouched when already inside the box and at most a quarter of the byte limit; `images.noAutoResize` turns this off. packages/coding-agent/src/utils/image-resize.ts:45, packages/coding-agent/src/utils/image-resize.ts:512
- [x] FILE-082 (P1) Undecodable image data fails with `<label> is not a decodable <mime> image: <reason>`, reasons include `truncated JPEG data: no EOI marker` and `declared <a> but contains <b>`. packages/coding-agent/src/utils/image-input.ts:58, packages/coding-agent/src/utils/image-input.ts:138 Tests — `images answers like upstream`.
- [ ] FILE-083 (P2) WebP is never sent when `OMP_NO_WEBP=1` or the provider is `ollama`, `ollama-cloud`, `llama.cpp`, `lm-studio` or `local-server`. packages/coding-agent/src/utils/image-resize.ts:403, packages/coding-agent/src/utils/image-input.ts:15
- [ ] FILE-084 (P2) `x.svg:img` (also `.svgz`) rasterizes with a longest edge of 2048; on other files the selector fails with `The ':img' selector only rasterizes .svg and .svgz files. Read a raster image such as PNG or JPEG without ':img'.`; a broken file says `Could not rasterize SVG: <reason>`. packages/coding-agent/src/tools/read.ts:2254, packages/coding-agent/src/utils/image-loading.ts:431
- [ ] FILE-085 (P2) HEIF/HEIC and other non-web formats are transcoded with ffmpeg; tiled HEIF with an older ffmpeg fails with `ffmpeg <v> cannot decode tiled HEIF images such as camera photos; ffmpeg 8.1 or newer can.` packages/coding-agent/src/utils/video.ts:527
- [x] FILE-086 (P2) `image.png?q=<question>` sends the image to a vision model and returns its text answer; on a non-image it fails with `The ?q= selector only supports images (raster files, .svg:img, file-backed image URLs, PDF page screenshots).` packages/coding-agent/src/tools/read.ts:936
- [ ] FILE-087 (P2) The model for an image question is, in order: the vision role, the default role, the active model, another model of the same provider, any image-capable model; `images.questionRouting: active` allows only the active model and names it in the error. packages/coding-agent/src/utils/image-question.ts:80, packages/coding-agent/src/utils/image-question.ts:93
- [ ] FILE-088 (P2) An image question times out after `images.questionTimeoutMs` (300000, 0 = never) with `<label> timed out after Ns. Increase images.questionTimeoutMs (currently <n>ms; 0 disables) or check the <provider> provider.` packages/coding-agent/src/utils/image-question.ts:258
- [ ] FILE-089 (P2) An empty answer is reported as `Vision model returned no text output.`; `images.blockImages` blocks questions; a missing key says `No API key available for <provider>/<model>. Configure credentials …`. packages/coding-agent/src/utils/image-question.ts:187, packages/coding-agent/src/utils/image-question.ts:208, packages/coding-agent/src/utils/image-question.ts:246

### read: audio and video

- [x] FILE-090 (P2) An audio file returns a details line `<path> (<duration>, <codec>, 44.1 kHz, stereo …)` and the clip as audio for models with native audio input; other models get `(active model does not support native audio input)`. packages/coding-agent/src/tools/read.ts:1825, packages/coding-agent/src/utils/audio.ts:158
- [x] FILE-091 (P2) `song.mp3:90-150` or `:1:30-2:30` reads a clip and says `Clip: <a> to <b>`; a clip that starts after the end fails with `The clip starts after '<name>' ends (<duration>).` packages/coding-agent/src/tools/read.ts:1825, packages/coding-agent/src/utils/audio.ts:365
- [ ] FILE-092 (P2) Audio is limited to 20 minutes and a 50 MiB data URL: `Audio '<name>' is <d>, exceeding the <max> limit. Read a shorter clip with …`; formats providers do not take are converted, `(converted to MP3)`. packages/coding-agent/src/utils/audio.ts:29, packages/coding-agent/src/utils/audio.ts:370, packages/coding-agent/src/utils/audio.ts:449
- [x] FILE-093 (P2) `:transcript` and `:<a>-<b>:transcript` return `Transcript of <file> by <provider/model>. Times are from the start of the file…`, or `The audio of <file> is silent, so there is nothing to transcribe.` packages/coding-agent/src/tools/read.ts:1889
- [x] FILE-094 (P2) A bad clip before `:transcript` fails with `Invalid clip ':<clip>' before ':transcript'. Use :<start>-<end>:transcript (e.g. :1:30-2:30:transcript), or :transcript for the whole recording.` packages/coding-agent/src/utils/video.ts:82
- [x] FILE-095 (P2) A video without selector returns the metadata block (`Video:`, `- Container:`, `- Duration:`, `- Resolution:`, `- FPS:`, `- Video codec:`, `- Audio codec:`, `- Size:`) and a preview grid of 6 thumbnails in 3 columns, 320 px wide each. packages/coding-agent/src/tools/read.ts:1934, packages/coding-agent/src/utils/video.ts:358, packages/coding-agent/src/utils/video.ts:559
- [x] FILE-096 (P2) `clip.mp4:412` extracts frame 412, `:1h5m42s`, `:90s` or `:01:23` a timestamp, `:90-150` a clip; a bare number is a frame, a number with unit a time. packages/coding-agent/src/utils/video.ts:62, packages/coding-agent/src/tools/read.ts:1952
- [x] FILE-097 (P2) An invalid video selector fails with `Invalid selector ':<sel>' on '<path>'. Use :<frame> (e.g. :412) or :<timestamp> …`; a frame past the end with `No frame at <where> — it may be past the end of the video.` packages/coding-agent/src/tools/read.ts:1952, packages/coding-agent/src/utils/video.ts:502
- [x] FILE-098 (P2) Without ffmpeg: `Audio and video need ffmpeg, which is not installed. Install `ffmpeg` with your package manager (it includes ffmpeg and ffprobe) and try again.` (brew on macOS, winget on Windows). packages/coding-agent/src/utils/video.ts:215

### read: JSON queries

- [x] FILE-099 (P1) `file.json?q=<jq filter>` runs a jq filter; it applies to `.json`, `.jsonl`, `.ndjson` names and to files whose content starts with `{` or `[`; `query` is an alias of `q`. packages/coding-agent/src/tools/read-json.ts:110
- [x] FILE-100 (P1) JSON query output is pretty-printed with 2 spaces, key order and number spelling kept; `compact=true` prints one line per value, `raw=true` prints strings without quotes. packages/coding-agent/src/tools/read-json.ts:172, packages/coding-agent/src/tools/read-json.ts:368
- [x] FILE-101 (P1) JSON results are paged by `offset` and `limit` (default 100, at most 1000) and end with `[N more items; append ?q=…&limit=…&offset=… to continue]`. packages/coding-agent/src/tools/read-json.ts:56, packages/coding-agent/src/tools/read-json.ts:140, packages/coding-agent/src/tools/read-json.ts:244
- [x] FILE-102 (P2) An offset past the end prints `[offset N is past the last result (M total)]`. packages/coding-agent/src/tools/read-json.ts:257
- [x] FILE-103 (P2) jq runs with a 30 second limit (`JSON query timed out after 30 seconds`); a failure prints `Failed to execute JSON query: <stderr>` with stderr cut to 512 bytes per line and 8 KiB in all. packages/coding-agent/src/tools/read-json.ts:59, packages/coding-agent/src/tools/read-json.ts:66, packages/coding-agent/src/tools/read-json.ts:328, packages/coding-agent/src/tools/read-json.ts:332
- [x] FILE-104 (P2) A successful query that wrote to stderr gets the extra line `[jq stderr: <text>]`. packages/coding-agent/src/tools/read-json.ts:343
- [x] FILE-105 (P2) Query output is captured up to 5 MiB; when the requested page lies behind that: `JSON query output before the requested page exceeds 5 MB; narrow the filter or stream large arrays with .[]`. packages/coding-agent/src/tools/read-json.ts:58, packages/coding-agent/src/tools/read-json.ts:383

### read: SQLite

- [x] FILE-106 (P1) A path to a SQLite database (`.sqlite`, `.sqlite3`, `.db`, `.db3`, or any file with the SQLite magic) lists the tables as `name (N rows)`, or `(no tables)`. packages/coding-agent/src/tools/sqlite-reader.ts:635
- [x] FILE-107 (P1) `db.sqlite:table` prints the CREATE statement, a blank line, `Sample rows:` and an ASCII table of 5 rows, with a hint to continue with `?limit=20&offset=5` when more exist. packages/coding-agent/src/tools/sqlite-reader.ts:386, packages/coding-agent/src/tools/sqlite-reader.ts:650
- [x] FILE-108 (P1) `db.sqlite:table:key` prints one row by primary key, else by ROWID; a miss says `No row found in table '<t>' for key '<k>'.` packages/coding-agent/src/tools/sqlite-reader.ts:448, packages/coding-agent/src/tools/read-sqlite.ts:107
- [x] FILE-109 (P1) `db.sqlite:table?limit=&offset=&order=col[:asc or desc]&where=` queries a table; `limit` defaults to 20 and is capped at 500. packages/coding-agent/src/tools/sqlite-reader.ts:13, packages/coding-agent/src/tools/sqlite-reader.ts:168
- [x] FILE-110 (P1) `db.sqlite?q=SELECT …` runs read-only SQL over the whole database, at most 1000 rows; it takes only `limit` and `offset` besides. packages/coding-agent/src/tools/sqlite-reader.ts:17, packages/coding-agent/src/tools/sqlite-reader.ts:523, packages/coding-agent/src/tools/sqlite-reader.ts:354
- [x] FILE-111 (P2) Row counts are probed only to 50,000 and shown as `50000+`, or as `~N` from `sqlite_stat1`. packages/coding-agent/src/tools/sqlite-reader.ts:399, packages/coding-agent/src/tools/sqlite-reader.ts:626
- [x] FILE-112 (P2) Result tables are at most 120 columns wide, columns 3 to 40; when the columns do not fit, rows are printed as vertical blocks `── Row 1 ──`. packages/coding-agent/src/tools/sqlite-reader.ts:18, packages/coding-agent/src/tools/sqlite-reader.ts:136
- [x] FILE-113 (P2) Cells show `NULL`, `<BLOB 12B>`, line breaks as `\n`; no rows is `(no rows)`, rows without named columns `(rows returned without named columns)`; large integers stay exact. packages/coding-agent/src/tools/sqlite-reader.ts:116, packages/coding-agent/src/tools/sqlite-reader.ts:132
- [x] FILE-114 (P2) Parameter errors: `SQLite limit must be a positive integer; got '<v>'` style text, `Unsupported SQLite query parameter '<k>'`, `SQLite query parameters require a table selector or q=SELECT...`, `SQLite row lookups cannot be combined with query parameters`, `SQLite query parameter 'q' cannot be empty`. packages/coding-agent/src/tools/sqlite-reader.ts:166, packages/coding-agent/src/tools/sqlite-reader.ts:357, packages/coding-agent/src/tools/sqlite-reader.ts:363, packages/coding-agent/src/tools/sqlite-reader.ts:373, packages/coding-agent/src/tools/sqlite-reader.ts:383
- [x] FILE-115 (P2) `where` with a comment or `;` fails with `SQLite 'where' clause must not contain comments or statement terminators; use '?q=SELECT ...' for raw SQL`; the words LIMIT, OFFSET, UNION, INTERSECT, EXCEPT, ATTACH, DETACH, PRAGMA are refused too. packages/coding-agent/src/tools/sqlite-reader.ts:262
- [x] FILE-116 (P2) Schema errors: `SQLite table '<t>' not found`, `SQLite order column '<c>' not found in table schema`, `SQLite order direction must be 'asc' or 'desc'; got '<d>'`. packages/coding-agent/src/tools/sqlite-reader.ts:177, packages/coding-agent/src/tools/sqlite-reader.ts:243
- [ ] FILE-117 (P2) Row-key access fails for composite keys (`has a composite primary key; use '?where=' instead`), tables WITHOUT ROWID (`does not expose ROWID; use '?where=' instead`) and tables that shadow all ROWID aliases. packages/coding-agent/src/tools/sqlite-reader.ts:195, packages/coding-agent/src/tools/sqlite-reader.ts:448
- [x] FILE-118 (P2) `?q=` with bound parameters fails with `SQLite raw queries do not support bound parameters`; `?q=` together with a table with `SQLite ?q= queries run against the whole database; drop ':<t>' from the path`. packages/coding-agent/src/tools/sqlite-reader.ts:348, packages/coding-agent/src/tools/sqlite-reader.ts:531

### read: archives

- [x] FILE-119 (P1) `archive.zip` lists its root, `archive.zip:dir` a folder and `archive.zip:dir/file.ts` a member; member text takes the same line selectors as a file. packages/coding-agent/src/tools/read-archive.ts:128
- [x] FILE-120 (P1) Listing rows are `name/` for folders and `name (size)` for files, sorted by name without case; an empty folder says `(empty archive directory)`. packages/utils/src/ar/open.ts:98, packages/utils/src/ar/reader.ts:121, packages/coding-agent/src/tools/read-archive.ts:146
- [x] FILE-121 (P1) Archive listings show at most 500 entries and end with `[N more entries in listing. Use :M- to continue]`; several ranges fail with `Multi-range line selectors are not supported for archive directory listings.` packages/coding-agent/src/tools/read-archive.ts:136, packages/coding-agent/src/tools/read-archive.ts:149
- [x] FILE-122 (P1) A missing member fails with `Path '<path>' not found inside archive`; a binary member returns `[Cannot read binary archive entry '<e>' (<size>)]`. packages/coding-agent/src/tools/read-archive.ts:128, packages/coding-agent/src/tools/read-archive.ts:227
- [x] FILE-123 (P1) Archive types by extension: zip family (zip jar war ear apk whl ipa xpi vsix nupkg cbz), tar, tar.gz/tgz, tar.bz2/tbz2/tbz, tar.xz/txz, tar.zst/tzst, asar; the longest extension wins. packages/utils/src/ar/registry.ts:33, packages/utils/src/ar/registry.ts:61
- [ ] FILE-124 (P2) Further readable archives: rar/cbr, 7z, iso, cab, cpio, rpm, ar/a/lib, deb, lzh/lha, arj, tar.Z, and single-file gz, bz2, xz, zst, Z, lzma (one member named after the file without its extension; a tar inside is opened as tar). packages/utils/src/ar/registry.ts:42, packages/utils/src/ar/registry.ts:106
- [ ] FILE-125 (P2) The archive format can be found from the content alone (magic bytes, and a ZIP end record behind a self-extracting stub). packages/utils/src/ar/registry.ts:205, packages/utils/src/ar/registry.ts:241
- [x] FILE-126 (P2) Members that are PDF, office documents, images or JSON are handled like the same file on disk; JSON queries on a folder fail with `JSON selectors require a text archive member, not a directory.` packages/coding-agent/src/tools/read-archive.ts:130, packages/coding-agent/src/tools/read-archive.ts:208
- [ ] FILE-127 (P2) Archive limits: 1,000,000 entries, 256 MiB in memory, 4 GiB unpacked stream, 64 MiB index, 64 MiB per member, 4096 bytes per path, 40 link steps; each has its own error text, e.g. `Archive is too large to read in memory (<a> > <b> limit)`. packages/utils/src/ar/limits.ts:28, packages/utils/src/ar/limits.ts:44
- [x] FILE-128 (P2) Links inside archives are followed; `..` in a path fails with `Archive path cannot contain '..'`, and a link that leaves the archive with `Archive symlink '<m>' cannot be materialized from target '<t>'`. packages/utils/src/ar/reader.ts:14, packages/utils/src/ar/reader.ts:76
- [ ] FILE-129 (P2) Encrypted and multi-volume archives fail by name, e.g. `Encrypted ZIP member '<m>' is not supported`, `Multi-volume ZIP archives are not supported`, `Encrypted RAR5 headers are not supported`; damaged members fail on CRC or SHA256. packages/utils/src/ar/zip.ts:142, packages/utils/src/ar/zip.ts:399, packages/utils/src/ar/rar.ts:339, packages/utils/src/ar/asar.ts:94
- [ ] FILE-130 (P3) Unsupported variants keep their texts: unknown ZIP method, LZH `-lh1-`, UDF-only ISO, High Sierra, RPM payload compressor or format, 7z property ids, GNU multi-volume tar. packages/utils/src/ar/zip.ts:361, packages/utils/src/ar/lzh.ts:420, packages/utils/src/ar/iso.ts:300, packages/utils/src/ar/rpm.ts:241, packages/utils/src/ar/tar.ts:673
- [x] FILE-131 (P3) ASAR archives with unpacked files read them from the `.unpacked` folder next to the archive and check their size and hash. packages/utils/src/ar/asar.ts:150, packages/utils/src/ar/asar.ts:154

### read: documents, notebooks, PDF pages and binaries

- [x] FILE-132 (P1) A `.pdf`, `.docx`, `.pptx`, `.xlsx` or `.epub` file is converted to Markdown and paged by lines; a failure returns `[Cannot read .docx file: <error>]`; `:raw` skips the conversion. packages/coding-agent/src/utils/markit.ts:22, packages/coding-agent/src/tools/read.ts:3360
- [x] FILE-133 (P1) A `.ipynb` file is shown as editable cell text; `:raw` shows the JSON. packages/coding-agent/src/tools/read.ts:3342
- [ ] FILE-134 (P2) DOCX goes through HTML to Markdown; pictures become `<!-- image: image_N -->`. packages/coding-agent/src/markit/converters/docx.ts:1
- [x] FILE-135 (P2) XLSX gives `## <sheet>` and one pipe table per non-empty sheet, the first row as header, short rows filled up; booleans are `TRUE`/`FALSE`, formulas show their stored value. packages/coding-agent/src/markit/converters/xlsx.ts:33, packages/coding-agent/src/markit/converters/xlsx.ts:84
- [x] FILE-136 (P2) PPTX gives `<!-- Slide N -->` per slide, the first text as `# …` and tables as pipe tables. packages/coding-agent/src/markit/converters/pptx.ts:1
- [x] FILE-137 (P2) EPUB gives `**Title:** …` style metadata and then the chapters in spine order. packages/coding-agent/src/markit/converters/epub.ts:1
- [x] FILE-138 (P2) Damaged office files say `Invalid XLSX: missing workbook.xml`, `Invalid PPTX: missing presentation.xml` or `Invalid EPUB: missing container.xml`; several converter errors are listed under `Conversion failed:`; an empty result is `Conversion produced no output`. packages/coding-agent/src/markit/converters/xlsx.ts:60, packages/coding-agent/src/markit/registry.ts:56, packages/coding-agent/src/utils/markit.ts:85
- [ ] FILE-139 (P2) Conversions are cached as `v1-<version>-<ext>-<sha256>.json` with `{version, content}` in the document cache folder, at most 256 MiB, oldest removed first; temp files older than 5 minutes are deleted. packages/coding-agent/src/utils/markit-cache.ts:17, packages/coding-agent/src/utils/markit-cache.ts:30, packages/coding-agent/src/utils/markit-cache.ts:125
- [ ] FILE-140 (P2) `doc.pdf:page3.png` (or `p3.png`) renders one page as an image with a longest side of 874 px, using the built-in renderer, then `pdftoppm`, `mutool`, Chromium; 30 seconds at most. packages/coding-agent/src/tools/read-pdf.ts:64, packages/coding-agent/src/tools/read-pdf.ts:108 (Through `pdftoppm` or `mutool`; the picture of `pdftoppm` has no transparency channel, upstream's has one that is full everywhere.)
- [ ] FILE-141 (P2) A page that cannot be rendered fails with `The built-in renderer could not render PDF page N (<reason>), and no fallback is available: …` and an install hint, or `Timed out rendering PDF page N.` packages/coding-agent/src/tools/read-pdf.ts:131, packages/coding-agent/src/tools/read-pdf.ts:159
- [x] FILE-142 (P2) An executable returns on-disk metadata and guidance; views (`:overview`, `:imports`, `:exports`, `:strings`, `:xrefs:<f>`, `:<func>`, `:<func>:asm`) need `disassembler.backend`, else `Binary analysis is disabled or unavailable; set disassembler.backend to auto, ida, ghidra, or binja. …`. packages/coding-agent/src/tools/read-binary.ts:39, packages/coding-agent/src/tools/read-binary.ts:117, packages/coding-agent/src/tools/read-binary.ts:126
- [ ] FILE-143 (P2) `*.sample.txt` and `*.cpuprofile` files up to 32 MiB are shown as a bottleneck summary unless read raw. packages/coding-agent/src/tools/read.ts:3249
- [ ] FILE-144 (P3) Universal binaries take a slice `@<arch>` (`bin:@x86_64:main`); an empty one fails with `empty slice name: use <binary>:@<arch>`; analysis stops after 120 seconds. packages/coding-agent/src/tools/read-binary.ts:35, packages/coding-agent/src/tools/read-binary.ts:75

### read: files behind internal URLs

- [x] FILE-145 (P1) A whole-file `:raw` read of an internal-URL file above 50 KiB is refused with `Unbounded raw read blocked for <url> (<size>). Reading the whole file verbatim can exhaust memory. Use <url>:raw:1-3000 …`. packages/coding-agent/src/tools/read.ts:977, packages/coding-agent/src/tools/read.ts:3189
- [x] FILE-146 (P2) Large read-only files behind a URL add `[Backing file: <path>]`; skill files start with `[Skill file: <path>]`. packages/coding-agent/src/tools/read.ts:4009, packages/coding-agent/src/tools/read.ts:2870
- [x] FILE-147 (P2) `Cannot combine query extraction with line selectors` when a URL has both a query and lines; `The ':img' selector requires a file-backed path.` for a URL without a file. packages/coding-agent/src/tools/read.ts:4165, packages/coding-agent/src/tools/read.ts:4120

### conflicts: detection

- [x] FILE-148 (P1) A read window that contains git conflict markers registers each block under a session-wide number and appends a warning block with ids, both sides (6 lines each, then `… (N more lines)`) and how to resolve them. packages/coding-agent/src/tools/read.ts:3936, packages/coding-agent/src/tools/conflict-detect.ts:757, packages/coding-agent/src/tools/conflict-detect.ts:933
- [x] FILE-149 (P1) A marker counts only at column 0 and as the marker alone or marker, one space, label. packages/coding-agent/src/tools/conflict-detect.ts:173
- [x] FILE-150 (P1) `<path>:conflicts` lists every block of a file: `⚠ N unresolved conflicts in <path>`, labels of ours/theirs/base, notices and one row `#id  Lstart-end  (3-way)`; without any: `No unresolved git merge conflicts in <path>.` packages/coding-agent/src/tools/conflict-detect.ts:881, packages/coding-agent/src/tools/read.ts:4086
- [x] FILE-151 (P2) In the warning equal sides are folded to `=== base ≡ ours`, `=== base ≡ theirs`, `>>> theirs ≡ ours`; an empty side is `(empty)`. packages/coding-agent/src/tools/conflict-detect.ts:848
- [x] FILE-152 (P2) The scan stops at 10 MiB and says at which line; blocks after it are neither counted nor registered. packages/coding-agent/src/tools/conflict-detect.ts:126, packages/coding-agent/src/tools/conflict-detect.ts:165
- [x] FILE-153 (P2) A block keeps its number while its text is the same, also when it moves; a changed block gets a new number and the old one is dropped. packages/coding-agent/src/tools/conflict-detect.ts:190, packages/coding-agent/src/tools/conflict-detect.ts:212

### conflicts: conflict:// URLs

- [x] FILE-154 (P1) `conflict://<N>` reads one block, `/ours`, `/theirs`, `/base` one side; reading `conflict://*` fails with `Reading `conflict://*` is not supported — wildcards are write-only. …`. packages/coding-agent/src/tools/conflict-uri.ts:90
- [x] FILE-155 (P1) Writing `conflict://<N>` replaces only the marker block and answers `Resolved conflict #N at lines a–b in <path>.`, with the new hashline header on top when anchors are shown. packages/coding-agent/src/tools/conflict-uri.ts:146, packages/coding-agent/src/tools/conflict-uri.ts:171
- [x] FILE-156 (P1) Content lines that are exactly `@ours`, `@theirs`, `@base` or `@both` expand to that recorded side; `@base` on a two-way block fails with `Conflict #N has no base section (2-way merge). …`. packages/coding-agent/src/tools/conflict-detect.ts:710, packages/coding-agent/src/tools/conflict-detect.ts:736
- [x] FILE-157 (P1) Writing `conflict://*` resolves all registered blocks, bottom up per file; the answer counts conflicts and files, lists `<path>: N conflicts`, and names failed files, whose blocks stay registered. packages/coding-agent/src/tools/conflict-uri.ts:326, packages/coding-agent/src/tools/conflict-uri.ts:461, packages/coding-agent/src/tools/conflict-uri.ts:485
- [x] FILE-158 (P2) `conflict://*` with lines `<id>: @side` (also `#<id> = @side`) resolves only these; unknown ids fail with `Bulk directive references unknown conflict id(s) …`, a doubled id with `Bulk directive lists conflict #N twice — each id may appear once.` packages/coding-agent/src/tools/conflict-uri.ts:208, packages/coding-agent/src/tools/conflict-uri.ts:254, packages/coding-agent/src/tools/conflict-uri.ts:368
- [x] FILE-159 (P2) Literal text in such a list fails with `Malformed `conflict://*` per-id block: N line(s) are not `<id>: @side` directives …` instead of being written into every block. packages/coding-agent/src/tools/conflict-uri.ts:281
- [x] FILE-160 (P2) Up to 12 content lines that repeat the code next to the block are dropped (only when brackets stay balanced) and reported as `Note: dropped N content line(s) that duplicated the code adjacent to the conflict region …`. packages/coding-agent/src/tools/conflict-detect.ts:541, packages/coding-agent/src/tools/conflict-uri.ts:178
- [x] FILE-161 (P2) Before writing, the block is searched again in the file; when it is gone: `Conflict #N no longer present in '<path>': the recorded marker block can't be located. …`; line endings and a BOM are kept. packages/coding-agent/src/tools/conflict-detect.ts:518, packages/coding-agent/src/tools/conflict-uri.ts:150
- [x] FILE-162 (P2) An unknown id fails with `Conflict #N not found: it was resolved, became stale, …` and lists the registered ids per file. packages/coding-agent/src/tools/conflict-uri.ts:76
- [x] FILE-163 (P2) A side URL is read-only for writes (`Conflict URI scope '/ours' is read-only — …`); bad ids and scopes have their own `Invalid conflict URI` texts. packages/coding-agent/src/tools/conflict-uri.ts:117, packages/coding-agent/src/tools/conflict-detect.ts:435, packages/coding-agent/src/tools/conflict-detect.ts:443
- [x] FILE-164 (P2) A path like `src/a.ts:conflict://3` works; the file prefix is dropped with `Note: stripped erroneous '<file>:' prefix from path; …`. packages/coding-agent/src/tools/conflict-detect.ts:408
- [x] FILE-165 (P2) Nothing registered: ``conflict://*` has nothing to resolve — no conflicts are currently registered. Re-read the file(s) with conflicts first.` packages/coding-agent/src/tools/conflict-uri.ts:352

### tool output: limits and notices

- [x] FILE-166 (P1) Default text limits of tool results are 3000 lines, 50 KiB, and 512 characters per line where a tool sets no other cap. packages/coding-agent/src/tools/streaming-output.ts:13
- [x] FILE-167 (P1) Cut output says `[Showing lines a-b of N. Use :M- to continue]`, with `(50KB limit)` when bytes were the reason. packages/coding-agent/src/tools/output-meta-format.ts:206, packages/coding-agent/src/tools/output-meta-format.ts:212
- [x] FILE-168 (P1) Tool output above `tools.artifactSpillThreshold` (50 KB) is saved in the session as `local://<N>.log`; the model gets the first `tools.artifactHeadBytes` (20 KB) and last `tools.artifactTailBytes` (20 KB, at most `tools.artifactTailLines` 500 lines) and `Read local://<N>.log for full output`. packages/coding-agent/src/tools/settings.ts:150, packages/coding-agent/src/tools/settings.ts:176, packages/coding-agent/src/tools/settings.ts:198, packages/coding-agent/src/tools/settings.ts:244, packages/coding-agent/src/tools/output-meta-format.ts:112 Tests — `a long output is kept and its start and end are shown as the settings say`, `an output that is too long is cut where upstream cuts it`.
- [x] FILE-169 (P1) The removed middle is marked `[…Nln elided…]`, or `[…NB elided…]` when it is one line or less. packages/coding-agent/src/tools/streaming-output.ts:619
- [x] FILE-170 (P1) A head and tail result says `Showing lines 1-a and b-c of N; M middle lines (<size>) elided`. packages/coding-agent/src/tools/output-meta-format.ts:195
- [ ] FILE-171 (P2) Command output lines are cut at `tools.outputMaxColumns` (768, 0 = off) with `…`, and the notice names the cap in characters or bytes and how to read the first cut line whole. packages/coding-agent/src/tools/settings.ts:222, packages/coding-agent/src/tools/output-meta-format.ts:251, packages/coding-agent/src/tools/output-meta-format.ts:259
- [ ] FILE-172 (P2) Saved output is itself capped at `tools.artifactMaxBytes` (16 MB, 0 = none): 3 MiB head and a rolling tail around `[ARTIFACT TRUNCATED: kept first X + last Y of Z; W elided from the middle]`; the notice then says `Read … for a head/tail sample of the output; X from its middle was not saved`. packages/coding-agent/src/tools/settings.ts:265, packages/coding-agent/src/tools/streaming-output.ts:30, packages/coding-agent/src/tools/streaming-output.ts:1628, packages/coding-agent/src/tools/output-meta-format.ts:110
- [ ] FILE-173 (P2) A failed save is reported as `Full output was not saved completely (artifact open failed)` (or write, flush, end) and never promises a link. packages/coding-agent/src/tools/output-meta-format.ts:225
- [ ] FILE-174 (P2) Result limits print `N matches limit reached. Use limit=2N for more`; at a hard cap `N results limit reached (limit=X clamped to the max of N)`. packages/coding-agent/src/tools/output-meta-format.ts:229, packages/coding-agent/src/tools/output-meta-format.ts:245
- [x] FILE-175 (P2) Diagnostics are appended as `LSP Diagnostics (<summary>):` with messages grouped by folder and file. packages/coding-agent/src/tools/output-meta-format.ts:84, packages/coding-agent/src/tools/output-meta-format.ts:270
- [ ] FILE-176 (P2) A paged result that its own source can re-read is not saved again; the byte cap leaves 2 KiB of slack so a result is not saved twice. packages/coding-agent/src/tools/output-meta.ts:526, packages/coding-agent/src/tools/output-meta.ts:591
- [ ] FILE-177 (P2) Live output of a running command is sent in batches, not per chunk; CR progress lines overwrite each other and only the final state stays. packages/coding-agent/src/tools/streaming-output.ts:1130
- [x] FILE-178 (P2) Only lines that survived the cut count as seen for later edits. packages/coding-agent/src/tools/output-meta.ts:456

### write: tool shape and approval

- [x] FILE-179 (P1) The `write` tool takes `{path, content}` (strings), label `Write`, strict schema, load mode `essential`; its description is `prompts/tools/write.md`, short when `help://` is readable. packages/coding-agent/src/tools/write.ts:142, packages/coding-agent/src/tools/write.ts:436
- [x] FILE-180 (P1) Approval tier is `write`, or the write tier of an internal URL scheme; the prompt shows `Path: …` and `Content:` with the text cut at 2000 characters. packages/coding-agent/src/tools/write.ts:396, packages/coding-agent/src/tools/write.ts:405
- [x] FILE-181 (P2) A write waits for earlier calls of the same batch that touch the same file. packages/coding-agent/src/tools/write.ts:622

### write: plain files

- [x] FILE-182 (P1) A write creates missing parent folders and replaces the file; the answer is `Successfully wrote N bytes to <path>` with a path relative to the working directory. packages/coding-agent/src/tools/write.ts:796, packages/coding-agent/src/tools/file-write-fallback.ts:388
- [x] FILE-183 (P1) When hashline anchors are shown, the answer starts with the header `[path#TAG]` of the new content so it can be edited without another read. packages/coding-agent/src/tools/write.ts:795, packages/coding-agent/src/tools/write-content.ts:84
- [x] FILE-184 (P1) While it runs the tool shows `Writing N bytes to <path>...`. packages/coding-agent/src/tools/write.ts:638
- [x] FILE-185 (P1) An existing file keeps CRLF line endings (decided by its first line break) and its UTF-8 BOM; the answer adds `Note: kept the replaced file's CRLF line endings and UTF-8 BOM.` packages/coding-agent/src/tools/write.ts:282, packages/coding-agent/src/tools/write.ts:305, packages/coding-agent/src/tools/write.ts:316
- [x] FILE-186 (P1) Content starting with `#!` (not `#![`) makes the file executable and adds `[Notice: Made executable via chmod +x]`. packages/coding-agent/src/tools/write.ts:262, packages/coding-agent/src/tools/write.ts:82
- [x] FILE-187 (P1) Copied anchor prefixes (`12:text`, `[path#TAG]`) are removed when they provably come from a read, and the answer says `Note: auto-stripped hashline display prefixes from content before writing.`; numbered lists and plain text stay as they are. packages/coding-agent/src/tools/write-content.ts:31, packages/coding-agent/src/tools/write-content.ts:57, packages/coding-agent/src/tools/write.ts:83
- [x] FILE-188 (P1) Content ending in an omp truncation notice is refused when it covers less than the file: `Refusing to overwrite '<path>' with an incomplete read projection: …`; a new file is refused with `Refusing to create '<path>' from an incomplete read projection: …`. packages/coding-agent/src/tools/write.ts:217, packages/coding-agent/src/tools/write.ts:231, packages/coding-agent/src/tools/write.ts:244
- [x] FILE-189 (P1) Files that look auto-generated are refused while `edit.blockAutoGenerated` is on (default). packages/coding-agent/src/tools/write.ts:750, packages/coding-agent/src/tools/auto-generated-guard.ts:7
- [x] FILE-190 (P2) Content that already contains a CR, and binary targets, are written as given. packages/coding-agent/src/tools/write.ts:289, packages/coding-agent/src/tools/write.ts:309
- [x] FILE-191 (P2) The same check for a column-cap notice always refuses and advises raw mode or edit. packages/coding-agent/src/tools/write.ts:243
- [x] FILE-192 (P2) An empty write to a missing path that ends in a read selector fails with `write target '<p>' ends with a read-tool selector ':<sel>' and no such file exists — refusing to create a literal file by that name. …`; a `;` list of selectors is refused too. packages/coding-agent/src/tools/write.ts:109, packages/coding-agent/src/tools/write.ts:135
- [x] FILE-193 (P2) A path like `foo://bar` with an unknown scheme fails with `Unknown URI-like write target '<p>'. … Prefix the path with './' to write it as a filesystem path.`, and suggests `scheme://` for `scheme:/`. packages/coding-agent/src/tools/write.ts:93
- [ ] FILE-194 (P2) Special files are refused: `Cannot write '<p>': it is a <kind>, not a regular file or directory.`; on Linux also a file another process holds open for execution. packages/coding-agent/src/tools/write.ts:739, packages/coding-agent/src/tools/write.ts:745, packages/coding-agent/src/tools/file-write-fallback.ts:362
- [x] FILE-195 (P2) With a language server the write may be formatted and diagnosed; a changed result adds `Note: the file on disk was reformatted on write and differs from what was sent …`, any other change `Note: the file on disk changed after write …`. packages/coding-agent/src/tools/write.ts:84, packages/coding-agent/src/tools/write.ts:457, packages/coding-agent/src/tools/write.ts:864
- [x] FILE-196 (P2) In an editor session that offers `writeTextFile` the text goes to the editor instead of the disk. packages/coding-agent/src/tools/write.ts:758, packages/coding-agent/src/tools/write.ts:818
- [ ] FILE-197 (P2) A write refused with EPERM, EACCES or EROFS is offered to extension fallback handlers in order (same for deletes of confirmed files) before the original error is raised. packages/coding-agent/src/tools/file-write-fallback.ts:205, packages/coding-agent/src/tools/file-write-fallback.ts:296, packages/coding-agent/src/tools/file-write-fallback.ts:399
- [ ] FILE-198 (P2) Files of 256 Ki characters and more are written in chunks; a cancelled call does not start writing. packages/coding-agent/src/tools/file-write-fallback.ts:356, packages/coding-agent/src/tools/write.ts:768

### write: archives, SQLite and URLs

- [x] FILE-199 (P2) `archive.zip:dir/file` writes one member (creating the archive when missing) through a temp file and a rename; writable are zip, tar, tar.gz, tar.zst and asar, others fail with `Writing entries inside <format> archives is not supported (read-only format).` packages/coding-agent/src/tools/write.ts:497, packages/coding-agent/src/tools/write.ts:516, packages/utils/src/ar/write.ts:9
- [x] FILE-200 (P2) Member path errors: `Archive write path must target a file, not a directory`, `Archive path cannot contain '..'`, `Archive write path must target a file inside the archive`. packages/coding-agent/src/tools/write.ts:348
- [x] FILE-201 (P2) `db.sqlite:table` with a JSON5 object inserts a row (`Inserted row into <t>`); with a key it updates (`Updated row '<k>' in <t>`); empty content with a key deletes (`Deleted row '<k>' from <t>`); a miss says `No row updated in …` or `No row deleted from …`. packages/coding-agent/src/tools/write.ts:369
- [x] FILE-202 (P2) SQLite write errors: `SQLite write paths do not support query parameters`, `SQLite write path must target a table`, `SQLite deletes require a row key in the path`, `SQLite write content must be valid JSON5: …`, `SQLite write content must be a JSON object`, `SQLite database '<p>' not found`. packages/coding-agent/src/tools/write.ts:357, packages/coding-agent/src/tools/write.ts:371, packages/coding-agent/src/tools/write.ts:380, packages/coding-agent/src/tools/write.ts:595
- [ ] FILE-203 (P2) Row writes check column names (`SQLite table '<t>' has no column named '<c>'`) and value types (`only accepts JSON scalar values or null`), use bound values, a 3 second busy wait and enforced foreign keys. packages/coding-agent/src/tools/sqlite-reader.ts:289, packages/coding-agent/src/tools/sqlite-reader.ts:298, packages/coding-agent/src/tools/write.ts:599
- [ ] FILE-204 (P2) A write to an internal URL goes to the scheme's handler; some schemes take the text unchanged, some only coordinate and touch no file (these also work in plan mode). packages/coding-agent/src/tools/write.ts:634, packages/coding-agent/src/tools/write.ts:646, packages/coding-agent/src/tools/write.ts:654

### plan mode guard

- [x] FILE-205 (P1) In plan mode every write outside the session's `local://` folder fails with `Plan mode: the working tree is read-only. Write your plan to a local://<slug>-plan.md file instead.` packages/coding-agent/src/tools/plan-mode-guard.ts:68, packages/coding-agent/src/tools/plan-mode-guard.ts:79
- [x] FILE-206 (P2) Plan mode also refuses `Plan mode: renaming files is not allowed.` and `Plan mode: deleting files is not allowed.`; the local folder check follows symlinks. packages/coding-agent/src/tools/plan-mode-guard.ts:74, packages/coding-agent/src/tools/plan-mode-guard.ts:34

### edit: tool shape and modes

- [x] FILE-207 (P1) The `edit` tool (label `Edit`, load mode `essential`, strict) takes `{input}` in the default mode `sloppy`; description, schema and grammar change with `edit.mode`. packages/coding-agent/src/edit/index.ts:574, packages/coding-agent/src/edit/index.ts:613, packages/coding-agent/src/edit/settings.ts:44
- [x] FILE-208 (P1) Schemas: replace `{path, old_string, new_string, replace_all?}`, patch `{path, edits:[{op?, rename?, diff?}]}`, and `{input}` for sloppy, hashline, apply_patch and magic. packages/coding-agent/src/edit/schemas.ts:1, packages/coding-agent/src/edit/index.ts:618
- [x] FILE-209 (P1) `edit.mode` accepts `apply_patch`, `hashline`, `patch`, `replace`, `sloppy`, `magic`, `none`; the environment variable `PI_EDIT_VARIANT` overrides it; `none` removes the tool and keeps bash. packages/coding-agent/src/edit/settings.ts:19, packages/coding-agent/src/edit/settings.ts:44
- [x] FILE-210 (P1) Approval tier is `write`, or the strictest write tier among the URL targets; the question lists `File: <path>` lines and `Move: <a> → <b>`, or `File: (unknown)`. packages/coding-agent/src/edit/index.ts:666, packages/coding-agent/src/edit/index.ts:673
- [x] FILE-211 (P2) `edit.modelVariants` maps model patterns to a mode; hashline falls back to `replace` for kimi, mimo, minimax, deepseek, stepfun, codex-spark, glm-5.3-flash and qwen 3.8 unless `PI_STRICT_EDIT_MODE` is set. packages/coding-agent/src/edit/settings.ts:75, packages/coding-agent/src/utils/edit-mode.ts:23
- [x] FILE-212 (P2) Models with a free-form tool format get the mode's Lark grammar (`sloppy.lark`, `hashline.lark`, `apply_patch.lark`); in `apply_patch` mode the wire name is `apply_patch`. packages/coding-agent/src/edit/index.ts:640
- [x] FILE-213 (P2) patch and apply_patch modes ship call examples (create, update, rename, delete, several entries). packages/coding-agent/src/edit/index.ts:141, packages/coding-agent/src/edit/index.ts:170
- [x] FILE-214 (P2) Models with the `compact` prompt variant get `hashline-compact.md` in hashline mode. packages/coding-agent/src/edit/index.ts:184
- [x] FILE-215 (P2) An edit waits for earlier calls of the batch that touch the same files; edits of one file never run at the same time. packages/coding-agent/src/edit/index.ts:811, packages/coding-agent/src/tools/file-mutation-queue.ts:21
- [x] FILE-216 (P2) One sloppy call may only target files of one repository. packages/coding-agent/src/edit/index.ts:823, packages/coding-agent/src/edit/payload-scope.ts:1

### edit: applying and results

- [x] FILE-217 (P1) A successful edit returns text that shows the changed region with fresh line anchors, and details `{diff, firstChangedLine, op, path, move, sourcePath, oldText, newText, diagnostics, perFileResults}`. packages/coding-agent/src/edit/index.ts:301, packages/coding-agent/src/edit/index.ts:908
- [x] FILE-218 (P1) A failed edit returns the error text as a tool error with `details {diff: "", errorKind}` and changes nothing. packages/coding-agent/src/edit/index.ts:896
- [x] FILE-219 (P1) When only part of a payload was rejected the call is an error result too, with `details.rejected`, while the other operations stay applied. packages/coding-agent/src/edit/index.ts:310, packages/coding-agent/src/edit/index.ts:911
- [x] FILE-220 (P1) After writing, the file is compared with before; when nothing changed on disk: `edit appeared successful but file content did not change on disk: <path>`. packages/coding-agent/src/edit/index.ts:1437
- [ ] FILE-221 (P2) A move writes the new file with the old permissions, then deletes the source; deletes and writes use the extension fallbacks on permission errors. packages/coding-agent/src/edit/index.ts:1355, packages/coding-agent/src/edit/index.ts:1330
- [x] FILE-222 (P2) Old and new texts kept in the details of a many-file edit are limited to 32,768 characters together; dropped ones set `snapshotsPruned`. packages/coding-agent/src/edit/index.ts:353
- [x] FILE-223 (P2) With a language server the edit formats (when set) and appends diagnostics; patch warnings are listed as `patch: …` with the summary `Patch warnings: N`. packages/coding-agent/src/edit/index.ts:211, packages/coding-agent/src/edit/index.ts:251
- [x] FILE-224 (P2) When an edit makes a file stop parsing the result adds `Warning: <path> no longer parses after this edit. The change was applied; re-read the edited region and fix the syntax, or revert if unintended.` packages/coding-agent/src/edit/index.ts:967
- [x] FILE-225 (P2) An edit in a different git checkout than the session's adds a checkout notice naming the file. packages/coding-agent/src/edit/index.ts:861, packages/coding-agent/src/edit/checkout-notice.ts:1
- [x] FILE-226 (P2) In an editor session that offers file writes the change goes through the editor. packages/coding-agent/src/edit/index.ts:1389
- [ ] FILE-227 (P2) Files of URL schemes: read-only ones fail with `<url> is read-only`, handler ones with `<url> is written through `write`, not edited`, unknown ones with `Unknown internal URL: <url>`. packages/coding-agent/src/edit/index.ts:1090
- [ ] FILE-228 (P2) Remote text files (`ssh://` and similar) are fetched, edited and sent back with a checksum; create, delete and move are refused with `<scheme>:// files can only be updated in place, …`; a changed remote file asks to re-read and retry. packages/coding-agent/src/edit/index.ts:562, packages/coding-agent/src/edit/index.ts:1119, packages/coding-agent/src/edit/index.ts:1282

### edit: streaming preview

- [x] FILE-229 (P1) While arguments stream in, the tool shows a diff preview per file; finished operations stay visible and errors of the unfinished tail are hidden. packages/coding-agent/src/edit/index.ts:732, crates/edit/src/modes/sloppy/mod.rs:139
- [ ] FILE-230 (P2) The preview of a remote file reads `Preview deferred: fetched when the edit runs`; a preview pass stops after 5 seconds; at most 32 open previews are kept. packages/coding-agent/src/edit/index.ts:448, packages/coding-agent/src/edit/index.ts:456, packages/coding-agent/src/edit/index.ts:764
- [x] FILE-231 (P2) With `edit.streamingAbort` (default off) a failing preview aborts the running tool call. packages/coding-agent/src/edit/settings.ts:124

### edit sloppy: payload format

- [x] FILE-232 (P1) A payload starts with `@@:open <path>` and has `@@:find` blocks followed by `@@:rep`, `@@:repn`, `@@:before` or `@@:after`; headers count only at column 0 and alone on their row. crates/edit/src/modes/sloppy/parse.rs:20, crates/edit/src/modes/sloppy/parse.rs:318
- [x] FILE-233 (P1) Several `@@:open` sections edit several files in one call; the same path twice is merged in order. crates/edit/src/modes/sloppy/parse.rs:437
- [x] FILE-234 (P1) No file header: `Missing file target: start the payload with @@:open relative/path.ts.` crates/edit/src/modes/sloppy/mod.rs:197
- [x] FILE-235 (P1) A payload that does not parse applies nothing and starts with `No operations were applied — the payload did not parse; re-send the full corrected payload.`; each error names `<path>, operation N: <reason>`. crates/edit/src/modes/sloppy/types.rs:32, crates/edit/src/modes/sloppy/parse.rs:334
- [x] FILE-236 (P2) Structure errors: `Unexpected row …`, `@@:find needs at least one raw anchor row.`, `An insertion needs at least one raw row of new text.`, `<path> has no complete operation. …`, `Unknown header row … Headers are @@:open, @@:find, … prefix it with \.` crates/edit/src/modes/sloppy/parse.rs:336, crates/edit/src/modes/sloppy/parse.rs:356, crates/edit/src/modes/sloppy/parse.rs:370, crates/edit/src/modes/sloppy/parse.rs:391, crates/edit/src/modes/sloppy/parse.rs:414
- [x] FILE-237 (P2) A path may be JSON-quoted; an unquoted path ending in `all` fails with `The file header does not take an all flag. …`. crates/edit/src/modes/sloppy/parse.rs:157, crates/edit/src/modes/sloppy/parse.rs:164
- [x] FILE-238 (P2) A row equal to a header is written with a leading `\`, one `\` is removed; other rows are taken as they are. crates/edit/src/modes/sloppy/parse.rs:136
- [x] FILE-239 (P2) Headers echoed in error texts carry a zero-width space after `@@`, which is removed again when such a row is sent back. crates/edit/src/modes/sloppy/parse.rs:69, crates/edit/src/modes/sloppy/parse.rs:115
- [x] FILE-240 (P2) Trailing blank rows after new text count as spacing and are dropped, except as many as the old text ends with, or when dropping them would leave the old text. crates/edit/src/modes/sloppy/parse.rs:293
- [x] FILE-241 (P2) A payload in the form `*** Update File: <path>` with exact `@@` hunks is accepted too (wrapped or not); add, delete and move are refused, e.g. `Sloppy patches only support Update File hunks.`, `Sloppy patches cannot move files.` crates/edit/src/modes/sloppy/update_patch.rs:25, crates/edit/src/modes/sloppy/update_patch.rs:33
- [x] FILE-242 (P2) Such hunks must match exactly once: `Failed to find exact hunk lines in <p>.`, `Ambiguous hunk in <p>: provide more context lines.`, `Overlapping or out-of-order hunks in <p>.`, `Patch makes no change in <p>.` crates/edit/src/modes/sloppy/update_patch.rs:119
- [ ] FILE-243 (P2) Payloads a model wrote as plain text are found (outside code fences, ended by `*** End Patch` or the text end) and turned into edit calls while `edit.recoverInlineEdits` is on. crates/edit/src/modes/sloppy/parse.rs:493, packages/coding-agent/src/edit/settings.ts:136

### edit sloppy: matching

- [x] FILE-244 (P1) Every find matches the original file; it is searched exactly, then with whitespace and Unicode punctuation ignored, then fuzzily, then with one extra or missing punctuation mark. crates/edit/src/modes/sloppy/apply.rs:1077, crates/edit/src/modes/sloppy/apply.rs:1195
- [x] FILE-245 (P1) The fuzzy step allows at most 1 to 3 edits (12 % of the length), needs the same words and operators, does not match across more line breaks than the find has, and is off for files above 50,000 normalized characters. crates/edit/src/modes/sloppy/apply.rs:314, crates/edit/src/modes/sloppy/apply.rs:330
- [x] FILE-246 (P1) A fuzzy match is applied with `Note: operation N matched line L only approximately; the file read …, not the Find's text.` crates/edit/src/modes/sloppy/apply.rs:1960
- [x] FILE-247 (P1) Of several matches one that covers whole lines wins, then the only one with the typed indentation; else `Operation N is ambiguous: K ordered tuples match.` with two numbered previews of 10 lines. crates/edit/src/modes/sloppy/apply.rs:1246, crates/edit/src/modes/sloppy/apply.rs:1344
- [x] FILE-248 (P1) No match fails with `Operation N did not match <path>. Failed fragment: <text> has 0 occurrences.`, the file text near the closest match, and `Copy-ready corrected operation:` when the closest text is near enough (score below 0.35). crates/edit/src/modes/sloppy/apply.rs:786, crates/edit/src/modes/sloppy/apply.rs:885
- [x] FILE-249 (P1) `@@:repn` changes every match; a find that is a bare identifier matches whole words only; no match says `Operation N (@@:repn) found 0 matches in <path>.` crates/edit/src/modes/sloppy/apply.rs:1058, crates/edit/src/modes/sloppy/apply.rs:867
- [x] FILE-250 (P1) A `…` in the find captures the text between two parts, a `…` in the new text puts it back; a `…` inside a line never crosses lines. crates/edit/src/modes/sloppy/apply.rs:140, crates/edit/src/modes/sloppy/apply.rs:1403
- [x] FILE-251 (P2) When every candidate would get the same rewrite, the error adds a ready `@@:repn` payload. crates/edit/src/modes/sloppy/apply.rs:1336
- [x] FILE-252 (P2) A `…` on its own row needs the closing line of the block: whole line, at the authored depth; otherwise the match is refused with an explanation. crates/edit/src/modes/sloppy/apply.rs:553, crates/edit/src/modes/sloppy/apply.rs:843
- [x] FILE-253 (P2) Errors for `…`: adjacent ones, `Operation N pattern is too generic; include a distinctive name or statement.`, `… pattern is too broad; add another distinctive … fragment.` (200 candidates, 20,000 combinations), and a new-side whole-line `…` without an old one. crates/edit/src/modes/sloppy/apply.rs:165, crates/edit/src/modes/sloppy/apply.rs:238, crates/edit/src/modes/sloppy/apply.rs:1122, crates/edit/src/modes/sloppy/apply.rs:1423, crates/edit/src/modes/sloppy/types.rs:28
- [x] FILE-254 (P2) A `…` that stands in the file literally is matched as text first. crates/edit/src/modes/sloppy/apply.rs:1787
- [x] FILE-255 (P2) A find of blank rows only matches at line starts, else `Operation N found 0 matching blank rows in <path>.` crates/edit/src/modes/sloppy/apply.rs:1086
- [x] FILE-256 (P2) Finds and replacements written with diff prefixes (`-`, `+`, space on every row) are retried without them when the text as typed does not match exactly. crates/edit/src/modes/sloppy/apply.rs:1683, crates/edit/src/modes/sloppy/apply.rs:1732
- [x] FILE-257 (P2) A find starting with `* ` never matches inside a `/*` comment opener. crates/edit/src/modes/sloppy/apply.rs:449

### edit sloppy: applying

- [x] FILE-258 (P1) An empty `@@:rep` deletes; when the match fills whole lines the line breaks go too (`Note: operation N deleted K line(s).`), else only the text goes and a note says so. crates/edit/src/modes/sloppy/apply.rs:1451, crates/edit/src/modes/sloppy/apply.rs:1912
- [x] FILE-259 (P1) `@@:before` inserts above the first anchor line and `@@:after` below the last one; both need a unique anchor. crates/edit/src/modes/sloppy/apply.rs:1590, crates/edit/src/modes/sloppy/apply.rs:1844
- [x] FILE-260 (P1) Failed operations do not stop the others; the result says `Rejected the operations below; the payload's other operations were applied. Re-send only the rejected operations …`. crates/edit/src/modes/sloppy/types.rs:36, crates/edit/src/modes/sloppy/mod.rs:230
- [x] FILE-261 (P1) An edit without effect fails with `Operation N makes no change to <path>.`; the third identical one says `STOP: identical no-op repeated 3 times for <path>. Re-read current code and send a changed payload, or move on.`; previews do not count. crates/edit/src/modes/sloppy/apply.rs:1502, crates/edit/src/modes/sloppy/apply.rs:1493
- [x] FILE-262 (P2) A replacement of part of a line adds `Note: operation N replaced only part of line L; the rest of that line is unchanged.` crates/edit/src/modes/sloppy/apply.rs:1948
- [x] FILE-263 (P2) Overlapping operations are applied one after the other, with `Note: operation B overlaps operation A, so it was located in the file as operation A left it.`; matching only new text is refused. crates/edit/src/modes/sloppy/apply.rs:1547, crates/edit/src/modes/sloppy/apply.rs:2082, crates/edit/src/modes/sloppy/apply.rs:1286
- [x] FILE-264 (P2) An operation whose new text is already there (12 characters or more, once, old text gone) is reported as `Operation N is already applied: …`. crates/edit/src/modes/sloppy/apply.rs:1625
- [x] FILE-265 (P2) Line endings of the file (LF, CRLF) and a missing final line break are kept. crates/edit/src/modes/sloppy/mod.rs:55, crates/edit/src/text.rs:1

### Edit: replace mode

- [x] FILE-266 (P2) `edit.mode: replace` gives the model a tool that swaps `old_string` for `new_string` in one file, or a batch in `edits`; the prompt text is `replace.md` copied verbatim. crates/edit/src/modes/replace.rs:216
- [x] FILE-267 (P2) A replace that yields the same text fails with "Edits to <p> resulted in no changes being made." (kind `no_change`). crates/edit/src/modes/replace.rs:216
- [x] FILE-268 (P2) Several matches without `replace_all` fail with "Found N occurrences in <p> (showing first 5 of N):", numbered previews (5 lines of context, 80 characters per line, at most 5 matches) and "Add more context lines to disambiguate." crates/edit/src/fuzzy.rs:1252, crates/edit/src/fuzzy.rs:18
- [x] FILE-269 (P2) A miss with fuzzy matching on says "Could not find a close enough match in <p>." and shows "Closest match (87% similar) at line N:" with a `-`/`+` pair and "Closest match was below the 95% similarity threshold." crates/edit/src/fuzzy.rs:1202
- [x] FILE-270 (P2) A miss with fuzzy matching off says "Could not find the exact text in <p>. The old text must match exactly including all whitespace and newlines."; if a high-confidence match exists it adds "Fuzzy matching is disabled. Enable 'Edit fuzzy match' in settings to accept high-confidence matches." crates/edit/src/fuzzy.rs:1202
- [x] FILE-271 (P2) Two or more high-confidence fuzzy matches are refused with "Found N high-confidence matches. Provide more context to make it unique." crates/edit/src/fuzzy.rs:1202
- [x] FILE-272 (P2) A fuzzy match is taken at similarity 0.95 or more by default (`edit.fuzzyThreshold`), and a single dominant one at 0.97 or more when it leads the next by at least 0.08. crates/edit/src/fuzzy.rs:18, crates/edit/src/fuzzy.rs:705
- [x] FILE-273 (P2) The indentation of the new text is shifted to the indentation of the text that really matched when the match was not exact. crates/edit/src/text.rs:408
- [x] FILE-274 (P2) Comparison folds typographic characters: dashes to `-`, curly quotes to straight ones, odd spaces to a space, `≠` to `!=`, `½` to `1/2`, zero-width characters to nothing. crates/edit/src/text.rs:284, packages/coding-agent/src/edit/normalize.ts:27

### Edit: patch mode

- [x] FILE-275 (P2) `edit.mode: patch` takes a path, an `op` (`create`, `delete`, `update`, default `update`), an optional rename and a diff; any other op fails with "Invalid patch operation: X". crates/edit/src/modes/patch.rs:57
- [x] FILE-276 (P2) Hunks start with `@@` or `@@ anchor`; rows start with space, `+` or `-`. A nested anchor may be written as several lines or as space-separated names and is resolved from the outside in. crates/edit/src/modes/patch.rs:734
- [x] FILE-277 (P2) Old lines are located in this order: exact, without trailing blanks, trimmed, without comment prefix, Unicode-folded, prefix, substring, fuzzy, dominant fuzzy, character-level. The first strategy with a hit wins. crates/edit/src/modes/patch.rs:538
- [x] FILE-278 (P2) If no strategy hits, the hunk is retried in reduced shapes: common context trimmed, duplicate rows removed, collapsed, single line. crates/edit/src/modes/patch.rs:494
- [x] FILE-279 (P2) Several equal places are settled by the line hint of the hunk header when one lies within 200 lines of it; otherwise "Found N matches for the text in <p>…" is returned. crates/edit/src/modes/patch.rs:36, crates/edit/src/modes/patch.rs:1182, crates/edit/src/modes/patch.rs:1209
- [x] FILE-280 (P2) A missing anchor fails with "Failed to find context '…' in <p>"; an ambiguous one with "Found N matches for context '…' in <p>." and the matching strategy. crates/edit/src/modes/patch.rs:1043
- [x] FILE-281 (P2) Missing old lines fail with "Failed to find expected lines in <p>:", the lines, and "Closest match (N% similar) near line L:". crates/edit/src/modes/patch.rs:1218
- [x] FILE-282 (P2) A line hint of 0 fails with "Line hint 0 is out of range for <p> (line numbers start at 1)"; an insertion hint past the end names the valid range. crates/edit/src/modes/patch.rs:978, crates/edit/src/modes/patch.rs:1061
- [x] FILE-283 (P2) A hunk whose old row is only part of a file line is refused with "Refusing partial-line match in <p> at line L: the file line also contains …". crates/edit/src/modes/patch.rs:955
- [x] FILE-284 (P2) Two hunks that touch the same lines fail with "Overlapping hunks detected in <p> at lines a and b…". crates/edit/src/modes/patch.rs:1323
- [x] FILE-285 (P2) Loose matches are reported as warnings: "Dominant fuzzy match selected in <p> near line L (N% similar)." and "Inexact match in <p> near line L: matched via X strategy…". crates/edit/src/modes/patch.rs:1234, crates/edit/src/modes/patch.rs:1247
- [x] FILE-286 (P2) A hunk without old rows is inserted after its anchor, at its line hint, or at the end of the file. crates/edit/src/modes/patch.rs:1057
- [x] FILE-287 (P2) New rows are re-indented to the file (tabs to spaces or back, common offset) when the match was found with other indentation. crates/edit/src/modes/patch.rs:152
- [x] FILE-288 (P2) `create` writes the diff text with one final newline and may overwrite an existing file in patch mode. crates/edit/src/modes/patch.rs:1798, crates/edit/src/modes/patch.rs:2036
- [x] FILE-289 (P2) `update` on a missing file fails with "File not found: X"; an update diff without hunks with "Diff contains no hunks"; an empty path with "Patch path is required"; no effect at all with "No files were modified." crates/edit/src/modes/patch.rs:1827, crates/edit/src/modes/patch.rs:1858, crates/edit/src/modes/patch.rs:2021, crates/edit/src/modes/patch.rs:2028
- [x] FILE-290 (P2) A rename to the same path fails with "rename path is the same as source path"; onto an existing file with "Cannot rename A to B: destination already exists." crates/edit/src/modes/patch.rs:1641, crates/edit/src/modes/patch.rs:1644
- [x] FILE-291 (P2) An update keeps whether the file ended with a newline. crates/edit/src/modes/patch.rs:1623
- [x] FILE-292 (P2) A file that is not valid UTF-8 can still be deleted. crates/edit/src/modes/patch.rs:1831
- [x] FILE-293 (P2) Several entries for one file are applied in order, each on the result of the one before, and answered as one result. crates/edit/src/modes/patch.rs:2040
- [x] FILE-294 (P2) Pasted wrappers and git metadata (`diff --git`, `index`, `---`, `+++`, mode and rename lines, `*** …` markers) around a diff are ignored. crates/edit/src/diff_string.rs:21, crates/edit/src/diff_string.rs:847

### Edit: apply_patch mode

- [x] FILE-295 (P2) `edit.mode: apply_patch` takes one text between `*** Begin Patch` and `*** End Patch` with `*** Add File:`, `*** Update File:` (optional `*** Move to:`) and `*** Delete File:` sections; on models with free-form tools the Lark grammar `apply_patch.lark` is sent. crates/edit/src/modes/apply_patch.rs:121
- [x] FILE-296 (P2) A shell heredoc wrapper (`<<EOF` … `EOF`, also quoted) around the envelope is removed first. crates/edit/src/modes/apply_patch.rs:121
- [x] FILE-297 (P2) A missing envelope fails with "The first line of the patch must be '*** Begin Patch'" or "The last line of the patch must be '*** End Patch'". crates/edit/src/modes/apply_patch.rs:135, crates/edit/src/modes/apply_patch.rs:142
- [x] FILE-298 (P2) "Line N: Update file hunk for path 'p' is empty" is returned for an update without rows, unless it only moves the file. crates/edit/src/modes/apply_patch.rs:207, crates/edit/src/modes/apply_patch.rs:218
- [x] FILE-299 (P2) An unknown header line fails with "Line N: '…' is not a valid hunk header. Valid hunk headers: …". crates/edit/src/modes/apply_patch.rs:233
- [x] FILE-300 (P2) Adding a file that exists fails with "Cannot create p: file already exists. Use *** Update File to modify it in place." crates/edit/src/modes/apply_patch.rs:471, crates/edit/src/modes/patch.rs:1781
- [x] FILE-301 (P2) Later sections see the results of earlier ones (add then update, move then update) before anything is written to disk. crates/edit/src/modes/apply_patch.rs:320
- [x] FILE-302 (P2) Rows are matched only exactly, without trailing blanks, trimmed or Unicode-folded, in file order; `*** End of File` prefers the place at the end. crates/edit/src/modes/patch.rs:1336
- [x] FILE-303 (P2) A mismatch names the hunk as "(hunk i of n)", shows "Closest match near line L, k of n lines differ:" with up to 3 expected/actual rows, or "They match at line L, before this hunk's search starts…" when the hunks are out of order. crates/edit/src/modes/patch.rs:1413
- [ ] FILE-304 (P2) With several files an error starts with the file it belongs to; success reads "Success. Updated the following files:" with `A`, `M` or `D` and the path per line. crates/edit/src/modes/apply_patch.rs:255, crates/edit/src/modes/apply_patch.rs:304
- [x] FILE-305 (P3) While the patch streams in, the raw hunks are shown per file as a preview. crates/edit/src/modes/apply_patch.rs:507

### Edit: files and safety

- [x] FILE-306 (P1) All targets of a call are computed first and written afterwards; one failing file means nothing is written. crates/edit/src/session.rs:343
- [x] FILE-307 (P1) The result shows `[path]` (or `[path#TAG]` in hashline mode) and the changed region as `line:text` rows with new line numbers; removed lines are counted but not shown. Runs of added lines are cut to 20 rows with `…`. crates/edit/src/session.rs:137, crates/edit/src/session.rs:521, crates/edit/src/diff_string.rs:744
- [x] FILE-308 (P1) A deletion answers "Deleted <p>", a rename adds "Moved to <p>", warnings follow under "Warnings:", several files are separated by a blank line. crates/edit/src/session.rs:526, crates/edit/src/session.rs:542, crates/edit/src/session.rs:569, crates/edit/src/session.rs:132
- [x] FILE-309 (P1) The byte-order mark and the line ending of the file (decided by the first line break) are kept; matching is done on LF text. crates/edit/src/files.rs:52, packages/coding-agent/src/edit/normalize.ts:4
- [x] FILE-310 (P1) A directory, socket, device or pipe is refused with "Cannot edit 'p': it is a <kind>, not a regular file or directory." crates/edit/src/files.rs:238
- [x] FILE-311 (P1) A path that does not exist is recovered when exactly one file in the working folder ends with the given path; otherwise the miss is reported. crates/edit/src/path_policy.rs:523
- [x] FILE-312 (P1) Paths are cleaned before use: leading `@` or `:`, odd Unicode spaces, `file://` with percent codes, `~`, and a pasted `[path#TAG]` header are understood. crates/edit/src/path_policy.rs:294, crates/edit/src/path_policy.rs:359
- [x] FILE-313 (P2) A path that looks like an unknown URL scheme fails with "Unknown URI-like edit target 'X'. Did you mean 'Y'? Prefix the path with './' to edit it as a filesystem path." crates/edit/src/path_policy.rs:282
- [ ] FILE-314 (P2) An internal URL without a file behind it fails with "No local file backs <url>". crates/edit/src/path_policy.rs:52
- [x] FILE-315 (P2) With `edit.blockAutoGenerated` on, generated files are refused with "Cannot modify auto-generated file: <p>" and the marker that was found. File names: `zz_generated.*`, `*_pb2.py`, `*_pb2_grpc.py`, `*.swagger.json`, `*.pb.{go,cc,h,c}`, `*.gen.{go,ts,js,py}`. crates/edit/src/path_policy.rs:261, crates/edit/src/path_policy.rs:566, packages/coding-agent/src/edit/settings.ts:149
- [x] FILE-316 (P2) Generated files are also recognised by a comment in the first 40 lines or 1024 bytes: `@generated`, "code generated by", "do not edit", "this file was automatically generated", "generated by" plus one of 19 known tools. crates/edit/src/path_policy.rs:593, crates/edit/src/path_policy.rs:694, crates/edit/src/path_policy.rs:753
- [x] FILE-317 (P2) When the written file differs from what the edit produced (a formatter ran), the result warns about it so that the model re-reads. crates/edit/src/session.rs:600
- [ ] FILE-318 (P2) Edit arguments cut off in transit are refused with "Edit arguments were incomplete" and nothing is written. crates/edit/src/session.rs:352
- [ ] FILE-319 (P2) Every failed edit carries a machine-readable kind: parse, apply, invalid_utf8, no_match, plan_mode, unresolved_url, io, write_failed, stale_tag, unknown_tag, other_file_tag, missing_tag, header_only, unseen_lines, out_of_range, ambiguous_boundary, no_change, file_not_found. crates/edit/src/error.rs:98
- [x] FILE-320 (P2) In sloppy, hashline and magic mode one call may only touch files of one repository; otherwise "Nothing was edited: `x` is outside the repository of `y`, the first file of this call. If you meant to edit it, use a separate edit call. …". packages/coding-agent/src/edit/payload-scope.ts:73
- [x] FILE-321 (P2) Editing a file in another worktree of the session's repository adds "Edited worktree: <branch> (session: <branch>)"; moves say "moved A → B", "moved to B" or "moved from A". packages/coding-agent/src/edit/checkout-notice.ts:79
- [ ] FILE-322 (P3) A remote text resource (for example over `ssh://`) is edited through a local copy under the temp folder `omp-remote-edit/<hash>/<name>` and written back through its handler. packages/coding-agent/src/edit/remote-mirror.ts:58

### Edit: snapshot store

- [ ] FILE-323 (P2) A session keeps text versions for edits: 256 paths, 4 versions per path, 64 issued tags per path, 64 MiB in total, files up to 4 MiB with their text, tags for files up to 64 MiB. crates/edit/src/store.rs:15
- [x] FILE-324 (P2) Read, search and edit results record which lines the model has seen; a new version of the file inherits the seen lines that did not shift. crates/edit/src/store.rs:734
- [x] FILE-325 (P2) A move carries the stored versions of the file to the new path. crates/edit/src/store.rs:592
- [x] FILE-326 (P2) The third identical edit without effect on one file is refused instead of answered softly. crates/edit/src/store.rs:41, crates/edit/src/modes/hashline/patcher.rs:75

### Edit: diffs

- [x] FILE-327 (P1) The diff shown to the user has rows `+N|text`, `-N|text`, ` N|text`; removed and context rows carry old line numbers, added rows new ones. Two context lines surround a change, a blank row marks a gap. crates/edit/src/diff_string.rs:79, crates/edit/src/diff_string.rs:276
- [x] FILE-328 (P2) The diff also shows the opening or closing line of the block around a change, found by syntax tree or, without a grammar, by scanning brackets outside strings and comments. crates/edit/src/diff_string.rs:188, crates/edit/src/diff_string.rs:466, crates/edit/src/diff_string.rs:529
- [x] FILE-329 (P2) The unified form uses 3 context lines, `@@ -a,b +c,d @@` headers with numbered rows, and "\ No newline at end of file". crates/edit/src/diff_string.rs:389

### Edit: hashline format

- [x] FILE-330 (P2) `edit.mode: hashline` takes a text of sections `[PATH#TAG]` with ops below; the tag is the 4-digit hex tag printed by `read`, `grep` or the last edit. Prompt `hashline.md`, grammar `hashline.lark`; a short prompt `hashline-compact.md` exists. crates/edit/src/modes/hashline/mod.rs:68, crates/edit/src/modes/hashline/tokenizer.rs:568
- [x] FILE-331 (P2) `PUT N.=M:` replaces lines N to M with the following `+` rows; `PUT N:` or `PUT N.=N:` one line. Line numbers always mean the file as it was read, not shifted by earlier hunks. crates/edit/src/modes/hashline/tokenizer.rs:433, crates/edit/src/modes/hashline/apply.rs:1145
- [x] FILE-332 (P2) `PUT <N:` inserts before N, `PUT >N:` after N, `PUT <1:` at the top, `PUT >$:` at the end (before the final newline). crates/edit/src/modes/hashline/tokenizer.rs:433, crates/edit/src/modes/hashline/apply.rs:1222
- [x] FILE-333 (P2) `PUT N*:` replaces the syntax block that starts on line N, `PUT >N*:` inserts after it, `CUT N*` deletes it. crates/edit/src/modes/hashline/block.rs:109
- [x] FILE-334 (P2) `CUT N.=M` deletes lines and keeps them in a register; `CUT N.=M @name` in a named one (1 to 64 letters, digits, `_`, `-`). crates/edit/src/modes/hashline/tokenizer.rs:391, crates/edit/src/modes/hashline/clipboard.rs:107
- [ ] FILE-335 (P2) `PUT <N @name`, `PUT >N @name`, `PUT N.=M @name` and `PUT N* @name` paste a register; `PUT >N` without colon pastes the unnamed one. crates/edit/src/modes/hashline/parser.rs:516, crates/edit/src/modes/hashline/clipboard.rs:146
- [x] FILE-336 (P2) Named registers survive between calls and work across files; the unnamed one is cleared after each call. crates/edit/src/store.rs:60, crates/edit/src/modes/hashline/messages.rs:755
- [x] FILE-337 (P2) `REM` deletes the file, `MV DEST` renames it after the other ops of its section; quotes around the destination are removed. crates/edit/src/modes/hashline/tokenizer.rs:511
- [x] FILE-338 (P2) `*** Begin Patch` / `*** End Patch` around the text are optional; everything after `*** End Patch` or `*** Abort` is ignored. crates/edit/src/modes/hashline/input.rs:389, crates/edit/src/modes/hashline/input.rs:455
- [x] FILE-339 (P2) Range separators are lenient: `5-9`, `5..9`, `5…9`, `5 9` and `5.=9` mean the same. crates/edit/src/modes/hashline/tokenizer.rs:352
- [x] FILE-340 (P2) Sections of the same file are merged into one; different tags for the same file fail with "Conflicting hashline snapshot tags for <p>: #A and #B. Re-read the file and retry with one current header." crates/edit/src/modes/hashline/input.rs:506
- [x] FILE-341 (P2) `CUT` or register pastes in a file whose sections alternate with another file's are refused (they would run in another order). crates/edit/src/modes/hashline/messages.rs:818
- [x] FILE-342 (P2) An absolute path below the working folder is shortened to a relative one; `Update File:`-like labels and `*` before the path are dropped. crates/edit/src/modes/hashline/input.rs:282, crates/edit/src/modes/hashline/input.rs:61

### Edit: hashline repairs

- [x] FILE-343 (P2) Body rows without `+` are accepted with the warning "Auto-prefixed bare body row(s) with `+`. Body rows must be `+TEXT` literal lines." crates/edit/src/modes/hashline/parser.rs:365, crates/edit/src/modes/hashline/messages.rs:222
- [x] FILE-344 (P2) A pasted row `N:TEXT` outside a hunk replaces line N with a warning; the same number twice is refused. crates/edit/src/modes/hashline/parser.rs:413, crates/edit/src/modes/hashline/messages.rs:245
- [x] FILE-345 (P2) A bare `N.=M:` counts as `PUT N.=M:` with a warning; an empty `PUT N.=M:` deletes with a warning; a colon after `CUT` is ignored with a warning. crates/edit/src/modes/hashline/parser.rs:401, crates/edit/src/modes/hashline/messages.rs:279, crates/edit/src/modes/hashline/messages.rs:287
- [x] FILE-346 (P2) `-old` rows next to `+new` rows are dropped with a warning; `- item` list rows are kept as text with a warning; only `-` rows are refused. crates/edit/src/modes/hashline/parser.rs:542
- [x] FILE-347 (P2) Copied elision rows from `read` output are skipped with a warning. crates/edit/src/modes/hashline/parser.rs:365, crates/edit/src/modes/hashline/prefixes.rs:97
- [x] FILE-348 (P2) A `+` row that is itself a valid op is written as text and reported in a warning. crates/edit/src/modes/hashline/messages.rs:269
- [x] FILE-349 (P2) Two hunks for exactly the same range keep the last one with a warning; other overlaps fail with "anchor line N is already targeted by another hunk on line M. …". crates/edit/src/modes/hashline/parser.rs:623
- [x] FILE-350 (P2) A range that ends before it starts is refused with an explanation, a corrected count form and, if a block starts there, the block form. crates/edit/src/modes/hashline/messages.rs:168
- [x] FILE-351 (P2) `apply_patch` markers, unified-diff headers and headers without a verb are refused with the matching hashline form in the text. crates/edit/src/modes/hashline/parser.rs:805
- [x] FILE-352 (P2) A range over 100,000 lines is refused. crates/edit/src/modes/hashline/parser.rs:26

### Edit: hashline tags and seen lines

- [x] FILE-353 (P2) A header without ops fails with "Edit rejected for <p>: no ops follow the header; …" and the current tag; a header without tag with "the header needs this file's current tag, #X". crates/edit/src/modes/hashline/mismatch.rs:277, crates/edit/src/modes/hashline/mismatch.rs:153
- [x] FILE-354 (P2) A tag never issued fails with "hash #X is not from this session."; a stale one with "file changed between read and edit.", the current tag, moved lines as `12-14→15-17`, changed and removed lines, and the current rows around the anchors marked `*`. crates/edit/src/modes/hashline/mismatch.rs:101
- [x] FILE-355 (P2) A tag issued for another file is refused with the name of that file. crates/edit/src/modes/hashline/mismatch.rs:311
- [x] FILE-356 (P2) A stale tag still applies when the anchored lines are unchanged and can be mapped to the current file; the result warns "Recovered from a stale file hash …" or "Recovered by remapping stale line anchors …". crates/edit/src/modes/hashline/recovery.rs:587, crates/edit/src/modes/hashline/messages.rs:873
- [x] FILE-357 (P2) Recovery is refused when the lines now sit in another block, when the body fits the lines at the old numbers better, or when the result no longer parses. crates/edit/src/modes/hashline/recovery.rs:418, crates/edit/src/modes/hashline/recovery.rs:522, crates/edit/src/modes/hashline/recovery.rs:630
- [x] FILE-358 (P2) Edits only at the top or end of the file apply despite a stale tag, with a warning. crates/edit/src/modes/hashline/patcher.rs:792
- [x] FILE-359 (P2) A path that does not exist is corrected when a file of the same name was read under that tag, with a warning. crates/edit/src/modes/hashline/patcher.rs:868
- [x] FILE-360 (P2) With `edit.enforceSeenLines` (default true) an edit of lines the model was never shown is refused; the answer shows those lines (up to 40, with 2 lines around) and counts them as read, so the same edit works when sent again. crates/edit/src/modes/hashline/patcher.rs:524, crates/edit/src/modes/hashline/messages.rs:972
- [x] FILE-361 (P2) Lines wider than the display limit count as unseen until they were read with `:raw`. crates/edit/src/modes/hashline/patcher.rs:496, crates/edit/src/modes/hashline/messages.rs:954
- [x] FILE-362 (P2) An edit without effect answers with the text "… parsed and applied cleanly, but produced no change …"; the third time with "STOP. …" as an error. crates/edit/src/modes/hashline/patcher.rs:65, crates/edit/src/modes/hashline/patcher.rs:75

### Edit: hashline boundaries

- [x] FILE-363 (P2) A body that repeats the lines just outside its range is refused when it would duplicate or lose lines; the text names the lines and the range to use instead. crates/edit/src/modes/hashline/apply.rs:418, crates/edit/src/modes/hashline/apply.rs:1359
- [x] FILE-364 (P2) If the file parsed before and would not after the edit, and one small change of the range makes it parse, the edit is refused with that range ("Edit rejected: the file parses now but would not after this edit as written"). crates/edit/src/modes/hashline/apply.rs:807, crates/edit/src/modes/hashline/messages.rs:646
- [x] FILE-365 (P2) An insertion that breaks the file but fits past the closing brackets, inside the block or after it is refused with the line to use. crates/edit/src/modes/hashline/apply.rs:984
- [x] FILE-366 (P2) If no better reading exists the edit is applied with a warning naming the first syntax error near the edited lines. crates/edit/src/modes/hashline/apply.rs:1324, crates/edit/src/modes/hashline/messages.rs:698
- [x] FILE-367 (P2) A block op on a line that starts no block fails with the reason (blank, closing line, no grammar, embedded script), the next or enclosing block and the lines around; after-block inserts fall back to a plain insert with a warning. crates/edit/src/modes/hashline/block.rs:129, crates/edit/src/modes/hashline/messages.rs:338
- [x] FILE-368 (P2) A block op on a one-line statement is refused and names the plain form and the enclosing block. crates/edit/src/modes/hashline/messages.rs:1071
- [x] FILE-369 (P2) Successful block ops add a line such as "PUT 5*: → resolved lines 5-12 (8 lines)". crates/edit/src/modes/hashline/patcher.rs:843
- [x] FILE-370 (P2) An empty named register pastes nothing with a warning at a gap and is an error over a range; two pending unnamed cuts make an unnamed paste ambiguous and an error. crates/edit/src/modes/hashline/clipboard.rs:56
- [x] FILE-371 (P2) A line beyond the end fails with "Line N does not exist (file has M lines)". crates/edit/src/modes/hashline/apply.rs:117

### Edit: notebooks

- [x] FILE-372 (P2) An `.ipynb` file is edited as text with one marker line per cell, `# %% [code] cell:0`; the edited text is turned back into cells. crates/edit/src/notebook.rs:182, crates/edit/src/notebook.rs:279
- [x] FILE-373 (P2) A marker with a known cell number keeps that cell's metadata, id and outputs; a marker without number or with a used one makes a new cell (with a fresh id from nbformat 4.5 on). crates/edit/src/notebook.rs:303, crates/edit/src/notebook.rs:334
- [x] FILE-374 (P2) A cell changed to markdown or raw loses `outputs` and `execution_count`; one changed to code gets empty ones. crates/edit/src/notebook.rs:321
- [x] FILE-375 (P2) Source lines that look like a marker are escaped with an extra `%` and restored on save. crates/edit/src/notebook.rs:105, crates/edit/src/notebook.rs:122
- [x] FILE-376 (P2) Notebooks are written with one-space indentation in JavaScript's JSON number and string form. crates/edit/src/notebook.rs:523, crates/edit/src/notebook.rs:383
- [x] FILE-377 (P2) Text without a leading marker fails with "Invalid notebook editable representation for <p>: expected first line to be …"; broken notebooks name the reason and the cell. crates/edit/src/notebook.rs:19

### Edit: magic mode

- [ ] FILE-378 (P3) `edit.mode: magic` takes `# path` lines followed by a description of the change; a second model (`edit.magic.model`, else the `smol` role) makes the change in a draft with `replace`, `read` and `search`. packages/coding-agent/src/edit/magic.ts:108, packages/coding-agent/src/edit/magic.ts:367
- [ ] FILE-379 (P3) The second model gets at most 12 turns, 120 s and 16,384 output tokens; it must answer `DONE`, or `CANNOT: <reason>`, which fails with "No change was made to <p>: <reason>". packages/coding-agent/src/edit/magic.ts:55, packages/coding-agent/src/edit/magic.ts:295
- [ ] FILE-380 (P3) A draft that no longer parses while the file did is sent back to the second model for repair instead of being written. packages/coding-agent/src/edit/magic.ts:301
- [ ] FILE-381 (P3) Several files run at the same time, are written one after the other, and a failed one is reported as "[path] not applied: <reason>" while the others stand. packages/coding-agent/src/edit/magic.ts:513
- [ ] FILE-382 (P3) Large files are shown to the second model in excerpts around the names, quotes and line numbers of the description. packages/coding-agent/src/edit/magic-view.ts:93

### Edit: after the write

- [ ] FILE-383 (P2) With `edit.autoRepair.enabled` (default false) an edit that breaks the syntax is repaired by the `smol` model: 2 attempts, 20 s, a region of up to 150 lines; the result says "Note: <p> stopped parsing after this edit; an automatic syntax repair (<model>) was applied on top:" with the diff. packages/coding-agent/src/edit/auto-repair.ts:358, packages/coding-agent/src/edit/index.ts:952
- [x] FILE-384 (P2) In an editor session over ACP, writes go through the editor unless the target is an internal URL, a sandbox file or the plan; if the disk stays unchanged the tool says "write through the editor appeared successful but file content did not change on disk: <p>". packages/coding-agent/src/tools/acp-bridge.ts:10, packages/coding-agent/src/tools/acp-bridge.ts:78
- [ ] FILE-385 (P2) Files changed by a shell command are shown as change cards: new files as writes, others as diffs; at most 32 cards, 64 KiB each ("… (truncated)"), 256 KiB together, moves paired by content. packages/coding-agent/src/tools/file-changes.ts:23, packages/coding-agent/src/tools/file-changes.ts:108
- [ ] FILE-386 (P3) The repair is not written if the file changed or vanished meanwhile, or if it only undoes the edit. packages/coding-agent/src/edit/auto-repair.ts:323, packages/coding-agent/src/edit/auto-repair.ts:449
- [ ] FILE-387 (P3) With `edit.blackbox.enabled` (default false) every edit that breaks the syntax is appended to `edit-blackbox.jsonl` in the agent folder with before, after, model, mode and arguments. packages/coding-agent/src/edit/blackbox.ts:25

### Tool interceptor

- [ ] FILE-388 (P2) `toolInterceptor.enabled` (default false) blocks tool calls by rules: tool name globs plus a regular expression on the arguments, or a `question` that a model answers within 3 s; if the model fails the call goes through. packages/coding-agent/src/tools/tool-interceptor.ts:237, packages/coding-agent/src/tools/settings.ts:545
- [ ] FILE-389 (P2) A blocked call returns the rule's message plus " (Suggested tool: `x`)" or "Use the `x` tool instead."; a rule only applies when its suggested tool is available. packages/coding-agent/src/tools/tool-interceptor.ts:120, packages/coding-agent/src/tools/tool-interceptor.ts:141

### grep: call and scope

- [x] FILE-390 (P1) Tool `grep` takes `pattern` (required), `path`, `case` (default true: case-sensitive), `gitignore` (default true), `skip`; a wrong `skip` fails with "Skip must be a non-negative number", an empty pattern with "Pattern must not be empty". packages/coding-agent/src/tools/grep.ts:72, packages/coding-agent/src/tools/grep.ts:561
- [x] FILE-391 (P1) `path` is a list separated by `;` of files, folders, globs or URLs; without it the working folder is searched. Hidden files are searched too. packages/coding-agent/src/tools/grep.ts:571, packages/coding-agent/src/tools/grep.ts:740
- [x] FILE-392 (P1) A bare glob `*.ts` matches at any depth, `dir/*.ts` only direct children, `dir/**/*.ts` recursively. crates/xfs/src/glob.rs:1, packages/coding-agent/src/prompts/tools/grep.md:3
- [x] FILE-393 (P1) An entry `!glob` excludes files and folders below the searched paths, unless a file of that literal name exists. packages/coding-agent/src/tools/search-exclusions.ts:23, packages/coding-agent/src/tools/search-exclusions.ts:58
- [x] FILE-394 (P1) Missing paths among several are skipped with "Skipped missing paths: a, b"; if all are missing the call fails with "Path not found: …; list each target in the semicolon-delimited `path`". packages/coding-agent/src/tools/grep.ts:673, packages/coding-agent/src/tools/grep.ts:1077
- [x] FILE-395 (P1) Searching the file system root is refused with the text of `root-search-refused.md`. packages/coding-agent/src/prompts/tools/root-search-refused.md:1
- [x] FILE-396 (P2) A line range on one file (`src/foo.ts:50-100`) limits matches and context to it; on a folder "Line-range selector requires a single file: x is a directory", on a glob "Line-range selector requires a single file, not a glob: x". packages/coding-agent/src/tools/grep.ts:250, packages/coding-agent/src/tools/grep.ts:658
- [x] FILE-397 (P2) A member of an archive (`x.zip:dir/a.txt`) is searched as text; binary, non-UTF-8 or unreadable members are listed as skipped, and the call fails if nothing else is left. packages/coding-agent/src/tools/grep.ts:290, packages/coding-agent/src/tools/grep.ts:604
- [x] FILE-398 (P2) A web address in `path` is fetched like `read` does and its text searched; internal URLs are searched through their files or rendered text. packages/coding-agent/src/tools/grep.ts:626, packages/coding-agent/src/tools/grep.ts:161
- [x] FILE-399 (P2) Jupyter notebooks are searched in their cell text form, with the line numbers `read` shows. packages/coding-agent/src/tools/grep.ts:832

### grep: patterns

- [x] FILE-400 (P1) Patterns use Rust regular expressions; if that fails to compile, PCRE2 is used (look-around, back-references). crates/xfs/src/grep/engine.rs:135
- [x] FILE-401 (P1) `{` and `}` that are no repetition are taken literally, so `interface{}` or `${x}` work unescaped. crates/xfs/src/grep/engine.rs:231
- [x] FILE-402 (P2) Unbalanced parentheses are escaped and tried again; a pattern still invalid is searched as plain text with the note "[Invalid regex (<reason>); searched as literal text]". crates/xfs/src/grep/engine.rs:151, packages/coding-agent/src/tools/grep.ts:1079
- [x] FILE-403 (P2) A pattern containing a newline or `\n` switches to multi-line matching. packages/coding-agent/src/tools/grep.ts:618
- [x] FILE-404 (P2) `^` and `$` match at line ends in both engines; PCRE2 works in Unicode mode. crates/xfs/src/grep/engine.rs:175, crates/xfs/src/grep/engine.rs:195

### grep: limits and output

- [x] FILE-405 (P1) Results of a folder search are grouped as a path tree: `# dir/`, `## file.ts`, then rows `*12:text` for matches and ` 11:text` for context; a gap is `...`. Without edit tags the separator is `|`. packages/coding-agent/src/tools/grouped-file-output.ts:42, packages/coding-agent/src/tools/match-line-format.ts:5, packages/coding-agent/src/tools/grep.ts:1210
- [x] FILE-406 (P1) With edit tags on, the file line ends in `#TAG` (single file: `[path#TAG]`), and the shown lines count as seen for later edits. packages/coding-agent/src/tools/grep.ts:1158, packages/coding-agent/src/tools/grouped-file-output.ts:112, packages/coding-agent/src/tools/grep.ts:1349
- [x] FILE-407 (P1) A page shows 20 files; more give "Showing files 1-20 of N. Use skip=20 for the next page, or narrow paths/pattern." packages/coding-agent/src/tools/grep.ts:84, packages/coding-agent/src/tools/grep.ts:1017
- [x] FILE-408 (P1) At most 10 matches per file in a multi-file search and 50 in one file; the notice names the files cut and how to see more. packages/coding-agent/src/tools/grep.ts:87, packages/coding-agent/src/tools/grep.ts:1256
- [x] FILE-409 (P1) No match answers "No matches found"; a page past the end "No more results (N files total; skip=M is past the end)". packages/coding-agent/src/tools/grep.ts:1098
- [x] FILE-410 (P2) If only ignored files match, the answer adds "Gitignored files match (e.g. x); pass `gitignore: false` to search them." (extra check limited to 5 s). packages/coding-agent/src/tools/grep.ts:1110
- [x] FILE-411 (P2) At most 2,000 matches are collected; the file count then ends in `+`. packages/coding-agent/src/tools/grep.ts:95, packages/coding-agent/src/tools/grep.ts:991
- [ ] FILE-412 (P2) Of a file over 4 MiB only the first 4 MiB are searched, after all other files; a multi-line search says so. crates/xfs/src/grep/mod.rs:18, packages/coding-agent/src/tools/grep.ts:1028
- [x] FILE-413 (P2) Files with a zero byte in the first 64 KiB are skipped in folder searches and listed as "Binary files also match (name one as `path` to search it as text): …"; a file named directly is always searched as text. crates/xfs/src/grep/mod.rs:9, packages/coding-agent/src/tools/grep.ts:1062
- [x] FILE-414 (P2) Long lines are cut to a window around the first match, with ` [col N]` appended. crates/xfs/src/grep/render.rs:1, packages/coding-agent/src/tools/grep.ts:1230
- [ ] FILE-415 (P2) A search over 30 s fails with "Grep timed out after 30s; narrow paths or pattern, or scope with `glob` first". packages/coding-agent/src/tools/grep.ts:105, packages/coding-agent/src/tools/grep.ts:822
- [x] FILE-416 (P2) Text over the byte limit is cut from the end; the notices always fit. packages/coding-agent/src/tools/grep.ts:1280
- [x] FILE-417 (P2) `grep.contextBefore` and `grep.contextAfter` (default 0) add context lines. packages/coding-agent/src/tools/grep.ts:613, packages/coding-agent/src/tools/settings.ts:733
- [x] FILE-418 (P2) Results come in path order and are the same on every run. crates/xfs/src/grep/mod.rs:14

### glob

- [x] FILE-419 (P1) Tool `glob` takes `path`, `hidden` (default true), `gitignore` (default true), `limit` (default and maximum 200); an unknown argument fails with "glob has no `x` argument; put the glob in `path`". packages/coding-agent/src/tools/glob.ts:39, packages/coding-agent/src/tools/glob.ts:220, packages/coding-agent/src/tools/glob.ts:326
- [x] FILE-420 (P1) Results are newest first, printed as a tree grouped by folder; folders end in `/`. packages/coding-agent/src/tools/glob.ts:381, packages/coding-agent/src/tools/glob.ts:700
- [x] FILE-421 (P1) Nothing found answers "No files found matching pattern". packages/coding-agent/src/tools/glob.ts:369
- [x] FILE-422 (P1) A missing path fails with "Path not found: x"; several missing with "None of the N paths exist:" and a list; some missing are noted as skipped. packages/coding-agent/src/tools/glob.ts:295, packages/coding-agent/src/tools/glob.ts:541
- [x] FILE-423 (P1) `node_modules` is skipped unless the pattern or path names it; `.git` appears only when a pattern segment names it. packages/coding-agent/src/tools/glob.ts:635, crates/natives/src/glob.rs:8
- [x] FILE-424 (P2) A `pattern` argument that models send by habit is accepted and joined with `path`. packages/coding-agent/src/tools/glob.ts:49, packages/coding-agent/src/tools/glob.ts:227
- [ ] FILE-425 (P2) After 5 s the matches so far are returned with a note that they are incomplete; without any, the text says that this is no proof of absence. packages/coding-agent/src/tools/glob.ts:54, packages/coding-agent/src/tools/glob.ts:98
- [x] FILE-426 (P2) `{a,b}` alternates, `{rule}*.md` without comma is literal, `[*]` matches a star, backslashes become `/`. crates/xfs/src/glob.rs:7, packages/coding-agent/src/prompts/tools/glob.md:3
- [x] FILE-427 (P2) Globs separated by spaces are split when each starts like a glob or a folder; the answer mentions the split if nothing was found. packages/coding-agent/src/tools/glob.ts:345
- [x] FILE-428 (P2) A trailing `/` returns folders only. packages/coding-agent/src/tools/glob.ts:479
- [ ] FILE-429 (P2) While searching, matches appear in the interface every 200 ms at most. packages/coding-agent/src/tools/glob.ts:568
- [ ] FILE-430 (P2) A listing cut at the limit says so and, at the maximum, suggests narrowing instead of a larger limit. packages/coding-agent/src/tools/glob.ts:403

### Ignore rules and walking

- [x] FILE-431 (P1) `.ignore` beats `.gitignore` beats `.git/info/exclude` beats git's global excludes; per kind the nearest folder with a matching rule decides, and within a file the last matching line. crates/xfs/src/ignore.rs:5
- [x] FILE-432 (P1) `.gitignore` also works outside a repository; the exclude file and the global file only inside one. crates/xfs/src/ignore.rs:14
- [x] FILE-433 (P1) Glob syntax: `?` one byte, `*` without `/`, leading `**/`, trailing `/**`, middle `/**/`, classes with `!` or `^`, `{a,b}` with empty alternatives, `\c` literal. crates/xfs/src/pattern.rs:1
- [x] FILE-434 (P2) Ignore files of parent folders up to the repository root apply too, except rules that would ignore the search root itself. crates/xfs/src/ignore.rs:17
- [x] FILE-435 (P2) In a linked worktree or submodule the exclude file of the real git folder is used. crates/xfs/src/ignore.rs:5
- [ ] FILE-436 (P2) Folder listings are reused between searches only while the folder's times and inode are unchanged and older than 50 ms; at most 64 MiB; never on network mounts. crates/xfs/src/walk/cache.rs:1
- [ ] FILE-437 (P2) Network mounts below a local search root are reported but not entered. crates/xfs/src/walk/tree.rs:14
- [ ] FILE-438 (P2) Cancelling a call stops the walk and the scan. crates/xfs/src/walk/mod.rs:9, crates/xfs/src/grep/mod.rs:20

### ast_grep

- [x] FILE-439 (P2) Tool `ast_grep` (`astGrep.enabled`, default false) searches with a code pattern `pat`, optional `lang`, `path`, `skip`; `$NAME` is one node, `$$$NAME` any number, the same name twice must be equal code. packages/coding-agent/src/tools/ast-grep.ts:121, packages/coding-agent/src/prompts/tools/ast-grep.md:6
- [x] FILE-440 (P2) Matches print with line numbers like grep, plus `meta: NAME=value` rows; past the limit "Result limit reached; narrow path or use skip=N for the next page." packages/coding-agent/src/tools/ast-grep.ts:289, packages/coding-agent/src/tools/ast-grep.ts:326
- [x] FILE-441 (P2) Without a match but with parse problems the answer is "No matches found. Parse issues mean the query may be mis-scoped; narrow `path` before concluding absence." and the problems. packages/coding-agent/src/tools/ast-grep.ts:256
- [x] FILE-442 (P2) An empty pattern fails with "`pat` must be a non-empty pattern". packages/coding-agent/src/tools/ast-grep.ts:190

### ast_edit

- [x] FILE-443 (P2) Tool `ast_edit` (`astEdit.enabled`, default true) takes `ops` of `pat`/`out` and `paths`; it only shows a proposal, which the model then applies or discards with `resolve <reason>` or `reject <reason>`. packages/coding-agent/src/tools/ast-edit.ts:175, packages/coding-agent/src/tools/ast-edit.ts:460, packages/coding-agent/src/prompts/tools/ast-edit.md:9
- [x] FILE-444 (P2) The proposal starts with a pending notice and lists the first line (120 characters) before and after each change under "file (N replacements)". packages/coding-agent/src/tools/ast-edit.ts:397, packages/coding-agent/src/tools/ast-edit.ts:575
- [x] FILE-445 (P2) Applying answers "Applied N replacements in M files." with new edit tags; if files changed meanwhile it is an error "Preview is stale / no longer matches; …". packages/coding-agent/src/tools/ast-edit.ts:546, packages/coding-agent/src/tools/ast-edit.ts:568
- [x] FILE-446 (P2) No match answers "No replacements made"; two ops with one pattern fail with "Duplicate rewrite pattern: x"; web addresses are refused. packages/coding-agent/src/tools/ast-edit.ts:287, packages/coding-agent/src/tools/ast-edit.ts:307, packages/coding-agent/src/tools/ast-edit.ts:366
- [x] FILE-447 (P2) At most 1,000 files are changed per call (`PI_MAX_AST_FILES`); beyond "Limit reached; narrow paths." packages/coding-agent/src/tools/ast-edit.ts:292, packages/coding-agent/src/tools/ast-edit.ts:449
- [x] FILE-448 (P2) Each file is parsed in its own language; a pattern changes only files in which it parses. packages/coding-agent/src/prompts/tools/ast-edit.md:1

### Syntax trees

- [x] FILE-449 (P1) Syntax-aware features know 57 languages by file extension, name or alias; without a grammar the plain behaviour is used. crates/ast/src/language/mod.rs:331, crates/ast/src/language/mod.rs:723
- [ ] FILE-450 (P2) Common grammars are built in; the others are downloaded once as WebAssembly from a fixed release and checked; if one is missing the tool names the language. crates/ast/src/language/mod.rs:508, crates/ast/src/language/wasm_grammars.rs:1, packages/coding-agent/src/tools/ast-grep.ts:254
- [x] FILE-451 (P2) The structural summary folds bodies of 4 lines or more and comments of 6 or more, then unfolds level by level towards a target number of visible lines with a hard ceiling of twice that. crates/ast/src/summary.rs:22, crates/ast/src/summary.rs:107
- [ ] FILE-452 (P2) A block starts at its opening line; a Rust attribute or doc comment and a first decorator include the item below; a closing line resolves to nothing. crates/ast/src/block.rs:1
- [ ] FILE-453 (P2) Parsed trees are kept for 12 files and 64 MiB at most, so repeated reads and edits of a large file stay fast. crates/ast/src/parse_cache.rs:1

### File watching and change tracking

- [ ] FILE-454 (P2) Folder watching reports created, changed, renamed and removed files in batches; a watched file survives being replaced or deleted and created again. crates/xfs/src/watch/mod.rs:15
- [ ] FILE-455 (P2) On Linux new subfolders are watched as they appear; after a queue overflow everything is scanned again. crates/xfs/src/watch/inotify.rs:1
- [ ] FILE-456 (P2) A command's file changes are found by comparing text before and after: files up to 4 MiB, 1,024 files, 32 MiB per command; temporary files that were created and removed are not reported. crates/vfs/src/changes.rs:1, crates/vfs/src/changes.rs:41
- [ ] FILE-457 (P3) Polling is available for file systems without notifications. crates/xfs/src/watch/poll.rs:1

### Internal URLs: addressing

- [ ] FILE-458 (P1) `read`, `write`, `grep`, `glob`, `edit` and shell commands accept `scheme://…` addresses besides paths; the scheme is case-insensitive, one-letter schemes (drive letters) and names with dots are not schemes. packages/coding-agent/src/internal-urls/parse.ts:36
- [ ] FILE-459 (P1) An unknown scheme answers "Unknown protocol: x://" and a second line "Supported: …" with every registered scheme. packages/coding-agent/src/internal-urls/router.ts:523
- [ ] FILE-460 (P1) Writing to a scheme without a write handler answers "x:// URLs are read-only for write; use the protocol-specific tool for mutations." packages/coding-agent/src/internal-urls/router.ts:543
- [x] FILE-461 (P1) A trailing line selector (`:10-20`, `:raw`) is split off only for schemes that declare line selectors; `mcp://` takes the whole text as the address. packages/coding-agent/src/internal-urls/router.ts:291, packages/coding-agent/src/internal-urls/mcp-protocol.ts:242
- [x] FILE-462 (P1) A tool that addresses whole files refuses a selector: "<tool> does not accept the trailing selector ":N" — it addresses a whole file. Remove ":N", or if the filename truly ends with it, percent-encode the ":" as %3A." packages/coding-agent/src/internal-urls/router.ts:292
- [ ] FILE-463 (P1) The system prompt lists only the schemes usable in this session (for example `ssh://` only when `ssh` is installed, `issue://` and `pr://` only when `gh` is available), each with its own short text. packages/coding-agent/src/internal-urls/router.ts:461, packages/coding-agent/src/internal-urls/ssh-protocol.ts:416, packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:489
- [x] FILE-464 (P1) `..` in a file-backed address is refused: "Path traversal (..) is not allowed in x:// URLs". packages/coding-agent/src/internal-urls/filesystem-resource.ts:73
- [x] FILE-465 (P1) A symbolic link that leads out of the scheme's root is refused: "x:// URL escapes x root: …", for reading and for creating. packages/coding-agent/src/internal-urls/filesystem-resource.ts:88
- [x] FILE-466 (P2) The host part keeps its upper and lower case and is percent-decoded. packages/coding-agent/src/internal-urls/parse.ts:92
- [x] FILE-467 (P2) A selector on a device address (`proc://`, …) is refused with the text "…on a device URL. Remove it." packages/coding-agent/src/internal-urls/router.ts:289
- [ ] FILE-468 (P2) An action that needs a real file on an address without one answers "Cannot <action> x:// URL: no local file backs <url>. Use `read <url>` to inspect it." packages/coding-agent/src/internal-urls/router.ts:352
- [x] FILE-469 (P2) `local:/x` with one slash and `<cwd>/local://x` are understood as `local://x`. packages/coding-agent/src/internal-urls/router.ts:216
- [ ] FILE-470 (P2) A scheme without a handler that an MCP server offers as a resource address is read through that server; `file`, `http` and `https` never are. packages/coding-agent/src/internal-urls/router.ts:480
- [ ] FILE-471 (P2) A shell command that mentions addresses needs the highest read permission among their schemes (`ssh://` reads count as exec). packages/coding-agent/src/internal-urls/router.ts:449, packages/coding-agent/src/internal-urls/ssh-protocol.ts:357
- [ ] FILE-472 (P2) A program that drives omp over RPC can register its own schemes; reads and, if declared writable, writes and edits go to it, without line selectors. packages/coding-agent/src/modes/rpc/host-uris.ts:39
- [x] FILE-473 (P2) Path parts in file-backed addresses may not be absolute: "Absolute paths are not allowed in x:// URLs". packages/coding-agent/src/internal-urls/filesystem-resource.ts:63
- [x] FILE-474 (P2) Creating a file through a symlink loop, through a file used as a folder, or through a dangling symlink is refused with its own message. packages/coding-agent/src/internal-urls/filesystem-resource.ts:171, packages/coding-agent/src/internal-urls/filesystem-resource.ts:173, packages/coding-agent/src/internal-urls/filesystem-resource.ts:183
- [ ] FILE-475 (P2) Built-in shell commands see addresses as files and report normal errors: EINVAL, EISDIR, EBADF, ENOTSUP, EXDEV, ENOTDIR, ELOOP. packages/coding-agent/src/internal-urls/url-filesystem.ts:94
- [ ] FILE-476 (P2) Typing an address in the prompt completes per scheme (skills, agents, hosts, local files, …), at most 25, letters matched in order, with a description each; accepting adds a space. packages/coding-agent/src/internal-urls/completion.ts:12, packages/coding-agent/src/internal-urls/completion.ts:120
- [ ] FILE-477 (P2) Paths with line numbers, file addresses and addresses of linkable schemes in replies become clickable links when the file exists. packages/coding-agent/src/internal-urls/hyperlink-targets.ts:17

### local:// artifacts

- [ ] FILE-478 (P1) `local://<name>` is a file in the session's shared artifact folder; subagents of the session see the same files. Reading and writing need only the read permission. packages/coding-agent/src/internal-urls/local-protocol.ts:338
- [x] FILE-479 (P1) Bare `local://` lists "# Local" with "Root: …" and "N files available:" as links, newest first; an empty folder shows "(empty)". packages/coding-agent/src/internal-urls/local-protocol.ts:172, packages/coding-agent/src/internal-urls/local-protocol.ts:259
- [x] FILE-480 (P1) A missing file answers "Local file not found: <url>". packages/coding-agent/src/internal-urls/local-protocol.ts:375
- [x] FILE-481 (P1) `local://<N>.log` opens a spilled tool output and is paged with `:N-M` or `:raw:N-M`; its long lines are not cut. packages/coding-agent/src/internal-urls/local-protocol.ts:78
- [ ] FILE-482 (P2) The list carries the note "Use write path local://<file> to persist large intermediate artifacts across turns." packages/coding-agent/src/internal-urls/local-protocol.ts:338
- [ ] FILE-483 (P2) Where an address is loaded as one text, a binary or non-UTF-8 file gives "[Cannot read binary local:// file '<url>' (<size>): <reason>. …]" and a text over 1 MiB "[Cannot materialize local:// file '<url>' as an internal text resource (<size> exceeds …)…". packages/coding-agent/src/internal-urls/local-protocol.ts:66, packages/coding-agent/src/internal-urls/local-protocol.ts:124
- [ ] FILE-484 (P2) Without a session the answer is "No session - local:// unavailable". packages/coding-agent/src/internal-urls/local-protocol.ts:508
- [x] FILE-485 (P2) A bad percent escape is reported as invalid URL encoding. packages/coding-agent/src/internal-urls/local-protocol.ts:216
- [x] FILE-486 (P2) Forking or resuming into another session copies the artifacts along. packages/coding-agent/src/internal-urls/local-protocol.ts:271

### agent:// messages and outputs

- [ ] FILE-487 (P1) `agent://<id>` shows a finished agent's output; for a running agent it shows status and progress instead; an empty output reads "X published an empty output." with a pointer to `history://X`. packages/coding-agent/src/internal-urls/agent-protocol.ts:223, packages/coding-agent/src/internal-urls/agent-protocol.ts:633 — built and tested in tasks, nothing calls it yet.
- [ ] FILE-488 (P1) Writing to `agent://<id>` sends that agent a message; empty content answers "agent:// messages require non-empty content." packages/coding-agent/src/internal-urls/agent-protocol.ts:456
- [ ] FILE-489 (P1) A message to an agent that has not started answers "Queued for X (not started yet; delivered when it starts)." packages/coding-agent/src/internal-urls/agent-protocol.ts:468
- [x] FILE-490 (P1) An unknown id answers "Not found: X" with "Did you mean: …" for close ids, else "List agents with history://". packages/coding-agent/src/internal-urls/agent-protocol.ts:223
- [ ] FILE-491 (P2) `agent://<id>/<path>` picks a value out of JSON output by key or array index; a miss adds the note "JSON path not found", other output answers "Output X is not valid JSON: …". packages/coding-agent/src/internal-urls/agent-protocol.ts:688, packages/coding-agent/src/internal-urls/agent-protocol.ts:668
- [ ] FILE-492 (P2) An output replaced by a later run is shown under a banner that says so. packages/coding-agent/src/internal-urls/agent-protocol.ts:637
- [x] FILE-493 (P2) `agent://parent` is the caller's parent agent. packages/coding-agent/src/internal-urls/agent-protocol.ts:277
- [x] FILE-494 (P2) Writing `agent://all` reaches every agent; reading it answers "agent://all is write-only; use it to broadcast a message." packages/coding-agent/src/internal-urls/agent-protocol.ts:492
- [ ] FILE-495 (P2) `agent://peers` lists other running omp instances (`?all`, `?json`); `agent://<pid>/<id>` addresses an agent in one of them. packages/coding-agent/src/internal-urls/agent-protocol.ts:513
- [x] FILE-496 (P2) Writing `agent://<id>/model` or `/effort` changes model or effort, only for the caller itself or its direct child. packages/coding-agent/src/internal-urls/agent-protocol.ts:296, packages/coding-agent/src/internal-urls/agent-protocol.ts:421
- [ ] FILE-497 (P2) In plan mode those two writes are refused: "Agent model controls are unavailable in plan mode." packages/coding-agent/src/internal-urls/agent-protocol.ts:426

### proc:// jobs and services

- [ ] FILE-498 (P1) Bare `proc://` lists background jobs, agents and services, or "No background jobs or services." packages/coding-agent/src/internal-urls/proc-protocol.ts:404
- [ ] FILE-499 (P1) `proc://<id>` shows status and output of one job; unknown: "Background job or service not found: X". packages/coding-agent/src/internal-urls/proc-protocol.ts:461
- [ ] FILE-500 (P1) Writing `proc://<id>/kill` with empty content cancels a job or agent and stops a service ("Stopped …"). packages/coding-agent/src/internal-urls/proc-protocol.ts:504
- [ ] FILE-501 (P2) Writing text to `proc://<service>` goes to its stdin ("Sent input to …"); empty content is Enter. Jobs take no input. packages/coding-agent/src/internal-urls/proc-protocol.ts:523
- [ ] FILE-502 (P2) `proc://<id>/streams` lists a shell job's pipes and redirected files, `/streams/<n>` reads what stream n carried so far. packages/coding-agent/src/prompts/internal-urls/proc-reference.md:1
- [ ] FILE-503 (P2) Writing `proc://<service>/mode` sets `persist`, `session` or `detached`; anything else: "Service mode must be persist, session, or detached". packages/coding-agent/src/internal-urls/proc-protocol.ts:512
- [x] FILE-504 (P2) Reading `/kill` or `/mode` does nothing and says so: "proc://X/kill is write-only; reading it did not stop anything. …". packages/coding-agent/src/internal-urls/proc-protocol.ts:85
- [ ] FILE-505 (P2) An id that fits both kinds answers "proc://X is ambiguous: both job X and service X exist."; an evicted finished job gets its own explanation. packages/coding-agent/src/internal-urls/proc-protocol.ts:412, packages/coding-agent/src/internal-urls/proc-protocol.ts:458

### cfg:// settings

- [ ] FILE-506 (P1) Bare `cfg://` prints the settings tree with choices, default and the first sentence of each description as comments; secrets are redacted. packages/coding-agent/src/internal-urls/cfg-protocol.ts:267
- [ ] FILE-507 (P2) `cfg://<key>` shows type, default, source, current values and the description. packages/coding-agent/src/internal-urls/cfg-protocol.ts:267
- [ ] FILE-508 (P2) An unknown key answers "Unknown setting: X…" with close names and "Read cfg:// for the full tree." packages/coding-agent/src/internal-urls/cfg-protocol.ts:219
- [ ] FILE-509 (P2) Writing `cfg://<key>` changes the setting for this session, `cfg://<key>/save` for good. packages/coding-agent/src/internal-urls/cfg-protocol.ts:379 Open: `defaultThinkingLevel` does not switch the running session (upstream selector-controller.ts:923); saving a role that the session's model preset decides does not edit the preset (cfg-protocol.ts:190, 568).
- [ ] FILE-510 (P2) Every write needs the user's approval: subagents get "Subagents cannot change settings. …", sessions without a screen "Changing settings requires user approval, but this session has no interactive UI. …"; no answer in time has its own text. packages/coding-agent/src/internal-urls/cfg-protocol.ts:385, packages/coding-agent/src/internal-urls/cfg-protocol.ts:543
- [ ] FILE-511 (P2) Writing a whole namespace is refused; a record setting takes a JSON patch in which null removes a key. packages/coding-agent/src/internal-urls/cfg-protocol.ts:436, packages/coding-agent/src/internal-urls/cfg-protocol.ts:165
- [ ] FILE-512 (P2) The result says unchanged, declined or applied, and warns when an environment variable hides the new value. packages/coding-agent/src/internal-urls/cfg-protocol.ts:501

### skill://, rule://, omp://, help://

- [ ] FILE-513 (P1) `skill://<name>` returns the skill's main file, `skill://<name>/<path>` a file in its folder, a folder path its listing. packages/coding-agent/src/internal-urls/skill-protocol.ts:112, packages/coding-agent/src/internal-urls/skill-protocol.ts:281
- [x] FILE-514 (P1) Skill texts are returned whole, never cut by the read limits. packages/coding-agent/src/internal-urls/skill-protocol.ts:315
- [x] FILE-515 (P1) Unknown skill: "Unknown skill: X" and "Available: a, b" (or "none"). packages/coding-agent/src/internal-urls/skill-protocol.ts:93
- [x] FILE-516 (P2) No name: "skill:// URL requires a skill name: skill://<name>". packages/coding-agent/src/internal-urls/skill-protocol.ts:74
- [x] FILE-517 (P2) A namespaced skill `<ns>/<name>` is matched before a skill called `<ns>` with a path. packages/coding-agent/src/internal-urls/skill-protocol.ts:85
- [ ] FILE-518 (P2) A missing file answers "File not found: <path>"; a path out of the folder "Path traversal is not allowed"; a link out "skill:// path resolves outside the plugin root: …" (or "skill root"). packages/coding-agent/src/internal-urls/skill-protocol.ts:279, packages/coding-agent/src/internal-urls/skill-protocol.ts:120, packages/coding-agent/src/internal-urls/skill-protocol.ts:133
- [x] FILE-519 (P2) A skill added, moved or replaced on disk during the session is found by looking again before the error is given. packages/coding-agent/src/internal-urls/skill-protocol.ts:228, packages/coding-agent/src/internal-urls/skill-protocol.ts:265
- [ ] FILE-520 (P2) In Markdown files of a plugin skill the plugin-root placeholder is replaced by the real folder. packages/coding-agent/src/internal-urls/skill-protocol.ts:293
- [x] FILE-521 (P2) An unknown skill name is also looked up as an exact MCP resource, with a bounded wait for servers still starting. packages/coding-agent/src/internal-urls/skill-protocol.ts:355
- [x] FILE-522 (P2) `rule://<name>` returns a rule; unknown: "Unknown rule: X" and "Available: …". packages/coding-agent/src/internal-urls/rule-protocol.ts:37
- [ ] FILE-523 (P2) `omp://` lists the built-in documentation, `omp://<file>` shows one; unknown: "Documentation file not found: X" with "Did you mean: …" (at most 5) or "Use omp:// to list available files." packages/coding-agent/src/internal-urls/omp-protocol.ts:145
- [x] FILE-524 (P2) `help://<tool>` lists its topics, `help://<tool>/<topic>` shows one; errors: "Unknown topic 'X' for Y. Available: …", "Tool 'X' has no doc topics.", "No tool 'X' in this session." packages/coding-agent/src/internal-urls/help-protocol.ts:45, packages/coding-agent/src/internal-urls/help-protocol.ts:61, packages/coding-agent/src/internal-urls/help-protocol.ts:79

### history:// and session:// transcripts

- [ ] FILE-525 (P1) `history://<id>` shows an agent's transcript in Markdown, numbered by user turn: full user and agent text, one line per tool call, no thinking, no results. packages/coding-agent/src/internal-urls/history-protocol.ts:813
- [ ] FILE-526 (P1) Bare `history://` is a table "id, status, kind, parent, last activity" headed "# Agents", then "Read a transcript with `read history://<id>`."; empty: "No agents registered." packages/coding-agent/src/internal-urls/history-protocol.ts:901
- [x] FILE-527 (P2) Ids match exactly first, then without regard to case; unknown: "Unknown agent: X", "Known agents: …", "List all with history://". packages/coding-agent/src/internal-urls/history-protocol.ts:697, packages/coding-agent/src/internal-urls/history-protocol.ts:784
- [ ] FILE-528 (P2) Transcripts on disk without a live agent are listed as "on disk" and can be read; advisors are never listed. packages/coding-agent/src/internal-urls/history-protocol.ts:898, packages/coding-agent/src/internal-urls/history-protocol.ts:683
- [x] FILE-529 (P2) `?detail=` takes one level, `kind:level` pairs, or both (`brief,user:full`); anything else gives an error that lists levels and kinds. packages/coding-agent/src/internal-urls/history-protocol.ts:183
- [x] FILE-530 (P2) `?budget=N` compacts the transcript to N characters; too small or not a number: "history:// budget must be a whole number of characters, at least …". packages/coding-agent/src/internal-urls/history-protocol.ts:190
- [x] FILE-531 (P2) `?turns=` takes a turn or a range, negative from the end; else "history:// turns takes a turn or a range like 3,5 or -3,-1; got …". packages/coding-agent/src/internal-urls/history-protocol.ts:198
- [x] FILE-532 (P2) A running agent without a file shows "No transcript has been written yet." and "Started Ns ago." packages/coding-agent/src/internal-urls/history-protocol.ts:798
- [x] FILE-533 (P2) An agent whose session is gone answers "Agent X has no transcript: session is gone and no session file was retained". packages/coding-agent/src/internal-urls/history-protocol.ts:810
- [x] FILE-534 (P2) `history://current/full` shows the caller's own uncompacted branch, only with `compaction.experimentalContextManagement`; else an error naming that setting. packages/coding-agent/src/internal-urls/history-protocol.ts:705
- [x] FILE-535 (P2) Bare `session://` lists this project's recent sessions, `session://<id>` (a unique start is enough) shows one, with the same query options; unknown: "Session not found: X. List recent project sessions with session://"; bad options: 'Invalid session:// budget "X". …', 'Invalid session:// turns "X". …'. packages/coding-agent/src/internal-urls/session-protocol.ts:93, packages/coding-agent/src/internal-urls/session-protocol.ts:102, packages/coding-agent/src/internal-urls/session-protocol.ts:194
- [x] FILE-536 (P3) `history://current/archive` shows the SnapCompact archive or "…: no SnapCompact archive on the caller's own live session". packages/coding-agent/src/internal-urls/history-protocol.ts:745

### mcp://

- [ ] FILE-537 (P1) `mcp://<uri>` reads a resource from the connected server that offers it and notes "MCP server: <name>". packages/coding-agent/src/internal-urls/mcp-protocol.ts:220
- [x] FILE-538 (P1) Bare `mcp://` lists resources and templates of all servers under "MCP resources (read one with mcp://<uri>; fill a template's {placeholders} first):", or "(none)". packages/coding-agent/src/internal-urls/mcp-protocol.ts:141
- [x] FILE-539 (P2) An exact address wins; else the template with the most literal characters, then fewest placeholders, then server order. packages/coding-agent/src/internal-urls/mcp-protocol.ts:80
- [x] FILE-540 (P2) If nothing matches, servers still connecting are awaited once before the error 'No MCP server has resource "X".' with the available list. packages/coding-agent/src/internal-urls/mcp-protocol.ts:127, packages/coding-agent/src/internal-urls/mcp-protocol.ts:271
- [ ] FILE-541 (P2) Several text parts are joined with "---" lines; binary parts show "[Binary content: <type>, base64 length N]"; a single binary part is decoded like a file; nothing: "(empty resource)". packages/coding-agent/src/internal-urls/mcp-protocol.ts:210, packages/coding-agent/src/internal-urls/mcp-protocol.ts:195
- [ ] FILE-542 (P2) Failures: "MCP resource read error: …", 'Server "X" returned no content for "Y".', "No MCP manager available. MCP servers may not be configured.", "This agent has no MCP servers (`mcp: none`)." packages/coding-agent/src/internal-urls/mcp-protocol.ts:186, packages/coding-agent/src/internal-urls/mcp-protocol.ts:190, packages/coding-agent/src/internal-urls/mcp-protocol.ts:263, packages/coding-agent/src/internal-urls/mcp-protocol.ts:257

### memory:// and attachment://

- [x] FILE-543 (P2) `memory://root` shows the project's memory summary, `memory://root/<path>` a file below it, `memory://<id>` one memory. packages/coding-agent/src/internal-urls/memory-protocol.ts:80
- [x] FILE-544 (P2) Missing: "Memory file not found…"; another namespace "Unknown memory namespace: X. Supported: root"; with the hindsight backend a text points to its own tools. packages/coding-agent/src/internal-urls/memory-protocol.ts:470, packages/coding-agent/src/internal-urls/memory-protocol.ts:80, packages/coding-agent/src/internal-urls/memory-protocol.ts:407
- [x] FILE-545 (P2) `attachment://<N>` is the Nth image the user attached and can be read again later; unknown: "Could not resolve image attachment 'X'. Available attachment URIs: …". packages/coding-agent/src/internal-urls/attachment-protocol.ts:29

### git://

- [x] FILE-546 (P2) Bare `git://` shows HEAD, working tree counts, operation in progress, local branches (at most 20, the current one always included), worktrees when more than one, tags and recent commits; cut lists end with "… (+N more)". packages/coding-agent/src/internal-urls/git-protocol.ts:360, packages/coding-agent/src/internal-urls/git-protocol.ts:396
- [x] FILE-547 (P2) `git://status` groups files as Unmerged, Staged, Unstaged, Untracked and shows ahead/behind; `?untracked=no|normal|all`, repeatable `?path=`. packages/coding-agent/src/prompts/internal-urls/git-reference.md:3
- [x] FILE-548 (P2) `git://log[/<rev>|<a..b>]` lists commits; `?limit=` 1 to 200, default 30, `?path=`, `?grep=`. packages/coding-agent/src/prompts/internal-urls/git-reference.md:4
- [x] FILE-549 (P2) `git://diff` with `/staged`, `/unstaged`, `<base>`, `<a..b>` or `<a...b>` (merge base) prints "Files changed: N (+A -R)", per-file counts and the patch; `?stat=1` leaves the patch out. packages/coding-agent/src/internal-urls/git-protocol.ts:309, packages/coding-agent/src/prompts/internal-urls/git-reference.md:5
- [x] FILE-550 (P2) A patch above 64 KiB goes to `local://<N>.log`: "Full patch (<size>, N lines) saved to `…`."; without a session only the counts and "[Patch exceeds 64 KiB; stats only. Append ?path=<path> to scope.]". packages/coding-agent/src/internal-urls/git-protocol.ts:488, packages/coding-agent/src/internal-urls/git-protocol.ts:505
- [x] FILE-551 (P2) Above 64 MiB: "[Patch exceeds 64 MiB; stats only.]"; huge files are listed as "(skipped: exceeds diff input limit)", binary ones as "(binary)". packages/coding-agent/src/internal-urls/git-protocol.ts:520, packages/coding-agent/src/internal-urls/git-protocol.ts:298
- [x] FILE-552 (P2) `git://commit/<rev>` shows sha, author, date, parents, message, counts and patch; a bad revision: "Git commit 'X' could not be resolved: …". packages/coding-agent/src/internal-urls/git-protocol.ts:313, packages/coding-agent/src/internal-urls/git-protocol.ts:560
- [x] FILE-553 (P2) `git://branch/<name>` shows tip, ahead/behind against the default branch and recent commits; `git://tag/<name>` the target commit and other tags on it. packages/coding-agent/src/prompts/internal-urls/git-reference.md:7
- [ ] FILE-554 (P2) `git://show/<rev>:<path>` reads a file or folder of a revision without checkout; line and JSON selectors, images and PDFs work as for local files. packages/coding-agent/src/prompts/internal-urls/git-reference.md:9

### issue://, pr://, mr://

- [x] FILE-555 (P2) `issue://<N>` and `pr://<N>` show an item of the current repository with comments (`?comments=0` or `false` without); `<owner>/<repo>/<N>` and a leading host address others. packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:235, packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:162
- [x] FILE-556 (P2) Bare or `<owner>/<repo>` lists items: `state` (default `open`), `limit` (default 30, capped at 100), `author`, `label`. packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:77, packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:107
- [x] FILE-557 (P2) List errors: "Unsupported pr:// list parameter 'X'. Supported: …" (paging words add that lists do not paginate), "Invalid pr:// list state 'X'. Expected one of: …", "Invalid pr:// list limit 'X'. Expected a positive integer (max 100)." packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:95, packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:105, packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:115
- [x] FILE-558 (P2) A cut list ends with "More than N matches; list truncated." and how to narrow; no match prints "_No matches._". packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:382
- [x] FILE-559 (P2) `merged` is a valid state only for pull requests. packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:100
- [x] FILE-560 (P2) `pr://<N>/diff` lists changed files, `/diff/<i>` one file (from 1), `/diff/all` everything; an index outside answers "… is out of range; PR has N files. Use …/diff to list available indices."; `?at=<generation>` pins a cached snapshot, an expired one is an error that says to run /review again. packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:244, packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:439, packages/coding-agent/src/internal-urls/forge-diff.ts:99
- [x] FILE-561 (P2) Items come from a cache with a note on their age; if the refresh fails the text starts with "> WARNING: Live GitHub refresh failed; this pr content is cached and may be stale." packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:424
- [x] FILE-562 (P2) Failures are prefixed "issue:// resolution failed: …", "pr:// listing failed: …", "pr:// diff resolution failed: …"; without a default repository the text says to use `<owner>/<repo>`. packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:533, packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:555, packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:287
- [x] FILE-563 (P2) `mr://` does the same for GitLab, also with `?reviewer=`, `?source_branch=` on lists and `?comments=0&unresolved=1` on one item. packages/coding-agent/src/prompts/internal-urls/mr-reference.md:1

### ssh://

- [x] FILE-564 (P2) `ssh://host/<path>` reads a remote UTF-8 text up to 1 MiB, lists a folder, and `write` replaces a file; both need the exec permission. packages/coding-agent/src/internal-urls/ssh-protocol.ts:357, packages/coding-agent/src/internal-urls/ssh-protocol.ts:463
- [x] FILE-565 (P2) Bare `ssh://` lists hosts from `ssh.json` and `~/.ssh/config` with address and description; none: "No SSH hosts are configured. …". packages/coding-agent/src/internal-urls/ssh-protocol.ts:190
- [x] FILE-566 (P2) `/~/x` is below the remote home; `/~user` is refused; a query, a fragment or a missing path each give an error that says how to encode it. packages/coding-agent/src/internal-urls/ssh-protocol.ts:101, packages/coding-agent/src/internal-urls/ssh-protocol.ts:77, packages/coding-agent/src/internal-urls/ssh-protocol.ts:97
- [x] FILE-567 (P2) Refused with their own texts: a password in the address, port 0, empty port, empty user, malformed authority. packages/coding-agent/src/internal-urls/ssh-protocol.ts:243, packages/coding-agent/src/internal-urls/ssh-protocol.ts:251, packages/coding-agent/src/internal-urls/ssh-protocol.ts:269, packages/coding-agent/src/internal-urls/ssh-protocol.ts:287
- [ ] FILE-568 (P2) User or port may not be overridden for a configured host that sets its own connection data. packages/coding-agent/src/internal-urls/ssh-protocol.ts:312
- [ ] FILE-569 (P2) Binary files, devices and files above 1 MiB are refused with a hint to `bash` or sshfs. packages/coding-agent/src/internal-urls/ssh-protocol.ts:454, packages/coding-agent/src/internal-urls/ssh-protocol.ts:469
- [ ] FILE-570 (P2) `edit` changes existing remote files only: symbolic links, folders and special files are refused, and a file changed since it was fetched is a conflict, checked by POSIX checksum: "<url> changed on the remote host after this edit fetched it; nothing was written." packages/coding-agent/src/internal-urls/ssh-protocol.ts:160, packages/coding-agent/src/internal-urls/ssh-protocol.ts:167

### vault:// and security://

- [ ] FILE-571 (P3) `vault://` lists Obsidian vaults, `vault://<vault>` shows one, `vault://_/<path>` is the active vault; files can be read, written and edited. Off unless `vault.enabled`. packages/coding-agent/src/internal-urls/vault-protocol.ts:206, packages/coding-agent/src/internal-urls/vault-protocol.ts:623
- [ ] FILE-572 (P3) `?op=` runs a query on a file (outline, backlinks, links, tags, properties, tasks, wordcount, history, base) or on the vault (search, daily, daily-path, tags, tag, tasks, orphans, unresolved, deadends, bases, bookmarks, recents, templates, aliases, properties, property). packages/coding-agent/src/internal-urls/vault-protocol.ts:449, packages/coding-agent/src/internal-urls/vault-protocol.ts:64
- [ ] FILE-573 (P3) An unknown query answers "Unsupported vault:// file op: X" or "Unsupported vault:// vault op: X"; a cancelled one "obsidian command cancelled". packages/coding-agent/src/internal-urls/vault-protocol.ts:189, packages/coding-agent/src/internal-urls/vault-protocol.ts:235
- [ ] FILE-574 (P3) `security://scans/…` shows stored security scans, their findings and reports, read-only; bare `security://` explains the namespace; off unless `security.enabled`. packages/coding-agent/src/internal-urls/security-protocol.ts:131

### Web addresses through read

- [x] FILE-575 (P1) `read` with an `http(s)://` address (also `www.…`, also with a collapsed `https:/x`) fetches the page and returns "URL: …", "Content-Type: …", "Method: …", an optional "Notes: …" line, "---" and the text. packages/coding-agent/src/tools/fetch.ts:159, packages/coding-agent/src/tools/fetch.ts:600 Tests — `what stands behind a web address`, `read and grep show web pages`.
- [x] FILE-576 (P1) The text shown is cut at 300 lines or the byte limit of `read`; the whole text then goes to `local://<N>.log`. packages/coding-agent/src/tools/fetch.ts:59, packages/coding-agent/src/tools/fetch.ts:773 Tests — `read and grep show web pages`.
- [x] FILE-577 (P1) `:raw` returns the body as sent, without header, site readers or browser; `:10-20`, `:5-10,20-30` and a tail count select lines of the result. packages/coding-agent/src/tools/fetch.ts:166, packages/coding-agent/src/tools/fetch.ts:598
- [ ] FILE-578 (P1) The request times out after 30 seconds, capped by `tools.maxTimeout`. packages/coding-agent/src/tools/fetch.ts:583
- [x] FILE-579 (P1) PNG, JPEG, GIF and WebP are returned as an image, resized to at most 300 KiB; sources above 20 MiB are not shown and the note says why. packages/coding-agent/src/tools/fetch.ts:93, packages/coding-agent/src/tools/fetch.ts:94, packages/coding-agent/src/tools/fetch.ts:493 Duel `p1a-read-images` at 57528cb1.
- [ ] FILE-580 (P2) Two range groups answer "URL selector has multiple range groups; combine them with commas (e.g. `:5-10,20-30`)."; others "Invalid URL line selector: X". packages/coding-agent/src/tools/fetch.ts:169, packages/coding-agent/src/tools/fetch.ts:175
- [x] FILE-581 (P2) A payload labelled as an image that cannot be decoded answers "Fetched payload was labeled <type>, but bytes were not a valid image." packages/coding-agent/src/tools/fetch.ts:511
- [ ] FILE-582 (P2) PDF, DOCX, PPTX, XLSX and EPUB are recognised by type, extension or `%PDF-` and converted to text with the note "Converted with markit"; 50 characters or fewer count as no usable output. packages/coding-agent/src/tools/fetch.ts:209, packages/coding-agent/src/tools/fetch.ts:538
- [x] FILE-583 (P2) A notebook, a SQLite file (its table list) and an archive (its root, at most 500 entries) are shown as for local files. packages/coding-agent/src/tools/fetch.ts:384, packages/coding-agent/src/tools/fetch.ts:398, packages/coding-agent/src/tools/fetch.ts:407
- [ ] FILE-584 (P2) Other binary content gives "[Binary content: <type>, <size>] <url>"; audio and video bodies are not downloaded unless the model can take them. packages/coding-agent/src/tools/fetch.ts:262, packages/coding-agent/src/tools/fetch.ts:241
- [x] FILE-585 (P2) `<archive address>:<member>` reads one file or folder inside a remote archive; missing: '<url> has no member "X".' packages/coding-agent/src/tools/fetch.ts:694
- [x] FILE-586 (P2) `?q=<jq filter>` on a JSON address is applied locally and not sent, only if the text looks like a jq filter; a note names the filter. packages/coding-agent/src/tools/fetch.ts:625, packages/coding-agent/src/tools/fetch.ts:665
- [x] FILE-587 (P2) A body cut at the download limit carries "Response body exceeded <size> and was cut mid-stream; content is incomplete". packages/coding-agent/src/tools/fetch.ts:591
- [x] FILE-588 (P2) A page behind a bot check is Method "blocked", an HTTP error "failed", both with empty text; 204 is "no-content". packages/coding-agent/src/tools/fetch.ts:465, packages/coding-agent/src/tools/fetch.ts:457
- [x] FILE-589 (P2) `grep` on a web address searches the fetched text; with `fetch.enabled` false: "URL reads are disabled by settings."; a failed fetch: "Cannot search <name>: …", with secrets in the address left out. packages/coding-agent/src/tools/fetch.ts:723, packages/coding-agent/src/tools/fetch.ts:731

### Shared file-system layer

- [x] FILE-590 (P1) One file system is used by the tools and by the built-in shell, so a shell command and a tool see the same files, addresses and errors. crates/vfs/src/lib.rs:1, crates/xfs/src/lib.rs:4 Duel `oe-fs-shared` at 57528cb1.
- [ ] FILE-591 (P2) Path arithmetic never puts the working directory before an address, never climbs above `scheme://` with `..`, and percent-encodes names it joins. crates/vfs/src/path.rs:3
- [ ] FILE-592 (P2) What one shell command changed is reported as a set of files by comparing contents before and after: temporary files that vanish, binary, very large and special files are left out. crates/vfs/src/changes.rs:3
- [ ] FILE-593 (P2) A walk that starts on a local disk names network mounts it meets but does not enter them; a walk started on a network disk runs normally. crates/xfs/src/fs/mounts.rs:4
- [ ] FILE-594 (P3) On Windows `/c/x`, `/tmp`, `/dev/null` and the root of Git for Windows are understood, and `name` finds `name.exe`. crates/vfs/src/msys.rs:1
- [ ] FILE-595 (P3) Names with broken Unicode on Windows survive listing and reopening unchanged. crates/xfs/src/fs/wtf8.rs:1
- [ ] FILE-596 (P3) Below an ovnfs mount searches are answered by its daemon; any difference in options or an error falls back to the normal walk. crates/xfs/src/ovnfs.rs:1

### Session history in eval (archive)

- [x] FILE-597 (P2) With `archive.enabled` (default true) the `eval` tool has an `archive` object in JavaScript and Python; it is no tool of its own and never writes. packages/coding-agent/src/tools/settings.ts:992, packages/coding-agent/src/prompts/tools/archive.md:3
- [ ] FILE-598 (P2) Methods: `projects`, `sessions`, `search`, `session`, `prompts`, `recaps`, `calls`, `grep`, `stats`, `messages`, `transcript`; each prints a list (off with `silent`) and returns plain records in which missing values are null. packages/coding-agent/src/prompts/tools/archive.md:7, packages/coding-agent/src/archive/archive.ts:3
- [ ] FILE-599 (P2) `project` left out means the current project, `"*"` all; `limit` 1 to 500, default 20, and up to 10000 for `calls`, `grep`, `messages`. packages/coding-agent/src/prompts/tools/archive.md:9
- [x] FILE-600 (P2) `since` and `until` take an age (`90m`, `36h`, `8d`, `2w`), an ISO date (local midnight) or a date-time; else 'archive since must be an age like "8d", an ISO date, or an ISO date-time; got "X"'; wrong order: "archive since must be before until". packages/coding-agent/src/archive/prelude-definition.ts:117, packages/coding-agent/src/archive/prelude-definition.ts:135
- [x] FILE-601 (P2) A session is named by a unique id start or its file: 'No session id starts with "X".', '"X" matches N sessions (…); use a longer prefix.', "Not a readable session file: …". packages/coding-agent/src/archive/archive.ts:322, packages/coding-agent/src/archive/archive.ts:327, packages/coding-agent/src/archive/archive.ts:247
- [ ] FILE-602 (P2) `search` finds sessions in which every word starts a word of the title, a recap or a message, without regard to case and accents, and says when the index is still catching up. packages/coding-agent/src/archive/archive.ts:172
- [x] FILE-603 (P2) `calls`, `grep` and `stats` filter tool calls and texts by tool, regex, error, time and project; `subagents: true` adds subagent transcripts; flags other than i, m, s: 'archive flags may hold only i, m, and s; got "X"'. packages/coding-agent/src/archive/prelude-definition.ts:147, packages/coding-agent/src/archive/activity.ts:123
- [x] FILE-604 (P2) `calls` shortens a result over 1,000 characters to its first and last 500 and an argument over 4,000 to its first and last 2,000; filters see the whole text. packages/coding-agent/src/prompts/tools/archive.md:30
- [x] FILE-605 (P2) `transcript` renders one session within a budget of 500 to 1,000,000 characters (default 4,000), by detail level and turns. packages/coding-agent/src/archive/transcript.ts:16, packages/coding-agent/src/archive/prelude-definition.ts:86
- [x] FILE-606 (P2) A model that may not see archived reasoning gets no thinking records, and `reasoning` is null. packages/coding-agent/src/prompts/tools/archive.md:21

### Images as addresses instead of inline data

- [x] FILE-607 (P2) `images.urls.enabled` (default false) publishes outgoing images and sends the model a short address; on any failure the image goes inline. packages/coding-agent/src/blob-broker/settings.ts:25
- [ ] FILE-608 (P2) Backends are tried in order: default `provider-files`, `tailscale`, `cloudflared`, `litterbox` (`images.urls.backends`); a failing one is logged and the next is tried. packages/coding-agent/src/blob-broker/settings.ts:8, packages/coding-agent/src/blob-broker/service.ts:476
- [ ] FILE-609 (P2) Addresses are used only with models that take images: the OpenAI-style interfaces, `anthropic-messages` of provider `anthropic`, and `google-vertex`. packages/coding-agent/src/blob-broker/context-images.ts:15, packages/coding-agent/src/blob-broker/context-images.ts:31
- [ ] FILE-610 (P2) `provider-files` uploads to the Files interface of Anthropic, OpenAI or Gemini with the model's own credential and reuses the handle for equal content. packages/coding-agent/src/blob-broker/provider-files.ts:22, packages/coding-agent/src/blob-broker/provider-files.ts:203
- [ ] FILE-611 (P2) An image already sent keeps its form (address, file or inline) in later requests to the same model while it stays valid, so the prompt cache holds. packages/coding-agent/src/blob-broker/service.ts:656
- [ ] FILE-612 (P2) If the provider rejects a request before any output and it is not a context overflow, the request is repeated with the next backend and at last inline. packages/coding-agent/src/blob-broker/stream-fallback.ts:61
- [ ] FILE-613 (P2) If inline works where an address failed, that provider gets no addresses for the rest of the session. packages/coding-agent/src/blob-broker/stream-fallback.ts:92, packages/coding-agent/src/blob-broker/service.ts:951
- [ ] FILE-614 (P2) An image whose source is gone becomes the text "[image unavailable: render source expired]". packages/coding-agent/src/blob-broker/context-images.ts:121
- [ ] FILE-615 (P2) The local server binds `images.urls.bindHost` (127.0.0.1) on a free port and answers only GET and HEAD (else 405); names are 32 random hex digits plus extension; unknown 404, expired 410. packages/coding-agent/src/blob-broker/store.ts:114, packages/coding-agent/src/blob-broker/store.ts:603, packages/coding-agent/src/blob-broker/broker.ts:145
- [ ] FILE-616 (P2) Links live `images.urls.ttlHours` (72) hours from the last time they were sent, 0 means as long as the server runs; the same link is kept on resume. packages/coding-agent/src/blob-broker/settings.ts:90, packages/coding-agent/src/blob-broker/store.ts:300
- [ ] FILE-617 (P2) Without a disk store at most 256 MiB stay in memory, the longest unused go first. packages/coding-agent/src/blob-broker/store.ts:116, packages/coding-agent/src/blob-broker/store.ts:467
- [x] FILE-618 (P2) The index is `urls-index-<destination>-<project hash>.json` in the blobs folder (version 2), written atomically half a second after a change; an unreadable one starts fresh. packages/coding-agent/src/blob-broker/service.ts:1032, packages/coding-agent/src/blob-broker/store.ts:117, packages/coding-agent/src/blob-broker/store.ts:169 (Written at once.)
- [ ] FILE-619 (P2) Rendered context images are published before they exist and drawn at the first request, at most 60 seconds; upload backends cannot do this. packages/coding-agent/src/blob-broker/broker.ts:79, packages/coding-agent/src/blob-broker/broker.ts:129
- [x] FILE-620 (P2) Savings per request are appended to `image-savings-<project hash>.jsonl`; damaged lines are ignored when summed. packages/coding-agent/src/blob-broker/savings.ts:43
- [ ] FILE-621 (P2) `omp images` shows status, checks (config, index, disk, health), a probe and purge; purge without apply only reports, with it remote copies are deleted first and failures listed. packages/coding-agent/src/blob-broker/broker.ts:347, packages/coding-agent/src/blob-broker/broker.ts:409, packages/coding-agent/src/cli/images-cli.ts:241

### Image destinations: tunnels

- [ ] FILE-622 (P2) A tunnel has 30 seconds to print its address: "<program> did not report a tunnel URL within 30s", "<program> exited with code N before reporting a tunnel URL", 'imageUrls exposure "X" requires the Y binary on PATH'. packages/coding-agent/src/blob-broker/exposure.ts:308, packages/coding-agent/src/blob-broker/exposure.ts:303, packages/coding-agent/src/blob-broker/exposure.ts:166
- [ ] FILE-623 (P2) Before use the public address must answer 204 at `/.well-known/omp-blob-health`; at most 10 tries, else "Exposure health probe for X failed with status Y". packages/coding-agent/src/blob-broker/broker.ts:150, packages/coding-agent/src/blob-broker/exposure.ts:222
- [ ] FILE-624 (P2) If the tunnel program ends, images go inline again; stopping sends a normal end signal and after 2 seconds a kill, only to the program omp started. packages/coding-agent/src/blob-broker/broker.ts:181, packages/coding-agent/src/blob-broker/exposure.ts:230
- [ ] FILE-625 (P2) `cloudflared`, `ngrok`, `tailscale` (funnel) are started with fixed arguments and their address is read from the output. packages/coding-agent/src/blob-broker/exposure.ts:378, packages/coding-agent/src/blob-broker/exposure.ts:388, packages/coding-agent/src/blob-broker/exposure.ts:397
- [ ] FILE-626 (P2) `direct` serves under `publicBaseUrl` or `http://<bindHost>:<port>`; `ssh` needs `publicBaseUrl` and `sshTarget` and forwards remote port 8787. packages/coding-agent/src/blob-broker/exposure.ts:374, packages/coding-agent/src/blob-broker/exposure.ts:525
- [ ] FILE-627 (P3) `localhost-run`, `pinggy` (with a token it reconnects), `devtunnel`, `zrok`, `bore` (server default bore.pub) and `named-cloudflared` (token, or config file and tunnel name). packages/coding-agent/src/blob-broker/exposure.ts:402, packages/coding-agent/src/blob-broker/exposure.ts:327, packages/coding-agent/src/blob-broker/exposure.ts:469, packages/coding-agent/src/blob-broker/exposure.ts:478, packages/coding-agent/src/blob-broker/exposure.ts:487, packages/coding-agent/src/blob-broker/exposure.ts:497

### Image destinations: uploads

- [x] FILE-628 (P2) `command` runs `images.urls.command` split like a shell line without a shell; `{file}` is required ("images.urls.command must reference {file}"), `{mime}` and `{ext}` optional; the last address printed counts; 60 second limit. packages/coding-agent/src/blob-broker/uploaders.ts:34, packages/coding-agent/src/blob-broker/uploaders.ts:97, packages/coding-agent/src/blob-broker/uploaders.ts:120
- [x] FILE-629 (P2) Each image is uploaded once per content; a failed upload may be tried again. packages/coding-agent/src/blob-broker/uploaders.ts:184
- [ ] FILE-630 (P2) Without login: `litterbox` (option `ttl` 1h, 12h, 24h or 72h, default 24h), `catbox`, `0x0`, `uguu`, `tmpfiles` (default 1h, 60 seconds to 48 hours). packages/coding-agent/src/blob-broker/uploaders-anonymous.ts:90, packages/coding-agent/src/blob-broker/uploaders-anonymous.ts:157
- [ ] FILE-631 (P3) Own Pomf server (`uploadUrl`), Plik, transfer.sh replacement and a shared folder with a public address; paths may not leave the configured root. packages/coding-agent/src/blob-broker/uploaders-anonymous.ts:230, packages/coding-agent/src/blob-broker/uploaders-self-hosted.ts:300, packages/coding-agent/src/blob-broker/destinations.ts:503
- [ ] FILE-632 (P3) S3 and relatives: `amazon-s3`, `r2`, `tigris`, `minio`, `garage`, `backblaze-b2` (own or S3 keys), `google-cloud-storage`, `azure-storage`. packages/coding-agent/src/blob-broker/uploaders-object-storage.ts:137, packages/coding-agent/src/blob-broker/destinations.ts:262
- [ ] FILE-633 (P3) Cloud drives: `dropbox`, `onedrive` (parts of 64 MiB), `google-drive`, `box`, `seafile`, `owncloud`; they need a public share link and fail if sharing is off. packages/coding-agent/src/blob-broker/uploaders-cloud-drives.ts:24, packages/coding-agent/src/blob-broker/uploaders-cloud-drives.ts:153, packages/coding-agent/src/blob-broker/uploaders-self-hosted.ts:53
- [ ] FILE-634 (P3) Image hosts: `imgur`, `imageshack`, `flickr`, `vgyme`, `chevereto`, `s-ul`; `discord` through a webhook (address valid 24 hours if it names no end). packages/coding-agent/src/blob-broker/uploaders-image-hosts.ts:16, packages/coding-agent/src/blob-broker/uploaders-discord.ts:15
- [ ] FILE-635 (P3) `ftp` also does ftps and sftp through an outside program, 120 second limit. packages/coding-agent/src/blob-broker/uploaders-self-hosted.ts:24, packages/coding-agent/src/blob-broker/uploaders-self-hosted.ts:180
- [ ] FILE-636 (P3) Shut services (`puush`, `mediafire`, `sendspace`, `localhostr`, `lambda`, `lobfile`) work only with a replacement address: "a user-supplied replacement endpoint is required". packages/coding-agent/src/blob-broker/uploaders-legacy.ts:64
- [ ] FILE-637 (P3) Destinations that cannot give an image address (`photobucket`, `vault`, `youtube`, `streamable`, `email`, the ShareX entries) are refused with their reason and not offered in the settings. packages/coding-agent/src/blob-broker/uploaders.ts:153, packages/coding-agent/src/blob-broker/settings.ts:15

### Result details for front ends

- [x] FILE-638 (P1) A read result carries, where known: resolved path, directory flag, file size, total lines, cut statistics, summary counts, conflict count, suffix match from/to and the shown text with its start line; web reads carry address, final address, type, method and notes. packages/coding-agent/src/tools/details/read.ts:1, packages/coding-agent/src/tools/details/fetch.ts:1 Tests — `reads answers like upstream`, `read and grep show web pages`.
- [x] FILE-639 (P1) An edit result carries per file: path, diff, first changed line, operation (`create`, `delete`, `update`), move target, error text, diagnostics, old and new text. packages/coding-agent/src/tools/details/edit.ts:1
- [x] FILE-640 (P1) A write result carries resolved path, diagnostics and whether the file was made executable. packages/coding-agent/src/tools/details/write.ts:1
- [x] FILE-641 (P1) `grep` and `glob` results carry counts, files, limits reached, missing paths and the shown text; `glob` also a timeout flag. packages/coding-agent/src/tools/details/grep.ts:1, packages/coding-agent/src/tools/details/glob.ts:1 Tests — `grep answers like upstream`, `glob answers like upstream`.
- [x] FILE-642 (P2) `ast_grep` and `ast_edit` results carry match or replacement counts, files searched, parse errors with their total, and for edits whether it was applied. packages/coding-agent/src/tools/details/ast-grep.ts:1, packages/coding-agent/src/tools/details/ast-edit.ts:1

### approval: modes and policies

- [x] FILE-643 (P1) `tools.approvalMode` is `yolo` by default; the others are `write`, `always-ask` and `always-ask-cached`; an unknown value counts as `yolo`, a call without settings as `always-ask`. packages/coding-agent/src/tools/settings.ts:451, packages/coding-agent/src/tools/approval.ts:117 Tests — `every mix of tool, mode and person is decided as upstream decides it`, `an unknown mode counts as yolo`.
- [x] FILE-644 (P1) Each call has a tier read, write or exec; `yolo` runs all, `write` runs read and write, `always-ask` runs only read without asking. packages/coding-agent/src/tools/approval.ts:213, packages/coding-agent/src/tools/approval.ts:547
- [x] FILE-645 (P1) `--auto-approve` style contexts force `yolo` but still honour `deny` entries of `tools.approval`. packages/coding-agent/src/tools/approval.ts:117, packages/coding-agent/src/tools/approval.ts:484
- [x] FILE-646 (P1) `tools.approval.<tool>` may be `allow`, `deny` or `prompt` (case and spaces ignored); it beats the mode, a tool's own `deny` beats it. packages/coding-agent/src/tools/approval.ts:323, packages/coding-agent/src/tools/approval.ts:475, packages/coding-agent/src/tools/approval.ts:533
- [x] FILE-647 (P1) A denied tool fails with `Tool "<name>" is blocked by user policy.` and `To allow: remove "tools.approval.<name>: deny" from config.`, or `Tool "<name>" is blocked by tool policy.` plus `Reason: …`. packages/coding-agent/src/tools/approval.ts:657
- [x] FILE-648 (P2) Outside `yolo` a tool's own safety override always asks, whatever the user set to allow; in `yolo` it does not. packages/coding-agent/src/tools/approval.ts:494, packages/coding-agent/src/tools/approval.ts:513
- [x] FILE-649 (P2) A renamed tool inherits `deny` and `prompt` (not `allow`) from the setting of its old name, and the error names the old key. packages/coding-agent/src/tools/approval.ts:463
- [x] FILE-650 (P2) A tool without a declared tier, or with an unreadable one, counts as exec. packages/coding-agent/src/tools/approval.ts:333

### approval: restricted folders

- [x] FILE-651 (P2) A call that touches a folder in `tools.restrictedFolders` (list of paths, `~` and relative allowed, default empty) always asks, even in `yolo`, with reason `Restricted folder: <path>`. packages/coding-agent/src/tools/settings.ts:523, packages/coding-agent/src/tools/approval.ts:421, packages/coding-agent/src/tools/approval.ts:614
- [x] FILE-652 (P2) A recursive search above a restricted folder asks too; symlinks and missing path parts are resolved before comparing; tools without targets are checked by their working directory. packages/coding-agent/src/tools/approval.ts:572, packages/coding-agent/src/tools/approval-cache.ts:115
- [x] FILE-653 (P2) Such a request cannot be answered by an extension and gets no "for this session" choice. packages/coding-agent/src/tools/approval.ts:181, packages/coding-agent/src/tools/approval.ts:646
- [x] FILE-654 (P3) A non-list value fails with `tools.restrictedFolders must be a list of folder paths`. packages/coding-agent/src/tools/settings.ts:539

### approval: remembered answers

- [x] FILE-655 (P2) In `always-ask-cached` a call runs when all its targets were approved before, by file or folder and for the same or a higher tier; a new target asks with `target not yet approved`; reads without targets run. packages/coding-agent/src/tools/approval.ts:241, packages/coding-agent/src/tools/approval.ts:253
- [x] FILE-656 (P2) "Always" answers are kept in `approval-cache.db` in the agent folder, table `grants(key, tool, approved_at)`, key `<tier>\0<path>`; others live until the session ends. packages/coding-agent/src/tools/approval-cache.ts:8, packages/coding-agent/src/tools/approval-cache.ts:20, packages/coding-agent/src/tools/approval-cache.ts:69
- [x] FILE-657 (P2) A folder answer covers its direct files only; a recursive search is remembered as its own kind of key. packages/coding-agent/src/tools/approval.ts:229, packages/coding-agent/src/tools/approval-targets.ts:26
- [x] FILE-658 (P2) Public web URLs are not asked per target; localhost, private, link-local and shared address ranges and names without a dot are. packages/coding-agent/src/tools/approval-targets.ts:36
- [x] FILE-659 (P2) Clearing the approvals empties the database and all sessions of that agent folder. packages/coding-agent/src/tools/approval-cache.ts:153

### approval: the question

- [x] FILE-660 (P1) The question reads `Allow tool: <name>`, for MCP tools `Origin: MCP server tool`, then `Reason: …` and the tool's details, else `Arguments:` with the values as indented text. packages/coding-agent/src/tools/approval.ts:761, packages/coding-agent/src/tools/approval.ts:749 Tests — `the question names the tool, its origin, the reason and what it would do`.
- [x] FILE-661 (P1) Choices are, in order: folder and file grants, their "Always" forms, `Approve` (`Approve Once` when grants exist), `Approve <tool> for this session`, `Deny`; closing the dialog denies. packages/coding-agent/src/tools/approval.ts:1277, packages/coding-agent/src/tools/approval.ts:1289
- [x] FILE-662 (P1) Without a user interface the call is denied and recorded with `no interactive UI available`; otherwise `denied by user` or `denied by extension`. packages/coding-agent/src/tools/approval.ts:1143 Tests — `a question and its answer stand in the session file`.
- [x] FILE-663 (P2) Grant labels: `Approve Directory: <path>`, `Always Approve Directory: <path>`, `Approve File`, `Always Approve File`, or `Approve`/`Always Approve` when the target is no file. packages/coding-agent/src/tools/approval.ts:894
- [x] FILE-664 (P2) A folder grant shows the folder content (24 entries, 4 in the compact form, 200 scanned at most) with `N entries (x folders, y files)`. packages/coding-agent/src/tools/approval.ts:854, packages/coding-agent/src/tools/approval-targets.ts:23, packages/coding-agent/src/tools/approval.ts:866
- [x] FILE-665 (P2) Values are cut at 2000 characters with `[…Nch elided…]`; tabs and control characters are cleaned. packages/coding-agent/src/tools/approval.ts:320, packages/coding-agent/src/tools/approval.ts:692
- [x] FILE-666 (P2) The compact form shows the first line of each detail joined by ` · `, payloads up to 160 characters, and at most 6 segments of a compound command with `… (N more segments)`. packages/coding-agent/src/tools/approval.ts:789, packages/coding-agent/src/tools/approval.ts:815
- [x] FILE-667 (P2) "For this session" covers the tool and tier and is only offered when the mode caused the question. packages/coding-agent/src/tools/approval.ts:646
- [ ] FILE-668 (P2) Extensions get `tool_approval_requested` and `tool_approval_resolved`, may answer an open question by id, and the dialog closes with `Approval for <tool> answered by extension`. packages/coding-agent/src/tools/approval.ts:1060, packages/coding-agent/src/tools/approval.ts:1181
- [x] FILE-669 (P2) Requests and answers are recorded in the session with tool, mode, reason and who answered; an abort records `approval aborted`. packages/coding-agent/src/tools/approval.ts:1086, packages/coding-agent/src/tools/approval.ts:1096, packages/coding-agent/src/tools/approval.ts:1139

## Gaps

- Read only by outline (documentation, public functions, error texts): `crates/vfs`, `crates/xfs/src/{exec,ovnfs}.rs`, `crates/xfs/src/fs`, `packages/coding-agent/src/archive/{archive,activity}.ts`, the single upload destinations in `packages/coding-agent/src/blob-broker/uploaders-*.ts` (request fields and options of each host are not listed), the clients for provider files.
- Internal addresses read by error texts and prompt only: `git/status`, `log`, `branch`, `tag`, `show`; `mr://`; `security://`; `memory://`; parts of `session://`, `vault://` and `url-filesystem.ts`.
- Not read: `crates/edit/src/stream_json.rs`, the natives for held files and workspace listing, `packages/coding-agent/src/internal-urls/snapcompact-archive.ts`, `packages/coding-agent/src/cli/images-cli.ts` (command options and output), the tests of the blob broker and of the archive prelude.
- Site readers, remote readers and browser fallback behind web reads belong to the web area; how results are drawn on screen belongs to the terminal area; `agent://` and `proc://` are listed here only as addresses.
- Nothing was run: all rows come from reading the source, none from a recorded run.
