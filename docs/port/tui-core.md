# TUI core

The terminal toolkit under omp's interactive mode: a driver reads bytes into key, paste, mouse and reply events, probes what the terminal can do, and writes frames. On top of it sit a retained node tree (transcript, dock, overlay layer) that painters turn into rows, widgets that turn keys into events, and the look: themes, symbols, width and wrapping, Markdown, code, diffs, LaTeX, images, editor, composer, status line and dock. In inline mode finished transcript rows move into the terminal's own scrollback exactly once and only the live tail and dock are repainted; `tui.screen: fullscreen` keeps everything on the alternate screen; a Tern terminal receives the node tree over its own protocol instead. A port must first get right the input decoding (split sequences, kitty and legacy keys, paste), the history/viewport split under streaming and resize, cell width of every grapheme (wrapping, cursor and diffing depend on it), and terminal restore on every exit path.

## Contracts

- Key id: modifiers in `ctrl+alt+shift+super` order then the key (`ctrl+c`, `shift+enter`, `pageUp`, `a`); a key event is `{id, text?, kind: press|repeat|release, raw, afterPaste?}`.
- Input events: `key`, `paste {text}` (whole bracketed paste), `mouse {row, col, button: left|middle|right|wheel-up|wheel-down|wheel-left|wheel-right|none, action: press|release|move|drag, mods}`, `focus`, `osc`, `tsp` (packages/tui/src/driver/contract.ts).
- Terminal capabilities: truecolor, colors 16|256|16777216, synchronizedOutput, hyperlinks, textSizing, images kitty|sixel|iterm|none, kittyKeyboard, bracketedPaste, background rgb, dark, cell size, cellAspect, multiplexer tmux|zellij|screen|none, tsp, emoji, styledUnderlines, italics, glyphs.
- Frame plan: optional history batch `{id, rows, kind: append|replay, marks?}` (acknowledged by id), viewport rows, cursor `{row, col}` or none, optional fullscreen rows.
- Editor edit event: `{from, to, text, cursor, len, paste?}` in UTF-16 units; a `len` mismatch drops the edit.
- `keybindings.yml` (`~/.omp/agent/`, profiles layered over the default): mapping from action id (`tui.editor.*`, `tui.input.*`, `tui.select.*`, `app.*`) to a chord string or array; `[]` disables. Not part of config.yml.
- Theme file: JSON `{$schema?, name, vars?, colors, export?: {pageBg, cardBg, infoBg}, symbols?: {preset, overrides, spinnerFrames}, terminal?: {ansi[16], foreground, background}}`; token list in packages/tui/src/theme/schema.ts and docs/theme.md.
- Config keys and defaults: `theme.dark` titanium, `theme.light` light, `symbolPreset` unicode, `colorBlindMode` false, `composer.shape` band, `composer.tokenRate` false, `composer.providerIcon` false, `statusLine.preset` default, `.separator` powerline-thin, `.contextLine` embedded, `.sessionAccent` true, `.transparent` false, `.compactThinkingLevel` true, `.showHookStatus` true, `.leftSegments`/`.rightSegments`/`.segmentOptions`, `autocompleteMaxVisible` 10, `paste.largeMenuThreshold` 100, `paste.autoFileThreshold` 2000.
- `tui.*` defaults: screen inline, resizeScrollback rebuild (append|rebuild|preserve), maxInlineImages 8, maxInlineImageColumns/Rows (100/20), copyOnSelect true, wheelLines 0, fullscreenMouse true, exitTranscript true, scrollbar true, textSizing false, colorfulMarkdown true, renderMermaid true, codeFrame false, renderSvg true, renderEmbeds true, autoGraph auto, showLinkUrl true, hyperlinks auto, mouse false, tight false, motion full, maxFps (default in config/frame-rate.ts), imeSafeCursor false, vimMode false, vimModeDisplay text, vimShowCommand true, vimYankToClipboard false, vimStartMode insert, titleState true, titleSpinner centered; `display.shimmer` classic.
- Environment: PI_FORCE_HYPERLINKS, PI_NO_HYPERLINKS, PI_LINK_SCHEME, PI_FORCE_IMAGE_PROTOCOL, PI_KITTY_PLACEHOLDERS, PI_NO_KITTY_PLACEHOLDERS, PI_NO_KITTY_FILES, PI_FORCE_SYNC_OUTPUT, PI_TUI_SYNC_OUTPUT, PI_NO_SYNC_OUTPUT, PI_NOTIFICATIONS, PI_NO_DESKTOP_NOTIFY, PI_NO_GLYPH_PROTOCOL, PI_TUI_NATIVE, PI_TUI_RESIZE_IN_PLACE, PI_TUI_RESIZE_SCROLLBACK, PI_TUI_RAW_BACKSPACE_IS_CTRL, PI_TUI_WRITE_LOG, PI_LOOP_SAMPLER, OMP_TUI_DEBUG.

## Reuse

Blood packages (`blood/pkg`):
- `terminal`: host.blood (raw mode, size), input.blood with input/{stream,escape,replies}.blood (kitty keys, legacy VT, SGR mouse, bracketed paste, size reports), split_scrollback.blood, scroll.blood, encode.blood, sanitize.blood, caps_replies.blood, color_caps.blood, grid/cell/draw.blood.
- `tui`: runtime.blood, input.blood, vlist.blood, view.blood, harness.blood (tests), kit/{dialog,table,feedback,chrome}.blood. Its widgets are not omp's look (DECISIONS D11).
- `ui/tokens/text.blood` (scalar, cluster and string width, wrap breaks, fit).
- `md` (stream.blood, block/inline, render_ansi.blood), `syntax/syntax.blood` (small language set; upstream highlights with syntect), `tree_sitter`, `diff` (diff.blood, jsdiff.blood, render.blood), `mermaid`, `math/tex` (TeX parser and symbol tables; its layout is for glyphs, not cells), `image` (decode, resize), `color`, `ansi/scan.blood`, `fuzzy`, `svg` (raster), `motion` (wheel, ease), `watch` (theme reload), `vt` (virtual terminal for screen tests; protocol/sixel.blood and kitty/graphics.blood are the receiving side), `pty`.

Sister port (`packages/tui`): composer.blood, editor.blood, burst.blood (paste detection), history.blood, markdown.blood, math.blood, theme.blood, color.blood, text.blood, rows.blood, line.blood, transcript.blood, scrollback.blood, wheel.blood, status.blood, images.blood, pictures.blood, clipboard.blood, links.blood, fuzzy.blood, terminal_setup.blood, app.blood, run.blood, frame.blood, rewind.blood; `packages/cli`: editor.blood, keys.blood, key_model.blood, picker.blood, menu.blood, footer.blood, welcome.blood.

## Assets

- packages/tui/src/theme/data/defaults.json (300448 B, 100 themes), dark.json (2838 B), light.json (2874 B), symbols.json (29247 B: presets, fallbacks, spinners, languages, command icons, brand colours).
- packages/tui/src/driver/glyph-bundle.json (74047 B, Glyph Protocol icons).
- packages/coding-agent/src/ui/welcome/tips.txt (3604 B).
- Tables inside code, to copy verbatim: logo, wordmark and gradient stops (ui/welcome/logo.ts), status presets (modes/view-model/status-line/presets.ts), LaTeX symbol tables (packages/tui/src/text/latex.ts), keybinding definitions (config/keybindings/{tui,app}-keybindings.ts), image diacritics (driver/images/diacritics.ts).

## Rows

### Keybindings: definitions and config file

- [x] TUI-001 (P1) Editor defaults (action = chords): `tui.editor.cursorUp` up, `cursorDown` down, `cursorLeft` left/ctrl+b, `cursorRight` right/ctrl+f, `cursorWordLeft` alt+left/ctrl+left/alt+b, `cursorWordRight` alt+right/ctrl+right/alt+f, `cursorLineStart` home/ctrl+a, `cursorLineEnd` end/ctrl+e, `pageUp` pageUp, `pageDown` pageDown, `selectAll` super+a. packages/coding-agent/src/config/keybindings/tui-keybindings.ts:10
- [x] TUI-002 (P1) Deletion, kill-ring and history defaults: `deleteCharBackward` backspace, `deleteCharForward` delete/ctrl+d, `deleteWordBackward` ctrl+w/alt+backspace/ctrl+backspace/super+alt+backspace, `deleteWordForward` alt+delete/alt+d/ctrl+delete/super+alt+delete/super+alt+d, `deleteToLineStart` ctrl+u, `deleteToLineEnd` ctrl+k, `yank` ctrl+y, `yankPop` alt+y, `undo` ctrl+-/ctrl+_, `redo` ctrl+^/ctrl+shift+6, `jumpForward` ctrl+], `jumpBackward` ctrl+alt+], `spellingSuggestions` ctrl+. packages/coding-agent/src/config/keybindings/tui-keybindings.ts:10
- [x] TUI-003 (P1) Input and list defaults: `tui.input.newLine` shift+enter/ctrl+j, `submit` enter, `tab` tab, `copy` ctrl+c; `tui.select.up/down/pageUp/pageDown/confirm` = up/down/pageUp/pageDown/enter, `tui.select.cancel` escape/ctrl+c. packages/coding-agent/src/config/keybindings/tui-keybindings.ts:10
- [x] TUI-004 (P1) Session-control defaults: `app.interrupt` escape, `app.clear` ctrl+c, `app.exit` ctrl+d, `app.suspend` ctrl+z, `app.display.reset` alt+l, `app.retry` f5/alt+r, `app.message.followUp` ctrl+q/ctrl+enter, `app.message.dequeue` alt+up/shift+up, `app.approval.approve` ctrl+enter/ctrl+q. packages/coding-agent/src/config/keybindings/app-keybindings.ts:97
- [x] TUI-005 (P1) Model and view defaults: `app.thinking.cycle` shift+tab, `app.thinking.toggle` ctrl+t, `app.model.cycleForward` ctrl+p, `cycleBackward` shift+ctrl+p, `app.model.select` alt+m, `selectTemporary` alt+p, `app.tools.expand` ctrl+o, `app.tools.toggleVisibility` ctrl+shift+o, `app.plan.toggle` alt+shift+p, `app.history.search` ctrl+r, `app.editor.external` ctrl+g. packages/coding-agent/src/config/keybindings/app-keybindings.ts:117
- [x] TUI-006 (P1) `app.clipboard.pasteImage` defaults depend on the platform: ctrl+v (Linux), plus alt+v on Windows, plus super+v on macOS; `pasteTextRaw` ctrl+shift+v/alt+shift+v; `copyLine` alt+shift+l; `copyPrompt` alt+shift+c. packages/coding-agent/src/config/keybindings/app-keybindings.ts:86
- [x] TUI-007 (P1) User bindings are read from `<agent dir>/keybindings.yml`, else `keybindings.yaml`, else legacy `keybindings.json` (JSONC); value is a chord string or a list of strings; other value types are dropped; a file that fails to parse logs a warning and counts as empty. packages/coding-agent/src/config/keybindings/config-file.ts:138
- [x] TUI-008 (P1) Chords are case-insensitive and canonicalised to modifier order ctrl+alt+shift+super; `esc`/`return` = `escape`/`enter`; a single uppercase letter means shift+letter; `shift+?` (a shifted symbol) means `?`; `ctrl++` is Ctrl plus the plus key. packages/coding-agent/src/config/keybindings/key-id.ts:165
- [x] TUI-009 (P1) A user binding replaces an action's defaults entirely; an empty list unbinds. Unknown action ids are ignored; repeated chords in one list are deduplicated. packages/coding-agent/src/config/keybindings/keybindings.ts:128
- [x] TUI-010 (P1) Actions keep a fixed fallback when unbound: interrupt→escape, tools expand→ctrl+o, external editor→ctrl+g, follow-up and approve→ctrl+enter/ctrl+q. packages/coding-agent/src/config/keybindings/matchers.ts:21
- [x] TUI-011 (P1) Key releases never trigger an action; auto-repeats do. packages/coding-agent/src/config/keybindings/keybindings.ts:170
- [x] TUI-012 (P2) Remaining defaults: `app.ask.hide` alt+h, `app.ask.note` n/alt+n, `app.local.open` alt+g, `app.btw.inject` alt+i, `app.btw.fold` alt+s, `app.agents.hub` alt+a, `app.session.observe` ctrl+s, `app.links.hint` alt+o, `app.stt.pushToTalk` space, `app.live.toggle` ctrl+l, `app.tree.graph` alt+b. packages/coding-agent/src/config/keybindings/app-keybindings.ts:149
- [x] TUI-013 (P2) Fullscreen transcript defaults (only with `tui.screen` fullscreen; inline the keys reach the editor): page pageUp/pageDown, previous/next prompt alt+pageUp/alt+pageDown, search alt+/, copy selection alt+c/ctrl+shift+c/super+c, line ctrl+shift+up|ctrl+up and ctrl+shift+down|ctrl+down, top ctrl+home, bottom ctrl+end; half-page and selection-extension actions are unbound. packages/coding-agent/src/config/keybindings/app-keybindings.ts:216
- [x] TUI-014 (P2) Session-picker defaults: `app.session.togglePath` ctrl+p, `toggleSort` ctrl+s, `rename` ctrl+r, `delete` backspace/delete, `deleteNoninvasive` ctrl+backspace, `pin` alt+k, `unpin` alt+shift+k, `family` alt+e; `new`, `tree`, `fork`, `resume`, `app.stt.toggle`, `app.tree.previousBranch/nextBranch` unbound. packages/coding-agent/src/config/keybindings/app-keybindings.ts:293
- [x] TUI-015 (P2) Old unqualified action names (`interrupt`→`app.interrupt`, `cursorUp`→`tui.editor.cursorUp`, `toggleSessionNamedFilter`→`app.session.togglePath`, full table) are renamed, and a migrated file or a legacy JSON one is written back as YAML in action-definition order with unknown actions last; if writing fails the old file stays the source. packages/coding-agent/src/config/keybindings/config-file.ts:27
- [x] TUI-016 (P2) With a named profile the default profile's bindings are merged below the profile's own, action by action; the inherited file is never rewritten. packages/coding-agent/src/config/keybindings/config-file.ts:209
- [x] TUI-017 (P2) When the user binds `ctrl+q` or `shift+up` to another action and left follow-up / dequeue at defaults, that chord is removed from follow-up / dequeue. packages/coding-agent/src/config/keybindings/keybindings.ts:32
- [x] TUI-018 (P2) A chord the user bound to two or more actions is reported as a conflict (defaults never conflict). packages/coding-agent/src/config/keybindings/keybindings.ts:138
- [x] TUI-019 (P2) Lists and dialogs follow the `tui.select.*` and `tui.editor.*` remaps: a remapped key acts as up/down/page/confirm, and the default key it was moved off does nothing. packages/coding-agent/src/config/keybindings/matchers.ts:91
- [ ] TUI-020 (P2) Reloading re-reads both keybinding files and re-applies to widgets without restart. packages/coding-agent/src/config/keybindings/keybindings.ts:117

### Push-to-talk on a held key

- [ ] TUI-021 (P2) Holding the `app.stt.pushToTalk` key (space) starts recording once 2 consecutive gaps between repeats are each ≤120 ms and differ by ≤max(18 ms, 35% of the smaller); the characters typed during that run are deleted. Deliberate taps and irregular typing stay typed. packages/coding-agent/src/config/keybindings/space-hold.ts:103
- [ ] TUI-022 (P2) The hold ends 250 ms after the last repeat (a release timer more than 100 ms late re-arms once, for a stalled loop) or at the first other key, which then acts normally. packages/coding-agent/src/config/keybindings/space-hold.ts:235
- [ ] TUI-023 (P3) When the terminal reports holds itself (Tern `hold` feature) no cadence is measured; the field lists Tern key names (`super`→`cmd`, `pageUp`→`page_up`) and hold on/off events start and stop recording, first removing the typed character. packages/coding-agent/src/config/keybindings/space-hold.ts:184

### Input tokenizer: sequences, timeouts, paste

- [x] TUI-024 (P1) Input bytes are decoded as a UTF-8 stream (a character split across reads stays whole) and split into one token per key or sequence: CSI, SS3 (`ESC O x`), ESC+char (Alt), double-ESC meta CSI/SS3, strings (OSC/DCS/APC/PM/SOS ended by BEL or ST), and single characters including surrogate pairs. packages/tui/src/driver/input/tokenizer.ts:355
- [x] TUI-025 (P1) A lone ESC is delivered as Escape after 20 ms without further bytes; with the kitty protocol active a lone ESC waits 1000 ms (it is then a split sequence, not a key). packages/tui/src/driver/input/tokenizer.ts:579
- [x] TUI-026 (P1) Incomplete sequences are flushed after: 100 ms for an ordinary CSI or double-ESC, 1000 ms for reply-shaped CSI (`ESC[?`,`<`,`>`,`=`, in-band size `ESC[48;h;w;`), 20 ms for a bare introducer (`ESC [`, `ESC ]`). packages/tui/src/driver/input/tokenizer.ts:579
- [x] TUI-027 (P1) `ESC ESC` followed by `[`/`O` sequence is one token (Alt+arrow); `ESC ESC [<…` (mouse/report) delivers Escape and then the report. packages/tui/src/driver/input/tokenizer.ts:370
- [x] TUI-028 (P1) With bracketed paste, everything between `ESC[200~` and `ESC[201~` is one paste event, also split across reads; escape bytes inside stay in the text and a nested `ESC[200~` is removed. packages/tui/src/driver/input/tokenizer.ts:843
- [x] TUI-029 (P1) A paste with no terminator ends 500 ms after its last chunk and is delivered with what arrived. packages/tui/src/driver/input/tokenizer.ts:766
- [x] TUI-030 (P1) Without bracketed paste, reads that contain newlines are held 10 ms; a burst with ≥2 line breaks followed by more text is one paste (CRLF counts once); if it ends in a single typed Enter and has no other lone CR ending, the Enter is delivered separately after the paste. A stalled event loop releases the burst as keys. packages/tui/src/driver/input/tokenizer.ts:713
- [x] TUI-031 (P2) X10 mouse (`ESC[M` + 3 bytes), Linux console `ESC[[A`–`ESC[[E`, rxvt `ESC[…$`, and DECRPM `ESC[?1;2$y` each end where their form ends; a control byte inside a CSI ends it there; a CSI longer than 4096 bytes is cut. packages/tui/src/driver/input/tokenizer.ts:388
- [x] TUI-032 (P2) A paste over 64 MiB is delivered up to what was collected and the remaining bytes up to `ESC[201~` are discarded. packages/tui/src/driver/input/tokenizer.ts:909
- [x] TUI-033 (P2) After a typed CR/LF (or kitty Enter) in one read, the rest of the read is processed on the next tick, so the submit handler runs before later typed text. packages/tui/src/driver/input/tokenizer.ts:451
- [x] TUI-034 (P2) A kitty CSI-u printable key followed within 10 ms by the same raw character delivers it once. packages/tui/src/driver/input/tokenizer.ts:699
- [x] TUI-035 (P2) An in-band resize report missing its final `t` is completed; a `t` arriving within 150 ms is swallowed. packages/tui/src/driver/input/tokenizer.ts:682
- [x] TUI-036 (P2) A control-string reply (OSC, kitty graphics `_G`, Glyph `_25a1;`, DCS `>|`/`$r`/`+r`, TSP) split across reads is collected for up to 5 s; a keystroke that cannot belong to it (CR in a non-DCS, control byte, ESC not followed by `\`) abandons the string and is delivered; keys typed during a stall are delivered, not swallowed. packages/tui/src/driver/input/tokenizer.ts:631
- [x] TUI-037 (P2) An abandoned reply that continues within 10 s is rejoined; a string over 16 MiB is discarded up to its terminator. packages/tui/src/driver/input/tokenizer.ts:279
- [x] TUI-038 (P2) A string introducer that turns out not to be a reply (`Alt+]`, `Alt+P`, `Alt+_`) delivers the 2-byte Alt chord and keeps the following bytes as keys. packages/tui/src/driver/input/tokenizer.ts:546

### Key decoding

- [x] TUI-039 (P1) Key ids are `ctrl+alt+shift+super+<key>` with names escape, enter, tab, backspace, delete, insert, clear, home, end, pageUp, pageDown, up, down, left, right, space, f1–f34; an uppercase letter is `shift+<lower>` with the typed text kept. packages/tui/src/driver/input/keys.ts:35
- [x] TUI-040 (P1) Control bytes: 0x0D and 0x0A = enter, 0x09 tab, 0x7F backspace, 0x00 ctrl+space, 1–26 ctrl+letter, 28–31 ctrl+\ ctrl+] ctrl+^ ctrl+_; C1 characters are dropped. packages/tui/src/driver/input/keys.ts:58
- [x] TUI-041 (P1) ESC+key is Alt: alt+backspace, alt+enter, alt+tab, alt+space, ctrl+alt+letter; without kitty `ESC B`/`ESC F` are alt+left/alt+right. packages/tui/src/driver/input/keys.ts:96
- [x] TUI-042 (P1) Legacy CSI/SS3 decode arrows, home/end, F1–F12 (`~` numbers 1–34), `CSI Z` = shift+tab, xterm modifier parameter (mask = n−1), lock bits ignored, hyper/meta rejected. packages/tui/src/driver/input/keys.ts:337
- [x] TUI-043 (P1) Kitty `CSI code[:shifted[:base]];mods[:event];text u`: event 1 press, 2 repeat, 3 release; associated text wins; Caps Lock uppercases a letter's text; non-ASCII keys with modifiers take the base-layout key; keypad codes type their digit unmodified and navigate when modified; other private-use codes are ignored. packages/tui/src/driver/input/keys.ts:277
- [x] TUI-044 (P1) xterm modifyOtherKeys `CSI 27;mods;code~` decodes like CSI-u. packages/tui/src/driver/input/keys.ts:354
- [x] TUI-045 (P1) Terminal replies never reach the editor: DA1, DA2, kitty flags, DECRPM, color scheme 997, DSR, CPR (only while one is pending), XTWINOPS 4/6/8/48, OSC 4/10/11/12 colors, OSC 99, iTerm cell size, XTVERSION, kitty graphics replies; unrecognized sequences are dropped with a debug log. packages/tui/src/driver/input/replies.ts:166
- [x] TUI-046 (P1) Mouse: SGR `CSI <b;x;y M/m` (and legacy X10) gives 0-based row/col, left/middle/right/none, press/release/drag/move, wheel up/down/left/right, shift/alt/ctrl. packages/tui/src/driver/input/mouse.ts:23
- [x] TUI-047 (P2) Byte 0x08 is `backspace`, or `ctrl+backspace` where the terminal sends it for that chord (Windows Terminal family). packages/tui/src/driver/input/keys.ts:72
- [x] TUI-048 (P2) rxvt forms: `CSI a-e` = shift+arrows, `SS3 a-e` = ctrl+arrows, `CSI n$` shift and `CSI n^` ctrl variants; Linux console `ESC[[A-E` = F1–F5; application keypad `SS3 j-y`, `X`, `M` type digits, operators and Enter. packages/tui/src/driver/input/keys.ts:371
- [x] TUI-049 (P2) The first key delivered after a paste in the same read is flagged `afterPaste`. packages/tui/src/driver/input/decoder.ts:166
- [x] TUI-050 (P2) `CSI <n>;5u` / `CSI 27;5;<n>~` control keys re-encoded inside a paste (tmux popups) are turned back into the control bytes. packages/tui/src/driver/input/decoder.ts:187
- [x] TUI-051 (P2) Focus reports `CSI I`/`CSI O` become focus events. packages/tui/src/driver/input/decoder.ts:148
- [ ] TUI-052 (P3) Windows win32-input-mode records `CSI vk;sc;uc;down;state;repeat_` are translated to VT bytes (AltGr types its character, surrogates joined, repeat capped at 65535, Alt-code on Alt release), inside pastes too. packages/tui/src/driver/input/win32.ts:104
- [ ] TUI-053 (P3) Tern protocol messages `ESC _ <id>;verb;k=v;…;body ST` (or OSC 877) are parsed into events. packages/tui/src/driver/input/tsp.ts:21

### Terminal session: start, probing, restore

- [x] TUI-054 (P1) Start: raw mode, then `ESC[?2004h` (bracketed paste) and normal cursor/keypad mode `ESC[?1l ESC>`; probes are written inside a hidden guard (`ESC 7`, autowrap off, conceal) so echoes are invisible. packages/tui/src/driver/process/terminal-input.ts:483
- [x] TUI-055 (P1) Startup waits for the kitty, background and mode probes at most 250 ms; each probe ends with DA1 as a sentinel and gives up after 5 s. packages/tui/src/driver/process/terminal-input.ts:535
- [x] TUI-056 (P1) Keyboard: `CSI ?u` is asked first; a reply enables kitty with `CSI >5u` (disambiguate + alternate keys; 1 on ConPTY) keeping the event-type bit 2 if already set; without reply modifyOtherKeys `CSI >4;2m` is enabled (not on the native Windows console or unknown SSH terminals). packages/tui/src/driver/process/terminal-input.ts:1285
- [x] TUI-057 (P1) Modes are queried with DECRQM 2026, 2048, 2031, 2004, 1010, 1011, 1007 and 2027 (not inside a multiplexer), plus XTVERSION and `CSI 16t`; iTerm2 cell size, Sixel geometry, OSC 99 support and the Glyph Protocol are asked where relevant. packages/tui/src/driver/process/terminal-input.ts:1032
- [x] TUI-058 (P1) DECRPM answers switch features: 2026 synchronized output (env override wins), 2048 in-band resize, 2031 color-scheme reports, 2004 paste re-arm, 2027 grapheme clusters; 1010/1011 scroll-on-output are turned off and restored on exit; 1007 alternate scroll on the alternate screen. packages/tui/src/driver/process/terminal-input.ts:1453
- [x] TUI-059 (P1) Terminal size comes from the OS (fallback 80×24) and follows resize events, SIGWINCH and in-band `CSI 48` reports, which also set the cell pixel size. packages/tui/src/driver/process/terminal-input.ts:887
- [ ] TUI-060 (P1) Stop restores, in order: progress, focus and mouse reporting, modifyOtherKeys, win32 mode, in-band resize, color reports, restored modes, paste 2004/5522 off, cursor shape, normal keys, grapheme mode, then kitty pop `CSI <u`, title pop, WezTerm unicode pop; the previous raw state returns. packages/tui/src/driver/process/terminal-input.ts:836 — Blood’s terminal.Host registers the inverse writes in reverse order. The exact upstream restore order needs a change there.
- [x] TUI-061 (P1) Restore also runs on process exit; a revoked tty (EIO, EBADF, ENXIO, ENOTTY) on leaving raw mode is ignored. packages/tui/src/driver/process/terminal-input.ts:864
- [x] TUI-062 (P1) Before handing the terminal back, pending input is drained: writes flushed, then 50 ms idle (at most 1 s), so late replies do not land in the shell. packages/tui/src/driver/process/terminal-input.ts:547
- [x] TUI-063 (P1) stdin end, close or error is reported once as a disconnect (`stdin ended`, `stdin closed`, `stdin failed`). packages/tui/src/driver/process/terminal-input.ts:872
- [x] TUI-064 (P2) Inside tmux bracketed paste is re-enabled (`CSI ?2004h`) on the next key, mouse or focus-in after input, never during a paste. packages/tui/src/driver/process/terminal-input.ts:990
- [x] TUI-065 (P2) On a Herdr desktop pane an in-band size differing from the pty is replaced by the pty size after 500 ms. packages/tui/src/driver/process/terminal-input.ts:919
- [x] TUI-066 (P2) The window title is set with OSC 0 with control characters removed; the previous title is saved (`CSI 22;0t`) on first set and restored on stop. packages/tui/src/driver/process/terminal-input.ts:694
- [x] TUI-067 (P2) Mouse tracking: click 1000, drag 1002, any 1003 with SGR 1006; focus reporting 1004 on request. packages/tui/src/driver/process/terminal-input.ts:706
- [x] TUI-068 (P2) Taskbar progress: OSC `9;4;3` while busy, `9;4;0` when done, repeated every 1 s on terminals that need a keepalive. packages/tui/src/driver/process/terminal-input.ts:741
- [x] TUI-069 (P2) The alternate screen re-pushes kitty flags (or modifyOtherKeys) on entry and pops and re-asserts them on return. packages/tui/src/driver/process/terminal-input.ts:797
- [x] TUI-070 (P2) Dark or light is taken from OSC 11 background luminance, or from color-scheme reports (`CSI ?997;1/2 n`), which trigger a debounced (100 ms) background re-query; under tmux the query is passed through and re-read after 100 ms; Zellij on macOS is not trusted. packages/tui/src/driver/process/terminal-input.ts:1367
- [x] TUI-071 (P2) WezTerm gets Unicode version 14 pushed for the session; terminals that need it have emoji presentation width measured with a CPR probe (advance 1 or 2 cells). packages/tui/src/driver/process/terminal-input.ts:1169
- [x] TUI-072 (P2) Sixel is enabled when DA1 lists attribute 4 and the geometry query succeeds (or local Windows Terminal), under tmux only if the client renders it; never when an image protocol is forced or already chosen. packages/tui/src/driver/process/terminal-input.ts:1324
- [ ] TUI-073 (P2) The Windows Console is read through its own reader thread with VT input enabled and the previous console mode restored. packages/tui/src/driver/process/terminal-input.ts:154 — The pinned Blood terminal.Host.wait returns ENOSYS on Windows. The separate Windows input reader is missing.
- [ ] TUI-074 (P3) On native Windows console or WSL without kitty, win32-input-mode `CSI ?9001h` is enabled; kitty replaces it. packages/tui/src/driver/process/terminal-input.ts:1307
- [ ] TUI-075 (P3) Cursor shape default/block/underline/bar is set with `CSI 0/2/4/6 SP q`. packages/tui/src/driver/process/terminal-input.ts:731
- [ ] TUI-076 (P3) Without mode 2031, macOS watches the system appearance and re-queries at 25/50/100/250/500/1000 ms; Windows Terminal polls every 30 s. packages/tui/src/driver/process/terminal-input.ts:1129
- [ ] TUI-077 (P3) Cursor position is queried with `CSI 6n` with a 500 ms timeout. packages/tui/src/driver/process/terminal-input.ts:761
- [ ] TUI-078 (P3) The Glyph Protocol registers omp's own icon glyphs when the terminal reports `glyf` support and confirms them. packages/tui/src/driver/process/terminal-input.ts:1097
- [ ] TUI-079 (P3) The Tern native protocol hello is sent unless `PI_TUI_NATIVE=0`, `TERN_TSP=0`, a multiplexer or devenv swallows APC; `PI_TUI_NATIVE=1` forces it outside tmux. packages/tui/src/driver/process/terminal-input.ts:1073

### Terminal detection and environment variables

- [x] TUI-080 (P1) The emulator is identified as base, trueColor, kitty, ghostty, wezterm, iterm2, vscode, alacritty, warp, orca, otty, rio, rex, tern, monstar or windowsTerminal from TERM_PROGRAM (`zed`→alacritty), then KITTY_WINDOW_ID, GHOSTTY_RESOURCES_DIR, WEZTERM_PANE, ITERM_SESSION_ID, VSCODE_PID, ALACRITTY_WINDOW_ID, WT_SESSION, LC_TERMINAL, tmux client names, TERM, COLORTERM. packages/tui/src/driver/caps/identity.ts:198
- [x] TUI-081 (P1) Each terminal has a profile: image protocol, truecolor, hyperlinks, synchronized output, notification (bell, osc9, osc99), Jamo width, progress keepalive, text sizing, emoji widths, styled underlines; `base` has none of them. packages/tui/src/driver/caps/identity.ts:97
- [x] TUI-082 (P1) Multiplexer detection order: herdr, tmux, screen, zellij, cmux, wmux, then TERM `tmux*`/`screen*`, then orca. packages/tui/src/driver/mux/detect.ts:54
- [x] TUI-083 (P1) Truecolor when the profile says so, `COLORTERM` is truecolor/24bit, WT_SESSION, or local Windows; else 256 colors if TERM contains `256`, else 16. packages/tui/src/driver/caps/env.ts:160
- [x] TUI-084 (P1) Synchronized output is off with `PI_NO_SYNC_OUTPUT=1` or `PI_TUI_SYNC_OUTPUT=0`, on with `PI_FORCE_SYNC_OUTPUT=1`/`PI_TUI_SYNC_OUTPUT=1`; else on for Herdr, off in other multiplexers, on with TERM_FEATURES `Sy`, Windows Terminal, or the profile. packages/tui/src/driver/caps/env.ts:11
- [x] TUI-085 (P1) OSC 8 links: `PI_NO_HYPERLINKS=1`/`PI_FORCE_HYPERLINKS=1` override; off in screen, in tmux only with tmux ≥3.4, on in Herdr, else by profile. packages/tui/src/driver/caps/env.ts:18
- [ ] TUI-086 (P2) `PI_FORCE_IMAGE_PROTOCOL` = kitty|sixel|iterm|iterm2|none|off|0 forces the image protocol; images are off in VS Code, Alacritty, Herdr, Paseo, Warp on Windows/WSL, and kitty under tmux without passthrough. packages/tui/src/driver/caps/env.ts:82
- [x] TUI-087 (P2) Before the background reply, dark mode comes from `COLORFGBG` (background 7 or ≥9 means light), else dark. packages/tui/src/driver/caps/env.ts:133
- [ ] TUI-088 (P2) Background color specs `rgb:`/`rgba:` (1–4 hex digits per channel) and `#RRGGBB` are accepted; dark when relative luminance < 0.5. packages/tui/src/driver/caps/color.ts:17
- [x] TUI-089 (P3) Italics are off in GNU screen. packages/tui/src/driver/caps/env.ts:146

### Notifications

- [x] TUI-090 (P1) A notification is the bell, OSC 9 (`title: body`) or OSC 99 by terminal; `PI_NOTIFICATIONS=off|0|false` suppresses all. packages/tui/src/driver/notify.ts:36
- [ ] TUI-091 (P2) On Linux with a session bus and only a bell, a desktop notification is sent too with `notify-send` (else `gdbus`), app `omp`, 5000 ms, urgency low/normal/critical; `PI_NO_DESKTOP_NOTIFY=1` disables. packages/tui/src/driver/desktop-notify.ts:46
- [x] TUI-092 (P2) Inside Herdr or cmux their own notify command is run; inside tmux the sequence is passthrough-wrapped plus BEL; Zellij gets sequence plus BEL. packages/tui/src/driver/mux/notify.ts:40
- [ ] TUI-093 (P3) Rich OSC 99 (when the terminal answered `title` support) sends id, app name, actions, urgency, type, icon, sound, expiry, with title and body in 2048-byte chunks, unsafe text base64 (`e=1`). packages/tui/src/driver/notify.ts:155

### Driver lifecycle, disconnect, backpressure

- [x] TUI-094 (P1) stdout error, stdin loss or stalled output marks the terminal dead: the screen is restored, a warning `pi-tui: terminal disconnected; stopping` is logged and the process ends with SIGHUP / exit code 129 (1000 ms grace). The port draws nothing while the terminal takes nothing, so no backlog grows: it waits, a signal ends it, and at the end it waits one second. packages/tui/src/driver/index.ts:223
- [ ] TUI-095 (P1) A crash, signal or fatal error hands the terminal back (screen, cursor, input modes, raw mode, stdout/stderr) before the report is printed; a hard exit does it synchronously. packages/tui/src/driver/session.ts:27 — Blood prints the crash header before terminal cleanup. The stack trace follows cleanup.
- [ ] TUI-096 (P2) While the output backlog exceeds 64 KiB (any backlog when the host owns the grid) frames are held and one repaint follows the drain; no progress for the stall limit disconnects. packages/tui/src/driver/index.ts:286 — The synchronous writer holds one frame in flight. Its stall watchdog does not provide upstream’s 64 KiB backlog threshold and single repaint after draining.
- [x] TUI-097 (P2) On hand-back, queued output is awaited while it makes progress (give up after 3 s without), then unsent frames are dropped and restore sequences re-emitted. packages/tui/src/driver/index.ts:415
- [x] TUI-098 (P2) On Ghostty with kitty images the first image output waits 100 ms after start. packages/tui/src/driver/index.ts:533
- [x] TUI-099 (P2) Resize scrollback policy: `PI_TUI_RESIZE_SCROLLBACK` = rebuild|append|preserve (driver default preserve; the `tui.resizeScrollback` setting default is rebuild); `PI_TUI_RESIZE_IN_PLACE` = 1/0 forces in-place repaint, else Warp, Herdr. packages/tui/src/driver/index.ts:182
- [ ] TUI-100 (P3) `PI_TUI_WRITE_LOG=<path>` logs every written byte. packages/tui/src/driver/index.ts:154

### Output writer: inline screen and scrollback

- [x] TUI-101 (P1) Inline mode draws on the main screen: finished history rows are written once into the terminal's own scrollback (by monotonically increasing batch id), and only the live viewport below is repainted. packages/tui/src/driver/output/writer.ts:809
- [x] TUI-102 (P1) Only changed rows are rewritten, reached with relative cursor moves and line feeds past the bottom; rows left over below a shorter frame are erased. packages/tui/src/driver/output/writer.ts:993
- [x] TUI-103 (P1) When history pushes content up or many rows move (≥3 changed, ≥2 of them moved), the writer scrolls with insert/delete-line instead of rewriting. packages/tui/src/driver/output/writer.ts:908
- [x] TUI-104 (P1) Each update is wrapped in synchronized output (`CSI ?2026h/l`) when supported; otherwise the cursor is hidden while drawing; autowrap is off around row drawing; nothing is written when nothing changed. packages/tui/src/driver/output/writer.ts:1613
- [x] TUI-105 (P1) The viewport is clipped to the screen height from the top; the hardware cursor follows the frame's cursor row/column, clamped to the width, and is hidden when the frame has none. packages/tui/src/driver/output/writer.ts:784
- [x] TUI-106 (P1) On start the frame begins at the current cursor row (after a newline if the column is not 0), so the shell's output above is kept. packages/tui/src/driver/output/writer.ts:414
- [x] TUI-107 (P1) On stop the last pending frame is flushed, the alternate screen left, the cursor moved below the last content line, autowrap and cursor restored. packages/tui/src/driver/output/writer.ts:631
- [x] TUI-108 (P1) Display reset (`alt+l`) clears the screen and scrollback and replays the whole transcript. packages/tui/src/driver/output/writer.ts:517
- [ ] TUI-109 (P2) Under tmux a synchronized update larger than 16 KiB renews the sync begin at line breaks. packages/tui/src/driver/output/writer.ts:1639
- [ ] TUI-110 (P2) A replayed history larger than one screen and one budget (4–64 KiB, adapted to measured speed, 8 ms slices) is painted newest screen first, then older rows are streamed into scrollback in chunks between frames; an image is never split across chunks. packages/tui/src/driver/output/writer.ts:1077

### Output writer: resize and alternate screen

- [x] TUI-111 (P1) Resize events are coalesced for 100 ms; during the drag the live viewport is shown on the alternate screen (skipped for in-place terminals and tmux with rebuild+sync), so scrollback is not filled with fragments. packages/tui/src/driver/output/writer.ts:534
- [x] TUI-112 (P1) After settling with mode `rebuild`, a width change (or a height shrink in a multiplexer) clears scrollback and replays the transcript at the new width; `append` replays without clearing on width change; `preserve` only repaints the viewport. packages/tui/src/driver/output/writer.ts:1486
- [x] TUI-113 (P1) Fullscreen overlays paint on the alternate screen with absolute positioning, only changed rows, using a scroll region when a block moved; leaving restores the inline view unchanged. packages/tui/src/driver/output/writer.ts:1337
- [ ] TUI-114 (P2) Otherwise the viewport is re-anchored from a cursor position report accounting for reflowed line heights; without a reply it assumes the bottom and rewrites unknown rows. packages/tui/src/driver/output/writer.ts:1537
- [ ] TUI-115 (P2) Rows pushed into scrollback by a height shrink are not written a second time. packages/tui/src/driver/output/writer.ts:599
- [ ] TUI-116 (P3) Warp's one-row echo resize after switching screens is ignored (repaint only). packages/tui/src/driver/output/writer.ts:543

### Output writer: row normalising

- [x] TUI-117 (P1) Every row is normalised: tabs expanded, CR/LF removed, cut to the width without ellipsis, SGR reset appended when styles are open and an open OSC 8 link closed; trailing blank cells are erased with `CSI K` unless a background, underline, reverse, strike, overline or link makes them visible. packages/tui/src/driver/output/ansi.ts:44
- [x] TUI-118 (P2) On terminals without synchronized output moved rows are shifted with delete/insert line along the longest common subsequence, so no intermediate screen shows a row twice. packages/tui/src/driver/output/shift.ts:20
- [ ] TUI-119 (P3) Kitty text sizing (OSC 66) rows cover cells of the rows below; those cells are skipped, not erased. packages/tui/src/driver/output/ansi.ts:216

### Terminal images

- [x] TUI-120 (P1) Images are sized to fit `maxColumns`/`maxRows` keeping aspect with the cell pixel size (default 9×18); without bounds they take natural size. packages/tui/src/driver/images/fit.ts:53
- [x] TUI-121 (P1) Without an image protocol (or for non-placeholder images inside table cells) the fallback label, truncated to the width, is shown. packages/tui/src/driver/images/store.ts:236
- [x] TUI-122 (P2) Kitty: PNG transmitted `a=t,f=100,q=2` in 4096-byte base64 chunks, placed per row with source rectangles (`a=p,C=1`), deleted with `a=d,d=I`; non-PNG images are converted to PNG first; a failed conversion shows the label. packages/tui/src/driver/images/kitty.ts:24
- [x] TUI-123 (P2) Kitty placeholders (U+10EEEE with row/column diacritics, id in the foreground color) are used where supported, e.g. under tmux. packages/tui/src/driver/images/kitty.ts:119
- [x] TUI-124 (P2) iTerm2: `OSC 1337;File=inline=1;width=C;height=R:<base64>`, anchored on the last reserved row. packages/tui/src/driver/images/iterm.ts:12
- [x] TUI-125 (P2) Sixel: encoded to the pixel size with the terminal background (else black/white), "pending" rows reserve space until done, encode failure shows the label; sixel/iTerm images are never taller than the screen. packages/tui/src/driver/images/sixel.ts:20
- [x] TUI-126 (P2) At most `tui.maxInlineImages` (default 8) newest images stay live; older ones are deleted from the terminal and replaced by their label (not on iTerm2). packages/tui/src/driver/images/store.ts:309
- [ ] TUI-127 (P2) An image whose top has scrolled off the viewport is replaced by blank rows rather than drawn partially (sixel is cut in 6-pixel bands). packages/tui/src/driver/images/anchor.ts:65
- [ ] TUI-128 (P2) tmux passthrough wraps image and notification sequences (`ESC P tmux; … ESC \` with doubled ESC); screen uses its own DCS wrap; kitty under tmux needs `allow-passthrough`. packages/tui/src/driver/mux/tmux.ts:98
- [ ] TUI-129 (P3) On a local kitty-capable terminal images are sent as a file path (`t=f`) after a probe succeeds; files over 400 MiB or changed are sent inline. packages/tui/src/driver/images/store.ts:572

### Width, truncation and wrapping

- [x] TUI-130 (P1) Display width is per grapheme: East Asian wide and emoji 2, combining marks 0, escape sequences 0, tab = tab width; OSC 66 spans count scale × width. packages/tui/src/text/width.ts:102
- [x] TUI-131 (P1) Truncation cuts to cells with a `…` (also `...` or nothing), can pad, never splits a grapheme, and keeps the background colour under the ellipsis and padding. packages/tui/src/text/width.ts:271
- [x] TUI-132 (P1) Word wrap breaks at spaces, hard-breaks longer words, carries SGR state and OSC 8 links across rows, trims trailing spaces, and handles explicit newlines. crates/natives/src/text.rs:1455
- [x] TUI-133 (P1) Untrusted text is stripped of C0/C1 controls and escapes (tab/newline kept); process output keeps only what follows the last `\r` on a line. packages/tui/src/text/sanitize.ts:18
- [x] TUI-134 (P1) Home directory paths are shown as `~`, also inside prose, URLs untouched. packages/tui/src/text/sanitize.ts:59
- [x] TUI-135 (P1) OSC 8 hyperlinks are ST-terminated with an optional id to join wrapped parts; text already linked or targets with control bytes are left alone. packages/tui/src/text/osc.ts:19
- [ ] TUI-136 (P2) Hangul compatibility jamo (U+3131–318E) width follows the terminal profile (1, 2, or platform default: 1 on macOS terminals, else 2); changing it invalidates cached rows. packages/tui/src/text/width.ts:40
- [ ] TUI-137 (P2) Emoji with VS16 are measured 1 or 2 by the terminal's emoji profile. packages/tui/src/driver/caps/identity.ts:262
- [x] TUI-138 (P2) Start and middle truncation keep the tail (`…tail`) or both ends (tail gets the extra cell); single-line previews escape newline/tab as `\n`/`\t`. packages/tui/src/text/width.ts:291
- [x] TUI-139 (P2) CJK text breaks between ideographs with kinsoku rules (closing punctuation and small kana never start a row, opening ones never end it); Hangul breaks only at spaces. crates/natives/src/text.rs:1056
- [x] TUI-140 (P2) Character wrapping fills each row exactly, moving a wide glyph that does not fit to the next row. packages/tui/src/text/width.ts:372

### Syntax highlighting

- [x] TUI-141 (P1) Code is coloured with 11 theme colours (comment, keyword, function, variable, string, number, type, operator, punctuation, inserted, deleted); an unknown language is shown uncoloured. crates/natives/src/highlight.rs:409
- [x] TUI-142 (P1) Language names resolve by the alias table first (ts, js, py, rs, sh, yml, dockerfile, just, …), then grammar name or extension, case-insensitive. crates/natives/src/highlight.rs:244
- [x] TUI-143 (P2) Streaming code is highlighted incrementally by whole lines with the parser state carried; the result equals highlighting at once, the unfinished last line is previewed without committing. crates/natives/src/highlight.rs:646
- [x] TUI-144 (P2) File paths map to a language by extension or special name. packages/tui/src/text/lang.ts:7

### Markdown: blocks

- [x] TUI-145 (P1) Replies render GFM: paragraphs, headings, fenced and indented code, quotes, nested lists, task items, tables, rules, HTML blocks, math; unknown constructs show their source text wrapped. packages/tui/src/text/markdown/render.ts:203
- [x] TUI-146 (P1) Headings: H1 bold underline, H2 bold, H3 bold italic, H4 italic, H5 faint bold, H6 faint italic, all in the heading colour; no `#` marks. packages/tui/src/text/markdown/render.ts:278
- [x] TUI-147 (P1) Lists use `- ` or `N. ` (honouring the start number), nested lists indent 2, task items show `[ ]`/`[x]`, continuation lines hang under the text. packages/tui/src/text/markdown/render.ts:1058
- [x] TUI-148 (P1) Quotes get a `▏ ` border (theme symbol) and quote colour, kept after nested styles. packages/tui/src/text/markdown/render.ts:1043
- [x] TUI-149 (P1) Code blocks show ```` ```lang ```` fence rows in the border colour, body indented 2 (setting), syntax highlighted; in framed mode `╌╌ lang ╌╌` hairlines (ascii `-`) capped at 80 cells; URLs inside code become links when hyperlinks are on. packages/tui/src/text/markdown/render.ts:883
- [x] TUI-150 (P1) `diff`/`patch` fences colour headers, hunks, added, removed and note lines, take the file path from the headers or info string, and separate files. packages/tui/src/text/markdown/diff-fence.ts:30
- [x] TUI-151 (P1) Tables are box-drawn with alignment; columns take natural width, else shrink toward their longest word (cap 30) and wrap; narrower than one cell per column shows the raw source. packages/tui/src/text/markdown/table.ts:80
- [ ] TUI-152 (P2) `mermaid` fences draw as box art in theme colours, choosing among authored, TD and LR layouts the one that fits the width with fewest rows; a failed render shows the code. packages/tui/src/text/markdown/mermaid.ts:60
  Flowchart chains and branches (TD, TB, LR) agree with ten upstream renders. Other diagram types, cycles and reverse layouts still fall back to code.
- [x] TUI-153 (P2) A thematic break is at most 80 cells and uses `═`, `━`, `─` or `—` by the source character. packages/tui/src/text/markdown/render.ts:840
- [x] TUI-154 (P2) HTML made only of formatting tags (lists, p, br, code, hr, blockquote) draws as that structure; other HTML shows as written. packages/tui/src/text/markdown/render.ts:252
- [ ] TUI-155 (P2) `:::note|tip|important|warning|caution|insight [title]` (aliases info, hint, warn, danger, error), GitHub `> [!KIND]` and `<details>` render as callouts with a `┃` bar, icon and tone, or folds with `▾`. packages/tui/src/text/markdown/directives.ts:60
- [ ] TUI-156 (P2) `:::tabs`/`:::tab`, `:::columns`/`:::column` (side by side if each column ≥30 cells, else tabs), `:::cards`/`:::card` (boxes, two per row if ≥30 each). packages/tui/src/text/markdown/render.ts:419
- [ ] TUI-157 (P2) `:::steps` (alias timeline) numbers items with done/failed/pending glyphs from `✓ ✗ [x] [ ] ○ [!]`; `:::stats` (metrics) draws value tiles with `→` change and percent; `:::tree` draws a tree. packages/tui/src/text/markdown/render.ts:631
- [ ] TUI-158 (P2) `[INFERENCE]` renders as a warning-toned pill unless it is a link label or a defined reference. packages/tui/src/text/markdown/directives.ts:120
- [ ] TUI-159 (P3) With Kitty text sizing and `tui.textSizing`, ASCII headings are drawn at double size. packages/tui/src/text/markdown/render.ts:796

### Markdown: inline and streaming

- [x] TUI-160 (P1) Inline: bold, italic, strikethrough (`~~`), code, links, images as text, HTML entities decoded, hard breaks. packages/tui/src/text/markdown/inline.ts:185
- [x] TUI-161 (P1) Links are OSC 8 where supported; ` (href)` follows a label that differs from the URL (always when hyperlinks are off); bare URLs autolink, trailing punctuation excluded. packages/tui/src/text/markdown/inline.ts:185
- [x] TUI-162 (P1) While streaming, an open link gets `)` and open math is closed speculatively so half-written source does not flash; currency, code and escapes stay literal. packages/tui/src/text/markdown/stream.ts:220
- [x] TUI-163 (P1) The unterminated last table row is held or its open cell kept from resizing columns; rows above keep their layout. packages/tui/src/text/markdown/table.ts:80
- [x] TUI-164 (P1) Only blocks that can no longer change are committed to scrollback: blocks before the last one separated by a blank line, not a continuable list, open math or unclosed fence; open code fence lines already followed by another line are final. packages/tui/src/text/markdown/render.ts:1270
- [x] TUI-165 (P2) Hex colours (6 digits, or 3 with a letter) get a swatch; 7–40 hex commit hashes (with a digit and a letter) become a commit chip link. packages/tui/src/text/markdown/inline.ts:90
- [x] TUI-166 (P2) `path:line[:col]` or `path:line-end` references (a slash or a file extension required) are recognised, also in code spans, and linked. packages/tui/src/text/markdown/location.ts:40
- [x] TUI-167 (P2) A lone bare closing fence after prose, followed by a heading and table (Gemini), is dropped in finished documents. packages/tui/src/text/markdown/stream.ts:330
- [ ] TUI-168 (P3) Links whose scheme an extension registered draw the label only, underlined, and are clickable inside the host without being sent to the terminal. packages/tui/src/text/markdown/links.ts:20

### LaTeX

- [x] TUI-169 (P2) Inline math in prose (`$…$`, `$$…$$`, `\(…\)`, `\[…\]`, bare math environments, color commands) is converted to Unicode symbols and scripts, `a/b` fractions, SGR styles; scripts without glyphs become `^(…)`/`_(…)`. packages/tui/src/text/latex.ts:1
- [x] TUI-170 (P2) Display math draws 2-D: stacked fractions, roofed radicals, limits on big operators, matrices and cases in stretched delimiters, aligned rows; anything fitting one row equals the inline form. packages/tui/src/text/latex-block.ts:1
- [x] TUI-171 (P2) xcolor expressions and HTML/RGB/rgb/gray/cmyk/cmy models colour math (truecolor or nearest 256). packages/tui/src/text/latex/inline.ts:40
- [x] TUI-172 (P2) Symbol, operator and font tables (`\mathbb`, `\mathcal`, …) match upstream exactly. packages/tui/src/text/latex/symbols.ts:1

### Diffs

- [x] TUI-173 (P1) Unified and compact diffs render with added/removed colours and word-level changed runs, long rows wrapped with the gutter kept. packages/tui/src/text/diff.ts:149

### Text field: editing

- [x] TUI-174 (P1) The field wraps by words to its width, a longer word breaks by graphemes, whitespace at a soft break belongs to the row it ends; only changed lines are re-wrapped. packages/tui/src/term/painters/editor.ts:87
- [x] TUI-175 (P1) Cursor left/right moves by grapheme; with a selection and no shift it collapses to that side. packages/tui/src/term/widgets/editor.ts:331
- [x] TUI-176 (P1) Word motion and word delete treat runs of word chars, CJK, punctuation and blanks separately; an apostrophe or hyphen between word chars stays inside the word. packages/tui/src/term/widgets/editor.ts:67
- [x] TUI-177 (P1) Home/End go to the logical line start/end. packages/tui/src/term/widgets/editor.ts:349
- [x] TUI-178 (P1) Up/down move by visual row keeping the column across short rows; above the first row goes to line start, below the last to line end; page keys move `min(maxLines, screen page)-1` rows. packages/tui/src/term/widgets/editor.ts:242
- [x] TUI-179 (P1) Shift with a motion extends the selection; select-all (super+a) selects everything; typing or delete replaces it. packages/tui/src/term/widgets/editor.ts:291
- [x] TUI-180 (P1) Newline: shift+enter, ctrl+j, alt+enter, ctrl+enter or a raw LF Enter (single-line fields ignore it). packages/tui/src/term/widgets/editor.ts:254
- [x] TUI-181 (P1) Kill commands (word, to line start/end) push into a kill ring of 60; consecutive kills merge (prepend or append); delete-to-line-start at column 0 joins with the previous line, delete-to-end at line end joins the next. packages/tui/src/term/widgets/editor.ts:144
- [x] TUI-182 (P1) Yank inserts the latest kill; yank-pop right after cycles older entries. packages/tui/src/term/widgets/editor.ts:397
- [x] TUI-183 (P1) Pasted text has CR/CRLF turned to LF and controls removed; single-line fields turn newlines into spaces. packages/tui/src/term/widgets/editor.ts:456
- [x] TUI-184 (P1) A field with a line limit scrolls to keep the caret row visible. packages/tui/src/term/widgets/editor.ts:429
- [x] TUI-185 (P1) The caret is an inverse block over its character (or underline), a `▏` bar after the last one; selections are inverse (a selected newline is one blank); ghost text is dim after an end caret; the placeholder is flush right in an empty field; the hardware cursor is placed only when focused. packages/tui/src/term/painters/editor.ts:535
- [ ] TUI-186 (P2) A left click moves the caret to the clicked cell and focuses the field. packages/tui/src/term/widgets/editor.ts:465
- [ ] TUI-187 (P2) A labelled range shows its label instead of its characters while the caret and selection are outside it and it fits on one row. packages/tui/src/term/painters/editor.ts:486

### Composer: editing, completion popup, history

- [x] TUI-188 (P1) Enter submits; a raw LF Enter, shift+enter, ctrl+j, alt+enter insert a newline; with shift+enter bound to submit, a trailing `\` then Enter submits. packages/coding-agent/src/ui/composer/composer.tsx:2595
- [x] TUI-189 (P1) Submit expands chips to their text, waits for loading attachments, clears the draft and hands text plus images and audio to the app; an empty draft is sent only if the app accepts it. packages/coding-agent/src/ui/composer/composer.tsx:2864
- [x] TUI-190 (P1) Up in an empty draft recalls previous prompts (up to 100); while browsing, up moves only from the first row and down only from the last; history entries restore chips and attachments. packages/coding-agent/src/ui/composer/composer.tsx:2056
- [x] TUI-191 (P1) With the completion list open: up/down wrap, page keys jump by the visible maximum, Enter accepts and (for a slash command) runs it, Tab or Right at line end completes, Escape closes. packages/coding-agent/src/ui/composer/composer.tsx:2660
- [x] TUI-192 (P1) The list opens as you type from the autocomplete provider; stale requests are dropped, the highlighted item is kept across refreshes, a paste closes it. packages/coding-agent/src/ui/composer/composer.tsx:2086
- [x] TUI-193 (P1) The composer keeps its own kill ring (60) that carries chips; yank, yank-pop, word and line kills behave as in the field, and a selection is what gets killed. packages/coding-agent/src/ui/composer/composer.tsx:2764
- [x] TUI-194 (P1) The exit chord also bound to delete-forward deletes forward while the draft has text. packages/coding-agent/src/ui/composer/composer.tsx:2851
- [x] TUI-195 (P1) While dictating, submit is swallowed. packages/coding-agent/src/ui/composer/composer.tsx:2613
- [x] TUI-196 (P2) Tab with no list accepts a predicted prompt, else lists predictions, else completes the ghost word with a space, else forces completion; Right accepts without the space. packages/coding-agent/src/ui/composer/composer.tsx:2812
- [x] TUI-197 (P2) With an `@` mention open and nothing picked, Tab/Shift+Tab cycle its scopes; on a model row Shift+Left/Right changes the thinking effort. packages/coding-agent/src/ui/composer/composer.tsx:2760
- [ ] TUI-198 (P2) Undo and redo step through draft snapshots including chips and attachments. packages/coding-agent/src/ui/composer/composer.tsx:763
- [x] TUI-199 (P2) ctrl+] / ctrl+alt+] jump to the next or previous occurrence of the next typed character; a control key cancels. packages/coding-agent/src/ui/composer/composer.tsx:2572
- [ ] TUI-200 (P2) Backspace or backward kill at offset 0 cancels a pending compaction marker. packages/coding-agent/src/ui/composer/composer.tsx:2835

### Composer: modes, chips, ghosts

- [x] TUI-201 (P1) A draft starting `!`/`!!` is bash mode, `$`/`$$` Python, `?` a /btw question: sigil and border take the mode colour (dimmed for the excluded doubles) and a title says `Runs in your shell` / `Runs in Python` / `Asks a /btw side question` (`· not sent to the model`). packages/coding-agent/src/ui/composer/composer.tsx:420
- [x] TUI-202 (P1) A paste over 10 lines or 1000 characters collapses into a text chip `📄 #N` showing `+N lines` or `N chars`; it expands to the full text on submit. packages/coding-agent/src/ui/composer/attachments.ts:35
- [x] TUI-203 (P1) Chips (paste, image, video, audio, file, skill, mention, secret) are atomic: the caret never rests inside, one delete removes the whole, copy/cut/yank keep them, numbering is compacted after removal. packages/coding-agent/src/ui/composer/atom-doc.ts:100
- [x] TUI-204 (P1) Above the composer one card per attachment is shown (hidden when none): title token, preview lines or picture with pixel size, `Loading…` with progress; a failed load removes the chip; a submit waits for loads. packages/coding-agent/src/ui/composer/chips.tsx:30
- [x] TUI-205 (P1) The dim ghost at the line end is, in order: selected completion hint, shown prediction, ` Tab N more`, the command's argument hint, the word completion. packages/coding-agent/src/ui/composer/composer.tsx:1665
- [ ] TUI-206 (P2) Images restored from history are re-linked so their chips open the file again. packages/coding-agent/src/ui/composer/composer.tsx:1889
- [x] TUI-207 (P2) Magic keywords in prose (not in code) glow with a moving 14-stop HSL gradient, 1800 ms per sweep, still under reduced motion; `magicKeywords.enabled` and per-word settings gate them. packages/coding-agent/src/ui/composer/magic-keywords.ts:40
- [ ] TUI-208 (P2) `->` / `=>` queue shorthand opens the body on the next line under a dim `Queueing ➤` header with list markers accented. packages/coding-agent/src/ui/composer/queue-shorthand.ts:10
- [ ] TUI-209 (P2) Leading `agent://<id>` mentions (joined by ` + `) address the draft to those agents; `all`, numeric ids and mesh peers are not addresses. packages/coding-agent/src/ui/composer/address.ts:30
- [ ] TUI-210 (P2) Viewing a subagent or tangent shows a header above the field with the way back (`Viewing …`, Esc on an empty draft). packages/coding-agent/src/ui/composer/composer.tsx:3077
- [ ] TUI-211 (P2) `tui.imeSafeCursor` moves the box bottom border to its own row when the caret is at the end. packages/coding-agent/src/ui/composer/composer.tsx:3000
- [ ] TUI-212 (P3) A space added by a Tab word accept is replaced by following punctuation and not doubled by a typed space. packages/coding-agent/src/ui/composer/composer.tsx:1655
- [ ] TUI-213 (P3) Spelling: misspelled words are underlined once the caret leaves, autocorrected on space or punctuation, ctrl+. lists guesses (macOS service). packages/coding-agent/src/ui/composer/spelling.ts:1

### Composer: Vim mode

- [x] TUI-214 (P2) With Vim on, each prompt starts in Insert or Normal (`tui.vimStartMode`); Escape leaves Insert/Visual/pending and in idle Normal goes to the app (interrupt/clear); Escape with the completion list open in Insert closes the list. packages/coding-agent/src/ui/composer/composer.tsx:2680
- [x] TUI-215 (P2) Modes Normal, Insert, Visual, Visual-line, Replace; the half-typed command (`2d`, `"a`, `df`) and selected line count are shown with the mode. packages/coding-agent/src/ui/composer/vim.ts:734
- [x] TUI-216 (P2) Motions h l j k (sticky column, `$` stays at end) 0 ^ $ - + _ w W e E b B ge gE gg G % { } f F t T ; , gj gk, all with counts (max 99999). packages/coding-agent/src/ui/composer/vim.ts:1346
- [x] TUI-217 (P2) Operators d c y > < g~ gu gU with motions and doubled forms; x X D C S s Y ~ J gJ r R; text objects iw aw iW aW, quotes, brackets, `b` `B`, `<>`, ip ap. packages/coding-agent/src/ui/composer/vim.ts:1699
- [x] TUI-218 (P2) i a I A o O enter Insert, counts repeat the typed text (`3ifoo`); `.` repeats the last change; u / Ctrl-R undo/redo with counts. packages/coding-agent/src/ui/composer/vim.ts:975
- [x] TUI-219 (P2) v V gv, o swaps ends, visual operators and `p`/`P` replacing the selection (`p` keeps the replaced text in the register). packages/coding-agent/src/ui/composer/vim.ts:1875
- [x] TUI-220 (P2) Registers `"a-zA-Z0-9"-_` plus `"+`/`"*` reading and writing the system clipboard; `p` puts linewise text as lines, `gp` leaves the cursor after. packages/coding-agent/src/ui/composer/vim-editor.ts:1025
- [x] TUI-221 (P2) `j`/`k` past the first/last line step through history (keeping edits of recalled entries and the original draft); `/` `?` open history search; `:` on an empty prompt types `/`. packages/coding-agent/src/ui/composer/composer.tsx:1506

### Theme files and loading

- [x] TUI-222 (P1) Built-in themes are `dark`, `light` and the 100 palettes of defaults.json (default slots `theme.dark`=`titanium`, `theme.light`=`light`); they are embedded and not validated at runtime. packages/tui/src/theme/loader.ts:1
- [x] TUI-223 (P1) Color depth is truecolor, 256 or 16 from terminal capabilities (`COLORTERM`, `WT_SESSION`, `TERM`, probe replies); hex quantizes to 256, and at 16 to the nearest hue by OKLCH (chroma<0.04 = gray by lightness, L>=0.6 = bright). packages/tui/src/theme/color.ts:17
- [x] TUI-224 (P1) The slot followed is dark or light by terminal appearance (OSC 11 / mode 2031 / `COLORFGBG`), switching live; choosing a theme sets the slot for the current appearance, preview is temporary and restored on cancel. packages/tui/src/theme/runtime.ts:1
- [x] TUI-225 (P1) Changing theme, symbol preset or appearance repaints everything on screen, including already rendered transcript blocks that are redrawn. packages/tui/src/theme/runtime.ts:1
- [x] TUI-226 (P2) Custom themes are `<agentDir>/themes/<name>.json` (`~/.omp/agent/themes`, `PI_CODING_AGENT_DIR`, profile dirs); built-ins win name collisions; the list is the sorted union; names with `/` or `\` give `Theme not found: <name>`. packages/tui/src/theme/loader.ts:1
- [ ] TUI-227 (P2) Theme errors: `Theme not found: <name>`, `Failed to parse theme <name>: <error>`, schema errors with all missing color tokens grouped; a configured theme that fails to load falls back to `dark` with a UI warning naming it. packages/tui/src/theme/schema.ts:1
- [x] TUI-228 (P2) Colors are `#rrggbb`, 256-color index, `vars` reference (recursive; `Circular variable reference detected: a -> b`, `Variable reference not found: x`) or `""` = terminal default. packages/tui/src/theme/theme.ts:1
- [ ] TUI-229 (P2) Optional tokens fall back: thinkingMax→thinkingXhigh, btwMode and thinkingPersistent→accent, assistantMessageText unset = default fg, mdExtensionLink = 45% mdLink/55% text, subagent1–6 generated (3:1 contrast, 0.10 OKLab apart). packages/tui/src/theme/theme.ts:1
- [ ] TUI-230 (P2) Indexed colors at 16 depth map the same way; underline colors use `58:2::r:g:b` / `58:5:n`; empty value resets (39/49/59). packages/tui/src/theme/color.ts:104
- [ ] TUI-231 (P2) A custom theme file in use is watched and reloaded (debounced) when it changes; a bad edit keeps the previous theme. packages/tui/src/theme/runtime.ts:1
- [x] TUI-232 (P3) `colorBlindMode` (default false) shifts the diff-added green to a distinguishable hue. packages/tui/src/theme/theme.ts:1

### Symbols, spinners, key labels

- [x] TUI-233 (P1) `symbolPreset` `unicode` (default) | `nerd` | `ascii` picks ~330 glyphs (symbols.json); theme JSON may set `symbols.preset`, `overrides` (unknown keys logged and ignored) and `spinnerFrames` (array or `{status,activity}`); setting beats theme. packages/tui/src/theme/symbols.ts:88
- [x] TUI-234 (P1) Loading spinner is `⣾⣽⣻⢿⡿⣟⣯⣷` (ascii `[|] [/] [-] [\]`, nerd circle frames) at about 80 ms; activity spinner `⠙⠸⢰⣠⣄⡆⠇⠋` at about 33 ms. packages/tui/src/theme/data/symbols.json:1
- [x] TUI-235 (P1) Box chrome uses rounded corners `╭╮╰╯` with sharp tees/cross; markdown tables use sharp corners; overrides of `boxRound.*` restyle borders. packages/tui/src/theme/symbols.ts:70
- [x] TUI-236 (P1) Key labels: modifiers in order ctrl, alt, shift, super, using preset glyphs (mac variants on darwin) joined with `+` after letter labels; named keys (esc, enter, space, tab, arrows…) use glyphs, Home/End/PgUp/PgDn/Ins words; bare single letters stay as written, else uppercased; several keys join with `/`. packages/tui/src/theme/keys.ts:95
- [x] TUI-237 (P2) Emoji-like glyphs get text presentation: fallback glyph when the terminal draws bare forms wrong, VS16 for wide icon groups; `status.done` equals `status.success` unless overridden. packages/tui/src/theme/symbols.ts:40
- [x] TUI-238 (P2) A double-press hint repeats the label (`label label`, or joined by the key joiner for glyphs). packages/tui/src/theme/keys.ts:152
- [ ] TUI-239 (P2) Shimmer setting `display.shimmer` `classic` (band moving 20 cells/s) | `kitt` (bouncing) | `disabled`, per grapheme in three brightness tiers. packages/tui/src/text/shimmer.ts:53
- [ ] TUI-240 (P3) A successful Glyph Protocol handshake upgrades a default (not explicitly set) unicode preset to nerd glyphs without saving it. packages/coding-agent/src/ui/theme/service.ts:218

### Key hints and /hotkeys

- [x] TUI-241 (P1) `/hotkeys` prints three markdown tables (Navigation, Editing, Other) built from the live bindings; unbound actions read `Disabled`, and exit rows split delete-forward-or-exit from plain exit when keys differ. packages/coding-agent/src/ui/keys/hotkeys.ts:42
- [x] TUI-242 (P1) The table ends with the prefix tokens `#<number>`, `#`, `/`, `!`, `!!`, `$`, `$$` and lists push-to-talk as `Hold <key>` or `(disabled)`. packages/coding-agent/src/ui/keys/hotkeys.ts:123
- [x] TUI-243 (P1) On-screen hints use the first bound key (fallbacks enter, escape, ctrl+o), alternatives slash-joined (`F5/⌥R`), and `esc` in tooltips; they follow rebinding at once. packages/coding-agent/src/ui/keys/hints.ts:44

### Welcome banner

- [x] TUI-244 (P1) Startup shows the `omp` logo (5-row block art with a pink→violet→cyan gradient; 7-step 256 ramp at lower depth), wordmark, `v<version>` and one tip line. packages/coding-agent/src/ui/welcome/logo.ts:1
- [ ] TUI-245 (P2) First-run intro animates the logo for 3000 ms (2.5 gradient sweeps, 3 shine passes, cubic ease-out); it is skipped on native surfaces and when the start suppresses it. packages/coding-agent/src/ui/welcome/logo.ts:91
- [ ] TUI-246 (P2) One random tip from tips.txt; `[NEW]` tips weigh 4× and show a shimmering `New`; `[NO-TERN]` prefix is stripped outside Tern; with the unicode preset 10% of starts show `Please use nerdfont 😭.`. packages/coding-agent/src/ui/welcome/tips.ts:1
- [ ] TUI-247 (P2) Tip placeholders `{key:…}`, `{keys:a,b}`, `{tap:left}`, `{action:…}` render as key labels and `[text](url)` as hyperlinks. packages/coding-agent/src/ui/welcome/tips.ts:65
- [ ] TUI-248 (P2) The version line shows update progress: ` → vX 42%`, ` updating…`, ` next launch`, ` update failed`. packages/coding-agent/src/ui/welcome/welcome.tsx:44

### Status line: segments

- [x] TUI-249 (P1) `statusLine.preset` `default` = left pi, vim, model, mode, collab, stream, path, git, pr, context_pct, cost; right session_name; separator powerline-thin. packages/coding-agent/src/modes/view-model/status-line/presets.ts:1
- [x] TUI-250 (P1) `model` segment: model name without leading `Claude `, `no-model` when none, optional `id`/`full` display, provider prefix and maxLength, then thinking level (` · high`, `auto`, `off`; compact mode leads with the level glyph), advisor glyph by status, fast/ultrafast mark and slow-mode label. packages/coding-agent/src/ui/status/segments.ts:225
- [x] TUI-251 (P1) `path` segment: cwd with scratch roots (tmp, ~/tmp, /var/tmp) and ~/Projects, ~/repos, /work prefixes stripped, home shortened, cut from the start with `…` at maxLength 40; worktrees show `project/worktree`; `↳ <repo>` for an active nested repo; it is a file hyperlink. packages/coding-agent/src/ui/status/segments.ts:407
- [x] TUI-252 (P1) `git` segment: branch, `*unstaged`, `+staged`, `?untracked` (dirty colour), each switchable; `pr` shows `#N` as a link; hidden outside a repo. packages/coding-agent/src/ui/status/segments.ts:444
- [ ] TUI-253 (P1) `context_pct`: `12.3%/200K` (`200K` before first usage, `N/?` without window) plus auto-compaction mark (accent while running or armed, pulse on native spans only) and pending-compaction shrink glyph; colour warning/purple/error at 50/70/90% or 150K/270K/500K tokens, whichever is earlier. packages/coding-agent/src/ui/status/segments.ts:549 — The renderer accepts a queued compaction, but the agent does not yet supply the pending cold-resume target.
- [x] TUI-254 (P1) `cost`: `$0.00`, `S0.00` or `(sub)` for subscriptions, `(+x)` subagents, `↑`/`↓` peak pricing, `★ n` premium requests, `n cr` credits, `[$x]` fork baseline, `+ (adv) $x` advisor; hidden when all zero. packages/coding-agent/src/ui/status/format.ts:87
- [ ] TUI-255 (P1) `mode` segment shows one of Plan, Prewalk, Goal (with tokens/budget; active/paused/complete/budget-limited/dropped), Vibe, Precise, Loop (`Loop: next prompt repeats`, `3/10`, `1h2m left`, `while: cmd`). packages/coding-agent/src/ui/status/segments.ts:299
- [ ] TUI-256 (P1) Draft-mode chip: `python`, `shell` (faint when excluded from context), `btw`, or tangent id while composing. packages/coding-agent/src/ui/status/segments.ts:163 — The terminal has no tangent-card target for the composer yet.
- [ ] TUI-257 (P2) Presets minimal, compact, full, nerd, ascii, custom with their segment lists, separators and options; `custom` uses `leftSegments`/`rightSegments` (default left vim, model, mode, path, git, pr; right session_name, token_total, cost, context_pct); `segmentOptions` merge per segment over the preset. packages/coding-agent/src/ui/status/segments.ts:44
- [ ] TUI-258 (P2) `pi` segment: logo glyph, animated while a turn runs (timer in seconds), fades at turn edges, profile name beside it; in a focused subagent shows its id in warning. packages/coding-agent/src/ui/status/segments.ts:183
- [ ] TUI-259 (P2) `token_in/out/total`, `token_rate` (`12.3 tok/s`), `cache_read/write`, `cache_hit` (2 decimals), `cache` warmth (`?` unverified), `subagents`, hidden when zero. packages/coding-agent/src/ui/status/segments.ts:773
- [ ] TUI-260 (P2) `usage` segment: tier, `5h 40% (2h 5m)`, `1d`, `7d (3d 4h)`, `mo`, `limited 1/3`, paid balance, reset credits `✦ n (m usable) exp 2d`; colour at 50%/80% (Google AI Ultra 80/95). packages/coding-agent/src/ui/status/segments.ts:601
- [ ] TUI-261 (P2) `time_spent` (active time, hidden under 1 s, ticking while running), `time` (`h:mm` 24h or 12h with am/pm, optional seconds), `session` (first 13 chars of id or `new`), `session_name` (pinned mark), `hostname`. packages/coding-agent/src/ui/status/segments.ts:818
- [ ] TUI-262 (P2) `tree` (`2/3 · 1 ahead`), `collab[ guest]:n`, `stream` (`● LIVE n`, `● REC`), `vim` (INSERT/NORMAL/VISUAL/V-LINE/REPLACE or icons, `3L`, pending keys; `tui.vimModeDisplay` text/icon/none). packages/coding-agent/src/ui/status/segments.ts:720
- [ ] TUI-263 (P2) `status` segment shows extension status texts joined by dots. packages/coding-agent/src/ui/status/segments.ts:212

### Status line: layout and placement

- [x] TUI-264 (P1) The line sits in the composer's top chrome: full border line (box), soft-capped left band (band shape, no session title) or right chip (claude/rule shapes); `statusLine.transparent` drops background and caps; separators powerline, powerline-thin, slash, pipe, block, none, ascii. packages/coding-agent/src/ui/styles/status/top.ts:1
- [x] TUI-265 (P1) When too narrow, lowest-priority segments go first (left ones before right by priority, ties right first); `path` and `session_name` shrink to 8 cells before being dropped; subagent and job badges outlast right segments. packages/tui/src/term/painters/status.ts:111
- [x] TUI-266 (P1) `statusLine.contextLine` `embedded` (default): the gap is a gauge coloured to the context share with percent and window labels inside, replacing context segments; `annotated` adds compaction/speculation/shrink marks, `percentage` plain, `off` a full rule; over 100% the number goes red at the end. packages/coding-agent/src/ui/styles/status/top.ts:94
- [ ] TUI-267 (P2) Session accent colour derives from the session title hash, avoiding theme hues (≥10°), light themes using hue 195–330; `statusLine.sessionAccent` (default true) applies it to gauge, border and name. packages/coding-agent/src/ui/status/accent.ts:1
- [ ] TUI-268 (P2) Jobs badge shows count and a glance (text, trend, 8-cell sparkline). packages/coding-agent/src/ui/status/status-line.tsx:211
- [ ] TUI-269 (P2) Extension statuses (`statusLine.showHookStatus`, default true) show on their own line under the composer, cut to width. packages/coding-agent/src/ui/styles/status/status-line.ts:243

### Dock: live chrome above the composer

- [ ] TUI-270 (P1) Terminal order top to bottom: pending shell runs, queued messages, todo, subagents, btw, report, omfg, cleanse, error banner, role-cycle, deferred commands, progress, ask, attachments, status, jobs, gap, widgets above, composer, widgets below. packages/coding-agent/src/ui/shell/dock.ts:1 — Some dock slots still have no producers, so the complete order cannot be verified.
- [x] TUI-271 (P1) While work runs the dock keeps its height at the screen bottom so the composer does not jump; idle it rises under the transcript. Only `report` may cover the transcript. packages/coding-agent/src/ui/shell/dock.ts:105
- [x] TUI-272 (P1) Working row: spinner or shimmering label (tool intent or `Working…`), `(<interrupt key> to cancel)` on retry/compaction, idle tok/s trailer docked right; at most one status row. packages/coding-agent/src/ui/dock/working.tsx:115
- [x] TUI-273 (P1) Retry row: `Retrying (2/5) in 3s · <reason>` with countdown; when waiting on a quota reset the reason adds `resets in …`; idle after a failure shows `<f5> to retry`. packages/coding-agent/src/ui/dock/working.tsx:100
- [x] TUI-274 (P1) Todo HUD: `TODO` header, stages with `name · done/total`, checkbox rows (completed struck green, abandoned struck red, in progress accent, `⁺n` notes), windowed to 5 active tasks and 4 following stages with `n more stages`; collapses to one line `TODO 3/7 · <task>` on short terminals (18 rows). packages/coding-agent/src/ui/dock/todo.tsx:33
- [x] TUI-275 (P1) Queued messages show as `Steering · n` and `After yield · n` groups, numbered one-line previews, with `<alt+up> to edit`. packages/coding-agent/src/ui/styles/dock/queue.ts:1
- [ ] TUI-276 (P2) Job lines: up to 2 running/queued jobs with mark, name, `▸ last output` (at least 8 cells) and elapsed time right; `+n more`; tree joiners under the working row; click opens `/jobs`. packages/coding-agent/src/ui/dock/jobs.tsx:41
- [ ] TUI-277 (P2) Subagents HUD: `Subagents · n running` with hub key, tree of up to 3 (`… n more — expand`/`… show less`), each `● model id [type]: description`, elapsed after 5 s and the current tool call. packages/coding-agent/src/ui/dock/subagents.tsx:78
- [ ] TUI-278 (P2) Progress rows (above the working row): right-aligned label, 18-cell bar and `12/40 · $0.031 · 2 failed` or byte counts; downloads appear after 150 ms and stay 1.5 s when done, 10 s when failed. packages/coding-agent/src/ui/dock/progress.tsx:31
- [ ] TUI-279 (P2) Role cycle track shows the roles with the active one highlighted and clears after 4 s. packages/coding-agent/src/ui/dock/model-cycle.tsx:27
- [x] TUI-280 (P2) Command output issued while streaming previews in the dock (at least 6 rows, up to 40% of the screen), Escape hides it, and it enters the transcript at the next pause. packages/coding-agent/src/ui/dock/deferred.tsx:20
- [x] TUI-281 (P2) `!`/`$` runs started while streaming stay live in the dock and move into the transcript when the turn ends. packages/coding-agent/src/ui/dock/pending-shell.tsx:1
- [ ] TUI-282 (P2) Extension widgets above/below the editor: up to 10 word-wrapped lines then `... (widget truncated)`, or a component. packages/coding-agent/src/ui/dock/widgets.tsx:33

### Shell and overlays

- [x] TUI-283 (P1) One surface holds transcript, dock and an overlay stack; an opened overlay takes focus and closing returns it (to the composer by default); focus requests under a modal wait for it to close. packages/coding-agent/src/ui/shell/overlays.ts:1

### Renderer: frames, history and layout

- [x] TUI-284 (P1) Inline mode: settled transcript blocks retire into terminal history exactly once, in order, only when the live tail no longer fits; a streaming block's stable head may go early; the rest plus the dock is the repainted viewport; overlays composite over it. packages/tui/src/term/backend.ts:1
- [x] TUI-285 (P1) A live tail taller than the room keeps at least one row per unsettled block, gives the rest to the newest and replaces the hidden part by a summary row. packages/tui/src/term/backend.ts:1
- [x] TUI-286 (P1) History is replayed (new ledger) when the display was lost, a block is inserted above history, a streamed head's rows changed, or `ifHeld` panel dismissal leaves blank rows; at another width emitted rows are matched by their letters and digits so words split by wrapping still match. packages/tui/src/term/backend.ts:395
- [x] TUI-287 (P1) Transcript blocks are separated by one blank row; compact blocks pack with none; blank edge rows of blocks are trimmed (welcome card keeps its own). packages/coding-agent/src/ui/shell/transcript.tsx:1
- [x] TUI-288 (P1) A settled block with work in flight (figure raster) stays live until it lands, so history gets final rows. packages/coding-agent/src/ui/shell/transcript.tsx:1
- [x] TUI-289 (P1) On quit a final flush writes every live block to history and leaves the dock as the last viewport. packages/tui/src/term/backend.ts:661
- [x] TUI-290 (P1) Repaints are coalesced: at most one frame per 16 ms (or `tui.maxFps`), painted only for changed nodes; animation ticks run at the spinner interval (0 = still spinners) and `reduceMotion` draws still frames. packages/tui/src/term/backend.ts:822
- [ ] TUI-291 (P1) Keys go to `onKey` handlers from the focused node upward, then the focused widget, then global shortcuts; clicks resolve against hit regions of the last frame, and reports queued before a modal opened cannot click through it. packages/tui/src/term/backend.ts:1 — The app tests cover modal focus and queued clicks. Generic bubbling through parent onKey handlers is still unproven.
- [x] TUI-292 (P1) Each painted block is never wider than its width; a painter reports cursor position (the editor caret places the hardware cursor) and clickable regions. packages/tui/src/term/paint.ts:1
- [x] TUI-293 (P2) Columns and rows lay out with gap, justify start/between/end, grow shares; rows that do not fit shrink from the right; text wraps by word, char or not at all with `…` truncation. packages/tui/src/term/painters/layout.ts:1
- [x] TUI-294 (P2) Overlays take a fraction of the screen or `full`/cell width, anchor top, bottom or centre, and are a rounded frame with the title in the top border and one column inset. packages/tui/src/term/backend.ts:309

### Fullscreen screen mode

- [x] TUI-295 (P2) `tui.screen=fullscreen`: every frame is alternate-screen, dock pinned at the bottom, transcript scrolls above it following the tail or anchored to a block; nothing reaches history until exit (`tui.exitTranscript`, default true). packages/tui/src/term/backend.ts:84
- [x] TUI-296 (P2) Page scroll is window−1 rows, half-page and line steps, start/end, previous/next user prompt; reaching the end re-follows; a `▼` indicator row (when no scrollbar) jumps to the tail on click. packages/tui/src/term/backend.ts:706
- [x] TUI-297 (P2) `tui.scrollbar` (default true) reserves a column with a `│` track and `┃`/`█` thumb; click or drag scrolls. packages/tui/src/term/transcript-pointer.ts:118
- [x] TUI-298 (P2) Mouse wheel: `tui.wheelLines` fixed rows, else velocity-based (1 per slow notch up to 6; accumulating ramp on local macOS); Alt+wheel ×5; `tui.fullscreenMouse` false leaves the mouse to the terminal. packages/tui/src/term/transcript-wheel.ts:1
- [x] TUI-299 (P2) Drag selects cells, double-click word (path/URL joiners `/-+\~_.` included), triple-click row (500 ms); edge drags autoscroll; copy on release (`tui.copyOnSelect`) as plain text without ANSI or images; keyboard adjusts the active end (arrows, line start/end). packages/tui/src/term/transcript-pointer.ts:1
- [x] TUI-300 (P2) Selection survives streaming and reflow by entry-relative rows and never copies unrelated text if a block disappears. packages/tui/src/term/transcript-pointer.ts:103
- [x] TUI-301 (P2) Transcript search opens a bar without touching the draft: case-insensitive, any run of spaces matches, only transcript rows; Enter/↓/Ctrl+G next, Shift+Enter/↑/Ctrl+Shift+G previous, Ctrl+Enter accept (stay), Esc/Ctrl+C cancel; match count and highlights. packages/tui/src/term/transcript-search.ts:1

### Widgets: menus, pickers, settings, buttons

- [x] TUI-302 (P1) Widget keys default: up, down, pageUp, pageDown, enter (confirm), escape (cancel); overrides come from the `tui.select.*`/`tui.editor.*` keybindings. packages/tui/src/term/keymap.ts:1
- [x] TUI-303 (P1) Picker: rounded sheet with title, `> query` search row, `❯` pointer, label column 32 wide with muted detail, max 10 rows with scrollbar, preview, notes and key-hint row; up/down wrap, page by rows, home/end, Enter activates, action keys run; empty `No items` (`Loading…` while loading). packages/tui/src/term/painters/picker.ts:1
- [x] TUI-304 (P1) Settings window: fullscreen frame with page tabs (shrink to icons), sections, sidebar when wide, value column, hint block, footer; ↑/↓ rows, PgUp/PgDn sections, Enter/Space toggle/cycle/open, ←/→ pages, Esc closes editor then window; `No settings available`/`No matching settings`. packages/tui/src/term/painters/prefs.ts:1
- [x] TUI-305 (P2) Picker mouse: press selects (again activates), wheel moves selection, motion hovers. packages/tui/src/term/widgets/picker.ts:1
- [x] TUI-306 (P2) Menu: Enter/Space/↓ open, ↑/↓ move over choosable rows, Enter/Space choose (toggling check/radio), Esc closes; rows with headers, separators, shortcuts, muted detail, disabled dim. packages/tui/src/term/widgets/menu.ts:1
- [ ] TUI-307 (P2) Settings option menus show 10 rows (multi-select 12; Space/Enter toggle, ←/→ and 1–9 reorder ordered lists), `No matches` while filtering. packages/tui/src/term/widgets/prefs.ts:1
- [x] TUI-308 (P2) Tabs step with ←/→/Tab/Shift+Tab (wrap, skip muted); button groups move focus likewise and run with Enter/Space. packages/tui/src/term/widgets/tabs.ts:1
- [x] TUI-309 (P2) Lists mark the selected item with a pointer, show `… N more` past `max`; single-line inputs scroll horizontally around the caret and turn pasted newlines into spaces. packages/tui/src/term/painters/list.ts:1
- [ ] TUI-310 (P2) Toasts are one-row notices with `[ Undo ]`-style action; their lifetime belongs to the program. packages/tui/src/term/painters/toast.ts:1 — built and tested in tui, nothing calls it yet.
- [x] TUI-311 (P2) Durations read `850ms`, `4.2s`, `1m 5s`, `2h 3m` or clock `0:04`, `2:03:00`; rates one decimal (none from 100). packages/tui/src/term/painters/elapsed.ts:1
- [ ] TUI-312 (P3) Native Tern surfaces (TSP protocol): a terminal answering `hello` renders the same node tree natively; others use this renderer; an optimistic start that is not confirmed falls back. packages/tui/src/host.ts:1
- [ ] TUI-313 (P3) A loop watchdog logs `ui.loop-blocked` on event-loop stalls so typed bursts are not mistaken for pastes. packages/tui/src/host.ts:1

### Data painters used by tool cards

- [x] TUI-314 (P1) `card` is a rounded box with head in the top edge and border in the status colour; collapsed with a preview keeps N rows then `… N more lines`; the generic `tool` has a head line (status, title, target, meta, badges, exit code) over its body. packages/tui/src/term/painters/card.ts:22
- [x] TUI-315 (P1) `section`s show `▸`/`▾` and run time, children indented two cells; a collapsed one shows its head only. packages/tui/src/term/painters/section.ts:1
- [x] TUI-316 (P1) `code`: highlighted source with optional line numbers (dim `…` where numbers jump, marked lines `*`), wrap under the gutter or cut. packages/tui/src/term/painters/code.ts:1
- [x] TUI-317 (P1) `diff`: gutter rows `-12│old` `+13│new`, context muted and highlighted, `…` between hunks, wrapping under the gutter; accepts unified or compact text. packages/tui/src/term/painters/diff.ts:1
- [x] TUI-318 (P1) `editor`/`input` paint: word wrap with grapheme fallback, block/underline/bar caret, inverse selection, dim ghost text, right-aligned placeholder, windowed by maxLines. packages/tui/src/term/painters/editor.ts:1
- [x] TUI-319 (P1) `image` draws through kitty/iTerm2/SIXEL at natural size, only shrinking; otherwise the muted `alt` text in the same rows. packages/tui/src/term/painters/image.ts:1
- [ ] TUI-320 (P2) `table`: header, rule, rows; lowest-priority columns hide first, then widest shrink (gap 2, min 3). packages/tui/src/term/painters/table.ts:13 — built and tested in tui, nothing calls it yet.
- [x] TUI-321 (P2) `tree` uses `├─ └─ │` with `▾`/`▸` fold marks; `checklist` draws phased todos (`I. Name 1/3`, `☑` struck done, `☐` accent/error/warning/dim) in full, hud (`☑ 4/13`) and reminder forms. packages/tui/src/term/painters/checklist.ts:1
- [ ] TUI-322 (P2) `kv` grid (key column at most 40%) or inline ` · `; `json` tree with inline containers up to 60 chars, previews to 100, `{…}` nesting, coloured by type, 10-item list windows. packages/tui/src/term/painters/json.ts:31 — built and tested in tui, nothing calls it yet.
- [x] TUI-323 (P2) `progress` bar `████░░░░ 42% label` (track ≤24, indeterminate slider), `meter` bar/ring `○◔◑◕●`/`▰▱` with threshold colours. packages/tui/src/term/painters/progress.ts:12
- [ ] TUI-324 (P2) `chart`: sparklines `▁…█` (bucket means), bar charts 3/5/8 rows with mark lines, heatmaps `░▒▓█`, scatter shows only summary. packages/tui/src/term/painters/chart.ts:1 — built and tested in tui, nothing calls it yet.
- [x] TUI-325 (P2) `agent` rows: status spinner, name, `⟦type⟧`, badges, task, current tool or `3 req · 9.0s`, retry warning, indented children. packages/tui/src/term/painters/agent.ts:1
- [ ] TUI-326 (P2) `button` draws `[label]` by variant (primary, danger, quiet, pressed, disabled); `badge`, `icon`, `kbd`, `web` (`▣ title`) and `doc` (Markdown with listed comments) are single-purpose. packages/tui/src/term/painters/button.ts:1

### Forms and dialogs

- [x] TUI-327 (P2) Form field frame: bold label, muted description, details, preview, control, error, summary, hint, footer with gap rows. packages/coding-agent/src/ui/forms/field.tsx:30
- [x] TUI-328 (P2) Text field: secrets show bullets, `A value is required.` on empty submit when rejected, errors cut to 100 cells on one line. packages/coding-agent/src/ui/forms/models.ts:14
- [ ] TUI-329 (P2) Select field: `Search: q` or `Type to search` line, fuzzy filter over label and description, `No matching items`/`No items`, confirm hint `Select`; with only a label it is a plain picker. packages/coding-agent/src/ui/forms/field.tsx:150 — built and tested in tui, nothing calls it yet.
- [x] TUI-330 (P2) A form walks focus across several fields and submits them together. packages/coding-agent/src/ui/forms/models.ts:180
- [ ] TUI-331 (P2) HTML ask form (`ask` with a form): one question at a time inside its fieldset group, others folded to answers, title `Ask · N of M answered`, `Other: ` free text, notes, `Submit` always sends what was entered (rule breaks are warnings), `Cancel`; wheel moves 3 rows. packages/coding-agent/src/ui/forms/html-form/model.ts:1
- [ ] TUI-332 (P2) Ask forms have an idle countdown (when a timeout is set) reset by any key or click; expiry sends what is filled. packages/coding-agent/src/ui/forms/html-form/countdown.ts:19
- [ ] TUI-333 (P2) Form pictures: inline SVG and `<img>` (http, data:, file:, relative path) drawn as terminal images, cards as character art. packages/coding-agent/src/ui/forms/html-form/media.ts:1
- [ ] TUI-334 (P3) `<booldeck>` swipe deck: right yes, left no, skip, up note, down back; tally then Enter sends booleans (skipped omitted). packages/coding-agent/src/ui/forms/html-form/swipe-model.ts:1

### Native-only dock (Tern)

- [ ] TUI-335 (P3) On Tern surfaces the dock leads with HUD pills (running agents and jobs with hover cards), a tray of agent cards (Steer, Stop turn, Kill, Retry, Log, Result), tangent cards and a fleet timeline ("tape"). packages/coding-agent/src/ui/dock/tray.tsx:1

## Gaps

- Large files were read with comments stripped or only in part; several renderer files (term/backend.ts, term/paint.ts, most term/painters, widgets, host.ts, transcript-document.ts) mostly through their doc comments, so their edge cases are under-specified and many of those rows point at line 1.
- ui/styles (about 26k lines of terminal looks): only status, dock and segment helpers were sampled. The exact cell layout of message, tool, panel, picker, setup and app looks is not listed (transcript, tool and menu behaviour is in the APP list).
- composer.tsx and autocomplete.ts, atom-doc.ts, spelling.ts, html-form/*, pills/tray/tape were sampled, not read in full.
- Upstream tests were not read systematically; docs/tui-core-renderer.md and docs/tui.md were not read.
- Nothing was run against upstream (bin/old), and Blood package contents were judged by file names, headers and function names, not tried.
