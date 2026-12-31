# TUI core

## Rows

### Keybindings: definitions and config file

- (P1) Editor defaults (action = chords): `tui.editor.cursorUp` up, `cursorDown` down, `cursorLeft` left/ctrl+b, `cursorRight` right/ctrl+f, `cursorWordLeft` alt+left/ctrl+left/alt+b, `cursorWordRight` alt+right/ctrl+right/alt+f, `cursorLineStart` home/ctrl+a, `cursorLineEnd` end/ctrl+e, `pageUp` pageUp, `pageDown` pageDown, `selectAll` super+a. @KB/tui-keybindings.ts:10
- (P1) Deletion, kill-ring and history defaults: `deleteCharBackward` backspace, `deleteCharForward` delete/ctrl+d, `deleteWordBackward` ctrl+w/alt+backspace/ctrl+backspace/super+alt+backspace, `deleteWordForward` alt+delete/alt+d/ctrl+delete/super+alt+delete/super+alt+d, `deleteToLineStart` ctrl+u, `deleteToLineEnd` ctrl+k, `yank` ctrl+y, `yankPop` alt+y, `undo` ctrl+-/ctrl+_, `redo` ctrl+^/ctrl+shift+6, `jumpForward` ctrl+], `jumpBackward` ctrl+alt+], `spellingSuggestions` ctrl+. @KB/tui-keybindings.ts:10
- (P1) Input and list defaults: `tui.input.newLine` shift+enter/ctrl+j, `submit` enter, `tab` tab, `copy` ctrl+c; `tui.select.up/down/pageUp/pageDown/confirm` = up/down/pageUp/pageDown/enter, `tui.select.cancel` escape/ctrl+c. @KB/tui-keybindings.ts:10
- (P1) Session-control defaults: `app.interrupt` escape, `app.clear` ctrl+c, `app.exit` ctrl+d, `app.suspend` ctrl+z, `app.display.reset` alt+l, `app.retry` f5/alt+r, `app.message.followUp` ctrl+q/ctrl+enter, `app.message.dequeue` alt+up/shift+up, `app.approval.approve` ctrl+enter/ctrl+q. @KB/app-keybindings.ts:97
- (P1) Model and view defaults: `app.thinking.cycle` shift+tab, `app.thinking.toggle` ctrl+t, `app.model.cycleForward` ctrl+p, `cycleBackward` shift+ctrl+p, `app.model.select` alt+m, `selectTemporary` alt+p, `app.tools.expand` ctrl+o, `app.tools.toggleVisibility` ctrl+shift+o, `app.plan.toggle` alt+shift+p, `app.history.search` ctrl+r, `app.editor.external` ctrl+g. @KB/app-keybindings.ts:117
- (P1) `app.clipboard.pasteImage` defaults depend on the platform: ctrl+v (Linux), plus alt+v on Windows, plus super+v on macOS; `pasteTextRaw` ctrl+shift+v/alt+shift+v; `copyLine` alt+shift+l; `copyPrompt` alt+shift+c. @KB/app-keybindings.ts:86
- (P2) Remaining defaults: `app.ask.hide` alt+h, `app.ask.note` n/alt+n, `app.local.open` alt+g, `app.btw.inject` alt+i, `app.btw.fold` alt+s, `app.agents.hub` alt+a, `app.session.observe` ctrl+s, `app.links.hint` alt+o, `app.stt.pushToTalk` space, `app.live.toggle` ctrl+l, `app.tree.graph` alt+b. @KB/app-keybindings.ts:149
- (P2) Fullscreen transcript defaults (only with `tui.screen` fullscreen; inline the keys reach the editor): page pageUp/pageDown, previous/next prompt alt+pageUp/alt+pageDown, search alt+/, copy selection alt+c/ctrl+shift+c/super+c, line ctrl+shift+up|ctrl+up and ctrl+shift+down|ctrl+down, top ctrl+home, bottom ctrl+end; half-page and selection-extension actions are unbound. @KB/app-keybindings.ts:216
- (P2) Session-picker defaults: `app.session.togglePath` ctrl+p, `toggleSort` ctrl+s, `rename` ctrl+r, `delete` backspace/delete, `deleteNoninvasive` ctrl+backspace, `pin` alt+k, `unpin` alt+shift+k, `family` alt+e; `new`, `tree`, `fork`, `resume`, `app.stt.toggle`, `app.tree.previousBranch/nextBranch` unbound. @KB/app-keybindings.ts:293
- (P1) User bindings are read from `<agent dir>/keybindings.yml`, else `keybindings.yaml`, else legacy `keybindings.json` (JSONC); value is a chord string or a list of strings; other value types are dropped; a file that fails to parse logs a warning and counts as empty. @KB/config-file.ts:138
- (P2) Old unqualified action names (`interrupt`→`app.interrupt`, `cursorUp`→`tui.editor.cursorUp`, `toggleSessionNamedFilter`→`app.session.togglePath`, full table) are renamed, and a migrated file or a legacy JSON one is written back as YAML in action-definition order with unknown actions last; if writing fails the old file stays the source. @KB/config-file.ts:27
- (P2) With a named profile the default profile's bindings are merged below the profile's own, action by action; the inherited file is never rewritten. @KB/config-file.ts:209
- (P1) Chords are case-insensitive and canonicalised to modifier order ctrl+alt+shift+super; `esc`/`return` = `escape`/`enter`; a single uppercase letter means shift+letter; `shift+?` (a shifted symbol) means `?`; `ctrl++` is Ctrl plus the plus key. @KB/key-id.ts:165
- (P1) A user binding replaces an action's defaults entirely; an empty list unbinds. Unknown action ids are ignored; repeated chords in one list are deduplicated. @KB/keybindings.ts:128
- (P2) When the user binds `ctrl+q` or `shift+up` to another action and left follow-up / dequeue at defaults, that chord is removed from follow-up / dequeue. @KB/keybindings.ts:32
- (P2) A chord the user bound to two or more actions is reported as a conflict (defaults never conflict). @KB/keybindings.ts:138
- (P1) Actions keep a fixed fallback when unbound: interrupt→escape, tools expand→ctrl+o, external editor→ctrl+g, follow-up and approve→ctrl+enter/ctrl+q. @KB/matchers.ts:21
- (P2) Lists and dialogs follow the `tui.select.*` and `tui.editor.*` remaps: a remapped key acts as up/down/page/confirm, and the default key it was moved off does nothing. @KB/matchers.ts:91
- (P1) Key releases never trigger an action; auto-repeats do. @KB/keybindings.ts:170
- (P2) Reloading re-reads both keybinding files and re-applies to widgets without restart. @KB/keybindings.ts:117

### Push-to-talk on a held key

- (P2) Holding the `app.stt.pushToTalk` key (space) starts recording once 2 consecutive gaps between repeats are each ≤120 ms and differ by ≤max(18 ms, 35% of the smaller); the characters typed during that run are deleted. Deliberate taps and irregular typing stay typed. @KB/space-hold.ts:103
- (P2) The hold ends 250 ms after the last repeat (a release timer more than 100 ms late re-arms once, for a stalled loop) or at the first other key, which then acts normally. @KB/space-hold.ts:235
- (P3) When the terminal reports holds itself (Tern `hold` feature) no cadence is measured; the field lists Tern key names (`super`→`cmd`, `pageUp`→`page_up`) and hold on/off events start and stop recording, first removing the typed character. @KB/space-hold.ts:184

### Input tokenizer: sequences, timeouts, paste

- (P1) Input bytes are decoded as a UTF-8 stream (a character split across reads stays whole) and split into one token per key or sequence: CSI, SS3 (`ESC O x`), ESC+char (Alt), double-ESC meta CSI/SS3, strings (OSC/DCS/APC/PM/SOS ended by BEL or ST), and single characters including surrogate pairs. @T/driver/input/tokenizer.ts:355
- (P1) A lone ESC is delivered as Escape after 20 ms without further bytes; with the kitty protocol active a lone ESC waits 1000 ms (it is then a split sequence, not a key). @T/driver/input/tokenizer.ts:579
- (P1) Incomplete sequences are flushed after: 100 ms for an ordinary CSI or double-ESC, 1000 ms for reply-shaped CSI (`ESC[?`,`<`,`>`,`=`, in-band size `ESC[48;h;w;`), 20 ms for a bare introducer (`ESC [`, `ESC ]`). @T/driver/input/tokenizer.ts:579
- (P1) `ESC ESC` followed by `[`/`O` sequence is one token (Alt+arrow); `ESC ESC [<…` (mouse/report) delivers Escape and then the report. @T/driver/input/tokenizer.ts:370
- (P2) X10 mouse (`ESC[M` + 3 bytes), Linux console `ESC[[A`–`ESC[[E`, rxvt `ESC[…$`, and DECRPM `ESC[?1;2$y` each end where their form ends; a control byte inside a CSI ends it there; a CSI longer than 4096 bytes is cut. @T/driver/input/tokenizer.ts:388
- (P1) With bracketed paste, everything between `ESC[200~` and `ESC[201~` is one paste event, also split across reads; escape bytes inside stay in the text and a nested `ESC[200~` is removed. @T/driver/input/tokenizer.ts:843
- (P1) A paste with no terminator ends 500 ms after its last chunk and is delivered with what arrived. @T/driver/input/tokenizer.ts:766
- (P2) A paste over 64 MiB is delivered up to what was collected and the remaining bytes up to `ESC[201~` are discarded. @T/driver/input/tokenizer.ts:909
- (P1) Without bracketed paste, reads that contain newlines are held 10 ms; a burst with ≥2 line breaks followed by more text is one paste (CRLF counts once); if it ends in a single typed Enter and has no other lone CR ending, the Enter is delivered separately after the paste. A stalled event loop releases the burst as keys. @T/driver/input/tokenizer.ts:713
- (P2) After a typed CR/LF (or kitty Enter) in one read, the rest of the read is processed on the next tick, so the submit handler runs before later typed text. @T/driver/input/tokenizer.ts:451
- (P2) A kitty CSI-u printable key followed within 10 ms by the same raw character delivers it once. @T/driver/input/tokenizer.ts:699
- (P2) An in-band resize report missing its final `t` is completed; a `t` arriving within 150 ms is swallowed. @T/driver/input/tokenizer.ts:682
- (P2) A control-string reply (OSC, kitty graphics `_G`, Glyph `_25a1;`, DCS `>|`/`$r`/`+r`, TSP) split across reads is collected for up to 5 s; a keystroke that cannot belong to it (CR in a non-DCS, control byte, ESC not followed by `\`) abandons the string and is delivered; keys typed during a stall are delivered, not swallowed. @T/driver/input/tokenizer.ts:631
- (P2) An abandoned reply that continues within 10 s is rejoined; a string over 16 MiB is discarded up to its terminator. @T/driver/input/tokenizer.ts:279
- (P2) A string introducer that turns out not to be a reply (`Alt+]`, `Alt+P`, `Alt+_`) delivers the 2-byte Alt chord and keeps the following bytes as keys. @T/driver/input/tokenizer.ts:546

### Key decoding

- (P1) Key ids are `ctrl+alt+shift+super+<key>` with names escape, enter, tab, backspace, delete, insert, clear, home, end, pageUp, pageDown, up, down, left, right, space, f1–f34; an uppercase letter is `shift+<lower>` with the typed text kept. @T/driver/input/keys.ts:35
- (P1) Control bytes: 0x0D and 0x0A = enter, 0x09 tab, 0x7F backspace, 0x00 ctrl+space, 1–26 ctrl+letter, 28–31 ctrl+\ ctrl+] ctrl+^ ctrl+_; C1 characters are dropped. @T/driver/input/keys.ts:58
- (P2) Byte 0x08 is `backspace`, or `ctrl+backspace` where the terminal sends it for that chord (Windows Terminal family). @T/driver/input/keys.ts:72
- (P1) ESC+key is Alt: alt+backspace, alt+enter, alt+tab, alt+space, ctrl+alt+letter; without kitty `ESC B`/`ESC F` are alt+left/alt+right. @T/driver/input/keys.ts:96
- (P1) Legacy CSI/SS3 decode arrows, home/end, F1–F12 (`~` numbers 1–34), `CSI Z` = shift+tab, xterm modifier parameter (mask = n−1), lock bits ignored, hyper/meta rejected. @T/driver/input/keys.ts:337
- (P2) rxvt forms: `CSI a-e` = shift+arrows, `SS3 a-e` = ctrl+arrows, `CSI n$` shift and `CSI n^` ctrl variants; Linux console `ESC[[A-E` = F1–F5; application keypad `SS3 j-y`, `X`, `M` type digits, operators and Enter. @T/driver/input/keys.ts:371
- (P1) Kitty `CSI code[:shifted[:base]];mods[:event];text u`: event 1 press, 2 repeat, 3 release; associated text wins; Caps Lock uppercases a letter's text; non-ASCII keys with modifiers take the base-layout key; keypad codes type their digit unmodified and navigate when modified; other private-use codes are ignored. @T/driver/input/keys.ts:277
- (P1) xterm modifyOtherKeys `CSI 27;mods;code~` decodes like CSI-u. @T/driver/input/keys.ts:354
- (P2) The first key delivered after a paste in the same read is flagged `afterPaste`. @T/driver/input/decoder.ts:166
- (P2) `CSI <n>;5u` / `CSI 27;5;<n>~` control keys re-encoded inside a paste (tmux popups) are turned back into the control bytes. @T/driver/input/decoder.ts:187
- (P1) Terminal replies never reach the editor: DA1, DA2, kitty flags, DECRPM, color scheme 997, DSR, CPR (only while one is pending), XTWINOPS 4/6/8/48, OSC 4/10/11/12 colors, OSC 99, iTerm cell size, XTVERSION, kitty graphics replies; unrecognized sequences are dropped with a debug log. @T/driver/input/replies.ts:291
- (P2) Focus reports `CSI I`/`CSI O` become focus events. @T/driver/input/decoder.ts:148
- (P1) Mouse: SGR `CSI <b;x;y M/m` (and legacy X10) gives 0-based row/col, left/middle/right/none, press/release/drag/move, wheel up/down/left/right, shift/alt/ctrl. @T/driver/input/mouse.ts:23
- (P3) Windows win32-input-mode records `CSI vk;sc;uc;down;state;repeat_` are translated to VT bytes (AltGr types its character, surrogates joined, repeat capped at 65535, Alt-code on Alt release), inside pastes too. @T/driver/input/win32.ts:104
- (P3) Tern protocol messages `ESC _ <id>;verb;k=v;…;body ST` (or OSC 877) are parsed into events. @T/driver/input/tsp.ts:21

### Terminal session: start, probing, restore

- (P1) Start: raw mode, then `ESC[?2004h` (bracketed paste) and normal cursor/keypad mode `ESC[?1l ESC>`; probes are written inside a hidden guard (`ESC 7`, autowrap off, conceal) so echoes are invisible. @T/driver/process/terminal-input.ts:483
- (P1) Startup waits for the kitty, background and mode probes at most 250 ms; each probe ends with DA1 as a sentinel and gives up after 5 s. @T/driver/process/terminal-input.ts:535
- (P1) Keyboard: `CSI ?u` is asked first; a reply enables kitty with `CSI >5u` (disambiguate + alternate keys; 1 on ConPTY) keeping the event-type bit 2 if already set; without reply modifyOtherKeys `CSI >4;2m` is enabled (not on the native Windows console or unknown SSH terminals). @T/driver/process/terminal-input.ts:1285
- (P3) On native Windows console or WSL without kitty, win32-input-mode `CSI ?9001h` is enabled; kitty replaces it. @T/driver/process/terminal-input.ts:1307
- (P1) Modes are queried with DECRQM 2026, 2048, 2031, 2004, 1010, 1011, 1007 and 2027 (not inside a multiplexer), plus XTVERSION and `CSI 16t`; iTerm2 cell size, Sixel geometry, OSC 99 support and the Glyph Protocol are asked where relevant. @T/driver/process/terminal-input.ts:1032
- (P1) DECRPM answers switch features: 2026 synchronized output (env override wins), 2048 in-band resize, 2031 color-scheme reports, 2004 paste re-arm, 2027 grapheme clusters; 1010/1011 scroll-on-output are turned off and restored on exit; 1007 alternate scroll on the alternate screen. @T/driver/process/terminal-input.ts:1453
- (P2) Inside tmux bracketed paste is re-enabled (`CSI ?2004h`) on the next key, mouse or focus-in after input, never during a paste. @T/driver/process/terminal-input.ts:990
- (P1) Terminal size comes from the OS (fallback 80×24) and follows resize events, SIGWINCH and in-band `CSI 48` reports, which also set the cell pixel size. @T/driver/process/terminal-input.ts:887
- (P2) On a Herdr desktop pane an in-band size differing from the pty is replaced by the pty size after 500 ms. @T/driver/process/terminal-input.ts:919
- (P1) Stop restores, in order: progress, focus and mouse reporting, modifyOtherKeys, win32 mode, in-band resize, color reports, restored modes, paste 2004/5522 off, cursor shape, normal keys, grapheme mode, then kitty pop `CSI <u`, title pop, WezTerm unicode pop; the previous raw state returns. @T/driver/process/terminal-input.ts:836
- (P1) Restore also runs on process exit; a revoked tty (EIO, EBADF, ENXIO, ENOTTY) on leaving raw mode is ignored. @T/driver/process/terminal-input.ts:864
- (P1) Before handing the terminal back, pending input is drained: writes flushed, then 50 ms idle (at most 1 s), so late replies do not land in the shell. @T/driver/process/terminal-input.ts:547
- (P1) stdin end, close or error is reported once as a disconnect (`stdin ended`, `stdin closed`, `stdin failed`). @T/driver/process/terminal-input.ts:872
- (P2) The window title is set with OSC 0 with control characters removed; the previous title is saved (`CSI 22;0t`) on first set and restored on stop. @T/driver/process/terminal-input.ts:694
- (P2) Mouse tracking: click 1000, drag 1002, any 1003 with SGR 1006; focus reporting 1004 on request. @T/driver/process/terminal-input.ts:706
- (P2) Taskbar progress: OSC `9;4;3` while busy, `9;4;0` when done, repeated every 1 s on terminals that need a keepalive. @T/driver/process/terminal-input.ts:741
- (P3) Cursor shape default/block/underline/bar is set with `CSI 0/2/4/6 SP q`. @T/driver/process/terminal-input.ts:731
- (P2) The alternate screen re-pushes kitty flags (or modifyOtherKeys) on entry and pops and re-asserts them on return. @T/driver/process/terminal-input.ts:797
- (P2) Dark or light is taken from OSC 11 background luminance, or from color-scheme reports (`CSI ?997;1/2 n`), which trigger a debounced (100 ms) background re-query; under tmux the query is passed through and re-read after 100 ms; Zellij on macOS is not trusted. @T/driver/process/terminal-input.ts:1367
- (P3) Without mode 2031, macOS watches the system appearance and re-queries at 25/50/100/250/500/1000 ms; Windows Terminal polls every 30 s. @T/driver/process/terminal-input.ts:1129
- (P2) WezTerm gets Unicode version 14 pushed for the session; terminals that need it have emoji presentation width measured with a CPR probe (advance 1 or 2 cells). @T/driver/process/terminal-input.ts:1169
- (P2) Sixel is enabled when DA1 lists attribute 4 and the geometry query succeeds (or local Windows Terminal), under tmux only if the client renders it; never when an image protocol is forced or already chosen. @T/driver/process/terminal-input.ts:1324
- (P3) Cursor position is queried with `CSI 6n` with a 500 ms timeout. @T/driver/process/terminal-input.ts:761
- (P3) The Glyph Protocol registers omp's own icon glyphs when the terminal reports `glyf` support and confirms them. @T/driver/process/terminal-input.ts:1097
- (P3) The Tern native protocol hello is sent unless `PI_TUI_NATIVE=0`, `TERN_TSP=0`, a multiplexer or devenv swallows APC; `PI_TUI_NATIVE=1` forces it outside tmux. @T/driver/process/terminal-input.ts:1073
- (P2) The Windows Console is read through its own reader thread with VT input enabled and the previous console mode restored. @T/driver/process/terminal-input.ts:154

### Terminal detection and environment variables

- (P1) The emulator is identified as base, trueColor, kitty, ghostty, wezterm, iterm2, vscode, alacritty, warp, orca, otty, rio, rex, tern, monstar or windowsTerminal from TERM_PROGRAM (`zed`→alacritty), then KITTY_WINDOW_ID, GHOSTTY_RESOURCES_DIR, WEZTERM_PANE, ITERM_SESSION_ID, VSCODE_PID, ALACRITTY_WINDOW_ID, WT_SESSION, LC_TERMINAL, tmux client names, TERM, COLORTERM. @T/driver/caps/identity.ts:198
- (P1) Each terminal has a profile: image protocol, truecolor, hyperlinks, synchronized output, notification (bell, osc9, osc99), Jamo width, progress keepalive, text sizing, emoji widths, styled underlines; `base` has none of them. @T/driver/caps/identity.ts:97
- (P1) Multiplexer detection order: herdr, tmux, screen, zellij, cmux, wmux, then TERM `tmux*`/`screen*`, then orca. @T/driver/mux/detect.ts:54
- (P1) Truecolor when the profile says so, `COLORTERM` is truecolor/24bit, WT_SESSION, or local Windows; else 256 colors if TERM contains `256`, else 16. @T/driver/caps/env.ts:214
- (P1) Synchronized output is off with `PI_NO_SYNC_OUTPUT=1` or `PI_TUI_SYNC_OUTPUT=0`, on with `PI_FORCE_SYNC_OUTPUT=1`/`PI_TUI_SYNC_OUTPUT=1`; else on for Herdr, off in other multiplexers, on with TERM_FEATURES `Sy`, Windows Terminal, or the profile. @T/driver/caps/env.ts:84
- (P1) OSC 8 links: `PI_NO_HYPERLINKS=1`/`PI_FORCE_HYPERLINKS=1` override; off in screen, in tmux only with tmux ≥3.4, on in Herdr, else by profile. @T/driver/caps/env.ts:109
- (P2) `PI_FORCE_IMAGE_PROTOCOL` = kitty|sixel|iterm|iterm2|none|off|0 forces the image protocol; images are off in VS Code, Alacritty, Herdr, Paseo, Warp on Windows/WSL, and kitty under tmux without passthrough. @T/driver/caps/env.ts:125
- (P2) Before the background reply, dark mode comes from `COLORFGBG` (background 7 or ≥9 means light), else dark. @T/driver/caps/env.ts:187
- (P3) Italics are off in GNU screen. @T/driver/caps/env.ts:200
- (P2) Background color specs `rgb:`/`rgba:` (1–4 hex digits per channel) and `#RRGGBB` are accepted; dark when relative luminance < 0.5. @T/driver/caps/color.ts:17

### Notifications

- (P1) A notification is the bell, OSC 9 (`title: body`) or OSC 99 by terminal; `PI_NOTIFICATIONS=off|0|false` suppresses all. @T/driver/notify.ts:36
- (P2) On Linux with a session bus and only a bell, a desktop notification is sent too with `notify-send` (else `gdbus`), app `omp`, 5000 ms, urgency low/normal/critical; `PI_NO_DESKTOP_NOTIFY=1` disables. @T/driver/desktop-notify.ts:46
- (P2) Inside Herdr or cmux their own notify command is run; inside tmux the sequence is passthrough-wrapped plus BEL; Zellij gets sequence plus BEL. @T/driver/mux/notify.ts:40
- (P3) Rich OSC 99 (when the terminal answered `title` support) sends id, app name, actions, urgency, type, icon, sound, expiry, with title and body in 2048-byte chunks, unsafe text base64 (`e=1`). @T/driver/notify.ts:155

### Driver lifecycle, disconnect, backpressure

- (P1) stdout error, stdin loss or stalled output marks the terminal dead: the screen is restored, a warning `pi-tui: terminal disconnected; stopping` is logged and the process ends with SIGHUP / exit code 129 (1000 ms grace). @T/driver/index.ts:223
- (P1) A crash, signal or fatal error hands the terminal back (screen, cursor, input modes, raw mode, stdout/stderr) before the report is printed; a hard exit does it synchronously. @T/driver/session.ts:27
- (P2) While the output backlog exceeds 64 KiB (any backlog when the host owns the grid) frames are held and one repaint follows the drain; no progress for the stall limit disconnects. @T/driver/index.ts:286
- (P2) On hand-back, queued output is awaited while it makes progress (give up after 3 s without), then unsent frames are dropped and restore sequences re-emitted. @T/driver/index.ts:415
- (P2) On Ghostty with kitty images the first image output waits 100 ms after start. @T/driver/index.ts:533
- (P2) Resize scrollback policy: `PI_TUI_RESIZE_SCROLLBACK` = rebuild|append|preserve (driver default preserve; the `tui.resizeScrollback` setting default is rebuild); `PI_TUI_RESIZE_IN_PLACE` = 1/0 forces in-place repaint, else Warp, Herdr. @T/driver/index.ts:182
- (P3) `PI_TUI_WRITE_LOG=<path>` logs every written byte. @T/driver/index.ts:154

### Output writer: inline screen and scrollback

- (P1) Inline mode draws on the main screen: finished history rows are written once into the terminal's own scrollback (by monotonically increasing batch id), and only the live viewport below is repainted. @T/driver/output/writer.ts:809
- (P1) Only changed rows are rewritten, reached with relative cursor moves and line feeds past the bottom; rows left over below a shorter frame are erased. @T/driver/output/writer.ts:993
- (P1) When history pushes content up or many rows move (≥3 changed, ≥2 of them moved), the writer scrolls with insert/delete-line instead of rewriting. @T/driver/output/writer.ts:908
- (P1) Each update is wrapped in synchronized output (`CSI ?2026h/l`) when supported; otherwise the cursor is hidden while drawing; autowrap is off around row drawing; nothing is written when nothing changed. @T/driver/output/writer.ts:1613
- (P2) Under tmux a synchronized update larger than 16 KiB renews the sync begin at line breaks. @T/driver/output/writer.ts:1639
- (P1) The viewport is clipped to the screen height from the top; the hardware cursor follows the frame's cursor row/column, clamped to the width, and is hidden when the frame has none. @T/driver/output/writer.ts:784
- (P1) On start the frame begins at the current cursor row (after a newline if the column is not 0), so the shell's output above is kept. @T/driver/output/writer.ts:414
- (P1) On stop the last pending frame is flushed, the alternate screen left, the cursor moved below the last content line, autowrap and cursor restored. @T/driver/output/writer.ts:631
- (P2) A replayed history larger than one screen and one budget (4–64 KiB, adapted to measured speed, 8 ms slices) is painted newest screen first, then older rows are streamed into scrollback in chunks between frames; an image is never split across chunks. @T/driver/output/writer.ts:1077
- (P1) Display reset (`alt+l`) clears the screen and scrollback and replays the whole transcript. @T/driver/output/writer.ts:517

### Output writer: resize and alternate screen

- (P1) Resize events are coalesced for 100 ms; during the drag the live viewport is shown on the alternate screen (skipped for in-place terminals and tmux with rebuild+sync), so scrollback is not filled with fragments. @T/driver/output/writer.ts:534
- (P1) After settling with mode `rebuild`, a width change (or a height shrink in a multiplexer) clears scrollback and replays the transcript at the new width; `append` replays without clearing on width change; `preserve` only repaints the viewport. @T/driver/output/writer.ts:1486
- (P2) Otherwise the viewport is re-anchored from a cursor position report accounting for reflowed line heights; without a reply it assumes the bottom and rewrites unknown rows. @T/driver/output/writer.ts:1537
- (P2) Rows pushed into scrollback by a height shrink are not written a second time. @T/driver/output/writer.ts:599
- (P3) Warp's one-row echo resize after switching screens is ignored (repaint only). @T/driver/output/writer.ts:543
- (P1) Fullscreen overlays paint on the alternate screen with absolute positioning, only changed rows, using a scroll region when a block moved; leaving restores the inline view unchanged. @T/driver/output/writer.ts:1337

### Output writer: row normalising

- (P1) Every row is normalised: tabs expanded, CR/LF removed, cut to the width without ellipsis, SGR reset appended when styles are open and an open OSC 8 link closed; trailing blank cells are erased with `CSI K` unless a background, underline, reverse, strike, overline or link makes them visible. @T/driver/output/ansi.ts:44
- (P2) On terminals without synchronized output moved rows are shifted with delete/insert line along the longest common subsequence, so no intermediate screen shows a row twice. @T/driver/output/shift.ts:20
- (P3) Kitty text sizing (OSC 66) rows cover cells of the rows below; those cells are skipped, not erased. @T/driver/output/ansi.ts:216

### Terminal images

- (P1) Images are sized to fit `maxColumns`/`maxRows` keeping aspect with the cell pixel size (default 9×18); without bounds they take natural size. @T/driver/images/fit.ts:53
- (P1) Without an image protocol (or for non-placeholder images inside table cells) the fallback label, truncated to the width, is shown. @T/driver/images/store.ts:236
- (P2) Kitty: PNG transmitted `a=t,f=100,q=2` in 4096-byte base64 chunks, placed per row with source rectangles (`a=p,C=1`), deleted with `a=d,d=I`; non-PNG images are converted to PNG first; a failed conversion shows the label. @T/driver/images/kitty.ts:24
- (P2) Kitty placeholders (U+10EEEE with row/column diacritics, id in the foreground color) are used where supported, e.g. under tmux. @T/driver/images/kitty.ts:119
- (P3) On a local kitty-capable terminal images are sent as a file path (`t=f`) after a probe succeeds; files over 400 MiB or changed are sent inline. @T/driver/images/store.ts:572
- (P2) iTerm2: `OSC 1337;File=inline=1;width=C;height=R:<base64>`, anchored on the last reserved row. @T/driver/images/iterm.ts:12
- (P2) Sixel: encoded to the pixel size with the terminal background (else black/white), "pending" rows reserve space until done, encode failure shows the label; sixel/iTerm images are never taller than the screen. @T/driver/images/sixel.ts:20
- (P2) At most `tui.maxInlineImages` (default 8) newest images stay live; older ones are deleted from the terminal and replaced by their label (not on iTerm2). @T/driver/images/store.ts:309
- (P2) An image whose top has scrolled off the viewport is replaced by blank rows rather than drawn partially (sixel is cut in 6-pixel bands). @T/driver/images/anchor.ts:65
- (P2) tmux passthrough wraps image and notification sequences (`ESC P tmux; … ESC \` with doubled ESC); screen uses its own DCS wrap; kitty under tmux needs `allow-passthrough`. @T/driver/mux/tmux.ts:98

### Width, truncation and wrapping

- (P1) Display width is per grapheme: East Asian wide and emoji 2, combining marks 0, escape sequences 0, tab = tab width; OSC 66 spans count scale × width. @T/text/width.ts:102
- (P2) Hangul compatibility jamo (U+3131–318E) width follows the terminal profile (1, 2, or platform default: 1 on macOS terminals, else 2); changing it invalidates cached rows. @T/text/width.ts:40
- (P2) Emoji with VS16 are measured 1 or 2 by the terminal's emoji profile. @T/driver/caps/identity.ts:262
- (P1) Truncation cuts to cells with a `…` (also `...` or nothing), can pad, never splits a grapheme, and keeps the background colour under the ellipsis and padding. @T/text/width.ts:271
- (P2) Start and middle truncation keep the tail (`…tail`) or both ends (tail gets the extra cell); single-line previews escape newline/tab as `\n`/`\t`. @T/text/width.ts:291
- (P1) Word wrap breaks at spaces, hard-breaks longer words, carries SGR state and OSC 8 links across rows, trims trailing spaces, and handles explicit newlines. @N/text.rs:1455
- (P2) CJK text breaks between ideographs with kinsoku rules (closing punctuation and small kana never start a row, opening ones never end it); Hangul breaks only at spaces. @N/text.rs:1056
- (P2) Character wrapping fills each row exactly, moving a wide glyph that does not fit to the next row. @T/text/width.ts:372
- (P1) Untrusted text is stripped of C0/C1 controls and escapes (tab/newline kept); process output keeps only what follows the last `\r` on a line. @T/text/sanitize.ts:18
- (P1) Home directory paths are shown as `~`, also inside prose, URLs untouched. @T/text/sanitize.ts:59
- (P1) OSC 8 hyperlinks are ST-terminated with an optional id to join wrapped parts; text already linked or targets with control bytes are left alone. @T/text/osc.ts:19

### Syntax highlighting

- (P1) Code is coloured with 11 theme colours (comment, keyword, function, variable, string, number, type, operator, punctuation, inserted, deleted); an unknown language is shown uncoloured. @N/highlight.rs:409
- (P1) Language names resolve by the alias table first (ts, js, py, rs, sh, yml, dockerfile, just, …), then grammar name or extension, case-insensitive. @N/highlight.rs:244
- (P2) Streaming code is highlighted incrementally by whole lines with the parser state carried; the result equals highlighting at once, the unfinished last line is previewed without committing. @N/highlight.rs:646
- (P2) File paths map to a language by extension or special name. @T/text/lang.ts:7

### Markdown: blocks

- (P1) Replies render GFM: paragraphs, headings, fenced and indented code, quotes, nested lists, task items, tables, rules, HTML blocks, math; unknown constructs show their source text wrapped. @T/text/markdown/render.ts:203
- (P1) Headings: H1 bold underline, H2 bold, H3 bold italic, H4 italic, H5 faint bold, H6 faint italic, all in the heading colour; no `#` marks. @T/text/markdown/render.ts:278
- (P1) Lists use `- ` or `N. ` (honouring the start number), nested lists indent 2, task items show `[ ]`/`[x]`, continuation lines hang under the text. @T/text/markdown/render.ts:1058
- (P1) Quotes get a `▏ ` border (theme symbol) and quote colour, kept after nested styles. @T/text/markdown/render.ts:1043
- (P1) Code blocks show ```` ```lang ```` fence rows in the border colour, body indented 2 (setting), syntax highlighted; in framed mode `╌╌ lang ╌╌` hairlines (ascii `-`) capped at 80 cells; URLs inside code become links when hyperlinks are on. @T/text/markdown/render.ts:883
- (P1) `diff`/`patch` fences colour headers, hunks, added, removed and note lines, take the file path from the headers or info string, and separate files. @T/text/markdown/diff-fence.ts:30
- (P2) `mermaid` fences draw as box art in theme colours, choosing among authored, TD and LR layouts the one that fits the width with fewest rows; a failed render shows the code. @T/text/markdown/mermaid.ts:60
- (P1) Tables are box-drawn with alignment; columns take natural width, else shrink toward their longest word (cap 30) and wrap; narrower than one cell per column shows the raw source. @T/text/markdown/table.ts:80
- (P2) A thematic break is at most 80 cells and uses `═`, `━`, `─` or `—` by the source character. @T/text/markdown/render.ts:840
- (P2) HTML made only of formatting tags (lists, p, br, code, hr, blockquote) draws as that structure; other HTML shows as written. @T/text/markdown/render.ts:252
- (P2) `:::note|tip|important|warning|caution|insight [title]` (aliases info, hint, warn, danger, error), GitHub `> [!KIND]` and `<details>` render as callouts with a `┃` bar, icon and tone, or folds with `▾`. @T/text/markdown/directives.ts:60
- (P2) `:::tabs`/`:::tab`, `:::columns`/`:::column` (side by side if each column ≥30 cells, else tabs), `:::cards`/`:::card` (boxes, two per row if ≥30 each). @T/text/markdown/render.ts:419
- (P2) `:::steps` (alias timeline) numbers items with done/failed/pending glyphs from `✓ ✗ [x] [ ] ○ [!]`; `:::stats` (metrics) draws value tiles with `→` change and percent; `:::tree` draws a tree. @T/text/markdown/render.ts:631
- (P2) `[INFERENCE]` renders as a warning-toned pill unless it is a link label or a defined reference. @T/text/markdown/directives.ts:120
- (P3) With Kitty text sizing and `tui.textSizing`, ASCII headings are drawn at double size. @T/text/markdown/render.ts:796

### Markdown: inline and streaming

- (P1) Inline: bold, italic, strikethrough (`~~`), code, links, images as text, HTML entities decoded, hard breaks. @T/text/markdown/inline.ts:185
- (P1) Links are OSC 8 where supported; ` (href)` follows a label that differs from the URL (always when hyperlinks are off); bare URLs autolink, trailing punctuation excluded. @T/text/markdown/inline.ts:185
- (P2) Hex colours (6 digits, or 3 with a letter) get a swatch; 7–40 hex commit hashes (with a digit and a letter) become a commit chip link. @T/text/markdown/inline.ts:90
- (P2) `path:line[:col]` or `path:line-end` references (a slash or a file extension required) are recognised, also in code spans, and linked. @T/text/markdown/location.ts:40
- (P3) Links whose scheme an extension registered draw the label only, underlined, and are clickable inside the host without being sent to the terminal. @T/text/markdown/links.ts:20
- (P1) While streaming, an open link gets `)` and open math is closed speculatively so half-written source does not flash; currency, code and escapes stay literal. @T/text/markdown/stream.ts:220
- (P1) The unterminated last table row is held or its open cell kept from resizing columns; rows above keep their layout. @T/text/markdown/table.ts:80
- (P1) Only blocks that can no longer change are committed to scrollback: blocks before the last one separated by a blank line, not a continuable list, open math or unclosed fence; open code fence lines already followed by another line are final. @T/text/markdown/render.ts:1270
- (P2) A lone bare closing fence after prose, followed by a heading and table (Gemini), is dropped in finished documents. @T/text/markdown/stream.ts:330

### LaTeX

- (P2) Inline math in prose (`$…$`, `$$…$$`, `\(…\)`, `\[…\]`, bare math environments, color commands) is converted to Unicode symbols and scripts, `a/b` fractions, SGR styles; scripts without glyphs become `^(…)`/`_(…)`. @T/text/latex.ts:1
- (P2) Display math draws 2-D: stacked fractions, roofed radicals, limits on big operators, matrices and cases in stretched delimiters, aligned rows; anything fitting one row equals the inline form. @T/text/latex-block.ts:1
- (P2) xcolor expressions and HTML/RGB/rgb/gray/cmyk/cmy models colour math (truecolor or nearest 256). @T/text/latex/inline.ts:40
- (P2) Symbol, operator and font tables (`\mathbb`, `\mathcal`, …) match upstream exactly. @T/text/latex/symbols.ts:1

### Diffs

- (P1) Unified and compact diffs render with added/removed colours and word-level changed runs, long rows wrapped with the gutter kept. @T/text/diff.ts:149

### Text field: editing

- (P1) The field wraps by words to its width, a longer word breaks by graphemes, whitespace at a soft break belongs to the row it ends; only changed lines are re-wrapped. @T/term/painters/editor.ts:87
- (P1) Cursor left/right moves by grapheme; with a selection and no shift it collapses to that side. @T/term/widgets/editor.ts:331
- (P1) Word motion and word delete treat runs of word chars, CJK, punctuation and blanks separately; an apostrophe or hyphen between word chars stays inside the word. @T/term/widgets/editor.ts:67
- (P1) Home/End go to the logical line start/end. @T/term/widgets/editor.ts:349
- (P1) Up/down move by visual row keeping the column across short rows; above the first row goes to line start, below the last to line end; page keys move `min(maxLines, screen page)-1` rows. @T/term/widgets/editor.ts:242
- (P1) Shift with a motion extends the selection; select-all (super+a) selects everything; typing or delete replaces it. @T/term/widgets/editor.ts:291
- (P1) Newline: shift+enter, ctrl+j, alt+enter, ctrl+enter or a raw LF Enter (single-line fields ignore it). @T/term/widgets/editor.ts:254
- (P1) Kill commands (word, to line start/end) push into a kill ring of 60; consecutive kills merge (prepend or append); delete-to-line-start at column 0 joins with the previous line, delete-to-end at line end joins the next. @T/term/widgets/editor.ts:144
- (P1) Yank inserts the latest kill; yank-pop right after cycles older entries. @T/term/widgets/editor.ts:397
- (P1) Pasted text has CR/CRLF turned to LF and controls removed; single-line fields turn newlines into spaces. @T/term/widgets/editor.ts:456
- (P2) A left click moves the caret to the clicked cell and focuses the field. @T/term/widgets/editor.ts:465
- (P1) A field with a line limit scrolls to keep the caret row visible. @T/term/widgets/editor.ts:429
- (P1) The caret is an inverse block over its character (or underline), a `▏` bar after the last one; selections are inverse (a selected newline is one blank); ghost text is dim after an end caret; the placeholder is flush right in an empty field; the hardware cursor is placed only when focused. @T/term/painters/editor.ts:535
- (P2) A labelled range shows its label instead of its characters while the caret and selection are outside it and it fits on one row. @T/term/painters/editor.ts:486

### Composer: editing, completion popup, history

- (P1) Enter submits; a raw LF Enter, shift+enter, ctrl+j, alt+enter insert a newline; with shift+enter bound to submit, a trailing `\` then Enter submits. @C/ui/composer/composer.tsx:2595
- (P1) Submit expands chips to their text, waits for loading attachments, clears the draft and hands text plus images and audio to the app; an empty draft is sent only if the app accepts it. @C/ui/composer/composer.tsx:2864
- (P1) Up in an empty draft recalls previous prompts (up to 100); while browsing, up moves only from the first row and down only from the last; history entries restore chips and attachments. @C/ui/composer/composer.tsx:2056
- (P1) With the completion list open: up/down wrap, page keys jump by the visible maximum, Enter accepts and (for a slash command) runs it, Tab or Right at line end completes, Escape closes. @C/ui/composer/composer.tsx:2660
- (P1) The list opens as you type from the autocomplete provider; stale requests are dropped, the highlighted item is kept across refreshes, a paste closes it. @C/ui/composer/composer.tsx:2086
- (P2) Tab with no list accepts a predicted prompt, else lists predictions, else completes the ghost word with a space, else forces completion; Right accepts without the space. @C/ui/composer/composer.tsx:2812
- (P2) With an `@` mention open and nothing picked, Tab/Shift+Tab cycle its scopes; on a model row Shift+Left/Right changes the thinking effort. @C/ui/composer/composer.tsx:2760
- (P1) The composer keeps its own kill ring (60) that carries chips; yank, yank-pop, word and line kills behave as in the field, and a selection is what gets killed. @C/ui/composer/composer.tsx:2764
- (P2) Undo and redo step through draft snapshots including chips and attachments. @C/ui/composer/composer.tsx:763
- (P2) ctrl+] / ctrl+alt+] jump to the next or previous occurrence of the next typed character; a control key cancels. @C/ui/composer/composer.tsx:2572
- (P1) The exit chord also bound to delete-forward deletes forward while the draft has text. @C/ui/composer/composer.tsx:2851
- (P2) Backspace or backward kill at offset 0 cancels a pending compaction marker. @C/ui/composer/composer.tsx:2835
- (P1) While dictating, submit is swallowed. @C/ui/composer/composer.tsx:2613

### Composer: modes, chips, ghosts

- (P1) A draft starting `!`/`!!` is bash mode, `$`/`$$` Python, `?` a /btw question: sigil and border take the mode colour (dimmed for the excluded doubles) and a title says `Runs in your shell` / `Runs in Python` / `Asks a /btw side question` (`· not sent to the model`). @C/ui/composer/composer.tsx:420
- (P1) A paste over 10 lines or 1000 characters collapses into a text chip `📄 #N` showing `+N lines` or `N chars`; it expands to the full text on submit. @C/ui/composer/attachments.ts:35
- (P1) Chips (paste, image, video, audio, file, skill, mention, secret) are atomic: the caret never rests inside, one delete removes the whole, copy/cut/yank keep them, numbering is compacted after removal. @C/ui/composer/atom-doc.ts:100
- (P1) Above the composer one card per attachment is shown (hidden when none): title token, preview lines or picture with pixel size, `Loading…` with progress; a failed load removes the chip; a submit waits for loads. @C/ui/composer/chips.tsx:30
- (P2) Images restored from history are re-linked so their chips open the file again. @C/ui/composer/composer.tsx:1889
- (P1) The dim ghost at the line end is, in order: selected completion hint, shown prediction, ` Tab N more`, the command's argument hint, the word completion. @C/ui/composer/composer.tsx:1665
- (P3) A space added by a Tab word accept is replaced by following punctuation and not doubled by a typed space. @C/ui/composer/composer.tsx:1655
- (P2) Magic keywords in prose (not in code) glow with a moving 14-stop HSL gradient, 1800 ms per sweep, still under reduced motion; `magicKeywords.enabled` and per-word settings gate them. @C/ui/composer/magic-keywords.ts:40
- (P2) `->` / `=>` queue shorthand opens the body on the next line under a dim `Queueing ➤` header with list markers accented. @C/ui/composer/queue-shorthand.ts:10
- (P2) Leading `agent://<id>` mentions (joined by ` + `) address the draft to those agents; `all`, numeric ids and mesh peers are not addresses. @C/ui/composer/address.ts:30
- (P2) Viewing a subagent or tangent shows a header above the field with the way back (`Viewing …`, Esc on an empty draft). @C/ui/composer/composer.tsx:3077
- (P3) Spelling: misspelled words are underlined once the caret leaves, autocorrected on space or punctuation, ctrl+. lists guesses (macOS service). @C/ui/composer/spelling.ts:1
- (P2) `tui.imeSafeCursor` moves the box bottom border to its own row when the caret is at the end. @C/ui/composer/composer.tsx:3000

### Composer: Vim mode

- (P2) With Vim on, each prompt starts in Insert or Normal (`tui.vimStartMode`); Escape leaves Insert/Visual/pending and in idle Normal goes to the app (interrupt/clear); Escape with the completion list open in Insert closes the list. @C/ui/composer/composer.tsx:2680
- (P2) Modes Normal, Insert, Visual, Visual-line, Replace; the half-typed command (`2d`, `"a`, `df`) and selected line count are shown with the mode. @C/ui/composer/vim.ts:734
- (P2) Motions h l j k (sticky column, `$` stays at end) 0 ^ $ - + _ w W e E b B ge gE gg G % { } f F t T ; , gj gk, all with counts (max 99999). @C/ui/composer/vim.ts:1346
- (P2) Operators d c y > < g~ gu gU with motions and doubled forms; x X D C S s Y ~ J gJ r R; text objects iw aw iW aW, quotes, brackets, `b` `B`, `<>`, ip ap. @C/ui/composer/vim.ts:1699
- (P2) i a I A o O enter Insert, counts repeat the typed text (`3ifoo`); `.` repeats the last change; u / Ctrl-R undo/redo with counts. @C/ui/composer/vim.ts:975
- (P2) v V gv, o swaps ends, visual operators and `p`/`P` replacing the selection (`p` keeps the replaced text in the register). @C/ui/composer/vim.ts:1875
- (P2) Registers `"a-zA-Z0-9"-_` plus `"+`/`"*` reading and writing the system clipboard; `p` puts linewise text as lines, `gp` leaves the cursor after. @C/ui/composer/vim-editor.ts:1025
- (P2) `j`/`k` past the first/last line step through history (keeping edits of recalled entries and the original draft); `/` `?` open history search; `:` on an empty prompt types `/`. @C/ui/composer/composer.tsx:1506

### Theme files and loading

- (P1) Built-in themes are `dark`, `light` and the 100 palettes of defaults.json (default slots `theme.dark`=`titanium`, `theme.light`=`light`); they are embedded and not validated at runtime. @T/theme/loader.ts:1
- (P2) Custom themes are `<agentDir>/themes/<name>.json` (`~/.omp/agent/themes`, `PI_CODING_AGENT_DIR`, profile dirs); built-ins win name collisions; the list is the sorted union; names with `/` or `\` give `Theme not found: <name>`. @T/theme/loader.ts:1
- (P2) Theme errors: `Theme not found: <name>`, `Failed to parse theme <name>: <error>`, schema errors with all missing color tokens grouped; a configured theme that fails to load falls back to `dark` with a UI warning naming it. @T/theme/schema.ts:1
- (P2) Colors are `#rrggbb`, 256-color index, `vars` reference (recursive; `Circular variable reference detected: a -> b`, `Variable reference not found: x`) or `""` = terminal default. @T/theme/theme.ts:1
- (P2) Optional tokens fall back: thinkingMax→thinkingXhigh, btwMode and thinkingPersistent→accent, assistantMessageText unset = default fg, mdExtensionLink = 45% mdLink/55% text, subagent1–6 generated (3:1 contrast, 0.10 OKLab apart). @T/theme/theme.ts:1
- (P1) Color depth is truecolor, 256 or 16 from terminal capabilities (`COLORTERM`, `WT_SESSION`, `TERM`, probe replies); hex quantizes to 256, and at 16 to the nearest hue by OKLCH (chroma<0.04 = gray by lightness, L>=0.6 = bright). @T/theme/color.ts:17
- (P2) Indexed colors at 16 depth map the same way; underline colors use `58:2::r:g:b` / `58:5:n`; empty value resets (39/49/59). @T/theme/color.ts:104
- (P1) The slot followed is dark or light by terminal appearance (OSC 11 / mode 2031 / `COLORFGBG`), switching live; choosing a theme sets the slot for the current appearance, preview is temporary and restored on cancel. @T/theme/runtime.ts:1
- (P2) A custom theme file in use is watched and reloaded (debounced) when it changes; a bad edit keeps the previous theme. @T/theme/runtime.ts:1
- (P3) `colorBlindMode` (default false) shifts the diff-added green to a distinguishable hue. @T/theme/theme.ts:1
- (P1) Changing theme, symbol preset or appearance repaints everything on screen, including already rendered transcript blocks that are redrawn. @T/theme/runtime.ts:1

### Symbols, spinners, key labels

- (P1) `symbolPreset` `unicode` (default) | `nerd` | `ascii` picks ~330 glyphs (symbols.json); theme JSON may set `symbols.preset`, `overrides` (unknown keys logged and ignored) and `spinnerFrames` (array or `{status,activity}`); setting beats theme. @T/theme/symbols.ts:226
- (P1) Loading spinner is `⣾⣽⣻⢿⡿⣟⣯⣷` (ascii `[|] [/] [-] [\]`, nerd circle frames) at about 80 ms; activity spinner `⠙⠸⢰⣠⣄⡆⠇⠋` at about 33 ms. @T/theme/data/symbols.json:1
- (P2) Emoji-like glyphs get text presentation: fallback glyph when the terminal draws bare forms wrong, VS16 for wide icon groups; `status.done` equals `status.success` unless overridden. @T/theme/symbols.ts:178
- (P3) A successful Glyph Protocol handshake upgrades a default (not explicitly set) unicode preset to nerd glyphs without saving it. @C/ui/theme/service.ts:218
- (P1) Box chrome uses rounded corners `╭╮╰╯` with sharp tees/cross; markdown tables use sharp corners; overrides of `boxRound.*` restyle borders. @T/theme/symbols.ts:208
- (P1) Key labels: modifiers in order ctrl, alt, shift, super, using preset glyphs (mac variants on darwin) joined with `+` after letter labels; named keys (esc, enter, space, tab, arrows…) use glyphs, Home/End/PgUp/PgDn/Ins words; bare single letters stay as written, else uppercased; several keys join with `/`. @T/theme/keys.ts:371
- (P2) A double-press hint repeats the label (`label label`, or joined by the key joiner for glyphs). @T/theme/keys.ts:428
- (P2) Shimmer setting `display.shimmer` `classic` (band moving 20 cells/s) | `kitt` (bouncing) | `disabled`, per grapheme in three brightness tiers. @T/text/shimmer.ts:53

### Key hints and /hotkeys

- (P1) `/hotkeys` prints three markdown tables (Navigation, Editing, Other) built from the live bindings; unbound actions read `Disabled`, and exit rows split delete-forward-or-exit from plain exit when keys differ. @C/ui/keys/hotkeys.ts:42
- (P1) The table ends with the prefix tokens `#<number>`, `#`, `/`, `!`, `!!`, `$`, `$$` and lists push-to-talk as `Hold <key>` or `(disabled)`. @C/ui/keys/hotkeys.ts:123
- (P1) On-screen hints use the first bound key (fallbacks enter, escape, ctrl+o), alternatives slash-joined (`F5/⌥R`), and `esc` in tooltips; they follow rebinding at once. @C/ui/keys/hints.ts:34

### Welcome banner

- (P1) Startup shows the `omp` logo (5-row block art with a pink→violet→cyan gradient; 7-step 256 ramp at lower depth), wordmark, `v<version>` and one tip line. @C/ui/welcome/logo.ts:1
- (P2) First-run intro animates the logo for 3000 ms (2.5 gradient sweeps, 3 shine passes, cubic ease-out); any key skips it. @C/ui/welcome/logo.ts:60
- (P2) One random tip from tips.txt; `[NEW]` tips weigh 4× and show a shimmering `New`; `[NO-TERN]` prefix is stripped outside Tern; with the unicode preset 10% of starts show `Please use nerdfont 😭.`. @C/ui/welcome/tips.ts:1
- (P2) Tip placeholders `{key:…}`, `{keys:a,b}`, `{tap:left}`, `{action:…}` render as key labels and `[text](url)` as hyperlinks. @C/ui/welcome/tips.ts:40
- (P2) The version line shows update progress: ` → vX 42%`, ` updating…`, ` next launch`, ` update failed`. @C/ui/welcome/welcome.tsx:20

### Status line: segments

- (P1) `statusLine.preset` `default` = left pi, vim, model, mode, collab, stream, path, git, pr, context_pct, cost; right session_name; separator powerline-thin. @C/modes/view-model/status-line/presets.ts:1
- (P2) Presets minimal, compact, full, nerd, ascii, custom with their segment lists, separators and options; `custom` uses `leftSegments`/`rightSegments` (default left vim, model, mode, path, git, pr; right session_name, token_total, cost, context_pct); `segmentOptions` merge per segment over the preset. @C/ui/status/segments.ts:40
- (P1) `model` segment: model name without leading `Claude `, `no-model` when none, optional `id`/`full` display, provider prefix and maxLength, then thinking level (` · high`, `auto`, `off`; compact mode leads with the level glyph), advisor glyph by status, fast/ultrafast mark and slow-mode label. @C/ui/status/segments.ts:196
- (P1) `path` segment: cwd with scratch roots (tmp, ~/tmp, /var/tmp) and ~/Projects, ~/repos, /work prefixes stripped, home shortened, cut from the start with `…` at maxLength 40; worktrees show `project/worktree`; `↳ <repo>` for an active nested repo; it is a file hyperlink. @C/ui/status/segments.ts:330
- (P1) `git` segment: branch, `*unstaged`, `+staged`, `?untracked` (dirty colour), each switchable; `pr` shows `#N` as a link; hidden outside a repo. @C/ui/status/segments.ts:370
- (P1) `context_pct`: `12.3%/200K` (`?/200K` before first usage, `N/?` without window) plus auto-compaction mark (pulsing while speculating) and pending-compaction shrink glyph; colour warning/purple/error at 50/70/90% or 150K/270K/500K tokens, whichever is earlier. @C/ui/status/format.ts:12
- (P1) `cost`: `$0.00`, `S0.00` or `(sub)` for subscriptions, `(+x)` subagents, `↑`/`↓` peak pricing, `★ n` premium requests, `n cr` credits, `[$x]` fork baseline, `+ (adv) $x` advisor; hidden when all zero. @C/ui/status/format.ts:60
- (P1) `mode` segment shows one of Plan, Prewalk, Goal (with tokens/budget; active/paused/complete/budget-limited/dropped), Vibe, Precise, Loop (`Loop: next prompt repeats`, `3/10`, `1h2m left`, `while: cmd`). @C/ui/status/segments.ts:255
- (P2) `pi` segment: logo glyph, animated while a turn runs (timer in seconds), fades at turn edges, profile name beside it; in a focused subagent shows its id in warning. @C/ui/status/segments.ts:170
- (P1) Draft-mode chip: `python`, `shell` (faint when excluded from context), `btw`, or tangent id while composing. @C/ui/status/segments.ts:150
- (P2) `token_in/out/total`, `token_rate` (`12.3 tok/s`), `cache_read/write`, `cache_hit` (2 decimals), `cache` warmth (`?` unverified), `subagents`, hidden when zero. @C/ui/status/segments.ts:650
- (P2) `usage` segment: tier, `5h 40% (2h 5m)`, `1d`, `7d (3d 4h)`, `mo`, `limited 1/3`, paid balance, reset credits `✦ n (m usable) exp 2d`; colour at 50%/80% (Google AI Ultra 80/95). @C/ui/status/segments.ts:560
- (P2) `time_spent` (active time, hidden under 1 s, ticking while running), `time` (`h:mm` 24h or 12h with am/pm, optional seconds), `session` (first 13 chars of id or `new`), `session_name` (pinned mark), `hostname`. @C/ui/status/segments.ts:600
- (P2) `tree` (`2/3 · 1 ahead`), `collab[ guest]:n`, `stream` (`● LIVE n`, `● REC`), `vim` (INSERT/NORMAL/VISUAL/V-LINE/REPLACE or icons, `3L`, pending keys; `tui.vimModeDisplay` text/icon/none). @C/ui/status/segments.ts:640
- (P2) `status` segment shows extension status texts joined by dots. @C/ui/status/segments.ts:185

### Status line: layout and placement

- (P1) The line sits in the composer's top chrome: full border line (box), soft-capped left band (band shape, no session title) or right chip (claude/rule shapes); `statusLine.transparent` drops background and caps; separators powerline, powerline-thin, slash, pipe, block, none, ascii. @C/ui/styles/status/top.ts:1
- (P1) When too narrow, lowest-priority segments go first (left ones before right by priority, ties right first); `path` and `session_name` shrink to 8 cells before being dropped; subagent and job badges outlast right segments. @T/term/painters/status.ts:60
- (P1) `statusLine.contextLine` `embedded` (default): the gap is a gauge coloured to the context share with percent and window labels inside, replacing context segments; `annotated` adds compaction/speculation/shrink marks, `percentage` plain, `off` a full rule; over 100% the number goes red at the end. @C/ui/styles/status/top.ts:95
- (P2) Session accent colour derives from the session title hash, avoiding theme hues (≥10°), light themes using hue 195–330; `statusLine.sessionAccent` (default true) applies it to gauge, border and name. @C/ui/status/accent.ts:1
- (P2) Jobs badge shows count and a glance (text, trend, 8-cell sparkline). @C/ui/status/status-line.tsx:60
- (P2) Extension statuses (`statusLine.showHookStatus`, default true) show on their own line under the composer, cut to width. @C/ui/styles/status/status-line.ts:240

### Dock: live chrome above the composer

- (P1) Terminal order top to bottom: pending shell runs, queued messages, todo, subagents, btw, report, omfg, cleanse, error banner, role-cycle, deferred commands, progress, ask, attachments, status, jobs, gap, widgets above, composer, widgets below. @C/ui/shell/dock.ts:1
- (P1) While work runs the dock keeps its height at the screen bottom so the composer does not jump; idle it rises under the transcript. Only `report` may cover the transcript. @C/ui/shell/dock.ts:105
- (P1) Working row: spinner or shimmering label (tool intent or `Working…`), `(<interrupt key> to cancel)` on retry/compaction, idle tok/s trailer docked right; at most one status row. @C/ui/dock/working.tsx:115
- (P1) Retry row: `Retrying (2/5) in 3s · <reason>` with countdown; when waiting on a quota reset the reason adds `resets in …`; idle after a failure shows `<f5> to retry`. @C/ui/dock/working.tsx:100
- (P1) Todo HUD: `TODO` header, stages with `name · done/total`, checkbox rows (completed struck green, abandoned struck red, in progress accent, `⁺n` notes), windowed to 5 active tasks and 4 following stages with `n more stages`; collapses to one line `TODO 3/7 · <task>` on short terminals (18 rows). @C/ui/dock/todo.tsx:33
- (P1) Queued messages show as `Steering · n` and `After yield · n` groups, numbered one-line previews, with `<alt+up> to edit`. @C/ui/styles/dock/queue.ts:1
- (P2) Job lines: up to 2 running/queued jobs with mark, name, `▸ last output` (at least 8 cells) and elapsed time right; `+n more`; tree joiners under the working row; click opens `/jobs`. @C/ui/dock/jobs.tsx:41
- (P2) Subagents HUD: `Subagents · n running` with hub key, tree of up to 3 (`… n more — expand`/`… show less`), each `● model id [type]: description`, elapsed after 5 s and the current tool call. @C/ui/dock/subagents.tsx:78
- (P2) Progress rows (above the working row): right-aligned label, 18-cell bar and `12/40 · $0.031 · 2 failed` or byte counts; downloads appear after 150 ms and stay 1.5 s when done, 10 s when failed. @C/ui/dock/progress.tsx:31
- (P2) Role cycle track shows the roles with the active one highlighted and clears after 4 s. @C/ui/dock/model-cycle.tsx:27
- (P2) Command output issued while streaming previews in the dock (at least 6 rows, up to 40% of the screen), Escape hides it, and it enters the transcript at the next pause. @C/ui/dock/deferred.tsx:20
- (P2) `!`/`$` runs started while streaming stay live in the dock and move into the transcript when the turn ends. @C/ui/dock/pending-shell.tsx:1
- (P2) Extension widgets above/below the editor: up to 10 word-wrapped lines then `... (widget truncated)`, or a component. @C/ui/dock/widgets.tsx:33

### Shell and overlays

- (P1) One surface holds transcript, dock and an overlay stack; an opened overlay takes focus and closing returns it (to the composer by default); focus requests under a modal wait for it to close. @C/ui/shell/overlays.ts:1

### Renderer: frames, history and layout

- (P1) Inline mode: settled transcript blocks retire into terminal history exactly once, in order, only when the live tail no longer fits; a streaming block's stable head may go early; the rest plus the dock is the repainted viewport; overlays composite over it. @T/term/backend.ts:1
- (P1) A live tail taller than the room keeps at least one row per unsettled block, gives the rest to the newest and replaces the hidden part by a summary row. @T/term/backend.ts:1
- (P1) History is replayed (new ledger) when the display was lost, a block is inserted above history, a streamed head's rows changed, or `ifHeld` panel dismissal leaves blank rows; at another width emitted rows are matched by their letters and digits so words split by wrapping still match. @T/term/backend.ts:395
- (P1) Transcript blocks are separated by one blank row; compact blocks pack with none; blank edge rows of blocks are trimmed (welcome card keeps its own). @C/ui/shell/transcript.tsx:1
- (P1) A settled block with work in flight (figure raster) stays live until it lands, so history gets final rows. @C/ui/shell/transcript.tsx:1
- (P1) On quit a final flush writes every live block to history and leaves the dock as the last viewport. @T/term/backend.ts:661
- (P1) Repaints are coalesced: at most one frame per 16 ms (or `tui.maxFps`), painted only for changed nodes; animation ticks run at the spinner interval (0 = still spinners) and `reduceMotion` draws still frames. @T/term/backend.ts:822
- (P1) Keys go to `onKey` handlers from the focused node upward, then the focused widget, then global shortcuts; clicks resolve against hit regions of the last frame, and reports queued before a modal opened cannot click through it. @T/term/backend.ts:1
- (P1) Each painted block is never wider than its width; a painter reports cursor position (the editor caret places the hardware cursor) and clickable regions. @T/term/paint.ts:1
- (P2) Columns and rows lay out with gap, justify start/between/end, grow shares; rows that do not fit shrink from the right; text wraps by word, char or not at all with `…` truncation. @T/term/painters/layout.ts:1
- (P2) Overlays take a fraction of the screen or `full`/cell width, anchor top, bottom or centre, and are a rounded frame with the title in the top border and one column inset. @T/term/backend.ts:309

### Fullscreen screen mode

- (P2) `tui.screen=fullscreen`: every frame is alternate-screen, dock pinned at the bottom, transcript scrolls above it following the tail or anchored to a block; nothing reaches history until exit (`tui.exitTranscript`, default true). @T/term/backend.ts:84
- (P2) Page scroll is window−1 rows, half-page and line steps, start/end, previous/next user prompt; reaching the end re-follows; a `▼` indicator row (when no scrollbar) jumps to the tail on click. @T/term/backend.ts:706
- (P2) `tui.scrollbar` (default true) reserves a column with a `│` track and `┃`/`█` thumb; click or drag scrolls. @T/term/transcript-pointer.ts:300
- (P2) Mouse wheel: `tui.wheelLines` fixed rows, else velocity-based (1 per slow notch up to 6; accumulating ramp on local macOS); Alt+wheel ×5; `tui.fullscreenMouse` false leaves the mouse to the terminal. @T/term/transcript-wheel.ts:1
- (P2) Drag selects cells, double-click word (path/URL joiners `/-+\~_.` included), triple-click row (500 ms); edge drags autoscroll; copy on release (`tui.copyOnSelect`) as plain text without ANSI or images; keyboard adjusts the active end (arrows, line start/end). @T/term/transcript-pointer.ts:1
- (P2) Selection survives streaming and reflow by entry-relative rows and never copies unrelated text if a block disappears. @T/term/transcript-pointer.ts:100
- (P2) Transcript search opens a bar without touching the draft: case-insensitive, any run of spaces matches, only transcript rows; Enter/↓/Ctrl+G next, Shift+Enter/↑/Ctrl+Shift+G previous, Ctrl+Enter accept (stay), Esc/Ctrl+C cancel; match count and highlights. @T/term/transcript-search.ts:1

### Widgets: menus, pickers, settings, buttons

- (P1) Widget keys default: up, down, pageUp, pageDown, enter (confirm), escape (cancel); overrides come from the `tui.select.*`/`tui.editor.*` keybindings. @T/term/keymap.ts:1
- (P1) Picker: rounded sheet with title, `> query` search row, `❯` pointer, label column 32 wide with muted detail, max 10 rows with scrollbar, preview, notes and key-hint row; up/down wrap, page by rows, home/end, Enter activates, action keys run; empty `No items` (`Loading…` while loading). @T/term/painters/picker.ts:1
- (P2) Picker mouse: press selects (again activates), wheel moves selection, motion hovers. @T/term/widgets/picker.ts:1
- (P2) Menu: Enter/Space/↓ open, ↑/↓ move over choosable rows, Enter/Space choose (toggling check/radio), Esc closes; rows with headers, separators, shortcuts, muted detail, disabled dim. @T/term/widgets/menu.ts:1
- (P1) Settings window: fullscreen frame with page tabs (shrink to icons), sections, sidebar when wide, value column, hint block, footer; ↑/↓ rows, PgUp/PgDn sections, Enter/Space toggle/cycle/open, ←/→ pages, Esc closes editor then window; `No settings available`/`No matching settings`. @T/term/painters/prefs.ts:1
- (P2) Settings option menus show 10 rows (multi-select 12; Space/Enter toggle, ←/→ and 1–9 reorder ordered lists), `No matches` while filtering. @T/term/widgets/prefs.ts:1
- (P2) Tabs step with ←/→/Tab/Shift+Tab (wrap, skip muted); button groups move focus likewise and run with Enter/Space. @T/term/widgets/tabs.ts:1
- (P2) Lists mark the selected item with a pointer, show `… N more` past `max`; single-line inputs scroll horizontally around the caret and turn pasted newlines into spaces. @T/term/painters/list.ts:1
- (P2) Toasts are one-row notices with `[ Undo ]`-style action; their lifetime belongs to the program. @T/term/painters/toast.ts:1
- (P2) Durations read `850ms`, `4.2s`, `1m 5s`, `2h 3m` or clock `0:04`, `2:03:00`; rates one decimal (none from 100). @T/term/painters/elapsed.ts:1
- (P3) Native Tern surfaces (TSP protocol): a terminal answering `hello` renders the same node tree natively; others use this renderer; an optimistic start that is not confirmed falls back. @T/host.ts:1
- (P3) A loop watchdog logs `ui.loop-blocked` on event-loop stalls so typed bursts are not mistaken for pastes. @T/host.ts:1

### Data painters used by tool cards

- (P1) `card` is a rounded box with head in the top edge and border in the status colour; collapsed with a preview keeps N rows then `… N more lines`; the generic `tool` has a head line (status, title, target, meta, badges, exit code) over its body. @T/term/painters/card.ts:22
- (P1) `section`s show `▸`/`▾` and run time, children indented two cells; a collapsed one shows its head only. @T/term/painters/section.ts:1
- (P1) `code`: highlighted source with optional line numbers (dim `…` where numbers jump, marked lines `*`), wrap under the gutter or cut. @T/term/painters/code.ts:1
- (P1) `diff`: gutter rows `-12│old` `+13│new`, context muted and highlighted, `…` between hunks, wrapping under the gutter; accepts unified or compact text. @T/term/painters/diff.ts:1
- (P2) `table`: header, rule, rows; lowest-priority columns hide first, then widest shrink (gap 2, min 3). @T/term/painters/table.ts:13
- (P2) `tree` uses `├─ └─ │` with `▾`/`▸` fold marks; `checklist` draws phased todos (`I. Name 1/3`, `☑` struck done, `☐` accent/error/warning/dim) in full, hud (`☑ 4/13`) and reminder forms. @T/term/painters/checklist.ts:1
- (P2) `kv` grid (key column at most 40%) or inline ` · `; `json` tree with inline containers up to 60 chars, previews to 100, `{…}` nesting, coloured by type, 10-item list windows. @T/term/painters/json.ts:31
- (P2) `progress` bar `████░░░░ 42% label` (track ≤24, indeterminate slider), `meter` bar/ring `○◔◑◕●`/`▰▱` with threshold colours. @T/term/painters/progress.ts:12
- (P2) `chart`: sparklines `▁…█` (bucket means), bar charts 3/5/8 rows with mark lines, heatmaps `░▒▓█`, scatter shows only summary. @T/term/painters/chart.ts:1
- (P2) `agent` rows: status spinner, name, `⟦type⟧`, badges, task, current tool or `3 req · 9.0s`, retry warning, indented children. @T/term/painters/agent.ts:1
- (P2) `button` draws `[label]` by variant (primary, danger, quiet, pressed, disabled); `badge`, `icon`, `kbd`, `web` (`▣ title`) and `doc` (Markdown with listed comments) are single-purpose. @T/term/painters/button.ts:1
- (P1) `editor`/`input` paint: word wrap with grapheme fallback, block/underline/bar caret, inverse selection, dim ghost text, right-aligned placeholder, windowed by maxLines. @T/term/painters/editor.ts:1
- (P1) `image` draws through kitty/iTerm2/SIXEL at natural size, only shrinking; otherwise the muted `alt` text in the same rows. @T/term/painters/image.ts:1

### Forms and dialogs

- (P2) Form field frame: bold label, muted description, details, preview, control, error, summary, hint, footer with gap rows. @C/ui/forms/field.tsx:30
- (P2) Text field: secrets show bullets, `A value is required.` on empty submit when rejected, errors cut to 100 cells on one line. @C/ui/forms/models.ts:14
- (P2) Select field: `Search: q` or `Type to search` line, fuzzy filter over label and description, `No matching items`/`No items`, confirm hint `Select`; with only a label it is a plain picker. @C/ui/forms/field.tsx:150
- (P2) A form walks focus across several fields and submits them together. @C/ui/forms/models.ts:180
- (P2) HTML ask form (`ask` with a form): one question at a time inside its fieldset group, others folded to answers, title `Ask · N of M answered`, `Other: ` free text, notes, `Submit` always sends what was entered (rule breaks are warnings), `Cancel`; wheel moves 3 rows. @C/ui/forms/html-form/model.ts:1
- (P2) Ask forms have an idle countdown (when a timeout is set) reset by any key or click; expiry sends what is filled. @C/ui/forms/html-form/countdown.ts:19
- (P3) `<booldeck>` swipe deck: right yes, left no, skip, up note, down back; tally then Enter sends booleans (skipped omitted). @C/ui/forms/html-form/swipe-model.ts:1
- (P2) Form pictures: inline SVG and `<img>` (http, data:, file:, relative path) drawn as terminal images, cards as character art. @C/ui/forms/html-form/media.ts:1
