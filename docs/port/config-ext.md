# Config and extensions

Everything that decides how omp behaves before and around a turn: the typed settings registry (global, project, overlay, runtime and env layers), secret obfuscation on the way to the model, and the capability system that collects context files, rules, skills, hooks, tools, commands, extensions and MCP servers from omp's own folders and from other tools' folders. Providers are ranked by priority and deduplicated by a per-kind key; `disabledExtensions` and settings filter the result. Extensions are in-process JS/TS modules with an event and UI API, and plugins and marketplaces are just more sources for the same capabilities. MCP servers are discovered the same way, hosted by a shared per-user daemon (or in process), and reach the model as `mcp__<server>_<tool>` tools. A port must get the settings layering and file formats, provider priority and dedupe, and the MCP config and tool naming right first, because every other area reads them.

A row of a setting is ticked when a test or a recorded run shows what the setting changes. That it is read from a file, listed and validated is not enough.

## Contracts

- Settings file `<agentDir>/config.yml` (default `~/.omp/agent`; profiles `~/.omp/profiles/<name>/agent`), project `.omp/config.yml`, `--config` overlays; nested YAML maps for dotted keys. Every key, type and default is a row below.
- Capability item: name/key, `level` user|project|native, `_source {provider, path}`; ids in `disabledExtensions` are `extension-module:<name>`, `context-file:<level>:<basename>`, `hook:<type>:<tool>:<name>` and the like.
- Secrets: placeholders are HMAC-derived and reversed on tool input and output; see the secrets rows.
- Extension factory: `default export (pi: ExtensionAPI) => void | Promise<void>`. Custom tool: `default export (api) => tool | tool[]`. Custom command: `{name, description, execute(args, ctx)}`.
- `package.json` `omp` (else `pi`): `extensions`, `tools`, `features`, plugin settings.
- `omp-plugins.lock.json`: `{plugins:{name:{version, enabled, enabledFeatures}}, settings:{}}`, mode 0600. `installed_plugins.json` version 2. `marketplace.json`: `{name, owner{name}, metadata?, plugins[{name, source, …}]}`.
- `mcp.json`: `{$schema?, mcpServers{name:{type,command,args,env,cwd,url,headers,enabled,timeout,auth,oauth,requestIdFormat,platforms,instructions}}, disabledServers[], enabledServers[]}`.
- MCP tool name: `mcp__<server>_<tool>` (64 chars max). Prompt command `/<server>:<prompt>`. Resource URL `mcp://<uri>`.
- Theme file: `{name, vars?, colors{…}, export?, terminal?, symbols?}`.

## Reuse

Blood packages (`blood/pkg`): `config`, `yaml`, `toml` (Codex config), `walk`, `watch`, `regex`, `md`, `semver`, `diff`, `jwt`, `http`, `jsonrpc`, `mcp`, `sql`/`bsqlite` (MCP result store), `crypto` (HMAC), `proto`, `tui`/`terminal`; `std`: `json`, `path`, `os`, `url`.

Sister port (`packages/`), a starting point only since it follows Hermes' formats and policies:
- `config/`: `yaml.blood`, `files.blood`, `dotenv.blood`, `edit.blood`, `home.blood`, `state_*.blood` (layered config, atomic writes).
- `mcp/`: `stdio.blood`, `remote.blood`, `rpc.blood`, `oauth.blood`, `login.blood`, `tokens.blood`, `names.blood`, `pool.blood`, `cache.blood`, `ask.blood`, `serve.blood`.
- `plugins/`: `manifest.blood`, `install.blood`, `discovery.blood`, `portable.blood`, `rpc.blood`, `bus.blood`, `turn_hooks.blood`, `settings.blood`.
- `skills/`: `index.blood`, `format.blood`, `context.blood`, `commands.blood`, `locks.blood`.
- `secrets/`: `scope.blood` (small; not obfuscation).

## Assets

Under `packages/coding-agent/src/` unless said otherwise.
- `discovery/builtin-rules/*.md`: 26 bundled rules.
- `config/mcp-schema.json`; together with the rules about 52 KB.
- `prompts/system/skill-notice.md` (593 B), `skillful-notice.md` (280 B), `ttsr-interrupt.md` (349 B), `ttsr-prose-notice.md` (477 B), `ttsr-tool-reminder.md` (714 B), `ttsr-warning.md` (392 B).
- `prompts/skills/autoload.md` (84 B), `user-invocation.md` (416 B); `prompts/agents/init.md` (1.3 KB).
- `extensibility/legacy-pi-available-skills.md`.
- `packages/tui/src/theme/data/`: `defaults.json` (300 KB), `symbols.json` (29 KB), `light.json` (2.9 KB), `dark.json`.
- Settings labels, descriptions and enum options in the `settings.ts` files.

## Rows

### Settings files, layers and the `config` command

- [x] EXT-001 (P1) Global settings are a YAML mapping at `<agentDir>/config.yml` (`config.yaml` read if the first is absent; writes go to `config.yml` when neither exists); agentDir defaults to `~/.omp/agent`. packages/coding-agent/src/config/settings.ts:3107
- [x] EXT-002 (P1) Effective value precedence, lowest first: default, global, project, session model preset (roles and thinking level only), `--config` overlay, runtime override; a setting with `env` lets the variable beat all layers, or only the default when marked fallback. packages/coding-agent/src/config/settings.ts:4862
- [x] EXT-003 (P1) Project layer merges every `level: project` item of the settings capability (native `.omp/config.yml`, `.omp/settings.json`, other tools' project settings); `modelRoles` from native `.omp/config.yml` wins over the rest. packages/coding-agent/src/config/settings.ts:3258
- [x] EXT-004 (P1) Nested mappings deep-merge; arrays replace wholesale unless the setting declares `merge: prepend` or `append`, then higher layers prepend/append; an empty higher array replaces. packages/coding-agent/src/config/settings.ts:4918
- [x] EXT-005 (P1) Keys are written nested (`lsp: {diagnosticsOnWrite: true}`) and addressed by dotted id; `null` counts as unset. packages/coding-agent/src/config/settings.ts:729
- [x] EXT-006 (P1) A YAML document that is empty or `null` loads as `{}`; a non-mapping root is invalid with `Settings YAML must contain a mapping at the document root`. packages/coding-agent/src/config/settings.ts:2815
- [x] EXT-007 (P1) An invalid config file is renamed to `<file>.broken-<ms>-<pid>-<uuid>` under a file lock and startup fails with `Settings config is invalid: <path> (moved to <backup>): <error>`; if the rename fails: `Settings config is invalid and could not be moved aside: <path>; refusing to overwrite it: <error>`. packages/coding-agent/src/config/settings.ts:3072
- [x] EXT-008 (P1) A value of the wrong type (or unknown enum value) on load is ignored in favour of the default with one warning `Settings: ignoring invalid value, using the default` (credential values redacted). packages/coding-agent/src/config/registry.ts:690
- [x] EXT-009 (P1) Settings with `validate` (e.g. `judgment.attemptTimeoutMs`, `toolInterceptor.rules`, `tools.restrictedFolders`) fail load and writes with their own message instead of falling back. packages/coding-agent/src/config/settings.ts:4901
- [x] EXT-010 (P1) Array settings with a closed vocabulary (status-line segments) warn once per unknown entry on load and reject writes with `Unknown <label>: <x>. Valid <label>s: …`. packages/coding-agent/src/config/registry.ts:724
- [x] EXT-011 (P1) A write saves after a 100 ms debounce: lock the file, re-read it, apply only the modified paths, preserve other keys, write atomically, skip if content is unchanged; failed saves stay pending and retry at the next flush. packages/coding-agent/src/config/settings.ts:4511
- [x] EXT-012 (P1) Writes preserve the user's YAML comments, indentation width and list indent style (document reconciliation, not re-serialisation). packages/coding-agent/src/config/yaml-reconcile.ts:1
- [x] EXT-013 (P1) `omp config` (default action `list`) prints `Settings:` grouped by `[tab]` (untabbed under `[internal]`) as `  id = value (type)`, credentials redacted; `--json` supported. packages/coding-agent/src/cli/config-cli.ts:95
- [x] EXT-014 (P1) `omp config get <key>` prints the effective value (credentials not redacted); `--json` prints `{key,value,type,description}`; unknown key: `Unknown setting: <key>`; missing key: `Usage: omp config get <key>`. packages/coding-agent/src/cli/config-cli.ts:200
- [x] EXT-015 (P1) `omp config set <key> <value…>` parses by type (booleans true/false/yes/no/on/off/1/0; arrays and records JSON; strings bare or JSON-quoted), errors `Invalid boolean value: … Use true/false, yes/no, on/off, or 1/0`, `Invalid number: …`, `Invalid array JSON: …`, `Invalid value: … Valid values: …`. packages/coding-agent/src/config/registry.ts:625
- [x] EXT-016 (P1) After `set`, when an env var or higher layer still decides the value, a warning names it (`$VAR overrides this value; unset it for the saved value to apply.`); JSON adds `overriddenBy` or `fallbackEnv`. packages/coding-agent/src/cli/config-cli.ts:236
- [x] EXT-017 (P2) `omp config reset <key>` removes the key (never writes the default) and prints `Reset <key> to <value>`, redacting credentials (`{key,redacted:true}`). packages/coding-agent/src/cli/config-cli.ts:236
- [x] EXT-018 (P2) `omp config path` prints the agent directory. packages/coding-agent/src/cli/config-cli.ts:122
- [x] EXT-019 (P2) `omp config list --scope global|project` prints only keys that layer sets, as written (scoped entries unresolved); `--scope` with another action: `--scope applies to `config list` only`. packages/coding-agent/src/cli/config-cli.ts:184
- [x] EXT-020 (P2) `--config <file>` (repeatable) and `PI_CONFIG_FILES` (path-delimiter list, applied first) add YAML overlays, relative to cwd with `~` expanded; errors `Config overlay not found: …`, `Failed to read config overlay …`, `Failed to parse config overlay …`, `Config overlay must be a YAML mapping: …`; an overlay never silently falls back. packages/coding-agent/src/config/config-overlays.ts:15
- [x] EXT-021 (P2) An overlay that is the global config file itself stays writable: saves refresh the overlay layer too. packages/coding-agent/src/config/settings.ts:3310
- [x] EXT-022 (P2) `PI_CONFIG_DIR` renames the config root (default `.omp` under home); `PI_CODING_AGENT_DIR` relocates the agent dir. packages/utils/src/dirs.ts:131
- [x] EXT-023 (P2) `OMP_PROFILE`/`PI_PROFILE` select `~/.omp/profiles/<name>/agent`; an empty `OMP_PROFILE` selects the default; invalid name: `Invalid OMP profile "<x>". Profile names must match …`. packages/utils/src/dirs.ts:73
- [x] EXT-024 (P2) Untrusted project (`OMP_UNTRUSTED_PROJECT=1`, inherited by children): no project settings, prompts, extensions, tools or servers are read, and relative user-config paths resolve against the agent dir. packages/utils/src/project-trust.ts:1
- [x] EXT-025 (P2) A project settings entry that is a scalar where a whole group exists (e.g. `tui: "x"`) is dropped with `Settings: ignoring project setting that would shadow a settings group`. packages/coding-agent/src/config/settings.ts:447
- [x] EXT-026 (P2) `enabledModels`, `disabledProviders` and object rule lists accept `{path|paths|pathPrefix|pathPrefixes, values|items|<key>}` entries applying only when cwd is under a prefix (`~` expanded); object lists holding only scoped entries add to the built-in default, any unscoped entry replaces it. packages/coding-agent/src/config/settings.ts:667
- [x] EXT-027 (P2) Project `modelRoles` with a cleared (`null`) role fall back to the global role. packages/coding-agent/src/config/settings.ts:331
- [x] EXT-028 (P2) Settings marked operator-only (restricted: `auth.unpausedProviders`, `lsp.workspaceDiagnostics`, LSP sources, model grants) ignore the project layer. packages/coding-agent/src/config/settings.ts:1063
- [x] EXT-029 (P2) Protocol hosts: settings marked `protocolDefault` start from their default in RPC/ACP unless the caller, project, overlay or global config set them. packages/coding-agent/src/config/registry.ts:120
- [x] EXT-030 (P2) Interactive mode watches config files (200 ms debounce, 500 ms stat poll) and reloads keeping the last good values: invalid edits log `keeping last good …` and never quarantine. packages/coding-agent/src/config/settings.ts:1667
- [x] EXT-031 (P2) A pending write is dropped with `Settings: skipped stale change after external config edit` when the same key was changed on disk since it was made. packages/coding-agent/src/config/settings.ts:295
- [x] EXT-032 (P2) A dangling or multi-hop symlinked config.yml is written through to its final target (max 40 hops, `ELOOP`/`ENOTDIR` errors), never replaced by a regular file. packages/coding-agent/src/config/settings.ts:2857
- [x] EXT-033 (P2) Model role writes can target global or project `.omp/config.yml` per `modelRoleStorage`; project writes merge only the changed roles. packages/coding-agent/src/config/settings.ts:4786
- [ ] EXT-034 (P2) Changing cwd (`/move`, worktree) re-reads the project layer and fires change listeners for values that differ. packages/coding-agent/src/config/settings.ts:2035
- [x] EXT-035 (P2) With no config.yml, legacy `<agentDir>/settings.json` (JSONC) and the `agent.db` settings table are migrated into config.yml, settings.json renamed `.bak`, db rows cleared. packages/coding-agent/src/config/settings.ts:3351
- [ ] EXT-036 (P3) `omp config init-xdg` moves config into XDG directories; XDG_DATA_HOME/STATE/CACHE are honoured on Linux only after that migration. packages/coding-agent/src/cli/config-cli.ts:125

### Settings migrations (applied per layer on every load)

- [x] EXT-037 (P2) `queueMode`→`steeringMode`; `doubleEscapeAction: branch`→`rewind`; flat string `theme`→`theme.dark`/`theme.light` by luminance (`light`/`dark` dropped). packages/coding-agent/src/config/settings.ts:3419
- [x] EXT-038 (P2) `collapseChangelog` / `startup.changelogMode` → nested `startup.changelogMode` (true=summary, false=expanded); `lastChangelogVersion` moves to a marker file in the agent dir. packages/coding-agent/src/config/settings.ts:3430
- [x] EXT-039 (P2) Removed keys are deleted: `encourageEdits`, `provider.appendOnlyContext`, `readHashLines`, `task.simple`, `providers.parallelFetch`, `images.autoResize`, `inspect_image.*` (timeout → `images.questionTimeoutMs`), `tools.discoveryMode`, `tools.essentialOverride`, `mcp.discoveryMode`, `mcp.discoveryDefaultServers`, `fastModeScope`, `hindsight.mentalModelRefreshIntervalMs`. packages/coding-agent/src/config/settings.ts:3465
- [x] EXT-040 (P2) Booleans→enums: `task.eager`, `todo.eager` (always/default), `inlineToolDescriptors`, `find.enabled` (on/off), `spelling.autocomplete` (auto/off), `snapcompact.systemPrompt` (all/none), `secrets.enabled` (on/off), per-agent prewalk/advisor records (on/off). packages/coding-agent/src/config/settings.ts:527
- [x] EXT-041 (P2) `task.isolation.mode` → `task.isolation.enabled` + `isolation.backend` (worktree→rcopy, fuse-overlay→overlayfs, fuse-projfs→projfs). packages/coding-agent/src/config/settings.ts:3560
- [x] EXT-042 (P2) `compaction.strategy`/`remoteEnabled` → `compaction.methodOrder` (context-full→remote,soft; handoff; shake and shake-summary; snapcompact; off→empty). packages/coding-agent/src/config/settings.ts:3650
- [x] EXT-043 (P2) `serviceTier`, `serviceTierSubagent`, `serviceTierAdvisor` → `tier.openai|anthropic|google|subagent|advisor` (`openai-only`, `claude-only` → priority). packages/coding-agent/src/config/settings.ts:3960
- [x] EXT-044 (P2) Old provider selectors (`providers.webSearch*`, `providers.image*`, `providers.tts`, `tts.localModel`, `stt.modelName`, judgment/auto-thinking/unexpected-stop/tiny/memory model keys) become `modelRoles` entries and `retry.fallbackChains`, then are removed. packages/coding-agent/src/config/settings.ts:4150
- [x] EXT-045 (P2) `search.*` → `grep.*`; `edit.mode: atom|vim` → `hashline` (also in `edit.modelVariants`); status-line segment `plan_mode` → `mode`; `display.hideToolActivity` → `display.toolActivity`; `display.showTokenUsage/showTurnTime` → `display.usage.items`; `features.unexpectedStopDetection` bool → smart/none. packages/coding-agent/src/config/settings.ts:3480
- [x] EXT-046 (P3) `memories.enabled` → `memory.backend` local/off; `mnemosyne` → `mnemopi`; `hindsight.dynamicBankId`/`agentName` → `scoping`/`bankId`. packages/coding-agent/src/config/settings.ts:3900
- [x] EXT-047 (P3) Four `power.*` booleans → `power.sleepPrevention` (highest matching level); `codexResets`/`claudeResets.autoRedeem` → `autoRedeem5h` and `autoRedeemWeekly`; `dev.autoqa.consent`→`dev.autoqaConsent`; `todo.reminders.max`→`todo.remindersMax`; `providers.stencilDeltaTunnel`→`providers.deltaTunnel`; `exa.enabled`+`enableSearch` merged. packages/coding-agent/src/config/settings.ts:3940
- [x] EXT-048 (P3) Retired tiny title models and local speech models/voices (Kokoro→Phonon, Parakeet→Fluid) are rewritten to successors. packages/coding-agent/src/config/settings.ts:480

### Settings keys: models and auth

- [x] EXT-049 (P1) `enabledModels` (array; default []; path-scoped): non-empty list restricts which models are offered and cycled; entries may be scoped to directory prefixes. packages/coding-agent/src/config/model-settings.ts:168
- [x] EXT-050 (P1) `disabledProviders` (array; default []; path-scoped): provider ids removed from model and capability discovery; entries may be scoped to directory prefixes. packages/coding-agent/src/config/model-settings.ts:175
- [x] EXT-051 (P1) `modelRoleStorage` (enum {"global", "project", "session"}; default "global"): Where model role edits apply and whether preset switches change the startup preset. packages/coding-agent/src/config/model-settings.ts:182
- [x] EXT-052 (P1) `modelRoles` (record; default {}): map of role name (default, smol, slow, …) to model selector string. packages/coding-agent/src/config/model-settings.ts:212
- [x] EXT-053 (P1) `cycleOrder` (array; default ["smol", "default", "slow"]): role names visited by the model-cycle key, in order. packages/coding-agent/src/config/model-settings.ts:241
- [x] EXT-054 (P2) `auth.encrypt` (boolean; default unset; env OMP_AUTH_ENCRYPT (overrides all layers)): Force sealing new credentials in this machine's agent.db under a master key kept in the OS credential vault on or off. Unset, a store keeps its mode: encrypted stays encrypted, plaintext stays plaintext, and a fresh store encrypts when the vault answers without prompting (never on headless hosts). Like the broker connection, read by `@oh-my-pi/pi-ai/auth-broker/discover` from env + global … (full rule at the cited line). packages/coding-agent/src/config/model-settings.ts:98
- [x] EXT-055 (P2) `auth.accountPolicies` (array; default []): per-account policy objects consulted by credential selection. packages/coding-agent/src/config/model-settings.ts:105
- [x] EXT-056 (P2) `auth.unpausedProviders` (array; default []): Turn providers we paused back on: login, token refresh and stored credentials work again. Each pause names the account risk you accept. Project settings cannot set this. packages/coding-agent/src/config/model-settings.ts:121
- [x] EXT-057 (P2) `usage.refreshInterval` (enum {"30s", "1m", "5m", "off"}; default "5m"): How often omp polls provider usage endpoints for the status-line quota and account ranking. Off: no background polls; usage comes from response headers, /usage and resets. An auth broker polls on its own schedule. packages/coding-agent/src/config/model-settings.ts:141
- [x] EXT-058 (P2) `judgment.attemptTimeoutMs` (number; default 3_000): Total provider budget for one native judge candidate, including setup and retries. packages/coding-agent/src/config/model-settings.ts:215
- [x] EXT-059 (P2) `modelPresets` (record; default {}): Named model presets; no settings-panel UI — managed by `/modelpreset` and the model hub. packages/coding-agent/src/config/model-settings.ts:228
- [x] EXT-060 (P2) `modelPreset` (string; default unset): The configured preset new sessions start on. packages/coding-agent/src/config/model-settings.ts:235
- [x] EXT-061 (P2) `modelTags` (record; default {}): map of tag name to tag metadata used to label models. packages/coding-agent/src/config/model-settings.ts:237
- [x] EXT-062 (P2) `modelProviderOrder` (array; default []): provider ids in preference order when a bare model id matches several providers. packages/coding-agent/src/config/model-settings.ts:239
- [x] EXT-063 (P3) `auth.broker.url` (string; default unset; env OMP_AUTH_BROKER_URL (overrides all layers)): URL of a remote auth broker that holds credentials; unset keeps local storage. packages/coding-agent/src/config/model-settings.ts:62
- [x] EXT-064 (P3) `auth.broker.token` (string; default unset; env OMP_AUTH_BROKER_TOKEN (overrides all layers); credential, redacted): bearer token sent to the auth broker. packages/coding-agent/src/config/model-settings.ts:69
- [ ] EXT-065 (P3) `auth.broker.extensions` (boolean; default false): Allow `omp auth-broker` (`serve`, `login`, `list`) to discover and execute installed extensions. packages/coding-agent/src/config/model-settings.ts:78
- [ ] EXT-066 (P3) `auth.gateway.extensions` (boolean; default false): Allow `omp auth-gateway serve` to discover and execute installed extensions. packages/coding-agent/src/config/model-settings.ts:85

### Settings keys: appearance, input, startup

- [ ] EXT-067 (P1) `setupVersion` (number; default 0): version of the first-run setup last completed; a lower value re-runs newer setup steps. packages/coding-agent/src/modes/settings.ts:34 — built and tested in config, nothing calls it yet.
- [x] EXT-068 (P1) `autoResume` (boolean; default false): Automatically resume the most recent session in the current directory. If its model cannot be restored and model fallback is disabled, interactive startup warns and starts a new session without the saved history. packages/coding-agent/src/modes/settings.ts:36
- [x] EXT-069 (P1) `git.enabled` (boolean; default true): Show git branch, status, and PR information in the TUI and watch repository metadata. packages/coding-agent/src/modes/settings.ts:49
- [x] EXT-070 (P1) `theme.dark` (string; default "titanium"): Theme used when the terminal has a dark background. packages/coding-agent/src/modes/settings.ts:80
- [x] EXT-071 (P1) `theme.light` (string; default "light"): Theme used when the terminal has a light background. packages/coding-agent/src/modes/settings.ts:95
- [x] EXT-072 (P1) `symbolPreset` (enum {"unicode", "nerd", "ascii"}; default "unicode"): Glyph set for icons and symbols (Unicode, Nerd Font, or ASCII). packages/coding-agent/src/modes/settings.ts:110
- [x] EXT-073 (P1) `colorBlindMode` (boolean; default false): Use blue instead of green for diff additions. packages/coding-agent/src/modes/settings.ts:134
- [x] EXT-074 (P1) `statusLine.preset` (enum {"default", "minimal", "compact", "full", "nerd", "ascii", "custom"}; default "default"): Pre-built status line configurations. packages/coding-agent/src/modes/settings.ts:238
- [x] EXT-075 (P1) `statusLine.separator` (enum { "powerline", "powerline-thin", "slash", "pipe", "block", "none", "ascii", }; default "powerline-thin"): Style of separators between segments. Plain layouts (bottom bar, rule chip) draw the powerline styles as a dot. packages/coding-agent/src/modes/settings.ts:260
- [ ] EXT-076 (P1) `statusLine.showHookStatus` (boolean; default true): Display hook status messages below the status line. packages/coding-agent/src/modes/settings.ts:352
- [x] EXT-077 (P1) `terminal.showImages` (boolean; default true): Render images inline in the terminal. packages/coding-agent/src/modes/settings.ts:385
- [x] EXT-078 (P1) `doubleEscapeAction` (enum {"rewind", "tree", "none"}; default "rewind"): what a double Esc on an empty composer does. packages/coding-agent/src/modes/settings.ts:1438
- [x] EXT-079 (P1) `input.confirmExit` (enum {"off", "double", "confirm"}; default "off"): what Ctrl+D on an empty editor does before quitting (quit / press twice / ask). packages/coding-agent/src/modes/settings.ts:1466
- [x] EXT-080 (P1) `composer.predictions` (boolean; default true): after a completed turn ask the model for the next user message and show it as ghost text; Tab or Right inserts without sending; one extra billed request per turn. packages/coding-agent/src/modes/settings.ts:1637
- [x] EXT-081 (P1) `startup.quiet` (boolean; default false): Skip welcome screen and startup status messages. packages/coding-agent/src/modes/settings.ts:1771
- [x] EXT-082 (P1) `startup.setupWizard` (boolean; default true): Show newly added onboarding steps once per setup version. packages/coding-agent/src/modes/settings.ts:1810
- [ ] EXT-083 (P1) `startup.checkUpdate` (boolean; default true): Check for omp updates on startup. packages/coding-agent/src/modes/settings.ts:1822
- [x] EXT-084 (P1) `magicKeywords.enabled` (boolean; default true): Enable hidden notices for standalone ${MAGIC_KEYWORDS.map(keyword => keyword.word).join(", ")} keywords. packages/coding-agent/src/modes/settings.ts:1917
- [ ] EXT-085 (P2) `git.childRepoDiscovery` (boolean; default true): Outside a repository, scan direct child directories and adopt a single child checkout for the status line, git/PR lookup, and prompt context. packages/coding-agent/src/modes/settings.ts:62
- [x] EXT-086 (P2) `composer.shape` (string; default "band"): Visual layout of the input editor and status line. packages/coding-agent/src/modes/settings.ts:159
- [ ] EXT-087 (P2) `composer.tokenRate` (boolean; default false): Show a live generation tok/s readout: on the working row next to the session title, or in the native composer bar right after the thinking level, where the last reading stays between turns. Estimated from streamed deltas and corrected by the provider's billed output count as each message completes. packages/coding-agent/src/modes/settings.ts:173
- [ ] EXT-088 (P2) `composer.providerIcon` (boolean; default false): In the native composer bar, lead the model name with the provider's icon: the one set in the /model hub (`providerIcons` in models.yml), else Tern's logo for it. packages/coding-agent/src/modes/settings.ts:186
- [ ] EXT-089 (P2) `composer.bar` (array; default [...DEFAULT_COMPOSER_BAR]): What the native composer bar (Tern's) shows beside the model, effort and Send. The folder, branch and pull request keep their place before the rest and the cost its place after them; the rest show left to right in this order, and when the bar is too narrow, the last ones go first. packages/coding-agent/src/modes/settings.ts:199
- [x] EXT-090 (P2) `statusLine.contextLine` (enum {"off", "percentage", "annotated", "embedded"}; default "embedded"): How the line between the left and right segments reflects context usage (box composer only). packages/coding-agent/src/modes/settings.ts:283
- [x] EXT-091 (P2) `statusLine.sessionAccent` (boolean; default true): Use the session name color for the editor border and status line gap. packages/coding-agent/src/modes/settings.ts:314
- [x] EXT-092 (P2) `statusLine.transparent` (boolean; default false): Use the terminal's default background for the status line instead of the theme's `statusLineBg`. Powerline end caps are dropped because they need a contrasting fill to bridge into the surrounding terminal. packages/coding-agent/src/modes/settings.ts:326
- [x] EXT-093 (P2) `statusLine.compactThinkingLevel` (boolean; default true): Show the thinking level as a single icon on the model name instead of a separate ` · <level>` suffix; in Tern's composer, as the model chip's icon instead of a separate chip (click the icon to cycle it). packages/coding-agent/src/modes/settings.ts:339
- [x] EXT-094 (P2) `statusLine.leftSegments` (array; default ["vim","model","mode","path","git","pr"]): left segments of the `custom` status-line preset; unknown ids are rejected on write and only warned on load. packages/coding-agent/src/modes/settings.ts:364
- [x] EXT-095 (P2) `statusLine.rightSegments` (array; default ["session_name","token_total","cost","context_pct"]): right segments of the `custom` status-line preset; unknown ids are rejected on write and only warned on load. packages/coding-agent/src/modes/settings.ts:371
- [x] EXT-096 (P2) `statusLine.segmentOptions` (record; default {}): per-segment option objects for the status line. packages/coding-agent/src/modes/settings.ts:378
- [ ] EXT-097 (P2) `images.evictionStep` (number; default 25): When a conversation holds more images, image bytes or decoded audio than the provider accepts, drop the oldest ones in steps of this percent of the limit. Larger steps drop more at once but rewrite the cached prompt less often; 0 drops exactly what is over, which breaks the prompt cache on every new image or recording past the limit. packages/coding-agent/src/modes/settings.ts:398
- [x] EXT-098 (P2) `images.noAutoResize` (boolean; default false): Stop resizing large images to 1568px max for model compatibility: attached and @file images keep their original size, which a provider may reject. Images from extension before_agent_start payloads and custom messages stay capped either way. Images that extension context hooks add are not resized, except WebP a model cannot decode, which is re-encoded at full size when on. packages/coding-agent/src/modes/settings.ts:421
- [x] EXT-099 (P2) `images.blockImages` (boolean; default false): Prevent images from being sent to LLM providers. packages/coding-agent/src/modes/settings.ts:434
- [x] EXT-100 (P2) `tui.maxInlineImageColumns` (number; default 100): The width limit for transcript images, in columns. packages/coding-agent/src/modes/settings.ts:447
- [x] EXT-101 (P2) `tui.maxInlineImageRows` (number; default 20): The height limit for transcript images, in rows. packages/coding-agent/src/modes/settings.ts:455
- [x] EXT-102 (P2) `tui.maxInlineImages` (number; default 8): live inline-image graphics kept; older ones become a text placeholder, 0 = no limit, iTerm2 protocol keeps all. packages/coding-agent/src/modes/settings.ts:464
- [ ] EXT-103 (P2) `tui.resizeScrollback` (enum {"append", "rebuild", "preserve"}; default "rebuild"): How a settled terminal resize refreshes transcript rows retained in terminal scrollback. packages/coding-agent/src/modes/settings.ts:472
- [ ] EXT-104 (P2) `tui.screen` (enum {"inline", "fullscreen"}; default "inline"): Draw below the shell prompt; settled output goes into terminal scrollback. packages/coding-agent/src/modes/settings.ts:503
- [ ] EXT-105 (P2) `tui.copyOnSelect` (boolean; default true): Copy a fullscreen text selection on release (default true). packages/coding-agent/src/modes/settings.ts:532
- [ ] EXT-106 (P2) `tui.wheelLines` (number; default 0): Fullscreen wheel rows per report; zero follows gesture velocity. packages/coding-agent/src/modes/settings.ts:544
- [ ] EXT-107 (P2) `tui.fullscreenMouse` (boolean; default true): Use the mouse for transcript selection, scrollbar and wheel. Off leaves selection to the terminal; use keyboard scrolling instead. packages/coding-agent/src/modes/settings.ts:556
- [ ] EXT-108 (P2) `tui.exitTranscript` (boolean; default true): Write the transcript to the normal screen on exit. Off restores the original screen without appending it. packages/coding-agent/src/modes/settings.ts:569
- [ ] EXT-109 (P2) `tui.scrollbar` (boolean; default true): Show the fullscreen scrollbar when there is overflow (default true). packages/coding-agent/src/modes/settings.ts:582
- [x] EXT-110 (P2) `terminal.showProgress` (boolean; default false): Emit OSC 9;4 indeterminate progress while the agent or context maintenance is running (always on in Tern). packages/coding-agent/src/modes/settings.ts:594
- [x] EXT-111 (P2) `terminal.programStatus` (boolean; default true): Report over OSC 7501 whether the agent is working and on what, waiting on you, done, or failed, and which background jobs run, for terminal tab indicators and agent inboxes. packages/coding-agent/src/modes/settings.ts:607
- [x] EXT-112 (P2) `tui.textSizing` (boolean; default false): Render Markdown H1 headings at 2x scale using Kitty's OSC 66 text-sizing protocol. Only takes effect on Kitty terminals; ignored everywhere else. Off by default. packages/coding-agent/src/modes/settings.ts:620
- [ ] EXT-113 (P2) `tui.colorfulMarkdown` (boolean; default true): Color headings by level, bold and italic text, inline code, and table headers from the theme's ANSI palette. Off uses one heading color and plain bold/italic. packages/coding-agent/src/modes/settings.ts:633
- [x] EXT-114 (P2) `tui.renderMermaid` (boolean; default true): Render Mermaid fenced code blocks as ASCII diagrams. packages/coding-agent/src/modes/settings.ts:646
- [ ] EXT-115 (P2) `tui.codeFrame` (boolean; default false): Draw code blocks between a dashed hairline carrying the language and a bare one, instead of literal ``` rows (indented blocks included). Selecting the code rows copies the same text; selecting the whole block copies the hairlines, not ``` fences. Plain terminal only; the native view ignores it. packages/coding-agent/src/modes/settings.ts:658
- [x] EXT-116 (P2) `tui.renderSvg` (boolean; default true): Invite the agent to draw diagrams and charts as SVG, rendered inline as images on terminals that show graphics. packages/coding-agent/src/modes/settings.ts:671
- [x] EXT-117 (P2) `tui.renderEmbeds` (boolean; default true): Invite the agent to show pictures with <img> and web pages with <iframe>, loading them (remote addresses included) to draw inline on terminals that show graphics. packages/coding-agent/src/modes/settings.ts:684
- [x] EXT-118 (P2) `tui.autoGraph` (enum {"auto", "smart", "always", "off"}; default "auto"): Draw a chart under numeric tables in the agent's answers, in your theme's colors, on terminals that show graphics. packages/coding-agent/src/modes/settings.ts:697
- [x] EXT-119 (P2) `tui.reactions` (boolean; default true): Invite the agent to react to your message with an emoji badge on its bubble. packages/coding-agent/src/modes/settings.ts:730
- [ ] EXT-120 (P2) `tui.codexResetFireworks` (boolean; default false): play fireworks when a Codex usage window resets. packages/coding-agent/src/modes/settings.ts:742
- [x] EXT-121 (P2) `tui.titleState` (boolean; default true): Show the agent run state in the terminal title's separator — an animated spinner while working (a static ':' under WSL and VS Code), '>' when it's your turn, '!' when the agent is waiting on you. Left out in terminals that show the run state themselves over OSC 7501. packages/coding-agent/src/modes/settings.ts:756
- [x] EXT-122 (P2) `tui.titlePrefix` (string; default ""): Text put before omp's terminal title (e.g. an emoji per profile, '🔵 π > project'); empty for none. An extension's own title is shown as is. packages/coding-agent/src/modes/settings.ts:769
- [x] EXT-123 (P2) `tui.titleSpinner` (enum {"braille", "centered", "pulse", "dots", "line"}; default "centered"): Glyph set for the working-state spinner in the terminal title — centered braille sweep, classic braille sweep, filling moon, single-dot cycle, or ASCII-safe line. packages/coding-agent/src/modes/settings.ts:782
- [x] EXT-124 (P2) `tui.spinnerInterval` (number; default unset; env PI_SPINNER_INTERVAL (overrides all layers)): Milliseconds between frames of every spinner, the terminal title included; 0 shows static glyphs. Unset follows Motion. packages/coding-agent/src/modes/settings.ts:807
- [x] EXT-125 (P2) `tui.maxFps` (number; default 30; env PI_MAX_FPS (overrides all layers)): Ceiling on how often the TUI repaints, streaming text included. Keystroke echo keeps 30 fps, so the pane you type in stays responsive. packages/coding-agent/src/modes/settings.ts:832
- [ ] EXT-126 (P2) `tui.showLinkUrl` (boolean; default true): Show the target URL in parentheses after named markdown links; off only hides it where terminal hyperlinks make the label clickable. packages/coding-agent/src/modes/settings.ts:856
- [ ] EXT-127 (P2) `tui.hyperlinks` (enum {"off", "auto", "always"}; default "auto"): Wrap paths and URLs in OSC 8 hyperlinks for terminal-native click-to-open (auto: detect support; off: never; always: unconditional). packages/coding-agent/src/modes/settings.ts:869
- [ ] EXT-128 (P2) `tui.mouse` (boolean; default false): mouse click-to-focus in the TUI. packages/coding-agent/src/modes/settings.ts:883
- [ ] EXT-129 (P2) `tui.tight` (boolean; default false): Remove the standard one-cell horizontal inset from terminal output; message bubbles and tool frames keep their padding. packages/coding-agent/src/modes/settings.ts:899
- [ ] EXT-130 (P2) `display.shimmer` (enum {"classic", "kitt", "disabled"}; default "classic"): Animation style for working/loading messages; off under reduced or no Motion. packages/coding-agent/src/modes/settings.ts:914
- [ ] EXT-131 (P2) `tui.motion` (enum {"full", "reduced", "none"}; default "full"; env PI_MOTION (overrides all layers)): One switch over spinners, shimmer, decorative blink/fade, and the setup and startup splash. Streaming text is unaffected (see Max Frames Per Second). A spinner interval you set still wins. packages/coding-agent/src/modes/settings.ts:932
- [ ] EXT-132 (P2) `display.pinnedAgents` (enum {"off", "collapsed", "full"}; default "collapsed"): Pinned live-agent jump list above the editor (off hides it; collapsed shows a few rows with an expander; full lists all). packages/coding-agent/src/modes/settings.ts:974
- [ ] EXT-133 (P2) `display.subagentLivePreview` (boolean; default false): Show each pinned subagent's current (or most recent) tool call beneath its row. packages/coding-agent/src/modes/settings.ts:993
- [x] EXT-134 (P2) `display.smoothStreaming` (boolean; default true): Reveal assistant text and streamed tool input smoothly while chunks arrive (Tern types assistant text out itself). packages/coding-agent/src/modes/settings.ts:1005
- [x] EXT-135 (P2) `display.toolActivity` (enum {"detailed", "concise", "hidden"}; default "detailed"): How model-initiated tool calls show in the transcript (concise draws one status row per call; the tool-output toggle opens the full card). packages/coding-agent/src/modes/settings.ts:1021
- [x] EXT-136 (P2) `display.usage.enabled` (boolean; default true): Show usage under assistant replies; Usage Items picks what they hold. packages/coding-agent/src/modes/settings.ts:1047
- [x] EXT-137 (P2) `display.usage.items` (array; default ["turn.time", "turn.tokens", "turn.cost"]): Turn items draw one line under the answer that ends a turn; request items draw a row under each request. packages/coding-agent/src/modes/settings.ts:1059
- [ ] EXT-138 (P2) `display.stepSummaries` (boolean; default false): Caption each tool-calling step in plain English above its usage row; a step of reads folded into a read group has no row of its own and stays uncaptioned. Each caption sends a small request to the tiny role's model, which may be another provider unless models.offline is on. The request carries the step's text and its tool calls and results, but not your request or the model's thinking. packages/coding-agent/src/modes/settings.ts:1093
- [ ] EXT-139 (P2) `display.cacheMissMarker` (boolean; default false): Show a divider after an assistant turn whose request lost (missed) the prompt cache. packages/coding-agent/src/modes/settings.ts:1107
- [ ] EXT-140 (P2) `display.requestStatusDelaySeconds` (number; default 60): Seconds a reply may show no progress before a line under it explains what its provider request is doing (waiting, retrying, or receiving no data). packages/coding-agent/src/modes/settings.ts:1119
- [ ] EXT-141 (P2) `display.shellVisualization` (boolean; default true): Show bash commands as an interactive execution visualization instead of plain shell commands. packages/coding-agent/src/modes/settings.ts:1139
- [x] EXT-142 (P2) `display.advisorCollapsedLines` (number; default 0): Maximum note lines a collapsed advisor card shows below its header (0 keeps the full preview; expand with the tool-output toggle). packages/coding-agent/src/modes/settings.ts:1151
- [ ] EXT-143 (P2) `display.collapseCompacted` (boolean; default true): Collapse pre-compaction history behind the summary divider on the live transcript; disable to keep the full transcript inline with dividers at each compaction point. packages/coding-agent/src/modes/settings.ts:1171
- [ ] EXT-144 (P2) `showHardwareCursor` (boolean; default true): Show terminal cursor for IME support. packages/coding-agent/src/modes/settings.ts:1184
- [ ] EXT-145 (P2) `tui.imeSafeCursor` (boolean; default false): Move the prompt's bottom border to a separate row so macOS IME preedit cannot displace it. Requires Show Hardware Cursor. packages/coding-agent/src/modes/settings.ts:1196
- [x] EXT-146 (P2) `steeringMode` (enum {"all", "one-at-a-time"}; default "one-at-a-time"): How to process queued messages while agent is working. packages/coding-agent/src/modes/settings.ts:1215
- [x] EXT-147 (P2) `followUpMode` (enum {"all", "one-at-a-time"}; default "one-at-a-time"): How to drain follow-up messages after a turn completes. packages/coding-agent/src/modes/settings.ts:1228
- [x] EXT-148 (P2) `interruptMode` (enum {"immediate", "wait"}; default "immediate"): When steering messages interrupt tool execution. packages/coding-agent/src/modes/settings.ts:1241
- [x] EXT-149 (P2) `btw.inject` (boolean; default true): When /btw gets an actionable request, correction, or preference for the main session, offer a drafted steer in <inject> tags to send with a click or Alt+I (app.btw.inject). packages/coding-agent/src/modes/settings.ts:1254
- [ ] EXT-150 (P2) `btw.ternActions` (boolean; default true): In Tern, let /btw and aside answers open new blocks, tabs, sessions and files when you ask. They never launch a command in them, or type into, move or close blocks. packages/coding-agent/src/modes/settings.ts:1267
- [x] EXT-151 (P2) `steeringTarget` (enum {"steer", "aside"}; default "steer"): What Enter does while the agent works: steer sends the message to the agent; aside answers it right away in the agent's voice, from one side conversation per run, and steers the agent only with requests it must act on (press Enter twice quickly to send straight to the agent). packages/coding-agent/src/modes/settings.ts:1280
- [x] EXT-152 (P2) `tui.vimMode` (boolean; default false): modal (vim) prompt editing. packages/coding-agent/src/modes/settings.ts:1294
- [ ] EXT-153 (P2) `tui.vimModeDisplay` (enum {"text", "icon", "none"}; default "text"): How the current Vim mode appears in the status line. packages/coding-agent/src/modes/settings.ts:1309
- [ ] EXT-154 (P2) `tui.vimShowCommand` (boolean; default true): Show the command being typed in the status line, like Vim's showcmd: 15d before its last d. Shows even when the mode indicator is hidden. packages/coding-agent/src/modes/settings.ts:1332
- [ ] EXT-155 (P2) `tui.vimYankToClipboard` (boolean; default false): vim yanks also go to the system clipboard. packages/coding-agent/src/modes/settings.ts:1346
- [ ] EXT-156 (P2) `tui.vimStartMode` (enum {"insert", "normal"}; default "insert"): Mode each new prompt starts in: at startup, after each message you send, and in dialog text boxes. packages/coding-agent/src/modes/settings.ts:1360
- [x] EXT-157 (P2) `loop.mode` (enum {"prompt", "compact", "reset"}; default "prompt"): What happens between /loop iterations before re-submitting the prompt. packages/coding-agent/src/modes/settings.ts:1378
- [x] EXT-158 (P2) `loop.conditionTimeoutMs` (number; default 30_000): Max wait for a `/loop --while` / `--until` condition command before treating it as broken and stopping the loop. Set to 0 to wait indefinitely. packages/coding-agent/src/modes/settings.ts:1404
- [ ] EXT-159 (P2) `composer.recallClearedDrafts` (boolean; default true): drafts cleared with Ctrl+C stay reachable in local up/down history until exit. packages/coding-agent/src/modes/settings.ts:1424
- [x] EXT-160 (P2) `input.bareExitOnEmptySession` (boolean; default true): Submitting exactly `exit`, `quit`, or `q` (any case) before the first message quits instead of prompting the model. packages/coding-agent/src/modes/settings.ts:1453
- [x] EXT-161 (P2) `input.confirmClear` (enum {"off", "double", "confirm"}; default "off"): what Ctrl+C on a non-empty prompt does before clearing (clear / press twice / ask). packages/coding-agent/src/modes/settings.ts:1481
- [x] EXT-162 (P2) `input.confirmInterrupt` (boolean; default false): require confirmation before interrupting the running agent. packages/coding-agent/src/modes/settings.ts:1496
- [x] EXT-163 (P2) `input.bareSlashCommands` (boolean; default false): Submitting exactly a command name without the leading `/` (e.g. `model`, `compact`) runs that slash command; once the session has messages, press Enter twice to confirm. packages/coding-agent/src/modes/settings.ts:1510
- [x] EXT-164 (P2) `input.continueShortcuts` (array; default [".", "c"]): Submitting exactly one of these resumes the agent without sending a message, interrupting a running turn; unselected ones are sent as normal messages. packages/coding-agent/src/modes/settings.ts:1526
- [x] EXT-165 (P2) `treeFilterMode` (enum {"branches", "default", "no-tools", "user-only", "labeled-only", "all"}; default "branches"): Default filter mode when opening the session tree. packages/coding-agent/src/modes/settings.ts:1558
- [ ] EXT-166 (P2) `autocompleteMaxVisible` (number; default 10): Max visible items in autocomplete dropdown (3-20). packages/coding-agent/src/modes/settings.ts:1571
- [ ] EXT-167 (P2) `spelling.typoDetection` (boolean; default true): Mark misspelled prompt words with the active macOS dictionaries. packages/coding-agent/src/modes/settings.ts:1592
- [x] EXT-168 (P2) `spelling.autocomplete` (enum {"off", "auto", "ngram", "smollm", "apple"}; default "auto"): No word completion. packages/coding-agent/src/modes/settings.ts:1605
- [x] EXT-169 (P2) `composer.predictionAlternatives` (boolean; default false): offer more than one predicted next message. packages/coding-agent/src/modes/settings.ts:1651
- [x] EXT-170 (P2) `composer.predictionTimeoutMs` (number; default 15_000): deadline of one prediction request; validated as a number from the minimum up. packages/coding-agent/src/modes/settings.ts:1684
- [ ] EXT-171 (P2) `spelling.autocorrect` (boolean; default false): Apply confident macOS spelling corrections after completed words. packages/coding-agent/src/modes/settings.ts:1706
- [x] EXT-172 (P2) `emojiAutocomplete` (boolean; default true): Suggest emojis from `:name:` shortcodes and expand text emoticons like `:D` or `:-)`. packages/coding-agent/src/modes/settings.ts:1719
- [x] EXT-173 (P2) `paste.largeMenuThreshold` (number; default 100): When a paste reaches this many lines, offer a menu to wrap it in a code block, wrap it in XML tags, or save it to a file. 0 disables the menu (large pastes still collapse to a chip). packages/coding-agent/src/modes/settings.ts:1731
- [x] EXT-174 (P2) `paste.autoFileThreshold` (number; default 2000): pastes over this many lines preselect "Attach as local file" in the large-paste menu; 0 keeps usual order. packages/coding-agent/src/modes/settings.ts:1751
- [x] EXT-175 (P2) `startup.modelScopeNotice` (boolean; default false): On startup, list the models Ctrl+P cycles through when --models or enabledModels scopes them. Quiet Startup still suppresses it. packages/coding-agent/src/modes/settings.ts:1784
- [ ] EXT-176 (P2) `startup.showSplash` (boolean; default false): Show the full animated setup splash on normal interactive startup without rerunning setup. Quiet Startup and reduced or no Motion still suppress it. packages/coding-agent/src/modes/settings.ts:1797
- [ ] EXT-177 (P2) `update.channel` (enum {"stable", "canary"}; default "stable"): Update channel used by omp update and the startup update check. packages/coding-agent/src/modes/settings.ts:1834
- [ ] EXT-178 (P2) `update.auto` (boolean; default false): Install omp updates in the background on startup; the next launch runs the new version. packages/coding-agent/src/modes/settings.ts:1857
- [ ] EXT-179 (P2) `marketplace.autoUpdate` (enum {"off", "notify", "auto"}; default "notify"): Check for plugin updates on startup. packages/coding-agent/src/modes/settings.ts:1869
- [x] EXT-180 (P2) `startup.changelogMode` (enum {"summary", "expanded", "hidden"}; default "summary"): Choose whether update notes start as a summary, full details, or stay hidden. packages/coding-agent/src/modes/settings.ts:1887
- [x] EXT-181 (P2) `magicKeywords.ultrathink` (boolean; default true): Standalone "ultrathink" requests maximum automatic thinking and appends its hidden notice. packages/coding-agent/src/modes/settings.ts:1933
- [x] EXT-182 (P2) `magicKeywords.chillax` (boolean; default true): Standalone "chillax" appends its hidden notice (see session/magic-keywords.ts for the word-boundary rule). packages/coding-agent/src/modes/settings.ts:1933
- [x] EXT-183 (P2) `magicKeywords.orchestrate` (boolean; default true): Standalone "orchestrate" appends the hidden multi-agent orchestration notice. packages/coding-agent/src/modes/settings.ts:1933
- [x] EXT-184 (P2) `magicKeywords.workflow` (boolean; default true): Standalone "workflowz" appends the hidden eval workflow notice. packages/coding-agent/src/modes/settings.ts:1933
- [x] EXT-185 (P2) `magicKeywords.jevify` (boolean; default true): Standalone "jevify" appends the hidden bulk-judge classification notice. packages/coding-agent/src/modes/settings.ts:1933
- [x] EXT-186 (P2) `completion.notify` (enum {"on", "off"}; default "on"): Notify when the agent finishes a turn or a plan is ready for approval. packages/coding-agent/src/modes/settings.ts:1943
- [x] EXT-187 (P2) `error.notify` (enum {"on", "off"}; default "off"): Notify when the agent stops with an error. packages/coding-agent/src/modes/settings.ts:1956
- [x] EXT-188 (P2) `ask.timeout` (number; default 0): Submit an ask form's current values (your preselected answers) after this many seconds (0 disables). Also bounds cfg:// approval prompts; an unanswered approval denies the write instead of auto-submitting. packages/coding-agent/src/modes/settings.ts:1969
- [x] EXT-189 (P2) `ask.notify` (enum {"on", "off"}; default "on"): Notify when the ask tool is waiting for input. packages/coding-agent/src/modes/settings.ts:1999
- [ ] EXT-190 (P2) `pty.notify` (enum {"on", "off"}; default "on"): Notify when an interactive console (bash `pty`) is waiting on you. packages/coding-agent/src/modes/settings.ts:2012
- [ ] EXT-191 (P2) `recap.enabled` (boolean; default true): Generate a brief LLM recap of where things stand after the terminal has been idle. packages/coding-agent/src/modes/settings.ts:2025
- [ ] EXT-192 (P2) `recap.idleSeconds` (number; default 240): Seconds to wait while idle before showing the recap. packages/coding-agent/src/modes/settings.ts:2037

### Settings keys: session, sampling, retry, providers

- [x] EXT-193 (P1) `defaultThinkingLevel` (enum {...THINKING_EFFORTS, AUTO_THINKING}; default "high"): Reasoning depth or mode for thinking-capable models. packages/coding-agent/src/session/settings.ts:284
- [x] EXT-194 (P1) `hideThinkingBlock` (boolean; default false): Hide thinking blocks in assistant responses. packages/coding-agent/src/session/settings.ts:298
- [x] EXT-195 (P1) `retry.enabled` (boolean; default true): retry failed provider requests automatically. packages/coding-agent/src/session/settings.ts:865
- [x] EXT-196 (P1) `retry.maxRetries` (number; default 10): Maximum retry attempts on API errors. packages/coding-agent/src/session/settings.ts:867
- [x] EXT-197 (P1) `retry.baseDelayMs` (number; default 500): base delay of the exponential retry backoff. packages/coding-agent/src/session/settings.ts:886
- [x] EXT-198 (P1) `retry.maxDelayMs` (number; default 5 * 60 * 1000): Maximum wait between retries, in ms. When the retry would wait longer and no credential or model fallback succeeds, the request fails fast instead of sleeping (e.g. 3-hour Anthropic rate-limit windows). 0 disables the ceiling. packages/coding-agent/src/session/settings.ts:888
- [x] EXT-199 (P2) `session.worktreeScope` (enum {"directory", "repo"}; default "repo"): Choose whether the resume picker's current folder includes sessions from other repository worktrees. packages/coding-agent/src/session/settings.ts:47
- [x] EXT-200 (P2) `power.sleepPrevention` (enum {"off", "idle", "display", "system"}; default "idle"): Prevent the system sleeping while the agent is running a turn; an idle session, including one waiting on background jobs, does not hold it. Each level is cumulative — it adds the flags of all lower levels. packages/coding-agent/src/session/settings.ts:66
- [ ] EXT-201 (P2) `prewalk.enabled` (boolean; default false): Start on the active model, then switch to a fast/cheap model (default the 'smol' role) at the first edit/write after the plan nudge's todo list exists — the strong model plans, commits the todos, and starts the implementation before handing off. Overridable per session with --prewalk / --no-prewalk. packages/coding-agent/src/session/settings.ts:103
- [x] EXT-202 (P2) `prewalk.from` (string; default "@default"): Model or role (default '@default') to plan on: /prewalk restart returns to it, and Auto Prewalk's Escalate mode moves a front-loaded task to it before planning. packages/coding-agent/src/session/settings.ts:116
- [x] EXT-203 (P2) `prewalk.into` (string; default "@smol"): Model or role (default '@smol') that prewalk hands off to at the first edit/write: /prewalk, /prewalk restart, Enable Prewalk, and --prewalk. Auto-prewalk uses its own target. packages/coding-agent/src/session/settings.ts:129
- [ ] EXT-204 (P2) `prewalk.auto` (enum {"off", "suggest", "on", "escalate"}; default "off"): Ask the native judge resolved through the 'judge' role whether each new top-level user task front-loads its hard reasoning. Needs a native judge; without one nothing is classified. Independent of Enable Prewalk. packages/coding-agent/src/session/settings.ts:142
- [ ] EXT-205 (P2) `prewalk.autoTarget` (string; default "@smol"): Model or role (default '@smol') auto-prewalk hands off to at the first edit/write. '@initial' (Escalate only) hands back to the model and thinking level the task started on. packages/coding-agent/src/session/settings.ts:177
- [x] EXT-206 (P2) `prewalk.escalateTimeoutMs` (number; default 1_000): Milliseconds (default 1000) Auto Prewalk's Escalate mode waits for the judge before setup; a slower answer leaves the task on the active model. Raise it for a judge that routinely answers in more than a second. packages/coding-agent/src/session/settings.ts:191
- [ ] EXT-207 (P2) `providers.maxInFlightRequests` (record; default {}): per-provider cap of concurrent LLM requests shared by all omp processes of the config root; may lower an auth-rule cap, never raise it. packages/coding-agent/src/session/settings.ts:244 (Open: each process keeps to the limit on its own; sharing it between processes needs the daemon's `provider-slots` module, CLI-371.)
- [ ] EXT-208 (P2) `images.describeForTextModels` (boolean; default true): When an image is attached to a model without vision support, save it under local:// and inject a description from a vision-capable model instead of dropping it. packages/coding-agent/src/session/settings.ts:266 (A description that takes longer than 21 s is given up and asked for again with the next request; upstream lets it finish beside the turn.)
- [ ] EXT-209 (P2) `expandThinkingBlocks` (boolean; default false): Keep finished thinking blocks expanded instead of collapsing them when the turn ends. packages/coding-agent/src/session/settings.ts:310
- [ ] EXT-210 (P2) `proseOnlyThinking` (boolean; default true): Omit code blocks from thinking summaries and replace them with an ellipsis. packages/coding-agent/src/session/settings.ts:323
- [x] EXT-211 (P2) `omitThinking` (boolean; default false): Instruct upstream providers to completely omit thinking summaries from responses (where supported). packages/coding-agent/src/session/settings.ts:335
- [x] EXT-212 (P2) `thinkingProgressUpdates` (boolean; default false): Show the short progress notes a model writes between tool calls instead of thinking summaries (Claude Fable 5, Mythos 5.1+, Opus 5.5, Sonnet 5.5). packages/coding-agent/src/session/settings.ts:347
- [x] EXT-213 (P2) `thinkingTitles` (boolean; default false): Show short live titles of what the model is working on instead of thinking summaries (Claude 4 and later on the Anthropic API; beta, rejected for HIPAA-enabled organizations). packages/coding-agent/src/session/settings.ts:360
- [ ] EXT-214 (P2) `externalThinking` (boolean; default false): Private scratchpad; not shown to user. Disables supported GPT, Claude, and Gemini reasoning. packages/coding-agent/src/session/settings.ts:373
- [x] EXT-215 (P2) `model.loopGuard.enabled` (boolean; default true; env PI_NO_THINKING_LOOP_GUARD (overrides all layers)): Enable automatic stream loop detection for model reasoning and prose. packages/coding-agent/src/session/settings.ts:386
- [x] EXT-216 (P2) `model.loopGuard.checkAssistantContent` (boolean; default true): Apply loop guard to assistant prose messages in addition to thinking logs. packages/coding-agent/src/session/settings.ts:400
- [x] EXT-217 (P2) `model.loopGuard.toolCallReminder` (boolean; default true): When a Gemini reasoning stream emits many consecutive planning headers without calling a tool, cut the reasoning and continue with a reminder to issue a tool call (requires Loop Guard). packages/coding-agent/src/session/settings.ts:412
- [x] EXT-218 (P2) `model.toolCallLoopGuard.enabled` (boolean; default true): Detect repeated tool-call patterns across turns and inject a corrective steer. packages/coding-agent/src/session/settings.ts:425
- [x] EXT-219 (P2) `model.toolCallLoopGuard.threshold` (number; default 5): Consecutive repeated tool-call patterns required before the corrective steer is injected. packages/coding-agent/src/session/settings.ts:437
- [x] EXT-220 (P2) `model.toolCallLoopGuard.exemptTools` (array; default ["wait", "vibe_wait"]): Tool names, including tools run as commands through bash (for example mcp__peers_wait), that may repeat consecutively without triggering the cross-turn loop guard. packages/coding-agent/src/session/settings.ts:449
- [x] EXT-221 (P2) `inlineToolDescriptors` (enum {"auto", "on", "off"}; default "auto"): Render full tool descriptors in the system prompt and strip top-level/nested descriptions from provider tool schemas so descriptor text is sent once. Auto enables this for Gemini models and disables it otherwise. packages/coding-agent/src/session/settings.ts:462
- [x] EXT-222 (P2) `includeModelInPrompt` (boolean; default true): Surface the active model identifier in the system prompt so the agent knows which model it is. packages/coding-agent/src/session/settings.ts:485
- [x] EXT-223 (P2) `systemPromptTemplates` (record; default {}): Per-model system prompt: model-selector substring (case-insensitive) → template path. Config-file only. Templates should be copies of the bundled `src/prompts/system/system-prompt.md`; see docs/system-prompt-customization.md. packages/coding-agent/src/session/settings.ts:534
- [ ] EXT-224 (P2) `includeWorkspaceTree` (boolean; default false): Render the workspace directory tree in the system prompt. WARNING: This can bust prompt caching across sessions when files are modified. packages/coding-agent/src/session/settings.ts:547 — built and tested in prompt, nothing calls it yet.
- [x] EXT-225 (P2) `skillful` (boolean; default true): List available skills in the system prompt; disable to save context and toggle per-session with /skillful. packages/coding-agent/src/session/settings.ts:560
- [x] EXT-226 (P2) `personality` (enum {"default", "friendly", "pragmatic", "none"}; default "default"): Communication style rendered into the system prompt's personality block. packages/coding-agent/src/session/settings.ts:576
- [x] EXT-227 (P2) `temperature` (number; default -1): Sampling temperature (0 = deterministic, 1 = creative, -1 = provider default). packages/coding-agent/src/session/settings.ts:608
- [x] EXT-228 (P2) `topP` (number; default -1): Nucleus sampling cutoff (0-1, -1 = provider default). packages/coding-agent/src/session/settings.ts:628
- [ ] EXT-229 (P2) `topK` (number; default -1): Sample from top-K tokens (-1 = provider default). packages/coding-agent/src/session/settings.ts:648 (Open: built; the duel `wire-sampling-settings` is to prove it on the program.)
- [ ] EXT-230 (P2) `minP` (number; default -1): Minimum probability threshold (0-1, -1 = provider default). packages/coding-agent/src/session/settings.ts:667 (Open: built; see EXT-229.)
- [ ] EXT-231 (P2) `presencePenalty` (number; default -1): Penalty for introducing already-present tokens (-1 = provider default). packages/coding-agent/src/session/settings.ts:685 (Open: built; see EXT-229.)
- [ ] EXT-232 (P2) `repetitionPenalty` (number; default -1): Penalty for repeated tokens (-1 = provider default). packages/coding-agent/src/session/settings.ts:704 (Open: built; see EXT-229.)
- [x] EXT-233 (P2) `textVerbosity` (enum {"low", "medium", "high"}; default "low"): OpenAI Responses and Codex response verbosity (low, medium, or high). packages/coding-agent/src/session/settings.ts:748
- [x] EXT-234 (P2) `tier.openai` (enum { "none", "auto", "default", "flex", "scale", "priority", "ultrafast", }; default "none"): Processing tier for OpenAI / OpenAI-Codex requests, and OpenAI-family models routed via OpenRouter (none = omit). Sent as `service_tier`. packages/coding-agent/src/session/settings.ts:766
- [x] EXT-235 (P2) `tier.anthropic` (enum {"none", "priority"}; default "none"): service tier for Claude requests; `priority` means fast mode (`speed:"fast"`) on direct Anthropic only. packages/coding-agent/src/session/settings.ts:781
- [x] EXT-236 (P2) `tier.google` (enum {"none", "flex", "priority"}; default "none"): Processing tier for Gemini (Google AI Studio + Vertex) requests, and Google-family models routed via OpenRouter (none = omit). Sent as the top-level `serviceTier` field. packages/coding-agent/src/session/settings.ts:796
- [x] EXT-237 (P2) `tier.devin` (enum {"none", "priority"}; default "none"): Processing tier for Devin requests. `priority` sends a model's fast lane (`-fast`, `-priority`, `-lightning` wire ids) where it has one; the same switch as `/fast` on a Devin model. packages/coding-agent/src/session/settings.ts:811
- [x] EXT-238 (P2) `tier.subagent` (enum { "inherit", "none", "auto", "default", "flex", "scale", "priority", "ultrafast", }; default "inherit"): Service Tier for spawned task/eval subagents. Inherit = match the main agent's live per-family tiers (tracks /fast); pick a value to apply it to whichever family the subagent's model belongs to. packages/coding-agent/src/session/settings.ts:832
- [x] EXT-239 (P2) `tier.advisor` (enum { "inherit", "none", "auto", "default", "flex", "scale", "priority", "ultrafast", }; default "none"; reset to default for rpc/acp): Service Tier for the advisor model. None = standard processing; Inherit = match the main agent's live per-family tiers; pick a value to apply it to the advisor model's family. packages/coding-agent/src/session/settings.ts:847
- [x] EXT-240 (P2) `retry.waitForUsageReset` (boolean; default false): also wait past retry.maxDelayMs when the provider reports a usage-reset time. packages/coding-agent/src/session/settings.ts:901
- [x] EXT-241 (P2) `retry.modelFallback` (boolean; default true): Allow retry recovery to switch to models in retry.fallbackChains after provider errors. Independent of Auto-Promote Context. packages/coding-agent/src/session/settings.ts:915
- [x] EXT-242 (P2) `retry.fallbackOn` (enum {"any", "usage-limit", "except-usage-limit"}; default "any"): Which failed requests may switch to a configured fallback model. packages/coding-agent/src/session/settings.ts:928
- [ ] EXT-243 (P2) `retry.rateLimitWalksChain` (boolean; default false): On a rate limit, do not hold the retry.fallbackChains walk for a turn whose thinking is signed by the failing model. Off (the default), such a turn keeps retrying the rate-limited model until retry.maxRetries is spent before the chain is reached. packages/coding-agent/src/session/settings.ts:954
- [x] EXT-244 (P2) `retry.usageAwareFallback` (boolean; default false): Use reliable coding-plan quota reports to prefer same-provider accounts, then configured fallback models, before a hard usage limit. Ordinary configured API keys are excluded. packages/coding-agent/src/session/settings.ts:967
- [x] EXT-245 (P2) `retry.usageReservePct` (number; default 10): Treat a coding-plan model as near its limit below this remaining percentage. Unknown or unmapped usage keeps the primary model. packages/coding-agent/src/session/settings.ts:980
- [ ] EXT-246 (P2) `retry.usageReservePolicy` (enum {"confirm", "auto", "fail-closed"}; default "confirm"): What to do when every same-provider coding-plan account is inside the reserve margin. packages/coding-agent/src/session/settings.ts:1001
- [x] EXT-247 (P2) `retry.fallbackChains` (record; default {}): map of role, `provider/model` or `provider/*` to ordered fallback selectors, optional `:thinking` suffix per entry. packages/coding-agent/src/session/settings.ts:1032
- [x] EXT-248 (P2) `retry.fallbackRevertPolicy` (enum {"cooldown-expiry", "never"}; default "cooldown-expiry"): When to return to the primary model after a fallback. packages/coding-agent/src/session/settings.ts:1045
- [x] EXT-249 (P2) `providers.anthropic.serverSideFallback` (boolean; default false): When a Claude Fable 5 / Mythos 5 request is blocked by Anthropic's safety classifier, retry it on Claude Opus 5 server-side (Anthropic `server-side-fallback-2026-06-01` beta). Opt-in — leaving this off preserves the pre-fallback behavior for every request. packages/coding-agent/src/session/settings.ts:1085
- [x] EXT-250 (P2) `providers.anthropic.dumpRefusals` (boolean; default false): When Claude refuses a request, save the request and the reply streamed before the refusal to ~/.omp/logs/http-400-requests/ (kept 7 days, 64 MB total); the error names the file. packages/coding-agent/src/session/settings.ts:1098
- [ ] EXT-251 (P2) `providers.anthropic.cacheKeepalive` (boolean; default true): Keep a Claude subscription session's 1-hour prompt cache warm while you are active, renewing it every 30 seconds (Anthropic `cache-keepalive-2026-09-03` beta, when your account offers it). While renewed, the cache expires about 5 minutes after the last renewal instead of 1 hour after the last request. packages/coding-agent/src/session/settings.ts:1111
- [x] EXT-252 (P2) `providers.anthropic.slowMode` (enum {"off", "auto"}; default "off"): Anthropic subscription slow mode (`off` | `auto`). Deliberately has no `/settings` UI: `/slow on|off` on an Anthropic model is the only switch. `auto` switches to low priority automatically when a Claude subscription hits its 5-hour limit and Anthropic offers it. Wrap-up allowance tracking runs either way; this only gates the low-priority lane. packages/coding-agent/src/session/settings.ts:1131
- [x] EXT-253 (P2) `providers.ollama-cloud.maxConcurrency` (number; default 3): Maximum concurrent Ollama Cloud subagent runs per process; 0 disables the provider-specific limit. packages/coding-agent/src/session/settings.ts:1139
- [x] EXT-254 (P2) `providers.webSearchTimeoutSeconds` (number; default 60): Hard timeout for each provider's search transport before web_search advances to the next fallback, in seconds (maximum ${MAX_WEB_SEARCH_TIMEOUT_SECONDS}). packages/coding-agent/src/session/settings.ts:1151
- [x] EXT-255 (P2) `providers.openaiExternalWebAccess` (boolean; default true): Let OpenAI API web search fetch live pages. Off, it searches only OpenAI's cached index; healthcare models search only their clinical index. packages/coding-agent/src/session/settings.ts:1175
- [x] EXT-256 (P2) `providers.fireworksTier` (enum {"standard", "priority"}; default "standard"): Default serving path (no service_tier). packages/coding-agent/src/session/settings.ts:1188
- [x] EXT-257 (P2) `providers.tinyModelDevice` (enum { TINY_MODEL_DEVICE_DEFAULT, "gpu", "cpu", MLX_DEVICE, "metal", "webgpu", "cuda", "dml", "coreml", "auto", "wasm", "webnn", "webnn-gpu", "webnn-cpu", "webnn-npu", }; default "default"; env PI_TINY_DEVICE (overrides all layers)): Inference backend for local tiny models (titles + memory): an ONNX execution provider, or `mlx` to download MLX weights and run them through mlx-lm on Apple silicon. Default uses CPU-only ONNX. The PI_TINY_DEVICE env var overrides this. packages/coding-agent/src/session/settings.ts:1210
- [x] EXT-258 (P2) `providers.tinyModelDtype` (enum { TINY_MODEL_DTYPE_DEFAULT, "q4", "q4f16", "q8", "fp16", "fp32", "int8", "uint8", "bnb4", "q2", "q2f16", "q1", "q1f16", "auto", }; default "default"; env PI_TINY_DTYPE (overrides all layers)): ONNX quantization/precision for local tiny models. Default uses each model's shipped dtype (q4); lower precision is faster, higher is more faithful. Ignored by the MLX backend (its repos are pre-quantized 4-bit). The PI_TINY_DTYPE env var overrides this. packages/coding-agent/src/session/settings.ts:1229
- [x] EXT-259 (P2) `providers.autoThinkingMaxEffort` (enum {"xhigh", "max"}; default "xhigh"): Highest effort the `auto` classifier may resolve. `xhigh` keeps the classifier one tier below the top, so only an explicit `ultrathink` reaches `max`; `max` lets a turn the classifier judges exceptional bill the top tier on models that expose it. packages/coding-agent/src/session/settings.ts:1248
- [x] EXT-260 (P2) `features.unexpectedStopDetection` (enum {"none", "mechanical", "smart"}; default "mechanical"): Automatically recover when the assistant stops without a visible message. Smart also classifies text-only stops with a small model. packages/coding-agent/src/session/settings.ts:1267
- [ ] EXT-261 (P2) `features.yieldToAsk` (enum {"auto", "on", "off"}; default "auto"): Detect when the assistant yields in prose asking for confirmation or a choice and open an interactive ask form before marking the turn complete. packages/coding-agent/src/session/settings.ts:1294
- [ ] EXT-262 (P2) `providers.kimiApiFormat` (enum {"auto", "openai", "anthropic"}; default "auto"): API format for Kimi Code provider (auto follows live model metadata). packages/coding-agent/src/session/settings.ts:1313 (Open: built; the duels `wire-kimi-*` are to prove it on the program.)
- [ ] EXT-263 (P2) `providers.openaiWebsockets` (enum {"auto", "off", "on"}; default "auto"): WebSocket policy for OpenAI Codex models only. packages/coding-agent/src/session/settings.ts:1331
- [x] EXT-264 (P2) `providers.openaiResponsesWebsockets` (boolean; default false): Opt in for catalog-supported standard Responses models; model or request false disables it. packages/coding-agent/src/session/settings.ts:1349
- [ ] EXT-265 (P2) `providers.deltaTunnel` (boolean; default true): Send omp pass and auth-gateway requests over one WebSocket per session, uploading only what changed since the previous request; falls back to HTTP when the server refuses it. packages/coding-agent/src/session/settings.ts:1365 (Open: the tunnel itself is missing, WIRE-135; the requests go over HTTP.)
- [ ] EXT-266 (P2) `providers.openaiLiveSteering` (boolean; default false): Deliver messages typed while a GPT-6 response streams into that response over the Codex WebSocket, instead of waiting for the next tool boundary. packages/coding-agent/src/session/settings.ts:1378 (Open: needs WIRE-303: a websocket here cannot send while an answer comes in.)
- [x] EXT-267 (P2) `providers.geminiStreamToolArguments` (boolean; default false): Stream Gemini 3+ tool-call arguments as they are generated (Vertex AI, Google AI Ultra). Long calls show progress instead of a silent stream, but fail as malformed far more often. packages/coding-agent/src/session/settings.ts:1391
- [ ] EXT-268 (P2) `providers.muse-code.storeResponses` (boolean; default false; env PI_MUSE_STORE_RESPONSES (overrides all layers)): Store Muse Code results on Meta's servers so a turn whose connection drops is recovered instead of re-run. Stored runs keep prompts and outputs on Meta's side. packages/coding-agent/src/session/settings.ts:1404
- [ ] EXT-269 (P2) `providers.antigravity-cli.conversationSweep` (boolean; default true): Config-file only: daily deletion of agy conversations untouched for 14 days. packages/coding-agent/src/session/settings.ts:1422 (Open: belongs to the wire of the Antigravity CLI.)
- [x] EXT-270 (P2) `providers.openai-codex.daybreak` (boolean; default true): Automatically request the Daybreak Blue cyber access program on ChatGPT accounts eligible for it. OpenAI may use content from Daybreak Blue sessions to improve its models. Does not cover dedicated Daybreak Blue models (gpt-daybreak-blue-*), which may still run as Daybreak sessions. packages/coding-agent/src/session/settings.ts:1429
- [x] EXT-271 (P2) `providers.cacheRetention` (enum {"auto", "short", "long", "none"}; default "auto"): Prompt-cache retention forwarded to providers that support it (Anthropic, Bedrock, OpenRouter, OpenAI). packages/coding-agent/src/session/settings.ts:1445
- [ ] EXT-272 (P2) `providers.cacheWarming` (enum {"off", "streaming", "idle"}; default "idle"): Refresh the last request's prompt-cache entry shortly before it expires (Anthropic max_tokens 0 pre-warm, else a capped replay). packages/coding-agent/src/session/settings.ts:1488
- [ ] EXT-273 (P2) `providers.cacheWarmingStrategy` (enum {"auto", "keepalive", "compact"}; default "auto"): How a long tool call is bridged once refreshing stops paying: compact the history before the cache expires, or let it expire. packages/coding-agent/src/session/settings.ts:1516
- [ ] EXT-274 (P2) `providers.cacheWarmingCompactPercent` (number; default 60): Share of the context window a prompt must reach before a long tool call may be bridged with compaction; the lower of this and the token limit applies. packages/coding-agent/src/session/settings.ts:1544
- [ ] EXT-275 (P2) `providers.cacheWarmingCompactTokens` (number; default 150_000): Prompt tokens from which a long tool call may be bridged with compaction; the lower of this and the window percent applies. packages/coding-agent/src/session/settings.ts:1564
- [x] EXT-276 (P2) `providers.streamFirstEventTimeoutSeconds` (number; default -1): Seconds to wait for the first model stream event; -1 uses provider/env defaults, 0 disables the watchdog. packages/coding-agent/src/session/settings.ts:1584
- [x] EXT-277 (P2) `providers.streamIdleTimeoutSeconds` (number; default -1): Seconds a model stream may stay silent between events; -1 uses provider/env defaults, 0 disables the watchdog. packages/coding-agent/src/session/settings.ts:1604
- [x] EXT-278 (P2) `providers.openrouterVariant` (enum {"default", "nitro", "floor", "online", "exacto"}; default "default"): Default routing-variant suffix appended to OpenRouter model IDs (overridden when the selector already names a variant). packages/coding-agent/src/session/settings.ts:1624
- [x] EXT-279 (P2) `providers.fetch` (enum {"auto", "local", "parallel", "firecrawl", "jina"}; default "auto"): Reader backend priority for the fetch/read URL tool. packages/coding-agent/src/session/settings.ts:1649
- [x] EXT-280 (P2) `providers.webSearchProviderChoice` (boolean; default false): Let the model pick one engine from your web search chain per request. A picked engine does not fall back to the rest of the chain. packages/coding-agent/src/session/settings.ts:1678
- [x] EXT-281 (P2) `providers.webKeyless` (boolean; default true): Let web search and URL reading use third-party services without your credential: keyless Parallel, Exa, Firecrawl, Keenable, and Perplexity, the Jina reader, and scraped engines (Startpage, DuckDuckGo, Ecosia, Google, Mojeek, Hacker News). Off, only services you configured run. packages/coding-agent/src/session/settings.ts:1696
- [x] EXT-282 (P2) `` (enum {"unset", "yes", "no"}; default "unset"): ${description} unset asks before spending and never spends without a prompt; yes spends without asking; no never spends. packages/coding-agent/src/session/settings.ts:1713
- [ ] EXT-283 (P2) `codexResets.minBlockedMinutes` (number; default 60): Only auto-redeem when the natural unblock — the latest reset among the exhausted 5h/weekly windows — is at least this many minutes away (don't spend a scarce credit to save a short wait). Raise it (e.g. 360) to ignore 5h-only blocks. packages/coding-agent/src/session/settings.ts:1745
- [ ] EXT-284 (P2) `codexResets.keepCredits` (number; default 0): Never auto-spend below this many saved resets (0 = the last credit may be spent automatically). Credits about to expire are exempt — a reserved credit that expires preserves nothing. packages/coding-agent/src/session/settings.ts:1758
- [ ] EXT-285 (P2) `codexResets.salvageHorizonHours` (number; default 12): With auto-redeem enabled, spend a saved Codex reset within this many hours of expiry when either chat window has meaningful usage. 0 disables early salvage; credits expiring within 5 minutes are still attempted regardless of usage. packages/coding-agent/src/session/settings.ts:1771
- [x] EXT-286 (P2) `codexResets.expirySalvage` (boolean; default true): Spend saved Codex resets that are about to expire, even when no chat window is exhausted (a full reset forfeits any remaining weekly headroom and restarts the window). Off: auto-redeem only restores an exhausted, blocked account, and expiring credits are left to lapse, including the 5-minute last chance. packages/coding-agent/src/session/settings.ts:1784
- [ ] EXT-287 (P2) `claudeResets.minBlockedMinutes` (number; default 60): Only auto-redeem when the natural unblock — the latest reset among the exhausted covered windows — is at least this many minutes away. A 5-hour-only reset is never used for a weekly or model-scoped block. packages/coding-agent/src/session/settings.ts:1829
- [ ] EXT-288 (P2) `claudeResets.keepCredits` (number; default 0): Keep at least this many Claude resets banked (0 allows the last eligible reset to be spent automatically). The reserve applies to early salvage, but not to eligible resets expiring within 5 minutes. packages/coding-agent/src/session/settings.ts:1842
- [ ] EXT-289 (P2) `claudeResets.salvageHorizonHours` (number; default 12): With auto-redeem enabled, use a server-selected Cedar reset within this many hours of expiry when its covered windows have meaningful usage. 0 disables early salvage; eligible Cedar or Juniper resets expiring within 5 minutes are still attempted regardless of usage or reserve. Provider limit requirements still apply. packages/coding-agent/src/session/settings.ts:1855
- [x] EXT-290 (P2) `thinkingBudgets.minimal` (number; default 1024): token budget sent for thinking level minimal. packages/coding-agent/src/session/settings.ts:1903
- [x] EXT-291 (P2) `thinkingBudgets.low` (number; default 2048): token budget sent for thinking level low. packages/coding-agent/src/session/settings.ts:1905
- [x] EXT-292 (P2) `thinkingBudgets.medium` (number; default 8192): token budget sent for thinking level medium. packages/coding-agent/src/session/settings.ts:1907
- [x] EXT-293 (P2) `thinkingBudgets.high` (number; default 16384): token budget sent for thinking level high. packages/coding-agent/src/session/settings.ts:1909
- [x] EXT-294 (P2) `thinkingBudgets.xhigh` (number; default 32768): token budget sent for thinking level xhigh. packages/coding-agent/src/session/settings.ts:1911
- [x] EXT-295 (P2) `thinkingBudgets.max` (number; default 32768): token budget sent for thinking level max. packages/coding-agent/src/session/settings.ts:1913
- [x] EXT-296 (P2) `session.warnCost` (number; default unset): Session-tree spend (USD) at which omp warns once; `--warn-cost` overrides it for one run. packages/coding-agent/src/session/settings.ts:1934
- [x] EXT-297 (P2) `session.maxCost` (number; default unset): Session-tree spend (USD) at which omp stops sending model requests; `--max-cost` overrides it for one run. packages/coding-agent/src/session/settings.ts:1942

### Settings keys: telemetry

- [ ] EXT-298 (P3) `telemetry.otlpExportEnabled` (boolean; default true): Allow OMP to export traces, logs, and metrics using OTEL_* endpoints. Changes take effect on the next launch. packages/coding-agent/src/telemetry-settings.ts:8

### Settings keys: advisor

- [x] EXT-299 (P2) `advisor.enabled` (boolean; default false; reset to default for rpc/acp): Pair a second model (assigned to the 'advisor' role) that passively reviews each turn and injects notes. packages/coding-agent/src/advisor/settings.ts:12
- [x] EXT-300 (P2) `advisor.syncBacklog` (enum {"off", "1", "3", "5", "strict"}; default "off"; reset to default for rpc/acp): Pause main agent until advisor backlog falls below threshold. Numeric values cap wait at 30 seconds; strict waits for all scheduled reviews without a wall-clock cap. Off disables catch-up delays. Abort, failure, and disposal release waits. packages/coding-agent/src/advisor/settings.ts:26
- [x] EXT-301 (P2) `advisor.immuneTurns` (number; default 3; reset to default for rpc/acp): After an advisor concern or blocker interrupts, route further concerns as non-interrupting asides for this many primary turns. Blockers are exempt from the cooldown. packages/coding-agent/src/advisor/settings.ts:42
- [x] EXT-302 (P2) `advisor.continueSeverity` (enum {"nit", "concern", "blocker"}; default "concern"; reset to default for rpc/acp): Minimum severity of an advisor note that wakes the agent after it finished with a final answer. Lower-severity notes stay as a card at the end of the transcript and reach the agent with your next message. packages/coding-agent/src/advisor/settings.ts:65
- [x] EXT-303 (P2) `advisor.reviewMode` (enum {"turn", "agent-end"}; default "turn"; reset to default for rpc/acp): Default advisor cadence when no WATCHDOG.yml roster is present. turn reviews every primary turn; agent-end reviews only final yields. packages/coding-agent/src/advisor/settings.ts:86
- [x] EXT-304 (P2) `advisor.reviewInterval` (number; default 1; reset to default for rpc/acp): Default advisor cadence when no WATCHDOG.yml roster is present: review every Nth eligible primary update. 1 = every update. Skipped updates are sent with the next scheduled review. packages/coding-agent/src/advisor/settings.ts:106
- [x] EXT-305 (P2) `advisor.maxNotesPerUpdate` (number; default 4; reset to default for rpc/acp): Maximum non-blocker advice notes accepted per advisor prompt update (1–32; UI offers 1–5 quick picks). Blockers are exempt. packages/coding-agent/src/advisor/settings.ts:128
- [ ] EXT-306 (P2) `advisor.evictStaleResults` (boolean; default true; reset to default for rpc/acp): Before each review, replace the advisor's read/grep/glob output from older reviews with a short placeholder. The latest review is kept. packages/coding-agent/src/advisor/settings.ts:150

### Settings keys: context and compaction

- [x] EXT-307 (P1) `compaction.enabled` (boolean; default true): Automatically compact context when it gets too large. packages/coding-agent/src/session/context-settings.ts:121
- [x] EXT-308 (P1) `compaction.thresholdPercent` (number; default -1): Percent threshold for context maintenance; set to Default to use legacy reserve-based behavior. packages/coding-agent/src/session/context-settings.ts:173
- [x] EXT-309 (P1) `compaction.thresholdTokens` (number; default -1): Fixed token limit for context maintenance; overrides percentage if set. packages/coding-agent/src/session/context-settings.ts:200
- [x] EXT-310 (P1) `compaction.reserveTokens` (number; default unset): tokens kept free below the context window before compaction; unset lets small windows use a proportional reserve. packages/coding-agent/src/session/context-settings.ts:329
- [x] EXT-311 (P1) `compaction.keepRecentTokens` (number; default 20000): recent conversation kept verbatim by compaction. packages/coding-agent/src/session/context-settings.ts:343
- [x] EXT-312 (P1) `compaction.autoContinue` (boolean; default true): continue the turn automatically after auto-compaction. packages/coding-agent/src/session/context-settings.ts:349
- [x] EXT-313 (P2) `workspace.additionalDirectories` (array; default []): Extra workspace directories added to every session as additional roots (multi-root workspace). Managed live via /add-dir and /remove-dir. Paths resolve relative to cwd; absolute paths recommended. The agent is told these roots exist and can read/grep/glob them. packages/coding-agent/src/session/context-settings.ts:16
- [x] EXT-314 (P2) `contextFiles.extra` (array; default []): Extra instruction filenames discovered in addition to AGENTS.md / CLAUDE.md. packages/coding-agent/src/session/context-settings.ts:50
- [ ] EXT-315 (P2) `context.applyToolChangesImmediately` (boolean; default false): Enabling, disabling or connecting tools and MCP servers reaches the model at once. Each change rewrites the cached prompt prefix, so the next request pays full input price (a prompt cache break). Off holds changes while the cache is warm and tells the model what changed; they apply at the next refresh, compaction, or /reload. Models whose prompt cache does not expire apply changes immediately either way. packages/coding-agent/src/session/context-settings.ts:77
- [x] EXT-316 (P2) `contextPromotion.enabled` (boolean; default false): Promote to the model's contextPromotionTarget on context overflow instead of compacting. Retry fallback switches are controlled by Retry Model Fallback. packages/coding-agent/src/session/context-settings.ts:91
- [x] EXT-317 (P2) `extendedContext` (boolean; default false): Use larger context windows where supported; may incur premium pricing. Off keeps default or standard-pricing windows. packages/coding-agent/src/session/context-settings.ts:107
- [ ] EXT-318 (P2) `compaction.experimentalContextManagement` (boolean; default false): Keep persistent notes and searchable raw history across context windows. packages/coding-agent/src/session/context-settings.ts:133
- [x] EXT-319 (P2) `compaction.midTurnEnabled` (boolean; default true): Check thresholds at safe mid-turn tool-loop boundaries before the next provider request; subagents always check, since their whole assignment is one turn. packages/coding-agent/src/session/context-settings.ts:145
- [x] EXT-320 (P2) `compaction.methodOrder` (array; default [...DEFAULT_COMPACTION_METHOD_ORDER]): Preferred fallback order for automatic context maintenance; unavailable or failed methods advance to the next choice. packages/coding-agent/src/session/context-settings.ts:158
- [x] EXT-321 (P2) `compaction.modelThresholds` (record; default {}): Per-model compaction limits for the models they match: `provider/model-id` exactly, else the longest `…*` prefix. A token entry is the base the threshold policy scales in place of the window (see `applyModelCompactionThreshold`); a percentage entry replaces both `compaction.threshold*` fields. Edited from the /models hub; a per-agent `task.agentCompactionThresholdOverrides` entry still wins. A … (full rule at the cited line). packages/coding-agent/src/session/context-settings.ts:232
- [ ] EXT-322 (P2) `compaction.modelThresholdsEnabled` (boolean; default true): Whether `compaction.modelThresholds` applies. Subagent spawn turns it off for an agent whose `task.agentCompactionThresholdOverrides` entry applies, so that entry outranks every model entry, including ones added while the agent runs. packages/coding-agent/src/session/context-settings.ts:244
- [ ] EXT-323 (P2) `compaction.handoffSaveToDisk` (boolean; default false): Save generated handoff documents to markdown files for the auto-handoff flow. packages/coding-agent/src/session/context-settings.ts:250
- [ ] EXT-324 (P2) `compaction.handoffTimeoutSeconds` (number; default 0): Seconds a handoff document may take to generate before it fails and automatic compaction tries the next method; 0 disables the limit. packages/coding-agent/src/session/context-settings.ts:268
- [ ] EXT-325 (P2) `compaction.snapcompactReminder` (boolean; default false): After SnapCompact, remind the model that it can grep and read earlier tool calls and output at history://current/archive. packages/coding-agent/src/session/context-settings.ts:287
- [ ] EXT-326 (P2) `compaction.remoteStreamingV2Enabled` (boolean; default true): Use Responses streaming compaction for compatible remote compaction models. packages/coding-agent/src/session/context-settings.ts:300
- [x] EXT-327 (P2) `compaction.asyncEnabled` (boolean; default true): Speculatively summarize in the background as context nears the compaction threshold, then splice the ready result in when the threshold is crossed. packages/coding-agent/src/session/context-settings.ts:312
- [x] EXT-328 (P2) `compaction.summaryMaxTokens` (number; default unset): cap of the compaction summary; unset = min(0.8 × reserve, 16384). packages/coding-agent/src/session/context-settings.ts:337
- [x] EXT-329 (P2) `compaction.remoteEndpoint` (string; default unset): HTTP endpoint that performs compaction instead of the local summarizer. packages/coding-agent/src/session/context-settings.ts:351
- [ ] EXT-330 (P2) `compaction.v2RetainedMessageBudget` (number; default 64000): token budget of messages retained by remote streaming compaction v2. packages/coding-agent/src/session/context-settings.ts:357
- [ ] EXT-331 (P2) `compaction.idleEnabled` (boolean; default true): Compact context when idle exceeds threshold (warm-prefix methods run on the idle timer; prefix-free methods run on cold resumption). packages/coding-agent/src/session/context-settings.ts:364
- [ ] EXT-332 (P2) `compaction.idleMethodOrder` (array; default [...DEFAULT_IDLE_COMPACTION_METHOD_ORDER]): Preferred fallback order for idle compaction; prefix-free methods (such as shake, smolscan, snapcompact) defer to cold resumption while warm-prefix methods (remote, handoff, soft) run on the idle timer. packages/coding-agent/src/session/context-settings.ts:377
- [ ] EXT-333 (P2) `compaction.idleThresholdTokens` (number; default 200000): Token count above which idle compaction triggers. packages/coding-agent/src/session/context-settings.ts:392
- [ ] EXT-334 (P2) `compaction.idleTimeoutSeconds` (number; default 300): Seconds to wait while idle before compacting; with a 1-hour prompt cache, compaction instead runs just before the cache expires. packages/coding-agent/src/session/context-settings.ts:415
- [x] EXT-335 (P2) `compaction.supersedeReads` (boolean; default true): Prune older read results when the same file is read again (cache-aware, runs every turn). packages/coding-agent/src/session/context-settings.ts:436
- [x] EXT-336 (P2) `compaction.dropUseless` (boolean; default true): Prune tool results flagged contextually useless (no matches, timed-out waits) once consumed (cache-aware). packages/coding-agent/src/session/context-settings.ts:448
- [x] EXT-337 (P2) `compaction.spotlightTargetTokens` (number; default 64000): Target token budget for Spotlight contextual compaction and progressive trimming. packages/coding-agent/src/session/context-settings.ts:461
- [x] EXT-338 (P2) `snapcompact.systemPrompt` (enum {"none", "agents-md", "all"}; default "none"): Experimental: render selected system prompt text as dense PNG image(s) and attach to the first user message (vision models only). Saves tokens; loses prompt caching for imaged text. packages/coding-agent/src/session/context-settings.ts:516
- [ ] EXT-339 (P2) `snapcompact.toolResults` (boolean; default false): Experimental: render large tool results, the newest one included, as dense PNG image(s) instead of text (vision models only). Saves tokens on accumulated search and command output; read results stay text unless the model is known to edit exactly from images. packages/coding-agent/src/session/context-settings.ts:543
- [ ] EXT-340 (P2) `tools.textToolCallModels` (record; default {}): Per `provider/model-id`: whether calls it writes as text run, over `tools.textToolCalls`. Written by the consent prompt. packages/coding-agent/src/session/context-settings.ts:559
- [x] EXT-341 (P2) `tools.textToolCalls` (boolean; default false): Run tool calls a model writes as text instead of calling the tool: DeepSeek, Kimi K2 and Qwen-on-Ollama calls, tool calling for models without tool support (see Tool Calling Mode), and edit payloads written in a reply. Danger: a file, web page or image can get the model to write out a call, and omp cannot tell it from one the model meant. Off, such calls are reported as failed and the first one … (full rule at the cited line). packages/coding-agent/src/session/context-settings.ts:565
- [ ] EXT-342 (P2) `tools.format` (enum { "auto", "native", "glm", "hermes", "kimi", "xml", "anthropic", "deepseek", "harmony", "qwen3", "gemini", "gemma", "minimax", }; default "auto"): Controls how tools are exposed to the model. Auto uses provider-native tool calls unless the selected model is marked as not supporting them, then falls back to the GLM owned dialect. Native forces provider-native tools; the other values force the named owned dialect. packages/coding-agent/src/session/context-settings.ts:579
- [ ] EXT-343 (P2) `snapcompact.shape` (enum {"auto", ...SHAPE_VARIANT_NAMES}; default "auto"): Grid layout for compaction archives and inline images. Auto picks a layout tuned for the current model. Imaging requires one installed font that covers the text. packages/coding-agent/src/session/context-settings.ts:626
- [ ] EXT-344 (P2) `branchSummary.enabled` (boolean; default false): Prompt to summarize when leaving a branch. packages/coding-agent/src/session/context-settings.ts:733
- [x] EXT-345 (P2) `branchSummary.reserveTokens` (number; default 16384): tokens reserved when summarizing an abandoned branch. packages/coding-agent/src/session/context-settings.ts:745

### Settings keys: memory-backend

- [x] EXT-346 (P2) `memory.backend` (enum {"off", "local", "hindsight", "mnemopi", "sharpshooter"}; default "off"; reset to default for rpc/acp): Off, local summary pipeline, Mnemopi SQLite, Hindsight remote memory, or Sharpshooter. packages/coding-agent/src/memory-backend/settings.ts:12

### Settings keys: memories

- [x] EXT-347 (P3) `memories.enabled` (boolean; default false; reset to default for rpc/acp): legacy local-memory flag, only read for migration to `memory.backend`. packages/coding-agent/src/memories/settings.ts:10
- [x] EXT-348 (P3) `memories.maxRolloutsPerStartup` (number; default 64): most past sessions processed by memory extraction per start. packages/coding-agent/src/memories/settings.ts:17
- [x] EXT-349 (P3) `memories.maxRolloutAgeDays` (number; default 30): sessions older than this are not extracted. packages/coding-agent/src/memories/settings.ts:23
- [x] EXT-350 (P3) `memories.minRolloutIdleHours` (number; default 12): a session must be idle this long before extraction. packages/coding-agent/src/memories/settings.ts:25
- [x] EXT-351 (P3) `memories.threadScanLimit` (number; default 300): most session files scanned for extraction. packages/coding-agent/src/memories/settings.ts:31
- [x] EXT-352 (P3) `memories.maxRawMemoriesForGlobal` (number; default 200): most raw memories fed into global consolidation. packages/coding-agent/src/memories/settings.ts:33
- [x] EXT-353 (P3) `memories.stage1Concurrency` (number; default 8): parallel stage-1 extraction jobs. packages/coding-agent/src/memories/settings.ts:39
- [x] EXT-354 (P3) `memories.stage1LeaseSeconds` (number; default 120): lease of one stage-1 job. packages/coding-agent/src/memories/settings.ts:41
- [x] EXT-355 (P3) `memories.stage1RetryDelaySeconds` (number; default 120): delay before a failed stage-1 job is retried. packages/coding-agent/src/memories/settings.ts:47
- [x] EXT-356 (P3) `memories.phase2LeaseSeconds` (number; default 180): lease of the consolidation job. packages/coding-agent/src/memories/settings.ts:53
- [x] EXT-357 (P3) `memories.phase2RetryDelaySeconds` (number; default 180): delay before failed consolidation is retried. packages/coding-agent/src/memories/settings.ts:59
- [ ] EXT-358 (P3) `memories.phase2HeartbeatSeconds` (number; default 30): heartbeat interval that renews the consolidation lease. packages/coding-agent/src/memories/settings.ts:65
- [ ] EXT-359 (P3) `memories.rolloutPayloadPercent` (number; default 0.7): share of the model context used for one session's payload. packages/coding-agent/src/memories/settings.ts:71
- [x] EXT-360 (P3) `memories.phase1InputTokenLimit` (number; default 4000): input token cap of stage-1 extraction. packages/coding-agent/src/memories/settings.ts:77
- [ ] EXT-361 (P3) `memories.fallbackTokenLimit` (number; default 16000): token cap used when the model's window is unknown. packages/coding-agent/src/memories/settings.ts:83
- [x] EXT-362 (P3) `memories.summaryInjectionTokenLimit` (number; default 5000): cap of the memory summary injected into the system prompt. packages/coding-agent/src/memories/settings.ts:89

### Settings keys: sharpshooter

- [x] EXT-363 (P3) `sharpshooter.model` (string; default unset): Model selector for extraction/consolidation, empty = smol role. packages/coding-agent/src/sharpshooter/settings.ts:7
- [x] EXT-364 (P3) `sharpshooter.minPromptLength` (number; default 16): prompts shorter than this are not considered. packages/coding-agent/src/sharpshooter/settings.ts:19
- [x] EXT-365 (P3) `sharpshooter.intervalMinutes` (number; default 5): minimum interval between consolidation runs. packages/coding-agent/src/sharpshooter/settings.ts:25
- [x] EXT-366 (P3) `sharpshooter.injectionTokenLimit` (number; default 15000): cap of sharpshooter text injected into the prompt. packages/coding-agent/src/sharpshooter/settings.ts:31

### Settings keys: autolearn

- [x] EXT-367 (P2) `autolearn.enabled` (boolean; default false): After the agent stops, nudge it to capture lessons to memory and create/enhance isolated managed skills. packages/coding-agent/src/autolearn/settings.ts:10
- [ ] EXT-368 (P2) `autolearn.autoContinue` (boolean; default false): When on, auto-run one private capture turn at stop (uses extra tokens). When off, only standing auto-learn guidance remains. packages/coding-agent/src/autolearn/settings.ts:23
- [x] EXT-369 (P2) `autolearn.minToolCalls` (number; default 5): fewest tool calls in a run before the capture nudge fires. packages/coding-agent/src/autolearn/settings.ts:38
- [x] EXT-370 (P2) `autolearn.maxTurns` (number; default 10): model requests allowed to one detached capture run. packages/coding-agent/src/autolearn/settings.ts:40

### Settings keys: mnemopi

- [x] EXT-371 (P3) `mnemopi.dbPath` (string; default unset): Optional SQLite DB path; a leading ~ is the home directory. Defaults to the agent memories directory. packages/coding-agent/src/mnemopi/settings.ts:8
- [x] EXT-372 (P3) `mnemopi.bank` (string; default unset): Optional shared bank base name. Per-project modes derive project-local banks from it. packages/coding-agent/src/mnemopi/settings.ts:22
- [x] EXT-373 (P3) `mnemopi.scoping` (enum {"global", "per-project", "per-project-tagged"}; default "per-project"): global = one shared bank; per-project = isolated bank per cwd; per-project-tagged = project-local writes plus global recall visibility. packages/coding-agent/src/mnemopi/settings.ts:35
- [x] EXT-374 (P3) `mnemopi.embeddingVariant` (enum {"en", "multilingual"}; default "en"): Local embedding model family. en = stronger English model; multilingual = cross-language model. Changing this rebuilds existing memory embeddings on next start. packages/coding-agent/src/mnemopi/settings.ts:67
- [x] EXT-375 (P3) `mnemopi.autoRecall` (boolean; default true): Recall local memories into the first turn of each session. packages/coding-agent/src/mnemopi/settings.ts:94
- [ ] EXT-376 (P3) `mnemopi.recallRelevance` (enum {"auto", "on", "off"}; default "off"): Ask the judge model role whether each automatically recalled memory is relevant to the task before injecting it. packages/coding-agent/src/mnemopi/settings.ts:107
- [x] EXT-377 (P3) `mnemopi.autoRetain` (boolean; default true): Retain completed conversation turns into local Mnemopi memory. packages/coding-agent/src/mnemopi/settings.ts:136
- [x] EXT-378 (P3) `mnemopi.polyphonicRecall` (boolean; default false): Fuse recall with graph, fact, vector and temporal voices so linked memories surface without a keyword match. packages/coding-agent/src/mnemopi/settings.ts:149
- [x] EXT-379 (P3) `mnemopi.enhancedRecall` (boolean; default false): Cache recall results for repeated and similar queries with identical options; any memory write clears it. packages/coding-agent/src/mnemopi/settings.ts:163
- [ ] EXT-380 (P3) `mnemopi.proactiveLinking` (boolean; default false): Ingest new memories into the episodic graph as they are stored, linking them to related entities and memories. packages/coding-agent/src/mnemopi/settings.ts:177
- [x] EXT-381 (P3) `mnemopi.noEmbeddings` (boolean; default false): Force deterministic FTS-only recall instead of vector embeddings. packages/coding-agent/src/mnemopi/settings.ts:191
- [x] EXT-382 (P3) `mnemopi.embeddingModel` (string; default unset; env MNEMOPI_EMBEDDING_MODEL (fallback only)): Advanced: explicit embedding model id that overrides the variant. Leave empty to use mnemopi.embeddingVariant. packages/coding-agent/src/mnemopi/settings.ts:204
- [x] EXT-383 (P3) `mnemopi.embeddingApiUrl` (string; default unset): Optional OpenAI-compatible embedding endpoint passed to Mnemopi. packages/coding-agent/src/mnemopi/settings.ts:220
- [x] EXT-384 (P3) `mnemopi.embeddingApiKey` (string; default unset; credential, redacted): Optional embedding API key passed to Mnemopi. packages/coding-agent/src/mnemopi/settings.ts:233
- [x] EXT-385 (P3) `mnemopi.embeddingQueryPrefix` (string; default unset): Text prepended to recall queries before embedding, for instruction-tuned embedders (Qwen3-Embedding, E5); stored memories are embedded unchanged. packages/coding-agent/src/mnemopi/settings.ts:247
- [x] EXT-386 (P3) `mnemopi.embeddingInputType` (boolean; default false; env MNEMOPI_EMBEDDING_INPUT_TYPE (fallback only)): Send input_type (query for recall, passage for stored memories) with embedding API requests; NVIDIA NIM asymmetric embedders require it. packages/coding-agent/src/mnemopi/settings.ts:261
- [x] EXT-387 (P3) `mnemopi.denseMinCosine` (number; default unset; env MNEMOPI_DENSE_MIN_COSINE (fallback only)): floor for dense-vector similarity; unset uses the embedding family default. packages/coding-agent/src/mnemopi/settings.ts:277
- [x] EXT-388 (P3) `mnemopi.llmMode` (enum {"none", "smol", "remote"}; default "smol"): Use no LLM, an online model (the MEMORY role from /models, else TINY, else @smol), or a remote OpenAI-compatible endpoint. packages/coding-agent/src/mnemopi/settings.ts:285
- [x] EXT-389 (P3) `mnemopi.llmBaseUrl` (string; default unset): Optional OpenAI-compatible LLM endpoint for Mnemopi remote mode. packages/coding-agent/src/mnemopi/settings.ts:309
- [x] EXT-390 (P3) `mnemopi.llmApiKey` (string; default unset; credential, redacted): Optional LLM API key for Mnemopi remote mode. packages/coding-agent/src/mnemopi/settings.ts:322
- [x] EXT-391 (P3) `mnemopi.llmModel` (string; default unset): Optional LLM model name for Mnemopi remote mode. packages/coding-agent/src/mnemopi/settings.ts:336
- [x] EXT-392 (P3) `mnemopi.retainEveryNTurns` (number; default 4): retain the transcript every N turns. packages/coding-agent/src/mnemopi/settings.ts:349
- [x] EXT-393 (P3) `mnemopi.recallLimit` (number; default 8): most memories recalled per query. packages/coding-agent/src/mnemopi/settings.ts:351
- [x] EXT-394 (P3) `mnemopi.recallContextTurns` (number; default 3): recent turns used to build the recall query. packages/coding-agent/src/mnemopi/settings.ts:353
- [x] EXT-395 (P3) `mnemopi.recallMaxQueryChars` (number; default 4000): cap of the recall query length. packages/coding-agent/src/mnemopi/settings.ts:355
- [x] EXT-396 (P3) `mnemopi.injectionTokenLimit` (number; default 5000): cap of recalled text injected. packages/coding-agent/src/mnemopi/settings.ts:361
- [ ] EXT-397 (P3) `mnemopi.debug` (boolean; default false): debug logging of the mnemopi backend. packages/coding-agent/src/mnemopi/settings.ts:367

### Settings keys: hindsight

- [x] EXT-398 (P3) `hindsight.apiUrl` (string; default "http://localhost:8888"; env HINDSIGHT_API_URL (overrides all layers)): Hindsight server URL (Cloud or self-hosted). packages/coding-agent/src/hindsight/settings.ts:17
- [x] EXT-399 (P3) `hindsight.apiToken` (string; default unset; env HINDSIGHT_API_TOKEN (overrides all layers); credential, redacted): Bearer token for authenticated Hindsight servers. packages/coding-agent/src/hindsight/settings.ts:31
- [x] EXT-400 (P3) `hindsight.bankId` (string; default unset; env HINDSIGHT_BANK_ID (overrides all layers)): Memory bank identifier (default: project name). packages/coding-agent/src/hindsight/settings.ts:46
- [x] EXT-401 (P3) `hindsight.bankIdPrefix` (string; default unset): prefix put before the memory bank id. packages/coding-agent/src/hindsight/settings.ts:60
- [x] EXT-402 (P3) `hindsight.scoping` (enum {"global", "per-project", "per-project-tagged"}; default "per-project-tagged"; env HINDSIGHT_SCOPING (overrides all layers)): global = one shared bank; per-project = isolated bank per cwd; per-project-tagged = shared bank with project tags so global + project memories merge on recall. packages/coding-agent/src/hindsight/settings.ts:62
- [x] EXT-403 (P3) `hindsight.globalScope` (boolean; default false): Let retain and learn take scope: global, which stores a memory without the project tag so every project recalls it. Needs global or per-project-tagged scoping. packages/coding-agent/src/hindsight/settings.ts:96
- [x] EXT-404 (P3) `hindsight.bankMission` (string; default unset; env HINDSIGHT_BANK_MISSION (overrides all layers)): mission text set on the bank. packages/coding-agent/src/hindsight/settings.ts:110
- [x] EXT-405 (P3) `hindsight.retainMission` (string; default unset): mission text guiding what is retained. packages/coding-agent/src/hindsight/settings.ts:117
- [x] EXT-406 (P3) `hindsight.autoRecall` (boolean; default true; env HINDSIGHT_AUTO_RECALL (overrides all layers)): Recall memories on the first turn of each session. packages/coding-agent/src/hindsight/settings.ts:123
- [x] EXT-407 (P3) `hindsight.autoRetain` (boolean; default true; env HINDSIGHT_AUTO_RETAIN (overrides all layers)): Retain transcript every N turns and at session boundaries. packages/coding-agent/src/hindsight/settings.ts:137
- [x] EXT-408 (P3) `hindsight.retainMode` (enum {"full-session", "last-turn"}; default "full-session"; env HINDSIGHT_RETAIN_MODE (overrides all layers)): full-session = upsert one document per session, last-turn = chunked. packages/coding-agent/src/hindsight/settings.ts:151
- [x] EXT-409 (P3) `hindsight.retainEveryNTurns` (number; default 3; env HINDSIGHT_RETAIN_EVERY_N_TURNS (overrides all layers)): retain the transcript every N turns. packages/coding-agent/src/hindsight/settings.ts:174
- [x] EXT-410 (P3) `hindsight.retainOverlapTurns` (number; default 2): turns of overlap between retain chunks. packages/coding-agent/src/hindsight/settings.ts:181
- [x] EXT-411 (P3) `hindsight.retainContext` (string; default "omp"): context label sent with retained memories. packages/coding-agent/src/hindsight/settings.ts:187
- [x] EXT-412 (P3) `hindsight.conversationTags` (array; default []): tags attached to retained conversations. packages/coding-agent/src/hindsight/settings.ts:189
- [x] EXT-413 (P3) `hindsight.recallBudget` (enum {"low", "mid", "high"}; default "mid"; env HINDSIGHT_RECALL_BUDGET (overrides all layers)): recall effort level sent to Hindsight. packages/coding-agent/src/hindsight/settings.ts:195
- [x] EXT-414 (P3) `hindsight.recallMaxTokens` (number; default 1024; env HINDSIGHT_RECALL_MAX_TOKENS (overrides all layers)): cap of recalled tokens. packages/coding-agent/src/hindsight/settings.ts:203
- [x] EXT-415 (P3) `hindsight.recallContextTurns` (number; default 1; env HINDSIGHT_RECALL_CONTEXT_TURNS (overrides all layers)): recent turns used to build the recall query. packages/coding-agent/src/hindsight/settings.ts:210
- [x] EXT-416 (P3) `hindsight.recallMaxQueryChars` (number; default 800; env HINDSIGHT_RECALL_MAX_QUERY_CHARS (overrides all layers)): cap of the recall query length. packages/coding-agent/src/hindsight/settings.ts:217
- [x] EXT-417 (P3) `hindsight.recallTypes` (array; default ["world", "experience"]): memory types requested on recall. packages/coding-agent/src/hindsight/settings.ts:224
- [ ] EXT-418 (P3) `hindsight.debug` (boolean; default false; env HINDSIGHT_DEBUG (overrides all layers)): debug logging of the Hindsight backend. packages/coding-agent/src/hindsight/settings.ts:230
- [x] EXT-419 (P3) `hindsight.requestTimeoutMs` (number; default 30_000; env HINDSIGHT_REQUEST_TIMEOUT_MS (overrides all layers)): HTTP timeout of ordinary Hindsight requests. packages/coding-agent/src/hindsight/settings.ts:237
- [x] EXT-420 (P3) `hindsight.reflectTimeoutMs` (number; default 120_000; env HINDSIGHT_REFLECT_TIMEOUT_MS (overrides all layers)): timeout of reflect requests. packages/coding-agent/src/hindsight/settings.ts:244
- [x] EXT-421 (P3) `hindsight.recallTimeoutMs` (number; default 30_000; env HINDSIGHT_RECALL_TIMEOUT_MS (overrides all layers)): timeout of recall requests. packages/coding-agent/src/hindsight/settings.ts:251
- [x] EXT-422 (P3) `hindsight.retainTimeoutMs` (number; default 60_000; env HINDSIGHT_RETAIN_TIMEOUT_MS (overrides all layers)): timeout of retain requests. packages/coding-agent/src/hindsight/settings.ts:258
- [x] EXT-423 (P3) `hindsight.mentalModelsEnabled` (boolean; default true): Read curated reflect summaries (mental models) into developer instructions at boot. Loads existing models on the bank — does not write. Pair with hindsight.mentalModelAutoSeed to also auto-create the built-in seed set. packages/coding-agent/src/hindsight/settings.ts:265
- [x] EXT-424 (P3) `hindsight.mentalModelAutoSeed` (boolean; default true): At session start, create any built-in mental models (project-conventions, project-decisions, user-preferences) that do not yet exist on the bank. packages/coding-agent/src/hindsight/settings.ts:279
- [x] EXT-425 (P3) `hindsight.mentalModelMaxTokens` (number; default unset; env HINDSIGHT_MENTAL_MODEL_MAX_TOKENS (overrides all layers)): Server-side completion budget for reflect/refresh of auto-seeded mental models; overrides each built-in seed's `max_tokens` when set. Applied only when a model is created (seeding is create-only). packages/coding-agent/src/hindsight/settings.ts:310
- [x] EXT-426 (P3) `hindsight.mentalModelMaxRenderChars` (number; default 16_000): cap of rendered mental-model text in the prompt. packages/coding-agent/src/hindsight/settings.ts:329

### Settings keys: rules injection (TTSR)

- [x] EXT-427 (P2) `ttsr.enabled` (boolean; default true): Interrupt the agent mid-stream when output matches rule patterns (Time-Traveling Stream Rules). packages/coding-agent/src/export/ttsr-settings.ts:8
- [x] EXT-428 (P2) `ttsr.judge` (enum {"auto", "on", "off"}; default "auto"): Ask the judge model role each `question` rule about completed replies, reasoning, and tool calls; a yes injects the rule as a warning. packages/coding-agent/src/export/ttsr-settings.ts:20
- [x] EXT-429 (P2) `ttsr.contextMode` (enum {"discard", "keep"}; default "discard"): What to do with partial output when TTSR triggers. packages/coding-agent/src/export/ttsr-settings.ts:43
- [x] EXT-430 (P2) `ttsr.interruptMode` (enum {"never", "prose-only", "tool-only", "always"}; default "always"): When to interrupt mid-stream vs inject warning after completion. packages/coding-agent/src/export/ttsr-settings.ts:56
- [x] EXT-431 (P2) `ttsr.repeatMode` (enum {"once", "after-gap"}; default "once"): How rules can repeat: once per session or after a message gap. packages/coding-agent/src/export/ttsr-settings.ts:75
- [x] EXT-432 (P2) `ttsr.repeatGap` (number; default 10): Messages before a rule can trigger again. packages/coding-agent/src/export/ttsr-settings.ts:88
- [x] EXT-433 (P2) `ttsr.builtinRules` (boolean; default true): Load the default rules shipped with the agent (override individually with ttsr.disabledRules). packages/coding-agent/src/export/ttsr-settings.ts:107
- [x] EXT-434 (P2) `ttsr.disabledRules` (array; default [] as string[]): Rule names to ignore entirely (applies to bundled defaults and your own rules). packages/coding-agent/src/export/ttsr-settings.ts:119

### Settings keys: edit

- [x] EXT-435 (P1) `edit.mode` (enum {...EDIT_MODES, "magic", "none"} as const satisfies readonly EditModeSetting[]; default "sloppy"; env PI_EDIT_VARIANT (overrides all layers)): Select the edit tool variant (sloppy, replace, patch, hashline, or apply_patch); magic takes described changes that a fast model writes; none removes the edit tool and keeps bash enabled. packages/coding-agent/src/edit/settings.ts:44
- [ ] EXT-436 (P2) `edit.magic.model` (string; default unset): Model selector or role alias (@slow) for the model that applies magic-mode changes, empty = smol role. packages/coding-agent/src/edit/settings.ts:61
- [x] EXT-437 (P2) `edit.modelVariants` (record; default {}): Per-model edit variant: model-selector substring (case-insensitive) → edit mode. Config-file only. packages/coding-agent/src/edit/settings.ts:75
- [x] EXT-438 (P2) `edit.fuzzyMatch` (boolean; default true; env PI_EDIT_FUZZY (overrides all layers)): Accept high-confidence fuzzy matches for whitespace differences. packages/coding-agent/src/edit/settings.ts:86
- [x] EXT-439 (P2) `edit.fuzzyThreshold` (number; default 0.95; env PI_EDIT_FUZZY_THRESHOLD (overrides all layers)): Similarity threshold (0-1) for accepting fuzzy matches. packages/coding-agent/src/edit/settings.ts:99
- [ ] EXT-440 (P2) `edit.streamingAbort` (boolean; default false): Abort streaming edit tool calls when patch preview fails. packages/coding-agent/src/edit/settings.ts:124
- [ ] EXT-441 (P2) `edit.recoverInlineEdits` (boolean; default true): For models that write tool calls as text, run edit payloads the model writes as plain text by converting them into edit tool calls. Follows Dangerously Enable In-Band Text Tool Calls, and shares its warning. packages/coding-agent/src/edit/settings.ts:136
- [x] EXT-442 (P2) `edit.blockAutoGenerated` (boolean; default true): Prevent editing of files that appear to be auto-generated (protoc, sqlc, swagger, etc.). packages/coding-agent/src/edit/settings.ts:149
- [x] EXT-443 (P2) `edit.enforceSeenLines` (boolean; default true): Reject edits anchored on lines a prior read/search never displayed in full. packages/coding-agent/src/edit/settings.ts:161
- [ ] EXT-444 (P2) `edit.blackbox.enabled` (boolean; default false): Append full before/after source when an edit introduces an AST parse failure. packages/coding-agent/src/edit/settings.ts:173
- [ ] EXT-445 (P2) `edit.autoRepair.enabled` (boolean; default false): When an edit breaks a file's AST parse, ask the smol model to fix the broken region (validated by re-parse; falls back to a warning). packages/coding-agent/src/edit/settings.ts:185

### Settings keys: tools

- [x] EXT-446 (P1) `read.defaultLimit` (number; default 300): Default number of lines returned when agent calls read without a limit. packages/coding-agent/src/tools/settings.ts:298
- [x] EXT-447 (P1) `tools.approval` (record; default {}): Per-tool approval policies. Set to 'allow' to auto-approve, 'prompt' to require confirmation, or 'deny' to block. Overrides are honored in every approval mode. packages/coding-agent/src/tools/settings.ts:432
- [x] EXT-448 (P1) `tools.approvalMode` (enum {"always-ask", "always-ask-cached", "write", "yolo"}; default "yolo"): Default approval behavior for tool calls. 'Always ask' auto-approves read-only tools only. 'Ask and remember' also asks before file reads, and can remember a file or folder. 'Write' auto-approves read and workspace-write tools. 'Yolo' auto-approves all tiers; user policy may still prompt or block. packages/coding-agent/src/tools/settings.ts:451
- [x] EXT-449 (P1) `tools.restrictedFolders` (array; default []): folders where every action asks, in every approval mode and regardless of remembered answers. packages/coding-agent/src/tools/settings.ts:523
- [x] EXT-450 (P1) `todo.enabled` (boolean; default true): Enable the todo tool for task tracking. packages/coding-agent/src/tools/settings.ts:578
- [x] EXT-451 (P1) `web_search.enabled` (boolean; default true): Enable the web_search tool for live web results. packages/coding-agent/src/tools/settings.ts:1270
- [x] EXT-452 (P1) `ask.enabled` (boolean; default true): Enable the ask tool for interactive user questions. packages/coding-agent/src/tools/settings.ts:1295
- [x] EXT-453 (P2) `tools.artifactSpillThreshold` (number; default 50): Tool output above this size is saved as an artifact; tail is kept inline. packages/coding-agent/src/tools/settings.ts:150
- [x] EXT-454 (P2) `tools.artifactTailBytes` (number; default 20): Amount of tail content kept inline when output spills to artifact. packages/coding-agent/src/tools/settings.ts:176
- [x] EXT-455 (P2) `tools.artifactHeadBytes` (number; default 20): Amount of head content kept inline alongside the tail when output spills to artifact (middle elision). 0 disables — keep tail only. packages/coding-agent/src/tools/settings.ts:198
- [x] EXT-456 (P2) `tools.outputMaxColumns` (number; default 768): Per-line byte cap for streaming tool outputs (bash, python, js eval) and `read`. Lines wider than this are ellipsis-truncated; remaining bytes up to the next newline are dropped. 0 disables. packages/coding-agent/src/tools/settings.ts:222
- [x] EXT-457 (P2) `tools.artifactTailLines` (number; default 500): Maximum lines of tail content kept inline when output spills to artifact. packages/coding-agent/src/tools/settings.ts:244
- [ ] EXT-458 (P2) `tools.artifactMaxBytes` (number; default 16): Maximum size of the artifact file saved for streaming tool output (bash, python, js eval). Larger output keeps its beginning (up to 3 MB) and its most recent remainder, with a truncation notice between them. 0 = unlimited. packages/coding-agent/src/tools/settings.ts:265
- [x] EXT-459 (P2) `readLineNumbers` (boolean; default false): Prepend line numbers to read tool output by default. packages/coding-agent/src/tools/settings.ts:286
- [x] EXT-460 (P2) `read.renderMarkdown` (boolean; default false): Render Markdown read results as formatted terminal Markdown previews instead of raw source. packages/coding-agent/src/tools/settings.ts:317
- [x] EXT-461 (P2) `read.summarize.enabled` (boolean; default true): Return structural code summaries when read is called without an explicit selector. packages/coding-agent/src/tools/settings.ts:329
- [x] EXT-462 (P2) `read.summarize.prose` (boolean; default false): Return structural summaries for Markdown and plain text reads. packages/coding-agent/src/tools/settings.ts:341
- [x] EXT-463 (P2) `read.summarize.minBodyLines` (number; default 4): Minimum multiline body or literal length before read summaries collapse it. packages/coding-agent/src/tools/settings.ts:353
- [x] EXT-464 (P2) `read.summarize.minCommentLines` (number; default 6): Minimum multiline block comment length before read summaries collapse it. packages/coding-agent/src/tools/settings.ts:365
- [x] EXT-465 (P2) `read.summarize.minTotalLines` (number; default 100): Files with fewer total lines are read verbatim instead of structurally summarized. packages/coding-agent/src/tools/settings.ts:377
- [x] EXT-466 (P2) `read.summarize.unfoldUntil` (number; default 50): BFS-unfold elidable spans until the summary is at least this many visible lines. 0 keeps only the outermost elisions. packages/coding-agent/src/tools/settings.ts:389
- [x] EXT-467 (P2) `read.summarize.unfoldLimit` (number; default 100): Hard ceiling on summary size while BFS-unfolding. An unfold whose revealed lines would exceed this is skipped (that span stays folded) and unfolding continues with the remaining spans. packages/coding-agent/src/tools/settings.ts:402
- [ ] EXT-468 (P2) `read.toolResultPreview` (boolean; default false): Render read tool results inline in the transcript instead of summary rows. packages/coding-agent/src/tools/settings.ts:415
- [ ] EXT-469 (P2) `tools.approvalKeys` (enum {"default", "strict"}; default "default"): Keys that answer an approval prompt. 'Strict' ignores Enter and leaves the arrow keys to the editor, so a habitual Enter cannot approve, deny, or send a half-written draft; approve with a click or the approve key (Ctrl+Enter), deny with Esc. packages/coding-agent/src/tools/settings.ts:494
- [ ] EXT-470 (P2) `toolInterceptor.enabled` (boolean; default false): Block tool calls that match interceptor patterns or judge questions before prompting for approval. packages/coding-agent/src/tools/settings.ts:545
- [x] EXT-471 (P2) `toolInterceptor.rules` (array; default ( Object.keys(toolInterceptorQuestionsFile) as DefaultToolInterceptorRuleId[] ).map(id => { const spec = toolInterceptorQuestionsFile[id]; layers prepend; path-scoped): rule objects (`pattern`/`question`, `message`, `flags`, `tools`, `threshold`, `whenPolicy`, `suggestedTool`) that block matching tool calls; validated with errors such as `toolInterceptor.rules entry must specify 'pattern' and/or 'question'`. packages/coding-agent/src/tools/settings.ts:565
- [x] EXT-472 (P2) `todo.reminders` (boolean; default true): Remind the agent about open todos before stopping and mid-run; off also disables mid-run nudges. packages/coding-agent/src/tools/settings.ts:590
- [x] EXT-473 (P2) `todo.remindersMax` (number; default 3): Maximum number of todo reminders before giving up. packages/coding-agent/src/tools/settings.ts:602
- [x] EXT-474 (P2) `todo.midRunNudges` (enum {"off", "capped", "backoff"}; default "capped"): Requires Todo Reminders. How often a long turn is reminded to update its todo list while it keeps changing things. packages/coding-agent/src/tools/settings.ts:620
- [x] EXT-475 (P2) `todo.eager` (enum {"default", "preferred", "always"}; default "default"): How strongly to push automatic todo-list creation after the first message. packages/coding-agent/src/tools/settings.ts:648
- [x] EXT-476 (P2) `todo.backend` (string; default "native"): Extension that the todo list is mirrored to; Native keeps it in the session only. packages/coding-agent/src/tools/settings.ts:673
- [ ] EXT-477 (P2) `tasks.todoClearDelay` (number; default 60): Delay before completed or abandoned todos are removed from the todo widget. packages/coding-agent/src/tools/settings.ts:686
- [x] EXT-478 (P2) `glob.enabled` (boolean; default true): Enable the glob tool for glob-based file lookup. packages/coding-agent/src/tools/settings.ts:708
- [x] EXT-479 (P2) `grep.enabled` (boolean; default true): Enable the grep tool for regex content search. packages/coding-agent/src/tools/settings.ts:720
- [x] EXT-480 (P2) `grep.contextBefore` (number; default 0): Lines of context before each grep match. packages/coding-agent/src/tools/settings.ts:732
- [x] EXT-481 (P2) `grep.contextAfter` (number; default 0): Lines of context after each grep match. packages/coding-agent/src/tools/settings.ts:751
- [x] EXT-482 (P2) `astGrep.enabled` (boolean; default false): Enable the ast_grep tool for structural AST search. packages/coding-agent/src/tools/settings.ts:771
- [x] EXT-483 (P2) `astEdit.enabled` (boolean; default true): Enable the ast_edit tool for structural AST rewrites. packages/coding-agent/src/tools/settings.ts:783
- [ ] EXT-484 (P2) `find.verifyModel` (string; default unset): Model selector (e.g. openrouter/liquid/d1-ultra) tried first for find's passage verification, before the judge role; filename and sketch ranking stay on the judge role. Unset: the judge role verifies too. packages/coding-agent/src/tools/settings.ts:795
- [x] EXT-485 (P2) `find.enabled` (enum {"auto", "on", "off"}; default "auto"): Enable the find tool: natural-language search for files and line ranges, judged by the judge model role. Auto enables it when the first usable judge is native. packages/coding-agent/src/tools/settings.ts:808
- [x] EXT-486 (P2) `act.enabled` (enum {"auto", "on", "off"}; default "auto"): Enable tab.act/tab.expect in browser use and win.act/win.expect in computer use: the judge model role picks the element an intent names, or checks the screen. Auto enables them when the first usable judge is native. packages/coding-agent/src/tools/settings.ts:831
- [x] EXT-487 (P2) `find.hitThreshold` (number; default unset): Verified-passage probability at or above which `find` reports a file as a hit, and the floor for the line ranges it lists. Unset keeps the cascade's built-in threshold (0.2), which suits TypeSafe Jev; other decision models calibrate differently, so a judge that scores unrelated passages high needs a higher one. packages/coding-agent/src/tools/settings.ts:859
- [x] EXT-488 (P2) `find.timeoutMs` (number; default 20_000): Wall-clock budget for one find tool call, in milliseconds (1000 to 600000). Raise it for a slow or serial judge; on expiry find returns the hits verified so far. packages/coding-agent/src/tools/settings.ts:880
- [x] EXT-489 (P2) `debug.enabled` (boolean; default true): Enable the debug tool for DAP-based debugging. packages/coding-agent/src/tools/settings.ts:911
- [ ] EXT-490 (P2) `media.enabled` (boolean; default true): Enable media in eval: images, speech and transcription, audio, video, 3D meshes, and hosted jobs. Available actions depend on local models and provider logins. packages/coding-agent/src/tools/settings.ts:954
- [x] EXT-491 (P2) `computer.enabled` (boolean; default false): Enable the scriptable host-desktop eval prelude (screenshots, input, accessibility). packages/coding-agent/src/tools/settings.ts:967
- [ ] EXT-492 (P2) `ratchet.enabled` (boolean; default false): Enable the ratchet eval/hillclimb prelude; /ratchet turns it on for the current session. packages/coding-agent/src/tools/settings.ts:979
- [x] EXT-493 (P2) `archive.enabled` (boolean; default true): Enable the read-only archive eval prelude: prompt history, recent projects, past sessions and recaps. packages/coding-agent/src/tools/settings.ts:991
- [x] EXT-494 (P2) `computer.display` (string; default "active"): Active window's display (active), all displays (all), or a native display id. packages/coding-agent/src/tools/settings.ts:1017
- [x] EXT-495 (P2) `computer.maxWidth` (number; default 3840): Maximum screenshot width in pixels. packages/coding-agent/src/tools/settings.ts:1029
- [x] EXT-496 (P2) `computer.maxHeight` (number; default 2400): Maximum screenshot height in pixels. packages/coding-agent/src/tools/settings.ts:1041
- [ ] EXT-497 (P2) `tools.agentCursorStyle` (enum {"raster", "umbra"}; default "raster"): Arrow style for computer use and the Chrome relay, independent of the terminal theme. packages/coding-agent/src/tools/settings.ts:1053
- [ ] EXT-498 (P2) `computer.agentCursor` (boolean; default true): Show a separate animated cursor where the agent points, clicks and drags (never moves your pointer; hidden from screenshots). Applies to the next desktop session. packages/coding-agent/src/tools/settings.ts:1070
- [x] EXT-499 (P2) `computer.takeover` (enum {"fallback", "foreground", "always", "refuse"}; default "fallback"): When window input takes over (the real pointer and keyboard; your Escape stops it) instead of running in the background. packages/coding-agent/src/tools/settings.ts:1083
- [x] EXT-500 (P2) `images.questionTimeoutMs` (number; default 300_000): Per-request timeout for the model call behind read's ?q= image questions and :transcript, in milliseconds. A stalled provider fails fast with a timeout error instead of blocking until manual abort. Set to 0 to disable the timeout. packages/coding-agent/src/tools/settings.ts:1123
- [x] EXT-501 (P2) `images.questionRouting` (enum {"auto", "active"}; default "auto"): Which model answers read's ?q= image questions and writes its :transcript of a recording. Auto sends images to the vision role, the default role, the active model, then any available vision model, possibly on another provider; recordings go to the active model, else only to a model you set for the vision or default role. Active only uses the active model and fails if it cannot. packages/coding-agent/src/tools/settings.ts:1143
- [x] EXT-502 (P2) `checkpoint.enabled` (boolean; default false): Enable the checkpoint and rewind tools for context checkpointing. packages/coding-agent/src/tools/settings.ts:1169
- [x] EXT-503 (P2) `fetch.enabled` (boolean; default true): Allow the read tool to fetch and process URLs. packages/coding-agent/src/tools/settings.ts:1182
- [x] EXT-504 (P2) `vault.enabled` (boolean; default false): Enable the vault:// internal URL for reading and editing Obsidian vault content via the Obsidian CLI. When disabled, vault:// resolution is refused and the vault:// entry is omitted from the system prompt. packages/coding-agent/src/tools/settings.ts:1194
- [x] EXT-505 (P2) `github.enabled` (boolean; default false): Enable the github tool (op-based dispatch for repository, issue, pull request, diff, search, checkout, push, and Actions watch workflows). packages/coding-agent/src/tools/settings.ts:1207
- [x] EXT-506 (P2) `gitlab.enabled` (boolean; default false): Enable the gitlab tool (op-based dispatch for project, file, issue, merge request, discussion, search, checkout, push, and CI pipeline workflows). packages/coding-agent/src/tools/settings.ts:1220
- [x] EXT-507 (P2) `github.cache.enabled` (boolean; default true): Cache forge overviews and diffs in ~/.omp/cache/github-cache.db. packages/coding-agent/src/tools/settings.ts:1233
- [x] EXT-508 (P2) `github.cache.softTtlSec` (number; default 300): Revalidate cached forge overviews after this many seconds; diffs check revisions on every live read. packages/coding-agent/src/tools/settings.ts:1245
- [x] EXT-509 (P2) `github.cache.hardTtlSec` (number; default 604800): Maximum age of cached forge rows and retained diff snapshots (seconds; default 7 days). packages/coding-agent/src/tools/settings.ts:1258
- [x] EXT-510 (P2) `security.enabled` (boolean; default false): Enable OMP-native security scan planning, execution, and the read-only security:// resource namespace. packages/coding-agent/src/tools/settings.ts:1282
- [x] EXT-511 (P2) `tools.intentTracing` (boolean; default true; env PI_INTENT_TRACING (overrides all layers)): Ask the agent to describe the intent of each tool call before executing it. Unset: on in the interactive TUI, off in print, RPC, ACP, and SDK sessions. packages/coding-agent/src/tools/settings.ts:1308
- [ ] EXT-512 (P2) `tools.abortOnFabricatedResult` (boolean; default true): With in-band tool calls, stop the model immediately when it starts hallucinating a tool result mid-turn. Disable to let the model finish generating and discard the fabricated continuation instead. packages/coding-agent/src/tools/settings.ts:1322
- [x] EXT-513 (P2) `tools.maxTimeout` (number; default 0): Maximum timeout in seconds the agent can set for any tool (0 = no limit). packages/coding-agent/src/tools/settings.ts:1335
- [ ] EXT-514 (P2) `async.maxJobs` (number; default 100; reset to default for rpc): most background jobs running at once. packages/coding-agent/src/tools/settings.ts:1355
- [x] EXT-515 (P2) `async.printWake` (boolean; default true): In print mode (-p, --mode json), keep running after the last prompt for managed job results and wake the session to handle them. Shell children left running with & do not hold the final answer. Off: print mode exits after its prompts, and slow bash/eval calls stay in the foreground. packages/coding-agent/src/tools/settings.ts:1366
- [x] EXT-516 (P2) `async.widgets` (boolean; default true): Draw a live widget for each running background job (charts, bars, status grids derived from its output) in the wait card, the jobs pill and the jobs sheet, and caption long shell commands with one line on what they do. The `widget` model role (default: `smol`) writes one spec and at most one caption per job; updates need no further model calls. packages/coding-agent/src/tools/settings.ts:1379
- [x] EXT-517 (P2) `wait.idleTimeout` (string; default "ladder"): How long `wait` blocks on the agent's own background jobs and services with nothing new before it returns a still-running snapshot. Ladder: 5s, then 4m for back-to-back waits. A duration: that one window every time. None: only a finished job or service, a message, steering, or an interrupt ends it. Waits for a reply keep the ladder. packages/coding-agent/src/tools/settings.ts:1413
- [x] EXT-518 (P2) `tools.commands` (boolean; default true): Mount rarely-used (discoverable) tools as bash commands with schema-derived `--help` instead of shipping their schemas on every request. Needs the bash tool: sessions without it keep every enabled tool top-level. Disable to expose every enabled tool top-level. packages/coding-agent/src/tools/settings.ts:1444
- [x] EXT-519 (P2) `tools.commandDocs` (enum {"inline", "builtins", "catalog"}; default "catalog"): Choose which mounted commands get their `--help` text inlined in the system prompt. Built-ins keeps core tools inline while MCP and extension tools stay on demand. packages/coding-agent/src/tools/settings.ts:1457
- [x] EXT-520 (P2) `tools.commandInline` (array; default []): When Tool Command Prompt Docs is Built-ins Only, also inline dynamic commands whose names match these glob patterns (for example mcp__context_mode_*). Catalog Only ignores this setting. packages/coding-agent/src/tools/settings.ts:1480
- [ ] EXT-521 (P2) `tools.commandNotices` (boolean; default false): Show a notice when MCP or extension tools are mounted or unmounted as commands; the model still learns of the change with its next prompt. packages/coding-agent/src/tools/settings.ts:1493
- [x] EXT-522 (P2) `browser.enabled` (boolean; default true): Enable the browser eval prelude and the headless browser fallback for URL reads. packages/coding-agent/src/tools/browser/settings.ts:7
- [x] EXT-523 (P2) `browser.cdpUrl` (string; default unset): Default HTTP CDP discovery endpoint (for example http://127.0.0.1:9222) to attach to instead of launching a browser. An explicit app on the tool call takes precedence. packages/coding-agent/src/tools/browser/settings.ts:19
- [ ] EXT-524 (P2) `browser.relay` (boolean; default false): drive the user's own Chrome tabs through the omp browser relay (PI_BROWSER_RELAY=0/1/only overrides); takes precedence over the CDP URL. packages/coding-agent/src/tools/browser/settings.ts:32
- [x] EXT-525 (P2) `browser.relayUrl` (string; default unset): Override local browser relay discovery, for example to reach a relay forwarded from another machine. packages/coding-agent/src/tools/browser/settings.ts:45
- [ ] EXT-526 (P2) `browser.relayBrowser` (enum {"auto", ...RELAY_BROWSER_IDS}; default "auto"): The browser `omp browser-relay install` registers the extension in and `omp browser-relay chill` restarts. Auto picks Google Chrome when installed, else the first supported browser found; a named browser that is not installed is reported, never replaced by another. packages/coding-agent/src/tools/browser/settings.ts:75 (Open: only `omp browser-relay` reads it, and the relay is not ported.)
- [x] EXT-527 (P2) `browser.headless` (boolean; default true): Run the browser without a window (disable to show it). omp's WebKit tabs gain or lose their windows at once where the engine ships its viewer (macOS); elsewhere a visible browser is Chromium, launched in the new mode by the next open. packages/coding-agent/src/tools/browser/settings.ts:99
- [ ] EXT-528 (P2) `browser.cmux` (boolean; default true): Use cmux WKWebView surfaces for browser automation when a cmux socket is available (not for subagents). Set PI_BROWSER_CMUX=0 or PI_BROWSER_CMUX=1 to override. packages/coding-agent/src/tools/browser/settings.ts:112 (Open: the backend for cmux is not ported.)
- [ ] EXT-529 (P2) `browser.tern` (boolean; default true): inside a Tern pane open browser tabs over omp's pane (PI_BROWSER_TERN overrides). packages/coding-agent/src/tools/browser/settings.ts:125 (Open: the backend for Tern is not ported.)
- [ ] EXT-530 (P2) `browser.webkit` (boolean; default true): use omp's headless WebKit engine instead of managed Chromium when installed (PI_BROWSER_WEBKIT overrides). packages/coding-agent/src/tools/browser/settings.ts:138 (Open: the WebKit engine's backend is not ported.)
- [ ] EXT-531 (P2) `browser.webkitPath` (string; default unset): omp's WebKit engine: its host executable, or an ABKit engine directory (which holds it as ABHost; ABHost.exe on Windows). If unset, omp runs the installed engine, ~/.o2/lib/abkit/ABHost (ABHost.exe on Windows). Supports ~. PI_BROWSER_WEBKIT_PATH overrides it. packages/coding-agent/src/tools/browser/settings.ts:151 (Open: see EXT-530.)
- [x] EXT-532 (P2) `browser.freezeOnTurnEnd` (boolean; default true): Freeze OMP-owned headless Chromium tabs when a turn settles so animated pages stop burning CPU/GPU while idle. WebKit tabs are not frozen: their pages keep animating until closed or reaped by browser.idleCloseSec. Tabs unfreeze automatically on next use; pass persist:true on open to opt a tab out. packages/coding-agent/src/tools/browser/settings.ts:164
- [x] EXT-533 (P2) `browser.idleCloseSec` (number; default 1800): Close OMP-owned headless browser tabs and Tern browser picture-in-pictures idle longer than this many seconds (0 = never; session dispose still reaps). Never touches relay/CDP/spawned browsers or other sessions' tabs. packages/coding-agent/src/tools/browser/settings.ts:177
- [x] EXT-534 (P2) `browser.screenshotDir` (string; default unset): Directory to save screenshots. If unset, screenshots go to a temp file. Supports ~. Examples: ~/Downloads, ~/Desktop, /sdcard/Download (Android). packages/coding-agent/src/tools/browser/settings.ts:196
- [x] EXT-535 (P3) `launch.enabled` (boolean; default true): Enable named bash services and proc:// supervision for shared long-running project processes. packages/coding-agent/src/tools/settings.ts:923
- [x] EXT-536 (P3) `launch.persist` (boolean; default false): services started by a run keep running after omp exits. packages/coding-agent/src/tools/settings.ts:939
- [ ] EXT-537 (P3) `launch.ownerNotifications` (boolean; default true): off registers started services without an owner, so no session gets their exit/notify events unless a `notify` regex is given. packages/coding-agent/src/tools/settings.ts:948 — built and tested in shell, nothing calls it yet.
- [x] EXT-538 (P3) `commit.enabled` (boolean; default true): Enable the commit eval prelude and /commit: commit only the lines this agent and its subagents wrote. packages/coding-agent/src/tools/settings.ts:1004
- [x] EXT-539 (P3) `dev.autoqa` (boolean; default true; env PI_AUTO_QA (overrides all layers)): Automated tool issue reporting (`report_issue`). On by default; the first report asks for consent, and denying it disables reporting until re-enabled explicitly. packages/coding-agent/src/tools/settings.ts:1506
- [x] EXT-540 (P3) `dev.autoqaPush.endpoint` (string; default "https://qa.omp.sh/v1/grievances"): Full URL receiving Auto QA JSON reports (default https://qa.omp.sh/v1/grievances). packages/coding-agent/src/tools/settings.ts:1520
- [x] EXT-541 (P3) `dev.autoqaPush.token` (string; default unset; credential, redacted): token for pushing automated QA reports. packages/coding-agent/src/tools/settings.ts:1532
- [x] EXT-542 (P3) `dev.autoqaConsent` (enum {"unset", "granted", "denied"}; default "unset"): User decision on sharing automatic `report_tool_issue` grievances. - `"unset"` — never asked; the first `report_tool_issue` invocation pops a consent dialog and persists the answer here. - `"granted"` — record and (when push is configured) ship grievances. - `"denied"` — silently no-op every `report_tool_issue` call. Owned by `packages/coding-agent/src/tools/report-tool-issue.ts` via the … (full rule at the cited line). packages/coding-agent/src/tools/settings.ts:1552

### Settings keys: ssh

- [x] EXT-543 (P2) `ssh.multiplexing` (boolean; default true; env PI_SSH_MULTIPLEXING (overrides all layers)): Share one OpenSSH ControlMaster connection per host for ssh:// reads, writes and probes. Disable to pass no ControlMaster/ControlPath/ControlPersist options, so ssh_config (or an ssh wrapper) applies unmodified and every call opens its own connection. packages/coding-agent/src/ssh/settings.ts:7

### Settings keys: lsp

- [x] EXT-544 (P1) `lsp.enabled` (boolean; default true): Language-server integration: the lsp tool, diagnostics on write/edit, and format on write (--no-lsp disables for the run). packages/coding-agent/src/lsp/settings.ts:8
- [ ] EXT-545 (P2) `lsp.lazy` (boolean; default true): Start language servers on first use (lsp tool or editing a matching file type) instead of at session startup. packages/coding-agent/src/lsp/settings.ts:21
- [ ] EXT-546 (P2) `lsp.shared` (boolean; default true): Start language servers through the per-project daemon broker. Each connection gets its own server. While another omp instance in the project is running, a released server stays warm and the next connection reuses it instead of cold-starting (falls back to private servers when unavailable). packages/coding-agent/src/lsp/settings.ts:34
- [x] EXT-547 (P2) `lsp.projectConfig` (boolean; default true): Load language-server definitions from the project (lsp.json/.lsp.* in the working directory, lsp.* under .omp/, .claude/ and other project config dirs, project-scoped plugins). Off: only user-level config applies. Project settings cannot set this. packages/coding-agent/src/lsp/settings.ts:47
- [x] EXT-548 (P2) `lsp.localBinaries` (boolean; default true): Prefer language-server binaries from project directories (node_modules/.bin, .venv/bin, venv/bin, vendor/bundle/bin, bin, …) over PATH. Off: servers resolve from PATH only. Project settings cannot set this. packages/coding-agent/src/lsp/settings.ts:62
- [x] EXT-549 (P2) `lsp.workspaceDiagnostics` (boolean; default true): lets lsp diagnostics of file "*" run project checkers (cargo check, tsc, go build, pyright); project settings cannot set it. packages/coding-agent/src/lsp/settings.ts:76
- [x] EXT-550 (P2) `lsp.formatOnWrite` (boolean; default false): Automatically format code files using LSP after writing. packages/coding-agent/src/lsp/settings.ts:98
- [x] EXT-551 (P2) `lsp.diagnosticsOnWrite` (boolean; default true): Return LSP diagnostics after writing code files. packages/coding-agent/src/lsp/settings.ts:110
- [x] EXT-552 (P2) `lsp.diagnosticsOnEdit` (boolean; default false): Return LSP diagnostics after editing code files. packages/coding-agent/src/lsp/settings.ts:122
- [x] EXT-553 (P2) `lsp.diagnosticsDeduplicate` (boolean; default true): Suppress post-edit LSP diagnostics already shown for a file; only surface new or changed ones. packages/coding-agent/src/lsp/settings.ts:134
- [x] EXT-554 (P2) `lsp.requestTimeout` (number; default 10): Seconds to wait for a language server's diagnostics, hover and other answers when the agent sets no timeout; late post-edit diagnostics wait at least this long. Raise it for servers that are slow on a cold start. The lsp tool's timeout argument can still raise or lower it per call. packages/coding-agent/src/lsp/settings.ts:146

### Settings keys: exec

- [x] EXT-555 (P1) `shellPath` (string; default unset): shell executable used by the bash tool instead of the detected one. packages/coding-agent/src/exec/settings.ts:114
- [x] EXT-556 (P1) `bash.enabled` (boolean; default true): Enable the bash tool for shell command execution. packages/coding-agent/src/exec/settings.ts:119
- [ ] EXT-557 (P2) `shellCommandPrefix` (string; default unset): Pi shell command prefix forwarded to legacy extensions; OMP's native shell does not apply it. packages/coding-agent/src/exec/settings.ts:117
- [x] EXT-558 (P2) `bash.allowCompoundCommands` (boolean; default false): Evaluate literal && chains per command; unmatched commands use normal bash approval policy and mode. packages/coding-agent/src/exec/settings.ts:131
- [ ] EXT-559 (P2) `bash.gitGuard` (boolean; default false): Refuse git commands that discard or move shared work in a repository's main checkout: stash, reset --hard or to another commit, rebase/merge/pull/cherry-pick/revert (except continuing or aborting an active one), commit --amend, non-dry-run clean, and checkout/switch/restore outside a merge or rebase conflict. In a non-bare linked worktree they run, saving uncommitted changes discarded by … (full rule at the cited line). packages/coding-agent/src/exec/settings.ts:144
- [x] EXT-560 (P2) `bash.patterns` (array; default []; layers prepend; path-scoped): Ordered bash command approval rules. Each item has match and approval fields; only '*' wildcards are supported. packages/coding-agent/src/exec/settings.ts:157
- [x] EXT-561 (P2) `bash.allowedEnvVars` (array; default []): Exact environment variable names allowed as leading KEY=VALUE prefixes when matching bash.patterns allow rules (no wildcards). Any value is accepted, so list only benign build/test variables; execution-altering variables (PATH, LD_PRELOAD, BASH_ENV, *_RUNNER, *_WRAPPER) allow arbitrary command execution. packages/coding-agent/src/exec/settings.ts:172
- [x] EXT-562 (P2) `bashInterceptor.enabled` (boolean; default false): Block shell commands that have dedicated tools. packages/coding-agent/src/exec/settings.ts:186
- [x] EXT-563 (P2) `bashInterceptor.patterns` (array; default [ { // `cat` that sends stdout to a file or reads a heredoc writes rather than // reads, also after leading redirects of other fds (`cat 2>err > out`); // the write rule below owns those forms. `cat 2… (copy the whole table); layers prepend; path-scoped): rules blocking bash commands that should use a dedicated tool; higher layers are prepended; entries may be directory-scoped. packages/coding-agent/src/exec/settings.ts:198
- [ ] EXT-564 (P2) `bash.direnv` (enum {"auto", "off"}; default "auto"): Load project environment variables with the embedded direnv builtin, honoring direnv's allow and deny rules. packages/coding-agent/src/exec/settings.ts:206
- [ ] EXT-565 (P2) `bash.direnvLoadTimeoutMs` (number; default 30_000): Max wait for embedded .envrc evaluation (a cold devenv shell can be slow); on timeout the session runs without its exports. packages/coding-agent/src/exec/settings.ts:220
- [x] EXT-566 (P2) `shellMinimizer.enabled` (boolean; default true): Compress verbose shell output (git, npm, cargo, etc.) before returning it to the agent. packages/coding-agent/src/exec/settings.ts:234
- [x] EXT-567 (P2) `shellMinimizer.settingsPath` (string; default unset): path of a minimizer filter settings file. packages/coding-agent/src/exec/settings.ts:246
- [x] EXT-568 (P2) `shellMinimizer.only` (array; default []): when non-empty, only these commands are minimized. packages/coding-agent/src/exec/settings.ts:252
- [x] EXT-569 (P2) `shellMinimizer.except` (array; default []): commands never minimized. packages/coding-agent/src/exec/settings.ts:258
- [x] EXT-570 (P2) `shellMinimizer.maxCaptureBytes` (number; default 4 * 1024 * 1024): largest output the minimizer captures before passing through. packages/coding-agent/src/exec/settings.ts:264
- [x] EXT-571 (P2) `shellMinimizer.sourceOutlineLevel` (enum {"default", "aggressive"}; default "default"): Source outline mode for cat/read of source files: default or aggressive. packages/coding-agent/src/exec/settings.ts:270
- [x] EXT-572 (P2) `shellMinimizer.legacyFilters` (boolean; default unset): force legacy filter behaviour on or off. packages/coding-agent/src/exec/settings.ts:283

### Settings keys: eval

- [x] EXT-573 (P2) `eval.py` (boolean; default true; env PI_PY (overrides all layers)): Allow the eval tool to dispatch Python cells to the IPython kernel. packages/coding-agent/src/eval/settings.ts:10
- [x] EXT-574 (P2) `eval.js` (boolean; default true; env PI_JS (overrides all layers)): Allow the eval tool to dispatch JavaScript cells to the in-process runtime. packages/coding-agent/src/eval/settings.ts:23
- [x] EXT-575 (P2) `eval.autoProvision` (boolean; default true): Automatically create the managed JavaScript eval package environment on first install. packages/coding-agent/src/eval/settings.ts:36
- [x] EXT-576 (P2) `eval.tools.enabled` (boolean; default false): Let eval cells define tools (@tool in Python, tool(fn) in JS) that task, agent(), and workpool() subagents can call. packages/coding-agent/src/eval/settings.ts:48
- [x] EXT-577 (P2) `eval.workpool.freshAgents` (boolean; default false): Spawn a new subagent for every workpool item instead of reusing workers or batching queued items. packages/coding-agent/src/eval/settings.ts:61
- [x] EXT-578 (P2) `eval.envPassthrough.names` (array; default []): Extra variable names Python kernels (and Python-hosted tool runtimes) inherit; provider API keys stay blocked. packages/coding-agent/src/eval/settings.ts:76
- [x] EXT-579 (P2) `eval.envPassthrough.prefixes` (array; default []): Extra variable-name prefixes Python kernels inherit; blank prefixes are ignored. packages/coding-agent/src/eval/settings.ts:83
- [x] EXT-580 (P2) `python.kernelMode` (enum {"session", "per-call"}; default "session"): Keep the IPython kernel alive across eval calls or start fresh each time. packages/coding-agent/src/eval/settings.ts:98
- [x] EXT-581 (P2) `python.interpreter` (string; default ""): Optional path to an exact Python executable. When set, automatic Python runtime discovery is skipped. packages/coding-agent/src/eval/settings.ts:111

### Settings keys: subagents

- [x] EXT-582 (P1) `task.disabledAgents` (array; default [] as string[]; reset to default for rpc/acp): agent names that cannot be spawned. packages/coding-agent/src/task/settings.ts:774
- [x] EXT-583 (P2) `task.isolation.enabled` (boolean; default false; reset to default for rpc/acp): Allow per-task isolation with `isolated: true`; tasks without it run in the shared checkout. packages/coding-agent/src/task/settings.ts:33
- [x] EXT-584 (P2) `isolation.backend` (enum {"auto", "apfs", "btrfs", "zfs", "reflink", "overlayfs", "projfs", "block-clone", "rcopy"}; default "auto"; reset to default for rpc/acp): Backend used for subagent isolation and worktree cloning. packages/coding-agent/src/task/settings.ts:46
- [x] EXT-585 (P2) `worktree.clone` (boolean; default true; reset to default for rpc/acp): New worktrees from `github pr_checkout` and `git worktree add` in bash start as a copy-on-write clone of the current checkout so ignored files carry over: build artifacts (node_modules, target) and also ignored secrets such as .env files and signing keys; falls back to a plain checkout when the filesystem cannot clone. packages/coding-agent/src/task/settings.ts:88
- [x] EXT-586 (P2) `worktree.cleanSource` (boolean; default false; reset to default for rpc/acp): When creating a worktree with `/wt`, reset tracked changes and remove untracked files from the original checkout after carrying them over. packages/coding-agent/src/task/settings.ts:102
- [x] EXT-587 (P2) `worktree.onStart` (enum {"off", "ask", "create"}; default "off"; reset to default for rpc/acp): Whether fresh interactive sessions start in a new linked worktree. packages/coding-agent/src/task/settings.ts:116
- [x] EXT-588 (P2) `worktree.onExit` (enum {"keep", "ask", "remove", "force"}; default "keep"; reset to default for rpc/acp): What to do on exit with worktrees created since omp started (on start or with `/wt`). packages/coding-agent/src/task/settings.ts:135
- [x] EXT-589 (P2) `task.isolation.apply` (boolean; default true; reset to default for rpc/acp): Automatically apply successful isolated task changes to the parent checkout; disable to retain patch or branch artifacts. packages/coding-agent/src/task/settings.ts:165
- [ ] EXT-590 (P2) `ovnfs.path` (string; default unset): ovnfs executable; unset looks for `ovnfs` on PATH. When it is found, ovnfs checkouts (copy-on-write views of a folder, ready in about a second at any size) serve every separate copy: the system prompt tells agents to open checkouts instead of git worktrees or copies, and with `isolation.backend` on auto, isolated subagents (when allowed) run in checkouts instead of native clones and `/wt` moves … (full rule at the cited line). packages/coding-agent/src/task/settings.ts:179
- [x] EXT-591 (P2) `task.isolation.merge` (enum {"patch", "branch"}; default "patch"; reset to default for rpc/acp): How isolated task changes are integrated (patch apply or branch merge). packages/coding-agent/src/task/settings.ts:206
- [x] EXT-592 (P2) `task.isolation.commits` (enum {"generic", "ai"}; default "generic"; reset to default for rpc/acp): Commit message style for nested repo changes (generic or AI-generated). packages/coding-agent/src/task/settings.ts:224
- [x] EXT-593 (P2) `worktree.base` (string; default unset): Base directory for agent-managed worktrees — task-isolation copies, `github` PR checkouts, and `omp worktree` cleanup all live here. Unset uses ~/.omp/wt. Must be an absolute or ~-relative path; relative paths are ignored. The OMP_WORKTREE_DIR env var overrides this. packages/coding-agent/src/task/settings.ts:242
- [x] EXT-594 (P2) `task.eager` (enum {"default", "preferred", "always"}; default "default"; reset to default for rpc/acp): How strongly to push the main agent to delegate work; subagents keep the model's own policy. packages/coding-agent/src/task/settings.ts:263
- [ ] EXT-595 (P2) `task.autoParallel` (enum {"off", "suggest", "on"}; default "off"; reset to default for rpc/acp): Ask the native judge resolved through the 'judge' role which parts of each new top-level prompt can run concurrently. Needs a native judge and the task tool; without them nothing is judged. packages/coding-agent/src/task/settings.ts:286
- [x] EXT-596 (P2) `task.batch` (boolean; default true; reset to default for rpc/acp): Switch the task tool to its batch shape: one call carries { context, tasks[] } — one subagent per item, with an optional per-item agent (defaulting to the session spawn-policy agent), per-item isolation, and a required shared context prepended to every assignment. Nonblocking agents return job IDs; blocking agents return inline. Disable to restore the flat single-spawn schema. packages/coding-agent/src/task/settings.ts:314
- [ ] EXT-597 (P2) `task.steps` (boolean; default false; reset to default for rpc/acp): Spawns take ordered `steps` instead of one `task`: the subagent gets the first step, then each next one once it finishes the previous; past 4 steps, earlier messages carry two or more. The last step's result is the task's result. packages/coding-agent/src/task/settings.ts:328
- [x] EXT-598 (P2) `task.structured` (boolean; default false): Expose outputSchema/schemaMode on the task tool and honor agent output schemas; a subagent with a schema returns its result through the yield tool, validated against it. Off: task subagents ignore schemas, except agents whose definition sets structured: true. A subagent without a schema has no yield tool and returns its final message. Eval agent()/workpool spawns always honor schemas. packages/coding-agent/src/task/settings.ts:342
- [ ] EXT-599 (P2) `task.speculativeLaunch` (boolean; default true): Start each batch subagent as soon as its tasks[] item finishes streaming instead of waiting for the whole task call. Launched agents are aborted if the finished call fails validation, is blocked, or its arguments change. Requires auto-allowed task approval and no extension tool lifecycle handlers. packages/coding-agent/src/task/settings.ts:355
- [x] EXT-600 (P2) `task.enableEffort` (boolean; default false): Expose the optional effort parameter on task spawns, allowing callers to override each subagent's thinking level. packages/coding-agent/src/task/settings.ts:368
- [x] EXT-601 (P2) `task.perCallModel` (enum {"off", "eval", "on"}; default "off"): Whether a subagent call may pick its model with one exact provider/model-id[@upstream][:level] selector. An @upstream pin is part of the model identity and is supported only by aggregators. Only models the configuration already routes to are accepted. Project settings can turn it off but not on, and never approve a model. packages/coding-agent/src/task/settings.ts:381
- [x] EXT-602 (P2) `task.perCallModelAllow` (array; default [] as string[]): Exact selectors: `provider/model-id`, including `@upstream` only for a pinned OpenRouter/Vercel route (e.g. `openrouter/x@y`). When set, a per-call model must also be listed here. Empty: every model the configuration grants. A project list can only narrow this one. packages/coding-agent/src/task/settings.ts:431
- [x] EXT-603 (P2) `task.maxConcurrency` (number; default 32; reset to default for rpc/acp): Maximum number of subagents running concurrently. packages/coding-agent/src/task/settings.ts:448
- [x] EXT-604 (P2) `task.workerThreads` (number; default 4; reset to default for rpc/acp): Maximum worker threads for subagents. Up to 8 concurrent subagents run on the main thread; at 9 one worker joins, and one more each time the count doubles (18, 36, 72). Workers stop a minute after no subagent is live in them; 0 keeps every subagent on the main thread. packages/coding-agent/src/task/settings.ts:482
- [x] EXT-605 (P2) `task.enableLsp` (boolean; default false): Run LSP formatting and diagnostics on subagent edits. Off by default to keep subagents cheap; the lsp tool stays available to them either way. packages/coding-agent/src/task/settings.ts:504
- [x] EXT-606 (P2) `task.crossInstance` (boolean; default true): Let other omp instances on this machine read agent outputs and send messages that can wake agents. packages/coding-agent/src/task/settings.ts:518
- [x] EXT-607 (P2) `task.peerMessaging` (boolean; default true): Let subagents message peers and the main agent. Off, subagents get no peer roster and can only report through their final result. packages/coding-agent/src/task/settings.ts:531
- [x] EXT-608 (P2) `task.maxRecursionDepth` (number; default 1; reset to default for rpc/acp): Subagent generations allowed, counting from this session: 0 disables subagents entirely, 1 lets this session spawn but not its subagents. packages/coding-agent/src/task/settings.ts:544
- [x] EXT-609 (P2) `task.maxRuntimeMs` (number; default 0): Hard wall-clock limit per subagent (ms). 0 disables it. Defense-in-depth against provider-side stream hangs that escape the inference-layer watchdog; triggers a normal subagent abort with a 'timed out' reason. packages/coding-agent/src/task/settings.ts:565
- [x] EXT-610 (P2) `task.pendingJobs` (enum {"handoff", "block"}; default "handoff"): What happens when a subagent finishes while background jobs it started are still running. packages/coding-agent/src/task/settings.ts:589
- [x] EXT-611 (P2) `task.completionProbe` (boolean; default true): Ask a working subagent, through a cached side request like /btw, to estimate how complete its task is: after 2, 5, 10 and 30 more minutes, then hourly. The estimate shows next to the subagent in wait and task views. Only subagents spawned by the main agent of an interactive session are asked; print, RPC, ACP and SDK runs never probe. packages/coding-agent/src/task/settings.ts:616
- [x] EXT-612 (P2) `task.agentIdleTtlMs` (number; default 420_000): How long an idle subagent stays live in memory before being parked to disk (ms). Parked agents are revived automatically when messaged or resumed. 0 turns the timer off; Max Idle Agents still applies. packages/coding-agent/src/task/settings.ts:629
- [x] EXT-613 (P2) `task.maxIdleAgents` (number; default 16): How many finished subagents stay live in memory at once. Beyond this, the ones idle longest are parked to disk right away, even before their idle TTL; they are revived automatically when messaged or resumed. 0 removes the limit. packages/coding-agent/src/task/settings.ts:642
- [x] EXT-614 (P2) `task.softRequestBudget` (number; default 200): Soft per-subagent request budget (assistant requests per run). Crossing it injects a wrap-up steering notice (see task.softRequestBudgetNotice); at 1.5x the budget the run is force-stopped and the agent must hand back its partial findings. 0 disables the guard. Bundled scout/sonic agents cap out at a lower built-in budget, so a value below that cap still applies to them. A … (full rule at the cited line). packages/coding-agent/src/task/settings.ts:655
- [x] EXT-615 (P2) `task.agentSoftRequestBudget` (record; default {}): map of agent name to soft limit of model requests. packages/coding-agent/src/task/settings.ts:695
- [x] EXT-616 (P2) `task.softRequestBudgetNotice` (boolean; default true): Inject one steering notice when a subagent crosses its soft request budget, asking it to wrap up before the 1.5x forced-yield stop. packages/coding-agent/src/task/settings.ts:702
- [x] EXT-617 (P2) `task.maxEffort` (enum of STANDARD_EFFORTS; default "max"): Maximum reasoning effort allowed for the task tool's per-spawn effort hint or a per-call model. An explicit `:level` is mapped through the model's effort aliases and clamped to the highest supported effort at or below this ceiling, and an omitted `:level` inherits the agent's thinking level capped at this value; cold revival re-applies the cap. Unset, `:inherit` and `:off` keep their existing … (full rule at the cited line). packages/coding-agent/src/task/settings.ts:715
- [x] EXT-618 (P2) `task.capEffortAtParent` (boolean; default true): Keep subagents from thinking harder than the session that spawned them: the parent's thinking level caps the child's own level, `effort` hints and later agent-originated effort changes, also after a revive, and a parent thinking `off` spawns its subagents with thinking off. Disable to let each subagent think at its own configured level. Explicit user effort changes (including a `^model:level` … (full rule at the cited line). packages/coding-agent/src/task/settings.ts:730
- [x] EXT-619 (P2) `task.maxEffortByModel` (record; default {}): Per-model effort ceiling: model-selector substring (case-insensitive) → effort. Config-file only. packages/coding-agent/src/task/settings.ts:744
- [x] EXT-620 (P2) `task.agentModelOverrides` (record; default {}; reset to default for rpc/acp): map of agent name to model selector replacing its frontmatter model. packages/coding-agent/src/task/settings.ts:781
- [x] EXT-621 (P2) `task.agentServiceTierOverrides` (record; default {}; reset to default for rpc/acp): map of agent name to service tier. packages/coding-agent/src/task/settings.ts:788
- [x] EXT-622 (P2) `task.agentCompactionThresholdOverrides` (record; default {}; reset to default for rpc/acp): map of agent name to compaction threshold. packages/coding-agent/src/task/settings.ts:796
- [x] EXT-623 (P2) `task.agentCacheRetentionOverrides` (record; default {}; reset to default for rpc/acp): map of agent name to prompt-cache retention. packages/coding-agent/src/task/settings.ts:804
- [x] EXT-624 (P2) `task.agentSpotlightOverrides` (record; default {}; reset to default for rpc/acp): map of agent name to Spotlight settings. packages/coding-agent/src/task/settings.ts:812
- [ ] EXT-625 (P2) `task.promptCacheFanout` (boolean; default false): Subagents started together on OpenAI GPT-5.6+ let the first one write their shared system prompt to the prompt cache; the others wait for its first output, then read it. packages/coding-agent/src/task/settings.ts:820
- [x] EXT-626 (P2) `task.agentAccountPools` (record; default {}; reset to default for rpc/acp): map of agent name to credential account pool. packages/coding-agent/src/task/settings.ts:833
- [x] EXT-627 (P2) `task.agentPrewalk` (record; default {} as Record<string; reset to default for rpc/acp): map of agent name to prewalk setting. packages/coding-agent/src/task/settings.ts:841
- [x] EXT-628 (P2) `task.agentMcp` (record; default {} as Record<string; reset to default for rpc/acp): Per-agent MCP servers (agent name → `mcp:` value: `"*"`, `"none"`, or server names), replacing the agent's frontmatter `mcp:` without unpacking it. Agents without an entry keep their frontmatter. packages/coding-agent/src/task/settings.ts:852
- [x] EXT-629 (P2) `task.agentPrewalkAuto` (record; default {} as Record<string; reset to default for rpc/acp): map of agent name to automatic-prewalk setting. packages/coding-agent/src/task/settings.ts:872
- [ ] EXT-630 (P2) `task.agentAdvisor` (record; default {} as Record<string; reset to default for rpc/acp): map of agent name to advisor setting. packages/coding-agent/src/task/settings.ts:879 — built and tested in catalog, nothing calls it yet.
- [x] EXT-631 (P2) `task.prewalk` (boolean; default false): Arm prewalk for the bundled generic `task` subagent: it starts on its resolved model, plans and begins the implementation, then hands off to the 'smol' role at its first edit/write. Per-agent overrides (task.agentPrewalk, configured from the /agents hub) and user agent `prewalk` frontmatter apply regardless of this toggle. packages/coding-agent/src/task/settings.ts:886
- [ ] EXT-632 (P2) `task.showResolvedModelBadge` (boolean; default false): Display the actual model ID used by each subagent in the task widget status line. packages/coding-agent/src/task/settings.ts:899

### Settings keys: plan-mode

- [x] EXT-633 (P2) `plan.enabled` (boolean; default true): Enable plan mode for read-only exploration and planning before execution. packages/coding-agent/src/plan-mode/settings.ts:12
- [x] EXT-634 (P2) `plan.defaultOnStartup` (boolean; default false): Automatically enter plan mode at the start of every new session. packages/coding-agent/src/plan-mode/settings.ts:24
- [x] EXT-635 (P2) `plan.autosave` (boolean; default false): Automatically save approved plans to disk when plan mode completes. packages/coding-agent/src/plan-mode/settings.ts:37
- [x] EXT-636 (P2) `plan.autosaveDir` (string; default unset): Directory for autosaved plans. Supports ~, absolute, and cwd-relative paths. Empty uses <project>/.omp/plans/. packages/coding-agent/src/plan-mode/settings.ts:50

### Settings keys: goals

- [x] EXT-637 (P2) `goal.enabled` (boolean; default true): Enable per-session goal mode and the hidden goal tool. packages/coding-agent/src/goals/settings.ts:3
- [x] EXT-638 (P2) `goal.statusInFooter` (boolean; default true): Show token budget alongside the goal indicator in the status line. packages/coding-agent/src/goals/settings.ts:15
- [x] EXT-639 (P2) `goal.continuationModes` (array; default ["interactive"]): run modes in which an active goal continues by itself. packages/coding-agent/src/goals/settings.ts:29

### Settings keys: titles

- [x] EXT-640 (P2) `title.icons` (enum {"nf+emoji", "emoji", "boring"}; default "nf+emoji"): Icon and short code that head new generated or /rename session titles. packages/coding-agent/src/utils/title-settings.ts:13
- [x] EXT-641 (P2) `title.generator` (enum {"fork", "tiny"}; default "fork"): What names an untitled session from the user's messages. packages/coding-agent/src/utils/title-settings.ts:35
- [ ] EXT-642 (P2) `title.refreshOnReplan` (boolean; default true): Refresh generated session titles after todo init replans unless the title was set by the user. packages/coding-agent/src/utils/title-settings.ts:57
- [ ] EXT-643 (P2) `title.refreshAfterPrompts` (number; default 0): Every this many operator prompts, ask the judge model whether a generated session title still fits the conversation, and regenerate it if not. packages/coding-agent/src/utils/title-settings.ts:69

### Settings keys: extensions and skills

- [x] EXT-644 (P1) `extensions` (array; default []): extra extension module paths loaded at startup. packages/coding-agent/src/extensibility/settings.ts:10
- [x] EXT-645 (P1) `disabledExtensions` (array; default []; layers append): `disabledExtensions` as configured: non-empty project and `--config` lists add to the global one. Read {@link cfgDisabledExtensions} for the ids actually disabled. packages/coding-agent/src/extensibility/settings.ts:16
- [x] EXT-646 (P1) `enabledExtensions` (array; default []; layers append): Ids kept enabled although a `disabledExtensions` list names them (e.g. a project re-enabling a global disable). packages/coding-agent/src/extensibility/settings.ts:24
- [x] EXT-647 (P1) `skills.enabled` (boolean; default true): master switch for skill discovery. packages/coding-agent/src/extensibility/settings.ts:52
- [x] EXT-648 (P1) `skills.enableSkillCommands` (boolean; default true): Register skills as /skill:name commands. packages/coding-agent/src/extensibility/settings.ts:54
- [x] EXT-649 (P2) `skills.registryUrl` (string; default "https://skills.omp.sh"): Skillshare registry used by `omp skill` to install, search, and publish skills (https://host[:port]). packages/coding-agent/src/extensibility/settings.ts:38
- [x] EXT-650 (P2) `skills.enableClaudeProject` (boolean; default true): load project .claude/skills. packages/coding-agent/src/extensibility/settings.ts:66
- [x] EXT-651 (P2) `skills.enablePiUser` (boolean; default true): load user omp/pi skills. packages/coding-agent/src/extensibility/settings.ts:72
- [x] EXT-652 (P2) `skills.enablePiProject` (boolean; default true): load project omp/pi skills. packages/coding-agent/src/extensibility/settings.ts:74
- [x] EXT-653 (P2) `skills.enableAgentsUser` (boolean; default true): load user .agents skills. packages/coding-agent/src/extensibility/settings.ts:76
- [x] EXT-654 (P2) `skills.enableAgentsProject` (boolean; default true): load project .agents skills. packages/coding-agent/src/extensibility/settings.ts:78
- [x] EXT-655 (P2) `skills.customDirectories` (array; default []): extra directories scanned for skills. packages/coding-agent/src/extensibility/settings.ts:84
- [x] EXT-656 (P2) `skills.ignoredSkills` (array; default []): skill-name patterns hidden. packages/coding-agent/src/extensibility/settings.ts:90
- [x] EXT-657 (P2) `skills.manualSkills` (array; default []): skill names usable only when the user invokes them, not listed to the model. packages/coding-agent/src/extensibility/settings.ts:96
- [x] EXT-658 (P2) `skills.includeSkills` (array; default []): when non-empty, only matching skills load. packages/coding-agent/src/extensibility/settings.ts:102
- [x] EXT-659 (P2) `commands.enableClaudeProject` (boolean; default true): Load commands from .claude/commands/. packages/coding-agent/src/extensibility/settings.ts:128
- [x] EXT-660 (P2) `commands.enableOpencodeProject` (boolean; default true): Load commands from .opencode/commands/. packages/coding-agent/src/extensibility/settings.ts:140
- [x] EXT-661 (P2) `extensionHandlers.toolCallTimeoutMs` (number; default 30_000): Positive finite active-work timeout for extension tool_call handlers; invalid values use 30000ms, and time awaiting OMP-owned dialogs does not count. packages/coding-agent/src/extensibility/settings.ts:152
- [ ] EXT-662 (P2) `extensionHandlers.modeControl` (boolean; default true): Let extensions enter and exit plan, vibe, precise, goal, and loop modes via ctx.sessionModes.set(); reading mode state stays available. packages/coding-agent/src/extensibility/settings.ts:165
- [ ] EXT-663 (P2) `extensionRenderers.assistantText` (boolean; default false): Let extensions change how assistant replies are drawn, redraw a reply in place, and receive clicks on their own links; the session, exports and model context keep the reply as written. packages/coding-agent/src/extensibility/settings.ts:178
- [ ] EXT-664 (P2) `extensionRenderers.transcriptPresenters` (boolean; default false): Let extensions draw transcript blocks such as tool calls in full, as one compact row, or hidden; the session, exports and model context are unchanged. packages/coding-agent/src/extensibility/settings.ts:191
- [x] EXT-665 (P2) `plugins.doctor.loadExtensions` (boolean; default false): Allow `omp plugin doctor` to import and initialize enabled plugins' extension modules. packages/coding-agent/src/extensibility/settings.ts:205

### Settings keys: web

- [x] EXT-666 (P2) `exa.enabled` (boolean; default true): Enable the Exa web search provider. packages/coding-agent/src/web/settings.ts:8
- [x] EXT-667 (P2) `exa.searchMode` (enum {"lite", "full"}; default "lite"): How Exa searches with an API key. packages/coding-agent/src/web/settings.ts:20
- [x] EXT-668 (P2) `exa.searchDelayMs` (number; default 1_000): Minimum delay between Exa web search requests in milliseconds; set 0 to disable pacing. packages/coding-agent/src/web/settings.ts:45
- [x] EXT-669 (P3) `searxng.endpoint` (string; default unset; env SEARXNG_ENDPOINT (fallback only)): Base URL of a self-hosted SearXNG instance used for web search. packages/coding-agent/src/web/settings.ts:58
- [x] EXT-670 (P3) `searxng.token` (string; default unset; env SEARXNG_TOKEN (fallback only); credential, redacted): bearer token for the SearXNG instance. packages/coding-agent/src/web/settings.ts:71
- [x] EXT-671 (P3) `searxng.basicUsername` (string; default unset; env SEARXNG_BASIC_USERNAME (fallback only)): basic-auth user for SearXNG. packages/coding-agent/src/web/settings.ts:79
- [x] EXT-672 (P3) `searxng.basicPassword` (string; default unset; env SEARXNG_BASIC_PASSWORD (fallback only); credential, redacted): basic-auth password for SearXNG. packages/coding-agent/src/web/settings.ts:87
- [x] EXT-673 (P3) `searxng.categories` (string; default unset): categories parameter of SearXNG searches. packages/coding-agent/src/web/settings.ts:95
- [x] EXT-674 (P3) `searxng.engines` (string; default unset): engines parameter of SearXNG searches. packages/coding-agent/src/web/settings.ts:97
- [x] EXT-675 (P3) `searxng.language` (string; default unset): language parameter of SearXNG searches. packages/coding-agent/src/web/settings.ts:99
- [x] EXT-676 (P3) `searxng.safesearch` (number; default unset): safesearch parameter of SearXNG searches. packages/coding-agent/src/web/settings.ts:101

### Settings keys: disasm

- [x] EXT-677 (P2) `disassembler.backend` (enum {"auto", "ghidra", "ida", "binja", "none"}; default "auto"): Backend for analysis selectors in read and eval's dsm namespace; bare executable reads show metadata only. Auto uses IDA Pro when installed, else Ghidra (downloaded on first analysis); Binary Ninja is used only when selected. packages/coding-agent/src/disasm/settings.ts:4
- [x] EXT-678 (P2) `disassembler.maxOpen` (number; default 4): Most databases open at once per project (each is a disasm unit in omp ps, labelled with its backend and binary); opening another evicts an unreferenced idle one. Close retained dsm handles when done. packages/coding-agent/src/disasm/settings.ts:44
- [x] EXT-679 (P2) `disassembler.idleCloseSec` (number; default 900): Save and close unreferenced databases idle longer than this many seconds (0 = never); retained dsm handles stay open. The exec namespace resets on reopen. packages/coding-agent/src/disasm/settings.ts:64

### Settings keys: ida

- [ ] EXT-680 (P3) `ida.python` (string; default ""): Python interpreter that can import ida_domain and idapro; empty auto-detects. packages/coding-agent/src/ida/settings.ts:8
- [x] EXT-681 (P3) `ida.installDir` (string; default ""): Directory containing libidalib, exported as IDADIR; empty auto-detects ($IDADIR, ida-config.json, standard install paths). packages/coding-agent/src/ida/settings.ts:21

### Settings keys: ghidra

- [x] EXT-682 (P3) `ghidra.installDir` (string; default ""): Ghidra 12+ install directory (contains Ghidra/application.properties); empty uses $GHIDRA_INSTALL_DIR, Homebrew, else a managed download under ~/.omp/ghidra. packages/coding-agent/src/ghidra/settings.ts:4
- [x] EXT-683 (P3) `ghidra.python` (string; default ""): Python interpreter that can import pyghidra; empty uses a managed venv built from the install's bundled wheels. packages/coding-agent/src/ghidra/settings.ts:18

### Settings keys: binja

- [x] EXT-684 (P3) `binja.installDir` (string; default ""): Directory containing the Binary Ninja core library, or the macOS .app bundle; empty uses $BN_INSTALL_DIR, the lastrun file in the Binary Ninja user folder, then the default install locations. packages/coding-agent/src/binja/settings.ts:8
- [ ] EXT-685 (P3) `binja.python` (string; default ""): Python 3 interpreter that can load the Binary Ninja API from the install's python directory; empty auto-detects. packages/coding-agent/src/binja/settings.ts:22

### Settings keys: MCP

- [x] EXT-686 (P1) `mcp.enableProjectConfig` (boolean; default true): Load .mcp.json/mcp.json from project root. packages/coding-agent/src/mcp/settings.ts:8
- [x] EXT-687 (P1) `mcp.startupTimeoutMs` (number; default 250): Wait this many milliseconds for initial MCP tool discovery; 0 waits until connections settle. packages/coding-agent/src/mcp/settings.ts:43
- [ ] EXT-688 (P1) `mcp.shared` (boolean; default true): Run MCP servers through the daemon so every omp instance shares one process per server and a cached tool catalog. Servers that hold a session keep one process per instance (falls back to private servers when unavailable). packages/coding-agent/src/mcp/settings.ts:55
- [x] EXT-689 (P2) `mcp.allowedServers` (array; default []): Session scope for MCP discovery: when non-empty, only the configured servers with these names load; every other discovered server is skipped. `--only-mcp` sets it for one run. packages/coding-agent/src/mcp/settings.ts:26
- [x] EXT-690 (P2) `mcp.acpServers` (array; default []): ACP sessions skip on-disk MCP discovery: the host owns MCP through `session/new.mcpServers`. Servers named here are still loaded from the on-disk configs into every ACP session, merged with the host's list (a host server of the same name wins). Empty: ACP loads only host servers. packages/coding-agent/src/mcp/settings.ts:37
- [ ] EXT-691 (P2) `mcp.idleStopMinutes` (number; default 5): Stop a shared MCP server after this many minutes without use; it restarts on the next request. packages/coding-agent/src/mcp/settings.ts:68
- [x] EXT-692 (P2) `mcp.evalNamespaces` (boolean; default false): Expose each MCP server as an eval global (github.create_issue(...)) instead of top-level tools or tool commands; servers over the namespace threshold get a namespace regardless. packages/coding-agent/src/mcp/settings.ts:80
- [x] EXT-693 (P2) `mcp.namespaceThreshold` (number; default 12): Present an MCP server with more than this many tools as one namespace — an eval global and an mcp-<server> bash command — grouping its tools by shared name prefixes (auth_*, cloud_*); 0 disables. packages/coding-agent/src/mcp/settings.ts:93
- [ ] EXT-694 (P2) `mcp.builtinTransforms` (boolean; default true): Skip recognized MCP servers that omp's own tools replace (Codex's node_repl while eval runs JavaScript). packages/coding-agent/src/mcp/settings.ts:106
- [x] EXT-695 (P2) `mcp.renderMarkdownResults` (boolean; default true): Render non-JSON MCP text results as Markdown in the transcript. packages/coding-agent/src/mcp/settings.ts:119
- [x] EXT-696 (P2) `mcp.notifications` (boolean; default false): Inject MCP resource updates into the agent conversation. packages/coding-agent/src/mcp/settings.ts:131
- [ ] EXT-697 (P2) `mcp.notificationDebounceMs` (number; default 500): Debounce window in milliseconds for MCP resource updates before injecting them into the conversation. packages/coding-agent/src/mcp/settings.ts:143

### Settings keys: blob-broker

- [ ] EXT-698 (P3) `images.urls.enabled` (boolean; default false): Publish outgoing images through the configured backend chain and send URL-fetching providers short URLs instead of inline base64. Falls back to inline automatically when every backend or a provider fetch fails. packages/coding-agent/src/blob-broker/settings.ts:25
- [ ] EXT-699 (P3) `images.urls.backends` (array; default ["provider-files", "tailscale", "cloudflared", "litterbox"]): Ordered destinations tried when publishing images for provider access. packages/coding-agent/src/blob-broker/settings.ts:38
- [x] EXT-700 (P3) `images.urls.options` (record; default {}): per-backend options of the image URL broker. packages/coding-agent/src/blob-broker/settings.ts:52
- [ ] EXT-701 (P3) `images.urls.credentials` (record; default {}; credential, redacted): per-backend credentials of the image URL broker. packages/coding-agent/src/blob-broker/settings.ts:58
- [ ] EXT-702 (P3) `images.urls.command` (string; default unset): Argv template for the command backend; {file} is the image path, {mime}/{ext} optional. The last URL printed on stdout is used (e.g. pasta -b -f {file}). packages/coding-agent/src/blob-broker/settings.ts:65
- [ ] EXT-703 (P3) `images.urls.publicBaseUrl` (string; default unset): Externally reachable base URL fronting the blob server (required for ssh, optional for direct). packages/coding-agent/src/blob-broker/settings.ts:78
- [ ] EXT-704 (P3) `images.urls.ttlHours` (number; default 72): Serving window for locally hosted image URLs, measured from the last time a conversation sent them; resuming a conversation re-arms the window at the same link. 0 keeps links alive while the broker runs. packages/coding-agent/src/blob-broker/settings.ts:90
- [ ] EXT-705 (P3) `images.urls.bindHost` (string; default "127.0.0.1"): Host the blob server binds to; loopback for tunnels, 0.0.0.0 for direct serving. packages/coding-agent/src/blob-broker/settings.ts:103
- [ ] EXT-706 (P3) `images.urls.sshTarget` (string; default unset): user@host destination for the ssh reverse forward. packages/coding-agent/src/blob-broker/settings.ts:115
- [ ] EXT-707 (P3) `images.urls.sshRemotePort` (number; default 8787): Remote listen port of the ssh reverse forward that your web server proxies to. packages/coding-agent/src/blob-broker/settings.ts:127

### Settings keys: secrets

- [x] EXT-708 (P1) `secrets.enabled` (enum {"auto", "on", "off"}; default "auto"): auto: obfuscate pasted and @s: secrets; on: also scan env vars, secrets.yml, and built-in credential patterns; off: disabled. packages/coding-agent/src/secrets/settings.ts:23

### Settings keys: stt

- [ ] EXT-709 (P2) `stt.enabled` (boolean; default false): Enable speech-to-text input via microphone. packages/coding-agent/src/stt/settings.ts:9
- [ ] EXT-710 (P2) `stt.language` (string; default "en"): Dictation source language as an ISO-639-1 code (`de`); empty auto-detects (local Whisper identifies it from the audio). packages/coding-agent/src/stt/settings.ts:22
- [ ] EXT-711 (P2) `stt.submitTrigger` (enum {"never", "release", "release-complete", "say-submit"}; default "never"): Choose when speech dictation automatically submits: Never, Release (2+ words), Release with complete sentence, or When I Say Submit. packages/coding-agent/src/stt/settings.ts:24

### Settings keys: collab

- [x] EXT-712 (P3) `collab.relayUrl` (string; default "wss://my.omp.sh"): Relay used by /collab (wss://host[:port]). packages/coding-agent/src/collab/settings.ts:9
- [x] EXT-713 (P3) `collab.webUrl` (string; default ""): Browser UI used by /collab links; empty derives from collab.relayUrl; explicit http:// is localhost-only. packages/coding-agent/src/collab/settings.ts:21
- [x] EXT-714 (P3) `collab.displayName` (string; default ""): Name shown to other collab participants (default: OS username). packages/coding-agent/src/collab/settings.ts:34
- [x] EXT-715 (P3) `collab.autoStart` (enum {"off", "view", "control"}; default "off"): Host every interactive session via collab.relayUrl as it starts and publish it to the local registry (omp collab list); rooms rotate on session switch. packages/coding-agent/src/collab/settings.ts:46

### Settings keys: commands

- [x] EXT-716 (P2) `share.serverUrl` (string; default "https://my.omp.sh/s"): Share viewer/upload base used by /share (encrypted blob upload + viewer; links are <base>/<id>#<key>). packages/coding-agent/src/commands/settings.ts:8
- [x] EXT-717 (P2) `share.store` (enum {"blob", "gist"}; default "blob"): Where /share uploads the encrypted session blob. packages/coding-agent/src/commands/settings.ts:21
- [x] EXT-718 (P2) `share.redactSecrets` (boolean; default true): Run the secret obfuscator over /share snapshots before upload (uses the secrets.* config). packages/coding-agent/src/commands/settings.ts:46

### Settings keys: stream

- [ ] EXT-719 (P3) `stream.serverUrl` (string; default "https://live.omp.sh"): Live stream server used by `omp stream` (https://host[:port]); viewers watch at <base>/<your Stencil username>. packages/coding-agent/src/stream/settings.ts:11
- [ ] EXT-720 (P3) `stream.redactPatterns` (array; default []): Additional regular expressions redacted from every streamed row, on top of env/secrets.yml values and built-in credential shapes. packages/coding-agent/src/stream/settings.ts:24

### Settings keys: commit

- [x] EXT-721 (P3) `commit.mapReduceEnabled` (boolean; default true): `omp commit` summarizes large diffs per file batch, then combines. packages/coding-agent/src/commit/settings.ts:7
- [x] EXT-722 (P3) `commit.mapReduceThreshold` (number; default 5000): diff size from which map-reduce is used. packages/coding-agent/src/commit/settings.ts:9
- [x] EXT-723 (P3) `commit.mapBatchTokenBudget` (number; default 16000): token budget of one map batch. packages/coding-agent/src/commit/settings.ts:11
- [x] EXT-724 (P3) `commit.cacheEnabled` (boolean; default true): cache commit analysis results. packages/coding-agent/src/commit/settings.ts:17
- [x] EXT-725 (P3) `commit.cacheTtlDays` (number; default 14): lifetime of cached analysis. packages/coding-agent/src/commit/settings.ts:19
- [x] EXT-726 (P3) `commit.changelogMaxDiffChars` (number; default 120000): diff characters given to changelog generation. packages/coding-agent/src/commit/settings.ts:21

### Settings keys: garbage collection

- [x] EXT-727 (P3) `gc.blobs` (boolean; default true): `omp gc` removes unreferenced blobs. packages/coding-agent/src/cli/gc-settings.ts:7
- [x] EXT-728 (P3) `gc.archive` (boolean; default true): `omp gc` archives cold sessions. packages/coding-agent/src/cli/gc-settings.ts:9
- [x] EXT-729 (P3) `gc.wal` (boolean; default true): `omp gc` checkpoints SQLite WAL files. packages/coding-agent/src/cli/gc-settings.ts:11
- [x] EXT-730 (P3) `gc.coldArchiveAfterDays` (number; default 30): age at which a session counts as cold. packages/coding-agent/src/cli/gc-settings.ts:13
- [x] EXT-731 (P3) `gc.retainNewestGlobal` (number; default 20): newest sessions never archived, overall. packages/coding-agent/src/cli/gc-settings.ts:15
- [x] EXT-732 (P3) `gc.retainNewestPerCwd` (number; default 10): newest sessions never archived, per working directory. packages/coding-agent/src/cli/gc-settings.ts:17
- [x] EXT-733 (P3) `gc.stale` (boolean; default false): also delete stale debug reports and collab replicas (opt-in). packages/coding-agent/src/cli/gc-settings.ts:21
- [x] EXT-734 (P3) `gc.staleRetainNewest` (number; default 20): newest stale items kept. packages/coding-agent/src/cli/gc-settings.ts:23
- [x] EXT-735 (P3) `gc.staleRetainDays` (number; default 30): stale items younger than this are kept. packages/coding-agent/src/cli/gc-settings.ts:25
- [x] EXT-736 (P3) `gc.compress` (boolean; default false): rewrite cold session files with filesystem transparent compression (opt-in). packages/coding-agent/src/cli/gc-settings.ts:29
- [ ] EXT-737 (P3) `gc.compressAfterDays` (number; default 7): idle days before compression. packages/coding-agent/src/cli/gc-settings.ts:31
- [x] EXT-738 (P3) `gc.strip` (boolean; default false): rewrite idle transcripts without provider replay data (opt-in). packages/coding-agent/src/cli/gc-settings.ts:35
- [x] EXT-739 (P3) `gc.stripAfterDays` (number; default 30): idle days before stripping. packages/coding-agent/src/cli/gc-settings.ts:37
- [ ] EXT-740 (P3) `gc.autoCompress` (boolean; default false): an interactive launch starts detached `omp gc --compress --apply` at most once a day. packages/coding-agent/src/cli/gc-settings.ts:41

### Settings keys: spotlight

- [x] EXT-741 (P3) `spotlight.experiment.enabled` (boolean; default false; env PI_SPOTLIGHT_EXPERIMENT (overrides all layers)): Shape tool output, rank find results, and compact context with Stencil Spotlight, logging each shaped result to the session. Off, nothing calls Spotlight. packages/coding-agent/src/spotlight/settings.ts:13
- [x] EXT-742 (P3) `spotlight.experiment.find` (boolean; default true; env PI_SPOTLIGHT_FIND (overrides all layers)): Whether `find` ranks candidate files with Spotlight when the experiment is on. packages/coding-agent/src/spotlight/settings.ts:28
- [x] EXT-743 (P3) `spotlight.experiment.holdout` (number; default 0.05; env PI_SPOTLIGHT_HOLDOUT (overrides all layers)): Share of would-be cuts held out at random: the model gets the unshaped (plain) result instead, and the trace records the cut it would have made, as the counterfactual for the cuts applied. packages/coding-agent/src/spotlight/settings.ts:39
- [x] EXT-744 (P3) `spotlight.experiment.scoreFree` (number; default 0.15; env PI_SPOTLIGHT_SCORE_FREE (overrides all layers)): Share of the results not held out that are shaped without Spotlight: the no-score fallback rules decide the cut, so score-free cuts against scored ones measure what Spotlight's ranking adds. packages/coding-agent/src/spotlight/settings.ts:51
- [x] EXT-745 (P3) `spotlight.experiment.tools` (array; default [ALL_TOOLS] as readonly string[]; env PI_SPOTLIGHT_TOOLS (overrides all layers)): The tools whose results the experiment shapes and journals, by name (`*`: every tool). A tool left out returns its plain result and is not journaled. packages/coding-agent/src/spotlight/settings.ts:63
- [x] EXT-746 (P3) `spotlight.url` (string; default Stencil cloud URL + /v1/spotlight; env STENCIL_SPOTLIGHT_URL_ENV (overrides all layers)): Spotlight service endpoint. packages/coding-agent/src/spotlight/settings.ts:92
- [x] EXT-747 (P3) `spotlight.model` (string; default "whiskers-latest"): Ranker used by Spotlight. For a custom endpoint, set its model ID in spotlight.model. packages/coding-agent/src/spotlight/settings.ts:100
- [x] EXT-748 (P3) `spotlight.thinking` (enum {"low", "med", "high", "max"}; default "med"): thinking option of Spotlight requests. packages/coding-agent/src/spotlight/settings.ts:114
- [x] EXT-749 (P3) `spotlight.timeoutMs` (number; default 5000): Budget of one Spotlight ranking inside a tool call; past it the call falls back to unranked rules. packages/coding-agent/src/spotlight/settings.ts:122

### Settings keys: perf

- [x] EXT-750 (P3) `dev.perfSampling` (boolean; default false; env PI_PERF_SAMPLING (overrides all layers)): While an agent run is active, CPU-profile every thread for 5-20 s at random intervals; the daemon aggregates CPU hotspots and event-loop stalls into perf/perf.db under the agent dir. packages/coding-agent/src/perf/settings.ts:8
- [ ] EXT-751 (P3) `dev.perfPush.endpoint` (string; default unset; env PI_PERF_PUSH_URL (overrides all layers)): Full URL that receives a summary of the CPU samples every 12 hours while Background CPU Sampling is on; needs the digest token too. It names omp's own functions, threads and times, never your projects, prompts or commands. packages/coding-agent/src/perf/settings.ts:23
- [ ] EXT-752 (P3) `dev.perfPush.token` (string; default unset; env PI_PERF_PUSH_TOKEN (overrides all layers); credential, redacted): Bearer token sent to the CPU sampling digest endpoint. packages/coding-agent/src/perf/settings.ts:38

### Settings keys: auxiliary models

- [x] EXT-753 (P2) `models.noJudge` (boolean; default false): Restrict judge calls to the active session's provider. packages/coding-agent/src/config/auxiliary-model-policy.ts:4
- [x] EXT-754 (P2) `models.noSpotlight` (boolean; default false): Restrict Spotlight calls to the active session's provider. packages/coding-agent/src/config/auxiliary-model-policy.ts:7
- [x] EXT-755 (P2) `models.offline` (boolean; default false): Apply both auxiliary-model provider restrictions. packages/coding-agent/src/config/auxiliary-model-policy.ts:10

### Settings keys: live

- [ ] EXT-756 (P3) `live.provider` (enum {"auto", "codex", "stencil"}; default "auto"): Service that runs live voice calls; live.endpoint overrides it. packages/coding-agent/src/live/settings.ts:16
- [ ] EXT-757 (P3) `live.model` (enum {STENCIL_LIVE_MODEL, STENCIL_VOICE_MODEL}; default "openai/gpt-live-1.1"): Voice model of live calls on Stencil Cloud; Codex and a custom live endpoint use their own. packages/coding-agent/src/live/settings.ts:45
- [ ] EXT-758 (P3) `live.voice` (string; default ""): Voice of realtime voice sessions, by id or name; empty uses the voice selected in your ChatGPT account (Stencil Cloud: marin, Grok Voice: eve). Stencil Cloud and a custom live endpoint take other names (set in config); Grok Voice speaks as eve under a name it lacks. packages/coding-agent/src/live/settings.ts:70
- [x] EXT-759 (P3) `live.inputDevice` (string; default unset): Microphone of live voice sessions on this machine, by device id; empty uses the system default. packages/coding-agent/src/live/settings.ts:84
- [x] EXT-760 (P3) `live.outputDevice` (string; default unset): Speaker of live voice sessions on this machine, by device id; empty uses the system default. packages/coding-agent/src/live/settings.ts:97
- [ ] EXT-761 (P3) `live.echoCancellation` (boolean; default true): Remove the call's own voice from this machine's microphone, so speakers work without headphones. packages/coding-agent/src/live/settings.ts:110
- [ ] EXT-762 (P3) `live.noiseSuppression` (boolean; default true): Suppress steady background noise in this machine's microphone during live calls. packages/coding-agent/src/live/settings.ts:122
- [ ] EXT-763 (P3) `live.autoGain` (boolean; default true): Level this machine's microphone volume automatically during live calls. packages/coding-agent/src/live/settings.ts:134
- [x] EXT-764 (P3) `live.endpoint` (string; default unset): Base URL of an OpenAI Realtime WebRTC-compatible server (e.g. http://127.0.0.1:8080/v1) used for live voice instead of Codex or Stencil Cloud; empty uses live.provider. packages/coding-agent/src/live/settings.ts:159
- [ ] EXT-765 (P3) `live.apiKey` (string; default unset; credential, redacted): Bearer key sent only to the live endpoint: a literal, an environment variable name, or !command. packages/coding-agent/src/live/settings.ts:173
- [ ] EXT-766 (P3) `live.sleepPrevention` (enum {"off", "idle", "display"}; default "off"): Keep the machine awake for the whole connected live call, including while listening and between turns; manual locking still works. packages/coding-agent/src/live/settings.ts:186
- [x] EXT-767 (P3) `live.idleStopMinutes` (number; default 10): End a live call whose audio runs on this machine or a Tern viewer after this many minutes without speech or agent work (a muted call still bills by the minute); 0 keeps calls open until you end them. packages/coding-agent/src/live/settings.ts:209

### Settings keys: tts

- [x] EXT-768 (P2) `tts.localVoice` (enum of TTS_LOCAL_VOICES.map(voice => voice.id) as readonly string[]; default "harper"): Phonon voice used by the local TTS backend (American/British, female/male). packages/coding-agent/src/tts/settings.ts:14
- [ ] EXT-769 (P2) `tts.localSpeed` (number; default 1): Speaking rate of the local TTS backend (media.speech.speak, omp say). 1 = normal; clamped to 0.8–1.3. packages/coding-agent/src/tts/settings.ts:28
- [ ] EXT-770 (P2) `speech.enabled` (boolean; default false): Speak the assistant's output aloud through the speakers as it streams. packages/coding-agent/src/tts/settings.ts:42
- [ ] EXT-771 (P2) `speech.cloud` (boolean; default false): Vocalize through the configured cloud speech models (openai-speech/xai-tts/xiaomi-tts) in modelRoles.speech and its fallbacks, sending each spoken segment to that endpoint. Off keeps vocalization on local Phonon. packages/coding-agent/src/tts/settings.ts:54
- [ ] EXT-772 (P2) `speech.mode` (enum {"all", "assistant", "yield"}; default "assistant"): What to speak: all = assistant messages + thinking; assistant = messages only; yield = only the final message at turn end. packages/coding-agent/src/tts/settings.ts:67
- [ ] EXT-773 (P2) `speech.enhanced` (boolean; default false): Rewrite assistant output into natural spoken prose with the tiny/smol model before synthesis (describes code, drops links and markdown). Falls back to mechanical cleanup on failure. packages/coding-agent/src/tts/settings.ts:86
- [ ] EXT-774 (P2) `speech.voice` (enum of TTS_LOCAL_VOICES.map(voice => voice.id) as readonly string[]; default "harper"): Phonon voice used when speaking the assistant's output aloud. packages/coding-agent/src/tts/settings.ts:99 — built and tested in voice, nothing calls it yet.
- [ ] EXT-775 (P2) `speech.speed` (number; default 1): Speaking rate when reading the assistant's output aloud. 1 = normal; clamped to 0.8–1.3. packages/coding-agent/src/tts/settings.ts:113

### Secrets: modes, sources, secrets.yml

- [x] EXT-776 (P1) `secrets.enabled: auto` (default) does no startup scan: only pasted and `@s:` secrets are protected; `on` adds env, secrets.yml and built-in patterns; `off` disables paste detection, `@s:` and redaction. packages/coding-agent/src/secrets/settings.ts:19
- [x] EXT-777 (P2) Env scan (mode on): values of length ≥8 of variables whose name matches `(KEY|SECRET|TOKEN|PASSWORD|PASS|AUTH|CREDENTIAL|PRIVATE|OAUTH)(_|$)` (case-insensitive) become reversible plain secrets, deduplicated by value. packages/coding-agent/src/secrets/index.ts:185
- [x] EXT-778 (P2) Env scan also registers the password of any `scheme://user:pass@host` value regardless of name (≥8 chars), raw and percent-decoded. packages/coding-agent/src/secrets/index.ts:196
- [x] EXT-779 (P2) `<agentDir>/secrets.yml` and `<cwd>/.omp/secrets.yml` are YAML arrays; project entries replace global ones with equal `content`; untrusted projects load none. packages/coding-agent/src/secrets/index.ts:143
- [x] EXT-780 (P2) Entry fields `type: plain|regex`, `content`, `mode: obfuscate|replace` (default obfuscate), `replacement`, `flags`, `friendlyName`; invalid entries are skipped one by one with warnings such as `secrets.yml[0]: type must be "plain" or "regex"`, `content must be a non-empty string`, `invalid regex pattern`; non-array file: `secrets.yml must be a YAML array`; missing file is silent. packages/coding-agent/src/secrets/index.ts:287
- [x] EXT-781 (P2) Invalid `friendlyName` is dropped with a warning and the entry kept. packages/coding-agent/src/secrets/index.ts:271
- [x] EXT-782 (P2) Regex entries scan globally; `/pattern/flags` literal syntax merges with `flags`; matching is linear-time (no catastrophic backtracking). packages/coding-agent/src/secrets/regex.ts:17
- [x] EXT-783 (P3) A replace-mode regex without replacement that cannot produce a distinct 1–2 character redaction is rejected at load. packages/coding-agent/src/secrets/index.ts:343

### Secrets: placeholders and replacement

- [x] EXT-784 (P2) Obfuscate placeholders are `$$HASH$$`, `$$HASH:H$$` or `$$NAME_HASH:H$$`; HASH is 12 chars of `A-Z0-9` from HMAC-SHA256(install key, secret) first 8 bytes, base36 least-significant digit first. packages/coding-agent/src/secrets/placeholder.ts:261
- [x] EXT-785 (P2) Case hint: `:U` all upper, `:L` all lower, `:C` capitalised, `:M` mixed (ASCII letters only), omitted without letters. packages/coding-agent/src/secrets/placeholder.ts:295
- [x] EXT-786 (P2) friendlyName is uppercased, non-alphanumerics removed, capped at 32; dropped for a placeholder when it would reveal a secret value or match a secret regex. packages/coding-agent/src/secrets/placeholder.ts:38
- [x] EXT-787 (P2) Install key is 32 random bytes base64url (43 chars) in `secret-placeholder.key` (XDG state or `~/.omp/agent`), mode 0600, created exclusively; losers of the race wait up to 50×10 ms; a malformed file errors `secret placeholder key at <path> is invalid`; an unwritable path falls back to a process key with a warning. packages/coding-agent/src/secrets/index.ts:19
- [x] EXT-788 (P2) Obfuscate-mode plain values and regex matches shorter than 8 characters are ignored. packages/coding-agent/src/secrets/placeholder.ts:20
- [x] EXT-789 (P2) Replace mode substitutes `replacement` or a deterministic same-length value (`Z`/`ZZ` prefix) and is one-way; plain replacements apply longest content first. packages/coding-agent/src/secrets/replacement.ts:22
- [x] EXT-790 (P2) Default replace regex output never re-matches the regex (searches alternative characters, then whitespace fillers). packages/coding-agent/src/secrets/replacement.ts:96
- [x] EXT-791 (P2) Built-in credential patterns (GitHub/GitLab/OpenAI `sk-`, AWS AKIA/ASIA, Google AIza, Slack xox, npm_, Stripe, whsec_, hf_, SendGrid, JWT, Bearer token, PEM private key) are reversible regex entries evaluated after configured entries. packages/coding-agent/src/secrets/patterns.ts:47
- [x] EXT-792 (P2) A `$$` candidate that was not minted is left untouched; friendly-prefixed and bare forms both restore. packages/coding-agent/src/secrets/placeholder.ts:325

### Secrets: what is redacted and restored

- [x] EXT-793 (P2) All provider-bound message text, tool results, replayed history and compaction input are obfuscated; static system prompt, static tool definitions, images and file bytes are not. packages/coding-agent/src/secrets/message-transform.ts:181
- [x] EXT-794 (P2) Model tool arguments are deep-walked (values only, never keys) and placeholders restored just before execution. packages/coding-agent/src/secrets/message-transform.ts:18
- [x] EXT-795 (P2) Tool output is obfuscated before it reaches hooks, events and history. packages/coding-agent/src/secrets/message-transform.ts:443
- [x] EXT-796 (P2) Resumed sessions deobfuscate for display and re-obfuscate on replay; placeholders are stable across restarts. packages/coding-agent/src/session/session-provider-boundary.ts:206
- [x] EXT-797 (P2) Streaming output withholds a trailing run that could start a placeholder, so partial placeholders are never shown. packages/coding-agent/src/secrets/placeholder.ts:347
- [x] EXT-798 (P2) Native Responses replay plaintext fields are walked (message text, tool args/results, dynamic tool descriptions); encrypted reasoning, ids, tool names and images are not. packages/coding-agent/src/secrets/message-transform.ts:181
- [x] EXT-799 (P2) Keyed placeholders are sent to the model as short `SEC<n>` references valid for one request only, numbers not colliding with ones already in the text. packages/coding-agent/src/secrets/wire-aliases.ts:40
- [x] EXT-800 (P3) Raw SSE frames shown in diagnostics are masked line by line. packages/coding-agent/src/secrets/provider-stream.ts:68

### Secrets: paste detection, named secrets, CLI

- [x] EXT-801 (P2) A paste matching a credential pattern or URL password (≥8) asks a card `Secret detected` with field placeholder `ephemeral` (Enter blank = session only, name = save as `@s:<name>`), `Not a secret`, Esc pastes plain. packages/coding-agent/src/ui/overlays/panels/secret-paste-prompt.tsx:53
- [ ] EXT-802 (P2) A single token of 20–512 printable ASCII chars with ≥3 character classes (or ≥32 with digits+letters), entropy ≥3.6 and <2.5 chars per cl100k token counts as secret; UUIDs, hex digests of 32/40/64, emails, paths, URLs, readable names and placeholders do not. packages/coding-agent/src/secrets/detect.ts:125
- [x] EXT-803 (P2) A secret name that looks like a credential or embeds ≥8 chars of the value is refused. packages/coding-agent/src/secrets/detect.ts:183
- [x] EXT-804 (P2) Secret ids: lowercased, other chars to `-`, trimmed, max 64, must match `^[a-z0-9][a-z0-9._-]{0,63}$`; session-only ids are `e-` + 6 base36. packages/coding-agent/src/secrets/id.ts:3
- [ ] EXT-805 (P2) Saved secrets live in `agent.db` table `user_secrets(id,data,salt,created_at,updated_at)` (file 0600), AES-256-GCM sealed with the OS keychain key when available, plaintext otherwise. packages/coding-agent/src/secrets/store.ts:13
- [ ] EXT-806 (P2) `@s:<name>` completes from ids only; referencing it activates just that row for the session; unknown: `Unknown secret @s:<id> — add it with /secrets add <id> or omp secrets add <id>`. packages/coding-agent/src/session/agent-session.ts:4636
- [x] EXT-807 (P2) A resumed branch re-authorises the secrets referenced by its user messages and user skill prompts; other stored secrets stay unavailable. packages/coding-agent/src/secrets/session-secrets.ts:44
- [x] EXT-808 (P2) `/secrets [list|add|rm <name>|#<n>]` manages saved and session secrets with hidden input. packages/coding-agent/src/slash-commands/builtin-session.ts:416
- [x] EXT-809 (P2) `omp secrets [list]`, `add|set <name> [--stdin]`, `rm|delete <name>`, `rename <old> <new>`; values never accepted as arguments; hidden prompt `Secret value (input hidden): `; shows `storage: agent.db (OS keychain unavailable)` when unsealed. packages/coding-agent/src/commands/secrets.ts:8
- [x] EXT-810 (P2) Rename errors: `A secret with the new ID already exists.`, `Secret to rename was not found.`, `Invalid secret ID.`; empty value: `A secret value cannot be empty.` packages/coding-agent/src/secrets/store.ts:21
- [x] EXT-811 (P2) Turning protection off mid-session keeps handed-out placeholders resolving but obfuscates nothing new; registering then fails `Secret protection is disabled`. packages/coding-agent/src/secrets/session-secrets.ts:110

### Discovery: providers and merging

- [x] EXT-812 (P1) Providers have fixed priorities (native 100, omp-plugins 90, claude 80, agent-plugins 75, agents/claude-plugins/codex 70, opencode 55, agents-md/claude-md 10, custom-context 9, mcp-json/ssh-json 5, ssh-config 3, builtin-defaults 1); items load in parallel, deduplicate by capability key, highest priority wins, losers are marked shadowed. packages/coding-agent/src/capability/index.ts:216
- [ ] EXT-813 (P2) A failing provider adds warning `[<Provider>] Failed to load: <err>` and the others still load; invalid items warn `Invalid item at <path>: <reason>`. packages/coding-agent/src/capability/index.ts:148
- [ ] EXT-814 (P2) `disabledProviders` removes a whole source (context, MCP, commands, skills, hooks, tools, settings); ids share the list with model provider ids. packages/coding-agent/src/capability/index.ts:300
- [x] EXT-815 (P2) `disabledExtensions` ids (`context-file:<level>:<name>`, `skill:<n>`, `rule:<n>`, `mcp:<n>`, `hook:<type>:<tool>:<name>`, `tool:<n>`, `slash-command:<n>`, `prompt:<n>`, `instruction:<n>`, `extension-module:<n>`) drop single items before dedup, so a shadowed one takes its place. packages/coding-agent/src/capability/index.ts:186
- [x] EXT-816 (P2) Untrusted projects contribute no project-level items. packages/coding-agent/src/capability/index.ts:185
- [x] EXT-817 (P2) Project walks stop at the repository root (else home), never treat home, temp dirs or another user's `.omp` (one holding a foreign `agent/` dir) as a project. packages/coding-agent/src/discovery/builtin.ts:126

### Context files

- [x] EXT-818 (P1) Native: `<agentDir>/AGENTS.md` (user) and `AGENTS.md` in the nearest non-empty `.omp/` from cwd to repo root (project); no fallback to a farther `.omp`. packages/coding-agent/src/discovery/builtin.ts:880
- [x] EXT-819 (P1) Standalone `AGENTS.md` and `CLAUDE.md` load from every directory from cwd up to the repo root (to home when the repo is below home), skipping dot-directories and empty files. packages/coding-agent/src/discovery/helpers.ts:733
- [x] EXT-820 (P1) `.claude/CLAUDE.md` is read only from cwd's `.claude/`. packages/coding-agent/src/discovery/claude.ts:80
- [x] EXT-821 (P1) One user-level context file survives across providers; one project file per depth (cwd = 0), higher priority wins; different depths all load. packages/coding-agent/src/capability/context-file.ts:36
- [x] EXT-822 (P1) Context files are injected in the system prompt's project instructions (`<repo-rules>` in the default template); farther ancestors come before nearer ones. packages/coding-agent/src/system-prompt.ts:395
- [x] EXT-823 (P2) A farther file whose whole content is contained in a later closer file is dropped after import expansion. packages/coding-agent/src/system-prompt.ts:395
- [x] EXT-824 (P2) `.agent/AGENTS.md` and `.agents/AGENTS.md` load from project ancestors and home (under WSL also the Windows profile home). packages/coding-agent/src/discovery/agents.ts:270
- [x] EXT-825 (P2) `@path` tokens (at line start or after space/tab) expand inline relative to the importing file, `~` to home, `\\ ` is a space in the path, trailing `.,;:!?)]}"'` trimmed. packages/coding-agent/src/discovery/at-imports.ts:45
- [x] EXT-826 (P2) `@` imports are not expanded in fenced code or inline code; recurse up to 5 hops and 256 expansions; cycles in the chain and unreadable targets leave the literal token. packages/coding-agent/src/discovery/at-imports.ts:36
- [x] EXT-827 (P2) `contextFiles.extra` names load additively (beside the scope winner) from the same walk, the primary checkout of a linked worktree and the agent dir (not when the list comes from project config). packages/coding-agent/src/discovery/custom-context-files.ts:60
- [x] EXT-828 (P2) Task subagents never receive context files named `AGENTS.md` (any case); main sessions and advisors do. packages/coding-agent/src/system-prompt.ts:382
- [x] EXT-829 (P2) `SYSTEM.md` / `SYSTEM_TEMPLATE.md` from nearest `.omp` or agent dir (also `.agent(s)`) replace or template the system prompt; project beats user; empty template warns `Ignoring empty system prompt template at <path>`. packages/coding-agent/src/discovery/builtin.ts:262
- [x] EXT-830 (P2) `model-instructions/*.md` under config dirs add text only while a model matching their globs is active, at a named anchor; parse errors become warnings. packages/coding-agent/src/discovery/builtin.ts:640
- [ ] EXT-831 (P3) `instructions/*.md` (frontmatter `applyTo`) are discovered as instruction items. packages/coding-agent/src/discovery/builtin.ts:605

### Foreign tool config import

- [x] EXT-832 (P1) Claude Code: `.claude/skills/*/SKILL.md` (ancestors, not home), `.claude/commands/**/*.md`, `.claude/CLAUDE.md`, `.claude/.mcp.json` then `.claude/mcp.json` (first that declares servers wins). No `~/.claude` user files. packages/coding-agent/src/discovery/claude.ts:32
- [x] EXT-833 (P2) Nested Claude commands are also aliased `dir:name`; `commands.enableClaudeProject=false` disables them. packages/coding-agent/src/discovery/claude.ts:155
- [ ] EXT-834 (P2) Codex: `.codex/config.toml` `[mcp_servers.*]` (project) and `.codex/skills/`; unparsable TOML warns. packages/coding-agent/src/discovery/codex.ts:30
- [ ] EXT-835 (P2) Codex server mapping: `env_vars` forwarded from env, `env_http_headers`, `bearer_token_env_var` → `Authorization: Bearer`, `tool_timeout_sec`×1000, url → http, command → stdio, `enabled=false` kept as disabled, relative cwd rooted at `.codex`. packages/coding-agent/src/discovery/codex.ts:75
- [x] EXT-836 (P2) OpenCode: `opencode.json[c]` and `.opencode/opencode.json[c]` `mcp` (or `mcp.servers`) deep-merged by name in that order, `{env:X}` and `{file:path}` substituted (commented lines skipped). packages/coding-agent/src/discovery/opencode.ts:40
- [ ] EXT-837 (P2) OpenCode mapping: `local`→stdio, `remote`→http, command arrays split into command+args, `environment` or `env`, oauth fields copied. packages/coding-agent/src/discovery/opencode.ts:200
- [x] EXT-838 (P2) OpenCode `.opencode/skills/` and `.opencode/commands/*.md` (frontmatter name/description/`side`), gated by `commands.enableOpencodeProject`. packages/coding-agent/src/discovery/opencode.ts:240
- [x] EXT-839 (P2) Standalone project `mcp.json` / `.mcp.json` at cwd (priority 5) with `${VAR}` expansion; parse failure warns `Failed to parse JSON in <path>`. packages/coding-agent/src/discovery/mcp-json.ts:160
- [x] EXT-840 (P2) `${VAR}` and `${VAR:-default}` expand in server configs; unknown variables stay literal; default also applies to empty values. packages/coding-agent/src/discovery/helpers.ts:430
- [ ] EXT-841 (P2) `.agent(s)/{skills,rules,prompts,commands}` load from project ancestors and home. packages/coding-agent/src/discovery/agents.ts:110
- [x] EXT-842 (P3) SSH hosts come from managed omp `ssh.json` paths, cwd `ssh.json`/`.ssh.json` (`hosts` map with `host,username,port,compat,key|keyPath,description`; `Missing host for SSH entry: <n>`). packages/coding-agent/src/discovery/ssh.ts:25
- [x] EXT-843 (P3) SSH aliases also come from `~/.ssh/config` and `/etc/ssh/ssh_config` (Include up to 16 deep, wildcard and negated hosts skipped). packages/coding-agent/src/discovery/ssh-config.ts:12

### Rules and rulebook

- [x] EXT-844 (P1) Rules load from `.omp/rules/*.{md,mdc}` and `<agentDir>/rules`, plus `.agent(s)/rules`; name = file name without extension; first by priority wins per name. packages/coding-agent/src/discovery/builtin.ts:340
- [x] EXT-845 (P1) Frontmatter `alwaysApply: true` puts the body in the system prompt `<generic-rules>`; a `description` lists `- name (globs): description` in `<domain-rules>`, readable as `rule://<name>`; neither and no condition = unused. packages/coding-agent/src/capability/rule-buckets.ts:30
- [x] EXT-846 (P1) Top-level `RULES.md` (agent dir and nearest `.omp`) is always-apply whatever its frontmatter, named `RULES` and `RULES@project`. packages/coding-agent/src/discovery/builtin.ts:370
- [x] EXT-847 (P2) `enabled: false` removes a rule; `ttsr.disabledRules` drops names; `ttsr.builtinRules=false` drops bundled ones. packages/coding-agent/src/capability/rule-buckets.ts:57
- [x] EXT-848 (P2) `agents` frontmatter (globs, comma lists, `main`, `sub`) restricts a rule to matching agents. packages/coding-agent/src/capability/rule.ts:170
- [x] EXT-849 (P2) `condition` (regex, also legacy `ttsr_trigger`/`ttsrTrigger`), `astCondition`, `question` make a rule stream-triggered instead of listed. packages/coding-agent/src/capability/rule-buckets.ts:75
- [x] EXT-850 (P2) A `condition` that looks like a file glob (`*.rs`) becomes scope `tool:edit(glob)`, `tool:write(glob)` with condition `.*`. packages/coding-agent/src/capability/rule.ts:200
- [x] EXT-851 (P2) `scope` splits on top-level commas (parens/brackets/quotes respected, stray quotes stripped). packages/coding-agent/src/capability/rule.ts:100
- [x] EXT-852 (P2) `interruptMode` never|prose-only|tool-only|always and `repeatMode` once|after-gap|always are honoured; other values ignored. packages/coding-agent/src/discovery/helpers.ts:150
- [ ] EXT-853 (P2) Rule regexes are linear-time; a leading `(?i)`/`(?m)`/`(?s)` group is translated to flags. packages/coding-agent/src/capability/rule.ts:330
- [x] EXT-854 (P2) 26 bundled rules (go-*, rs-*, ts-*) ship at lowest priority and any same-named rule overrides them. packages/coding-agent/src/discovery/builtin-defaults.ts:12

### Skills

- [x] EXT-855 (P1) A skill is `<dir>/<name>/SKILL.md` (one level, symlinks followed, dot entries skipped) with frontmatter `name` (default dir name), `description`, `hide`, `disable-model-invocation`, `enabled`. packages/coding-agent/src/discovery/helpers.ts:330
- [x] EXT-856 (P1) Native skills come from `.omp/skills` in every ancestor up to repo root and `<agentDir>/skills`; without `description` they are skipped. packages/coding-agent/src/discovery/builtin.ts:310
- [x] EXT-857 (P1) The system prompt lists non-hidden skills as `- name: description` (description collapsed to one line, never cut) under `Matching skill → MUST read skill://<name> first.`. packages/coding-agent/src/extensibility/skill-descriptions.ts:549
- [x] EXT-858 (P1) `/skill:<name> args` injects the SKILL.md body without frontmatter using `prompts/skills/user-invocation.md` (body, baseDir, userArgs). packages/coding-agent/src/extensibility/skills.ts:1060
- [x] EXT-859 (P2) `/skill:` tokens are also recognised mid-message, not inside other slash commands or `!`/`$` execution drafts. packages/coding-agent/src/extensibility/skill-tokens.ts:8
- [x] EXT-860 (P2) `skills.enableSkillCommands=false` removes the `/skill:` commands. packages/coding-agent/src/extensibility/settings.ts:52
- [x] EXT-861 (P2) Same file reached twice (realpath) loads once; same name and identical body loads once; differing body is renamed `<plugin-or-provider>/<name>` (`~2`…) with warning `name collision: … available as "…"`. packages/coding-agent/src/extensibility/skills.ts:100
- [x] EXT-862 (P2) Registry-installed (skillshare) and `skills.customDirectories` skills take the bare name over others, which are renamed. packages/coding-agent/src/extensibility/skills.ts:140
- [x] EXT-863 (P2) `skills.includeSkills`/`ignoredSkills` are name globs; `manualSkills` hides matches from the model but keeps `skill://` and `/skill:`. packages/coding-agent/src/extensibility/skills.ts:330
- [x] EXT-864 (P2) Names containing a path separator are skipped with a warning. packages/coding-agent/src/discovery/helpers.ts:360
- [x] EXT-865 (P2) Explicit skill paths must exist and be a dir or `SKILL.md`: `Skill path does not exist`, `Skill file must be named SKILL.md`. packages/coding-agent/src/extensibility/skills.ts:260
- [x] EXT-866 (P2) Managed (auto-learn) skills in `<agentDir>/managed-skills` have lowest priority and never override an authored name; their descriptions are sanitised. packages/coding-agent/src/extensibility/skills.ts:470
- [ ] EXT-867 (P2) Skill set changes mid-session send a `skill-notice` listing only added/updated/removed skills. packages/coding-agent/src/prompts/system/skill-notice.md:1
- [x] EXT-868 (P2) An invoked skill whose file moved (plugin update) is rediscovered; if gone: `Unknown skill: <name>`. packages/coding-agent/src/extensibility/skills.ts:1010
- [x] EXT-869 (P2) Registry skills load from `skills.lock.json` (ancestors' `.omp` and agent dir) only when the store directory matches the recorded integrity; reads are confined to it. packages/coding-agent/src/discovery/skillshare.ts:20
- [ ] EXT-870 (P3) `omp skill` installs, searches and publishes against `skills.registryUrl` (default https://skills.omp.sh). packages/coding-agent/src/cli/skill-cli.ts:1

### Stream rules (TTSR)

- [ ] EXT-871 (P2) A rule with `condition`, `astCondition` or `question` registers as a stream rule unless `ttsr.enabled=false`, the name is already registered, its scope excludes every stream, or all regexes fail to compile and it has neither AST patterns nor a question. packages/coding-agent/src/export/ttsr.ts:759
- [ ] EXT-872 (P2) Without `scope` a rule watches assistant text and all tool arguments, not thinking; tokens `text`, `thinking`, `tool`/`toolcall`, a tool name with optional `(glob)` restrict it; an invalid token is skipped with a warning. packages/coding-agent/src/export/ttsr.ts:738
- [ ] EXT-873 (P2) A rule's `globs` gate matching on the candidate file path (normalized path or basename); edit payloads are split per touched file and matched against added lines only. packages/coding-agent/src/session/ttsr-coordinator.ts:98
- [ ] EXT-874 (P2) Regex conditions cannot backtrack catastrophically; a leading `(?i)`, `(?m)`, `(?s)` group becomes the flags; other invalid patterns are skipped with `TTSR condition has invalid regex pattern, skipping condition`. packages/coding-agent/src/capability/rule.ts:33
- [ ] EXT-875 (P2) `astCondition` (ast-grep, smart strictness) runs only on edit/write style arguments with a known file extension, checked before the tool executes so a match blocks the side effect. packages/coding-agent/src/session/ttsr-coordinator.ts:236
- [ ] EXT-876 (P2) Buffers are per stream (text, thinking, each tool call id) and reset at turn start, message start and provider restart; each block gets a final whole-buffer check at its end. packages/coding-agent/src/export/ttsr.ts:1162
- [ ] EXT-877 (P2) `ttsr.interruptMode` (rule `interruptMode` wins): `always` (default) interrupts any match, `prose-only` text/thinking, `tool-only` tools, `never` none; bundled rules use `never`. docs/ttsr-injection-lifecycle.md:109
- [ ] EXT-878 (P2) An interrupting match aborts the stream at once (other calls of the batch get `TTSR interrupt on another tool call`), waits 50ms, and retries with a hidden `ttsr-injection` message built from `prompts/system/ttsr-interrupt.md` (`<system-interrupt reason="rule_violation" rule="…" path="…">`). packages/coding-agent/src/session/ttsr-coordinator.ts:818
- [x] EXT-879 (P2) `ttsr.contextMode=discard` (default) removes the partial assistant output before the retry; `keep` leaves it. packages/coding-agent/src/session/ttsr-coordinator.ts:826
- [ ] EXT-880 (P2) A non-interrupting tool match delivers `ttsr-tool-reminder.md` as a developer message after the call's result (tool output unchanged); bundled rules say the model should check, user rules say it must comply. packages/coding-agent/src/session/ttsr-coordinator.ts:66
- [ ] EXT-881 (P2) A non-interrupting text/thinking match queues a `ttsr-prose-notice.md` follow-up after a successful message and continues after 1ms. packages/coding-agent/src/session/ttsr-coordinator.ts:202
- [ ] EXT-882 (P2) `ttsr.repeatMode=once` (default) fires a rule once per session, surviving `/clear` and compaction; `/new` resets. packages/coding-agent/src/export/ttsr.ts:1204
- [x] EXT-883 (P2) `after-gap` re-arms after `ttsr.repeatGap` (10) completed turns; rule frontmatter `repeatMode: always` means once per turn. packages/coding-agent/src/export/ttsr.ts:611
- [x] EXT-884 (P2) Fired rule names persist as `ttsr_injection` session entries and are restored on resume at turn age 0. packages/coding-agent/src/session/session-manager.ts:5170
- [ ] EXT-885 (P2) `question` rules are judged by model role `judge` after each output (text, thinking, each tool call), one request per output, content cut to 32000 Jev tokens, fire at probability ≥0.7. packages/coding-agent/src/export/ttsr.ts:104
- [ ] EXT-886 (P2) A judged hit sends `ttsr-warning.md` as an aside (joins the run without interrupting, starts a turn when idle). docs/ttsr-injection-lifecycle.md:324
- [ ] EXT-887 (P2) The TUI hides the aborted stop as a failure and shows a rule notification; `ttsr_triggered` reaches extensions, hooks and custom-tool `onSession`. docs/ttsr-injection-lifecycle.md:251
- [ ] EXT-888 (P3) `ttsr.judge=auto` judges only with a native judge model, `on` with any model, `off` never; the run waits up to 5s for pending verdicts before yielding; failures deliver nothing. packages/coding-agent/src/session/ttsr-coordinator.ts:90
- [x] EXT-889 (P3) `omp ttsr list|test|scan` inspect rules; `test` and `scan` never call the judge. packages/coding-agent/src/cli/ttsr-cli.ts:46
- [ ] EXT-890 (P3) `/omfg` drafts a rule from a complaint, validates it against conversation history and offers to save it. docs/ttsr-injection-lifecycle.md:330

### Hooks

- [x] EXT-891 (P2) Hook files are JS/TS modules in `hooks/pre/` and `hooks/post/` (project `.omp/`, user `<agentDir>/`); files directly in `hooks/` are ignored; `--hook` is an alias of `--extension`. docs/hooks.md:81
- [x] EXT-892 (P2) Hook capability key is `type:tool:name`; higher-priority providers shadow; extension id `hook:<type>:<tool>:<name>`. packages/coding-agent/src/capability/hook.ts:31
- [x] EXT-893 (P2) Discovered hooks run through the extension runner as factories `default(pi)`; a module without a default function is reported and loading continues. packages/coding-agent/src/extensibility/hooks/loader.ts:155
- [x] EXT-894 (P2) `tool_call` handlers may return `{block, reason, input, additionalContext}`: first block wins and discards context; last `input` wins and is revalidated before display, approval and execution. docs/hooks.md:152
- [x] EXT-895 (P2) A throwing `tool_call` handler blocks the call (fail closed). docs/hooks.md:271
- [x] EXT-896 (P2) `tool_result` handlers may replace `content`, `details`, `isError` and add `additionalContext`, merged per field; distinct context strings are delivered once, after tool results, before the next request. docs/hooks.md:272
- [x] EXT-897 (P2) `context` handlers chain message lists; `before_agent_start` keeps the first returned message; `session_before_*` handlers may return `cancel:true`, which stops immediately. docs/hooks.md:275
- [x] EXT-898 (P2) Handler errors on other events are reported with hook path and event and do not stop the agent. docs/hooks.md:322
- [x] EXT-899 (P2) Without a UI, `select`/`input`/`editor`/`custom` return undefined, `confirm` false, the rest are no-ops. docs/hooks.md:299
- [x] EXT-900 (P2) `ctx.ui.setStatus(key,text)` shows entries sorted by key in the status line, escape sequences and control characters removed. docs/hooks.md:306
- [ ] EXT-901 (P3) Library-only legacy `HookRunner`/`HookToolWrapper` (no tool_call timeout, error flag kept) is exported for SDK users. docs/hooks.md:414

### Extension loading

- [x] EXT-902 (P2) Extension modules (`.ts`/`.js`) are found in `.omp/extensions` (cwd only), `<agentDir>/extensions` and `settings.json#extensions` of both. packages/coding-agent/src/discovery/builtin.ts:438
- [x] EXT-903 (P2) Load order: native modules, discovered hook factories, installed plugin entries, then `--extension/-e`/`--hook` paths, then the `extensions` setting; duplicates by resolved path, first wins. packages/coding-agent/src/extensibility/extensions/loader.ts:847
- [x] EXT-904 (P2) A directory entry uses `package.json` `omp.extensions` (else `pi.extensions`), else `index.ts`/`index.js`, else a one-level scan; a declared non-empty array is authoritative. packages/coding-agent/src/extensibility/extensions/directory-resolution.ts:7
- [x] EXT-905 (P2) `disabledExtensions: [extension-module:<name>]` disables discovered modules; `enabledExtensions` re-enables over it; explicit file paths bypass the filter. packages/coding-agent/src/extensibility/extensions/loader.ts:762
- [x] EXT-906 (P2) A module whose default export is not a function fails with `Extension does not export a valid factory function: <path>`, other errors as `Failed to load extension: <message>`; others still load. packages/coding-agent/src/extensibility/extensions/loader.ts:607
- [x] EXT-907 (P2) Factories run one after another in path order; calling a session action while loading fails with `Extension runtime not initialized. Action methods cannot be called during extension loading.`. packages/coding-agent/src/extensibility/extensions/loader.ts:121
- [x] EXT-908 (P2) `--no-extensions` loads only explicit paths and the tool directories of explicitly named extension packages; no custom commands, no plugin extensions. docs/extension-loading.md:118
- [x] EXT-909 (P2) Changing extension settings or the working directory suspends sources that left the set and resumes them when they return, without re-evaluating modules. docs/extension-loading.md:305
- [x] EXT-910 (P2) Extension imports of `@oh-my-pi/*`, legacy `@mariozechner/*`/`@earendil-works/*` and `@sinclair/typebox` resolve to the host copies. packages/coding-agent/src/extensibility/plugins/legacy-pi-compat.ts:877
- [x] EXT-911 (P3) `--trusted-extension <absolute file>` loads only those files (no `-e`/`--hook` mix), and a load failure aborts startup. docs/extension-loading.md:136
- [x] EXT-912 (P3) A path containing `?` is refused with an error naming the path. packages/coding-agent/src/extensibility/module-path.ts:1
- [ ] EXT-913 (P3) Extensions that register no providers, shortcuts, shapes or file fallbacks may be bound after the composer accepts input; the first message waits for them. packages/coding-agent/src/extensibility/extensions/startup-deferral.ts:7

### Extension API

- [ ] EXT-914 (P2) `pi.on(event, handler)` delivers the session events `session_start`, `session_(before_)switch`, `session_clear`, `session_(before_)branch`, `session_(before_)compact`, `session.compacting`, `session_(before_)tree`, `session_before_shutdown`, `session_shutdown`, `resources_discover`. packages/coding-agent/src/extensibility/extensions/types.ts:2291
- [ ] EXT-915 (P2) Turn/model events: `context`, `before_provider_request` (may replace payload), `after_provider_response`, `before_agent_start`, `before_subagent_spawn`, `agent_start/end`, `session_stop`, `turn_start/end`, `message_start/update/end`, assistant text rewrite. packages/coding-agent/src/extensibility/extensions/types.ts:1500
- [ ] EXT-916 (P2) Tool/state events: `tool_execution_start/update/end`, `tool_call`, `tool_call_final`, `tool_result`, `tool_approval_requested/resolved`, `plan_review_requested/resolved`, `mode_changed`, `agent_view_changed`, `auto_compaction_*`, `auto_retry_*`, `retry_fallback_*`, `ttsr_triggered`, `todo_reminder`, `goal_updated`, `credential_disabled`, `input`, `user_bash`, `user_python`, `mcp_notification`, `link_activate`. packages/coding-agent/src/extensibility/extensions/types.ts:1751
- [ ] EXT-917 (P2) `session_stop` handlers can keep the agent running by returning a continuation; `input` can rewrite or consume the prompt; `user_bash`/`user_python` can replace execution. packages/coding-agent/src/extensibility/extensions/types.ts:2339
- [ ] EXT-918 (P2) `session_before_shutdown` can `cancel` an interactive quit (`/exit`, `/quit`, Ctrl+D, double Ctrl+C); forced closes never emit it. docs/extensions.md:719
- [ ] EXT-919 (P2) `registerTool` adds a model tool (zod/arktype/typebox schema, `execute(id, params, signal, onUpdate, ctx)`, render hooks, `approval`, `loadMode`); it overrides a built-in of the same name. packages/coding-agent/src/extensibility/extensions/types.ts:2349
- [ ] EXT-920 (P2) `registerCommand(name,{description,getArgumentCompletions,handler})` adds a slash command whose handler gets `waitForIdle`, `newSession`, `switchSession`, `branch`, `navigateTree`, `reload`, `compact`. packages/coding-agent/src/extensibility/extensions/types.ts:1253
- [x] EXT-921 (P2) `registerShortcut(chord)`: reserved chords are never bound (warn `Extension shortcut conflicts with built-in shortcut`); between extensions the last loaded wins. packages/coding-agent/src/extensibility/extensions/runner.ts:1751
- [x] EXT-922 (P2) `registerFlag(name,{type:boolean|string,default})` adds a CLI flag read with `getFlag`. packages/coding-agent/src/extensibility/extensions/loader.ts:462 Proof: app/extension_calls_tests.blood, registered boolean and string values, prompt and unknown flag.
- [ ] EXT-923 (P2) `sendMessage` delivers `steer` (default while streaming), `followUp`, `nextTurn` or `aside`, with `triggerTurn`; `excludeFromContext` rows are shown and saved but never sent to the model. docs/extensions.md:422
- [ ] EXT-924 (P2) `sendUserMessage` submits text/images without command or template expansion, attributed to the user unless `attribution: "agent"`. docs/extensions.md:432
- [x] EXT-925 (P2) `appendEntry(customType,data)`, `registerMessageRenderer`, thinking and text renderers, `registerTranscriptPresenter` (returns unregister). packages/coding-agent/src/extensibility/extensions/types.ts:2559
- [ ] EXT-926 (P2) `getActiveTools`/`setActiveTools`/`getAllTools`/`getCommands` work from `session_start` on. packages/coding-agent/src/extensibility/extensions/types.ts:2881
- [ ] EXT-927 (P2) `setModel` returns false when unavailable; `getThinkingLevel`/`setThinkingLevel`, `getServiceTiers`/`setServiceTier` (invalid tier throws `Invalid service tier "<t>" for family "<f>"`), session name get/set. packages/coding-agent/src/extensibility/extensions/loader.ts:518
- [ ] EXT-928 (P2) `registerProvider(name,{baseUrl,apiKey,api,models,fetchDynamicModels,oauth,usage,stream,streamSimple,…})` and `unregisterProvider`; dynamic model fetches are cut at 15s, cached 2h, retried after 5min on failure. packages/coding-agent/src/extensibility/extensions/types.ts:2738
- [ ] EXT-929 (P2) A provider may lend credentials (`list`, `fetch(key)`, `pollMs` 60000) that are never persisted or refreshed by omp. docs/extensions.md:246
- [ ] EXT-930 (P2) `ctx` offers `ui`, `mode` (tui/rpc/json/print), `hasUI`, `cwd`, `sessionManager`, `models` (list/current/resolve/family), `agent{kind,id,name,depth}`, `getSystemPrompt`, `isIdle`, `abort`, `shutdown`, `compact`, `hideSkill`/`unhideSkill`. packages/coding-agent/src/extensibility/extensions/types.ts:817
- [ ] EXT-931 (P2) `ctx.ui` offers select, confirm, input, editor, notify, custom component, setStatus, setWorkingMessage, setWidget (above/below editor), header, footer, title, editor text, autocomplete providers, terminal input, themes, tools-expanded. packages/coding-agent/src/extensibility/extensions/types.ts:2512
- [ ] EXT-932 (P2) Without a TUI, UI calls are no-ops with defaults; RPC mode forwards dialogs to the client. packages/coding-agent/src/extensibility/extensions/noop-ui-context.ts:1
- [x] EXT-933 (P2) `pi.exec(command,args,{cwd,signal,timeout})` runs a process, usable during load. packages/coding-agent/src/extensibility/extensions/loader.ts:483
- [x] EXT-934 (P2) `ctx.setInterval/setTimeout/clearTimer`: callback errors are reported, not fatal; timers are unref'd and cleared at shutdown. packages/coding-agent/src/extensibility/extensions/managed-timers.ts:10
- [x] EXT-935 (P2) `pi.events` is a shared event bus between extensions, unsubscribed per extension on failure or reload. packages/coding-agent/src/extensibility/extensions/loader.ts:572
- [ ] EXT-936 (P2) `ctx.runEphemeralTurn` asks the current model a side question without touching history (`maxTokens`, `maxContextBytes`, `tools:false`; reply deduped and capped at 4 KiB). docs/extensions.md:531
- [x] EXT-937 (P2) `ctx.startAsyncJob(label,run)` creates a background job (label cut to 120 chars, progress keeps 50 KB / 3000 lines, throws at `async.maxJobs`). docs/extensions.md:555 The tests in packages/tasks/extension_jobs_tests.blood and packages/ext/around_tests.blood cover capacity, progress, shutdown and cancellation. The ext58-progress.mjs host check covers UTF-8 byte and line limits.
- [ ] EXT-938 (P2) `ctx.startAgent(spec,run)` shows an externally driven agent as a subagent with transcript, follow-ups, kill; duplicate id throws `Agent id "<id>" is already registered.`. packages/coding-agent/src/extensibility/extensions/agent-run.ts:156
- [ ] EXT-939 (P2) `ctx.sessionModes` (TUI) gets/sets plan, vibe, goal, loop modes, refusing with `busy|conflict|disabled|invalid_request`; `extensionHandlers.modeControl=false` refuses `set`. packages/coding-agent/src/extensibility/extensions/types.ts:1870
- [ ] EXT-940 (P2) `ctx.getContextUsage`/`getContextBreakdown`, `getAsyncJobSnapshot`/`cancelAsyncJob`, `getApprovalMode`, `resolveToolApproval`, `resolvePlanReview`, `openPlanReview`. packages/coding-agent/src/extensibility/extensions/types.ts:705 Screen approvals and plan reviews now take answers from extensions. The tests in app/extension_calls_tests.blood, packages/ui/extension_approval_tests.blood and packages/ui/panels/plan_board_tests.blood cover offered choices, a previous answer and a stale review. packages/tasks/extension_jobs_tests.blood covers eval snapshots and delivery. Still to compare against the running port: ext60-ctx, ext60-delivery, ext60-approval and ext60-plan. Headless refusals bypass the screen approval hook.
- [ ] EXT-941 (P2) `ctx.memory` (status/search/save) and `ctx.annotations` (submit/open; LLM review diffs over 50000 chars or 20 files rejected). docs/extensions.md:508
- [ ] EXT-942 (P2) `registerTodoBackend({id,replace,apply?})`: `replace` gets the whole list after each change; `apply` may refuse a `todo` call (`Todo backend "<id>" did not accept this change: <reason>`), waited about 10s. packages/coding-agent/src/extensibility/extensions/runner.ts:2043 — built and tested in ext, nothing calls it yet.
- [ ] EXT-943 (P2) A custom/extension tool's `approval` and render hooks take part in the approval dialog and the transcript; a throwing renderer falls back to the generic card. packages/coding-agent/src/extensibility/extensions/wrapper.ts:101
- [ ] EXT-944 (P3) `ctx.startLive` runs a `/live` voice session on an extension-owned WebRTC peer. docs/extensions.md:595
- [ ] EXT-945 (P3) `registerFileWriteFallback`/`registerFileDeleteFallback`: tried in order when a write or delete is denied; a throwing handler is skipped. packages/coding-agent/src/extensibility/extensions/runner.ts:1349 — built and tested in ext, nothing calls it yet.
- [x] EXT-946 (P3) `registerLinkScheme` (two or more characters, not a standard or omp scheme) and `registerComposerShape` (not a built-in id). packages/coding-agent/src/extensibility/extensions/loader.ts:405. The tests in packages/ext/around_tests.blood, packages/ui/extension_frame_tests.blood and packages/ui/screens/extension_views_tests.blood cover registration, stale frames and link selection. The ext58-links.mjs host check covers reserved names and first-owner delivery.
- [x] EXT-947 (P3) `ctx.invokeTool` delegates to a native built-in; unknown name fails, depth over 8 fails. packages/coding-agent/src/extensibility/extensions/runner.ts:2235

### Extension dispatch

- [x] EXT-948 (P2) Most handlers get 30s (`EXTENSION_HANDLER_TIMEOUT_MS`), `session_shutdown` runs concurrently with 2s; time in UI dialogs does not count for gate events; timeouts are logged `Extension handler timed out`. packages/coding-agent/src/extensibility/extensions/runner.ts:173 Proof: ext58-timers.mjs against the bundled host in box, with a delayed UI reply and short test limits.
- [x] EXT-949 (P2) `tool_call` uses `extensionHandlers.toolCallTimeoutMs` (30000) and fails closed: the tool is blocked with `Extension failed, blocking execution: <error>`. packages/coding-agent/src/extensibility/extensions/wrapper.ts:429
- [x] EXT-950 (P2) Handler exceptions on other events are reported as extension errors with path and event, without stopping other handlers. packages/coding-agent/src/extensibility/extensions/runner.ts:2153
- [ ] EXT-951 (P2) A `tool_call` revision of input is what gets approved and run; a preflight veto throws its reason; if session or cwd changed meanwhile the call fails `Session or working directory changed before the tool could run`. packages/coding-agent/src/extensibility/extensions/wrapper.ts:506
- [x] EXT-952 (P3) `credential_disabled` (32) and `mcp_notification` (100) events raised before initialize are queued and flushed. packages/coding-agent/src/extensibility/extensions/runner.ts:496
- [ ] EXT-953 (P3) Subagents rebind the parent's imported factories with fresh registrations; module variables are shared; extensions are not sandboxed. docs/extension-loading.md:342

### Custom tools

- [x] EXT-954 (P2) Custom tools are modules in `<agentDir>/tools` and `.omp/tools` (`*.ts|js`, `<dir>/index.ts`), plugin `tools` entries and configured paths; `.d.ts`, `.md`, `.json` are not executed. packages/coding-agent/src/extensibility/custom-tools/loader.ts:386
- [x] EXT-955 (P2) A module default-exports `factory(pi)` returning one tool or an array (`name,label,description,parameters,execute(id,params,onUpdate,ctx,signal),onSession?,renderCall?,renderResult?`). packages/coding-agent/src/extensibility/custom-tools/types.ts:183
- [x] EXT-956 (P2) A name that collides with a built-in or an earlier custom tool is rejected and reported; other entries still load. packages/coding-agent/src/extensibility/custom-tools/loader.ts:74
- [x] EXT-957 (P2) `onSession` receives start, switch, branch, tree, shutdown, auto_compaction_*, auto_retry_*, ttsr_triggered, todo_reminder; its errors are warnings. packages/coding-agent/src/extensibility/custom-tools/wrapper.ts:1 Proof: packages/ext/around_tests.blood, lifecycle and retry events through the host.
- [x] EXT-958 (P2) `pushPendingAction` stages a preview finalized by resolve/reject, else `Pending action store unavailable for custom tools in this runtime.`. packages/coding-agent/src/extensibility/custom-tools/loader.ts:200 The custom proposal test in packages/ext/pending_tests.blood checks session ownership, retry and one-time consumption.
- [ ] EXT-959 (P2) Tools load per working directory: `/move` or resuming elsewhere loads the destination's tools and suspends the old ones. docs/custom-tools.md:29
- [ ] EXT-960 (P2) With `tools.commands` on and bash active, discoverable custom tools are offered as bash commands (`<name> --help`) instead of top-level tools. docs/custom-tools.md:171

### Slash commands and custom commands

- [x] EXT-961 (P1) A `/name args` input that matches a markdown command file is replaced by its body: `$1…`, `$ARGUMENTS`, template variables; args are appended when the body names none. packages/coding-agent/src/extensibility/slash-commands.ts:129
- [x] EXT-962 (P2) Markdown commands come from `.omp/commands`, `<agentDir>/commands` and foreign tool folders; `description` (else first body line, cut at 60 chars), `argument-hint`, and `side: true` (answered as `/btw` side question) frontmatter. packages/coding-agent/src/extensibility/slash-commands.ts:35
- [x] EXT-963 (P2) Bundled template command `/init` exists unless a user or project file of that name shadows it. packages/coding-agent/src/task/commands.ts:17
- [x] EXT-964 (P2) Code commands are `<agentDir>/commands/<name>/index.{ts,js,mjs,cjs}` (also project/config dirs) exporting `factory(api)` with `name,description,execute`; errors `Command must export a default function`, `Command "<n>" must have a description|an execute function`. packages/coding-agent/src/extensibility/custom-commands/loader.ts:61
- [ ] EXT-965 (P2) Bundled code commands `/review`, `/green` (CI) and `/annotate`; user commands may override them; two user/project commands of one name report `Command name "<n>" conflicts with existing command`. packages/coding-agent/src/extensibility/custom-commands/loader.ts:242
- [x] EXT-966 (P2) A command's `execute` returning a string sends it to the model as the prompt; returning nothing handles it locally. packages/coding-agent/src/extensibility/custom-commands/types.ts:5

### Plugins

- [x] EXT-967 (P2) `omp plugin install` (alias `omp install`) accepts npm specs, git specs (`github:`, `gitlab:`, `bitbucket:`, `codeberg:`, `srht:`, `git:`, URLs), local paths (link) and `name@marketplace`. packages/coding-agent/src/cli/classify-install-target.ts:8
- [x] EXT-968 (P2) Feature brackets: `pkg` defaults, `pkg[*]` all, `pkg[]` none, `pkg[a,b]` named; unknown features error with the list. packages/coding-agent/src/extensibility/plugins/parser.ts:70
- [x] EXT-969 (P2) npm names and git specs with shell metacharacters are refused; userinfo credentials are stripped from `git+` URLs before storing. packages/coding-agent/src/extensibility/plugins/manager.ts:51
- [x] EXT-970 (P2) Plugins live under `~/.omp/plugins` (`package.json`, `node_modules`, `omp-plugins.lock.json` mode 0600 with enabled, features, settings); project root `<anchor>/.omp/plugins`. docs/plugin-manager-installer-plumbing.md:52
- [x] EXT-971 (P2) Manifest is `package.json` `omp` else `pi` (tools, extensions, features); a package without one installs but is not loaded. packages/coding-agent/src/extensibility/plugins/loader.ts:112
- [ ] EXT-972 (P2) Install validates that every declared extension loads and rolls back package.json, lock and package on any failure. packages/coding-agent/src/extensibility/plugins/manager.ts:454 — built and tested in ext, nothing calls it yet.
- [ ] EXT-973 (P2) `plugin list|link|uninstall|enable|disable|upgrade|features|config get/set/delete`, `--json`, `--dry-run` (rejected with exit 1 on actions that cannot preview). packages/coding-agent/src/cli/plugin-cli.ts:911 — built and tested in ext, nothing calls it yet.
- [ ] EXT-974 (P2) `plugin doctor [--fix] [--load-extensions]` reports missing entries, orphan settings and invalid features. packages/coding-agent/src/extensibility/plugins/doctor.ts:45 — built and tested in ext, nothing calls it yet.
- [ ] EXT-975 (P2) Plugin conventional folders `skills/`, `hooks/pre|post/`, `tools/`, `commands/`, `rules/`, `prompts/`, `agents/`, `.mcp.json` are discovered for enabled npm/link plugins. packages/coding-agent/src/discovery/omp-plugins.ts:50 — built and tested in ext, nothing calls it yet.
- [ ] EXT-976 (P2) `.omp/plugin-overrides.json` disables plugins or overrides features/settings per project (read-only; invalid file logged and ignored). packages/coding-agent/src/extensibility/plugins/loader.ts:71
- [x] EXT-977 (P2) Packages whose root `plugin.json` declares Agent Plugins 1.0.0 supply `skills/` and `mcp.json` through the portable loader; an invalid manifest suppresses legacy discovery. packages/coding-agent/src/discovery/agent-plugin-format.ts:5
- [x] EXT-978 (P2) Manifest paths must stay inside the plugin directory and `${CLAUDE_PLUGIN_ROOT}`-style placeholders are substituted. packages/coding-agent/src/discovery/substitute-plugin-root.ts:4
- [ ] EXT-979 (P2) Plugin settings schema (including `secret`) is edited by `plugin config` and the settings UI. packages/coding-agent/src/extensibility/plugins/settings-host.ts:13
- [x] EXT-980 (P3) `--plugin-dir` style roots load a plugin directory for one run. packages/coding-agent/src/discovery/plugin-dir-roots.ts:15

### Marketplace

- [x] EXT-981 (P2) `/marketplace add <source>` / `omp plugin marketplace add`: `owner/repo`, `*.json` URL, git URL, or local directory; `remove`, `update [name]`, `list`. packages/coding-agent/src/extensibility/plugins/marketplace/source-resolver.ts:181
- [x] EXT-982 (P2) Catalog is `.omp-plugin/marketplace.json`, else `.claude-plugin/marketplace.json`; `name`, `owner.name`, `plugins` required; invalid entries are skipped with a log. packages/coding-agent/src/extensibility/plugins/marketplace/fetcher.ts:231
- [x] EXT-983 (P2) Names: letters, digits, `-`, `.`, alphanumeric ends, ≤64; `name@marketplace` ≤128; no case-insensitive collisions. packages/coding-agent/src/extensibility/plugins/marketplace/types.ts:33
- [x] EXT-984 (P2) Plugin sources: `./path`, bare name under `metadata.pluginRoot`, `url`, `github`, `git-subdir` with `ref`/full `sha`; npm sources fail `npm plugin sources are not yet supported`. packages/coding-agent/src/extensibility/plugins/marketplace/source-resolver.ts:79
- [x] EXT-985 (P2) Install copies to `cache/plugins/<marketplace>___<plugin>___<version>/`, records `installed_plugins.json` (version 2) and symlinks into `node_modules`; version from catalog, plugin manifests, sha7 or `0.0.0`. packages/coding-agent/src/extensibility/plugins/marketplace/manager.ts:451
- [x] EXT-986 (P2) `--scope user|project`: enabled project installs shadow user ones; ambiguous uninstall/enable requires the flag. packages/coding-agent/src/extensibility/plugins/marketplace/manager.ts:678
- [x] EXT-987 (P2) `marketplace.autoUpdate` off|notify (default)|auto: catalogs older than 24h refreshed at startup; `notify` only logs. packages/coding-agent/src/extensibility/plugins/marketplace-auto-update.ts:3
- [ ] EXT-988 (P2) In the TUI `/marketplace` opens a browser; `/plugins list|enable|disable` refresh skills, commands, agents and MCP at once. packages/coding-agent/src/slash-commands/builtin-marketplace.ts:293
- [ ] EXT-989 (P2) `/reload` and `/reload keep` re-discover plugins, tools and extensions, keeping the old version of anything that fails. packages/coding-agent/src/slash-commands/builtin-lifecycle.ts:497
- [x] EXT-990 (P2) `lspServers`/`dapAdapters` from the catalog are written to `.lsp.json`/`.dap.*` in the installed plugin. packages/coding-agent/src/extensibility/plugins/marketplace/manager.ts:541
- [x] EXT-991 (P2) Upgrade compares only entries with `version` (semver newer, else different) and preserves disabled state, features and settings. packages/coding-agent/src/extensibility/plugins/marketplace/manager.ts:757

### Themes

- [x] EXT-992 (P1) `theme.dark` (titanium) and `theme.light` (light) are picked by the terminal background (OSC 11, else COLORFGBG, else dark). packages/coding-agent/src/ui/theme/service.ts:198
- [x] EXT-993 (P2) Custom themes are `<agentDir>/themes/<name>.json` with `name`, `colors`, optional `vars`, `export`, `terminal`, `symbols`; built-in names win. packages/tui/src/theme/loader.ts:2. packages/tui/theme_tests.blood loads mine.json beside a broken dark.json and keeps the built-in dark.
- [x] EXT-994 (P2) All color tokens are required except `thinkingMax`, `thinkingPersistent`, `btwMode`, `assistantMessageText`, `mdExtensionLink`, `subagent1-6`; missing ones give a grouped error. packages/tui/src/theme/schema.ts:107. packages/tui/theme_tests.blood checks all eleven omissions in schema.ts:110–122 and the grouped missing-accent error.
- [x] EXT-995 (P2) Color values: `#RRGGBB`, 256 index, `vars` reference (nested; missing or circular throws), `""` terminal default. packages/tui/src/theme/loader.ts:1. packages/tui/theme_tests.blood checks chained references, index 42, terminal default and missing and cyclic variables.
- [x] EXT-996 (P2) A theme that fails to load falls back to `dark` with a warning naming theme and error; `Theme not found: <name>`. packages/coding-agent/src/ui/theme/service.ts:253. packages/tui/theme_choice_tests.blood asserts dark and the full missing-theme warning used by app/screen.blood.
- [x] EXT-997 (P2) The active custom theme file is watched and reloaded on change, keeping the last good one. packages/tui/src/theme/runtime.ts:251. packages/tui/theme_choice_tests.blood rewrites a file, breaks it, restores it and changes a symlink target.
- [x] EXT-998 (P2) `symbolPreset` overrides theme `symbols.preset` (unicode|nerd|ascii); `symbols.overrides` and `spinnerFrames` apply, unknown keys ignored. packages/tui/src/theme/symbols.ts:63. packages/tui/theme_tests.blood and theme_choice_tests.blood cover preset precedence, unknown glyphs and custom frames.
- [x] EXT-999 (P3) `colorBlindMode` shifts only `toolDiffAdded` toward blue. packages/tui/src/theme/theme.ts:35. packages/tui/theme_tests.blood compares every foreground and background token and preserves indexed additions.

### MCP config

- [ ] EXT-1000 (P1) Servers come from `.omp/mcp.json`, `.omp/.mcp.json`, `<agentDir>/mcp.json|.mcp.json`, extension packages, Claude, Agent Plugins, marketplace plugins, Codex, OpenCode, root `mcp.json`/`.mcp.json`, in that priority; first name wins, no merging. docs/mcp-config.md:40 — built and tested in ext, nothing calls it yet.
- [x] EXT-1001 (P1) File shape `{$schema?, mcpServers, disabledServers, enabledServers}`; names ≤100 chars of letters, digits, `_ - . :` and single spaces. packages/coding-agent/src/mcp/config-writer.ts:226
- [x] EXT-1002 (P1) Server fields: `type` stdio|http|sse, `command,args,env,cwd`, `url,headers`, `enabled`, `timeout` (ms, 0 off), `auth`, `oauth`; URL-only infers http, command infers stdio. packages/coding-agent/src/mcp/types.ts:58
- [x] EXT-1003 (P2) OMP-only fields `requestIdFormat`, `platforms` (else skipped silently, listed under Other platforms), `instructions:false`; ignored in imported foreign configs (platforms list with a bad value is ignored with a warning). docs/mcp-config.md:105
- [x] EXT-1004 (P2) Validation: stdio needs `command`, http/sse need `url`, not both, unknown type rejected: `Server "n": stdio server requires "command" field`, `Server "n": both "command" and "url" are set`. packages/coding-agent/src/mcp/config.ts:504
- [x] EXT-1005 (P2) A lower-priority server with a different name but equivalent transport, endpoint, auth and id mode is shadowed. docs/mcp-config.md:577
- [x] EXT-1006 (P2) User `disabledServers` hides a name from every source; `enabledServers` force-enables `enabled:false`, transform-dropped or platform-skipped entries; disabled wins. docs/mcp-config.md:465
- [x] EXT-1007 (P2) OpenCode `mcp` maps from project root and `.opencode/` are deep-merged per server with `{env:}`/`{file:}` substitution. packages/coding-agent/src/discovery/opencode.ts:73
- [x] EXT-1008 (P2) `mcp.enableProjectConfig=false` removes all project sources before dedupe. packages/coding-agent/src/mcp/config.ts:27
- [x] EXT-1009 (P2) `${VAR}` and `${VAR:-default}` expand in OMP-native and root files; unresolved stay literal. docs/mcp-config.md:412
- [ ] EXT-1010 (P2) At connect, `env` and `headers` values starting `!` run as a shell command (10s, stdout trimmed, cached; rerun on reconnect or 401/403; failure omits the key, retried after 30s); else a value naming a set env var is replaced, else literal. docs/mcp-config.md:436
- [ ] EXT-1011 (P2) Portable Agent Plugin servers expand only `${PLUGIN_ROOT}`/`${PLUGIN_DATA}`, keep other values literal and lock headers to the origin. docs/mcp-config.md:432
- [x] EXT-1012 (P2) Claude marketplace plugin timeouts under 1000 are ignored with a warning. docs/mcp-config.md:113
- [ ] EXT-1013 (P2) Built-in drops: browser MCP servers while the browser prelude is callable; Codex `node_repl` while eval JS is on (`mcp.builtinTransforms`); Exa servers when native Exa search covers them. docs/mcp-config.md:611
- [x] EXT-1014 (P2) `mcp.allowedServers` / `--only-mcp a,b` load only the named servers. docs/mcp-config.md:513
- [x] EXT-1015 (P2) ACP sessions load only host-passed servers plus `mcp.acpServers` names; a host server wins a name clash. docs/mcp-config.md:523
- [x] EXT-1016 (P2) Writers add `$schema`, reject `Server "n" already exists in <path>` and `Server "n" not found in <path>`; disable/enable of foreign-sourced servers uses the user lists, not the foreign file. packages/coding-agent/src/mcp/config-writer.ts:169
- [x] EXT-1017 (P2) Named profiles use their own user `mcp.json`. docs/mcp-config.md:20

### MCP startup and tools

- [x] EXT-1018 (P1) Configured servers connect at session start; a 250ms window (`mcp.startupTimeoutMs`, `OMP_MCP_STARTUP_TIMEOUT_MS`, 0 waits) gates the first tools, others join later; interactive first turn waits up to 1.5s. docs/mcp-runtime-lifecycle.md:10
- [x] EXT-1019 (P1) MCP tools register as `mcp__<server>_<tool>`: lowercased, non `[a-z0-9_]` to `_`, redundant server prefix removed, over 64 chars truncated with an 8-char base36 hash. packages/coding-agent/src/mcp/tool-bridge.ts:668
- [x] EXT-1020 (P1) A failing server is reported and the others still work; discovery failure leaves no MCP tools and one error. docs/mcp-runtime-lifecycle.md:27
- [x] EXT-1021 (P2) A model name in the `mcp__server__tool` spelling resolves to the registered tool. packages/coding-agent/src/mcp/tool-bridge.ts:797
- [ ] EXT-1022 (P2) Tool results: text and images inline; audio and blobs saved as session artifacts; resources shown as `[Resource: <uri>]`; progress shown, updated at most every 50ms. packages/coding-agent/src/mcp/tool-bridge.ts:336
- [ ] EXT-1023 (P2) Server instructions appear in an `MCP Server Instructions` prompt section (unless `instructions:false`); later changes arrive as a hidden notice so the cached prefix survives. docs/mcp-config.md:109
- [ ] EXT-1024 (P2) A server with more than `mcp.namespaceThreshold` (12) tools becomes one namespace command/eval global `mcp-<server>` with grouped subcommands and `--help`. packages/coding-agent/src/mcp/namespaces.ts:154
- [ ] EXT-1025 (P2) `mcp.evalNamespaces` exposes servers as callable globals in eval cells (JS and Python). packages/coding-agent/src/mcp/eval-namespaces.ts:2
- [ ] EXT-1026 (P2) Tool approval policies are written against the `mcp__` registry names, also for namespaced members. packages/coding-agent/src/mcp/tool-bridge.ts:879
- [x] EXT-1027 (P2) A call to a server still connecting answers `MCP server "s" is still connecting; tool "t" is not yet available. Retry after the MCP connection completes.`. packages/coding-agent/src/sdk.ts:680
- [ ] EXT-1028 (P2) Print/json mode waits for every server to list tools up to `OMP_MCP_TIMEOUT_MS` (30s); stragglers are named on stderr, `OMP_MCP_REQUIRE_READY=1` exits 1. docs/mcp-config.md:117
- [x] EXT-1029 (P2) Timeouts: `OMP_MCP_TIMEOUT_MS` over server `timeout`, default 10 min for tool calls (at least the tool's own timeout arg + 30s), 30s otherwise; progress restarts the deadline up to 1h. docs/mcp-protocol-transports.md:48
- [x] EXT-1030 (P2) Cancel or deadline sends `notifications/cancelled` and fails the call at once. docs/mcp-protocol-transports.md:48
- [x] EXT-1031 (P2) A retryable failure (connect, reset, closed, HTTP 404/502/503, expired session) reconnects and retries once; a request that may have reached the server is never replayed. packages/coding-agent/src/mcp/tool-bridge.ts:88
- [x] EXT-1032 (P2) List-changed notifications refresh tools, resources and prompts live. packages/coding-agent/src/mcp/manager.ts:704
- [ ] EXT-1033 (P2) A server may ask the user a form (elicitation) during a call or prompt; without a UI it is declined. packages/coding-agent/src/mcp/elicitation.ts:51
- [x] EXT-1034 (P2) `input_required` results are answered with `roots/list` (session roots) and retried up to 8 rounds; other asks fail. docs/mcp-protocol-transports.md:24
- [ ] EXT-1035 (P2) Task subagents borrow the parent's MCP connections with the same deadlines. docs/mcp-config.md:115
- [ ] EXT-1036 (P2) `o2ctl mcp mount` adds an ephemeral server for the session (never written; `--replace` only other mounts; OAuth opens the browser). docs/mcp-runtime-lifecycle.md:74 — built and tested in mcp, nothing calls it yet.

### MCP resources and prompts

- [ ] EXT-1037 (P2) Resources and templates are read with `read mcp://<uri>`; the prompt lists them. packages/coding-agent/src/sdk.ts:665
- [ ] EXT-1038 (P2) With `mcp.notifications` on, resource subscriptions are opened and updates are injected into the session (`server="…" uri=…`, hint to read). packages/coding-agent/src/sdk.ts:7547
- [x] EXT-1039 (P2) Each server prompt becomes the slash command `/<server>:<prompt>`; arguments positional or `name=value`, missing required ones throw `Missing required argument(s) for /s:p: … — usage: …`. packages/coding-agent/src/sdk.ts:1813

### MCP transports and protocol

- [x] EXT-1040 (P1) stdio: one JSON-RPC message per line, non-JSON lines skipped, own process group, cwd = `cwd` or project dir; shutdown closes stdin, SIGTERM after 1s, SIGKILL after 2s; last 4 KiB of stderr on failures. packages/coding-agent/src/mcp/host/stdio-upstream.ts:199
- [x] EXT-1041 (P1) Handshake-era servers get `initialize` (2025-11-25, roots capability) then `notifications/initialized`; `ping` answered `{}`, `roots/list` with roots, other server requests `-32601`. packages/coding-agent/src/mcp/host/peers.ts:916
- [x] EXT-1042 (P2) Streamable HTTP: POST with `Accept: application/json, text/event-stream`, JSON or SSE replies, `Mcp-Session-Id`, optional GET listener, `Last-Event-ID` resume (never replays a POST), DELETE on close; non-OK errors read `HTTP <status>: <text>`. packages/coding-agent/src/mcp/host/http-upstream.ts:172
- [ ] EXT-1043 (P2) Legacy SSE: GET url, same-origin `endpoint` event, POST there; stream loss fails pending requests. packages/coding-agent/src/mcp/host/sse-upstream.ts:186
- [x] EXT-1044 (P2) Revision 2026-07-28 servers are used statelessly (`server/discover`, `_meta` protocolVersion/clientInfo, `subscriptions/listen`, `MCP-Protocol-Version`/`Mcp-Method`/`Mcp-Name`/`Mcp-Param-*` headers, ids as integers or snowflakes). docs/mcp-protocol-transports.md:99
- [x] EXT-1045 (P2) The server's era is probed once on a throwaway connection, remembered, and handshake verdicts rechecked after 7 days. packages/coding-agent/src/mcp/host/peers.ts:1020
- [x] EXT-1046 (P2) Protocol errors keep code/message/data; transport failures carry stage, failure, retryable flag, exit code and stderr tail. packages/coding-agent/src/mcp/errors.ts:10
- [x] EXT-1047 (P3) `callMCP` is a separate 60s-timeout HTTP helper used by Exa/web search. packages/coding-agent/src/mcp/json-rpc.ts:125

### MCP sharing and lifecycle

- [ ] EXT-1048 (P2) With `mcp.shared` on, servers run in a per-user daemon shared by sessions with equal command, args, cwd, env and credential-like inherited variables; daemon unreachable falls back in-process. docs/mcp-config.md:129
- [ ] EXT-1049 (P2) Modern servers stop after `mcp.idleStopMinutes` (5) idle and restart on demand; handshake stdio servers stop when the last session leaves; remote handshake sessions are per omp session. docs/mcp-config.md:133
- [ ] EXT-1050 (P2) Discovery and list results are cached on disk (server TTL, else 30 days) and served stale while refreshing, so unused servers start no process. docs/mcp-runtime-lifecycle.md:40
- [ ] EXT-1051 (P2) After 5 failed starts or crashes in 30s a server refuses to start for 30s; `/mcp reconnect` clears it. docs/mcp-runtime-lifecycle.md:129
- [ ] EXT-1052 (P2) A working-directory change re-reads project config and reconnects. packages/coding-agent/src/mcp/reload.ts:1
- [ ] EXT-1053 (P2) Session end releases leases; disposal is bounded to 3s. docs/mcp-runtime-lifecycle.md:12
- [ ] EXT-1054 (P3) `omp ps` lists hosted server processes. docs/mcp-config.md:151

### MCP OAuth

- [x] EXT-1055 (P2) A 401/403 (or `/mcp reauth`) discovers endpoints from `WWW-Authenticate`, protected-resource and authorization-server metadata (10s per fetch), else fails `Could not discover OAuth endpoints from server response.`. packages/coding-agent/src/mcp/oauth-discovery.ts:481
- [x] EXT-1056 (P2) Flow: PKCE S256, state, `resource` indicator, loopback callback on port 3000 `/callback` (from `oauth.callbackPort/callbackPath/redirectUri`), 5 minute deadline, manual code paste fallback. packages/coding-agent/src/mcp/oauth-flow.ts:210
- [x] EXT-1057 (P2) Without a client id, dynamic registration (`client_name: "Codex"`, public native client, `scope` if set); rejection messages name endpoint and status. packages/coding-agent/src/mcp/oauth-flow.ts:685
- [x] EXT-1058 (P2) Scopes: `oauth.scope` exact if set, else advertised; `insufficient_scope` adds to granted ones; `prompt=consent` for `offline_access`; Google adds `access_type=offline`. packages/coding-agent/src/mcp/oauth-flow.ts:494
- [x] EXT-1059 (P2) Non-http(s) authorization URLs are refused; HTTPS loopback redirect needs a different `callbackPort`. packages/coding-agent/src/mcp/oauth-flow.ts:187
- [x] EXT-1060 (P2) Credentials are stored per profile and URL (`mcp_oauth:profile:<profile>:<url>`), refreshed automatically, reused by any definition of that URL; an explicit `Authorization` header disables the fallback. packages/coding-agent/src/mcp/oauth-credentials.ts:57
- [x] EXT-1061 (P2) Friendly errors: `OAuth flow timed out. Please try again.`, `OAuth authorization failed. Please check your client credentials.`, invalid/expired code, unreachable server. packages/coding-agent/src/mcp/oauth-reauth.ts:680
- [x] EXT-1062 (P2) A second login supersedes the running one (`MCP OAuth flow superseded by a new login`); Esc cancels. packages/coding-agent/src/mcp/oauth-reauth.ts:95

### /mcp command

- [ ] EXT-1063 (P1) `/mcp` (subcommands add, list, remove, test, reauth, unauth, enable, disable, reconnect, reload, resources, prompts, notifications, help); `/mcp list` shows source file, status, era, pid, sharers, built-in replacements and mounts. packages/coding-agent/src/slash-commands/builtin-session.ts:874
- [ ] EXT-1064 (P2) `/mcp add` opens a wizard, or `<name> [--scope project|user] [--url <url>] [-- <command...>]`; default write scope files are `.omp/mcp.json` or the user `mcp.json`. packages/coding-agent/src/modes/controllers/mcp-command-controller.ts:236
- [x] EXT-1065 (P2) `/mcp test` connects live bypassing cache; failures give tips (e.g. timeout); `reconnect` restarts one server, `reload` rediscovers all. packages/coding-agent/src/modes/controllers/mcp-command-controller.ts:1116
- [x] EXT-1066 (P2) ACP/RPC sessions have a text version of `/mcp`. packages/coding-agent/src/slash-commands/builtin-session.ts:894

## Gaps

- There is no `omp mcp` subcommand in upstream's `commands/`; server management is `/mcp` and `o2ctl mcp`.
- Rows from documentation only (code not opened): much of TTSR coordinator behaviour, hooks semantics, extension `ctx` details, marketplace and plugin manager, MCP transports, sharing and protocol, theme loading.
- Line numbers ending `:1` point at the file only. In the TTSR, hooks, extension, plugin, theme and MCP groups the other line numbers were matched by keyword and can be off; treat the file as the citation.
- Read only by name or not at all: `extensions/{runner,wrapper,types}.ts` bodies beyond signatures and error sites, `plugins/{manager,loader,doctor,legacy-pi-compat,git-url}.ts`, `plugins/marketplace/*`, `discovery/{claude-plugins,omp-plugins,omp-extension-roots,agent-plugins,agent-plugin-format,plugin-dir-roots,contained-path,substitute-plugin-root}.ts`, `mcp/{manager,client,link,protocol,eval-namespaces,namespaces,elicitation}.ts`, `mcp/host/*`, `daemon/modules/mcp.ts`, `modes/controllers/mcp-command-controller.ts`, `packages/tui/src/theme/*`, `extensibility/inventory/*` (the `/extensions` dashboard), `bundled` custom command bodies, the upstream tests for these areas.
- Legacy pi compatibility shims (`legacy-pi-*`, `legacy-typebox.ts`) are only covered by the import-resolution row.
