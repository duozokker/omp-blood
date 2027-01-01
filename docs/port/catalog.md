# Model catalog and model selection

The catalog package turns a bundled table of models, compat rules and live discovery into fully resolved `Model` records (api, base URL, limits, price, thinking ladder, compat flags). The coding agent's model registry layers on top of it: provider overrides, the SQLite cache, discovery, `models.yml` custom providers and overrides, then extension providers. Selection (`--model`, `/model`, roles, presets, cycling, `enabledModels`) resolves selector strings against the registry's available models. Everything downstream (wire adapters, context accounting, cost, UI) reads fields of the resolved record and never re-detects them. A port must first get the record shape, the bundled data decoding, the merge order and the selector grammar right.

## Contracts

**Model record** (`packages/catalog/src/types.ts:1822`): `id, name, api, provider, baseUrl, kind, reasoning, input[text|image|audio|video], cost{input,output,cacheRead,cacheWrite (USD per million), longContext?, timeBased?}, pricingStatus?, contextWindow|null, maxContextWindow?, maxTokens|null, thinking?{mode, efforts, defaultLevel, effortMap, effortRouting, effortBudgets, requiresEffort, suppressWhenOff, unverified, …}, compat (per api), identity{class,family,revision}, requestModelId?, headers?, serviceTiers?, serviceTierCost?, priority?, contextPromotionTarget?, compactionModel?, remoteCompaction?, supportsTools?, applyPatchToolType?, editPromptVariant?, transport? ("pi-native"), isOAuth?`. `ModelSpec` is the same before building (`reasoning` and `compat` optional). The pinned port record `packages/core/model.blood` has no `persistent` effort, which upstream has.

**Apis**: openai-completions, openai-responses, openrouter, openai-codex-responses, azure-openai-responses, anthropic-messages, bedrock-converse-stream, google-generative-ai, google-vertex, google-interactions, kiro-api, ollama-chat and more, plus runner apis for non-chat kinds (`types.ts:8`, `types.ts:52`).

**Selector**: `provider/id[:level][:speed][@upstream]`, roles `@role` / `pi/role` / `*`; rows below give the matching rules.

**Config keys** (defaults): `modelRoles` {}; `modelRoleStorage` "global" (global|project|session); `cycleOrder` ["smol","default","slow"]; `enabledModels` [] and `disabledProviders` [] (both may be path-scoped); `modelProviderOrder` []; `modelTags` {name: {name,color?,hidden?}}; `modelPresets` {name: {modelRoles, defaultThinkingLevel?}}; `modelPreset` (startup preset) and `defaultThinkingLevel` (see rows); `usage.refreshInterval` "5m" (30s|1m|5m|off). Retry fallback chains, judgment and service-tier keys are in the rows.

**models.yml**: top level `providers.<id>` with `baseUrl, apiKey, api, headers, auth, authHeader, discovery{type}, compat, models[], modelOverrides{pattern: override}`, transport, guardrail and request-metadata fields (schema: `packages/coding-agent/src/config/models-config-schema-bundle.ts`).

**Cache**: `<agent dir>/models.db`, table `model_cache(provider_id, version=15, materialization_policy, updated_at, authoritative, static_fingerprint, header_omitted_model_ids, unrestorable_header_model_ids, header_restore_version, models_hash, models)`, primary key (provider_id, materialization_policy); side tables as in the rows.

**Discovery state**: `{provider, status: idle|ok|empty|cached|unavailable|unauthenticated, optional, stale, fetchedAt, source, models, error}`.

**Gateway listing**: `GET <base>/v1/pi/models` returns `{models:[…]}` rows carrying at least provider, id, name, api, input, cost.

**Bundled `models.json`**: `{version:1, keys, booleanShapes, nodes, compat, providers:[[providerId, …, [[modelId, …]]]], providerHashes}`; an interned encoding where `[n]` references node n and `[-1]` is undefined (`model-catalog-format.ts:1`).

**Session**: model and thinking-level changes are recorded as session entries (rows under selection).

## Reuse

Blood (`$S/blood`): `pkg/fuzzy` (fuzzy.blood; upstream's ranking rules still have to be matched), `pkg/yaml` (models.yml), `pkg/bsqlite` and `pkg/sql` (models.db), `pkg/http` (client, sse.blood), `pkg/cache` (lru.blood), `pkg/jwt` (subject of a token), `std/json`, `std/compress/zstd` (catalog download), `std/hash.blood`, `std/url`, `std/crypto`. There is no KDL package.

Sister port (`packages/llm`, Hermes behaviour, so only shapes and plumbing carry over): `catalog.blood` and `catalog_cache.blood` (context windows), `catalog_data.blood` (price snapshot), `catalog_live.blood` (live `/models` lists, models.dev), `catalog_probe.blood` (endpoint probing), `catalog_switch.blood` (model switch parsing), `catalog_curated.blood`, `model_name.blood`, `provider.blood`, `provider_config.blood`, `effort_choice.blood`, `ollama.blood`.

This port: `packages/core/model.blood` (Model, Price, Effort) is the record to extend.

## Assets

Paths are below upstream `packages/catalog/src`.

| Path | Size | Content |
|---|---|---|
| `models.json` | 1,425,363 B | bundled catalog, 95 providers, one line |
| `compat/rules.json` | 574,521 B | compiled form of all KDL (providers, taxonomy, cascade, behavior, auth, endpoint detection, price changes) |
| `compat/rules/providers/*.kdl` | 131 files, 400,507 B | provider entries: default model, env keys, discovery, seed rows, compat |
| `compat/rules/classes/*.kdl` | 19 files, 93,285 B | model-lineage behaviour |
| `compat/rules/taxonomy/*.kdl` | 23 files, 59,096 B | identity and suffix collapse |
| `compat/rules/runtime/behavior.kdl` | 35,427 B | routing, limits, exclusions, role defaults |
| `compat/rules/auth/*.kdl` | 123 files, 71,137 B | auth and login flows (belongs to auth, listed for completeness) |
| `compat/rules/README.md` | | grammar of the above |

## Rows

### Selector syntax and matching

- [x] CAT-001 (P1) `provider/id` selects that provider's model: exact-case id first, then case-insensitive; two rows matching case-insensitively (without one exact-case hit) resolve to nothing. packages/coding-agent/src/config/model-resolver.ts:554
- [x] CAT-002 (P1) A bare id matches case-insensitively across providers; ties rank by: recent model use, `modelProviderOrder`/canonical provider priority, recent provider use, not-deprioritized, last registry position. packages/coding-agent/src/config/model-resolver.ts:736
- [x] CAT-003 (P1) With no exact hit, a case-insensitive substring of id or name matches; alias ids (ending `-latest` or without `-YYYYMMDD`) beat dated ids; among dated ids only the lexically highest id stays; remaining ties use the preference ranking. packages/coding-agent/src/config/model-resolver.ts:956
- [x] CAT-004 (P1) A `provider/x` selector whose prefix is a known provider (in the pool, a catalog provider, or a discovery provider) never falls back to substring matching or to a sibling id: `anthropic/claude-haiku-5-5` does not resolve to `claude-haiku-4-5`. packages/coding-agent/src/config/model-resolver.ts:956
- [x] CAT-005 (P1) A `provider/id` whose provider bundles that id but lacks it in the pool (no credentials, disabled) is not re-bound to another provider's flat id `provider/id` (e.g. OpenRouter); custom providers with no bundled models are exempt. packages/coding-agent/src/config/model-resolver.ts:830
- [x] CAT-006 (P1) A trailing `:<level>` sets thinking: `off minimal low medium high xhigh max persistent inherit auto`; a literal model id wins over the suffix split (`glm-4.7:max` stays a model). packages/coding-agent/src/config/model-selector.ts:47
- [x] CAT-007 (P1) Level names accept unambiguous prefixes of 2+ characters (`xhi`→xhigh, `med`→medium, `hi`→high); one letter never matches. packages/coding-agent/src/thinking/levels.ts:82
- [x] CAT-008 (P1) An invalid `:suffix` on a non-literal pattern resolves the prefix with warning `Invalid thinking level "<suffix>" in pattern "<pattern>". Using default instead.`; CLI `--model` resolution disables this fallback. packages/coding-agent/src/config/model-resolver.ts:1107
- [x] CAT-009 (P2) A valid `:level` is stripped before a fuzzy match is accepted (`kimi-for-coding:high` must not match `kimi-for-coding-highspeed`), except when the fuzzy hit's id itself ends in `:<level>`. packages/coding-agent/src/config/model-resolver.ts:1107
- [x] CAT-010 (P2) Retired effort-tier variant ids (provider-qualified or bare, incl. `X-thinking`→`X`) resolve to the collapsed logical model; for bare aliases, providers that declared the alias win. packages/coding-agent/src/config/model-resolver.ts:884
- [x] CAT-011 (P2) A raw per-effort wire id listed in a model's `thinking.effortRouting` selects that model, and if exactly one level routes to it (not the default/request id) that level becomes the explicit thinking level; ids routed by two models resolve to nothing. packages/coding-agent/src/config/model-resolver.ts:1044
- [x] CAT-012 (P2) Dotted and dashed digit revisions are equal inside a named provider (`anthropic/claude-fable-5.1` → `claude-fable-5-1`); only dots between digits. packages/coding-agent/src/config/model-resolver.ts:420
- [x] CAT-013 (P2) `@<upstream>` after an OpenRouter or Vercel AI Gateway model pins routing (`{only:[upstream]}`); slug is `[a-z0-9-]` segments joined by `/`; `:level` may follow; ids with a literal `@` (`x@default`, `@cf/…`) stay literal. packages/coding-agent/src/config/model-selector.ts:118
- [x] CAT-014 (P2) Under an `enabledModels` allow-list, `id@upstream` only picks a listed pin or pins a listed unpinned route, never re-pins; a bare `provider/id` picks the unpinned route, else the first listed pin. packages/coding-agent/src/config/model-resolver.ts:1203
- [x] CAT-015 (P2) Unresolved `provider/id` errors append ` Did you mean a, b, c?` with up to 3 fuzzy matches of that provider's ids (thinking suffix ignored). packages/coding-agent/src/config/model-resolver.ts:1023
- [x] CAT-016 (P2) `openrouter/<id>:<route>` (e.g. `:nitro`, `:free`) of a catalog model is accepted as a clone with that id; a thinking level name is never a route; a `-YYYYMMDD` date falls back to the undated model. packages/coding-agent/src/config/model-resolver.ts:258
- [ ] CAT-017 (P2) A `:fast`/`:ultrafast`/`:slow`/`:std` suffix (2+ letter prefixes, before or after the thinking suffix) on `--model` or `/model` selects service tier priority/ultrafast/flex/none unless the whole selector is a literal id; unsupported: `<provider>/<id> cannot run at the "<speed>" speed.` packages/coding-agent/src/config/model-selector.ts:63
- [x] CAT-018 (P3) `amazon-bedrock/<inference-profile ARN>` (or the bare ARN) resolves to a synthetic model `Bedrock inference profile` (api `bedrock-converse-stream`, text, zero cost, unknown limits) inheriting the provider's base URL, headers, transport and guardrail fields. packages/coding-agent/src/config/model-resolver.ts:317
- [x] CAT-019 (P3) Vertex-style ids with a declared revision suffix (`claude-opus-4-8@default`) also resolve without the suffix. packages/coding-agent/src/config/model-resolver.ts:517

### CLI and session model resolution

- [x] CAT-020 (P1) `--model` order: exact `provider/id` against the full catalog; exact bare id among authenticated models; same with `:level` stripped; role name (`smol`, `@smol`, `*`, custom role); provider-scoped then fuzzy match; unauthenticated catalog last. packages/coding-agent/src/config/model-resolver.ts:2750
- [x] CAT-021 (P1) A bare catalog id that only unauthenticated providers carry (e.g. `default` → `cursor/default`) never shadows a configured role of that name. packages/coding-agent/src/config/model-resolver.ts:2376
- [x] CAT-022 (P1) Errors: `No models available. Check your installation or add models to models.json.`; `Unknown provider "<p>". Run "omp models" to see available providers/models.`; `Model "<m>" not found.<hint> Run "omp models" to see available models.` packages/coding-agent/src/config/model-resolver.ts:2750
- [x] CAT-023 (P1) `--provider P --model id` restricts matching to P (case-insensitive provider name, redundant `P/` prefix stripped). packages/coding-agent/src/config/model-resolver.ts:2750
- [x] CAT-024 (P2) Disabled providers are removed before matching; if only a disabled one matches: `Provider "<p>" is disabled. Remove "<p>" from disabledProviders to use "<m>".`; an unqualified id falls through to an enabled provider with the same id. packages/coding-agent/src/config/model-resolver.ts:2466
- [ ] CAT-025 (P2) A saved session model (`provider/id[@upstream][:level]`) is restored only if it is chat or tiny kind, enabled and has configured auth; checking it runs no `!command` and refreshes no token; a literal `@` id wins over a pin reading. packages/coding-agent/src/config/model-resolver.ts:2009
- [ ] CAT-026 (P2) Resuming a session whose model belongs to a discovery provider with an empty cache refreshes only that provider first. packages/coding-agent/src/config/model-resolver.ts:2027
- [ ] CAT-027 (P3) Startup resolves a provider-qualified default role by loading only that provider's catalog, loading the rest only when a bare alias, literal id or fuzzy match elsewhere could change the answer; results equal full resolution. packages/coding-agent/src/config/model-resolver.ts:2572

### Default model and roles

- [x] CAT-028 (P1) With no configured model, the startup model is the first available provider default (account-marked `isProviderDefault`, else the KDL `default-model`); providers with `automatic-default #false` are never chosen; with no default at all the first available model. packages/coding-agent/src/config/model-resolver.ts:92
- [x] CAT-029 (P1) Providers with a concrete credential (key/login) beat ambient-only ones (Bedrock profile, Vertex ADC) for the startup default; several providers sharing the same default id rank by canonical provider priority. packages/coding-agent/src/config/model-resolver.ts:92
- [x] CAT-030 (P1) Built-in roles: chat `default smol slow vision plan commit tiny memory task advisor widget`; kind `image web speech dictation judge`; tags/names as in the MODEL_ROLES table (e.g. SMOL "Fast", SLOW "Thinking", PLAN "Architect", TASK "Subtask"). packages/coding-agent/src/config/model-roles.ts:56
- [x] CAT-031 (P1) A role reference is `@role`, legacy `pi/role`, or `*` (default), optionally `:level`; bare role names are not aliases in pattern lists; unknown `@name` is not a role unless `modelRoles` defines it. packages/coding-agent/src/config/model-resolver.ts:1283
- [x] CAT-032 (P1) A role value is a comma-separated or array list of patterns tried in order; the first that matches an available model wins and keeps its own `:level`; `default` or empty resolves to nothing (session model). packages/coding-agent/src/config/model-resolver.ts:1720
- [x] CAT-033 (P1) Role values may name other roles (recursively); cycles are cut by using the built-in chain of the role; a suffix on the alias (`@smol:low`) applies to every expanded pattern. packages/coding-agent/src/config/model-resolver.ts:1426
- [x] CAT-034 (P1) Unconfigured `smol` and `slow` use `modelRoles.default` first, then their built-in priority chain from KDL `role-default-models`. packages/coding-agent/src/config/model-resolver.ts:1415
- [x] CAT-035 (P1) Unconfigured `tiny` and `widget` follow `smol`; `memory` follows `tiny`; `advisor` uses a configured `slow` else the slow chain and never inherits the default model. packages/coding-agent/src/config/model-resolver.ts:1348
- [x] CAT-036 (P1) Agent model precedence: per-call request, then `task.agentModelOverrides`, then agent frontmatter `model`, then session model; `default`, `@default`, `*`, `pi/default` in frontmatter mean the session model; `@task` with `modelRoles.task` set uses it. packages/coding-agent/src/config/model-resolver.ts:1523
- [x] CAT-037 (P2) Role chain for retries: the role's primary then `retry.fallbackChains[role]` if set (even empty), else the role's built-in chain; duplicate routes collapse; the first candidate records a skipped provider-qualified selector (`replaces`). packages/coding-agent/src/config/model-resolver.ts:1834
- [x] CAT-038 (P2) If a spawned agent's chosen model has no usable auth, later entries of its pattern list, then the parent's model (if authenticated) are used; keyless local providers count as authenticated. packages/coding-agent/src/config/model-resolver.ts:2070
- [x] CAT-039 (P2) Per-call model grants match only literal `provider/id` (or OpenRouter route) plus optional `:level`/`@upstream`: no roles, globs or fuzzy. packages/coding-agent/src/config/model-resolver.ts:1885
- [x] CAT-040 (P2) `task.agentPrewalk` `off|false` disables, `on|true` uses the agent's `prewalk` target or `@smol`, anything else is the target pattern; without override, frontmatter `prewalk: true|<pattern>` applies. packages/coding-agent/src/config/model-resolver.ts:1599
- [x] CAT-041 (P2) `task.agentAdvisor` `off`/`on`/pattern overrides frontmatter `advisor`; a returned pattern is expanded against the parent's roles before becoming the child's `advisor` role. packages/coding-agent/src/config/model-resolver.ts:1634
- [x] CAT-042 (P2) Custom roles appear after built-ins in this order: `cycleOrder` entries, `modelRoles` keys, `modelTags` keys; `modelTags.<role>` overrides `name`, `color` (theme foreground key only) and `hidden`. packages/coding-agent/src/config/model-roles.ts:126
- [x] CAT-043 (P2) Role pickers offer only models of the role's kind: chat roles chat (tiny/memory also tiny), `image`, `speech`=tts, `dictation`=stt, `web`=search kind or chat with `webSearch`, `judge`=judge/tiny/chat. packages/coding-agent/src/config/model-roles.ts:37
- [x] CAT-044 (P2) `modelRoleStorage` `global` (default) writes role edits to the profile config, `project` lets the user choose project or global, `session` keeps them in the session only. packages/coding-agent/src/config/model-settings.ts:182

### Scope (`--models`, `enabledModels`) and cycling lists

- [x] CAT-045 (P1) `enabledModels` (path-scoped) restricts usable models to its matches; if non-empty and nothing matches, there is no usable model (no fallback to all). packages/coding-agent/src/config/model-resolver.ts:2301
- [x] CAT-046 (P1) `--models`/scope patterns: globs (`* ? [`) match `provider/id` or bare id and may carry `:level`; plain patterns use the matcher; `@role` contributes its one resolved model; duplicates collapse in pattern order. packages/coding-agent/src/config/model-resolver.ts:2186
- [x] CAT-047 (P1) `cycleOrder` defaults to `["smol","default","slow"]` for role cycling; the `default` slot is the active model itself (upstream pin kept). packages/coding-agent/src/config/model-settings.ts:52
- [x] CAT-048 (P2) A pattern matching nothing logs `No models match pattern "<p>"`, silently (debug) when it names a non-chat model; scope is chat-only; `:auto` in a scope entry is dropped. packages/coding-agent/src/config/model-resolver.ts:2186
- [x] CAT-049 (P2) A glob ending `:max` first matches literal ids ending `:max`, only then is read as a thinking level. packages/coding-agent/src/config/model-resolver.ts:137
- [x] CAT-050 (P2) `disabledProviders` (path-scoped) makes a provider unreachable by listing, role or explicit id. packages/coding-agent/src/config/model-resolver.ts:1952

### Path scoping and context promotion

- [x] CAT-051 (P2) Entries of `enabledModels` and `disabledProviders` may be scoped by `path`, `paths`, `pathPrefix` or `pathPrefixes` (with `models` / `providers`); plain strings apply everywhere, scoped ones only at or under that directory. packages/coding-agent/src/config/settings.ts:666
- [ ] CAT-052 (P2) Context promotion switches only to the model's `contextPromotionTarget` (`provider/id`, or an id on the same provider) when it is available, different and has a strictly larger known window; the switch is temporary (`model_change`, role "fallback"). packages/coding-agent/src/session/role-models.ts:61

### Launch flags, slash commands and cycling

- [x] CAT-053 (P1) `--model <pattern>` picks the session model and overrides the `default` role for the run with that selector and thinking level (`--thinking` wins over a `:level`). packages/coding-agent/src/main.ts:1626
- [x] CAT-054 (P1) `--thinking` accepts `off minimal low medium high xhigh max persistent auto` (not `inherit`). packages/coding-agent/src/thinking/levels.ts:299
- [ ] CAT-055 (P1) `/model` (alias `/models`) without argument opens the picker (non-TUI: prints the current model); with a selector switches and persists: `Model set to <provider>/<id>.`; unknown: `Unknown model: <sel>. Use ACP `session/setModel` for picker-driven selection or list available models with /model.` packages/coding-agent/src/slash-commands/builtin-modes.ts:556
- [x] CAT-056 (P1) `/switch` changes the model for this session only (`Session-only model: <provider>/<id>.`), accepting fuzzy id, `provider/id`, `@role`, `:level`, `:speed`; alt+p opens the temporary picker. packages/coding-agent/src/slash-commands/builtin-modes.ts:596
- [ ] CAT-057 (P1) Setting a model needs configured auth (`No API key for <provider>/<id>`), appends a `model_change` session entry (role, or `temporary`), records model usage and, if persisting, writes the role keeping its existing `:level`. packages/coding-agent/src/session/model-controls.ts:280
- [ ] CAT-058 (P1) After a model switch the current thinking level (or `auto`) carries over, clamped to the new model; the model's default level applies only when none is set. packages/coding-agent/src/session/model-controls.ts:760
- [x] CAT-059 (P1) Ctrl+P / shift variant cycles the `cycleOrder` roles forward/backward; roles without an available model are skipped; with fewer than two: `Unset cycle roles: <list>.` or `Need at least two role models to cycle.` followed by ` Open /model → Roles.`; a chip track shows the active role. packages/coding-agent/src/modes/controllers/input-controller.ts:4410
- [x] CAT-060 (P1) Shift+Tab cycles thinking: `off` (only if the model can turn thinking off), `auto`, then the model's efforts; nothing for non-reasoning models. packages/coding-agent/src/session/model-controls.ts:640
- [ ] CAT-061 (P2) An unresolved `--model` with no `--provider`, or with a known provider, is retried after extensions register; unknown `--provider` exits with the resolver error; a disabled-provider pin exits immediately. packages/coding-agent/src/main.ts:1626
- [x] CAT-062 (P2) `--smol`, `--slow`, `--plan` (env `PI_SMOL_MODEL`, `PI_SLOW_MODEL`, `PI_PLAN_MODEL`) override those roles for this run only. packages/coding-agent/src/main.ts:1971
- [ ] CAT-063 (P2) Without `--model` and not resuming, a non-empty scope starts on the remembered `default` role when it is inside the scope, else the first scoped model; a settings-derived scope with an unresolved default defers to after extensions load. packages/coding-agent/src/main.ts:1451
- [x] CAT-064 (P2) `--preset <name>` starts on that preset; missing: `Model preset not found: <name>`; bad: `Model preset "<name>" is malformed: <reason>`. packages/coding-agent/src/main.ts:1950
- [ ] CAT-065 (P2) `--prewalk`/`--prewalk-into` (default target `@smol`, setting `prewalk.into`) with `--no-prewalk` fails `--no-prewalk cannot be combined with --prewalk or --prewalk-into`; `--plan-yolo-into` needs `--plan-yolo`. packages/coding-agent/src/main.ts:1665
- [ ] CAT-066 (P2) The current cycle slot is the last recorded role only if it still resolves to the active model, else the first slot with the active model, else slot 0; a role's explicit `:level` is applied on switch. packages/coding-agent/src/session/model-controls.ts:78
- [x] CAT-067 (P2) Flat model cycling uses the `--models` scope (only entries with a key, applying each scoped `:level` unless `auto`) else all available models (`No API key for …` if the next has none). packages/coding-agent/src/session/model-controls.ts:430
- [x] CAT-068 (P2) `/fast [on|off]` and `/ultrafast` toggle the active family's service tier with `<Tier> mode enabled.`/`disabled.`, `<Tier> is unavailable for <model>.` (+ ` Use /fast on.` / ` Fast is already on.`), or `Ultrafast is unavailable on <id>; fell back to Fast.`; `/fast ultra` means ultrafast. packages/coding-agent/src/slash-commands/builtin-modes.ts:199
- [ ] CAT-069 (P2) Service tier values per family: OpenAI `none auto default flex scale priority ultrafast`, Anthropic `none priority`, Google `none flex priority`, Devin `none priority`; `--service-tier` overrides the OpenAI tier; subagent values add `inherit` and broadcast `priority`/`flex` only to families that realize them. packages/coding-agent/src/config/service-tier.ts:23
- [x] CAT-070 (P3) Fireworks and fireworks-nexus priority comes only from the Fireworks Tier setting, never for `-fast` ids. packages/coding-agent/src/session/model-controls.ts:118
- [ ] CAT-071 (P3) An invalid `task.agentServiceTierOverrides` shape or value errors naming the expected values. packages/coding-agent/src/config/service-tier.ts:103

### Thinking level policy

- [x] CAT-072 (P1) A new session's level is: the default role's explicit `:level`; else the model's `thinking.defaultLevel`; else `defaultThinkingLevel` (`auto`/`persistent` settings win over the model default). packages/coding-agent/src/thinking/levels.ts:201
- [x] CAT-073 (P1) A requested level is clamped to the model's supported efforts; `off` on a model that requires effort becomes its lowest effort. packages/coding-agent/src/thinking/levels.ts:157
- [ ] CAT-074 (P1) Level changes are journaled as thinking-level entries (with `configured: "auto"` in auto mode), emit `thinking_level_changed`, and only persist a non-off level to `defaultThinkingLevel` when asked. packages/coding-agent/src/session/model-controls.ts:690
- [ ] CAT-075 (P2) `auto` classifies each user turn (4 s timeout) into an effort never below `low` (unless the model has nothing higher), clamped to the model and ceiling; on failure the last or provisional level stays; `ultrathink` forces the highest. packages/coding-agent/src/session/model-controls.ts:780
- [ ] CAT-076 (P2) `task.maxEffort`/`task.maxEffortByModel` cap automatic and agent-chosen levels (not explicit user choices); unsatisfiable: `<provider>/<id> has no supported thinking effort at or below task.maxEffort=<e>`. packages/coding-agent/src/thinking/levels.ts:497
- [x] CAT-077 (P2) Task `effort` `lo`/`med`/`hi` maps to the lowest, lower-middle, highest non-persistent effort; models without an effort surface keep the default. packages/coding-agent/src/thinking/levels.ts:362
- [x] CAT-078 (P3) `chillax` in a prompt lowers effort to the model floor only on per-message-effort models. packages/coding-agent/src/session/model-controls.ts:850

### Model presets

- [ ] CAT-079 (P2) `/modelpreset [list|save|switch|clear|delete] [name]`; with no args in the TUI a searchable picker opens on the active preset. packages/coding-agent/src/slash-commands/builtin-modes.ts:841
- [ ] CAT-080 (P2) Preset shape `modelPresets.<name>: {modelRoles:{role: selector|null}, defaultThinkingLevel?}`; names match `^[a-zA-Z][\w-]*$` else `Invalid preset name "<n>": use a letter, then letters, digits, - or _`; the highest config layer owning a name wins whole. packages/coding-agent/src/config/model-presets.ts:40
- [ ] CAT-081 (P2) Save writes only that entry to global config (`Saved model preset "<n>"`, or a shadowed warning naming the layer); a session on a preset saves preset roles plus its own edits, `null` for cleared roles. packages/coding-agent/src/config/model-presets.ts:230
- [ ] CAT-082 (P2) Switching checks the preset's default model first (nothing changes if unavailable: `Preset "<n>" not applied: <reason>`), clears `--model`/`--smol` overrides and session edits, sets `modelPreset` (unless session storage), switches model and level. packages/coding-agent/src/config/model-presets.ts:380
- [x] CAT-083 (P2) Result texts: `Switched to preset "<n>" (<p>/<id> · <level>)`, `Preset not found: <n>`, `Preset "<n>" is malformed: <reason>`, and the `clear` variants. packages/coding-agent/src/config/model-presets.ts:440
- [ ] CAT-084 (P2) `modelPreset` names the preset new sessions start on; the session file records `{preset?, roles?, defaultThinkingLevel?}` and resume restores it; edits stay session-local until saved, with the unsaved-edits warning on resume/fork/rewind. packages/coding-agent/src/config/model-presets.ts:100
- [x] CAT-085 (P2) Delete removes the global entry and clears `modelPreset` if it named it; a preset defined by project/overlay is reported as such. packages/coding-agent/src/config/model-presets.ts:290

### `omp models`

- [x] CAT-086 (P1) `omp models` = `ls`; `list` is an alias; actions `ls find refresh`; any other first word is a provider filter; flags `--json --kind <kind|all> (default chat) -e <ext> --no-extensions --config <file>`. packages/coding-agent/src/commands/models.ts:13
- [x] CAT-087 (P1) Listing uses the cache when fresh (`online-if-uncached`), never runs `!command` keys or headers; `refresh` forces `online`, mints command credentials, and prints `Refreshing models from all providers…` on a TTY stderr. packages/coding-agent/src/cli/models-cli.ts:293
- [x] CAT-088 (P1) `ls <p>` shows the exact provider if it matches, else (and for `find`) substring over `provider/id`, name, provider display name; sorted by provider then id. packages/coding-agent/src/cli/models-cli.ts:151
- [x] CAT-089 (P1) Output: per provider a bold heading `<Display Name> (<count>)` and a box table `model context max-out thinking images audio`; numbers compacted, `-` unknown; thinking = effort list, `yes`, or `-`; images reflects what is sent on the wire. packages/coding-agent/src/cli/models-cli.ts:105
- [x] CAT-090 (P1) Empty: `No models available. Set API keys in environment variables.` / `No models matching "<pattern>"`. packages/coding-agent/src/cli/models-cli.ts:151
- [x] CAT-091 (P2) `find` without pattern: ``omp models find` requires a search substring, e.g. `omp models find minimax``` on stderr, exit 1. packages/coding-agent/src/cli/models-cli.ts:295
- [x] CAT-092 (P2) `--json` prints `{"models":[{provider,kind,id,selector,name,contextWindow,maxTokens,reasoning,thinking,input,cost,pricingStatus,compat}]}`; `compat.extraBody` values (also under `whenThinking`) are `[redacted]`; current time-band prices. packages/coding-agent/src/cli/models-cli.ts:69
- [ ] CAT-093 (P2) Listing warns on stderr for extension load errors, config warnings and `Warning: <provider> model discovery failed (<status>): <error>`; models.yml errors print `Warning: models.yml validation failed — custom providers disabled` (or `— the entries named below were skipped`) with the message. packages/coding-agent/src/cli/models-cli.ts:151
- [ ] CAT-094 (P2) Extensions (`-e`, `extensions` setting) register providers before listing and their catalogs are discovered. packages/coding-agent/src/cli/models-cli.ts:240

### models.yml loading and validation

- [x] CAT-095 (P1) Custom config is `<agentDir>/models.yml` (fallback `.yaml`); a `models.json` beside it is migrated once to YAML (owner-only, atomic) when no yml/yaml exists. packages/coding-agent/src/config/config-file.ts:30
- [x] CAT-096 (P1) Top keys `providers`, `providerIcons`, `fallbackImageCountBudget` (positive int or `off`, default 5); a missing file is not an error. packages/coding-agent/src/config/models-config-schema-bundle.ts:500
- [x] CAT-097 (P1) A provider entry must set at least one of baseUrl, headers, apiKey, `auth: none`, compat, disableStrictTools, guardrailIdentifier, requestMetadata, remoteCompaction, modelOverrides, discovery, models; else `Provider <p>: must specify …`. packages/coding-agent/src/config/models-config.ts:211
- [x] CAT-098 (P1) Declared models need `baseUrl` (`Provider <p>: "baseUrl" is required when defining custom models.`), an `apiKey` unless `auth` is `none`/`oauth`, and an `api` at provider or model level. packages/coding-agent/src/config/models-config.ts:246
- [x] CAT-099 (P1) `api` is one of the listed wire apis (openai-completions, openai-responses, openai-codex-responses, azure-openai-responses, anthropic-messages, bedrock-converse-stream, google-generative-ai, google-vertex, the decisions/systemone/typesafe set); models may also name a runner api except web-search. packages/coding-agent/src/config/models-config-schema-bundle.ts:165
- [x] CAT-100 (P1) Invalid entries are dropped individually (model, override, a provider's models, or the provider) with one message each plus ` The model was skipped.`/`override`/`provider entry`/`declared models`; everything else loads. packages/coding-agent/src/config/models-config.ts:388
- [x] CAT-101 (P1) `discovery.type` is ollama|llama.cpp|lm-studio|openai-models-list|proxy|litellm|openrouter|apple-foundation-models, with `timeoutMs` > 0; `injectV1` only for openai-models-list, `advertisedReasoning` only for openai-models-list/lm-studio/proxy; non-proxy discovery needs `api` or `type`. packages/coding-agent/src/config/models-config-schema-bundle.ts:400
- [x] CAT-102 (P1) `apiKey` and header values: `!cmd` runs `/bin/sh -c` (10 s timeout, stdout trimmed, success cached, failure retried after 30 s, concurrent calls share one run); otherwise an env var of that exact name if non-empty, else the literal. packages/coding-agent/src/config/resolve-config-value.ts:55
- [x] CAT-103 (P2) Schema or YAML errors fail the whole file with `Failed to load config file models, <Schema|stage> error: <path: problem>` (multiple as a `  - ` list); built-in models still work. packages/coding-agent/src/config/config-file.ts:75
- [x] CAT-104 (P2) Unsupported `input` modalities are removed with a warning (key dropped if empty). packages/coding-agent/src/config/models-config.ts:65
- [x] CAT-105 (P2) Unknown `type`/`compat.reasoningDisableMode` values map to the closest known (warning `… is not a known value — using "x"`) or are ignored with the allowed list. packages/coding-agent/src/config/models-config.ts:93
- [x] CAT-106 (P2) Unknown compat keys are kept and only reported as diagnostics with their dotted path. packages/coding-agent/src/config/models-config.ts:457
- [x] CAT-107 (P2) `kind` must be one the model's api serves: `… kind "<k>" does not match api "<a>", which serves kind "x" or "y".` packages/coding-agent/src/config/models-config.ts:269
- [x] CAT-108 (P2) `contextWindow`/`maxTokens` must be > 0; `maxContextWindow` a positive integer >= contextWindow; `imageCountBudget` positive integer; empty strings for id, name, baseUrl, apiKey, contextPromotionTarget, compactionModel are rejected. packages/coding-agent/src/config/models-config-schema-bundle.ts:277
- [x] CAT-109 (P2) `thinking` needs `efforts` (or legacy `levels`, or `minLevel`+`maxLevel`); precedence efforts > levels > range; `mode` is effort|budget|google-level|anthropic-adaptive|anthropic-budget-effort. packages/coding-agent/src/config/models-config-schema-bundle.ts:199
- [x] CAT-110 (P2) Provider `type` (serving engine) defaults `api` to openai-completions, applies that provider's catalog rules, and may not contradict the discovery type: `Provider <p>: "type: X" conflicts with "discovery.type: Y", which implies type "Z". …` packages/coding-agent/src/config/models-config.ts:201
- [x] CAT-111 (P2) Without `type`, the endpoint type comes from discovery type, else the provider name (`X`, `X-…`, `…-X`, aliases; two different = none), else a cached endpoint fingerprint (only custom openai-completions http providers). packages/coding-agent/src/config/provider-endpoint-type.ts:33
- [x] CAT-112 (P2) Header records drop empty values; `authHeader: true` adds `Authorization: Bearer <resolved apiKey>` last. packages/coding-agent/src/config/resolve-config-value.ts:181

### Local and configured discovery

- [x] CAT-113 (P1) Without config, `ollama`, `llama.cpp` and `lm-studio` are probed as keyless optional providers (unless disabled or declared in models.yml); absent servers are silent. packages/coding-agent/src/config/model-registry.ts:3135
- [x] CAT-114 (P1) Ollama base: `OLLAMA_BASE_URL`, else `OLLAMA_HOST` (`:port`, bare host, `//host` forms; port 11434 default), else `http://127.0.0.1:11434`. packages/coding-agent/src/config/model-discovery.ts:157
- [x] CAT-115 (P1) Ollama lists `GET /api/tags`, then `POST /api/show {model}` per model (150 ms loopback): context from `num_ctx` else `*.context_length` else 128K default; capabilities thinking/tools/vision/decision; `maxTokens=min(context,default)`; zero cost; base `<host>/v1`. packages/coding-agent/src/config/model-discovery.ts:732
- [x] CAT-116 (P1) Probe timeouts: loopback 250 ms (show/props 150 ms), any other host 10 s, `discovery.timeoutMs` overrides. packages/coding-agent/src/config/model-discovery.ts:138
- [x] CAT-117 (P1) `openai-models-list` GETs `<base>/v1/models` (`injectV1:false` → `<base>/models`, query kept), bearer from the provider key with refresh-on-401. packages/coding-agent/src/config/model-discovery.ts:1229
- [x] CAT-118 (P1) Context comes from max_model_len, context_length, metadata.context_window, native, context_window, limits input+output, the bundled reference, else the discovery default; maxTokens = min(advertised (limits/max_output_tokens/max_completion_tokens/top_provider/max_tokens), reference, 32K or 8192 for anthropic, context). packages/coding-agent/src/config/model-discovery.ts:1300
- [x] CAT-119 (P1) A failed probe reports `HTTP <status> from <url>`; 401/403 marks the provider `unauthenticated`, others `unavailable`; a local transport failure means server absent. packages/coding-agent/src/config/model-discovery.ts:60
- [x] CAT-120 (P2) The implicit ollama provider uses `openai-responses`; a configured `api: openai-responses` rewrites completions rows; `OLLAMA_CONTEXT_LENGTH` (positive int) overrides context and caps maxTokens. packages/coding-agent/src/config/model-registry.ts:3084
- [x] CAT-121 (P2) llama.cpp probes `LLAMA_CPP_BASE_URL` else `:8080` then `:9931`: `/models` plus `/props`; context = meta.n_ctx, else `--ctx-size`/`ctx-size =` from status, else props n_ctx, else n_ctx_train, else default; `-1` max_tokens means max = context; vision from modalities; `decisions` output → judge/typesafe. packages/coding-agent/src/config/model-discovery.ts:845
- [ ] CAT-122 (P2) llama.cpp stored keys are sent as bearer, and it is keyless only when no key source exists. packages/coding-agent/src/config/model-registry.ts:3170
- [x] CAT-123 (P2) LM Studio: `LM_STUDIO_BASE_URL` else `http://127.0.0.1:1234/v1`; merges native `/api/v0/models` (loaded context length beats advertised), decision models become judge. packages/coding-agent/src/config/model-discovery.ts:1229
- [ ] CAT-124 (P2) Selecting a llama.cpp or LM Studio model re-probes its runtime context/maxTokens/input (lazy load). packages/coding-agent/src/config/model-registry.ts:1863
- [x] CAT-125 (P2) Discovered ids matched to a bundled reference inherit name, limits, input and reasoning (not cost); only the row's own per-token `pricing` sets cost; reasoning-effort compat only from a same-provider reference. packages/coding-agent/src/config/model-discovery.ts:1320
- [x] CAT-126 (P2) A sole non-text output modality routes the row: embeddings→embedding, image→image, speech→tts, transcription→stt (context null for image, maxTokens null). packages/coding-agent/src/config/model-discovery.ts:1070
- [x] CAT-127 (P2) Advertised reasoning (`supported_reasoning_levels`, `metadata.*`, OpenRouter `reasoning` object, `reasoning:false`, `reasoning_effort_map`, `reasoning_required`, `none`) sets efforts/default unless `advertisedReasoning:false`. packages/coding-agent/src/config/model-discovery.ts:1147
- [x] CAT-128 (P2) `proxy` discovery routes `supported_endpoint_types` anthropic→anthropic-messages, openai→openai-completions, else provider api; zero cost. packages/coding-agent/src/config/model-discovery.ts:1545
- [ ] CAT-129 (P2) `litellm` (default `http://localhost:4000/v1`) uses rich model info (mode filter, per-model api), falling back to `/v1/models`; usage provider registered. packages/coding-agent/src/config/model-discovery.ts:1470
- [x] CAT-130 (P2) `openrouter` discovery lists openrouter.ai without the provider's key and serves through the provider's baseUrl/api; unavailable: `OpenRouter model list unavailable from <url>/models`. packages/coding-agent/src/config/model-discovery.ts:623
- [ ] CAT-131 (P2) A row whose identity is ambiguous across vendors is skipped with a warning, not failing the list. packages/coding-agent/src/config/model-discovery.ts:1456
- [ ] CAT-132 (P3) On macOS arm64 the on-device `apple/on-device` model is offered when the bridge reports it available. packages/coding-agent/src/config/model-discovery.ts:653

### Model registry: listing and authentication

- [x] CAT-133 (P1) Model lists default to chat models; other kinds (image, tts, stt, embedding, rerank, video, …) are listed only when that kind or "all" is asked for. packages/coding-agent/src/config/model-registry.ts:5357
- [x] CAT-134 (P1) A model is "available" only if its provider is not disabled and is keyless, or has a key source, or keys say it is keyless; this check never runs a key command or an OAuth refresh. packages/coding-agent/src/config/model-registry.ts:5691
- [x] CAT-135 (P1) Ambient environment auth counts: env-var key aliases are honoured (xai-oauth may borrow XAI_API_KEY) and keyless markers count as configured. packages/coding-agent/src/config/model-registry.ts:5717
- [x] CAT-136 (P1) A disabled provider yields no API key and `find(provider, id)` returns nothing for it. packages/coding-agent/src/config/model-registry.ts:5838
- [x] CAT-137 (P1) A keyless provider without a key source gets the sentinel key "N/A"; keyless login placeholders such as `lm-studio-local` are never sent as a bearer token. packages/coding-agent/src/config/model-provider-discovery.ts:45
- [ ] CAT-138 (P2) "Concrete auth" excludes the ambient Bedrock and Vertex sentinel values and borrowed env aliases. packages/coding-agent/src/config/model-registry.ts:5736
- [x] CAT-139 (P2) Providers `local` and `web` are always keyless unless disabled. packages/coding-agent/src/config/model-registry.ts:3138
- [ ] CAT-140 (P2) A 401 forced refresh drops the cached results of that provider's `!command` keys and headers so they run again. packages/coding-agent/src/config/model-registry.ts:981
- [ ] CAT-141 (P2) Requesting key and headers for a model without any key fails with `No API key found for "<provider>"`. packages/coding-agent/src/config/model-registry.ts:5935
- [x] CAT-142 (P2) A provider's base URL is the runtime or config override, else the first chat model's baseUrl, else any of its models'. packages/coding-agent/src/config/model-registry.ts:5877
- [ ] CAT-143 (P2) Suppressing a selector until a time (rate-limit cooldown) applies to aliases too and is cleared by explicitly selecting the model or refreshing its provider. packages/coding-agent/src/config/model-registry.ts:6528

### Model registry: composition of the catalog

- [ ] CAT-144 (P1) The catalog is composed in this order: bundled rows, provider overrides, cached discovery rows, live discovery, custom models, model overrides, extension providers. packages/coding-agent/src/config/model-registry.ts:2528
- [x] CAT-145 (P1) A custom model inherits name, reasoning, thinking, input, limits, cost, supportsTools, omitMaxOutputTokens and compat from the matching bundled model (reasoning-effort compat fields only from the same provider). packages/coding-agent/src/config/custom-models.ts:141
- [x] CAT-146 (P1) Without a bundled match a custom model gets contextWindow 128000, maxTokens 16384, zero cost, input ["text"] and name = id; explicit cost and limits always win over catalog corrections. packages/coding-agent/src/config/custom-models.ts:141
- [x] CAT-147 (P2) Models of implicit local providers (auto-probed) sort after all others, so a bare id resolves to a configured provider first. packages/coding-agent/src/config/model-registry.ts:872
- [x] CAT-148 (P2) Vertex rows whose URL still needs `{project}`/`{location}` are hidden unless a project (GOOGLE_CLOUD_PROJECT, GCP_PROJECT or GCLOUD_PROJECT) and a location (GOOGLE_VERTEX_LOCATION, GOOGLE_CLOUD_LOCATION or VERTEX_LOCATION) are set; rows with api google-vertex stay. packages/coding-agent/src/config/model-registry.ts:860
- [x] CAT-149 (P2) A custom model with the same provider and id as a bundled one replaces the bundled transport: its headers and compat are not carried over. packages/coding-agent/src/config/model-registry.ts:2706
- [x] CAT-150 (P2) A custom model is treated as OAuth when `auth: oauth`, or when auth is unset and the api is anthropic-messages. packages/coding-agent/src/config/custom-models.ts:141
- [x] CAT-151 (P2) `modelOverrides` keys may contain `*` (which also matches "/"); every matching wildcard is layered in file order with the exact key on top. packages/coding-agent/src/config/custom-models.ts:248
- [x] CAT-152 (P2) In an override, compat, headers, cost, promptCache and remoteCompaction merge field by field; other fields such as thinking replace the value. packages/coding-agent/src/config/model-patch.ts:430
- [x] CAT-153 (P2) Overriding `api` re-derives the model kind (the runner api's kind, else chat); an override kind the api cannot serve is ignored with a warning. packages/coding-agent/src/config/model-registry.ts:5064
- [x] CAT-154 (P2) A contextWindow override on a model whose rules clamp overrides (Codex) is limited to the server maximum. packages/coding-agent/src/config/model-registry.ts:5048
- [x] CAT-155 (P2) With the extended-context setting off, a long-context model is capped at its price threshold unless it is marked uncapped. packages/coding-agent/src/config/model-registry.ts:5117
- [x] CAT-156 (P2) With extended context on, or a per-model compaction threshold above the standard window, the window widens to maxContextWindow, evaluated per session. packages/coding-agent/src/config/model-registry.ts:5023
- [x] CAT-157 (P2) An explicit contextWindow override, or a row marked authoritative, is never moved by the context-window setting. packages/coding-agent/src/config/model-registry.ts:5117
- [x] CAT-158 (P2) A provider `baseUrl` override applies to the apis of models that inherit it (all apis for transport pi-native), wins over discovered and bundled URLs, and survives discovery merges. packages/coding-agent/src/config/model-patch.ts:52
- [x] CAT-159 (P2) An unknown compat key only warns, once per key: `Unknown compat key in <path>: <keyPath> (configuration still loaded).`; all load warnings are prefixed with the models.yml path. packages/coding-agent/src/config/model-registry.ts:2089
- [x] CAT-160 (P3) An override keyed by a retired variant id re-binds to the current model. packages/coding-agent/src/config/custom-models.ts:248
- [x] CAT-161 (P3) For api openrouter-decisions an overridden base URL moves to the `/api/alpha` sibling. packages/coding-agent/src/config/model-patch.ts:52
- [ ] CAT-162 (P3) In gateway mode models.yml is ignored entirely. packages/coding-agent/src/config/model-registry.ts:3215

### Model registry: refresh and discovery lifecycle

- [x] CAT-163 (P1) Startup serves bundled and cached rows at once and refreshes discovery in the background after the first frame; callers can await that refresh. packages/coding-agent/src/config/model-registry.ts:1555
- [x] CAT-164 (P1) Refresh strategies are online, online-if-uncached and offline; the registry's standard cache TTL is 24 h. packages/coding-agent/src/config/model-registry.ts:478
- [ ] CAT-165 (P2) Extension-provider discovery results are reused for 2 h; failed or partial ones are retried after 5 min. packages/catalog/src/model-manager.ts:33
- [ ] CAT-166 (P2) An extension's discovery is cut off after 15 s with `model discovery timed out after <n>ms`. packages/coding-agent/src/config/model-registry.ts:221
- [ ] CAT-167 (P2) Opening a model view re-reads models.yml when its mtime changed, re-discovers after the TTL, and revalidates signed-in lists older than 5 min or failed, at most once per 60 s per provider; it never goes online if the session never did. packages/coding-agent/src/config/model-registry.ts:1643
- [x] CAT-168 (P2) A cache written before the last models.yml change forces an online fetch. packages/coding-agent/src/config/model-registry.ts:4010
- [ ] CAT-169 (P2) Discovery state per provider is one of idle, ok, empty, cached, unavailable, unauthenticated, with optional, stale, fetchedAt, source, models and error. packages/coding-agent/src/config/model-provider-discovery.ts:83
- [ ] CAT-170 (P2) A configured provider that needs auth but has no key is `unauthenticated` and still serves its cached rows. packages/coding-agent/src/config/model-registry.ts:3020
- [ ] CAT-171 (P2) An unreachable optional local provider is not probed again for 60 s, and concurrent processes share one probe claim in models.db. packages/coding-agent/src/config/model-registry.ts:225
- [ ] CAT-172 (P2) llama.cpp is re-probed even when its cache is fresh. packages/coding-agent/src/config/model-registry.ts:4010
- [ ] CAT-173 (P2) For account-scoped OAuth providers (kiro, openai-codex) discovery runs per account and takes the union; if one account fails the previous list is kept. packages/coding-agent/src/config/model-provider-discovery.ts:125
- [ ] CAT-174 (P3) Discovery requests honour `PI_PROXY_<PROVIDER>`, then `PI_PROXY`. packages/coding-agent/src/config/model-registry.ts:4180

### Extension-registered providers

- [ ] CAT-175 (P2) registerProvider with models replaces that provider's models; with only baseUrl or headers it overrides them. packages/coding-agent/src/config/model-registry.ts:6213
- [ ] CAT-176 (P2) Defining models without credentials fails with `"apiKey" or "oauth" is required when defining models.` packages/coding-agent/src/config/model-registry.ts:6213
- [ ] CAT-177 (P2) An extension may add an OAuth login (with a modifyModels transform over the whole catalog), fetchDynamicModels, usage, credentials, streaming, image generation, model discovery and web search; its apiKey does not hide the OAuth login. packages/coding-agent/src/config/model-registry.ts:6213
- [ ] CAT-178 (P2) Unregistering or reloading an extension restores the static models it had replaced. packages/coding-agent/src/config/model-registry.ts:6148
- [ ] CAT-179 (P3) Registering streamSimple without api fails with `Provider <p>: "api" is required when registering streamSimple.` packages/coding-agent/src/config/model-registry.ts:6213
- [ ] CAT-180 (P3) Unknown rule directives fail a registration; unknown ones in optionalRules are skipped. packages/coding-agent/src/config/model-registry.ts:6843

### Bundled catalog, merge and cache

- [ ] CAT-181 (P1) The bundled catalog is embedded and decoded per provider on first use; lookup by `<provider>/<id>` fails with `unknown model "<spec>" (not in bundled catalog)` or `model must be <provider>/<model-id>, got "<spec>"`. packages/catalog/src/models.ts:75
- [x] CAT-182 (P1) Per provider the sources merge static, then cache, then models.dev fallback, then live discovery, later ones winning by id; an additive-only fallback may add ids but never replace bundled metadata. packages/catalog/src/model-manager.ts:276
- [x] CAT-183 (P1) Under online-if-uncached a fresh authoritative cache with an unchanged bundled slice is returned without any network request. packages/catalog/src/model-manager.ts:369
- [x] CAT-184 (P1) A provider cache is fresh for 2 h by default (negative age counts as stale); a non-authoritative snapshot is retried after 5 min. packages/catalog/src/model-manager.ts:33
- [x] CAT-185 (P1) A failed first fetch with no prior cache writes nothing, so the next launch retries at once; with a prior cache it is rewritten as non-authoritative and keeps serving. packages/catalog/src/model-manager.ts:496
- [ ] CAT-186 (P1) The cache is SQLite `<agent dir>/models.db` (WAL, synchronous NORMAL) with tables model_cache (schema version 15), model_cache_freshness, thinking_capability, endpoint_type_detection, local_model_discovery_probe and composed_catalog. packages/catalog/src/model-cache.ts:345
- [x] CAT-187 (P2) Offline never fetches; online always fetches. packages/catalog/src/model-manager.ts:39
- [x] CAT-188 (P2) A successful empty endpoint answer counts for this run but is not cached as authoritative, so it is retried. packages/catalog/src/model-manager.ts:440
- [x] CAT-189 (P2) For providers marked dynamic-models-authoritative a successful fetch removes bundled ids it did not return. packages/catalog/src/model-manager.ts:426
- [x] CAT-190 (P2) A discovered price of 0 keeps the bundled price unless the provider declares its prices authoritative; live input modalities and reasoning flags replace bundled ones only for providers that declare that. packages/catalog/src/model-manager.ts:94
- [ ] CAT-191 (P2) With no cache for the current credential, the newest list from another credential on the same origin is served as stale; rows for another origin are never used. packages/catalog/src/model-manager.ts:587
- [x] CAT-192 (P2) Request headers are never written to the cache; they are restored from bundled or configured sources, and rows that cannot be rebuilt are omitted until refetched. packages/catalog/src/model-manager.ts:223
- [ ] CAT-193 (P2) The result says where it came from (bundled, cache, models.dev, provider), whether it is stale, updatedAt and the fetch error text. packages/catalog/src/model-manager.ts:149
- [ ] CAT-194 (P2) Cache rows are keyed by provider and build policy (app version, builder version, compiled rules hash); at most 3 policies per provider are kept, so different versions do not evict each other. packages/catalog/src/model-cache.ts:114
- [ ] CAT-195 (P2) Rows older than schema 11 (which could hold credential headers) are deleted with secure_delete on. packages/catalog/src/model-cache.ts:822
- [ ] CAT-196 (P2) A busy, corrupt or unreadable cache database never breaks startup; the bundled list is used (a corrupt database is recovered). packages/catalog/src/model-cache.ts:470
- [x] CAT-197 (P3) Providers with keep-bundled-names keep the bundled display name after discovery. packages/catalog/src/model-manager.ts:108
- [ ] CAT-198 (P3) A large refresh yields to the event loop after about 8 ms of work so the UI stays responsive. packages/catalog/src/model-cache.ts:170

### Pricing

- [x] CAT-199 (P1) Request cost is per-million rates times input, output, cacheRead and cacheWrite tokens, including orchestration tokens, with total as their sum. packages/catalog/src/models.ts:238
- [x] CAT-200 (P1) Long-context rates apply when input+cacheRead+cacheWrite exceeds the threshold (or equals it when marked inclusive). packages/catalog/src/models.ts:158
- [x] CAT-201 (P1) Pricing status is "fixed" when any rate is non-zero, else the row's free, included, variable or unknown; a missing price is never shown as free. packages/catalog/src/models.ts:140
- [x] CAT-202 (P2) With a TTL breakdown, 5-minute cache writes bill at the cacheWrite rate, 1-hour writes at twice the input rate and any unattributed remainder at the cacheWrite rate. packages/catalog/src/models.ts:276
- [x] CAT-203 (P2) A time-based schedule bills off-peak (outside the UTC weekday/minute windows) at offPeakMultiplier; dated effectiveRates select the latest card at the request time. packages/catalog/src/models.ts:180
- [x] CAT-204 (P2) Whether a row is peak or off-peak and the next transition within a week can be queried for display. packages/catalog/src/models.ts:203 — built and tested in catalog, nothing calls it yet.
- [x] CAT-205 (P2) Rule corrections apply to every upstream row: cost-patch overwrites, cost-fallback only fills an all-zero price, long-context tiers may be multipliers of the corrected base, cache-read-at-input-rate and cache-write-rate derive rates. packages/catalog/src/build.ts:178
- [x] CAT-206 (P2) Rule limits apply likewise: limits-patch, max-tokens fallback and ceiling, context-window floor, input modalities. packages/catalog/src/build.ts:323
- [ ] CAT-207 (P3) Invalid schedules are rejected with `Invalid time-based-cost …` errors (duplicate effective-from, bad weekdays, negative rates). packages/catalog/src/pricing.ts:55

### Building a model record and thinking metadata

- [x] CAT-208 (P1) Every discovered, custom or overridden spec passes one builder that classifies identity, resolves thinking and compat from the rules, cleans the name and picks a tokenizer. packages/catalog/src/build.ts:464
- [x] CAT-209 (P1) Model identity (class, family, revision) comes from the taxonomy rules by ranked matchers (exact > bounded > namespace > prefix > glob, then token length); unmatched ids are class "unknown"; equal ties are errors. packages/catalog/src/compat/taxonomy.ts:453
- [x] CAT-210 (P1) Compat flags and thinking ladders are resolved from the KDL cascade; declaration and file order never break ties, and unknown directives are errors at compile time. packages/catalog/src/compat/cascade.ts:565
- [x] CAT-211 (P1) Effort levels are minimal, low, medium, high, xhigh, max, plus the opt-in persistent, which is never chosen automatically. packages/catalog/src/effort.ts:2
- [x] CAT-212 (P1) A non-reasoning model supports no efforts and any requested level resolves to none. packages/catalog/src/model-thinking.ts:71
- [x] CAT-213 (P1) An unsupported effort follows the model's effortMap alias when that targets a served tier unchanged, else steps down to the nearest lower tier, else up to the lowest. packages/catalog/src/model-thinking.ts:100
- [x] CAT-214 (P1) The wire model id is thinking.effortRouting[effort or "off"], else requestModelId, else id. packages/catalog/src/model-thinking.ts:225
- [x] CAT-215 (P1) Suffix collapse merges `-thinking`, `-low`…`-max` and reviewed variant families into one logical model with per-effort wire routing, keeping retired ids and aliases selectable. packages/catalog/src/compat/collapse.ts:1113
- [x] CAT-216 (P2) Persistent on a model without it uses the model's default level if served, else nothing. packages/catalog/src/model-thinking.ts:85
- [x] CAT-217 (P2) Asking a model for an unsupported effort explicitly fails with `Model <p>/<id> does not support thinking` or `Thinking effort <e> is not supported by <p>/<id>. Supported efforts: …`. packages/catalog/src/model-thinking.ts:152
- [x] CAT-218 (P2) Models with an unverified ladder send no reasoning or disable fields unless an effort was chosen. packages/catalog/src/model-thinking.ts:55
- [x] CAT-219 (P2) Models that require an effort default to the tier routed to their default wire id, else the lowest tier. packages/catalog/src/model-thinking.ts:252
- [x] CAT-220 (P2) Default Google thinking budgets are minimal 1024, low 4096, medium 8192, high 16384, xhigh 24575, max 32768; for thinkingLevel APIs max maps to HIGH and minimal to LOW when both route to one wire id. packages/catalog/src/model-thinking.ts:13
- [x] CAT-221 (P2) Anthropic adaptive effort has no minimal tier; it is sent as low. packages/catalog/src/model-thinking.ts:209
- [x] CAT-222 (P2) Host-specific behaviour is chosen by provider id or a case-insensitive substring of the base URL, so proxies with the upstream host in the path are recognised. packages/catalog/src/hosts.ts:30
- [x] CAT-223 (P2) OpenAI computer use is on by default only for direct api.openai.com or Azure endpoints and models of revision 5.4 or later; an explicit setting wins. packages/catalog/src/build.ts:416
- [ ] CAT-224 (P2) Two models are the same only if provider and id match; a gateway model pinned to a single upstream also compares the pin. packages/catalog/src/models.ts:324

### Discovery protocols

- [x] CAT-225 (P1) OpenAI-compatible discovery sends GET <base>/models (one trailing slash trimmed) with Bearer key if present, 10 s timeout; accepts an array or data/models/result/items; drops entries without id, dedupes and sorts by id. packages/catalog/src/discovery/openai-compatible.ts:147
- [ ] CAT-226 (P2) Its errors read `<host>: GET /models returned HTTP <n>`, `GET /models timed out`, `returned invalid JSON`, `returned no model list` or `Could not reach /models`. packages/catalog/src/discovery/openai-compatible.ts:151
- [x] CAT-227 (P2) Ollama Cloud discovery uses /api/tags then /api/show per model for capabilities and context length; base URL defaults to https://ollama.com; DeepSeek V4 output is capped at 65536; decision-capable models become judge rows. packages/catalog/src/provider-models/ollama.ts:135
- [x] CAT-228 (P3) Where a catalog is public, a 401 with a key is retried without the key. packages/catalog/src/discovery/openai-compatible.ts:187

### Built-in provider discovery

- [x] CAT-229 (P1) anthropic: GET /v1/models (x-api-key, or Bearer plus OAuth beta headers for OAuth tokens), merged over bundled and models.dev data; new ids take display_name, max_input_tokens, max_tokens and image support from the reply; models.dev is consulted even without a key. packages/catalog/src/provider-models/openai-compat.ts:5207
- [x] CAT-230 (P1) openai: api.openai.com/v1 list filtered to Responses-capable ids, plus seed rows it lacks and generated `-pro` reasoning aliases. packages/catalog/src/provider-models/openai-compat.ts:953
- [x] CAT-231 (P1) openai-codex: GET <chatgpt backend>/codex/models with originator, version, account-id headers and client_version (x.y.z); custom bases also try /models; 401/402/403 skips that account; authoritative. packages/catalog/src/discovery/codex.ts:129
- [x] CAT-232 (P1) google: paged GET /models?key=…&pageSize=100 (at most 25 pages, repeated page token stops), only with a key. packages/catalog/src/discovery/gemini.ts:88
- [x] CAT-233 (P1) openrouter: chat rows are the tool-capable models with their supported sampling parameters; image, decision, rerank, video, embedding and speech listings add non-chat rows; a successful list replaces the bundled rows; cache is per key. packages/catalog/src/provider-models/openai-compat.ts:2612
- [x] CAT-234 (P1) github-copilot: base URL comes from the token (enterprise or account endpoint); list maps chat and decision rows, long-context variants and vision flags; cache is per account and keeps the Copilot wire headers. packages/catalog/src/provider-models/openai-compat.ts:5135
- [x] CAT-235 (P1) xai-oauth (subscription): curated models first in their order, then other listed ids, excluding runner and excluded ids. packages/catalog/src/provider-models/openai-compat.ts:1524
- [x] CAT-236 (P1) Shared model-metadata catalog: GET https://catalog.stencil.so/models.json.zstd (zstd or JSON) with ETag revalidation and a local copy, `Catalog-Session: new` on the first request, 10 s limit; a failed revalidation serves the in-memory payload; it only adds new ids and fills missing effort ladders. packages/catalog/src/provider-models/openai-compat.ts:215
- [x] CAT-237 (P2) ollama (local): GET /api/tags plus /api/show per model at http://127.0.0.1:11434; context 128000 and max 8192 when unreported; rows use openai-responses at /v1; decision models become judges. packages/catalog/src/provider-models/openai-compat.ts:2453
- [ ] CAT-238 (P2) lm-studio: http://127.0.0.1:1234/v1 (LM_STUDIO_BASE_URL); native /api/v0 and /api/v1 metadata is fetched within 250 ms for context, vision and decision models. packages/catalog/src/provider-models/openai-compat.ts:3128
- [x] CAT-239 (P2) vllm: OpenAI-style list from its default or configured base URL, 10 s limit, cache per base URL. packages/catalog/src/provider-models/openai-compat.ts:4694
- [ ] CAT-240 (P2) litellm: /v1/models is the roster (failure gives no list); /model_group/info, /v2/model/info, /model/info and /v1/model/info (at most 100 pages, 10 s) add limits, prices, api and efforts; non-chat modes are excluded; cache per key. packages/catalog/src/provider-models/openai-compat.ts:4637
- [x] CAT-241 (P2) xai: api.x.ai/v1 over the Responses api with the xAI thinking policy. packages/catalog/src/provider-models/openai-compat.ts:1411
- [x] CAT-242 (P2) deepseek: api.deepseek.com list. packages/catalog/src/provider-models/openai-compat.ts:1565
- [x] CAT-243 (P2) groq: api.groq.com/openai/v1 list. packages/catalog/src/provider-models/openai-compat.ts:1050
- [x] CAT-244 (P2) cerebras: api.cerebras.ai/v1 list with provider-specific metadata mapping. packages/catalog/src/provider-models/openai-compat.ts:1054
- [x] CAT-245 (P2) mistral: api.mistral.ai/v1 list. packages/catalog/src/provider-models/openai-compat.ts:2244
- [x] CAT-246 (P2) zai: coding-plan list, each model routed to the Anthropic (api.z.ai/api/anthropic) or OpenAI (api.z.ai/api/coding/paas/v4) endpoint. packages/catalog/src/provider-models/openai-compat.ts:5468
- [x] CAT-247 (P2) kimi-code and kimi-code-global: list with per-family output caps (default 32000); a successful list replaces the bundled rows; cache per key. packages/catalog/src/provider-models/openai-compat.ts:2967
- [x] CAT-248 (P2) moonshot: api.moonshot.ai/v1 or MOONSHOT_BASE_URL. packages/catalog/src/provider-models/openai-compat.ts:3540
- [x] CAT-249 (P2) opencode-zen and opencode-go: models.dev-backed list at opencode.ai/inference[/go], each id routed to its api (Anthropic, Responses, Google, completions, judge), with seeded judge rows; authoritative and cached per key. packages/catalog/src/provider-models/openai-compat.ts:2318
- [x] CAT-250 (P2) vercel-ai-gateway: only models tagged tool-use, over anthropic-messages. packages/catalog/src/provider-models/openai-compat.ts:2900
- [x] CAT-251 (P2) kilo: api.kilo.ai/api/gateway list. packages/catalog/src/provider-models/openai-compat.ts:2816
- [x] CAT-252 (P2) together: api.together.xyz/v1 list. packages/catalog/src/provider-models/openai-compat.ts:3333
- [x] CAT-253 (P2) nvidia: integrate.api.nvidia.com/v1 list. packages/catalog/src/provider-models/openai-compat.ts:1157
- [x] CAT-254 (P2) huggingface: router.huggingface.co/v1 list. packages/catalog/src/provider-models/openai-compat.ts:1111
- [x] CAT-255 (P2) synthetic: api.synthetic.new/openai/v1; effort ladders from reasoning_effort values (none backs minimal), output 8192 when unadvertised; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:3210
- [ ] CAT-256 (P2) amazon-bedrock: discovery of foundation models and inference profiles for the configured region. packages/catalog/src/provider-models/amazon-bedrock.ts:209
- [ ] CAT-257 (P2) cursor: three parallel protobuf calls (usable, available, default), 5 s limit (2 s for available); a list is authoritative only if one of the two lists decoded; fallbacks context 200000, output 64000. packages/catalog/src/discovery/cursor.ts:113
- [ ] CAT-258 (P2) devin: protobuf roster with 15 s limit; fallbacks context 200000, output 64000; authoritative with a key. packages/catalog/src/discovery/devin.ts:314
- [ ] CAT-259 (P2) kiro: management API with 10 s limit, per account; accounts tagged on rows; an undecodable credential keeps the last cache. packages/catalog/src/provider-models/special.ts:521
- [ ] CAT-260 (P2) pi-native gateway providers: GET <base>/v1/pi/models with Bearer; 404 means no list; other errors read `auth-gateway answered <status> for <url>`; only rows of that provider are accepted; authoritative. packages/catalog/src/discovery/pi-native.ts:125
- [ ] CAT-261 (P2) stencil: models from its own catalog service with account-aware pricing. packages/catalog/src/provider-models/stencil.ts:204
- [x] CAT-262 (P2) A reasoning model without a known ladder takes the published one from the shared catalog (same host first, then an unambiguous same-id entry). packages/catalog/src/provider-models/openai-compat.ts:373
- [ ] CAT-263 (P2) Discovery caches are separate per credential or endpoint where rosters differ (Copilot, Cursor, OpenRouter, LiteLLM, Kiro, OpenCode, Kimi and others), per base URL for Ollama and Codex, and per client version for Codex; secrets enter the key only as hashes. packages/catalog/src/provider-models/cache-provider-id.ts:184
- [x] CAT-264 (P2) Base URL defaults for discovery honour LITELLM_BASE_URL (http://localhost:4000/v1), OTARI_BASE_URL, BIFROST_BASE_URL (http://localhost:8080/v1), MODAL_BASE_URL; ollama 11434 and vllm 8000 are local. packages/catalog/src/provider-models/cache-provider-id.ts:118
- [ ] CAT-265 (P2) Bedrock discovery (only with AWS auth) unions on-demand foundation models and system inference profiles that stream text only, non-legacy, minus excluded ids, borrowing limits and prices from bundled rows. packages/catalog/src/provider-models/amazon-bedrock.ts:199
- [x] CAT-266 (P2) When a bare id exists on several providers, the default provider order is openai-codex, anthropic, openai, google, google-vertex, …, openrouter, …, github-copilot, with modelProviderOrder placed first. packages/catalog/src/identity/priority.ts:1
- [ ] CAT-267 (P3) google-vertex has no discovery; cached gemini-3.7/3.8-flash rows are dropped when the bundled data changes. packages/catalog/src/provider-models/google.ts:44
- [x] CAT-268 (P3) venice: api.venice.ai/api/v1 list. packages/catalog/src/provider-models/openai-compat.ts:3272
- [x] CAT-269 (P3) baseten: inference.baseten.co/v1; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:3294
- [x] CAT-270 (P3) chutes: llm.chutes.ai/v1 with live reasoning and input flags authoritative; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:3337
- [x] CAT-271 (P3) inception: api.inceptionlabs.ai/v1; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:3373
- [x] CAT-272 (P3) coreweave: api.inference.wandb.ai/v1 with the project header from the environment. packages/catalog/src/provider-models/openai-compat.ts:3398
- [ ] CAT-273 (P3) bedrock-mantle: regional {region} endpoints for anthropic, completions and responses apis; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:3472
- [x] CAT-274 (P3) meta and muse-code: Responses-api lists with excluded ids removed; muse-code is authoritative and cached separately. packages/catalog/src/provider-models/openai-compat.ts:3496
- [x] CAT-275 (P3) sakana: api.sakana.ai/v1 or SAKANA_BASE_URL/FUGU_BASE_URL. packages/catalog/src/provider-models/openai-compat.ts:3606
- [x] CAT-276 (P3) abliteration: api.abliteration.ai/v1 Responses list. packages/catalog/src/provider-models/openai-compat.ts:3624
- [x] CAT-277 (P3) aiand: api.aiand.com/v1 or AIAND_BASE_URL; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:3682
- [x] CAT-278 (P3) refuseless: live reasoning and input flags are authoritative; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:3734
- [x] CAT-279 (P3) yolo-auto: yolo-auto.com/v1; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:3789
- [x] CAT-280 (P3) stepfun, stepfun-cn, stepfun-plan, stepfun-plan-cn: chat models only; live flags authoritative; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:3854
- [x] CAT-281 (P3) qwen-portal (portal.qwen.ai/v1) and qianfan (qianfan.baidubce.com/v2) plain lists. packages/catalog/src/provider-models/openai-compat.ts:3873
- [x] CAT-282 (P3) cloudflare-ai-gateway: gateway.ai.cloudflare.com/v1/<account>/<gateway>/anthropic. packages/catalog/src/provider-models/openai-compat.ts:3881
- [x] CAT-283 (P3) xiaomi and xiaomi-token-plan-{sgp,ams,cn}: api.xiaomimimo.com/v1 or the regional token-plan host, excluded ids removed. packages/catalog/src/provider-models/openai-compat.ts:3907
- [x] CAT-284 (P3) umans: /v1/models/info metadata over anthropic-messages; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:940
- [x] CAT-285 (P3) gmi-cloud: api.gmi-serving.com/v1. packages/catalog/src/provider-models/openai-compat.ts:1031
- [x] CAT-286 (P3) sambanova: excluded ids removed; live prices authoritative; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:1090
- [x] CAT-287 (P3) helmcode: api.helmcode.com/v1; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:1129
- [x] CAT-288 (P3) novita: api.novita.ai/openai/v1, chat-capable entries only; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:1167
- [x] CAT-289 (P3) deepinfra: api.deepinfra.com/v1/openai with metadata tags; live input modalities authoritative; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:1292
- [x] CAT-290 (P3) coralbricks and coralbricks-subscription: inference.coralbricks.ai/v1; live reasoning, input and prices authoritative; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:1388
- [x] CAT-291 (P3) aimlapi: api.aimlapi.com/v1 chat-like ids only; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:1552
- [x] CAT-292 (P3) siliconflow and siliconflow-cn (.com/.cn /v1), filtered to chat models; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:1569
- [x] CAT-293 (P3) zhipu-coding-plan: open.bigmodel.cn/api/coding/paas/v4; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:1621
- [x] CAT-294 (P3) fireworks: account model list with fast-lane seeds; firepass is bundled rows only. packages/catalog/src/provider-models/openai-compat.ts:1805
- [x] CAT-295 (P3) fireworks-nexus: /v1/serverless listing, cache per key; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:1922
- [x] CAT-296 (P3) cline-pass: limits and prices borrowed from openrouter.ai listing, else 128000/8192; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:2164
- [x] CAT-297 (P3) wafer-serverless: pass.wafer.ai/v1. packages/catalog/src/provider-models/openai-compat.ts:2192
- [x] CAT-298 (P3) alibaba-coding-plan (coding-intl.dashscope…/v1) and alibaba-token-plan (filtered, authoritative). packages/catalog/src/provider-models/openai-compat.ts:2852
- [x] CAT-299 (P3) zenmux: models routed to zenmux.ai/api/v1 or /api/anthropic. packages/catalog/src/provider-models/openai-compat.ts:2771
- [x] CAT-300 (P3) nanogpt: nano-gpt.com/api/v1 with model filtering. packages/catalog/src/provider-models/openai-compat.ts:4718
- [x] CAT-301 (P3) commandcode: api.commandcode.ai/provider list plus seed rows; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:5815
- [x] CAT-302 (P3) charm-hyper: effort ladders from the listing; cache per base URL; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:5866
- [x] CAT-303 (P3) singularityapi-dev and -tech: capabilities pick chat or image rows; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:5947
- [x] CAT-304 (P3) scaleway: api.scaleway.ai/v1, excluded ids removed; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:5990
- [x] CAT-305 (P3) verda: authoritative list cached per key and base URL. packages/catalog/src/provider-models/openai-compat.ts:6004
- [x] CAT-306 (P3) otari: base URL may come from the credential; live prices authoritative; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:6022
- [x] CAT-307 (P3) modal: MODAL_BASE_URL or configured endpoint; filtered; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:6080
- [x] CAT-308 (P3) bifrost: api picked from supported endpoints (/v1/messages, /v1/decisions, /v1/systemone); a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:6143
- [x] CAT-309 (P3) neuralwatt and arkanecloud: live price, input and reasoning authoritative; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:6327
- [x] CAT-310 (P3) sarvam: live input modalities authoritative; filtered; a successful list replaces the bundled rows. packages/catalog/src/provider-models/openai-compat.ts:6406
- [ ] CAT-311 (P3) gitlab-duo-agent: namespace and models discovered over GraphQL/REST from gitlab.com or the configured host (context 200000), with a fallback row; cache scoped by key, namespace, project and directory. packages/catalog/src/provider-models/special.ts:316
- [ ] CAT-312 (P3) gitlab-duo: fixed model list routed to the cloud.gitlab.com Anthropic or OpenAI proxy. packages/catalog/src/provider-models/special.ts:274
- [ ] CAT-313 (P3) subq and typesafe: judge and chat rows from their own listings (typesafe default https://api.typesafe.ai, seeded rows kept). packages/catalog/src/provider-models/special.ts:484
- [ ] CAT-314 (P3) local, web, cloudflare-workers-ai, liquid and nace are fixed seed rows without discovery. packages/catalog/src/provider-models/special.ts:402
- [x] CAT-315 (P3) Proxy ids are matched to bundled references by their model-like segments, ignoring bracketed affixes such as "[tag]". packages/catalog/src/identity/id.ts:84
- [x] CAT-316 (P3) Bare-id references are borrowed only from first-party-like providers, preferring the larger context, then output, then openai; gateway metadata never leaks across providers. packages/catalog/src/provider-models/bundled-references.ts:36

### Runtime rules, endpoint detection and probes

- [x] CAT-317 (P1) Rules, not code, exclude undrivable model ids and discovery modes per provider and drop retired providers. packages/catalog/src/compat/behavior.ts:144
- [x] CAT-318 (P2) Rules choose the api per model on multi-protocol hosts and default context and output limits where the host reports none. packages/catalog/src/compat/behavior.ts:99
- [ ] CAT-319 (P2) Each role has a rule-owned default model chain used when the role is unconfigured. packages/catalog/src/compat/behavior.ts:198
- [ ] CAT-320 (P2) Rules supply quota tier and its labels, plan requirements, pricing peers and the retry-reset timezone per provider. packages/catalog/src/compat/behavior.ts:48
- [ ] CAT-321 (P2) Endpoint type (gateway kind) of a configured or extension provider is probed from /models and a few root URLs with a 3 s limit each, cached in models.db per provider and base URL, never for disabled providers, and applied to its models. packages/coding-agent/src/config/model-registry.ts:1349
- [x] CAT-322 (P2) Each model gets a tokenizer by id and provider for token counting, unless its spec names one. packages/catalog/src/model-tokenizer.ts:89
- [ ] CAT-323 (P2) Image limits and token costs (count budget, decoder, request size) are rule-owned per model and host. packages/catalog/src/compat/image-tokenization.ts:1
- [x] CAT-324 (P2) A detected endpoint type is remembered for 7 days and "no match" for 1 day; an unreachable host is not cached. packages/catalog/src/compat/endpoint-detection.ts:57
- [ ] CAT-325 (P2) Endpoint types are vllm, sglang, dynamo, lmdeploy, mlx-lm, tabbyapi, localai, tensorrt-llm, mistral.rs, koboldcpp, xinference, llama.cpp, lm-studio, ollama, litellm and openrouter, each with its own thinking wire shape; aliases such as aphrodite, nim or llamafile map to the closest with a warning. docs/models.md:189
- [ ] CAT-326 (P2) Precedence for the serving engine is `type`, then discovery.type, then provider name, then detection, then probed thinking controls, then generic OpenAI defaults. docs/models.md:198
- [x] CAT-327 (P2) A reasoning model with an unverified ladder is probed on first use with a fixed arithmetic prompt (never conversation data); found controls are kept 30 days, "no controls" 1 day, partial results are retried, and auth, rate-limit or timeout failures are not saved as lack of support. packages/catalog/src/thinking-capability.ts:98
- [ ] CAT-328 (P2) Prompt-cache lifetimes per tier (`promptCache.short/long`, seconds) come from the catalog or models.yml, where an explicit value replaces (not merges) the catalog one; an undeclared tier counts as 5 min. docs/models.md:685
- [ ] CAT-329 (P2) A model without maxTokens gets a total output cap of 64000 on the request. packages/ai/src/stream.ts:1310
- [x] CAT-330 (P3) Thinking enable and disable capability probe results are cached per provider, api, endpoint and wire model. packages/catalog/src/thinking-capability.ts:1
- [ ] CAT-331 (P3) The catalog and compiled rules are regenerated by developer scripts (gen:models, gen:compat); a drift test fails when rules.json differs from the KDL. packages/catalog/scripts/compile-compat.ts:1

## Gaps

- `compat/resolve.ts`, `collapse.ts`, `cascade.ts`, `taxonomy.ts`, `axes.ts`, `types.ts` (compat fields) and the other small `compat/*.ts` files were not read line by line; their rows are coarse (one row for a whole engine) and individual compat flags have no rows. The grammar is in `compat/rules/README.md`; `packages/catalog/test/compat-*.test.ts` are the conformance source.
- `provider-models/openai-compat.ts` was read through declarations and selected functions; per-provider model mapping (limits, efforts, prices) has no rows of its own. `stencil.ts`, `cline-pass.ts`, `advertised-reasoning.ts`, `account-access.ts`, `bedrock-profiles.ts`, `catalog-copy.ts`, the protobuf files, `wire/*` and `identity/metrics.ts`, `reference.ts` were not read or only skimmed.
- Catalog and coding-agent tests were not mined for edge cases; `docs/models.md` was cross-checked only in parts (compat fields, judgment images, WebSockets and the delta tunnel are left to the provider-adapter area) and `docs/providers.md` not at all.
- Parts of `model-registry.ts` (startup composed-catalog cache, worker mirroring, account coverage tags), `model-patch.ts` and `custom-models.ts` were read partly; the model picker and model hub UI were not read (TUI area).
