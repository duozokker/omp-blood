# LLM auth

Everything that turns "a model on provider X" into a usable secret: 122 declarative provider policies (login order, API-key, OAuth, device-code and refresh recipes), a SQLite credential store in `agent.db`, account selection across several logins with rate-limit blocks and retries, per-account usage limits and saved rate-limit resets, an auth broker (one machine holds the refresh tokens), an auth gateway (an HTTP proxy that signs other clients' requests), decision-model helpers in `judgment/`, and the CLI and slash commands over all of it.
The model layer asks `AuthStorage` for a key per (provider, session, model); storage picks an account, refreshes it if needed, and the retry wrapper reports failures back so the next attempt refreshes or rotates.
A port must first get right: the provider policy files read verbatim, the `agent.db` schema and credential identity rules (existing users' logins must keep working), single-flight refresh that never loses a rotated refresh token, and the retry/rotate order.

## Contracts

- **agent.db** (SQLite, WAL, `synchronous=NORMAL`, busy_timeout; `auth_schema_version` = 9): `auth_credentials(id, provider, credential_type, data JSON, salt, disabled_cause, identity_key, created_at, updated_at)`, `auth_credential_blocks`, `auth_credential_block_mirror_guard`, `auth_credential_refresh_leases(credential_id, owner, expires_at_ms, updated_at)`, `auth_change_revision`, `auth_broker_local_providers(provider, created_at)`, `cache(key, value, expires_at)`, `usage_history`, `clients`, `client_usage`. DDL: `packages/ai/src/auth/sqlite-credential-store.ts:1157-1450`.
- **Credential JSON**: `{type:"api_key", key, ...}` (key may be a literal, an env var name or `!command`) or `{type:"oauth", access, refresh, expires(ms), accountId?, email?, projectId?, enterpriseUrl?, apiEndpoint?, orgId?, orgName?, region?, ...}` (`packages/ai/src/auth/types.ts`). Over the broker wire the refresh token is replaced by a sentinel.
- **UsageReport** (`packages/ai/src/usage.ts`): `{provider, fetchedAt, limits[{id,label,scope,window?,amount,status?,notes?}], resetCredits?, credits?, notes?, metadata?}`.
- **Provider policy files**: KDL, `packages/catalog/src/compat/rules/auth/<provider>.kdl` plus `_order.kdl`.
- **Config keys**: `auth.broker.url` (env `OMP_AUTH_BROKER_URL`), `auth.broker.token` (env `OMP_AUTH_BROKER_TOKEN`), `auth.broker.extensions` false, `auth.gateway.extensions` false, `auth.encrypt` unset (env `OMP_AUTH_ENCRYPT`), `auth.accountPolicies` [], `auth.unpausedProviders` [] (not settable by a project), `disabledProviders`, `usage.refreshInterval` "5m", `judgment.attemptTimeoutMs` 3000.
- **Retry keys**: `retry.enabled` true, `maxRetries` 10, `baseDelayMs` 500, `maxDelayMs` 300000, `waitForUsageReset` false, `modelFallback` true, `fallbackOn` "any", `rateLimitWalksChain` false, `usageAwareFallback` false, `usageReservePolicy` "confirm", `fallbackChains` {}, `fallbackRevertPolicy` "cooldown-expiry".
- **Reset keys**: `codexResets.{autoRedeem5h,autoRedeemWeekly}`, `claudeResets.{autoRedeem5h,autoRedeemWeekly,autoRedeemFable}` = `unset|yes|no` (default unset); `*.minBlockedMinutes` 60, `*.keepCredits` 0, `*.salvageHorizonHours` 12, `codexResets.expirySalvage` true.
- **Other env**: `OMP_AUTH_BROKER_ACCOUNT_POOL_FILE`, `OMP_AUTH_BROKER_CALLBACK_PORT`, `OMP_AUTH_BROKER_SNAPSHOT_TTL_MS`, `PI_AUTH_NO_BORROW`.

## Reuse

Blood packages (`$S/blood`):
- `pkg/http`: client, server, router, `sse.blood`/`sse_writer.blood`, `websocket.blood`, `form.blood`, `tls_service.blood` (callback server, broker, gateway, tunnel).
- `pkg/bsqlite` (and `pkg/sql`): `agent.db`.
- `pkg/jwt`: reading token claims (`types.blood`, `verify.blood`); `pkg/yaml` for config files.
- `std/crypto`: `sha256.blood` (PKCE, token digests), `aes_gcm.blood` + `hkdf.blood` (snapshot cache, credential cipher), `redacted.blood`/`secret.blood`; `std/enc` base64, hex, percent; `std/url`; `std/json`; `std/rand.blood`.
- No KDL reader was found in `pkg`, `std` or the sister port: the provider policy files need a small parser (or a build-time conversion that keeps the files verbatim).

Sister port (`packages/`, copy and rename; none of it covers omp's policies, broker or gateway as such):
- `llm/credential_browser.blood` (browser sign-in with loopback callback and PKCE), `llm/credential_device.blood` (device code), `llm/credential_grant.blood` and `llm/credential_renew.blood` (when and how to refresh).
- `llm/credential.blood` (locked auth-file replace), `llm/credential_pool.blood` (several keys per provider), `llm/credential_sources.blood` and `llm/credential_command.blood` (env and command keys), `llm/credential_status.blood`, `llm/credential_codex.blood`.
- `llm/usage_limits.blood` (rate-limit headers), `llm/usage_account.blood`, `llm/usage.blood`, `llm/retry_tokens.blood`.
- `cli/oauth.blood`, `cli/auth.blood`, `cli/credential_sources.blood` (CLI shape), `mcp/oauth.blood` (discovery, token and refresh calls).

## Assets

Copy verbatim (paths below `packages/`):
- `catalog/src/compat/rules/auth/*.kdl`: 123 files (122 providers and `_order.kdl`), 71,137 bytes.
- `ai/src/registry/oauth/oauth.html` (callback page), 8,919 bytes.
- `ai/src/registry/oauth/prompts/kiro-login-method.md` 150 bytes, `kiro-profile-select.md` 108 bytes.
- `ai/src/judgment/text-judge.md` 1,525, `text-judge-state.md` 540, `text-judge-retry.md` 168, `openai-decisions-predicate.md` 114 bytes.
- `ai/src/prompts/judge/systemone.json` 68 bytes (used to validate a System One key).

Tables that live in code and must be carried over as data: usage provider list and ranking strategies (`ai/src/usage.ts`, `ai/src/auth/`), Codex plan tokens (`ai/src/usage/openai-codex.ts:866`), per-wire judgment image limits (`ai/src/judgment/systemone.ts`, `openai-decisions.ts`, `google-decisions.ts`). Client ids, endpoints and headers are in the KDL files and the files cited by each row.

## Rows

### Provider registry and login list

- [x] AUTH-001 (P1) One registry is built from the auth rules in `rules/auth/<id>.kdl` (123 files): id, name, env vars, login, refresh, sign-out, callback port, paste-code flag, store-as; TypeScript adds request shaping only for amazon-bedrock, bedrock-mantle, cloudflare-ai-gateway, kiro, muse-code, snowflake. packages/ai/src/registry/registry.ts:18
- [x] AUTH-002 (P1) The `/login` list shows every provider that has a login and is not hidden, in the `login-order` of `_order.kdl` (stencil, google-ai-ultra, google, openai-codex, openai-codex-device, anthropic, anthropic-long-lived, zai …); providers without a login (openai, groq, azure, minimax …) are absent. packages/catalog/src/compat/rules/auth/_order.kdl:4
- [x] AUTH-003 (P1) `login-group` nodes collapse alternatives into one top-level entry with a given label (e.g. `OpenAI (ChatGPT Plus/Pro subscription)`, `Anthropic (Claude Pro/Max)`, `Google (Google AI Ultra plan or Gemini API key)`); choosing it lists the members. packages/catalog/src/compat/rules/auth/_order.kdl:12
- [x] AUTH-004 (P2) A provider with a `login-warning` (antigravity-cli) is listed as `<name> (at your own risk)` and the warning text is available to the login UI. packages/ai/src/registry/oauth/index.ts:31
- [x] AUTH-005 (P2) `disabled \"<reason>\" from=\"<RFC3339>\"` pauses a provider from that instant (yolo-auto 2026-12-18, inception 2026-12-29): it leaves the login list, sends no credential and login/refresh throw ProviderDisabledError with the reason; the setting that lists unpaused providers turns it back on, and a provider registered at runtime under the id overrides the pause. packages/ai/src/registry/oauth/index.ts:102
- [x] AUTH-006 (P2) A provider with `listed-from` is hidden from the login list until that time unless a credential for it is already stored. packages/ai/src/registry/oauth/index.ts:129
- [ ] AUTH-007 (P2) Extensions can register and unregister OAuth providers (by sourceId); a registered one replaces the built-in of the same id, is listed, and refresh for one without refreshToken fails with `OAuth provider \"<id>\" does not support token refresh`. packages/ai/src/registry/oauth/index.ts:77
- [x] AUTH-008 (P2) `store-as` saves a login under another provider id: openai-codex-device→openai-codex, anthropic-long-lived→anthropic, zai-coding-plan→zai, devin-cli and devin-windsurf→devin. packages/ai/src/registry/build.ts:68
- [x] AUTH-009 (P2) A login or refresh that names an unknown provider fails with `Unknown OAuth provider: <id>`; refresh of a provider with `refresh \"none\"` returns the credential unchanged. packages/ai/src/registry/oauth/index.ts:154
- [x] AUTH-010 (P2) The API key handed to a transport is the access token; with `api-key-format \"structured\"` it is JSON `{apiEndpoint,token,enterpriseUrl,projectId,refreshToken,expiresAt,email,accountId,tokenBasedBilling}`; an already expired credential is an error, never sent. packages/ai/src/registry/oauth/index.ts:227
- [x] AUTH-011 (P3) Providers with `expiry \"jwt-or-never\"` (perplexity, muse-code) take expiry from the token's JWT exp minus 5 minutes, else never expire; stored second-based expiries are read as seconds. packages/ai/src/registry/oauth/index.ts:202

### API key login

- [x] AUTH-012 (P1) An API-key login first emits the console URL with the rule's instructions, then prompts with its message and placeholder (every prompt/URL/placeholder verbatim from the KDL), trims the answer and stores it as an api_key credential. packages/ai/src/registry/engine/api-key.ts:86
- [x] AUTH-013 (P1) An empty answer fails as API key required, except where `empty-fallback` allows it: llama.cpp stores `llama-cpp-local`, lm-studio `lm-studio-local`, vllm `vllm-local`, ollama the empty string. packages/ai/src/registry/engine/api-key.ts:110
- [x] AUTH-014 (P1) Validation `models-endpoint` sends GET <url> with `Authorization: Bearer` (15 s timeout) after progress `Validating API key...`; failure text is `<label> API key validation failed (<status>): <body>`. packages/ai/src/registry/api-key-validation.ts:215
- [x] AUTH-015 (P1) Validation `chat-completions` POSTs <base>/chat/completions with model, message `ping`, `max_tokens:1` (or the rule's field, e.g. `max_completion_tokens`), `temperature:0`; `tolerate-model-denied` (qianfan) accepts a 401 whose code is `invalid_model`. packages/ai/src/registry/api-key-validation.ts:112
- [x] AUTH-016 (P1) Validation `anthropic-messages` (minimax-code, minimax-code-cn, umans) strips a trailing `/v1`, POSTs /v1/messages with `x-api-key`, `anthropic-version`, `max_tokens:1`. packages/ai/src/registry/api-key-validation.ts:147
- [ ] AUTH-017 (P1) Without an interactive prompt callback a key login fails with an onPrompt-required error; an aborted signal fails as login cancelled. packages/ai/src/registry/engine/api-key.ts:88 (open: the failure for a missing callback concerns programs that embed upstream's library; here the question is a required part of the call, so it cannot be missing)
- [x] AUTH-018 (P2) Validation with `optional` (nvidia, commandcode, stepfun*) says `Validating API key (optional)...`; a non-auth failure prints `Skipping <label> validation endpoint; continuing with provided API key.` and keeps the key; an auth failure still rejects, except a 403 where `trust-forbidden` (commandcode). packages/ai/src/registry/engine/api-key.ts:113
- [x] AUTH-019 (P2) `normalize \"strip-bearer\"` removes a leading `Bearer ` (deepseek, charm-hyper, sarvam, scaleway, singularityapi-*); nothing left fails `<label> API key is empty after stripping Bearer prefix`. packages/ai/src/registry/engine/api-key.ts:105
- [x] AUTH-020 (P2) A models-endpoint rule with `model=` (coralbricks-subscription) requires that id in `data[].id`, else fails 403 `… models endpoint does not list required model \"<model>\"; the key is not entitled to this login`. packages/ai/src/registry/api-key-validation.ts:240
- [x] AUTH-021 (P2) `base-url-env` (MOONSHOT_BASE_URL, MODAL_BASE_URL with append `/v1`, TYPESAFE_BASE_URL) redirects the validation URL to <env>+base-url-path. packages/ai/src/registry/engine/api-key.ts:58
- [x] AUTH-022 (P2) Validation headers hooks: cline-pass sends the Cline client headers; coreweave sends OpenAI-Project from COREWEAVE_PROJECT and without it fails `CoreWeave Serverless Inference requires OpenAI-Project. Set COREWEAVE_PROJECT=<team>/<project> before running /login coreweave. …`. packages/ai/src/registry/oauth/coreweave.ts:8
- [x] AUTH-023 (P2) Login-only (no validation) key providers store the pasted key directly: bifrost, exa, google, kagi, litellm, lm-studio, llama.cpp, ollama, ollama-cloud, opencode-go, opencode-zen, parallel, tavily, vercel-ai-gateway, vllm, xai variants without validate. packages/catalog/src/compat/rules/auth/google.kdl:1
- [x] AUTH-024 (P3) Validation `systemone` (subq) POSTs {model, state:\"API key validation.\", questions:{valid}} to the decision URL. packages/ai/src/registry/api-key-validation.ts:181

### Custom key logins

- [x] AUTH-025 (P2) Alibaba Coding Plan asks endpoint 1=International(default)/2=China/3=Custom (custom URL required: `Custom URL is required for option 3`), then the key; validates chat (model qwen3.5-plus) or /models for custom; stores access=refresh=key, never expiring, enterpriseUrl=base. packages/ai/src/registry/oauth/alibaba-coding-plan.ts:11
- [x] AUTH-026 (P2) QwenCloud Token Plan asks region (International/China/Custom), key (validated at <base>/models), then an optional quota Cookie (leading `Cookie:` stripped, must hold a name=value pair, else `Invalid QwenCloud Cookie header…`); key, cookie and non-default URL are serialized into one credential. packages/ai/src/registry/oauth/alibaba-token-plan.ts:28
- [x] AUTH-027 (P2) Cloudflare AI Gateway asks token, account ID, gateway ID (each required with its own error) and stores them as one structured credential; Workers AI asks token and account ID. packages/ai/src/registry/oauth/cloudflare-ai-gateway.ts:8
- [ ] AUTH-028 (P2) Xiaomi asks one key; `tp-`/`ttp-` Token Plan keys are tried against sgp, ams, cn endpoints (next only on 401 or network error), `sk-` against api.xiaomimimo.com; at request time a token-plan key on the default host is redirected to the regional base URL. packages/ai/src/registry/oauth/xiaomi.ts:55
- [x] AUTH-029 (P2) Kilo: POST api.kilo.ai/api/device-auth/codes, show verificationUrl and `Enter code: <code>`, poll every 5 s (202 pending, 403/denied `Authorization was denied`, 410/expired `Authorization code expired. Please try again.`, 429 on start `Too many pending authorization requests. Please try again later.`, timeout `Authentication timed out. Please try again.`); token stored for one year. packages/ai/src/registry/oauth/kilo.ts:19
- [x] AUTH-030 (P3) Otari asks region US/EU/Custom unless OTARI_BASE_URL is set, validates at <base>/models; the URL is stored with the token only when it did not come from the env. packages/ai/src/registry/oauth/otari.ts:18

### OAuth authorization-code flow and callback server

- [x] AUTH-031 (P1) The authorize URL carries client_id, response_type=code, redirect_uri, scope (joined by the rule's separator), PKCE code_challenge + method S256, state, then the rule's extra params; `standard=#false` (openrouter) sends only the listed params. packages/ai/src/registry/engine/oauth-code.ts:116
- [x] AUTH-032 (P1) PKCE verifier is 96 random bytes base64url; challenge is base64url SHA-256. State is 16 random bytes hex by default, a UUID for devin, absent for openrouter. packages/ai/src/registry/oauth/pkce.ts:5
- [x] AUTH-033 (P1) A loopback callback server serves the rule's port and path; with host `localhost` it binds 127.0.0.1 and also ::1 on the same port when an IPv6 loopback exists; a 302 `/launch` route forwards to the pending authorize URL (503 `OAuth launch URL is no longer active` afterwards), other paths 404. packages/ai/src/registry/oauth/callback-server.ts:555
- [x] AUTH-034 (P1) The callback page is the embedded HTML with the result injected: success 200; missing code `Missing authorization code`; wrong state `State mismatch - possible CSRF attack` (constant-time compare, login keeps waiting); `access_denied` shows `Sign-in canceled. You can close this window.`; other errors 500 `Authorization failed: <description>` and fail the login. packages/ai/src/registry/oauth/callback-server.ts:622
- [x] AUTH-035 (P1) While waiting the user can paste the redirect URL, a query string, or `code#state`; unusable or wrong-state input asks again, a pasted `error` fails the login; browser and paste race. packages/ai/src/registry/oauth/callback-server.ts:755
- [x] AUTH-036 (P1) Login times out after 5 minutes; progress texts `Waiting for you to finish in the browser…`, `Finishing sign-in…`, or for manual-only rules `Waiting for you to paste the address or code from your browser…`. packages/ai/src/registry/oauth/callback-server.ts:264
- [x] AUTH-037 (P1) Token exchange POSTs the rule's URL as form or JSON with grant_type=authorization_code, client_id, code, redirect_uri, code_verifier plus rule params/headers (30 s default timeout); a pasted `code#state` is split; failure `<provider> token exchange failed: <status> <body 500 chars>`. packages/ai/src/registry/engine/common.ts:263
- [x] AUTH-038 (P1) Credential mapping: access from the response path (else `<p> token response missing access token: …`), expiry never/JWT exp/timestamp/seconds (optional `from` base) minus skew, refresh kept from the previous credential when absent, optional email/accountId/orgId/orgName/projectId/apiEndpoint/enterpriseUrl/scope from response path, JWT claim or literal, refreshExpires from refresh-expires-in. packages/ai/src/registry/engine/common.ts:138
- [x] AUTH-039 (P1) Cancelling the login (abort) at any stage ends with a login-cancelled error and stops the server. packages/ai/src/registry/oauth/callback-server.ts:264
- [x] AUTH-040 (P2) Port busy: try the rule's fallback port (openai-codex 1455 then 1457, `Preferred port N unavailable, using registered port M`); where port fallback is off fail with `OAuth callback port N is in use. The OAuth provider validates redirect URIs …`; otherwise use a random port and say so. packages/ai/src/registry/oauth/callback-server.ts:420
- [x] AUTH-041 (P2) Env overrides: PI_ANTHROPIC_OAUTH_CALLBACK_PORT, GITLAB_REDIRECT_URI, STENCIL_REDIRECT_URI, ZAI_OAUTH_REDIRECT_URI; bad port `<NAME> must be a port number between 0 and 65535, got: <v>`; redirect override must be http(s), loopback must be http. packages/ai/src/registry/engine/oauth-code.ts:59
- [x] AUTH-042 (P2) OMP_AUTH_BROKER_CALLBACK_PORT (set by broker tunnelled login) forces the port for rules with a port env and disables fallback ports. packages/ai/src/registry/engine/oauth-code.ts:34
- [x] AUTH-043 (P2) A `userinfo` URL is fetched with the access token to fill email/accountId; its failure is ignored. packages/ai/src/registry/engine/common.ts:351
- [x] AUTH-044 (P2) `paste-key` rules accept a pasted API key instead of a code (openrouter `sk-or-`, fireworks-nexus `fw_`), validated against the rule URL and stored never-expiring. packages/ai/src/registry/engine/oauth-code.ts:116
- [x] AUTH-045 (P2) OpenRouter result is stored as a plain API key (`result \"api-key\"`), authorize params `callback_url`, port 54549. packages/catalog/src/compat/rules/auth/openrouter.kdl:1
- [x] AUTH-046 (P2) Manual-only native-scheme redirect (zai-coding-plan `zcode://zai-auth/callback`) registers an OS scheme handler on a desktop, restores the previous one afterwards, checks protocol/host/path/state and accepts `code` or `authCode`; on failure warns `Native OAuth callback setup failed; paste the authorization code instead`. packages/ai/src/registry/oauth/callback-server.ts:141

### Device-code flow

- [x] AUTH-047 (P1) Device login: progress `Requesting device authorization...`, POST device URL, show verification_uri_complete (else verification_uri) with `Enter code: <user_code>`, `Waiting for device authorization...`; missing fields and non-2xx have the texts `<p> device authorization response missing required fields` / `<p> device authorization failed: <status> <body>`. packages/ai/src/registry/engine/device-code.ts:36
- [x] AUTH-048 (P1) Polling: interval default 5 s, minimum 1 s; `slow_down` adds 5 s (or honours retry-after); deadline = expires_in; timeout `Device flow timed out`, after slow_down the clock-drift text. packages/ai/src/registry/oauth/device-code.ts:57
- [x] AUTH-049 (P2) Token errors: authorization_pending continues; `<p> device code expired; restart the login`; `<p> device authorization was denied`; else `<p> device token request failed: <status> <description>`. packages/ai/src/registry/engine/device-code.ts:36

### Refresh engine

- [x] AUTH-050 (P1) Declarative refresh POSTs grant_type=refresh_token, refresh_token, client_id, scope; a 400 `invalid_scope` retries once without scope; a required field missing fails `<p> credentials are missing refresh; sign in again`. packages/ai/src/registry/engine/refresh.ts:64
- [x] AUTH-051 (P1) A 400/401 whose error code is listed in `dead-grant` (and description not excepted) marks the failure definitive (credential disabled); network errors and timeouts (`Timed out waiting for <url>`) are transient. packages/ai/src/registry/engine/common.ts:248
- [x] AUTH-052 (P2) Codex refresh sends `refresh_reason` = `unauthorized_recovery` after an auth error, else `proactive_expiry`; 15 s timeout. packages/ai/src/registry/engine/refresh.ts:35

### Anthropic and OpenAI Codex login

- [x] AUTH-053 (P1) Anthropic: authorize claude.ai/oauth/authorize (`code=true`, six scopes), port 54545 /callback, JSON token exchange with state at api.anthropic.com/v1/oauth/token; stores access, refresh, expiry, refreshExpires, account/email/org, scope. packages/catalog/src/compat/rules/auth/anthropic.kdl:1
- [x] AUTH-054 (P1) Anthropic refresh goes to platform.claude.com/v1/oauth/token with headers Accept and `User-Agent: axios/<version>`, the reduced scope list, 5-minute refresh window; `invalid_grant` with description `account_on_hold` is not treated as dead. packages/catalog/src/compat/rules/auth/anthropic.kdl:1
- [x] AUTH-055 (P1) Missing identity after Anthropic login/refresh is filled from GET api.anthropic.com/api/claude_cli/bootstrap (beta oauth-2025-04-20, User-Agent claude-code/<v>); org is only taken at login; failure is ignored. packages/ai/src/registry/oauth/anthropic.ts:94
- [x] AUTH-056 (P1) Codex browser login: port 1455 /auth/callback (fixed redirect http://localhost:1455/auth/callback, fallback 1457), params id_token_add_organizations, codex_cli_simplified_flow, originator=omp. packages/catalog/src/compat/rules/auth/openai-codex.kdl:1
- [x] AUTH-057 (P1) From the Codex tokens: accountId and orgId = chatgpt_account_id, email lower-cased, orgName = plan type; neither account nor email fails `Failed to extract account identity from token`; a refresh keeps stored org/email. packages/ai/src/registry/oauth/openai-codex.ts:90
- [x] AUTH-058 (P2) `anthropic-long-lived` requests scopes user:inference user:profile with expires_in=31536000, stores no refresh token, never refreshes, saves under anthropic. packages/catalog/src/compat/rules/auth/anthropic-long-lived.kdl:1
- [x] AUTH-059 (P2) Stored grant lifetime for anthropic is 30 days (`grant-ttl-ms 2592000000`) and identity is org-scoped: two orgs of one email are two accounts. packages/catalog/src/compat/rules/auth/anthropic.kdl:1
- [x] AUTH-060 (P2) Codex headless login: POST auth.openai.com/api/accounts/deviceauth/usercode, show auth.openai.com/codex/device with `Enter code: <code>`, poll every interval+3 s (403/404 pending) at most 120 times, then exchange with redirect …/deviceauth/callback; timeout `Device authorization timed out — user did not complete login in time`. packages/ai/src/registry/oauth/openai-codex.ts:213

### Other subscription logins

- [x] AUTH-061 (P1) GitHub Copilot: prompt `GitHub Enterprise URL/domain (blank for github.com)` (invalid `Invalid GitHub Enterprise URL/domain`), device flow with scope read:user, client Ov23li8tweQw6odWQebz on github.com and Ov23ctDVkRmgkPke0Mmm on enterprise, poll interval ×1.2 (×1.4 after slow_down). packages/ai/src/registry/oauth/github-copilot.ts:320
- [ ] AUTH-062 (P2) After Copilot login the account endpoint and token-billing flag are discovered, `Enabling models...` POSTs <endpoint>/models/<id>/policy {state:enabled} for every bundled model in batches of 5 (failures ignored); the GitHub token is access and refresh, expiry 10 years, refresh is a no-op. packages/ai/src/registry/oauth/github-copilot.ts:282
- [x] AUTH-063 (P2) Cursor: open cursor.com/loginDeepControl?challenge&uuid&mode=login&redirectTarget=cli, poll api2.cursor.sh/auth/poll (404 pending, 1 s ×1.2 up to 10 s, 150 attempts, 3 consecutive errors fail); expiry = JWT exp−5 min (else 1 h); email from GetMe (3 s) when authId matches sub. packages/ai/src/registry/oauth/cursor.ts:47
- [x] AUTH-064 (P2) Cursor refresh POSTs api2.cursor.sh/oauth/token; `shouldLogout:true` fails `invalid_grant: Cursor ended this session; run /login cursor again`. packages/ai/src/registry/oauth/cursor.ts:127
- [x] AUTH-065 (P2) xAI Grok OAuth: device code at auth.x.ai/oauth2/device/code, token endpoint from OIDC discovery (must be https on x.ai), accountId=sub, userinfo email; XAI_OAUTH_TOKEN supplies a token from env. packages/ai/src/registry/oauth/xai-oauth.ts:80
- [x] AUTH-066 (P2) Kimi Code (global auth.kimi.ai, China auth.kimi.com) device flow with fingerprint headers User-Agent KimiCLI/<v>, X-Msh-* and a persisted device id file `kimi-device-id` (0600) in the agent dir; host overridable by the KIMI_*_HOST env vars; refresh is standard. packages/ai/src/registry/oauth/kimi.ts:61
- [x] AUTH-067 (P2) Muse Code: device flow at auth.meta.com/oidc, then POST api.meta.ai/muse-code/key {onboard:true}; inactive sub `invalid_grant: Muse Code subscription is inactive`, payment needed `Muse Code subscription is required: <url>`; stored access is JSON {oauthAccessToken,apiKey}; never expires. packages/ai/src/registry/oauth/muse-code.ts:115
- [x] AUTH-068 (P2) Stencil: OAuth at auth.stencil.so (port 54547, STENCIL_BASE_URL/AUTH_URL/CLIENT_ID overrides), userinfo email+sub, standard refresh with 5-minute skew. packages/catalog/src/compat/rules/auth/stencil.kdl:1
- [x] AUTH-069 (P2) Kiro login prompts for method 1-5 or name (idc, builder, api, google, github), else `Invalid Kiro authentication selection`; IdC asks Start URL (https, `Invalid AWS access portal URL`) and Region (`Invalid AWS Identity Center Region`). packages/ai/src/registry/oauth/kiro.ts:352
- [x] AUTH-070 (P2) Kiro IdC/Builder ID: register client `Kiro CLI` at oidc.<region>.amazonaws.com, device authorization, `Confirm code <c> in the browser`; Builder ID uses a fixed profile; IdC lists profiles (several → numbered pick, `Invalid Kiro profile selection`; none → `No Kiro profiles are available`). packages/ai/src/registry/oauth/kiro.ts:228
- [x] AUTH-071 (P2) Kiro Google/GitHub: device flow at prod.us-east-1.auth.desktop.kiro.dev, `… and sign in with <label>`, profile from the response, discovery, or the default social profile ARN. packages/ai/src/registry/oauth/kiro.ts:281
- [x] AUTH-072 (P2) Kiro API key must start `ksk_` (`Kiro API keys must use the ksk_… format`), region resolved or KIRO_API_REGION, must list models. packages/ai/src/registry/oauth/kiro.ts:328
- [x] AUTH-073 (P2) Kiro refresh uses social /refreshToken or regional OIDC /token; definitive OIDC errors say `Kiro refresh was rejected (<code>); run /login kiro again`, social 400/401 `Kiro sign-in expired (HTTP n); run /login kiro again`; incomplete state `Kiro refresh state is incomplete; run /login kiro again`. packages/ai/src/registry/oauth/kiro.ts:388
- [x] AUTH-074 (P2) Perplexity: on macOS first borrows the desktop app token (skipped with PI_AUTH_NO_BORROW); else email + one-time code (and authenticator TOTP when challenged) via /api/auth/csrf, signin-email, signin-otp; errors name the reason. packages/ai/src/registry/oauth/perplexity.ts:99
- [x] AUTH-075 (P2) Z.AI coding plan: after code exchange, business login, pick default org/project, find or create API key named `oh-my-pi`, mint a project token (clientType zcode, clientVersion 4.2.1); refresh re-mints from the business token, 401 definitive; old credentials say `Z.ai credentials predate project tokens; run /login zai-coding-plan again`. packages/ai/src/registry/oauth/zai.ts:150
- [x] AUTH-076 (P2) Mistral browser sign-in: POST console.mistral.ai/api/vibe/sign-in with PKCE, open sign_in_url (URLs must be on that origin), poll every 3 s (410/expired `Mistral sign-in expired; run /login again`, denied, 429 honours retry-after ≤30 s, 3 failures), exchange for an API key; 403 code 9004 explains the workspace cannot be used. packages/ai/src/registry/oauth/mistral-vibe.ts:197
- [ ] AUTH-077 (P2) GitLab Duo: client id overridable by GITLAB_CLIENT_ID, port 8080 localhost, expiry from created_at+expires_in−5 min; login and refresh clear the direct-access token cache. packages/catalog/src/compat/rules/auth/gitlab-duo.kdl:1
- [x] AUTH-078 (P2) Devin: app.devin.ai/auth/cli/continue (prompt=select_account), port 59653, token from api.devin.ai/auth/cli/token, expiry JWT else 1 year, identity (email, account, org) from the usage endpoint; no refresh. packages/catalog/src/compat/rules/auth/devin.kdl:1
- [x] AUTH-079 (P2) Google AI Ultra: random-port 127.0.0.1 /oauth2callback, 10-minute timeout, scopes openid email profile + generative-language.peruserquota; ID token checked for issuer, audience, expiry (60 s), nonce, subject; access_denied = `Google sign-in was canceled`. packages/ai/src/registry/oauth/google-ai-ultra.ts:308
- [x] AUTH-080 (P2) Google AI Ultra refresh is DPoP (ES256 P-256 key stored in the credential) with one retry for use_dpop_nonce and one clock correction for invalid_dpop_proof; invalid_grant/unauthorized_client → `Google sign-in ended (…); run /login google-ai-ultra to sign in again`; no key → definitive. packages/ai/src/registry/oauth/google-ai-ultra.ts:152
- [x] AUTH-081 (P2) Signing out of google-ai-ultra revokes at oauth2.googleapis.com/revoke; failure says to remove omp at myaccount.google.com/connections. packages/ai/src/registry/oauth/google-ai-ultra.ts:443
- [ ] AUTH-082 (P3) Perplexity with a browser-session capability: blank or `sso` captures the session cookie from a browser window and validates it at /api/auth/session; other non-email input is rejected. packages/ai/src/registry/oauth/perplexity.ts:277
- [x] AUTH-083 (P3) GitLab Duo Agent uses redirect vscode://gitlab.gitlab-workflow/authentication, manual paste only. packages/catalog/src/compat/rules/auth/gitlab-duo-agent.kdl:1
- [x] AUTH-084 (P3) devin-cli reads `devin/credentials.toml` (APPDATA, XDG_DATA_HOME, ~/.local/share, ~/Library/Application Support) key windsurf_api_key; missing file, bad TOML, no key or unknown api_server_url each have their own error. packages/ai/src/registry/oauth/devin-cli.ts:35
- [x] AUTH-085 (P3) devin-windsurf: PKCE at windsurf.com/editor/signin, port 59654, protobuf ExchangePKCEAuthorizationCode; a `gsk-` key loses its first character. packages/ai/src/registry/oauth/devin-windsurf.ts:63
- [x] AUTH-086 (P3) Snowflake: prompt for account identifier or URL (normalised to https://<host>.snowflakecomputing.com; rejects non-https, .cn, legacy Snowsight links), OAuth client LOCAL_APPLICATION on 127.0.0.1:54551 path /, scope refresh_token. packages/ai/src/registry/oauth/snowflake.ts:137
- [x] AUTH-087 (P3) Snowflake refresh without a refresh token keeps a still-valid credential, else tells to /login snowflake or set SNOWFLAKE_ACCOUNT and SNOWFLAKE_PAT. packages/ai/src/registry/oauth/snowflake.ts:149
- [x] AUTH-088 (P3) If Google grants no plan scope or no refresh token, `google-ai-ultra-reconsent.json` is written in the agent dir and the next login sends prompt=consent and login_hint. packages/ai/src/registry/oauth/google-ai-ultra-consent.ts:22
- [x] AUTH-089 (P3) Antigravity CLI: resolves/installs `agy`, runs `agy acp --login --gemini-dir <dir>`, takes the accounts.google.com URL (client id checked, 64 KiB cap), feeds the pasted code or callback URL to stdin, exports credentials; 60 s to URL, 10 min overall. packages/ai/src/registry/oauth/antigravity-cli.ts:153
- [x] AUTH-090 (P3) Antigravity login directories without a token older than 24 h are removed at next login; a signed-in but unexported one is kept. packages/ai/src/registry/oauth/antigravity-cli.ts:113

### Credential store (agent.db)

- [x] AUTH-091 (P1) Credentials live in SQLite `~/.omp/agent/agent.db` (XDG-aware data path); dir created 0700, file chmod 0600, WAL, synchronous=NORMAL, busy_timeout from the DB setting. packages/ai/src/auth/sqlite-credential-store.ts:717
- [x] AUTH-092 (P1) Table auth_credentials(id, provider, credential_type api_key\|oauth, data JSON, salt, disabled_cause, identity_key, created_at, updated_at); api_key data `{\"key\"}` plus `\"source\":\"login\"` for /login keys; oauth data is every credential field except type. packages/ai/src/auth/sqlite-credential-store.ts:191
- [x] AUTH-093 (P1) Schema version 9 in auth_schema_version(id=1); older stores (v0 with a `disabled` column onward) migrate in transactions without losing rows; a newer version only warns. packages/ai/src/auth/sqlite-credential-store.ts:155
- [x] AUTH-094 (P1) Delete is soft: disabled_cause set (`deleted by user`, `deduplicated duplicate credential`, a refresh error …); empty cause becomes `disabled`; active queries skip disabled rows. packages/ai/src/auth/sqlite-credential-store.ts:251
- [x] AUTH-095 (P1) OAuth identity key: org-scoped providers `email:<e>\|org:<o>` (else account/project base, else org); others `account:` then `email:` then `project:`; email lower-cased; identifiers also read from JWT claims of access/refresh. packages/ai/src/auth/sqlite-credential-store.ts:294
- [x] AUTH-096 (P1) Logging in again with the same identity updates the existing row (and purges superseded disabled rows) instead of adding one; API keys match on exact key (token part for alibaba-token-plan, otari, cloudflare-*). packages/ai/src/auth/sqlite-credential-store.ts:323
- [x] AUTH-097 (P1) Same email in two orgs of an org-scoped provider stays two accounts; an org-less legacy row is upgraded by a login that carries the org. packages/ai/src/auth/sqlite-credential-store.ts:323
- [x] AUTH-098 (P1) At load, duplicate OAuth rows of one identity are pruned keeping the newest. packages/ai/src/auth/pool.ts:471
- [x] AUTH-099 (P2) Migration v7→v8 splits provider `singularityapi` into -dev (keys starting `sk-sapi-`) and -tech. packages/ai/src/auth/sqlite-credential-store.ts:1795
- [x] AUTH-100 (P2) A corrupt agent.db is preserved aside and recreated, salvaging readable credential and local-provider rows. packages/ai/src/auth/sqlite-credential-store.ts:1066
- [x] AUTH-101 (P2) Other processes' writes are noticed via data_version and a trigger-maintained auth_change_revision, and the in-memory pool reloads. packages/ai/src/auth/pool.ts:189
- [x] AUTH-102 (P2) Tables auth_credential_blocks(credential_id, provider_key `<provider>:<type>`, block_scope, blocked_until_ms) keep the later of two expiries; expired rows are swept. packages/ai/src/auth/sqlite-credential-store.ts:1370
- [x] AUTH-103 (P2) Table auth_credential_refresh_leases(credential_id, owner, expires_at_ms) is a cross-process refresh lock, taken over only once expired. packages/ai/src/auth/sqlite-credential-store.ts:1160
- [x] AUTH-104 (P2) The same file holds cache(key,value,expires_at), usage_history, clients, client_usage and auth_broker_local_providers tables. packages/ai/src/auth/sqlite-credential-store.ts:1197
- [x] AUTH-105 (P2) Sealing: AES-256-GCM, per-row 16-byte salt, key+nonce by HKDF-SHA256 info `omp credential v1`, data = base64(ciphertext+tag); master key 32 bytes in the OS vault (service `sh.omp.agent`, name `credential-key`). packages/ai/src/auth/credential-cipher.ts:55
- [x] AUTH-106 (P2) `auth.encrypt` (env OMP_AUTH_ENCRYPT): unset keeps the store's mode, fresh stores encrypt only when the vault answers without prompting (never over SSH, CI or Linux without display); false unseals; no vault leaves plaintext. packages/ai/src/auth/sqlite-credential-store.ts:769
- [x] AUTH-107 (P2) Sealed rows that cannot be opened are skipped with a warning (different master key: log in again; vault locked: unlock), retried every 5 s; a request then fails with a sealed-credential error instead of \"no key\". packages/ai/src/auth/sqlite-credential-store.ts:992
- [x] AUTH-108 (P2) Disabled events are logged, delivered to listeners and buffered (max 32) until the first subscriber. packages/ai/src/auth/pool.ts:599
- [x] AUTH-109 (P3) Codex block scope `shared` is mirrored by triggers to `chat` and `spark` scopes and back for older binaries. packages/ai/src/auth/sqlite-credential-store.ts:1430
- [x] AUTH-110 (P3) Rekey reseals all sealed auth_credentials and user_secrets rows, restores the previous vault key on failure, else raises CredentialRekeyError with the previous key. packages/ai/src/auth/sqlite-credential-store.ts:910
- [ ] AUTH-111 (P3) Extensions may lend OAuth logins (credential source polled every 60 s): ids ≥ 2^52, never written to disk, refresh token replaced by the remote sentinel, a stored account of the same identity wins, refresh refetches and errors say `Lent <p> login unavailable: …`. packages/ai/src/auth/sources.ts:148

### API key resolution

- [x] AUTH-112 (P1) Order: --api-key runtime override; models.yml apiKey; OAuth account; /login API key; config fallback key; environment variable; other stored API key. packages/ai/src/auth/cascade.ts:540
- [x] AUTH-113 (P1) Env fallback per provider: the rule's `env` names, else the model catalogue's envVars; anthropic uses ANTHROPIC_OAUTH_TOKEN then ANTHROPIC_API_KEY (ANTHROPIC_FOUNDRY_API_KEY first in Foundry mode). packages/ai/src/env-api-key.ts:1
- [x] AUTH-114 (P1) An env value named in a config apiKey is substituted: the configured string is looked up as an environment variable, else used literally. packages/ai/src/auth/cascade.ts:42
- [x] AUTH-115 (P1) A keyless fallback credential (llama-cpp-local, lm-studio-local, vllm-local) counts as no authentication for source selection but the provider still works. packages/ai/src/auth/cascade.ts:204
- [x] AUTH-116 (P1) The source description reads `runtime override (--api-key)`, `config override (models.yml)`, `local store · oauth #<id> (<email>)`, `provider config (fallback)`, `env (over local store)`. packages/ai/src/auth/cascade.ts:724
- [x] AUTH-117 (P2) Google Vertex: GOOGLE_CLOUD_API_KEY, else `<authenticated>` when ADC file, project and location env vars all exist. packages/ai/src/registry/hooks/env.ts:1
- [x] AUTH-118 (P2) AWS providers report `<authenticated>` for access keys, bearer token, web identity, container credentials, EC2 instance role or a configured profile (re-probed when the files change); AWS_BEDROCK_SKIP_AUTH short-circuits Bedrock. packages/ai/src/registry/aws.ts:1
- [x] AUTH-119 (P2) A session restricted to an OAuth account pool never uses runtime/config keys: `No API key for provider: <p> (session <s> is restricted …)`. packages/ai/src/auth/cascade.ts:560
- [x] AUTH-120 (P2) A paused provider resolves no key from any source; explicit requests throw the disabled error. packages/ai/src/auth/cascade.ts:547
- [x] AUTH-121 (P2) github-copilot peek returns JSON {token,enterpriseUrl,apiEndpoint}. packages/ai/src/auth/cascade.ts:326
- [x] AUTH-122 (P2) hasSubscription is true for any OAuth login, or a /login key of a `login-subscription` provider (mistral, coralbricks-subscription). packages/ai/src/auth/pool.ts:761
- [x] AUTH-123 (P3) A requested service tier prefers an account or key that offers it (stored login key, env key, stored key) before giving up the tier. packages/ai/src/auth/cascade.ts:496

### Account policies

- [x] AUTH-124 (P2) `auth.accountPolicies[]` {provider, account{email\|accountId\|projectId[,orgId]}, priority, reservePct, reclaimAbovePct} is validated with exact messages (`…must include at least one of email, accountId, or projectId`, reservePct 0-100, reclaimAbovePct above reserve and ≤100). packages/ai/src/auth/policy.ts:62
- [x] AUTH-125 (P2) A selector matching two stored accounts, or two policies matching one, is a configuration error; matching none only warns once. packages/ai/src/auth/policy.ts:129
- [x] AUTH-126 (P2) reservePct/reclaimAbovePct on a provider without usage reporting is an error `… requires a usage provider for <p>`. packages/ai/src/auth/policy.ts:114

### Account selection and session stickiness

- [x] AUTH-127 (P1) With several accounts of one type a session starts at xxHash32(sessionId) mod n and skips blocked ones; without a session id the order is stored order for peeks and round-robin for load distribution. packages/ai/src/auth/select.ts:170
- [x] AUTH-128 (P1) The account that served a session stays pinned until blocked or failing (and, for providers with a warm window, idle past it); pins persist in the store cache `session:sticky:…` for 30 days, rewritten at most every 60 s, max 256 per provider in memory. packages/ai/src/auth/affinity.ts:11
- [x] AUTH-129 (P2) An automatic selection never overwrites an explicit pin installed while it was in flight; a move to another OAuth account logs `Session OAuth account switched` with reason (blocked, unavailable, idle, model-unavailable, accounts-changed). packages/ai/src/auth/affinity.ts:302
- [x] AUTH-130 (P2) Selection ladder: unblocked accounts within limits and plan gate; then plan-fitting blocked ones (pinned first, then earliest unblocking); then every account; a request in hand beats `no API key`. packages/ai/src/auth/select.ts:769
- [x] AUTH-131 (P2) Ranked order: unblocked, plan-eligible, offers service tier, allowance left, outside reserve, priority boost, 5h window below 85 %, account priority, measured, weekly required drain, weekly used, 5h drain, 5h used, original order. packages/ai/src/auth/rank.ts:94
- [x] AUTH-132 (P2) Ranking uses only already known usage; a request never waits for a quota fetch (except to learn tier entitlement). packages/ai/src/auth/select.ts:609
- [x] AUTH-133 (P2) Lists of accounts for /login-style UIs carry credentialId, email, accountId, projectId, orgId, orgName, active flag. packages/ai/src/auth/oauth.ts:295
- [x] AUTH-134 (P2) Restricted sessions (account pool) use only OAuth accounts whose identity key is allowed; the restriction survives store replacement. packages/ai/src/auth/affinity.ts:112
- [x] AUTH-135 (P2) `/session pin` pins one stored account by durable id; a removed account never hands its slot to a neighbour. packages/ai/src/auth/affinity.ts:498
- [ ] AUTH-136 (P2) Session files record a credential pin = sha256(provider\\0accountId\\0email\\0orgId\\0projectId) whenever it changes (never without accountId or email); resume restores it unless the active account was used more recently. packages/coding-agent/src/session/credential-pin.ts:44

### Rate limits, blocks and rotation

- [x] AUTH-137 (P1) A usage-limit error blocks the account for retry-after, else 60 s, extended to the usage report's reset when every exhausted window has one; a sibling takes over; with none free the earliest retry time is returned. packages/ai/src/auth/rotation.ts:388
- [x] AUTH-138 (P1) When a sibling unblocks within 5 s, rotation waits (+25 ms) and resends; longer waits are left to the caller's backoff. packages/ai/src/auth/rotation.ts:54
- [x] AUTH-139 (P1) Hard auth failure after refresh: invalidated-token errors delete the credential; other 401s mark it suspect and block 60 s; switched only if a sibling exists. packages/ai/src/auth/rotation.ts:592
- [x] AUTH-140 (P2) Model-entitlement and account-policy refusals block only that model (`model-policy:<id>`) or account; organization-policy blocks last 7 days; model-only rate limits use `model-limit:<id>`. packages/ai/src/auth/blocks.ts:39
- [x] AUTH-141 (P2) A requested model the account is simply not entitled to by name mismatch does not rotate. packages/ai/src/auth/rotation.ts:592
- [x] AUTH-142 (P2) A healthy live usage report (younger than 5 min, reset within 60 s of the block) clears a stale usage-limit block and logs it; auth, policy and service-tier blocks are never cleared by reports. packages/ai/src/auth/blocks.ts:728
- [ ] AUTH-143 (P2) A refused service tier is remembered per credential+model without blocking standard speed. packages/ai/src/auth/blocks.ts:71
- [x] AUTH-144 (P3) SQLite corruption in the block store is logged once and blocks then live in memory only. packages/ai/src/auth/blocks.ts:132

### Auth retry policy

- [x] AUTH-145 (P1) A request resolves its key, and on 401/auth error first force-refreshes the same account once, then rotates to siblings; usage-limit, 403, policy and invalidated-token errors skip the refresh and rotate at once. packages/ai/src/auth-retry.ts:249
- [x] AUTH-146 (P1) Never resend a key already tried (except after a sibling-unblock wait); at most 64 attempts; a concurrency-cap 403 does not rotate. packages/ai/src/auth-retry.ts:247
- [x] AUTH-147 (P1) When rotation fails the first usage-limit error is reported rather than a later 401. packages/ai/src/auth-retry.ts:267
- [x] AUTH-148 (P1) Missing credentials raise a missing-API-key error; a resolver failure raises `Failed to resolve API key: <cause>`. packages/ai/src/auth-retry.ts:416
- [ ] AUTH-149 (P2) A token-refresh error replays once with a refreshed key. packages/ai/src/auth-retry.ts:342
- [x] AUTH-150 (P2) The same policy applies to OAuth-access users (usage probes, web search, images) with `No OAuth credential available for provider: <p>`. packages/ai/src/auth-retry.ts:518
- [x] AUTH-151 (P2) A 401 or revoked-bearer 403 refresh names the rejected access token, so a peer's newer token is adopted instead of exchanging again. packages/ai/src/auth-retry.ts:185

### OAuth token refresh

- [x] AUTH-152 (P1) Tokens refresh before use 60 s ahead of expiry (provider window-ms overrides: Anthropic and Google AI Ultra 300 s) and the new token is saved to the store. packages/ai/src/auth/refresh.ts:49
- [x] AUTH-153 (P1) Concurrent refreshes of one credential share one exchange in a process; across processes a store lease (15 s TTL, renewed every 5 s, polled every 50 ms) lets one refresh and others adopt the result. packages/ai/src/auth/refresh.ts:71
- [x] AUTH-154 (P1) Saving is compare-and-set on the old data, so a re-login or another process's rotation is never overwritten. packages/ai/src/auth/refresh.ts:543
- [x] AUTH-155 (P1) A definitive failure (dead grant) disables the row with cause `oauth refresh failed: <error>` and notifies; a transient failure keeps the still-valid token and retries after 10 s; refresh-failure block lasts 5 min. packages/ai/src/auth/refresh.ts:686
- [x] AUTH-156 (P1) A credential disabled automatically shows `<Login name> account <email> was signed out automatically. Run /login to sign in again.` (only for OAuth-login providers). packages/coding-agent/src/session/credential-disabled-notice.ts:14
- [ ] AUTH-157 (P2) Callers wait at most 10 s (`OAuth token refresh timed out for provider: <p>`) but the exchange runs up to 60 s and is still persisted. packages/ai/src/auth/refresh.ts:77
- [x] AUTH-158 (P2) A recovery refresh within 5 min of this token's minting reuses it instead of exchanging. packages/ai/src/auth/refresh.ts:70
- [x] AUTH-159 (P2) Saving an exchanged token retries a busy store for up to 60 s; shutdown waits for refreshes in flight (up to 125 s). packages/ai/src/auth/refresh.ts:92
- [x] AUTH-160 (P2) A rejected refresh token after taking over a stalled refresher's lease does not disable the login. packages/ai/src/auth/refresh.ts:812
- [x] AUTH-161 (P2) After refresh the stored organization/residency fields carry over only while the organization is unchanged; a known grant end only moves earlier. packages/ai/src/auth/refresh.ts:543
- [ ] AUTH-162 (P2) 3, 2 and 1 days before an Anthropic grant ends (refreshExpires, else authorized+30 d), once per day: `<Provider> login for <account> expires in <duration>. Run /login <id> to renew it.` packages/coding-agent/src/session/login-expiry.ts:30

### Usage limits: service and cache

- [x] AUTH-163 (P1) A usage report holds provider, fetchedAt, limits[] (id, label, scope{provider, accountId, projectId, orgId, modelId, tier, windowId, shared, sharedGroup}, window{id,label,durationMs,resetsAt}, amount{used,limit,remaining,usedFraction,unit percent/tokens/requests/credits/usd/kwh/minutes/bytes/unknown}, status ok/warning/exhausted/unknown, notes), optional resetCredits, credits, notes, metadata, raw packages/ai/src/usage.ts:1
- [x] AUTH-164 (P1) Used fraction is taken from usedFraction, else used/limit (limit>0), else used/100 for percent, else 1-remainingFraction floored at 0 packages/ai/src/usage.ts:1
- [x] AUTH-165 (P1) Only providers with a usage adapter get usage rows; a provider paused by its auth rules (`disabled "<reason>"`) has none and is never probed packages/ai/src/auth/usage.ts:213
- [x] AUTH-166 (P1) A successful report is cached for usage.refreshInterval (default 5m) shortened by up to 25% random jitter, never below the provider's minimum interval or the report's metadata.pollAfterMs packages/ai/src/auth/usage.ts:629
- [x] AUTH-167 (P1) A failed fetch serves the last good report (kept at most 24h past its last success) and cools that account down for the provider backoff (default 10s) with ±25% jitter; with no prior value the account shows nothing packages/ai/src/auth/usage.ts:643
- [x] AUTH-168 (P1) An OAuth token within the refresh skew is refreshed before the usage probe and persisted; a definitive failure on an expired token is handled as a dead credential, any other failure probes with the old token packages/ai/src/auth/usage.ts:404
- [x] AUTH-169 (P1) Usage requests time out after 10s; concurrent requests for one account share a single in-flight fetch; a user-forced refresh bypasses the cache at most once per 5 min TTL floor where a provider declares one packages/ai/src/auth/usage.ts:603
- [x] AUTH-170 (P1) Cache keys use the stable account identity (account id / email / org), falling back to a hash of the secret only when none exists, so token refresh does not miss the cache; keys are prefixed `usage_cache:` and persisted in agent.db across processes packages/ai/src/auth/usage-cache.ts:10
- [x] AUTH-171 (P1) Status-line and routing lookups do not wait on the network: the last-known report is returned at once while a background refresh runs, with limits whose window already reset dropped packages/ai/src/auth/usage.ts:1057
- [ ] AUTH-172 (P1) Rate-limit response headers update the cached report of the account that signed the request, at most once per 60s per account unless a limit is exhausted; header limits replace same-id limits and keep the others packages/ai/src/auth/usage.ts:768
- [x] AUTH-173 (P1) Reports of the same account are merged only when comparable identifiers agree (org scoped: one email with two orgs stays two rows); merged reports keep every contributing credential id packages/ai/src/auth/usage-report.ts:1
- [x] AUTH-174 (P2) With usage polling off, a report is fetched only when a manual refresh epoch advanced or a cached exhausted limit's reset time passed; otherwise the last good value is shown packages/ai/src/auth/usage.ts:540
- [x] AUTH-175 (P2) A 429 with Retry-After (seconds or HTTP date) holds the usage endpoint until the later of that time and the failure backoff; the cached value is served meanwhile packages/ai/src/auth/usage.ts:521
- [x] AUTH-176 (P2) A 401/403 from the usage endpoint clears that account's cached report instead of serving last-good, and counts as an auth failure for health checks packages/ai/src/auth/usage.ts:502
- [x] AUTH-177 (P2) Every fetched report with limits is appended to the usage_history table (account key, limit id, label, window, used fraction, status, reset time), updating the last row of a series instead of always inserting packages/ai/src/auth/sqlite-credential-store.ts:696
- [ ] AUTH-178 (P2) Each completed model request records observed usage (provider, model, input/output/cache tokens, costUsd, client) for the client-usage summary packages/ai/src/auth/usage.ts:725
- [x] AUTH-179 (P2) Usage collection covers stored accounts plus env-token or env-key accounts when nothing is stored; a runtime --api-key or config key replaces the stored pool; duplicate stored accounts are pruned first packages/ai/src/auth/usage.ts:858
- [x] AUTH-180 (P2) A provider with no usage endpoint still shows rows from live rate-limit blocks: each blocked account reads exhausted until the retry-after deadline, others 0% packages/ai/src/auth/usage-report.ts:180
- [x] AUTH-181 (P2) A retry-after block with window id `retry-after` and media-tier limits are displayed but do not feed chat routing reserve checks packages/ai/src/usage.ts:1
- [x] AUTH-182 (P2) A fresh report showing quota restored lifts the matching usage block early (reconcile), except blocks the provider strategy cannot vouch for packages/ai/src/auth/usage.ts:622
- [ ] AUTH-183 (P2) Extensions can register or replace a usage adapter at runtime; a replaced adapter invalidates cached reports, a first adapter keeps them, and a `supports` that throws is warned once and skipped packages/ai/src/auth/usage.ts:248
- [x] AUTH-184 (P2) When a broker-covered account is used, usage comes from the broker store rather than a local probe (except local-only and on-demand providers) packages/ai/src/auth/usage.ts:1104

### Usage limits: providers

- [x] AUTH-185 (P1) anthropic (OAuth): GET <oauth base>/usage with the Claude OAuth beta headers, up to 3 attempts with 500ms doubling backoff honoring Retry-After; 429 is not retried, 404/405/410/501, empty or non-JSON 2xx move to the next base URL, 401/403 do not packages/ai/src/usage/claude.ts:335
- [x] AUTH-186 (P1) anthropic limits: `Claude 5 Hour` (anthropic:5h), `Claude 7 Day` (anthropic:7d), per-tier `Claude 7 Day (<model>)` (opus/sonnet/fable/mythos), `Claude Extra Usage` (anthropic:extra, USD), from legacy buckets or limits[] entries packages/ai/src/usage/claude.ts:663
- [ ] AUTH-187 (P1) anthropic rate-limit headers `anthropic-ratelimit-unified-{5h,7d,7d_oi}-{utilization,reset}` produce a header-sourced report packages/ai/src/usage/claude.ts:732
- [x] AUTH-188 (P1) openai-codex (OAuth): GET <base>/wham/usage with Bearer, ChatGPT-Account-Id and omp User-Agent; yields primary/secondary windows labelled by duration (e.g. 5 hours, 7 days), additional metered limits, spend cap, credits and planType; expired token is skipped packages/ai/src/usage/openai-codex.ts:690
- [ ] AUTH-189 (P1) openai-codex response headers `x-codex-{primary,secondary}-{used-percent,window-minutes,reset-at}` update the report without a probe packages/ai/src/usage/openai-codex.ts:625
- [x] AUTH-190 (P2) anthropic report also fetches the profile (plan, rate_limit_tier; a `*_zero` tier marks Extra Usage as the quota), fast-mode availability and saved resets; a failed side probe keeps the previous values packages/ai/src/usage/claude.ts:816
- [x] AUTH-191 (P2) openai-codex account tier: pro/promax → pro; plus/business/team/enterprise/edu/teacher/health/gov and prolite → paid; free/go → free; unknown never gates model selection; verified-access lookup adds a badge and never fails the report packages/ai/src/usage/openai-codex.ts:866
- [x] AUTH-192 (P2) github-copilot: monthly Premium Requests or AI Credits quotas plus per-model items, from api.github.com or the enterprise api.<domain>; token-based billing flag is recorded on the stored row packages/ai/src/usage/github-copilot.ts:76
- [x] AUTH-193 (P2) cursor: weekly or USD limits (Cursor Models, Other Models, Personal Usage) from api2.cursor.sh DashboardService GetPlanInfo and GetCurrentPeriodUsage packages/ai/src/usage/cursor.ts:64
- [x] AUTH-194 (P2) google-ai-ultra (OAuth): one `Monthly allowance` window from generativelanguage.googleapis.com packages/ai/src/usage/google-ai-ultra.ts:38
- [x] AUTH-195 (P2) kimi-code and kimi-code-global: GET <base>/usages, windows labelled by duration (Nd/Nh) with a 7 Day summary; accepts OAuth token or API key packages/ai/src/usage/kimi.ts:270
- [x] AUTH-196 (P2) zai: GET api.z.ai/api/monitor/usage/quota/limit and model-usage; `ZAI <window> Token Quota` and `Credit Quota` limits with per-model shares packages/ai/src/usage/zai.ts:15
- [x] AUTH-197 (P2) minimax-code: GET api.minimax.io/v1/token_plan/remains, one limit per model bucket and window labelled `N Hour`/`N Minute` packages/ai/src/usage/minimax-code.ts:92
- [x] AUTH-198 (P2) opencode-go: GET opencode.ai/zen/go/v1/usage, limits 5 Hour, Weekly, Monthly packages/ai/src/usage/opencode-go.ts:31
- [x] AUTH-199 (P2) cline-pass: /users/me/plan/usage-limits and /users/me, limits 5 Hour, Weekly, Monthly labelled ClinePass packages/ai/src/usage/cline-pass.ts:14
- [x] AUTH-200 (P2) commandcode: api.commandcode.ai /alpha/whoami and /alpha/billing/credits, `5-hour limit`, `Weekly limit` and `Credit balance` packages/ai/src/usage/commandcode.ts:95
- [x] AUTH-201 (P2) kiro: monthly credit limits labelled with plan name, bonus and add-on rows, `Overage credits`, and an effective-credits summary packages/ai/src/usage/kiro.ts:208
- [x] AUTH-202 (P2) xai-oauth: `SuperGrok Weekly Credits`, per product (Grok Build, API) weekly limits, `SuperGrok Monthly Included` and `On-demand` packages/ai/src/usage/xai-oauth.ts:240
- [x] AUTH-203 (P2) devin: protobuf GetUserStatus yields plan period, daily/weekly quotas, prompt/flow/flex credit buckets and ACU packages/ai/src/usage/devin.ts:46
- [x] AUTH-204 (P2) umans: GET api.code.umans.ai/v1/usage, `Requests (rolling 5h)`, soft cap, burst ceiling and `Concurrency` packages/ai/src/usage/umans.ts:80
- [x] AUTH-205 (P2) ollama and ollama-cloud accounts appear in usage with no limits and the note \`Ollama does not expose a standalone quota usage API; per-response token usage is reported during requests.\` packages/ai/src/usage/ollama.ts:1
- [x] AUTH-206 (P3) alibaba-token-plan: console cookie credential scraped from home.qwencloud.com or bailian.console.aliyun.com, 5h/7d/monthly credit limits packages/ai/src/usage/alibaba-token-plan.ts:20
- [x] AUTH-207 (P3) synthetic: api.synthetic.new/v2/quotas, 7d USD `Synthetic Credits` limit packages/ai/src/usage/synthetic.ts:12
- [x] AUTH-208 (P3) venice: `USD balance`, `DIEM balance` (epoch reset) and `Bundled credits` from api.venice.ai/api/v1 packages/ai/src/usage/venice.ts:66
- [x] AUTH-209 (P3) neuralwatt: `Daily free` (1d) and kWh `Subscription` limits packages/ai/src/usage/neuralwatt.ts:90
- [x] AUTH-210 (P3) fireworks-nexus: 5 Hour and Monthly limits, 10s timeout, expired OAuth skipped packages/ai/src/usage/fireworks-nexus.ts:85
- [x] AUTH-211 (P3) charm-hyper: `Credit balance` from <base>/credits packages/ai/src/usage/charm-hyper.ts:25
- [x] AUTH-212 (P3) muse-code (OAuth): `Weekly` limit, 5 min failure backoff packages/ai/src/usage/muse-code.ts:110
- [x] AUTH-213 (P3) stencil: 5 Hour, Weekly and 30 Day (media) limits with server poll hint (default 15s) packages/ai/src/usage/stencil.ts:28
- [x] AUTH-214 (P3) litellm: api-key usage row id `litellm` for proxy spend/budget packages/ai/src/usage/litellm.ts:90

### Saved rate-limit resets

- [ ] AUTH-215 (P2) Settings codexResets.autoRedeem5h/autoRedeemWeekly and claudeResets.autoRedeem5h/autoRedeemWeekly/autoRedeemFable take unset, yes or no; minBlockedMinutes 60, keepCredits 0, salvageHorizonHours 12, codexResets.expirySalvage true packages/coding-agent/src/session/settings.ts:1732
- [x] AUTH-216 (P2) A usage summary reports banked and redeemable reset counts, soonest expiry and why unusable: server reason, `cooldown until <t>`, `blocked by <windows>`, credit status, `not eligible`, `not usable right now` packages/coding-agent/src/session/usage-display.ts:134
- [x] AUTH-217 (P2) Listing resets covers openai-codex, anthropic and stencil in parallel over stored accounts, probing the active account first, one account at a time packages/coding-agent/src/session/agent-session.ts:20020
- [x] AUTH-218 (P2) Codex resets: GET wham/rate-limit-reset-credits and POST .../consume with Bearer and ChatGPT-Account-Id; outcome code `reset` is success, `already_redeemed` and `no_credit` are terminal packages/ai/src/usage/openai-codex-reset.ts:27
- [x] AUTH-219 (P2) Claude resets come from the usage payload (cedar_ember and juniper_tide programs) with eligibility, cooldown, grant list, clears/blocking windows; any malformed grant invalidates the whole inventory packages/ai/src/usage/claude-reset.ts:205
- [x] AUTH-220 (P2) Claude redeem refuses with codes unknown_program, unavailable (reason credit_not_usable), invalid_credit, invalid_request, invalid_base_url, network_error, malformed_response, auth_error, organization_unavailable packages/ai/src/usage/claude-reset.ts:585
- [x] AUTH-221 (P2) An unanswered or 5xx Claude consume keeps its idempotency key and is retried under it before any new claim; a definitive answer or a vanished credit settles the key packages/ai/src/auth/resets.ts:1
- [x] AUTH-222 (P2) A successful reset drops the spent credit and restored limits from cached reports (all limits if the restored ids are unknown) and lifts only the blocks for covered limits packages/ai/src/auth/usage-cache.ts:1
- [x] AUTH-223 (P2) Auto-redeem runs on two triggers: a live usage-limit block (restore one account) and a salvage sweep driven by fresh usage snapshots (at most once per 60s) packages/coding-agent/src/session/agent-session.ts:19928
- [x] AUTH-224 (P2) Plans ignore reports older than 10 minutes, accounts outside the session pool, and accounts whose spendable count minus keepCredits is below 1 (imminent expiry within 5 min ignores the reserve for Claude) packages/coding-agent/src/session/codex-auto-reset.ts:75
- [x] AUTH-225 (P2) Restore requires an exhausted window (used >= 0.999 or live block) with a plausible reset time (5h window <= 6h, weekly <= 7d+1h for Codex, 8d for Claude) at least minBlockedMinutes away; spark models never restore packages/coding-agent/src/session/codex-auto-reset.ts:429
- [x] AUTH-226 (P2) Claude restore needs a grant that clears every blocking limit; a grant clearing more than needed is held when another narrower grant covers the block; juniper_tide only clears a 5h-only block packages/coding-agent/src/session/claude-auto-reset.ts:466
- [x] AUTH-227 (P2) Restore candidates are ordered: preapproved (yes) first, then (Claude) not wider than needed, active account, soonest credit expiry, then longest wait packages/coding-agent/src/session/codex-auto-reset.ts:550
- [ ] AUTH-228 (P2) Salvage spends a credit expiring within salvageHorizonHours only if the fullest covered window is at least 25% used (any use if it expires within 5 minutes); sorted by soonest expiry packages/coding-agent/src/session/codex-auto-reset.ts:588
- [x] AUTH-229 (P2) Attempts are debounced: one per episode key, 60s cooldown per account, 30 min deferral after a failed redeem, and a per-account file lock `<agent.db>.reset-<hash>` marking pending/reset so concurrent processes do not double-spend packages/coding-agent/src/session/reset-fence.ts:25
- [ ] AUTH-230 (P2) When the mode is unset the user is asked `Spend a saved <Codex\|Claude> rate-limit reset?` with options `Not now`, `Redeem once`, `Always redeem`, `Never redeem`; Always/Never persist yes/no to the unset keys packages/coding-agent/src/session/agent-session.ts:20096
- [x] AUTH-231 (P2) With no UI a one-shot warning says `Saved <p> resets are eligible to spend, but auto-redeem is unset and no prompt UI is available. Run `/usage reset` or set <keys>.` packages/coding-agent/src/session/agent-session.ts:20076
- [x] AUTH-232 (P2) Success notice: `Auto-redeemed a saved <p> rate-limit reset for <label> (N left); cleared <windows>; retrying now.`; elsewhere-redeemed warns `A saved <p> reset for <label> was already redeemed elsewhere.` packages/coding-agent/src/session/agent-session.ts:20360
- [ ] AUTH-233 (P2) A saved reset expiring within 6h raises a one-time notice `Saved <Provider> reset on <account> expires in <t> · /usage` (or `N saved ... resets ... expire, soonest in <t>`, `(and N more accounts)`), only when worth spending (window >= 25% used) packages/coding-agent/src/session/reset-expiry.ts:281
- [x] AUTH-234 (P2) /usage marks expiring resets `soon` within 7 days and `imminent` within 24h, with whether they are auto, ask or off under current settings packages/coding-agent/src/session/reset-expiry.ts:82
- [x] AUTH-235 (P2) With retry.waitForUsageReset the turn sleeps to the reset time, polling every 5s and resuming early when a new unblocked account was logged in packages/coding-agent/src/session/usage-reset-wait.ts:36
- [x] AUTH-236 (P3) Stencil saved resets list with ETag and retry-after and redeem with JSON POST; a response code other than `reset` is returned as the failure code packages/ai/src/usage/stencil-reset.ts:65
- [x] AUTH-237 (P3) Every reset spend is logged at info `reset spend` with provider, credential id, credit id, trigger blocked/sweep/manual and result code packages/coding-agent/src/session/reset-fence.ts:56

### Usage display rules

- [x] AUTH-238 (P1) Limits sharing a sharedGroup are shown once; a limit whose tier is not in its label is titled `<label> (<tier>)`; a window label already contained in the title or `quota window`/`allowance` is omitted packages/coding-agent/src/session/usage-display.ts:61
- [x] AUTH-239 (P2) A window stranded by a longer exhausted window of covering scope is shown exhausted with note `Blocked until <label> resets` and that reset time packages/coding-agent/src/session/usage-display.ts:293
- [x] AUTH-240 (P2) Credits render as `N credits` (max 2 decimals, `<0.01 credits`), `unlimited credits`, `credits available`, `no credits` or `credit balance unknown`, with `· paying for requests`, `· overage cap reached` or `· spend cap reached` packages/coding-agent/src/session/usage-display.ts:202
- [x] AUTH-241 (P2) Neuralwatt and google-ai-ultra use custom allowance text (` /  · left`, `X% used (Y% remaining)`); Ultra is critical at 95% and shows `Usage temporarily unavailable` instead of `no usage data` packages/coding-agent/src/session/usage-display.ts:17
- [x] AUTH-242 (P2) Per-model shares render under `Share of usage by model:` as `<model>: N%` packages/coding-agent/src/session/usage-display.ts:42

### Auth broker: server

- [x] AUTH-243 (P2) `omp auth-broker serve [--bind=…] [--trust-proxy-headers]` serves the local store on 127.0.0.1:8765 by default, logs to console only, and exits 0 on SIGINT/SIGTERM after in-flight refreshes are saved packages/coding-agent/src/cli/auth-broker-cli.ts:210
- [x] AUTH-244 (P2) The bearer token is loaded or created in <config root>/auth-broker.token with mode 0600; every route except GET /v1/healthz needs `Authorization: Bearer`, else 401 {"error":"unauthorized"} packages/ai/src/auth-broker/server.ts:870
- [x] AUTH-245 (P2) GET /v1/healthz returns {ok:true,version}; every response carries the broker version header `OMP-Auth-Broker-Version` packages/ai/src/auth-broker/server.ts:75
- [x] AUTH-246 (P2) GET /v1/snapshot returns credentials (refresh tokens replaced by the sentinel) with ETag "<generation>" and Cache-Control no-store; If-None-Match plus wait long-polls up to 30s and answers 304 when unchanged packages/ai/src/auth-broker/server.ts:495
- [x] AUTH-247 (P2) GET /v1/snapshot/stream is SSE: a full `snapshot` event first, then per-credential deltas on change, `: keepalive` every 20s; server idle timeout 255s packages/ai/src/auth-broker/server.ts:775
- [x] AUTH-248 (P2) External changes to agent.db (another process logs in) are noticed by polling the change revision every 250ms packages/ai/src/auth-broker/server.ts:60
- [x] AUTH-249 (P2) GET /v1/usage?provider= returns {generatedAt,reports} without the raw upstream body and without device-bound providers; failure is 502 {error} packages/ai/src/auth-broker/server.ts:889
- [x] AUTH-250 (P2) GET /v1/usage/history?sinceMs&provider, GET /v1/usage/clients?sinceMs, POST /v1/usage/stale?provider and POST /v1/usage/observed (501 `broker store does not persist client usage`) serve usage bookkeeping packages/ai/src/auth-broker/server.ts:918
- [x] AUTH-251 (P2) GET /v1/credentials/disabled?provider lists disabled rows with their cause packages/ai/src/auth-broker/server.ts:972
- [x] AUTH-252 (P2) POST /v1/credential/{id}/refresh?reason=auth-recovery\|usage-probe force-refreshes and returns the entry; auth-recovery may reuse a just-minted token packages/ai/src/auth-broker/server.ts:978
- [x] AUTH-253 (P2) POST /v1/credential/{id}/disable and disable-if-matches (404 `No credential with id=N`, 409 `Credential id=N no longer matches`); POST/DELETE /v1/credential/{id}/block and DELETE …/blocks manage rate-limit blocks packages/ai/src/auth-broker/server.ts:1007
- [x] AUTH-254 (P2) POST /v1/credential uploads a credential and /v1/credential/adopt takes over a login the client holds; unknown routes are 404 `No route: M /path`, handler crashes 500 `internal error` packages/ai/src/auth-broker/server.ts:1116
- [x] AUTH-255 (P2) Bad bodies answer 400 `Request body required`, `Invalid JSON body: …` or the schema summary; unknown paths are logged as `<unrouted>` packages/ai/src/auth-broker/server.ts:160
- [x] AUTH-256 (P2) Codex meter block scopes are sent only to clients advertising that capability header; older clients see the legacy `shared` projection packages/ai/src/auth-broker/server.ts:136
- [x] AUTH-257 (P2) The broker refresher sweeps at start and every 60s, refreshing OAuth tokens expiring within 5 min in parallel; definitive failures disable the row, transient ones warn when the token lapses before the next sweep packages/ai/src/auth-broker/refresher.ts:20
- [x] AUTH-258 (P3) --trust-proxy-headers takes the peer address for logs from forwarding headers packages/ai/src/auth-broker/server.ts:881

### Auth broker: client

- [x] AUTH-259 (P2) Broker URL/token come from env, then config.yml, then the token file; a `!command` value in this startup path is not executed packages/ai/src/auth-broker/discover.ts:100
- [x] AUTH-260 (P2) Client requests time out after 10s with 1 retry; a truncated body errors `Auth broker response body was cut off`, schema mismatch `Auth broker response failed schema validation` packages/ai/src/auth-broker/client.ts:121
- [ ] AUTH-261 (P2) The stream client errors on non-2xx, missing body, non-SSE content, malformed JSON, schema failure or a first event that is not a snapshot packages/ai/src/auth-broker/client.ts:240
- [x] AUTH-262 (P2) Startup fetches a snapshot, retrying transient failures (no status, 5xx, 408, 429) with 500ms–8s backoff inside 30s when retry is enabled; a rejected token fails at once packages/ai/src/auth-broker/discover.ts:425
- [x] AUTH-263 (P2) The snapshot is cached in ~/.omp/cache/auth-broker-snapshot.enc, AES-256-GCM keyed from broker URL and token, magic `OMPS`, mode 0600, TTL 1h (OMP_AUTH_BROKER_SNAPSHOT_TTL_MS, 0 disables, invalid warns) packages/ai/src/auth-broker/snapshot-cache.ts:14
- [ ] AUTH-264 (P2) A background long-poll (30s waits, 500ms–30s backoff, stopped after 20s idle) keeps the remote store current; a request whose token expires within 1s waits up to 5s for a fresh snapshot packages/ai/src/auth-broker/remote-store.ts:124
- [x] AUTH-265 (P2) Remote refresh goes to the broker; a removed row errors `Credential id=N was removed during refresh`; block and disable changes propagate to the broker, failures are warned packages/ai/src/auth-broker/remote-store.ts:1460
- [x] AUTH-266 (P2) Remote usage is cached 15s; observed usage is batched and flushed every 10s and within 2s at exit packages/ai/src/auth-broker/remote-store.ts:124
- [x] AUTH-267 (P2) Logins the broker accepts but never serves, and device-bound providers, are kept in the local agent.db and recorded in auth_broker_local_providers, with a warning `Auth broker does not serve this provider's logins; keeping them in the local agent.db` packages/ai/src/auth-broker/hybrid-store.ts:252
- [x] AUTH-268 (P2) auth.accountPolicies entries are strictly validated (unknown fields, provider/account strings, finite priority, reservePct 0–100, reclaimAbovePct) with errors naming the path packages/ai/src/auth-broker/discover.ts:160
- [x] AUTH-269 (P3) Cache writes are coalesced over 2s, unchanged ones rewritten at most every 60s, flushed on exit, and stale tmp files older than 1h removed packages/ai/src/auth-broker/snapshot-cache.ts:25
- [x] AUTH-270 (P3) OMP_AUTH_BROKER_ACCOUNT_POOL_FILE is a JSON object per provider: identity-key array, true, false, or {accounts, apiKeys}; malformed files fail startup with exact field errors packages/ai/src/auth-broker/discover.ts:320

### Auth gateway: access and lifecycle

- [x] AUTH-271 (P3) `omp auth-gateway serve` needs a configured broker (else `… requires OMP_AUTH_BROKER_URL …The gateway is itself a broker client.`), listens on 127.0.0.1:4000 by default and prints URL, token file and upstream broker packages/coding-agent/src/cli/auth-gateway-cli.ts:398
- [x] AUTH-272 (P3) Gateway token lives in <config root>/auth-gateway.token (0600); `token` prints it, --regenerate replaces it; --no-auth disables auth with a printed warning and cannot be combined with --clients packages/coding-agent/src/cli/auth-gateway-cli.ts:401
- [x] AUTH-273 (P3) OPTIONS is answered 204 with CORS headers without auth; GET /healthz returns {ok,version}; a bad bearer is 401 {"error":"unauthorized"}; a gateway token appearing outside Authorization is 400 `gateway bearer token outside Authorization` packages/ai/src/auth-gateway/server.ts:1118
- [x] AUTH-274 (P3) --clients file maps name to {tokenSha256, models?, accounts?}; any unknown field or malformed entry rejects the whole file, errors never echo values packages/ai/src/auth-gateway/clients.ts:1
- [x] AUTH-275 (P3) The clients file is re-read on a timer; a rejected new file refuses every client token until fixed (logged error) packages/coding-agent/src/cli/auth-gateway-cli.ts:157
- [x] AUTH-276 (P3) A scoped client may call only granted models (exact provider/id or provider/*; [] none), and `accounts` pins per-provider OAuth accounts with no sibling or API-key fallback and doubles as a provider allow-list packages/ai/src/auth-gateway/clients.ts:1
- [x] AUTH-277 (P3) Scoped clients get 403 on gateway-wide routes /v1/usage and /v1/credentials/check, and their chat requests lose attribution, billing, transport options and upstream headers packages/ai/src/auth-gateway/server.ts:995
- [x] AUTH-278 (P3) A removed client is refused on its next request or tunnel turn; requests already admitted keep their restriction until they finish packages/ai/src/auth-gateway/clients.ts:1
- [x] AUTH-279 (P3) Server idle timeout is 255s; client disconnects answer 499 `request_aborted` `client closed request` packages/ai/src/auth-gateway/server.ts:1180

### Auth gateway: routes

- [x] AUTH-280 (P3) POST /v1/chat/completions, /v1/messages and /v1/responses accept OpenAI Chat, Anthropic Messages and OpenAI Responses bodies and reply in the same wire format including errors, streaming included packages/ai/src/auth-gateway/server.ts:107
- [x] AUTH-281 (P3) A missing model is 400 `Missing top-level \`model\` field`, unknown 404 `Unknown model: <id>`, non-chat model on a chat route 400; unsupported response format 400 packages/ai/src/auth-gateway/server.ts:516
- [x] AUTH-282 (P3) No credential for a provider is 401 `No credential available for provider <p>` unless the provider allows a missing key packages/ai/src/auth-gateway/dispatch.ts:160
- [x] AUTH-283 (P3) Upstream auth and usage-limit failures before the first byte rotate credentials by the local retry policy and retry on the same sticky session packages/ai/src/auth-gateway/dispatch.ts:185
- [x] AUTH-284 (P3) Unsupported options (parallelToolCalls, previousResponseId, seed, logitBias, user) are dropped with a debug log packages/ai/src/auth-gateway/server.ts:295
- [x] AUTH-285 (P3) Stencil speed header selects fast/ultrafast service tier only for unscoped callers: 403 `This client cannot select a Stencil speed`, 400 `Unsupported Stencil speed for this model` packages/ai/src/auth-gateway/server.ts:542
- [x] AUTH-286 (P3) POST /v1/pi/stream carries omp's native request and event stream; GET /v1/pi/models returns the served catalog as specs packages/ai/src/auth-gateway/server.ts:1015
- [x] AUTH-287 (P3) GET /v1/models lists each served model once as provider/id with owned_by, api, display_name, context_length, max_output_tokens, input_modalities (no video), supports_tools only when false, kind when not chat packages/ai/src/auth-gateway/server.ts:838
- [x] AUTH-288 (P3) GET /v1/usage and /v1/credentials/check expose usage reports and per-credential health packages/ai/src/auth-gateway/server.ts:994
- [x] AUTH-289 (P3) Media routes: images generations/edits, audio speech/transcriptions, embeddings, rerank, videos and systemone (/v1/systemone and /alpha/decisions), each with 400/404 model errors packages/ai/src/auth-gateway/server.ts:1022
- [x] AUTH-290 (P3) /v1/spotlight proxies to Stencil Cloud: 415 for encodings other than identity/gzip/zstd, 413 oversize, 504 after 120s, 502 unreachable packages/ai/src/auth-gateway/routes/spotlight.ts:24
- [x] AUTH-291 (P3) GET /v1/tunnel upgrades to a WebSocket delta tunnel (426 without the subprotocol) that routes each REQ like a POST, re-checking client admission per turn packages/ai/src/auth-gateway/server.ts:1146
- [ ] AUTH-292 (P3) Provider session state is kept server-side per conversation in an LRU with a 1024 MB budget (--session-memory), never shared across scoped clients, closing providers on eviction packages/ai/src/auth-gateway/session-state.ts:36
- [x] AUTH-293 (P3) `omp auth-gateway stdio` takes one JSON {id,path,body} per line and replies by id; payloads over 32 MiB get 413 `Request payload exceeds the 32 MiB limit` packages/ai/src/auth-gateway/stdio.ts:1
- [ ] AUTH-294 (P3) Unknown routes 404 `No route: M /path`, handler crashes 500 `internal error` packages/ai/src/auth-gateway/server.ts:1083 (open: the 404 is done and tested; a crash of a handler cannot become a 500, as Blood cannot catch a crash)
- [x] AUTH-295 (P3) `auth-gateway status` prints token and broker readiness and hints `Run \`omp auth-gateway token\` or \`omp auth-gateway serve\` to create a bearer token.`; `check [--strict]` probes every broker credential (strict also calls chat) and prints per-provider rows and a summary packages/coding-agent/src/cli/auth-gateway-cli.ts:623

### CLI: login and auth

- [x] AUTH-296 (P1) `omp login [provider]` picks from a numbered list (`Select a provider:`, `Enter number (1-N):`, `Invalid selection: x`); unknown id errors `Unknown OAuth provider '<id>'. Run \`omp login\` to pick one.` packages/coding-agent/src/cli/login-cli.ts:1
- [x] AUTH-297 (P1) Login prints `Open this URL in your browser:`, the URL, an optional `Local shortcut (this machine only):` and instructions, and opens the browser packages/coding-agent/src/cli/oauth-terminal.ts:1
- [x] AUTH-298 (P1) Paste-code providers also accept `Paste the address from your browser (or the code it shows):` while the callback server waits packages/coding-agent/src/cli/oauth-terminal.ts:1
- [x] AUTH-299 (P1) Escape, Ctrl+C, SIGINT or closed stdin cancels with `Login cancelled` (`Login cancelled: stdin closed`); failures print `Login failed: …` and exit 1 packages/coding-agent/src/cli/oauth-terminal.ts:1
- [x] AUTH-300 (P1) Success prints `Logged in to <name> as <email> (<org>)`, follow-up warnings (`<name> is off: the sign-in did not grant it. Run … to turn it on.`), `Manage omp's access: <url>`, `Credentials saved to <store>` and refreshes that provider's models; nothing stored prints `No credentials were stored for <name>.` packages/coding-agent/src/cli/login-cli.ts:1
- [x] AUTH-301 (P1) TUI /login [provider] opens the provider selector or logs in; a non-provider argument is fed to the pending flow as pasted redirect URL (`OAuth callback received; completing login…`, else `No OAuth login is waiting for a manual callback.`) packages/coding-agent/src/slash-commands/builtin-session.ts:829
- [x] AUTH-302 (P1) TUI /logout [provider] opens the account selector for removal; unknown provider warns `Unknown OAuth provider: <id>` packages/coding-agent/src/slash-commands/builtin-session.ts:858
- [x] AUTH-303 (P1) /usage (and `/usage show`) shows provider usage and limits; ACP gets the same as text packages/coding-agent/src/slash-commands/builtin-session.ts:588
- [x] AUTH-304 (P2) `omp auth export` prints {version:1, credentials} with all active secrets to stdout and warns on stderr about OAuth refresh tokens packages/coding-agent/src/commands/auth.ts:250
- [x] AUTH-305 (P2) `omp auth import <file\|->` merges: OAuth replaces the same account, an API key replaces the provider's key, others kept; errors name the entry (`… is not valid JSON.`, wrong version, missing key, missing refresh token from a broker snapshot, unknown type) packages/coding-agent/src/commands/auth.ts:104
- [x] AUTH-306 (P2) `omp auth key [<key>\|-]` prints the agent.db master key or installs one and re-encrypts under it packages/coding-agent/src/commands/auth.ts:1
- [x] AUTH-307 (P2) With a broker configured export/import refuse: `error: omp uses the auth broker at <url>; credentials live there, not in this machine's agent.db.` exit 1 packages/coding-agent/src/commands/auth.ts:240
- [x] AUTH-308 (P2) Bad arguments give usage errors: `Missing credential file. Usage: omp auth import <file\|->`, `Unexpected argument "x". Usage: …` packages/coding-agent/src/commands/auth.ts:232
- [x] AUTH-309 (P2) `omp token` prints the resolved access token or key for a provider packages/coding-agent/src/commands/token.ts:1
- [ ] AUTH-310 (P2) /session pin [account] pins a stored OAuth account for this session's provider, /session unpin returns to automatic selection packages/coding-agent/src/slash-commands/builtin-session.ts:485
- [ ] AUTH-311 (P2) /usage reset [provider/credential-id\|provider/active][:credit-id] spends a saved reset; claude, codex, omp and pass are provider aliases; unknown provider errors `Use anthropic, openai-codex or stencil.` packages/coding-agent/src/slash-commands/helpers/reset-usage.ts:41
- [x] AUTH-312 (P2) Reset refusals end `so nothing was spent.`: no matching account, unavailable, unknown credit id, Claude offering a different credit first (suggests the exact command), credit not usable packages/coding-agent/src/slash-commands/helpers/reset-usage.ts:150

### CLI: usage

- [x] AUTH-313 (P1) `omp usage [--provider] [--json] [--redact]` loads credentials and extension providers and prints per provider: `<name> — N account(s)`, per account identity · org · plan and each limit with bar, percent and reset time packages/coding-agent/src/cli/usage-cli.ts:963
- [x] AUTH-314 (P1) Accounts without data show `<label> — no usage data`; rejected ones a red re-login line; disabled ones `✗ <label> — disabled …: <cause> (re-login to restore)`; blocked ones `(retry in <t>)` packages/coding-agent/src/cli/usage-cli.ts:1006
- [x] AUTH-315 (P1) With nothing to show: `No usage data. Stored credentials are for providers without a usage endpoint.` or `No credentials found. Run \`omp\` and use /login to add accounts.` packages/coding-agent/src/cli/usage-cli.ts:1947
- [x] AUTH-316 (P2) Account headers add `✦ N saved reset(s)`, `M usable now`, expiry date, `expired (date)`, `unavailable: <reason>` and `fetched <t> ago` packages/coding-agent/src/cli/usage-cli.ts:395
- [x] AUTH-317 (P2) Expiring logins warn `re-login within <t>` (Anthropic grants expire ~30d after login) and expired ones `re-login now` packages/coding-agent/src/cli/usage-cli.ts:611
- [x] AUTH-318 (P2) With several accounts a `capacity:` line aggregates remaining quota per window packages/coding-agent/src/cli/usage-cli.ts:1038
- [x] AUTH-319 (P2) `omp usage --json` prints reports plus accounts without usage as JSON; broker failures print `Error: usage fetch failed: the auth broker did not answer.` or `Error: auth broker request failed: …` packages/coding-agent/src/cli/usage-cli.ts:1935
- [x] AUTH-320 (P2) `--history [--days 7]` shows recorded snapshots as peak per bucket per account and window (`Usage history · last <t>`), JSON with --json packages/coding-agent/src/cli/usage-cli.ts:1155
- [x] AUTH-321 (P2) `omp usage invalidate [--provider]` prints `Invalidated cached usage reports for provider "<p>".` or `… for all providers.` packages/coding-agent/src/cli/usage-cli.ts:1733
- [x] AUTH-322 (P2) `omp usage accounts` lists OAuth accounts with their identity keys (for account pools and clients files) packages/coding-agent/src/cli/usage-cli.ts:1770
- [x] AUTH-323 (P2) `omp usage reset` lists `Saved rate-limit resets:` per account and spends a targeted one; other providers are refused with `Saved resets exist only for Codex, Claude and omp pass accounts.…` packages/coding-agent/src/cli/usage-cli.ts:1516
- [x] AUTH-324 (P3) `omp usage clients [--days]` prints per-client token burn or says how clients report it packages/coding-agent/src/cli/usage-cli.ts:1353

### CLI: auth-broker

- [x] AUTH-325 (P2) `omp auth-broker token [--regenerate] [--json]` prints or rotates the broker token packages/coding-agent/src/cli/auth-broker-cli.ts:1140
- [x] AUTH-326 (P2) `auth-broker login <provider>` runs the flow against the local store and prints `Credentials saved to <agent.db>`; unknown id lists all known ids packages/coding-agent/src/cli/auth-broker-cli.ts:250
- [x] AUTH-327 (P2) `auth-broker logout` and `list [--json]` remove stored credentials (`Logged out of <p>`, `No credentials stored.`) and list providers packages/coding-agent/src/cli/auth-broker-cli.ts:362
- [x] AUTH-328 (P2) `auth-broker status` prints `OK <url> (version=…)` with skew note, `FAILED <url>: …`, or `No auth-broker configured (set OMP_AUTH_BROKER_URL to enable).` packages/coding-agent/src/cli/auth-broker-cli.ts:1105
- [x] AUTH-329 (P3) `login --via=user@host` runs ssh with `-L port:127.0.0.1:port`, ExitOnForwardFailure and OMP_AUTH_BROKER_CALLBACK_PORT; --dry-run prints the command; providers without a fixed callback port error `No known OAuth callback port for '<p>'. Use device-code flow on the broker host directly.` packages/coding-agent/src/cli/auth-broker-cli.ts:305
- [x] AUTH-330 (P3) `auth-broker import <file\|dir>` reads CLIProxyAPI JSON files (claude→anthropic, codex→openai-codex, filename fallback, expiry parsing), skips disabled unless --include-disabled, with --provider and --dry-run packages/coding-agent/src/cli/auth-broker-cli.ts:398
- [x] AUTH-331 (P3) `auth-broker migrate --from-local` uploads local API keys (--include-env adds env keys, --include-oauth moves OAuth logins) without overwriting newer broker logins, retires the local copy only after the broker refreshed it, else keeps it with a stated reason packages/coding-agent/src/cli/auth-broker-cli.ts:895

### Session wiring: broker configuration

- [x] AUTH-332 (P1) Credential storage shows as the agent.db path, or `auth broker <url>`; device-bound and broker-local providers report local packages/coding-agent/src/session/auth-broker-config.ts:175
- [x] AUTH-333 (P1) Project-level config can never set the broker URL/token or unpause providers packages/coding-agent/src/config/model-settings.ts:122
- [ ] AUTH-334 (P2) Changing broker settings swaps the credential store live (`Auth credential store switched after broker settings change`); failure keeps the current one with `Auth broker change not applied; keeping the current credential store` packages/coding-agent/src/session/auth-broker-config.ts:228
- [x] AUTH-335 (P2) Non-interactive startup retries an unreachable broker printing `Waiting for auth broker at <url> (<msg>); retrying for up to <n>s...` packages/coding-agent/src/session/auth-broker-config.ts:353
- [x] AUTH-336 (P2) An unreachable broker is a startup error that states it will not fall back to local credentials and names `omp auth-broker serve` and `omp config reset auth.broker.url`/`auth.broker.token` packages/coding-agent/src/session/auth-broker-config.ts:437

### CLI: token

- [x] AUTH-337 (P2) `omp token <provider>` prints the resolved access token or key; --raw skips unpacking nested JSON credentials; --force-refresh refreshes first packages/coding-agent/src/commands/token.ts:66
- [x] AUTH-338 (P3) `omp token <p> --list` prints accounts as `N. email (org)` (else `credential #id`); --account N picks one, else `Invalid --account N. Provider \"p\" has K OAuth account(s) (1-K).`; none: `No OAuth accounts found for provider \"p\".` packages/coding-agent/src/commands/token.ts:92
- [ ] AUTH-339 (P3) `omp token` handles managed MCP OAuth ids and refuses ones of another profile (`Managed MCP credential … belongs to profile …`) packages/coding-agent/src/commands/token.ts:92

### Judgment (decision models)

- [ ] AUTH-340 (P2) A judgment request is {state (string/object/array), questions map, images?}; question types choice {instructions, criteria label→description}, noul {true/false criteria}, score (2+ ordered levels), box {image index} packages/ai/src/judgment/types.ts:1
- [ ] AUTH-341 (P2) Answers are choice {choice, probabilities, confidence}, noul {noul 0..1}, score {score, probabilities, confidence} or box {top,bottom,left,right, confidence}, plus usage and optional gatewayRoute packages/ai/src/judgment/types.ts:1
- [ ] AUTH-342 (P2) Native wires by model api: typesafe POST /v1/systemone, openrouter-decisions, workers-ai, openai-decisions /decisions, google-decisions (x-goog-api-key), liquid, nace, ollama, subq, stencil; defaults jev-latest, TYPESAFE_BASE_URL and TYPESAFE_DEFAULT_MODEL override packages/ai/src/judgment/native.ts:1
- [ ] AUTH-343 (P2) Native calls use 10s timeout and 3 attempts with 500ms doubling backoff (cap 5s, honoring Retry-After) on network, 408, 429, 5xx, but not on gateway `upstream_credentials_exhausted` 502; errors read `<provider/model> API error (status): body` packages/ai/src/judgment/native.ts:1
- [ ] AUTH-344 (P2) Auth failures go through the shared credential retry policy, so judgment keys rotate like chat keys packages/ai/src/judgment/native.ts:1
- [ ] AUTH-345 (P2) Secrets in state are redacted before sending packages/ai/src/judgment/native.ts:1
- [ ] AUTH-346 (P2) Requests over a model's question cap are chunked, 4 in parallel; a failed chunk aborts the rest and reports partial usage packages/ai/src/judgment/native.ts:1
- [ ] AUTH-347 (P2) Missing, wrong-type, refused or out-of-range answers fail the call (`refused to answer question \"x\"`, `missing a \"t\" answer`, `malformed judgment response`) while still reporting billed usage packages/ai/src/judgment/native.ts:1
- [ ] AUTH-348 (P2) Without a native judge, a chat model answers via templated prompt (max 4096 tokens, temperature 0, reasoning off), up to 2 re-asks using a forced `submit_judgment` tool packages/ai/src/judgment/chat.ts:1
- [ ] AUTH-349 (P2) Text replies parse as first matching option label, yes/true vs no/false by first position, first in-range level integer; multi-question replies are `id: answer` lines; state is rendered as XML-ish tags with YAML, guarded as untrusted data packages/ai/src/judgment/text.ts:1
- [ ] AUTH-350 (P3) Images are validated per wire and model (count, mime, bytes, total bytes, pixels, side, 32x32 patches) with exact limit messages; unsupported backends say `does not support image inputs`; box questions need a valid image index packages/ai/src/judgment/native.ts:1
- [ ] AUTH-351 (P3) typesafe image input needs opt-in and header TypeSafe-Danger-Zone-Images: true and sends images as named assets; unreferenced assets are rejected packages/ai/src/judgment/systemone.ts:1
- [ ] AUTH-352 (P3) Ids not matching [A-Za-z0-9_-]{1,64} are remapped to portable keys and back for wires that require it packages/ai/src/judgment/systemone.ts:1
- [ ] AUTH-353 (P3) Workers AI takes the account id from the credential or CLOUDFLARE_ACCOUNT_ID, else errors telling to log in again packages/ai/src/judgment/systemone.ts:1
- [ ] AUTH-354 (P3) Each judgment attempt in callers is bounded by judgment.attemptTimeoutMs (3000) packages/coding-agent/src/config/model-settings.ts:216

### Provider registry: remaining key providers

- [x] AUTH-355 (P2) Models-endpoint validated key logins work for abliteration, aiand, arkanecloud, baseten, chutes, gmi-cloud, helmcode, modular, nanogpt, refuseless, sakana, sambanova, siliconflow(-cn), singularityapi-dev/-tech, stepfun-cn, stepfun-plan(-cn), together, verda, wafer-serverless and zenmux, each with its KDL auth URL, instructions, prompt and placeholder packages/catalog/src/compat/rules/auth/together.kdl:1
- [x] AUTH-356 (P2) Chat-completion validated key logins work for cerebras, deepinfra, firepass, huggingface, novita, qwen-portal, xiaomi-token-plan-{ams,cn,sgp} and zhipu-coding-plan with the model named in each KDL file packages/catalog/src/compat/rules/auth/cerebras.kdl:1
- [x] AUTH-357 (P2) The callback server answers the browser with the embedded oauth.html success or error page packages/ai/src/registry/oauth/oauth.html:1
- [x] AUTH-358 (P3) apple needs no login or key entry: its policy file declares neither packages/catalog/src/compat/rules/auth/apple.kdl:1

### TUI sign-in and account dialogs

- [x] AUTH-359 (P1) Choosing a provider in the TUI shows `Starting sign-in: <name>…` and a dialog with URL, instructions, prompts and progress; cancelling it rejects pending prompts and returns to the composer silently packages/coding-agent/src/modes/controllers/selector-controller.ts:2573
- [x] AUTH-360 (P1) Paste-capable providers show `If sign-in didn’t finish, paste the address from your browser (or the code it shows), then press <enter>:` packages/coding-agent/src/modes/controllers/selector-controller.ts:2608
- [x] AUTH-361 (P1) After sign-in the models refresh, status line and editor border update, and the transcript shows `Successfully logged in to <p> as <who>`, follow-ups and `Credentials saved to <store>`; errors show `Login failed: …` packages/coding-agent/src/modes/controllers/selector-controller.ts:2628
- [ ] AUTH-362 (P1) Logout lists each stored account (API key #id, OAuth identity with org, account, project, `oauth #id`, active marker) and reports `Successfully logged out <label> from <p>` and `Credential removed from <store>` packages/coding-agent/src/slash-commands/helpers/logout.ts:1
- [ ] AUTH-363 (P2) Providers with a manage URL show `Connected` accounts and offer sign out on this device (`Signed out <label> on this device`) or disconnect (`Disconnected <label> from <p>`); a failed remote revoke prints where to finish packages/coding-agent/src/modes/controllers/selector-controller.ts:2675
- [ ] AUTH-364 (P2) Logout with nothing stored says `Logout skipped: no stored credentials for <p>. Current auth comes from <source>; remove that source to log out.`; no stored logins at all says `No stored provider credentials to log out. Remove env or config auth at its source.` packages/coding-agent/src/modes/controllers/selector-controller.ts:2725
- [ ] AUTH-365 (P2) Pinning refuses while streaming (`Cannot pin an account while the session is streaming.`), needs a model, lists accounts (`OAuth credential #id` fallback) and confirms `Pinned <label> to this session for <p>.` packages/coding-agent/src/modes/controllers/selector-controller.ts:2815
- [ ] AUTH-366 (P2) The TUI saved-reset selector says `No provider accounts found. Use /login to add one.`, `No saved rate-limit resets available to spend right now.` or `… some accounts couldn't be reached (try /login).` and shows `Spending 1 saved reset for <label> (<provider>)…` packages/coding-agent/src/modes/controllers/selector-controller.ts:2883

## Gaps

- Upstream's tests were not read systematically, and nothing was run (`bin/old` or otherwise): every row comes from reading code.
- Usage adapters (`ai/src/usage/*.ts`): mostly read for endpoints, limit ids, labels and guards; payload parsing rules are not spelled out per provider.
- Read only in part, mostly comments, constants and error sites: `auth-broker/remote-store.ts`, `auth-gateway/{server,tunnel,stdio,session-state,clients}.ts`, `auth-gateway/routes/`, `cli/{usage-cli,auth-broker-cli,auth-gateway-cli}.ts`.
- Not read: `cli/auth-service-extensions.ts`; the TUI component files for the login dialog, logout, pin and reset selectors and the setup wizard's sign-in step; the gateway's wire-format parsers in `ai/src/providers/` (outside this area).
- Line numbers ending `:1` name the file only, and some others are approximate.
- The coding-agent's own `judgment/` (role selection, cache) is not covered; only `packages/ai/src/judgment`.
