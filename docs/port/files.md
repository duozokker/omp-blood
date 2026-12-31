# File tools

## Rows

### read: tool shape and approval

- [ ] FILE-001 (P1) The `read` tool takes exactly one parameter `path` (string, described "Local path, internal URI, or URL; selectors inline."); label `Read`, load mode `essential`, strict schema. packages/coding-agent/src/tools/read.ts:1015
- [ ] FILE-002 (P1) The tool description is `prompts/tools/read.md` rendered with `IS_HL_MODE` (hashline display on) and `HAS_LINE_NUMBERS`, so the `:raw` line and the "Selected file: `[foo.ts#1A2B]`" bullet change with the edit mode. packages/coding-agent/src/tools/read.ts:1669
- [ ] FILE-003 (P1) Approval tier of a read is `read`; an internal URL uses the tier of its scheme; a PDF page image path (`x.pdf:page3.png`) without a selector is `exec`. packages/coding-agent/src/tools/read.ts:1595
- [ ] FILE-004 (P1) The approval prompt shows `Path: <path>` cut for the prompt, or `Path: (missing)` when `path` is empty. packages/coding-agent/src/tools/read.ts:1639
- [ ] FILE-005 (P2) Remembered approvals for a read are keyed by its folder (file or missing selector stripped); public http(s) URLs are never remembered; a PDF page image keeps its own key. packages/coding-agent/src/tools/read.ts:1615
- [ ] FILE-006 (P2) A read waits for earlier calls of the same batch that touch the same file (a read after a write in one turn sees the write); a single web URL waits for nothing; a `;` list waits for everything. packages/coding-agent/src/tools/read.ts:1648
- [ ] FILE-007 (P2) `help://read/sources` returns `read-sources.md` (binary-view lines only when `disassembler.backend` is set) and `help://read/urls` returns one `- ` line per registered URL scheme. packages/coding-agent/src/tools/read-doc-topics.ts:7

### read: foreign range arguments

- [ ] FILE-008 (P1) Other harnesses' arguments (`offset`, `limit`, `start_line`, `end_line`, `startLine`, `endLine`, `from`, `to`, `lines`, `line_range`, `lineRange`, `view_range`, `viewRange`, `range`, `raw`) are folded into the path selector instead of failing: `{path:"a.ts",offset:10,limit:5}` reads `a.ts:10-14`. packages/coding-agent/src/tools/read.ts:1020
- [ ] FILE-009 (P1) Ambiguous or invalid range arguments fail with "read takes no `offset`, `limit` argument. Put the line range in path instead: a.ts:A-B" (all sent names, a usable example). packages/coding-agent/src/tools/read.ts:1235
- [ ] FILE-010 (P2) Integers may arrive as numeric strings; `end_line: -1` or null means to the end; end before start, 0 and other negatives are refused. packages/coding-agent/src/tools/read.ts:1051
- [ ] FILE-011 (P2) Range values may be a string (`"20-24"`, `"L20-L24"`, `"20..24"`, `"20+5"`, `"-20"`, `"5-10,20-30"`, spaces allowed), a `[a,b]` or `[a]` array, or an object with start/end/from/to/offset/limit names. packages/coding-agent/src/tools/read.ts:1069
- [ ] FILE-012 (P2) A negative `offset` without `limit` is a tail read of that many lines; `limit` alone reads from line 1. packages/coding-agent/src/tools/read.ts:1110
- [ ] FILE-013 (P2) Several range arguments must agree after normalizing, and an existing path selector must name the same range; otherwise the refusal above is raised. packages/coding-agent/src/tools/read.ts:1200
- [ ] FILE-014 (P2) `raw: true` or `"true"` adds `:raw`; any other value fails with "read takes no `raw` argument. Put `:raw` in path instead: <path>:raw". packages/coding-agent/src/tools/read.ts:1144
- [ ] FILE-015 (P2) A `;` list, a scheme without line selectors, `:conflicts` and `:img` refuse added ranges; a `?q=` question stays behind the new selector; a bare web host gets a trailing `/` before the selector. packages/coding-agent/src/tools/read.ts:1249

### read: selector grammar

- [ ] FILE-016 (P1) `:N` one line, `:N-` from N to the end, `:N-M` inclusive, `:N+K` K lines from N, `:N..M` same as `N-M`; an `L` before numbers is accepted; matching ignores case. packages/utils/src/read-selector.ts:12
- [ ] FILE-017 (P1) `:-N` reads the last N lines (a trailing newline does not count as a line); `:-0` fails with "Tail selector -0 is invalid; use :-N with N >= 1 to read the last N lines.". packages/coding-agent/src/tools/path-utils.ts:191
- [ ] FILE-018 (P1) Commas join ranges and single lines (`:5-16,960-973`, `:19,59`, `:1-5,-10`); overlapping and adjacent ranges are sorted and merged. packages/coding-agent/src/tools/line-ranges.ts:35
- [ ] FILE-019 (P1) `:raw`, `:conflicts`, `:img` are keywords; `raw` combines with a range on either side (`:raw:2-4`, `:2-4:raw`). packages/coding-agent/src/tools/read-selector.ts:43
- [ ] FILE-020 (P1) Errors: "Line selector 0 is invalid; lines are 1-indexed. Use :1.", "Invalid range 5+0: count must be >= 1.", "Invalid range 10-5: end must be >= start.". packages/coding-agent/src/tools/line-ranges.ts:13
- [ ] FILE-021 (P1) Two selector-like chunks that cannot combine fail with "Invalid selector ':<sel>'. Use :N, :N-M, :N+K, :N- (open-ended), :-N (last N lines), a comma-separated list of ranges, :raw, :img for SVG rendering, or a range combined with raw (e.g. :raw:50-100).". packages/coding-agent/src/tools/read-selector.ts:93
- [ ] FILE-022 (P1) A file whose real name ends like a selector (`a:12`) wins over the selector: the literal path is probed first (`lstat`; ENOENT, ENOTDIR and ENAMETOOLONG mean missing). packages/coding-agent/src/tools/path-utils.ts:271
- [ ] FILE-023 (P2) List chunks joined by colons are folded: `f:10:20` becomes range 10-20 only inside a list, `f:1-5,:9-12` drops the repeated colon, and `raw` on each chunk (`:raw:1-5,raw:9-12`) is hoisted to one `:raw`. packages/utils/src/read-selector.ts:49
- [ ] FILE-024 (P2) When the folded path does not exist but the unfolded one does, the unfolded split is used. packages/coding-agent/src/tools/path-utils.ts:279
- [ ] FILE-025 (P2) `f:12:40` on an existing `f` fails with "Invalid line selector ':12:40'. Use :12 for a single line or :12-40 for a range." (range hint only when the second number is larger). packages/coding-agent/src/tools/read.ts:3121
- [ ] FILE-026 (P2) Internal URLs peel selectors only when the scheme declares `selectors: lines`; a scheme with a port authority and no path (`ssh://host:22`) keeps the colon as port. packages/utils/src/read-selector.ts:107
- [ ] FILE-027 (P2) An unknown selector on an internal URL fails with "Invalid selector ':<sel>' on '<url>'. Use :N, …". packages/coding-agent/src/tools/read.ts:2773

### read: path resolution

- [ ] FILE-028 (P1) Relative paths resolve against the session working directory; `~`, `~/`, `file://` URLs, a leading `@` before an absolute/home/URL path and a stray leading `:` before a path are expanded. packages/coding-agent/src/tools/path-utils.ts:118
- [ ] FILE-029 (P1) `/` alone (or only slashes) means the workspace root for file tools, not the filesystem root. packages/coding-agent/src/tools/path-utils.ts:353
- [ ] FILE-030 (P1) Unicode spaces in a path are normalized to a plain space. packages/coding-agent/src/tools/path-utils.ts:42
- [ ] FILE-031 (P1) A missing path is searched as a unique suffix in the workspace (`**/<path>`, hidden files included, 5 s limit); exactly one hit is read and the text starts with "[Path 'x' not found; resolved to 'y' via suffix match]". packages/coding-agent/src/tools/path-utils.ts:1369, packages/coding-agent/src/tools/read-format.ts:781
- [ ] FILE-032 (P1) A path that is found nowhere fails with "Path '<path>' not found" (plus a recovery hint when the name comes from a compacted conversation). packages/coding-agent/src/tools/read.ts:3141
- [ ] FILE-033 (P1) Devices, FIFOs and sockets fail with "Cannot read '<path>': it is a FIFO, not a regular file or directory." (kinds: character device, block device, FIFO, socket, special file). packages/coding-agent/src/tools/read.ts:3147
- [ ] FILE-034 (P2) When a path does not exist the variants are tried in order: shell-escaped characters unescaped, narrow no-break space before AM/PM (macOS screenshots), NFD form, curly apostrophe, NFD plus curly. packages/coding-agent/src/tools/path-utils.ts:1321
- [ ] FILE-035 (P2) With `:raw` the suffix-match line is not put into the text, only into details. packages/coding-agent/src/tools/read-format.ts:65
- [ ] FILE-036 (P2) A path in the working directory whose file name equals the approved plan's file name reads the plan file. packages/coding-agent/src/tools/read.ts:1703
- [ ] FILE-037 (P2) Paths below the remote mount folder never use suffix search. packages/coding-agent/src/tools/read-path-resolution.ts:8
- [ ] FILE-038 (P2) Output shows paths relative to the working directory with `/`, absolute when outside, `.` for the directory itself. packages/coding-agent/src/tools/path-utils.ts:528
- [ ] FILE-039 (P3) On Windows `/c/x`, `/mnt/c/x` map to `C:\x`; in WSL `C:\x` maps to `/mnt/c/x`; MSYS `/tmp` is mapped. packages/coding-agent/src/tools/path-utils.ts:175

### read: several paths in one call

- [ ] FILE-040 (P1) `a.ts;b.ts` (also comma lists when at least one part exists, blank-separated lists when all exist) reads every part; the text starts with "Note: interpreted as 2 paths: a.ts, b.ts" and parts are separated by a blank line. packages/coding-agent/src/tools/read.ts:1738, packages/coding-agent/src/tools/path-utils.ts:825
- [ ] FILE-041 (P1) A part that fails becomes "[Could not read <part>: <message>]" and the others are still returned. packages/coding-agent/src/tools/read.ts:1778
- [ ] FILE-042 (P2) An existing literal path containing the delimiter is never split; quotes around the whole entry are stripped. packages/coding-agent/src/tools/path-utils.ts:751
- [ ] FILE-043 (P2) URL and file parts mix with `;` only when every non-URL part exists; paths with a `?query` split only at `;` outside quotes and brackets. packages/coding-agent/src/tools/path-utils.ts:842, packages/coding-agent/src/tools/read.ts:1381
- [ ] FILE-044 (P2) Images and other non-text parts keep their place between the text parts. packages/coding-agent/src/tools/read.ts:1421
- [ ] FILE-045 (P3) Blank-separated entries with a bare glob inside a word are not split. packages/coding-agent/src/tools/path-utils.ts:688

### read: text output and limits

- [ ] FILE-046 (P1) A bare read returns at most `read.defaultLimit` lines (default 300, clamped 1..3000) and ends with "[N more lines in file. Use :301- to continue]". packages/coding-agent/src/tools/read.ts:1692, packages/coding-agent/src/tools/read.ts:3892
- [ ] FILE-047 (P1) A single range shows 1 line before (when it starts after line 1) and 3 lines after; `:raw` shows exactly the asked lines. packages/coding-agent/src/tools/read-format.ts:359
- [ ] FILE-048 (P1) An open range or bare read never returns more than 3000 lines. packages/coding-agent/src/tools/streaming-output.ts:13
- [ ] FILE-049 (P1) The byte budget is max(50 KiB, lines*512) capped by the artifact threshold (default 50 KB) minus room for line prefixes (at most half the threshold). packages/coding-agent/src/tools/read.ts:3567
- [ ] FILE-050 (P1) Lines wider than `tools.outputMaxColumns` (default 768) are cut and end in `…`, and the result notes "Some lines truncated to 768 chars. Use :raw:12-12 to read line 12 whole; cut lines run to line 40, each read the same way". packages/coding-agent/src/tools/read.ts:4040, packages/coding-agent/src/tools/output-meta-format.ts:249
- [ ] FILE-051 (P1) A start line past the end returns "Line 900 is beyond end of file (120 lines total). Use :1- to read from the start, or :120 to read the last line."; an empty file says "The file is empty.". packages/coding-agent/src/tools/read.ts:3654
- [ ] FILE-052 (P1) Truncated results end with a bracket notice such as "[Showing lines 1-300 of 900 (50KB limit). Use :301- to continue]". packages/coding-agent/src/tools/output-meta-format.ts:187
- [ ] FILE-053 (P1) With line prefixes on, a cut block shows its opening or closing line as well (tree-sitter block boundaries, else a bracket scanner that skips strings and comments), gaps are shown as `…`. packages/coding-agent/src/utils/block-context.ts:313
- [ ] FILE-054 (P1) In hashline mode the text starts with the header `[path#TAG]` (4 upper-case hex digits); files outside the working directory use the `~`-shortened absolute path. packages/coding-agent/src/tools/read-format.ts:80
- [ ] FILE-055 (P1) A file with a NUL byte or invalid UTF-8 in its first 8192 bytes returns "[Cannot read binary file '<path>' (12KB); not valid UTF-8 text. Use ':raw' to read bytes verbatim.]". packages/coding-agent/src/tools/read.ts:3400, packages/utils/src/binary.ts:33
- [ ] FILE-056 (P2) A first line larger than the budget shows a byte-cut preview with "Showing line 1 (partial, 50KB of 2MB) of 1"; in hashline mode "[Line 1 is 2MB, exceeds 50KB limit. Hashline output requires full lines; cannot emit an editable numbered preview for a truncated line.]". packages/coding-agent/src/tools/read.ts:3815
- [ ] FILE-057 (P2) When the one context line before a range eats the budget, the read retries without it; if the asked line still does not fit the note is "[Line N is X and could not fit after preceding context in the Y read budget. Use :raw:N-N to read that line without context …]". packages/coding-agent/src/tools/read.ts:3619, packages/coding-agent/src/tools/read.ts:377
- [ ] FILE-058 (P2) Files over 4 MiB are streamed and not scanned to the end: "[More lines in file (12MB total; not scanned to EOF). Use :301- to continue]". packages/coding-agent/src/tools/read.ts:3851
- [ ] FILE-059 (P2) Several ranges are joined by a line `…`; a range past the end gives "[Range 900-950 is beyond end of file (120 lines total); skipped]"; when all are past the end only the notices are returned. packages/coding-agent/src/tools/read.ts:2436
- [ ] FILE-060 (P2) A listed range cut by the budget or 3000-line limit gives "[Range 1-9000 stopped before line 3001 at the 3000-line limit (9000 lines total). Use :3001-9000 to continue]". packages/coding-agent/src/tools/read.ts:2459
- [ ] FILE-061 (P2) Line prefixes: hashline mode `N:text`, `readLineNumbers` mode `N|text`, otherwise none. packages/coding-agent/src/tools/read-format.ts:148
- [ ] FILE-062 (P2) `:raw` returns the bytes of the file: CRLF and BOM kept, trailing newline kept when the window ends at a terminated line, notes go to details only. packages/coding-agent/src/tools/read.ts:3695, packages/coding-agent/src/tools/read-format.ts:45
- [ ] FILE-063 (P2) The third identical read of a path in one conversation appends "[You have received this identical output 3 times. Re-reading '<path>' will not change it — use a narrower selector (path:A-B), or proceed with the edit.]". packages/coding-agent/src/tools/read.ts:1505
- [ ] FILE-064 (P2) When the client offers a readTextFile bridge (ACP) that shares the filesystem, text comes from the editor buffer instead of the disk; an error falls back to disk. packages/coding-agent/src/tools/read-summary.ts:32
- [ ] FILE-065 (P2) Details carry `resolvedPath`, `totalLines`, `truncation`, `displayContent {text,startLine,lineNumbers}`, `rowPrefixes`, `raw`, `fileSize`, `contentType`, `suffixResolution`, `notes`, `conflictCount`, `summary`. packages/coding-agent/src/tools/details/read.ts
- [ ] FILE-066 (P2) `read.renderMarkdown` (default false) sets `contentType: text/markdown` for Markdown files and converted documents. packages/coding-agent/src/tools/read-format.ts:797

### read: structural summary

- [ ] FILE-067 (P1) A bare read of a code file of at least `read.summarize.minTotalLines` (100) lines returns declarations with bodies elided when `read.summarize.enabled` (true) and the parser supports the language. packages/coding-agent/src/tools/read-summary.ts:42
- [ ] FILE-068 (P1) The summary ends with "[…480ln elided; re-read needed ranges with <path>:20-95]", or ", e.g. <path>:20-95,120-180" when more than two ranges are elided. packages/coding-agent/src/tools/read-format.ts:330
- [ ] FILE-069 (P2) Bodies shorter than `minBodyLines` (4) and comments shorter than `minCommentLines` (6) stay; spans unfold breadth-first until `unfoldUntil` (50) visible lines, never above `unfoldLimit` (100). packages/coding-agent/src/tools/settings.ts:353
- [ ] FILE-070 (P2) Markdown and `.txt` are summarized only with `read.summarize.prose` (default false). packages/coding-agent/src/tools/read.ts:3433
- [ ] FILE-071 (P2) No summary above 2 MiB or 20,000 lines; the result of the last 48 parses is reused by path and content hash. packages/coding-agent/src/tools/read-summary.ts:23
- [ ] FILE-072 (P2) A parse failure silently gives the plain read. packages/coding-agent/src/tools/read-summary.ts:78

### read: directories

- [ ] FILE-073 (P1) A directory read lists two levels: `.` first, then `  - name/ 3h` and `  - file.ts 1.2KB 5m` (relative age), newest first, hidden and ignored files included. packages/coding-agent/src/tools/read.ts:4210, packages/coding-agent/src/workspace-tree.ts:304
- [ ] FILE-074 (P1) The root listing is complete; each child directory shows at most 12 entries: the 11 newest, `- … N more`, then the oldest. packages/coding-agent/src/workspace-tree.ts:248, packages/coding-agent/src/workspace-tree.ts:320
- [ ] FILE-075 (P1) An empty directory returns "(empty directory)"; failures "Cannot read directory: <message>". packages/coding-agent/src/tools/read.ts:4229
- [ ] FILE-076 (P2) `:N-M` and `:-N` page the listing: "[N more lines in listing. Use :M- to continue]", past the end "Line N is beyond end of listing (M lines total). …"; several ranges fail with "Multi-range line selectors are not supported for directory listings.". packages/coding-agent/src/tools/read.ts:4246, packages/coding-agent/src/tools/read.ts:3158
- [ ] FILE-077 (P3) Unreadable child directories show ` [unreadable: <reason>]`; sockets, FIFOs and devices show their kind (`socket`, `fifo`, `char-device`, `block-device`) in place of the size. packages/coding-agent/src/workspace-tree.ts:304, packages/coding-agent/src/workspace-tree.ts:378

### read: images

- [ ] FILE-078 (P1) Reading a raster image returns text `Read image file [image/png]` (plus a dimension note when resized) and the image block; the type is recognised by magic bytes, whatever the extension. packages/coding-agent/src/tools/read.ts:2226, packages/coding-agent/src/utils/image-loading.ts:233
- [ ] FILE-079 (P1) An image file above 20 MiB fails with `Image file too large: <size> exceeds <limit> limit.` packages/coding-agent/src/tools/read.ts:2228, packages/coding-agent/src/utils/image-input.ts:5
- [ ] FILE-080 (P1) A model without image input gets a text block `Image metadata:` with `- MIME:`, `- Bytes:`, `- Dimensions:`, `- Channels:`, `- Alpha:` and the hint to read `<path>?q=<question>`; the hint is left out when `images.questionRouting` is `active`. packages/coding-agent/src/tools/read.ts:2202
- [ ] FILE-081 (P1) Images are shrunk to at most 1568x1568 and 500 KiB (JPEG quality 80, smallest side not below 200) and left untouched when already inside the box and at most a quarter of the byte limit; `images.noAutoResize` turns this off. packages/coding-agent/src/utils/image-resize.ts:45, packages/coding-agent/src/utils/image-resize.ts:512
- [ ] FILE-082 (P1) Undecodable image data fails with `<label> is not a decodable <mime> image: <reason>`, reasons include `truncated JPEG data: no EOI marker` and `declared <a> but contains <b>`. packages/coding-agent/src/utils/image-input.ts:58, packages/coding-agent/src/utils/image-input.ts:138
- [ ] FILE-083 (P2) WebP is never sent when `OMP_NO_WEBP=1` or the provider is `ollama`, `ollama-cloud`, `llama.cpp`, `lm-studio` or `local-server`. packages/coding-agent/src/utils/image-resize.ts:403, packages/coding-agent/src/utils/image-input.ts:15
- [ ] FILE-084 (P2) `x.svg:img` (also `.svgz`) rasterizes with a longest edge of 2048; on other files the selector fails with `The ':img' selector only rasterizes .svg and .svgz files. Read a raster image such as PNG or JPEG without ':img'.`; a broken file says `Could not rasterize SVG: <reason>`. packages/coding-agent/src/tools/read.ts:2254, packages/coding-agent/src/utils/image-loading.ts:431
- [ ] FILE-085 (P2) HEIF/HEIC and other non-web formats are transcoded with ffmpeg; tiled HEIF with an older ffmpeg fails with `ffmpeg <v> cannot decode tiled HEIF images such as camera photos; ffmpeg 8.1 or newer can.` packages/coding-agent/src/utils/video.ts:527
- [ ] FILE-086 (P2) `image.png?q=<question>` sends the image to a vision model and returns its text answer; on a non-image it fails with `The ?q= selector only supports images (raster files, .svg:img, file-backed image URLs, PDF page screenshots).` packages/coding-agent/src/tools/read.ts:936
- [ ] FILE-087 (P2) The model for an image question is, in order: the vision role, the default role, the active model, another model of the same provider, any image-capable model; `images.questionRouting: active` allows only the active model and names it in the error. packages/coding-agent/src/utils/image-question.ts:80, packages/coding-agent/src/utils/image-question.ts:93
- [ ] FILE-088 (P2) An image question times out after `images.questionTimeoutMs` (300000, 0 = never) with `<label> timed out after Ns. Increase images.questionTimeoutMs (currently <n>ms; 0 disables) or check the <provider> provider.` packages/coding-agent/src/utils/image-question.ts:258
- [ ] FILE-089 (P2) An empty answer is reported as `Vision model returned no text output.`; `images.blockImages` blocks questions; a missing key says `No API key available for <provider>/<model>. Configure credentials …`. packages/coding-agent/src/utils/image-question.ts:187, packages/coding-agent/src/utils/image-question.ts:208, packages/coding-agent/src/utils/image-question.ts:246

### read: audio and video

- [ ] FILE-090 (P2) An audio file returns a details line `<path> (<duration>, <codec>, 44.1 kHz, stereo …)` and the clip as audio for models with native audio input; other models get `(active model does not support native audio input)`. packages/coding-agent/src/tools/read.ts:1825, packages/coding-agent/src/utils/audio.ts:158
- [ ] FILE-091 (P2) `song.mp3:90-150` or `:1:30-2:30` reads a clip and says `Clip: <a> to <b>`; a clip that starts after the end fails with `The clip starts after '<name>' ends (<duration>).` packages/coding-agent/src/tools/read.ts:1825, packages/coding-agent/src/utils/audio.ts:365
- [ ] FILE-092 (P2) Audio is limited to 20 minutes and a 50 MiB data URL: `Audio '<name>' is <d>, exceeding the <max> limit. Read a shorter clip with …`; formats providers do not take are converted, `(converted to MP3)`. packages/coding-agent/src/utils/audio.ts:29, packages/coding-agent/src/utils/audio.ts:370, packages/coding-agent/src/utils/audio.ts:449
- [ ] FILE-093 (P2) `:transcript` and `:<a>-<b>:transcript` return `Transcript of <file> by <provider/model>. Times are from the start of the file…`, or `The audio of <file> is silent, so there is nothing to transcribe.` packages/coding-agent/src/tools/read.ts:1889
- [ ] FILE-094 (P2) A bad clip before `:transcript` fails with `Invalid clip ':<clip>' before ':transcript'. Use :<start>-<end>:transcript (e.g. :1:30-2:30:transcript), or :transcript for the whole recording.` packages/coding-agent/src/utils/video.ts:82
- [ ] FILE-095 (P2) A video without selector returns the metadata block (`Video:`, `- Container:`, `- Duration:`, `- Resolution:`, `- FPS:`, `- Video codec:`, `- Audio codec:`, `- Size:`) and a preview grid of 6 thumbnails in 3 columns, 320 px wide each. packages/coding-agent/src/tools/read.ts:1934, packages/coding-agent/src/utils/video.ts:358, packages/coding-agent/src/utils/video.ts:559
- [ ] FILE-096 (P2) `clip.mp4:412` extracts frame 412, `:1h5m42s`, `:90s` or `:01:23` a timestamp, `:90-150` a clip; a bare number is a frame, a number with unit a time. packages/coding-agent/src/utils/video.ts:62, packages/coding-agent/src/tools/read.ts:1952
- [ ] FILE-097 (P2) An invalid video selector fails with `Invalid selector ':<sel>' on '<path>'. Use :<frame> (e.g. :412) or :<timestamp> …`; a frame past the end with `No frame at <where> — it may be past the end of the video.` packages/coding-agent/src/tools/read.ts:1952, packages/coding-agent/src/utils/video.ts:502
- [ ] FILE-098 (P2) Without ffmpeg: `Audio and video need ffmpeg, which is not installed. Install `ffmpeg` with your package manager (it includes ffmpeg and ffprobe) and try again.` (brew on macOS, winget on Windows). packages/coding-agent/src/utils/video.ts:215

### read: JSON queries

- [ ] FILE-099 (P1) `file.json?q=<jq filter>` runs a jq filter; it applies to `.json`, `.jsonl`, `.ndjson` names and to files whose content starts with `{` or `[`; `query` is an alias of `q`. packages/coding-agent/src/tools/read-json.ts:110
- [ ] FILE-100 (P1) JSON query output is pretty-printed with 2 spaces, key order and number spelling kept; `compact=true` prints one line per value, `raw=true` prints strings without quotes. packages/coding-agent/src/tools/read-json.ts:172, packages/coding-agent/src/tools/read-json.ts:368
- [ ] FILE-101 (P1) JSON results are paged by `offset` and `limit` (default 100, at most 1000) and end with `[N more items; append ?q=…&limit=…&offset=… to continue]`. packages/coding-agent/src/tools/read-json.ts:56, packages/coding-agent/src/tools/read-json.ts:140, packages/coding-agent/src/tools/read-json.ts:244
- [ ] FILE-102 (P2) An offset past the end prints `[offset N is past the last result (M total)]`. packages/coding-agent/src/tools/read-json.ts:257
- [ ] FILE-103 (P2) jq runs with a 30 second limit (`JSON query timed out after 30 seconds`); a failure prints `Failed to execute JSON query: <stderr>` with stderr cut to 512 bytes per line and 8 KiB in all. packages/coding-agent/src/tools/read-json.ts:59, packages/coding-agent/src/tools/read-json.ts:66, packages/coding-agent/src/tools/read-json.ts:328, packages/coding-agent/src/tools/read-json.ts:332
- [ ] FILE-104 (P2) A successful query that wrote to stderr gets the extra line `[jq stderr: <text>]`. packages/coding-agent/src/tools/read-json.ts:343
- [ ] FILE-105 (P2) Query output is captured up to 5 MiB; when the requested page lies behind that: `JSON query output before the requested page exceeds 5 MB; narrow the filter or stream large arrays with .[]`. packages/coding-agent/src/tools/read-json.ts:58, packages/coding-agent/src/tools/read-json.ts:383

### read: SQLite

- [ ] FILE-106 (P1) A path to a SQLite database (`.sqlite`, `.sqlite3`, `.db`, `.db3`, or any file with the SQLite magic) lists the tables as `name (N rows)`, or `(no tables)`. packages/coding-agent/src/tools/sqlite-reader.ts:635
- [ ] FILE-107 (P1) `db.sqlite:table` prints the CREATE statement, a blank line, `Sample rows:` and an ASCII table of 5 rows, with a hint to continue with `?limit=20&offset=5` when more exist. packages/coding-agent/src/tools/sqlite-reader.ts:386, packages/coding-agent/src/tools/sqlite-reader.ts:650
- [ ] FILE-108 (P1) `db.sqlite:table:key` prints one row by primary key, else by ROWID; a miss says `No row found in table '<t>' for key '<k>'.` packages/coding-agent/src/tools/sqlite-reader.ts:448, packages/coding-agent/src/tools/read-sqlite.ts:107
- [ ] FILE-109 (P1) `db.sqlite:table?limit=&offset=&order=col[:asc or desc]&where=` queries a table; `limit` defaults to 20 and is capped at 500. packages/coding-agent/src/tools/sqlite-reader.ts:13, packages/coding-agent/src/tools/sqlite-reader.ts:168
- [ ] FILE-110 (P1) `db.sqlite?q=SELECT …` runs read-only SQL over the whole database, at most 1000 rows; it takes only `limit` and `offset` besides. packages/coding-agent/src/tools/sqlite-reader.ts:17, packages/coding-agent/src/tools/sqlite-reader.ts:523, packages/coding-agent/src/tools/sqlite-reader.ts:354
- [ ] FILE-111 (P2) Row counts are probed only to 50,000 and shown as `50000+`, or as `~N` from `sqlite_stat1`. packages/coding-agent/src/tools/sqlite-reader.ts:399, packages/coding-agent/src/tools/sqlite-reader.ts:626
- [ ] FILE-112 (P2) Result tables are at most 120 columns wide, columns 3 to 40; when the columns do not fit, rows are printed as vertical blocks `── Row 1 ──`. packages/coding-agent/src/tools/sqlite-reader.ts:18, packages/coding-agent/src/tools/sqlite-reader.ts:136
- [ ] FILE-113 (P2) Cells show `NULL`, `<BLOB 12B>`, line breaks as `\n`; no rows is `(no rows)`, rows without named columns `(rows returned without named columns)`; large integers stay exact. packages/coding-agent/src/tools/sqlite-reader.ts:116, packages/coding-agent/src/tools/sqlite-reader.ts:132
- [ ] FILE-114 (P2) Parameter errors: `SQLite limit must be a positive integer; got '<v>'` style text, `Unsupported SQLite query parameter '<k>'`, `SQLite query parameters require a table selector or q=SELECT...`, `SQLite row lookups cannot be combined with query parameters`, `SQLite query parameter 'q' cannot be empty`. packages/coding-agent/src/tools/sqlite-reader.ts:166, packages/coding-agent/src/tools/sqlite-reader.ts:357, packages/coding-agent/src/tools/sqlite-reader.ts:363, packages/coding-agent/src/tools/sqlite-reader.ts:373, packages/coding-agent/src/tools/sqlite-reader.ts:383
- [ ] FILE-115 (P2) `where` with a comment or `;` fails with `SQLite 'where' clause must not contain comments or statement terminators; use '?q=SELECT ...' for raw SQL`; the words LIMIT, OFFSET, UNION, INTERSECT, EXCEPT, ATTACH, DETACH, PRAGMA are refused too. packages/coding-agent/src/tools/sqlite-reader.ts:262
- [ ] FILE-116 (P2) Schema errors: `SQLite table '<t>' not found`, `SQLite order column '<c>' not found in table schema`, `SQLite order direction must be 'asc' or 'desc'; got '<d>'`. packages/coding-agent/src/tools/sqlite-reader.ts:177, packages/coding-agent/src/tools/sqlite-reader.ts:243
- [ ] FILE-117 (P2) Row-key access fails for composite keys (`has a composite primary key; use '?where=' instead`), tables WITHOUT ROWID (`does not expose ROWID; use '?where=' instead`) and tables that shadow all ROWID aliases. packages/coding-agent/src/tools/sqlite-reader.ts:195, packages/coding-agent/src/tools/sqlite-reader.ts:448
- [ ] FILE-118 (P2) `?q=` with bound parameters fails with `SQLite raw queries do not support bound parameters`; `?q=` together with a table with `SQLite ?q= queries run against the whole database; drop ':<t>' from the path`. packages/coding-agent/src/tools/sqlite-reader.ts:348, packages/coding-agent/src/tools/sqlite-reader.ts:531

### read: archives

- [ ] FILE-119 (P1) `archive.zip` lists its root, `archive.zip:dir` a folder and `archive.zip:dir/file.ts` a member; member text takes the same line selectors as a file. packages/coding-agent/src/tools/read-archive.ts:128
- [ ] FILE-120 (P1) Listing rows are `name/` for folders and `name (size)` for files, sorted by name without case; an empty folder says `(empty archive directory)`. packages/utils/src/ar/open.ts:98, packages/utils/src/ar/reader.ts:121, packages/coding-agent/src/tools/read-archive.ts:146
- [ ] FILE-121 (P1) Archive listings show at most 500 entries and end with `[N more entries in listing. Use :M- to continue]`; several ranges fail with `Multi-range line selectors are not supported for archive directory listings.` packages/coding-agent/src/tools/read-archive.ts:136, packages/coding-agent/src/tools/read-archive.ts:149
- [ ] FILE-122 (P1) A missing member fails with `Path '<path>' not found inside archive`; a binary member returns `[Cannot read binary archive entry '<e>' (<size>)]`. packages/coding-agent/src/tools/read-archive.ts:128, packages/coding-agent/src/tools/read-archive.ts:227
- [ ] FILE-123 (P1) Archive types by extension: zip family (zip jar war ear apk whl ipa xpi vsix nupkg cbz), tar, tar.gz/tgz, tar.bz2/tbz2/tbz, tar.xz/txz, tar.zst/tzst, asar; the longest extension wins. packages/utils/src/ar/registry.ts:33, packages/utils/src/ar/registry.ts:61
- [ ] FILE-124 (P2) Further readable archives: rar/cbr, 7z, iso, cab, cpio, rpm, ar/a/lib, deb, lzh/lha, arj, tar.Z, and single-file gz, bz2, xz, zst, Z, lzma (one member named after the file without its extension; a tar inside is opened as tar). packages/utils/src/ar/registry.ts:42, packages/utils/src/ar/registry.ts:106
- [ ] FILE-125 (P2) The archive format can be found from the content alone (magic bytes, and a ZIP end record behind a self-extracting stub). packages/utils/src/ar/registry.ts:205, packages/utils/src/ar/registry.ts:241
- [ ] FILE-126 (P2) Members that are PDF, office documents, images or JSON are handled like the same file on disk; JSON queries on a folder fail with `JSON selectors require a text archive member, not a directory.` packages/coding-agent/src/tools/read-archive.ts:130, packages/coding-agent/src/tools/read-archive.ts:208
- [ ] FILE-127 (P2) Archive limits: 1,000,000 entries, 256 MiB in memory, 4 GiB unpacked stream, 64 MiB index, 64 MiB per member, 4096 bytes per path, 40 link steps; each has its own error text, e.g. `Archive is too large to read in memory (<a> > <b> limit)`. packages/utils/src/ar/limits.ts:28, packages/utils/src/ar/limits.ts:44
- [ ] FILE-128 (P2) Links inside archives are followed; `..` in a path fails with `Archive path cannot contain '..'`, and a link that leaves the archive with `Archive symlink '<m>' cannot be materialized from target '<t>'`. packages/utils/src/ar/reader.ts:14, packages/utils/src/ar/reader.ts:76
- [ ] FILE-129 (P2) Encrypted and multi-volume archives fail by name, e.g. `Encrypted ZIP member '<m>' is not supported`, `Multi-volume ZIP archives are not supported`, `Encrypted RAR5 headers are not supported`; damaged members fail on CRC or SHA256. packages/utils/src/ar/zip.ts:142, packages/utils/src/ar/zip.ts:399, packages/utils/src/ar/rar.ts:339, packages/utils/src/ar/asar.ts:94
- [ ] FILE-130 (P3) Unsupported variants keep their texts: unknown ZIP method, LZH `-lh1-`, UDF-only ISO, High Sierra, RPM payload compressor or format, 7z property ids, GNU multi-volume tar. packages/utils/src/ar/zip.ts:361, packages/utils/src/ar/lzh.ts:420, packages/utils/src/ar/iso.ts:300, packages/utils/src/ar/rpm.ts:241, packages/utils/src/ar/tar.ts:673
- [ ] FILE-131 (P3) ASAR archives with unpacked files read them from the `.unpacked` folder next to the archive and check their size and hash. packages/utils/src/ar/asar.ts:150, packages/utils/src/ar/asar.ts:154

### read: documents, notebooks, PDF pages and binaries

- [ ] FILE-132 (P1) A `.pdf`, `.docx`, `.pptx`, `.xlsx` or `.epub` file is converted to Markdown and paged by lines; a failure returns `[Cannot read .docx file: <error>]`; `:raw` skips the conversion. packages/coding-agent/src/utils/markit.ts:22, packages/coding-agent/src/tools/read.ts:3360
- [ ] FILE-133 (P1) A `.ipynb` file is shown as editable cell text; `:raw` shows the JSON. packages/coding-agent/src/tools/read.ts:3342
- [ ] FILE-134 (P2) DOCX goes through HTML to Markdown; pictures become `<!-- image: image_N -->`. packages/coding-agent/src/markit/converters/docx.ts:1
- [ ] FILE-135 (P2) XLSX gives `## <sheet>` and one pipe table per non-empty sheet, the first row as header, short rows filled up; booleans are `TRUE`/`FALSE`, formulas show their stored value. packages/coding-agent/src/markit/converters/xlsx.ts:33, packages/coding-agent/src/markit/converters/xlsx.ts:84
- [ ] FILE-136 (P2) PPTX gives `<!-- Slide N -->` per slide, the first text as `# …` and tables as pipe tables. packages/coding-agent/src/markit/converters/pptx.ts:1
- [ ] FILE-137 (P2) EPUB gives `**Title:** …` style metadata and then the chapters in spine order. packages/coding-agent/src/markit/converters/epub.ts:1
- [ ] FILE-138 (P2) Damaged office files say `Invalid XLSX: missing workbook.xml`, `Invalid PPTX: missing presentation.xml` or `Invalid EPUB: missing container.xml`; several converter errors are listed under `Conversion failed:`; an empty result is `Conversion produced no output`. packages/coding-agent/src/markit/converters/xlsx.ts:60, packages/coding-agent/src/markit/registry.ts:56, packages/coding-agent/src/utils/markit.ts:85
- [ ] FILE-139 (P2) Conversions are cached as `v1-<version>-<ext>-<sha256>.json` with `{version, content}` in the document cache folder, at most 256 MiB, oldest removed first; temp files older than 5 minutes are deleted. packages/coding-agent/src/utils/markit-cache.ts:17, packages/coding-agent/src/utils/markit-cache.ts:30, packages/coding-agent/src/utils/markit-cache.ts:125
- [ ] FILE-140 (P2) `doc.pdf:page3.png` (or `p3.png`) renders one page as an image with a longest side of 874 px, using the built-in renderer, then `pdftoppm`, `mutool`, Chromium; 30 seconds at most. packages/coding-agent/src/tools/read-pdf.ts:64, packages/coding-agent/src/tools/read-pdf.ts:108
- [ ] FILE-141 (P2) A page that cannot be rendered fails with `The built-in renderer could not render PDF page N (<reason>), and no fallback is available: …` and an install hint, or `Timed out rendering PDF page N.` packages/coding-agent/src/tools/read-pdf.ts:131, packages/coding-agent/src/tools/read-pdf.ts:159
- [ ] FILE-142 (P2) An executable returns on-disk metadata and guidance; views (`:overview`, `:imports`, `:exports`, `:strings`, `:xrefs:<f>`, `:<func>`, `:<func>:asm`) need `disassembler.backend`, else `Binary analysis is disabled or unavailable; set disassembler.backend to auto, ida, ghidra, or binja. …`. packages/coding-agent/src/tools/read-binary.ts:39, packages/coding-agent/src/tools/read-binary.ts:117, packages/coding-agent/src/tools/read-binary.ts:126
- [ ] FILE-143 (P2) `*.sample.txt` and `*.cpuprofile` files up to 32 MiB are shown as a bottleneck summary unless read raw. packages/coding-agent/src/tools/read.ts:3249
- [ ] FILE-144 (P3) Universal binaries take a slice `@<arch>` (`bin:@x86_64:main`); an empty one fails with `empty slice name: use <binary>:@<arch>`; analysis stops after 120 seconds. packages/coding-agent/src/tools/read-binary.ts:35, packages/coding-agent/src/tools/read-binary.ts:75

### read: files behind internal URLs

- [ ] FILE-145 (P1) A whole-file `:raw` read of an internal-URL file above 50 KiB is refused with `Unbounded raw read blocked for <url> (<size>). Reading the whole file verbatim can exhaust memory. Use <url>:raw:1-3000 …`. packages/coding-agent/src/tools/read.ts:977, packages/coding-agent/src/tools/read.ts:3189
- [ ] FILE-146 (P2) Large read-only files behind a URL add `[Backing file: <path>]`; skill files start with `[Skill file: <path>]`. packages/coding-agent/src/tools/read.ts:4009, packages/coding-agent/src/tools/read.ts:2870
- [ ] FILE-147 (P2) `Cannot combine query extraction with line selectors` when a URL has both a query and lines; `The ':img' selector requires a file-backed path.` for a URL without a file. packages/coding-agent/src/tools/read.ts:4165, packages/coding-agent/src/tools/read.ts:4120

### conflicts: detection

- [ ] FILE-148 (P1) A read window that contains git conflict markers registers each block under a session-wide number and appends a warning block with ids, both sides (6 lines each, then `… (N more lines)`) and how to resolve them. packages/coding-agent/src/tools/read.ts:3936, packages/coding-agent/src/tools/conflict-detect.ts:757, packages/coding-agent/src/tools/conflict-detect.ts:933
- [ ] FILE-149 (P1) A marker counts only at column 0 and as the marker alone or marker, one space, label. packages/coding-agent/src/tools/conflict-detect.ts:173
- [ ] FILE-150 (P1) `<path>:conflicts` lists every block of a file: `⚠ N unresolved conflicts in <path>`, labels of ours/theirs/base, notices and one row `#id  Lstart-end  (3-way)`; without any: `No unresolved git merge conflicts in <path>.` packages/coding-agent/src/tools/conflict-detect.ts:881, packages/coding-agent/src/tools/read.ts:4086
- [ ] FILE-151 (P2) In the warning equal sides are folded to `=== base ≡ ours`, `=== base ≡ theirs`, `>>> theirs ≡ ours`; an empty side is `(empty)`. packages/coding-agent/src/tools/conflict-detect.ts:848
- [ ] FILE-152 (P2) The scan stops at 10 MiB and says at which line; blocks after it are neither counted nor registered. packages/coding-agent/src/tools/conflict-detect.ts:126, packages/coding-agent/src/tools/conflict-detect.ts:165
- [ ] FILE-153 (P2) A block keeps its number while its text is the same, also when it moves; a changed block gets a new number and the old one is dropped. packages/coding-agent/src/tools/conflict-detect.ts:190, packages/coding-agent/src/tools/conflict-detect.ts:212

### conflicts: conflict:// URLs

- [ ] FILE-154 (P1) `conflict://<N>` reads one block, `/ours`, `/theirs`, `/base` one side; reading `conflict://*` fails with `Reading `conflict://*` is not supported — wildcards are write-only. …`. packages/coding-agent/src/tools/conflict-uri.ts:90
- [ ] FILE-155 (P1) Writing `conflict://<N>` replaces only the marker block and answers `Resolved conflict #N at lines a–b in <path>.`, with the new hashline header on top when anchors are shown. packages/coding-agent/src/tools/conflict-uri.ts:146, packages/coding-agent/src/tools/conflict-uri.ts:171
- [ ] FILE-156 (P1) Content lines that are exactly `@ours`, `@theirs`, `@base` or `@both` expand to that recorded side; `@base` on a two-way block fails with `Conflict #N has no base section (2-way merge). …`. packages/coding-agent/src/tools/conflict-detect.ts:710, packages/coding-agent/src/tools/conflict-detect.ts:736
- [ ] FILE-157 (P1) Writing `conflict://*` resolves all registered blocks, bottom up per file; the answer counts conflicts and files, lists `<path>: N conflicts`, and names failed files, whose blocks stay registered. packages/coding-agent/src/tools/conflict-uri.ts:326, packages/coding-agent/src/tools/conflict-uri.ts:461, packages/coding-agent/src/tools/conflict-uri.ts:485
- [ ] FILE-158 (P2) `conflict://*` with lines `<id>: @side` (also `#<id> = @side`) resolves only these; unknown ids fail with `Bulk directive references unknown conflict id(s) …`, a doubled id with `Bulk directive lists conflict #N twice — each id may appear once.` packages/coding-agent/src/tools/conflict-uri.ts:208, packages/coding-agent/src/tools/conflict-uri.ts:254, packages/coding-agent/src/tools/conflict-uri.ts:368
- [ ] FILE-159 (P2) Literal text in such a list fails with `Malformed `conflict://*` per-id block: N line(s) are not `<id>: @side` directives …` instead of being written into every block. packages/coding-agent/src/tools/conflict-uri.ts:281
- [ ] FILE-160 (P2) Up to 12 content lines that repeat the code next to the block are dropped (only when brackets stay balanced) and reported as `Note: dropped N content line(s) that duplicated the code adjacent to the conflict region …`. packages/coding-agent/src/tools/conflict-detect.ts:541, packages/coding-agent/src/tools/conflict-uri.ts:178
- [ ] FILE-161 (P2) Before writing, the block is searched again in the file; when it is gone: `Conflict #N no longer present in '<path>': the recorded marker block can't be located. …`; line endings and a BOM are kept. packages/coding-agent/src/tools/conflict-detect.ts:518, packages/coding-agent/src/tools/conflict-uri.ts:150
- [ ] FILE-162 (P2) An unknown id fails with `Conflict #N not found: it was resolved, became stale, …` and lists the registered ids per file. packages/coding-agent/src/tools/conflict-uri.ts:76
- [ ] FILE-163 (P2) A side URL is read-only for writes (`Conflict URI scope '/ours' is read-only — …`); bad ids and scopes have their own `Invalid conflict URI` texts. packages/coding-agent/src/tools/conflict-uri.ts:117, packages/coding-agent/src/tools/conflict-detect.ts:435, packages/coding-agent/src/tools/conflict-detect.ts:443
- [ ] FILE-164 (P2) A path like `src/a.ts:conflict://3` works; the file prefix is dropped with `Note: stripped erroneous '<file>:' prefix from path; …`. packages/coding-agent/src/tools/conflict-detect.ts:408
- [ ] FILE-165 (P2) Nothing registered: ``conflict://*` has nothing to resolve — no conflicts are currently registered. Re-read the file(s) with conflicts first.` packages/coding-agent/src/tools/conflict-uri.ts:352

### tool output: limits and notices

- [ ] FILE-166 (P1) Default text limits of tool results are 3000 lines, 50 KiB, and 512 characters per line where a tool sets no other cap. packages/coding-agent/src/tools/streaming-output.ts:13
- [ ] FILE-167 (P1) Cut output says `[Showing lines a-b of N. Use :M- to continue]`, with `(50KB limit)` when bytes were the reason. packages/coding-agent/src/tools/output-meta-format.ts:206, packages/coding-agent/src/tools/output-meta-format.ts:212
- [ ] FILE-168 (P1) Tool output above `tools.artifactSpillThreshold` (50 KB) is saved in the session as `local://<N>.log`; the model gets the first `tools.artifactHeadBytes` (20 KB) and last `tools.artifactTailBytes` (20 KB, at most `tools.artifactTailLines` 500 lines) and `Read local://<N>.log for full output`. packages/coding-agent/src/tools/settings.ts:150, packages/coding-agent/src/tools/settings.ts:176, packages/coding-agent/src/tools/settings.ts:198, packages/coding-agent/src/tools/settings.ts:244, packages/coding-agent/src/tools/output-meta-format.ts:112
- [ ] FILE-169 (P1) The removed middle is marked `[…Nln elided…]`, or `[…NB elided…]` when it is one line or less. packages/coding-agent/src/tools/streaming-output.ts:619
- [ ] FILE-170 (P1) A head and tail result says `Showing lines 1-a and b-c of N; M middle lines (<size>) elided`. packages/coding-agent/src/tools/output-meta-format.ts:195
- [ ] FILE-171 (P2) Command output lines are cut at `tools.outputMaxColumns` (768, 0 = off) with `…`, and the notice names the cap in characters or bytes and how to read the first cut line whole. packages/coding-agent/src/tools/settings.ts:222, packages/coding-agent/src/tools/output-meta-format.ts:251, packages/coding-agent/src/tools/output-meta-format.ts:259
- [ ] FILE-172 (P2) Saved output is itself capped at `tools.artifactMaxBytes` (16 MB, 0 = none): 3 MiB head and a rolling tail around `[ARTIFACT TRUNCATED: kept first X + last Y of Z; W elided from the middle]`; the notice then says `Read … for a head/tail sample of the output; X from its middle was not saved`. packages/coding-agent/src/tools/settings.ts:265, packages/coding-agent/src/tools/streaming-output.ts:30, packages/coding-agent/src/tools/streaming-output.ts:1628, packages/coding-agent/src/tools/output-meta-format.ts:110
- [ ] FILE-173 (P2) A failed save is reported as `Full output was not saved completely (artifact open failed)` (or write, flush, end) and never promises a link. packages/coding-agent/src/tools/output-meta-format.ts:225
- [ ] FILE-174 (P2) Result limits print `N matches limit reached. Use limit=2N for more`; at a hard cap `N results limit reached (limit=X clamped to the max of N)`. packages/coding-agent/src/tools/output-meta-format.ts:229, packages/coding-agent/src/tools/output-meta-format.ts:245
- [ ] FILE-175 (P2) Diagnostics are appended as `LSP Diagnostics (<summary>):` with messages grouped by folder and file. packages/coding-agent/src/tools/output-meta-format.ts:84, packages/coding-agent/src/tools/output-meta-format.ts:270
- [ ] FILE-176 (P2) A paged result that its own source can re-read is not saved again; the byte cap leaves 2 KiB of slack so a result is not saved twice. packages/coding-agent/src/tools/output-meta.ts:526, packages/coding-agent/src/tools/output-meta.ts:591
- [ ] FILE-177 (P2) Live output of a running command is sent in batches, not per chunk; CR progress lines overwrite each other and only the final state stays. packages/coding-agent/src/tools/streaming-output.ts:1130
- [ ] FILE-178 (P2) Only lines that survived the cut count as seen for later edits. packages/coding-agent/src/tools/output-meta.ts:456

### write: tool shape and approval

- [ ] FILE-179 (P1) The `write` tool takes `{path, content}` (strings), label `Write`, strict schema, load mode `essential`; its description is `prompts/tools/write.md`, short when `help://` is readable. packages/coding-agent/src/tools/write.ts:142, packages/coding-agent/src/tools/write.ts:436
- [ ] FILE-180 (P1) Approval tier is `write`, or the write tier of an internal URL scheme; the prompt shows `Path: …` and `Content:` with the text cut at 2000 characters. packages/coding-agent/src/tools/write.ts:396, packages/coding-agent/src/tools/write.ts:405
- [ ] FILE-181 (P2) A write waits for earlier calls of the same batch that touch the same file. packages/coding-agent/src/tools/write.ts:622

### write: plain files

- [ ] FILE-182 (P1) A write creates missing parent folders and replaces the file; the answer is `Successfully wrote N bytes to <path>` with a path relative to the working directory. packages/coding-agent/src/tools/write.ts:796, packages/coding-agent/src/tools/file-write-fallback.ts:388
- [ ] FILE-183 (P1) When hashline anchors are shown, the answer starts with the header `[path#TAG]` of the new content so it can be edited without another read. packages/coding-agent/src/tools/write.ts:795, packages/coding-agent/src/tools/write-content.ts:84
- [ ] FILE-184 (P1) While it runs the tool shows `Writing N bytes to <path>...`. packages/coding-agent/src/tools/write.ts:638
- [ ] FILE-185 (P1) An existing file keeps CRLF line endings (decided by its first line break) and its UTF-8 BOM; the answer adds `Note: kept the replaced file's CRLF line endings and UTF-8 BOM.` packages/coding-agent/src/tools/write.ts:282, packages/coding-agent/src/tools/write.ts:305, packages/coding-agent/src/tools/write.ts:316
- [ ] FILE-186 (P1) Content starting with `#!` (not `#![`) makes the file executable and adds `[Notice: Made executable via chmod +x]`. packages/coding-agent/src/tools/write.ts:262, packages/coding-agent/src/tools/write.ts:82
- [ ] FILE-187 (P1) Copied anchor prefixes (`12:text`, `[path#TAG]`) are removed when they provably come from a read, and the answer says `Note: auto-stripped hashline display prefixes from content before writing.`; numbered lists and plain text stay as they are. packages/coding-agent/src/tools/write-content.ts:31, packages/coding-agent/src/tools/write-content.ts:57, packages/coding-agent/src/tools/write.ts:83
- [ ] FILE-188 (P1) Content ending in an omp truncation notice is refused when it covers less than the file: `Refusing to overwrite '<path>' with an incomplete read projection: …`; a new file is refused with `Refusing to create '<path>' from an incomplete read projection: …`. packages/coding-agent/src/tools/write.ts:217, packages/coding-agent/src/tools/write.ts:231, packages/coding-agent/src/tools/write.ts:244
- [ ] FILE-189 (P1) Files that look auto-generated are refused while `edit.blockAutoGenerated` is on (default). packages/coding-agent/src/tools/write.ts:750, packages/coding-agent/src/tools/auto-generated-guard.ts:7
- [ ] FILE-190 (P2) Content that already contains a CR, and binary targets, are written as given. packages/coding-agent/src/tools/write.ts:289, packages/coding-agent/src/tools/write.ts:309
- [ ] FILE-191 (P2) The same check for a column-cap notice always refuses and advises raw mode or edit. packages/coding-agent/src/tools/write.ts:243
- [ ] FILE-192 (P2) An empty write to a missing path that ends in a read selector fails with `write target '<p>' ends with a read-tool selector ':<sel>' and no such file exists — refusing to create a literal file by that name. …`; a `;` list of selectors is refused too. packages/coding-agent/src/tools/write.ts:109, packages/coding-agent/src/tools/write.ts:135
- [ ] FILE-193 (P2) A path like `foo://bar` with an unknown scheme fails with `Unknown URI-like write target '<p>'. … Prefix the path with './' to write it as a filesystem path.`, and suggests `scheme://` for `scheme:/`. packages/coding-agent/src/tools/write.ts:93
- [ ] FILE-194 (P2) Special files are refused: `Cannot write '<p>': it is a <kind>, not a regular file or directory.`; on Linux also a file another process holds open for execution. packages/coding-agent/src/tools/write.ts:739, packages/coding-agent/src/tools/write.ts:745, packages/coding-agent/src/tools/file-write-fallback.ts:362
- [ ] FILE-195 (P2) With a language server the write may be formatted and diagnosed; a changed result adds `Note: the file on disk was reformatted on write and differs from what was sent …`, any other change `Note: the file on disk changed after write …`. packages/coding-agent/src/tools/write.ts:84, packages/coding-agent/src/tools/write.ts:457, packages/coding-agent/src/tools/write.ts:864
- [ ] FILE-196 (P2) In an editor session that offers `writeTextFile` the text goes to the editor instead of the disk. packages/coding-agent/src/tools/write.ts:758, packages/coding-agent/src/tools/write.ts:818
- [ ] FILE-197 (P2) A write refused with EPERM, EACCES or EROFS is offered to extension fallback handlers in order (same for deletes of confirmed files) before the original error is raised. packages/coding-agent/src/tools/file-write-fallback.ts:205, packages/coding-agent/src/tools/file-write-fallback.ts:296, packages/coding-agent/src/tools/file-write-fallback.ts:399
- [ ] FILE-198 (P2) Files of 256 Ki characters and more are written in chunks; a cancelled call does not start writing. packages/coding-agent/src/tools/file-write-fallback.ts:356, packages/coding-agent/src/tools/write.ts:768

### write: archives, SQLite and URLs

- [ ] FILE-199 (P2) `archive.zip:dir/file` writes one member (creating the archive when missing) through a temp file and a rename; writable are zip, tar, tar.gz, tar.zst and asar, others fail with `Writing entries inside <format> archives is not supported (read-only format).` packages/coding-agent/src/tools/write.ts:497, packages/coding-agent/src/tools/write.ts:516, packages/utils/src/ar/write.ts:9
- [ ] FILE-200 (P2) Member path errors: `Archive write path must target a file, not a directory`, `Archive path cannot contain '..'`, `Archive write path must target a file inside the archive`. packages/coding-agent/src/tools/write.ts:348
- [ ] FILE-201 (P2) `db.sqlite:table` with a JSON5 object inserts a row (`Inserted row into <t>`); with a key it updates (`Updated row '<k>' in <t>`); empty content with a key deletes (`Deleted row '<k>' from <t>`); a miss says `No row updated in …` or `No row deleted from …`. packages/coding-agent/src/tools/write.ts:369
- [ ] FILE-202 (P2) SQLite write errors: `SQLite write paths do not support query parameters`, `SQLite write path must target a table`, `SQLite deletes require a row key in the path`, `SQLite write content must be valid JSON5: …`, `SQLite write content must be a JSON object`, `SQLite database '<p>' not found`. packages/coding-agent/src/tools/write.ts:357, packages/coding-agent/src/tools/write.ts:371, packages/coding-agent/src/tools/write.ts:380, packages/coding-agent/src/tools/write.ts:595
- [ ] FILE-203 (P2) Row writes check column names (`SQLite table '<t>' has no column named '<c>'`) and value types (`only accepts JSON scalar values or null`), use bound values, a 3 second busy wait and enforced foreign keys. packages/coding-agent/src/tools/sqlite-reader.ts:289, packages/coding-agent/src/tools/sqlite-reader.ts:298, packages/coding-agent/src/tools/write.ts:599
- [ ] FILE-204 (P2) A write to an internal URL goes to the scheme's handler; some schemes take the text unchanged, some only coordinate and touch no file (these also work in plan mode). packages/coding-agent/src/tools/write.ts:634, packages/coding-agent/src/tools/write.ts:646, packages/coding-agent/src/tools/write.ts:654

### plan mode guard

- [ ] FILE-205 (P1) In plan mode every write outside the session's `local://` folder fails with `Plan mode: the working tree is read-only. Write your plan to a local://<slug>-plan.md file instead.` packages/coding-agent/src/tools/plan-mode-guard.ts:68, packages/coding-agent/src/tools/plan-mode-guard.ts:79
- [ ] FILE-206 (P2) Plan mode also refuses `Plan mode: renaming files is not allowed.` and `Plan mode: deleting files is not allowed.`; the local folder check follows symlinks. packages/coding-agent/src/tools/plan-mode-guard.ts:74, packages/coding-agent/src/tools/plan-mode-guard.ts:34

### edit: tool shape and modes

- [ ] FILE-207 (P1) The `edit` tool (label `Edit`, load mode `essential`, strict) takes `{input}` in the default mode `sloppy`; description, schema and grammar change with `edit.mode`. packages/coding-agent/src/edit/index.ts:574, packages/coding-agent/src/edit/index.ts:613, packages/coding-agent/src/edit/settings.ts:44
- [ ] FILE-208 (P1) Schemas: replace `{path, old_string, new_string, replace_all?}`, patch `{path, edits:[{op?, rename?, diff?}]}`, and `{input}` for sloppy, hashline, apply_patch and magic. packages/coding-agent/src/edit/schemas.ts:1, packages/coding-agent/src/edit/index.ts:618
- [ ] FILE-209 (P1) `edit.mode` accepts `apply_patch`, `hashline`, `patch`, `replace`, `sloppy`, `magic`, `none`; the environment variable `PI_EDIT_VARIANT` overrides it; `none` removes the tool and keeps bash. packages/coding-agent/src/edit/settings.ts:19, packages/coding-agent/src/edit/settings.ts:44
- [ ] FILE-210 (P1) Approval tier is `write`, or the strictest write tier among the URL targets; the question lists `File: <path>` lines and `Move: <a> → <b>`, or `File: (unknown)`. packages/coding-agent/src/edit/index.ts:666, packages/coding-agent/src/edit/index.ts:673
- [ ] FILE-211 (P2) `edit.modelVariants` maps model patterns to a mode; hashline falls back to `replace` for kimi, mimo, minimax, deepseek, stepfun, codex-spark, glm-5.3-flash and qwen 3.8 unless `PI_STRICT_EDIT_MODE` is set. packages/coding-agent/src/edit/settings.ts:75, packages/coding-agent/src/utils/edit-mode.ts:23
- [ ] FILE-212 (P2) Models with a free-form tool format get the mode's Lark grammar (`sloppy.lark`, `hashline.lark`, `apply_patch.lark`); in `apply_patch` mode the wire name is `apply_patch`. packages/coding-agent/src/edit/index.ts:640
- [ ] FILE-213 (P2) patch and apply_patch modes ship call examples (create, update, rename, delete, several entries). packages/coding-agent/src/edit/index.ts:141, packages/coding-agent/src/edit/index.ts:170
- [ ] FILE-214 (P2) Models with the `compact` prompt variant get `hashline-compact.md` in hashline mode. packages/coding-agent/src/edit/index.ts:184
- [ ] FILE-215 (P2) An edit waits for earlier calls of the batch that touch the same files; edits of one file never run at the same time. packages/coding-agent/src/edit/index.ts:811, packages/coding-agent/src/tools/file-mutation-queue.ts:21
- [ ] FILE-216 (P2) One sloppy call may only target files of one repository. packages/coding-agent/src/edit/index.ts:823, packages/coding-agent/src/edit/payload-scope.ts:1

### edit: applying and results

- [ ] FILE-217 (P1) A successful edit returns text that shows the changed region with fresh line anchors, and details `{diff, firstChangedLine, op, path, move, sourcePath, oldText, newText, diagnostics, perFileResults}`. packages/coding-agent/src/edit/index.ts:301, packages/coding-agent/src/edit/index.ts:908
- [ ] FILE-218 (P1) A failed edit returns the error text as a tool error with `details {diff: "", errorKind}` and changes nothing. packages/coding-agent/src/edit/index.ts:896
- [ ] FILE-219 (P1) When only part of a payload was rejected the call is an error result too, with `details.rejected`, while the other operations stay applied. packages/coding-agent/src/edit/index.ts:310, packages/coding-agent/src/edit/index.ts:911
- [ ] FILE-220 (P1) After writing, the file is compared with before; when nothing changed on disk: `edit appeared successful but file content did not change on disk: <path>`. packages/coding-agent/src/edit/index.ts:1437
- [ ] FILE-221 (P2) A move writes the new file with the old permissions, then deletes the source; deletes and writes use the extension fallbacks on permission errors. packages/coding-agent/src/edit/index.ts:1355, packages/coding-agent/src/edit/index.ts:1330
- [ ] FILE-222 (P2) Old and new texts kept in the details of a many-file edit are limited to 32,768 characters together; dropped ones set `snapshotsPruned`. packages/coding-agent/src/edit/index.ts:353
- [ ] FILE-223 (P2) With a language server the edit formats (when set) and appends diagnostics; patch warnings are listed as `patch: …` with the summary `Patch warnings: N`. packages/coding-agent/src/edit/index.ts:211, packages/coding-agent/src/edit/index.ts:251
- [ ] FILE-224 (P2) When an edit makes a file stop parsing the result adds `Warning: <path> no longer parses after this edit. The change was applied; re-read the edited region and fix the syntax, or revert if unintended.` packages/coding-agent/src/edit/index.ts:967
- [ ] FILE-225 (P2) An edit in a different git checkout than the session's adds a checkout notice naming the file. packages/coding-agent/src/edit/index.ts:861, packages/coding-agent/src/edit/checkout-notice.ts:1
- [ ] FILE-226 (P2) In an editor session that offers file writes the change goes through the editor. packages/coding-agent/src/edit/index.ts:1389
- [ ] FILE-227 (P2) Files of URL schemes: read-only ones fail with `<url> is read-only`, handler ones with `<url> is written through `write`, not edited`, unknown ones with `Unknown internal URL: <url>`. packages/coding-agent/src/edit/index.ts:1090
- [ ] FILE-228 (P2) Remote text files (`ssh://` and similar) are fetched, edited and sent back with a checksum; create, delete and move are refused with `<scheme>:// files can only be updated in place, …`; a changed remote file asks to re-read and retry. packages/coding-agent/src/edit/index.ts:562, packages/coding-agent/src/edit/index.ts:1119, packages/coding-agent/src/edit/index.ts:1282

### edit: streaming preview

- [ ] FILE-229 (P1) While arguments stream in, the tool shows a diff preview per file; finished operations stay visible and errors of the unfinished tail are hidden. packages/coding-agent/src/edit/index.ts:732, crates/edit/src/modes/sloppy/mod.rs:139
- [ ] FILE-230 (P2) The preview of a remote file reads `Preview deferred: fetched when the edit runs`; a preview pass stops after 5 seconds; at most 32 open previews are kept. packages/coding-agent/src/edit/index.ts:448, packages/coding-agent/src/edit/index.ts:456, packages/coding-agent/src/edit/index.ts:764
- [ ] FILE-231 (P2) With `edit.streamingAbort` (default off) a failing preview aborts the running tool call. packages/coding-agent/src/edit/settings.ts:124

### edit sloppy: payload format

- [ ] FILE-232 (P1) A payload starts with `@@:open <path>` and has `@@:find` blocks followed by `@@:rep`, `@@:repn`, `@@:before` or `@@:after`; headers count only at column 0 and alone on their row. crates/edit/src/modes/sloppy/parse.rs:20, crates/edit/src/modes/sloppy/parse.rs:318
- [ ] FILE-233 (P1) Several `@@:open` sections edit several files in one call; the same path twice is merged in order. crates/edit/src/modes/sloppy/parse.rs:437
- [ ] FILE-234 (P1) No file header: `Missing file target: start the payload with @@:open relative/path.ts.` crates/edit/src/modes/sloppy/mod.rs:197
- [ ] FILE-235 (P1) A payload that does not parse applies nothing and starts with `No operations were applied — the payload did not parse; re-send the full corrected payload.`; each error names `<path>, operation N: <reason>`. crates/edit/src/modes/sloppy/types.rs:32, crates/edit/src/modes/sloppy/parse.rs:334
- [ ] FILE-236 (P2) Structure errors: `Unexpected row …`, `@@:find needs at least one raw anchor row.`, `An insertion needs at least one raw row of new text.`, `<path> has no complete operation. …`, `Unknown header row … Headers are @@:open, @@:find, … prefix it with \.` crates/edit/src/modes/sloppy/parse.rs:336, crates/edit/src/modes/sloppy/parse.rs:356, crates/edit/src/modes/sloppy/parse.rs:370, crates/edit/src/modes/sloppy/parse.rs:391, crates/edit/src/modes/sloppy/parse.rs:414
- [ ] FILE-237 (P2) A path may be JSON-quoted; an unquoted path ending in `all` fails with `The file header does not take an all flag. …`. crates/edit/src/modes/sloppy/parse.rs:157, crates/edit/src/modes/sloppy/parse.rs:164
- [ ] FILE-238 (P2) A row equal to a header is written with a leading `\`, one `\` is removed; other rows are taken as they are. crates/edit/src/modes/sloppy/parse.rs:136
- [ ] FILE-239 (P2) Headers echoed in error texts carry a zero-width space after `@@`, which is removed again when such a row is sent back. crates/edit/src/modes/sloppy/parse.rs:69, crates/edit/src/modes/sloppy/parse.rs:115
- [ ] FILE-240 (P2) Trailing blank rows after new text count as spacing and are dropped, except as many as the old text ends with, or when dropping them would leave the old text. crates/edit/src/modes/sloppy/parse.rs:293
- [ ] FILE-241 (P2) A payload in the form `*** Update File: <path>` with exact `@@` hunks is accepted too (wrapped or not); add, delete and move are refused, e.g. `Sloppy patches only support Update File hunks.`, `Sloppy patches cannot move files.` crates/edit/src/modes/sloppy/update_patch.rs:25, crates/edit/src/modes/sloppy/update_patch.rs:33
- [ ] FILE-242 (P2) Such hunks must match exactly once: `Failed to find exact hunk lines in <p>.`, `Ambiguous hunk in <p>: provide more context lines.`, `Overlapping or out-of-order hunks in <p>.`, `Patch makes no change in <p>.` crates/edit/src/modes/sloppy/update_patch.rs:119
- [ ] FILE-243 (P2) Payloads a model wrote as plain text are found (outside code fences, ended by `*** End Patch` or the text end) and turned into edit calls while `edit.recoverInlineEdits` is on. crates/edit/src/modes/sloppy/parse.rs:493, packages/coding-agent/src/edit/settings.ts:136

### edit sloppy: matching

- [ ] FILE-244 (P1) Every find matches the original file; it is searched exactly, then with whitespace and Unicode punctuation ignored, then fuzzily, then with one extra or missing punctuation mark. crates/edit/src/modes/sloppy/apply.rs:1077, crates/edit/src/modes/sloppy/apply.rs:1195
- [ ] FILE-245 (P1) The fuzzy step allows at most 1 to 3 edits (12 % of the length), needs the same words and operators, does not match across more line breaks than the find has, and is off for files above 50,000 normalized characters. crates/edit/src/modes/sloppy/apply.rs:314, crates/edit/src/modes/sloppy/apply.rs:330
- [ ] FILE-246 (P1) A fuzzy match is applied with `Note: operation N matched line L only approximately; the file read …, not the Find's text.` crates/edit/src/modes/sloppy/apply.rs:1960
- [ ] FILE-247 (P1) Of several matches one that covers whole lines wins, then the only one with the typed indentation; else `Operation N is ambiguous: K ordered tuples match.` with two numbered previews of 10 lines. crates/edit/src/modes/sloppy/apply.rs:1246, crates/edit/src/modes/sloppy/apply.rs:1344
- [ ] FILE-248 (P1) No match fails with `Operation N did not match <path>. Failed fragment: <text> has 0 occurrences.`, the file text near the closest match, and `Copy-ready corrected operation:` when the closest text is near enough (score below 0.35). crates/edit/src/modes/sloppy/apply.rs:786, crates/edit/src/modes/sloppy/apply.rs:885
- [ ] FILE-249 (P1) `@@:repn` changes every match; a find that is a bare identifier matches whole words only; no match says `Operation N (@@:repn) found 0 matches in <path>.` crates/edit/src/modes/sloppy/apply.rs:1058, crates/edit/src/modes/sloppy/apply.rs:867
- [ ] FILE-250 (P1) A `…` in the find captures the text between two parts, a `…` in the new text puts it back; a `…` inside a line never crosses lines. crates/edit/src/modes/sloppy/apply.rs:140, crates/edit/src/modes/sloppy/apply.rs:1403
- [ ] FILE-251 (P2) When every candidate would get the same rewrite, the error adds a ready `@@:repn` payload. crates/edit/src/modes/sloppy/apply.rs:1336
- [ ] FILE-252 (P2) A `…` on its own row needs the closing line of the block: whole line, at the authored depth; otherwise the match is refused with an explanation. crates/edit/src/modes/sloppy/apply.rs:553, crates/edit/src/modes/sloppy/apply.rs:843
- [ ] FILE-253 (P2) Errors for `…`: adjacent ones, `Operation N pattern is too generic; include a distinctive name or statement.`, `… pattern is too broad; add another distinctive … fragment.` (200 candidates, 20,000 combinations), and a new-side whole-line `…` without an old one. crates/edit/src/modes/sloppy/apply.rs:165, crates/edit/src/modes/sloppy/apply.rs:238, crates/edit/src/modes/sloppy/apply.rs:1122, crates/edit/src/modes/sloppy/apply.rs:1423, crates/edit/src/modes/sloppy/types.rs:28
- [ ] FILE-254 (P2) A `…` that stands in the file literally is matched as text first. crates/edit/src/modes/sloppy/apply.rs:1787
- [ ] FILE-255 (P2) A find of blank rows only matches at line starts, else `Operation N found 0 matching blank rows in <path>.` crates/edit/src/modes/sloppy/apply.rs:1086
- [ ] FILE-256 (P2) Finds and replacements written with diff prefixes (`-`, `+`, space on every row) are retried without them when the text as typed does not match exactly. crates/edit/src/modes/sloppy/apply.rs:1683, crates/edit/src/modes/sloppy/apply.rs:1732
- [ ] FILE-257 (P2) A find starting with `* ` never matches inside a `/*` comment opener. crates/edit/src/modes/sloppy/apply.rs:449

### edit sloppy: applying

- [ ] FILE-258 (P1) An empty `@@:rep` deletes; when the match fills whole lines the line breaks go too (`Note: operation N deleted K line(s).`), else only the text goes and a note says so. crates/edit/src/modes/sloppy/apply.rs:1451, crates/edit/src/modes/sloppy/apply.rs:1912
- [ ] FILE-259 (P1) `@@:before` inserts above the first anchor line and `@@:after` below the last one; both need a unique anchor. crates/edit/src/modes/sloppy/apply.rs:1590, crates/edit/src/modes/sloppy/apply.rs:1844
- [ ] FILE-260 (P1) Failed operations do not stop the others; the result says `Rejected the operations below; the payload's other operations were applied. Re-send only the rejected operations …`. crates/edit/src/modes/sloppy/types.rs:36, crates/edit/src/modes/sloppy/mod.rs:230
- [ ] FILE-261 (P1) An edit without effect fails with `Operation N makes no change to <path>.`; the third identical one says `STOP: identical no-op repeated 3 times for <path>. Re-read current code and send a changed payload, or move on.`; previews do not count. crates/edit/src/modes/sloppy/apply.rs:1502, crates/edit/src/modes/sloppy/apply.rs:1493
- [ ] FILE-262 (P2) A replacement of part of a line adds `Note: operation N replaced only part of line L; the rest of that line is unchanged.` crates/edit/src/modes/sloppy/apply.rs:1948
- [ ] FILE-263 (P2) Overlapping operations are applied one after the other, with `Note: operation B overlaps operation A, so it was located in the file as operation A left it.`; matching only new text is refused. crates/edit/src/modes/sloppy/apply.rs:1547, crates/edit/src/modes/sloppy/apply.rs:2082, crates/edit/src/modes/sloppy/apply.rs:1286
- [ ] FILE-264 (P2) An operation whose new text is already there (12 characters or more, once, old text gone) is reported as `Operation N is already applied: …`. crates/edit/src/modes/sloppy/apply.rs:1625
- [ ] FILE-265 (P2) Line endings of the file (LF, CRLF) and a missing final line break are kept. crates/edit/src/modes/sloppy/mod.rs:55, crates/edit/src/text.rs:1

### approval: modes and policies

- [ ] FILE-266 (P1) `tools.approvalMode` is `yolo` by default; the others are `write`, `always-ask` and `always-ask-cached`; an unknown value counts as `yolo`, a call without settings as `always-ask`. packages/coding-agent/src/tools/settings.ts:451, packages/coding-agent/src/tools/approval.ts:117
- [ ] FILE-267 (P1) Each call has a tier read, write or exec; `yolo` runs all, `write` runs read and write, `always-ask` runs only read without asking. packages/coding-agent/src/tools/approval.ts:213, packages/coding-agent/src/tools/approval.ts:547
- [ ] FILE-268 (P1) `--auto-approve` style contexts force `yolo` but still honour `deny` entries of `tools.approval`. packages/coding-agent/src/tools/approval.ts:117, packages/coding-agent/src/tools/approval.ts:484
- [ ] FILE-269 (P1) `tools.approval.<tool>` may be `allow`, `deny` or `prompt` (case and spaces ignored); it beats the mode, a tool's own `deny` beats it. packages/coding-agent/src/tools/approval.ts:323, packages/coding-agent/src/tools/approval.ts:475, packages/coding-agent/src/tools/approval.ts:533
- [ ] FILE-270 (P1) A denied tool fails with `Tool "<name>" is blocked by user policy.` and `To allow: remove "tools.approval.<name>: deny" from config.`, or `Tool "<name>" is blocked by tool policy.` plus `Reason: …`. packages/coding-agent/src/tools/approval.ts:657
- [ ] FILE-271 (P2) Outside `yolo` a tool's own safety override always asks, whatever the user set to allow; in `yolo` it does not. packages/coding-agent/src/tools/approval.ts:494, packages/coding-agent/src/tools/approval.ts:513
- [ ] FILE-272 (P2) A renamed tool inherits `deny` and `prompt` (not `allow`) from the setting of its old name, and the error names the old key. packages/coding-agent/src/tools/approval.ts:463
- [ ] FILE-273 (P2) A tool without a declared tier, or with an unreadable one, counts as exec. packages/coding-agent/src/tools/approval.ts:333

### approval: restricted folders

- [ ] FILE-274 (P2) A call that touches a folder in `tools.restrictedFolders` (list of paths, `~` and relative allowed, default empty) always asks, even in `yolo`, with reason `Restricted folder: <path>`. packages/coding-agent/src/tools/settings.ts:523, packages/coding-agent/src/tools/approval.ts:421, packages/coding-agent/src/tools/approval.ts:614
- [ ] FILE-275 (P2) A recursive search above a restricted folder asks too; symlinks and missing path parts are resolved before comparing; tools without targets are checked by their working directory. packages/coding-agent/src/tools/approval.ts:572, packages/coding-agent/src/tools/approval-cache.ts:115
- [ ] FILE-276 (P2) Such a request cannot be answered by an extension and gets no "for this session" choice. packages/coding-agent/src/tools/approval.ts:181, packages/coding-agent/src/tools/approval.ts:646
- [ ] FILE-277 (P3) A non-list value fails with `tools.restrictedFolders must be a list of folder paths`. packages/coding-agent/src/tools/settings.ts:539

### approval: remembered answers

- [ ] FILE-278 (P2) In `always-ask-cached` a call runs when all its targets were approved before, by file or folder and for the same or a higher tier; a new target asks with `target not yet approved`; reads without targets run. packages/coding-agent/src/tools/approval.ts:241, packages/coding-agent/src/tools/approval.ts:253
- [ ] FILE-279 (P2) "Always" answers are kept in `approval-cache.db` in the agent folder, table `grants(key, tool, approved_at)`, key `<tier>\0<path>`; others live until the session ends. packages/coding-agent/src/tools/approval-cache.ts:8, packages/coding-agent/src/tools/approval-cache.ts:20, packages/coding-agent/src/tools/approval-cache.ts:69
- [ ] FILE-280 (P2) A folder answer covers its direct files only; a recursive search is remembered as its own kind of key. packages/coding-agent/src/tools/approval.ts:229, packages/coding-agent/src/tools/approval-targets.ts:26
- [ ] FILE-281 (P2) Public web URLs are not asked per target; localhost, private, link-local and shared address ranges and names without a dot are. packages/coding-agent/src/tools/approval-targets.ts:36
- [ ] FILE-282 (P2) Clearing the approvals empties the database and all sessions of that agent folder. packages/coding-agent/src/tools/approval-cache.ts:153

### approval: the question

- [ ] FILE-283 (P1) The question reads `Allow tool: <name>`, for MCP tools `Origin: MCP server tool`, then `Reason: …` and the tool's details, else `Arguments:` with the values as indented text. packages/coding-agent/src/tools/approval.ts:761, packages/coding-agent/src/tools/approval.ts:749
- [ ] FILE-284 (P1) Choices are, in order: folder and file grants, their "Always" forms, `Approve` (`Approve Once` when grants exist), `Approve <tool> for this session`, `Deny`; closing the dialog denies. packages/coding-agent/src/tools/approval.ts:1277, packages/coding-agent/src/tools/approval.ts:1289
- [ ] FILE-285 (P1) Without a user interface the call is denied and recorded with `no interactive UI available`; otherwise `denied by user` or `denied by extension`. packages/coding-agent/src/tools/approval.ts:1143
- [ ] FILE-286 (P2) Grant labels: `Approve Directory: <path>`, `Always Approve Directory: <path>`, `Approve File`, `Always Approve File`, or `Approve`/`Always Approve` when the target is no file. packages/coding-agent/src/tools/approval.ts:894
- [ ] FILE-287 (P2) A folder grant shows the folder content (24 entries, 4 in the compact form, 200 scanned at most) with `N entries (x folders, y files)`. packages/coding-agent/src/tools/approval.ts:854, packages/coding-agent/src/tools/approval-targets.ts:23, packages/coding-agent/src/tools/approval.ts:866
- [ ] FILE-288 (P2) Values are cut at 2000 characters with `[…Nch elided…]`; tabs and control characters are cleaned. packages/coding-agent/src/tools/approval.ts:320, packages/coding-agent/src/tools/approval.ts:692
- [ ] FILE-289 (P2) The compact form shows the first line of each detail joined by ` · `, payloads up to 160 characters, and at most 6 segments of a compound command with `… (N more segments)`. packages/coding-agent/src/tools/approval.ts:789, packages/coding-agent/src/tools/approval.ts:815
- [ ] FILE-290 (P2) "For this session" covers the tool and tier and is only offered when the mode caused the question. packages/coding-agent/src/tools/approval.ts:646
- [ ] FILE-291 (P2) Extensions get `tool_approval_requested` and `tool_approval_resolved`, may answer an open question by id, and the dialog closes with `Approval for <tool> answered by extension`. packages/coding-agent/src/tools/approval.ts:1060, packages/coding-agent/src/tools/approval.ts:1181
- [ ] FILE-292 (P2) Requests and answers are recorded in the session with tool, mode, reason and who answered; an abort records `approval aborted`. packages/coding-agent/src/tools/approval.ts:1086, packages/coding-agent/src/tools/approval.ts:1096, packages/coding-agent/src/tools/approval.ts:1139
