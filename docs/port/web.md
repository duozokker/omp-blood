# Web

This area is everything omp does outside the repository: `web_search` over many providers chosen by a model-role chain, `read` on URLs (a Rust reader with a user-agent ladder, wall detection, per-site handlers and a markdown writer), and the `github`/`gitlab` tools with the `issue://`, `pr://` and `mr://` views over one SQLite cache. The model reaches the browser, the desktop and media generation not as tools but as Eval globals (`browser`, `computer`, `media`) whose JavaScript and Python preludes call back into the host. Voice has three separate parts: local or cloud speech output, dictation into the editor, and live calls that delegate repository work to the running session. A port must first get right the search result shape and provider fallback, the URL read pipeline and its output header, the prelude host bridge the Eval globals depend on, and the forge cache keyed by account.

## Contracts

- `web_search` arguments `{query, recency?, limit?, max_tokens?, temperature?, num_search_results?, provider?}`. Response `{provider, answer?, sources[{title,url,snippet?,publishedDate?,ageSeconds?,author?}], citations?[{url,title,citedText?}], searchQueries?, relatedQuestions?, usage?{inputTokens,outputTokens,searchRequests,totalTokens}, model?, requestId?, authMode?}`; details `{response, error?, failures?[{provider,label,reason,status?}], spotlight?}`.
- `github` input `{op, repo?, …}`; `gitlab` input `{op, repo?, group?, …}` (`packages/coding-agent/src/tools/gl-types.ts`).
- Internal URLs: `issue://`, `pr://[…/n[/diff[/i|all]]]`, `mr://`; list parameters `state, limit, author, label`.
- Eval globals `browser`, `computer`, `media` (JS and Python) go through the prelude host. Media result `{files[{path,size,contentType?,field?,width?,height?}], stems?, model, provider?, jobId?, status?}`.
- Browser relay: HTTP/WS `/json/version`, `/json`, `/cdp`, `/ext`; native host `sh.omp.browser`; endpoint files `<pid>-<port>`.
- Tool timeouts in seconds, default (range): browser 30 (1–300), computer 120 (1–300), fetch 20 (1–45; URL read asks for 30).
- Config: `web_search.enabled` true, `fetch.enabled` true, `providers.fetch` auto, `providers.webSearchTimeoutSeconds` 60, `providers.webSearchProviderChoice` false, `providers.webKeyless` true, `exa.enabled` true, `exa.searchMode` lite, `exa.searchDelayMs` 1000, `searxng.{endpoint,token,basicUsername,basicPassword,categories,engines,language,safesearch}` (env `SEARXNG_*`).
- Config: `browser.enabled` true, `.relay` false, `.headless` true, `.cmux`/`.tern`/`.webkit` true, `.freezeOnTurnEnd` true, `.idleCloseSec` 1800, `.relayBrowser` auto, `.cdpUrl`/`.relayUrl`/`.webkitPath`/`.screenshotDir` unset; `computer.enabled` false, `.display` active, `.maxWidth` 3840, `.maxHeight` 2400, `.agentCursor` true, `.takeover` fallback; `media.enabled` true.
- Config: `github.enabled` false, `gitlab.enabled` false, `github.cache.{enabled true, softTtlSec 300, hardTtlSec 604800}`.
- Config: `speech.*`, `tts.*`, `stt.*`, `live.*` (rows below); model roles `web`, `image`, `speech`, `dictation`, `tiny`.

## Reuse

Blood packages (`$S/blood`): `pkg/http` (client, `sse.blood`, `websocket.blood`, `form.blood`, `tls_service.blood`), `std/url`, `std/ws`; `pkg/html` (character references and safe output, not a DOM reader); `pkg/md`; `pkg/image` (PNG, JPEG, WebP, resize, resample); `pkg/bsqlite` (forge cache); `pkg/git` (repo state; worktrees not checked); `pkg/pty`; `pkg/cbor` (attestation); `pkg/audio` (synthesis and analysis, no device I/O seen); `std/ffi` for device and desktop libraries.

Sister port (`packages/`):
- `web/`: `search.blood`, `providers.blood`, `x_search.blood`, `extract.blood` (hosted extraction), `cache.blood`, `multipart.blood`; `images.blood`, `videos.blood`, `fal*.blood`, `media.blood`; `tts.blood`, `transcription.blood`, `realtime.blood`, `streaming.blood`.
- `browser/`: `launch.blood`, `page.blood`, `session.blood`, `cloud.blood`, `guard.blood`; computer use through an external driver in `computer.blood` and `driver.blood`.
- `voice/`: `devices.blood` (runs `arecord`/`ffmpeg`), `pcm.blood`, `detect.blood`, `engines.blood`, `live.blood`, `call.blood`, `transcript.blood`.
- `tools/`: `read.blood`, `documents.blood`, `binary.blood`, `guards.blood`.

## Assets

Below `packages/coding-agent/src/` unless a path starts with `packages/` or `crates/`; sizes in bytes.
- `prompts/tools/`: web-search.md 377; browser.md 13770, browser-core.md 4421, browser-hidden-frames.md 628, browser-native-window.md 1450; computer.md 33363, computer-core.md 2619 and the `computer-*.md` notes (145–1096); media.md 1405, media-image.md 5223, media-video.md 5688, media-speech.md 4627, media-audio.md 5118, media-mesh.md 4873, media-job.md 3203, media-transcript.md 377, media-transcript-system.md 61; github.md 2351, gitlab.md 1833.
- `prompts/system/`: web-search.md 1177, browser-relay.md 729, browser-user-session.md 956, browser-x11.md 1011, speech-rewrite.md.
- `live/prompts/*.md` (7 files, 6974 in total).
- `tools/puppeteer/00`–`13_stealth_*.txt` (about 68 KB); `tools/browser/aria/aria-snapshot.bundle.txt` 42147.
- `tools/browser/prelude.js` 20287, `prelude.py` 29530; `tools/computer/prelude.js` 12613, `prelude.py` 20294; `tools/media/prelude.js` 568, `prelude.py` 1371 (outside-interpreter assets).
- `crates/web/src/sites/x-read.md` 1723.
- `packages/browser-relay/extension/` (about 924 KB with icons; TypeScript sources that must be built for Chrome).
- Model-role defaults for web, image, speech, dictation: `packages/catalog/src/compat/rules/runtime/behavior.kdl`.
- Tables inside code (voice lists, pinned model hashes in `tts/models.ts` and `stt/models.ts`, fal model routing in `tools/media/*.ts`).

## Rows

### web_search tool

- [x] WEB-001 (P1) Tool `web_search` (label "Web Search") takes `query` (required string), `recency` (`day|week|month|year`), `limit`, `max_tokens`, `temperature`, `num_search_results` (numbers, optional); strict schema, approval `read`, load mode `discoverable`, summary "Search the web for up-to-date information"; the approval prompt shows `Query: <query>` truncated, or `Query: (missing)`. packages/coding-agent/src/web/search/index.ts:68
- [x] WEB-002 (P1) The tool description is `prompts/tools/web-search.md`; the X-posts line is rendered only if an xAI-grounded model with credentials exists, decided once per process so the description never changes mid-session. packages/coding-agent/src/web/search/index.ts:655
- [x] WEB-003 (P1) `web_search.enabled` (default true) gates the tool. packages/coding-agent/src/tools/settings.ts:1270
- [x] WEB-004 (P1) The search walks the model-role chain `web` (`modelRoles.web`, then `retry.fallbackChains.web`, else the built-in defaults `web/parallel, web/hosted, web/exa, web/firecrawl, web/searxng, web/startpage, web/duckduckgo, web/ecosia, web/google, web/mojeek, web/public`), deduplicated, and returns the first candidate that produces content. packages/catalog/src/compat/rules/runtime/behavior.kdl:603
- [x] WEB-005 (P1) `web/hosted` expands to models on the session model's own provider: first the session model's cheaper `webSearchModel` (if the pool has it and it differs), then the session model, keeping only those with grounding; an automatic `web/hosted` that cannot expand is skipped, an explicit one fails with "The session model has no web search grounding." packages/coding-agent/src/web/search/index.ts:294
- [x] WEB-006 (P1) An automatically listed candidate that is unavailable (no credential) is skipped silently; an explicitly configured one fails with "<Label> web search is unavailable. Configure its credentials or select the automatic provider chain." and the chain continues. packages/coding-agent/src/web/search/index.ts:462
- [x] WEB-007 (P1) Result text: `Note: …` lines first; then the answer followed by `\n## Sources` and "N source(s)"; then `[i] <title> (<age or date>)\n    <url>` per source with `    <snippet>` cut to 240 characters; then `\n## Citations` (count, title, url, cited text cut to 240), `\n## Related` (count, `- q`), `Search queries: N` with at most 3 queries cut to 120. packages/coding-agent/src/web/search/index.ts:128
- [x] WEB-008 (P1) When a later candidate answers, the first note is "answered by <Label> after <A> failed (<reason>) and <B> failed (<reason>)"; each reason is whitespace-flattened, loses its final period and is capped at 240 characters; `details.failures` carries `{provider,label,reason,status?}`. packages/coding-agent/src/web/search/index.ts:181
- [x] WEB-009 (P1) With several failures the result is `Error: All web search providers failed: <id>: <msg>; <id>: <msg>`; with one, `Error: <msg>`; `details = {response:{provider,sources:[]},error,failures}`. packages/coding-agent/src/web/search/index.ts:596
- [x] WEB-010 (P1) With no candidate run, the error is one of: "No web search backend is available on the active model's provider under --offline.", `No web search model matches selector "<s>".`, "No configured web search service is available, and providers.webKeyless is off. Configure a search credential or turn providers.webKeyless on.", "No web search model configured." (provider-pinned variants name the label). packages/coding-agent/src/web/search/index.ts:577
- [x] WEB-011 (P1) Failure message mapping: Anthropic 404 → "Anthropic web search returned 404 (model or endpoint not found)."; 401/403 → "<Label> authorization failed (<status>). Check API key or base URL." (Z.AI keeps its own message). packages/coding-agent/src/web/search/provider.ts:76
- [x] WEB-012 (P1) HTTP errors are first classified: a body matching `credits? (exhausted|exceeded)|quota|insufficient` → "<id>: credits exhausted"; 402 → "<id>: 402 credits exhausted"; 401 → "<id>: 401 unauthorized"; 403 → "<id>: 403 forbidden". packages/coding-agent/src/web/search/providers/utils.ts:166
- [x] WEB-013 (P1) Each provider call has a hard timeout of `providers.webSearchTimeoutSeconds` (default 60, capped at 300, non-positive → 60); a timeout is "<label> timed out." with status 504, another transport error "<label> failed: <msg>" with 503. packages/coding-agent/src/web/search/index.ts:397
- [x] WEB-014 (P1) `providers.webKeyless` (default true): when false, every candidate that would reach a third party without a user credential or endpoint is skipped, unless the CLI names the model with `--model`. packages/coding-agent/src/session/settings.ts:1696
- [x] WEB-015 (P1) A cancelled search aborts at once; it is never counted as a provider failure and no fallback runs. packages/coding-agent/src/web/search/index.ts:540
- [x] WEB-016 (P1) A response without answer, sources, citations, related questions or queries counts as failure "<Label> returned no renderable search content." (204). packages/coding-agent/src/web/search/index.ts:536
- [x] WEB-017 (P1) A grounded (chat-model) response with no sources and no citations is rejected: "<Label> returned no sources; <provider>/<model> may not support hosted web search." packages/coding-agent/src/web/search/index.ts:491
- [x] WEB-018 (P1) A grounded response with answer text gets the note "synthesized answer by <provider>/<model> hosted search, not a result list; check claims against the cited sources". packages/coding-agent/src/web/search/index.ts:528
- [x] WEB-019 (P1) When the result shortened any snippet, the full excerpts are saved once as a session artifact and the text ends `\n\nFull excerpts, no fetch needed:\n[i] <spill-url>:<from>-<to>:raw` per shortened source; nothing is added if saving fails or `local://` cannot resolve that directory; secrets are redacted before counting lines. packages/coding-agent/src/web/search/excerpts.ts:45
- [x] WEB-020 (P2) An engine that answered HTTP 429 is skipped by the chain for 5 minutes with the failure "skipped: rate-limited (429) within the last 5 minutes"; a CLI `--model` selector retries it anyway. packages/coding-agent/src/web/search/index.ts:446
- [x] WEB-021 (P2) `providers.webSearchProviderChoice` (default false) adds an optional `provider` argument: enum `auto` plus the search families of the configured `web` chain (engine id, `hosted`, or grounding id), schema fixed after first build; a named family only narrows the chain, and a family not in it errors "<Label> is not in the configured web search chain (modelRoles.web / retry.fallbackChains.web). Omit the provider argument to use the configured chain." packages/coding-agent/src/web/search/index.ts:694
- [x] WEB-022 (P2) `--offline` allows only hosted search of chat models on the session model's provider. packages/coding-agent/src/web/search/index.ts:108
- [ ] WEB-023 (P2) Token usage a provider reports is journaled to the session as `web-search` usage at catalog price (also for responses later rejected); total tokens larger than input+output are kept. packages/coding-agent/src/web/search/index.ts:261
- [x] WEB-024 (P2) X-only queries (`from:handle` or all `site:` on X hosts) that are not pinned try xAI candidates first, adding the xAI chain if the role has none; `modelProviderOrder` ranks `xai` against `xai-oauth`. packages/coding-agent/src/web/search/index.ts:308
- [x] WEB-025 (P2) Unpinned queries whose every `site:` host is `news.ycombinator.com` try `web/hackernews` first. packages/coding-agent/src/web/search/index.ts:391
- [ ] WEB-026 (P2) `omp q` (aliases `web-search`) searches once: positional query words joined, `--model <selector>`, `--recency day|week|month|year`, `-l/--limit`, `--compact`; a non-numeric limit prints "Error: --limit must be a number". packages/coding-agent/src/commands/web-search.ts:1
- [x] WEB-027 (P3) Snippet passages (Spotlight experiment only, agent's own call): snippets over 240 chars show up to 2 best passages (≤236 chars each, `…` marks), ranked by the judge or by rarer-query-word weight; plain result over the short size or over 64,000 ranked chars is left alone. packages/coding-agent/src/web/search/passages.ts:150

### web_search query directives

- [x] WEB-028 (P1) The query is tokenized on Unicode whitespace; straight and curly quotes make phrases; `name:"a b"` keeps the quoted value; leading `(` and unbalanced trailing `)` are separate, ignored tokens. packages/coding-agent/src/web/search/query.ts:163
- [x] WEB-029 (P1) Directives: `site|domain|host`, `inurl|url`, `intitle|title`, `intext|inbody|inanchor`, `filetype|ext`, `before|until`, `after|since`, `lang|language`, `allintitle|allinurl|allintext` (apply to all following terms); a leading `-` or preceding `NOT`/`!` negates; `OR`/`|`/`||` groups adjacent terms; `AND`/`&&` ignored; `+term` is verbatim. packages/coding-agent/src/web/search/query.ts:351
- [x] WEB-030 (P1) `name:` followed by a space takes the next token only if it fits (a hostname for `site:`, a date for before/after), else `name:` stays a plain term. packages/coding-agent/src/web/search/query.ts:450
- [x] WEB-031 (P1) After every provider the results are post-filtered: `site`, `-site`, `inurl`, `-inurl`, `-intitle`, `-filetype` are enforced even if nothing is left; `intitle`, `filetype`, date bounds are relaxed when they would empty the list, with note "no results matched `<directive>`; the constraint was relaxed"; undated sources pass date bounds (`after` inclusive, `before` exclusive). packages/coding-agent/src/web/search/query.ts:879
- [x] WEB-032 (P2) Dates accept `YYYY[-/.MM[-DD]]` and `MM/DD/YYYY` (swapped to day/month when month > 12), years 1000–9999; an unparsable value leaves the token as text. packages/coding-agent/src/web/search/query.ts:257
- [x] WEB-033 (P2) `site:` values are lowercased, lose scheme, leading `*.` and trailing `/.`; matching is host or subdomain, plus case-insensitive path prefix when the value has a path. packages/coding-agent/src/web/search/query.ts:272
- [x] WEB-034 (P2) When an engine's results are all outside the scope, the next one is tried; if all miss, the result is not an error: "No results from <labels> matched `<scope>`." (failure reason "no results inside `<scope>`"). packages/coding-agent/src/web/search/index.ts:560
- [x] WEB-035 (P2) When off-scope sources were removed from a response that has an answer, note "removed N source(s) outside `<scope>`; the answer text is unfiltered and may draw on them". packages/coding-agent/src/web/search/index.ts:517
- [x] WEB-036 (P2) Each engine gets a query rebuilt with only the operators it understands; if the rebuild is empty, constraint values (sites, intitle, inurl, intext, filetypes) are used as keywords, else the raw query. packages/coding-agent/src/web/search/query.ts:621
- [x] WEB-037 (P2) Scraped engines get the raw query when it has no directives; otherwise path-scoped `site:` and `inurl:` are demoted to plain terms. packages/coding-agent/src/web/search/query.ts:683

### Search engines with API keys

- [x] WEB-038 (P1) Parallel (`web/parallel`, first default): with `PARALLEL_API_KEY`/stored key, POST `https://api.parallel.ai/v1/search` with header `x-api-key`, 10 results by default, max 40, excerpts capped at 100,000 chars total and joined with blank lines; errors "Parallel API error (<status>): <detail>". packages/coding-agent/src/web/search/providers/parallel.ts:300
- [x] WEB-039 (P1) Parallel without key uses the public MCP `https://mcp.parallel.ai/mcp`, tool `web_search {objective, search_queries}`, reading `structuredContent` or the first JSON text block; 429 → "parallel: MCP rate limit reached (429); configure a Parallel API key for higher limits". packages/coding-agent/src/web/search/providers/parallel.ts:140
- [x] WEB-040 (P1) A stored but unresolvable key never falls back to an anonymous tier: "<Provider> credentials could not be resolved. Check your configured API key or credential helper." (Parallel, Exa, Firecrawl, Keenable). packages/coding-agent/src/web/search/providers/parallel.ts:278
- [x] WEB-041 (P1) Exa (`web/exa`, off with `exa.enabled=false`): with key, POST `https://api.exa.ai/search` (`x-api-key`); `exa.searchMode` `lite` (default: `type:lite`, highlights ≤500 chars) or `full` (`type:auto`, per-result summary, answer = first 3 summaries as `**title**: summary`); 10 results; `site:` → include/exclude domains, dates → published date bounds. packages/coding-agent/src/web/search/providers/exa.ts:240
- [x] WEB-042 (P1) Exa without key calls MCP `https://mcp.exa.ai/mcp?tools=web_search_exa` with header `x-exa-source: oh-my-pi`, constraints re-added as operators; parses JSON or `Title:/URL:/Highlights:` text sections; 429 → "exa: MCP rate limit reached (429); configure an Exa API key for higher limits". packages/coding-agent/src/web/search/providers/exa.ts:306
- [x] WEB-043 (P2) Parallel without key but with a Stencil credential first posts to Stencil Cloud `/v1/search`; 400/413/422 throw, other refusals pause that route (6 h for access, 10 min for limits, `retry-after`) and fall back to the public MCP, unless keyless is off ("Stencil Cloud did not run this search, and providers.webKeyless is off, so Parallel's public MCP may not."). packages/coding-agent/src/web/search/providers/parallel.ts:218
- [x] WEB-044 (P2) Exa requests are spaced by `exa.searchDelayMs` (default 1000, 0 disables), process-wide, abortable while waiting. packages/coding-agent/src/web/search/providers/exa.ts:30
- [x] WEB-045 (P2) Firecrawl (`web/firecrawl`): POST `<base>/search` `{query,limit,sources:[{type:"web"}],tbs?}` with bearer key or keyless; 10 results, max 100; recency → `qdr:d|w|m|y`, before/after → `cdr:1,cd_min:MM/DD/YYYY,cd_max:…`; custom base URL counts as configured. packages/coding-agent/src/web/search/providers/firecrawl.ts:60
- [x] WEB-046 (P2) Brave: GET `api.search.brave.com/res/v1/web/search` with `X-Subscription-Token`, 10 (max 20), `extra_snippets=true`, `text_decorations=false`, `safesearch=moderate`, `freshness` `pd|pw|pm|py` or `<from>to<to>`; query >500 chars → "Brave search queries cannot exceed 500 characters"; HTML stripped, snippets deduplicated and joined to ≤8000. packages/coding-agent/src/web/search/providers/brave.ts:17
- [x] WEB-047 (P2) Tavily: POST `api.tavily.com/search` bearer, `search_depth:basic`, `include_answer:advanced`, 5 (max 20), domains and start/end date or `time_range`; an empty time-filtered response is retried once without time filters. packages/coding-agent/src/web/search/providers/tavily.ts:60
- [x] WEB-048 (P2) Jina: GET `https://s.jina.ai/<query>?count=` bearer, headers `X-Respond-With: no-content`, `X-Retain-Images: none`, `X-Site` for a single `site:`; 5 (max 20); accepts array or `{data}` envelope. packages/coding-agent/src/web/search/providers/jina.ts:55
- [x] WEB-049 (P2) Kagi: POST `https://kagi.com/api/v1/search` `{query,workflow:"search",limit,filters.after}`, 10 (max 40); video/news/infobox hits prefixed `[Video]`/`[News]`/`[Info]`, adjacent and related questions, direct answer; errors "Kagi API error (<status>): <detail>"; no key → "…Set KAGI_API_KEY or login with 'omp /login kagi'." packages/coding-agent/src/web/kagi.ts:1
- [x] WEB-050 (P2) Perplexity auth order: `PERPLEXITY_COOKIES`, OAuth session, API key (`PERPLEXITY_API_KEY`), else anonymous ask (only when selected explicitly; counted keyless). packages/coding-agent/src/web/search/providers/perplexity-auth.ts:40
- [x] WEB-051 (P2) Perplexity API key path: chat completions at `api.perplexity.ai`, model `PI_PERPLEXITY_API_MODEL` or `sonar-pro`, `max_tokens` 8192, `temperature` 0.2, 20 search results, `search_mode:web`, recency/domain/date filters; `PI_PERPLEXITY_RESPONSES=1` uses the `/v1` responses API. packages/coding-agent/src/web/search/providers/perplexity.ts:940
- [x] WEB-052 (P2) Perplexity OAuth/cookie/anonymous path: SSE POST `https://www.perplexity.ai/rest/sse/perplexity_ask` with app headers (API version 2.18, iOS user agent; Chrome UA when anonymous), model `PI_PERPLEXITY_MODEL` or `experimental`, events merged into answer and sources; stream errors "Perplexity ask stream error: <msg>". packages/coding-agent/src/web/search/providers/perplexity.ts:636
- [x] WEB-053 (P2) Z.AI: streamable-HTTP MCP `api.z.ai/api/mcp/web_search_prime/mcp` (protocol 2025-03-26, initialize then `web_search_prime`), 10 results, tries alternative argument shapes on failure; key `ZAI_API_KEY` or `/login zai`. packages/coding-agent/src/web/search/providers/zai.ts:80
- [x] WEB-054 (P2) DeepSeek: POST `api.deepseek.com/v1/tools/search`, 10 (max 50), query limit 128 chars, 2 MiB response cap; key `DEEPSEEK_API_KEY`. packages/coding-agent/src/web/search/providers/deepseek.ts:26
- [x] WEB-055 (P2) Kimi: POST `<region>/search` (`api.kimi.ai/coding/v1` or `api.kimi.com/coding/v1`) with `kimi-code`/`kimi-code-global` credential or `MOONSHOT_SEARCH_API_KEY`/`KIMI_SEARCH_API_KEY`, base override `MOONSHOT_SEARCH_BASE_URL`/`KIMI_SEARCH_BASE_URL`; `MOONSHOT_API_KEY` is not accepted; 10 (max 20), 30 s. packages/coding-agent/src/web/search/providers/kimi.ts:80
- [x] WEB-056 (P2) Synthetic: POST `api.synthetic.new/v2/search`; `SYNTHETIC_API_KEY` or `/login synthetic`. packages/coding-agent/src/web/search/providers/synthetic.ts:30
- [x] WEB-057 (P2) Ollama: POST `https://ollama.com/api/web_search` with `ollama-cloud` credential (`OLLAMA_CLOUD_API_KEY`), 5 (max 10), 2 MiB cap. packages/coding-agent/src/web/search/providers/ollama.ts:40
- [x] WEB-058 (P2) TinyFish: GET `https://api.search.tinyfish.ai` (`X-API-Key`), `recency_minutes`, include/exclude domains, pages up to 10 until 10 (max 20) results; key `TINYFISH_API_KEY`. packages/coding-agent/src/web/search/providers/tinyfish.ts:55
- [x] WEB-059 (P2) Keenable: POST `api.keenable.ai/v1/search` (`X-API-Key`), or when explicitly selected without key `/v1/search/public` with `X-Keenable-Title: oh-my-pi`; 10 (max 50), `site`, `published_after/before`. packages/coding-agent/src/web/search/providers/keenable.ts:90
- [x] WEB-060 (P2) Sofya: POST `https://sofya.co/v1/search` bearer `SOFYA_API_KEY`, 10 (max 20), up to 10 include/exclude domains, freshness window. packages/coding-agent/src/web/search/providers/sofya.ts:80
- [x] WEB-061 (P2) SearXNG: GET `<searxng.endpoint>?q&format=json` with `categories`, `engines`, `language`, `safesearch` (must be 0/1/2), `time_range`; bearer `searxng.token` or Basic user/password (no `:` or control chars in username); 10 (max 20); env fallbacks `SEARXNG_*`; available only with an endpoint. packages/coding-agent/src/web/search/providers/searxng.ts:320

### Keyless scraped engines

- [x] WEB-062 (P1) DuckDuckGo: POST form to `https://html.duckduckgo.com/html/` (`q`, `kl` from `lang:` else `us-en`, `df` d|w|m|y), unwraps `uddg=` links, drops `y.js` ads, follows the continuation form until 10 (max 20) results; challenge page → 429 "DuckDuckGo blocked the request with a bot-detection challenge. …". packages/coding-agent/src/web/search/providers/duckduckgo.ts:295
- [x] WEB-063 (P1) Startpage: loads the home page for hidden form fields, then searches `/sp/search` with `with_date` for recency; 10 (max 20); bot walls and non-2xx are errors. packages/coding-agent/src/web/search/providers/startpage.ts:125
- [x] WEB-064 (P1) Scraped requests send Chrome-like navigation headers with cookies kept per session, `Referer`, and fall back to a real headless browser render when the engine serves a JS or challenge page. packages/coding-agent/src/web/search/providers/browser-page.ts:40
- [x] WEB-065 (P2) Ecosia: GET `ecosia.org/search?q=`, 10 (max 20), browser render wait 10 s; "Ecosia search timed out." (504) / "Ecosia search failed: <msg>" (503). packages/coding-agent/src/web/search/providers/ecosia.ts:100
- [x] WEB-066 (P2) Google: GET `google.com/search` with `num`, `hl=en`, `gl=us`, `udm=14`, `pws=0`, `tbs` for recency, warmed from the home page; 10 (max 20); consent/challenge pages are errors. packages/coding-agent/src/web/search/providers/google.ts:90
- [ ] WEB-067 (P2) Mojeek: `mojeek.de/search` with `t`, `since`, dark/en params; 10 (max 20); solves its captcha in the browser within 45 s. packages/coding-agent/src/web/search/providers/mojeek.ts:100
- [x] WEB-068 (P2) Public Web (`web/public`, keyless, never auto-available; runs when listed): queries startpage, google, duckduckgo, ecosia, mojeek in parallel, returns at 5 s if any answered else at first answer, hard 30 s; merges by host(without www)+path+query, orders by number of engines then best rank; 15 (max 30); all failed → "All public engines failed: …". packages/coding-agent/src/web/search/providers/public.ts:80
- [x] WEB-069 (P2) Hacker News: `hn.algolia.com/api/v1/search` for stories and (with keywords) comments, OR terms as `optionalWords`, date numeric filters; 10 (max 30), stories get at least half; story snippet "N points, N comments, by X — url — text", comment title "Comment by X on: <story>", links to `news.ycombinator.com/item?id=`. packages/coding-agent/src/web/search/providers/hackernews.ts:150

### Hosted (model-grounded) search

- [x] WEB-070 (P1) The search system prompt `prompts/system/web-search.md` is sent to every grounded backend. packages/coding-agent/src/web/search/index.ts:469
- [x] WEB-071 (P1) Anthropic: non-streaming Messages with tool `web_search_20250305` (`allowed_domains` or `blocked_domains`), `max_tokens` 4096, system blocks; extracts text answer, sources, citations, search queries; refusal or all-tool-errors → "Anthropic web search failed: <codes>."; key order stored/OAuth, `ANTHROPIC_SEARCH_API_KEY` override (with its search base URL). packages/coding-agent/src/web/search/providers/anthropic.ts:230
- [x] WEB-072 (P1) OpenAI Codex: streaming responses with tool `web_search` (`search_context_size` high, forced `tool_choice`), `include: web_search_call.action.sources`, model's thinking as reasoning effort; image-only answers → "Codex returned image-only response"; official OAuth tokens are never sent to a custom base URL ("Refusing to send official Codex OAuth credentials to custom endpoint …"). packages/coding-agent/src/web/search/providers/codex.ts:366
- [x] WEB-073 (P1) Gemini: interactions API with `google_search`, streamed, for Google API keys and Google OAuth; 3 retries from 1 s with a 5 min rate-limit budget; "Gemini stream ended before the interaction completed", "Gemini API returned an empty grounded response". packages/coding-agent/src/web/search/providers/gemini.ts:520
- [x] WEB-074 (P2) Anthropic server-side fallback: where the model supports it, sends `fallbacks:"default"` with beta `server-side-fallback-2026-07-01`; usage sums all iterations. packages/coding-agent/src/web/search/providers/anthropic.ts:261
- [x] WEB-075 (P2) xAI: Responses API with `web_search` and `x_search` chosen per query (X-only drops web_search, non-X `site:` drops x_search), domain filters ≤5, X handles ≤20 (allow wins), dates for x_search, reasoning effort low, max 2 turns, `tool_choice:required`, 10 (max 30) sources; official OAuth tokens never go to a custom `XAI_BASE_URL`. packages/coding-agent/src/web/search/providers/xai.ts:196
- [x] WEB-076 (P2) OpenAI API: Responses with `web_search` and `filters.allowed_domains`, API-key only ("OpenAI API web search requires API-key credentials; OAuth credentials for \"<p>\" are not supported."), "OpenAI web search returned no answer or sources"; 10 (max 100). packages/coding-agent/src/web/search/providers/openai.ts:40
- [x] WEB-077 (P2) OpenRouter: chat completion with plugin `{id:"web",max_results}` (default 5), cache headers removed, citations from annotations; "OpenRouter web search returned no answer or citations". packages/coding-agent/src/web/search/providers/openrouter.ts:175
- [ ] WEB-078 (P2) An extension that registers web search for its provider replaces the built-in grounding request for that provider's models. packages/coding-agent/src/web/search/index.ts:455

### read on URLs

- [x] WEB-079 (P1) `read` treats a path starting `http:/`, `https:/` (one or two slashes) or `www.` as a URL; a collapsed scheme is repaired and a missing scheme gets `https://`; a bare `host:port` without a trailing slash is not read as a line selector. packages/coding-agent/src/tools/details/read.ts:76
- [x] WEB-080 (P1) `fetch.enabled` (default true) gates URL reads; disabled, searching a URL errors "URL reads are disabled by settings." packages/coding-agent/src/tools/settings.ts:1182
- [x] WEB-081 (P1) Rendered output is `URL: <final>\nContent-Type: <mime>\nMethod: <method>\nNotes: a; b\n\n---\n\n<content>`; `:raw` returns the body alone unless the read failed or is empty. packages/coding-agent/src/tools/fetch.ts:640
- [x] WEB-082 (P1) URL selectors: `:raw`, `:N`, `:N-M`, comma ranges, tail `:-N`, `:raw` combined with ranges; two range groups → "URL selector has multiple range groups; combine them with commas (e.g. `:5-10,20-30`)."; bad token → "Invalid URL line selector: <t>". packages/coding-agent/src/tools/fetch.ts:159
- [x] WEB-083 (P1) Request timeout is 30 s clamped by the `fetch` tool limits and `tools.maxTimeout`. packages/coding-agent/src/tools/fetch.ts:620
- [x] WEB-084 (P1) The inline result is head-truncated to 300 lines and the default byte limit; the whole output is saved as an artifact and the truncation notice names it; a first line over the limit shows its byte prefix. packages/coding-agent/src/tools/fetch.ts:755
- [x] WEB-085 (P1) Bodies are capped at 50 MiB; beyond it note "Response body exceeded <size> and was cut mid-stream; content is incomplete". packages/coding-agent/src/tools/fetch.ts:630
- [x] WEB-086 (P1) Methods `failed` and `blocked` (2xx challenge) have empty content and notes explaining; HTTP 204 gives method `no-content` with note "HTTP 204 No Content". packages/coding-agent/src/tools/fetch.ts:500
- [x] WEB-087 (P1) HTML is converted by the local reader to Markdown; 3+ consecutive blank lines are collapsed except inside fences, `<pre>` and indented code. packages/coding-agent/src/web/scrapers/utils.ts:1
- [x] WEB-088 (P1) `image/png|jpeg|gif|webp` (by MIME, or extension on generic MIME) is inlined: source ≤20 MiB, resized to ≤300 KiB ("Fetched image content (<mime>)." plus dimension note); else methods `image-too-large`, `image-invalid` or a text notice. packages/coding-agent/src/tools/fetch.ts:545
- [x] WEB-089 (P1) PDF, DOCX, PPTX, XLSX, EPUB (by MIME, extension or `%PDF-`) are converted to text, method `markit`, note "Converted with markit"; under 50 chars → "markit conversion produced no usable output" and binary handling. packages/coding-agent/src/tools/fetch.ts:590
- [ ] WEB-090 (P2) `.ipynb` renders as editable notebook text (UTF-8 or UTF-16LE), SQLite files as a table list (≤500), archives as a root listing (≤500); other binaries give `[Binary content: <mime>, <size>; <last failure>] <url>`. packages/coding-agent/src/tools/fetch.ts:440
- [x] WEB-091 (P2) `<archive-url>:<member>` reads an archive member or directory ("(empty archive directory)"); missing member errors `<url> has no member "<m>".` packages/coding-agent/src/tools/fetch.ts:676
- [x] WEB-092 (P2) `<url>?q=<jq filter>` (value starting like a jq program) removes `q`, fetches, and applies the filter when the response is JSON, note "Applied jq filter <q> to <url>". packages/coding-agent/src/tools/fetch.ts:650
- [ ] WEB-093 (P2) Audio and video responses are only downloaded when the model takes that media kind; otherwise the body is skipped and a binary notice returned. packages/coding-agent/src/tools/fetch.ts:250
- [x] WEB-094 (P2) Content with a NUL or >1% replacement chars (3+) in the first 4096 is treated as binary. packages/coding-agent/src/tools/fetch.ts:270
- [x] WEB-095 (P2) Searching (`grep`) a URL fetches it into `<artifacts>/url-search` (or temp) and searches that; failures say "Cannot search <redacted url>: <notes>". packages/coding-agent/src/tools/fetch.ts:716
- [x] WEB-096 (P2) `omp read <url>` prints the same result from the CLI. packages/coding-agent/src/commands/read.ts:1

### Reader ladder

- [x] WEB-097 (P1) Page fetches try user agents `curl/8.0`, `Mozilla/5.0 (compatible; TextBot/1.0)`, then current stable Chrome (131 plus one major per 4 weeks), rotating on 403/429/503/999 and bot walls; browser-like agents send `Sec-Fetch-*` and `Upgrade-Insecure-Requests`. crates/web/src/reader.rs:44
- [x] WEB-098 (P1) Transport errors are retried up to 3 attempts; then "Failed to fetch URL" plus "Cause: <error>"; HTTP failures "Failed to fetch URL (HTTP <n>)", walls "Blocked by bot protection (<name>[, HTTP <n>])". crates/web/src/reader.rs:1268
- [x] WEB-099 (P1) Redirects ≤10; HTTPS→HTTP refused; credentials in URLs refused; cross-origin redirect drops authorization/cookie/referer and refuses to forward a body or non-GET; 303 and 301/302-on-POST become GET; cookies are kept in a session jar. packages/coding-agent/src/web/http-session.ts:150
- [x] WEB-100 (P1) One retry on 429 waits `retry-after` (≤10 s, default 1 s); probe requests retry 408/429/5xx after ≤2 s. packages/coding-agent/src/web/http-session.ts:90
- [x] WEB-101 (P1) Probe order for a readable HTML page: page Markdown alternate, `Accept: text/markdown` negotiation, preferred remote reader, local rendering; notes "Used markdown alternate: <href>", "Content negotiation returned <type>", "Read through <kind> (preferred reader)". crates/web/src/reader.rs:927
- [x] WEB-102 (P1) Local Markdown gets front matter `title, description, author, published, canonical` (YAML-quoted where needed). crates/web/src/reader.rs:1327
- [x] WEB-103 (P1) JSON is pretty-printed with 2 spaces keeping key order; RSS/Atom become Markdown with 10 items (method `feed`); Markdown drops leading comments, Markdoc tags and wrapper tags outside code. crates/web/src/strategy.rs:71
- [x] WEB-104 (P1) An empty rendering then tries feed alternates (≤2), llms.txt candidates and the first linked document ("Used feed alternate: …", "Used llms.txt fallback: …"). crates/web/src/reader.rs:950
- [x] WEB-105 (P1) Wall detection: `cf-mitigated: challenge`, `_cf_chl_opt`, DataDome, PerimeterX, "blocked by network security", browser-check titles, js_challenge inputs, short block-phrase pages, and redirect to a login path ("login wall"). crates/web/src/wall.rs:86
- [x] WEB-106 (P1) JS shells are flagged ("Page appears to require JavaScript or is mostly navigation"); embedded page data is read instead when present ("Read from data embedded in the page"), else the Open Graph summary. crates/web/src/reader.rs:1081
- [x] WEB-107 (P1) With the browser enabled, walls, refusals (incl. 401), transport failure and JS shells are loaded in a headless browser ("Rendered in a headless browser" / "The headless browser failed: <e>" / "…was also stopped by <name>" / "…got HTTP <n>"). crates/web/src/reader.rs:1141
- [x] WEB-108 (P1) `providers.fetch` (`auto|local|parallel|firecrawl|jina`, default `auto`): remote readers in order parallel (with key), firecrawl (with key), jina (with key, or keyless if `providers.webKeyless`); the named one moves first and is preferred before local rendering; `local`/`auto` use them only after failure, only for 2xx walls or empty pages, never for refusals. packages/coding-agent/src/tools/fetch.ts:330
- [x] WEB-109 (P2) llms.txt: homepage tries `/.well-known/llms.txt`, `/llms.txt`, `/llms.md`; other pages only their own directory's `llms.txt`/`llms.md`; soft-404, HTML or ≤100-char answers are rejected. crates/web/src/strategy.rs:429
- [x] WEB-110 (P2) Meta/`Refresh` redirects are followed ≤5 hops, delay ≤10 s same host and 0 s across hosts, notes "Followed refresh from A to B" / "Redirected from A to B". crates/web/src/reader.rs:876
- [x] WEB-111 (P2) Jina: GET `https://r.jina.ai/<url>` (`Accept: text/markdown`, `X-No-Cache`), needs "Markdown Content:", rejects "Warning: Target URL returned error", ≤2 MiB. crates/web/src/remote.rs:150
- [x] WEB-112 (P2) Firecrawl: POST `/scrape {url, formats:["markdown"]}` with bearer; base `FIRECRAWL_BASE_URL`/`FIRECRAWL_API_URL` (http/https, no credentials, `/v2` appended unless `/v1|/v2`). packages/coding-agent/src/web/firecrawl.ts:1
- [x] WEB-113 (P2) Parallel: POST `/v1/extract {urls, objective, advanced_settings}` with `x-api-key`; answers under 100 chars or block pages are rejected from all remote readers; "No remote reader returned the page". crates/web/src/remote.rs:180
- [x] WEB-114 (P2) Charset comes from the header, else `<meta charset>` in the first 2048 bytes of HTML; unknown labels fall back to UTF-8. packages/coding-agent/src/web/response-body.ts:1

### Site handlers (not for `:raw`)

- [x] WEB-115 (P1) A handler that owns a URL reads it through the site's API; any failed lookup declines and the page is read normally. crates/web/src/sites/mod.rs:1
- [x] WEB-116 (P1) GitHub: repo pages, files, commits, issues, pull requests, workflow runs as Markdown; `GITHUB_TOKEN`/`GH_TOKEN` used when set. crates/web/src/sites/github.rs:1
- [x] WEB-117 (P1) Stack Exchange: question plus answers (two API requests). crates/web/src/sites/stackoverflow.rs:1
- [x] WEB-118 (P1) Wikipedia: REST summary then sections from mobile-html. crates/web/src/sites/wikipedia.rs:1
- [x] WEB-119 (P1) MDN: page rendered from `index.json`. crates/web/src/sites/mdn.rs:1
- [x] WEB-120 (P1) Hacker News: item with comment tree (Algolia); front/newest/best listings (Firebase ids plus one Algolia batch). crates/web/src/sites/hackernews.rs:1
- [x] WEB-121 (P1) Reddit: threads and listings with Redlib and Arctic Shift fallbacks. crates/web/src/sites/reddit.rs:1
- [x] WEB-122 (P1) arXiv `/abs/<id>`: Atom API metadata; `/pdf/` is left to the PDF path. crates/web/src/sites/arxiv.rs:1
- [x] WEB-123 (P1) npm: latest manifest plus last-week downloads. crates/web/src/sites/npm.rs:1
- [x] WEB-124 (P1) PyPI: JSON metadata plus weekly downloads. crates/web/src/sites/pypi.rs:1
- [x] WEB-125 (P1) crates.io: metadata, versions, README from docs.rs. crates/web/src/sites/crates_io.rs:1
- [x] WEB-126 (P1) docs.rs: rustdoc pages rendered from the crate's compressed rustdoc JSON archive. crates/web/src/sites/docs_rs.rs:1
- [x] WEB-127 (P1) YouTube: Parallel excerpts when `providers.fetch=parallel`, else player metadata and English captions. crates/web/src/sites/youtube.rs:1
- [x] WEB-128 (P2) GitHub Gists: metadata and every file. crates/web/src/sites/github_gist.rs:1
- [x] WEB-129 (P2) GitLab: project pages, files, directories, issues, merge requests; gitlab.com uses the resolved GitLab token. crates/web/src/sites/gitlab.rs:1
- [ ] WEB-130 (P2) X/Twitter (post, profile `posts|replies|media`, search, hashtag, user search) read through Grok `x_search` with the xAI chain's credential (never official OAuth to a custom endpoint; `--offline` only the session provider); app routes are not handles; prompt `x-read.md`. packages/coding-agent/src/web/x.ts:80
- [x] WEB-131 (P2) Bluesky: profile stats, or post with parent and replies. crates/web/src/sites/bluesky.rs:1
- [x] WEB-132 (P2) Mastodon statuses and profiles after probing the instance. crates/web/src/sites/mastodon.rs:1
- [x] WEB-133 (P2) Lemmy post/comment with full tree; non-Lemmy hosts decline. crates/web/src/sites/lemmy.rs:1
- [x] WEB-134 (P2) Lobsters: story with comments, and listings. crates/web/src/sites/lobsters.rs:1
- [x] WEB-135 (P2) Discourse topics and posts, raw Markdown where exposed. crates/web/src/sites/discourse.rs:1
- [x] WEB-136 (P2) dev.to tag listings, profiles, article Markdown. crates/web/src/sites/devto.rs:1
- [x] WEB-137 (P2) Read the Docs: main content, preferring the source behind the Edit link. crates/web/src/sites/readthedocs.rs:1
- [x] WEB-138 (P2) pkg.go.dev: module version from proxy, then synopsis, docs, index, imports. crates/web/src/sites/go_pkg.rs:1
- [x] WEB-139 (P2) Hugging Face repo cards and user profiles. crates/web/src/sites/huggingface.rs:1
- [x] WEB-140 (P2) Ollama library models: tags index plus model-page metadata. crates/web/src/sites/ollama.rs:1
- [x] WEB-141 (P2) Docker Hub: repo stats and recent tags. crates/web/src/sites/dockerhub.rs:1
- [x] WEB-142 (P2) Homebrew formula and cask: version, installs, dependencies, caveats. crates/web/src/sites/brew.rs:1
- [x] WEB-143 (P2) AUR: metadata, dependencies, install instructions. crates/web/src/sites/aur.rs:1
- [x] WEB-144 (P2) Hex.pm: metadata, downloads, latest requirements. crates/web/src/sites/hex.rs:1
- [x] WEB-145 (P2) RubyGems: metadata, downloads, dependencies. crates/web/src/sites/rubygems.rs:1
- [x] WEB-146 (P2) NuGet: registration entry (requested or latest) and total downloads. crates/web/src/sites/nuget.rs:1
- [x] WEB-147 (P2) Packagist: metadata and latest stable version. crates/web/src/sites/packagist.rs:1
- [x] WEB-148 (P2) Maven Central / mvnrepository: artifact metadata and dependency snippets. crates/web/src/sites/maven.rs:1
- [x] WEB-149 (P2) Terraform Registry modules, provider overviews and doc pages. crates/web/src/sites/terraform.rs:1
- [x] WEB-150 (P2) VS Code Marketplace `items?itemName=` metadata. crates/web/src/sites/vscode_marketplace.rs:1
- [x] WEB-151 (P2) Semantic Scholar paper pages via Graph API. crates/web/src/sites/semantic_scholar.rs:1
- [x] WEB-152 (P2) doi.org: CrossRef metadata with JATS abstract as Markdown. crates/web/src/sites/crossref.rs:1
- [x] WEB-153 (P2) PubMed: metadata, abstract, MeSH terms. crates/web/src/sites/pubmed.rs:1
- [x] WEB-154 (P2) NVD CVE pages: scores, weaknesses, CPEs, references. crates/web/src/sites/nvd.rs:1
- [x] WEB-155 (P2) OSV vulnerability pages: full record. crates/web/src/sites/osv.rs:1
- [x] WEB-156 (P2) RFC Editor / datatracker / tools.ietf: RFC metadata and text. crates/web/src/sites/rfc.rs:1
- [x] WEB-157 (P2) cheat.sh and cht.sh topic as a fenced block. crates/web/src/sites/cheatsh.rs:1
- [x] WEB-158 (P2) tldr pages, trying common, linux, osx. crates/web/src/sites/tldr.rs:1
- [x] WEB-159 (P3) Artifact Hub package metadata. crates/web/src/sites/artifacthub.rs:1
- [x] WEB-160 (P3) bioRxiv/medRxiv preprint metadata and abstract. crates/web/src/sites/biorxiv.rs:1
- [x] WEB-161 (P3) IACR ePrint metadata and abstract; `.pdf` left to the PDF path. crates/web/src/sites/iacr.rs:1
- [x] WEB-162 (P3) Chocolatey package metadata (JSON or Atom). crates/web/src/sites/chocolatey.rs:1
- [x] WEB-163 (P3) choosealicense.com license front matter and text. crates/web/src/sites/choosealicense.rs:1
- [x] WEB-164 (P3) CISA KEV entry for a CVE in the URL. crates/web/src/sites/cisa_kev.rs:1
- [x] WEB-165 (P3) Clojars artifact metadata. crates/web/src/sites/clojars.rs:1
- [x] WEB-166 (P3) CoinGecko coin price and market data. crates/web/src/sites/coingecko.rs:1
- [x] WEB-167 (P3) Discogs release/master tracklist and credits. crates/web/src/sites/discogs.rs:1
- [x] WEB-168 (P3) F-Droid localized package metadata. crates/web/src/sites/fdroid.rs:1
- [x] WEB-169 (P3) Firefox Add-ons metadata and permissions. crates/web/src/sites/firefox_addons.rs:1
- [x] WEB-170 (P3) Flathub app metadata, permissions, releases. crates/web/src/sites/flathub.rs:1
- [x] WEB-171 (P3) Hackage latest version and `.cabal` metadata. crates/web/src/sites/hackage.rs:1
- [x] WEB-172 (P3) JetBrains Marketplace plugin and newest update. crates/web/src/sites/jetbrains_marketplace.rs:1
- [x] WEB-173 (P3) MetaCPAN module and release metadata. crates/web/src/sites/metacpan.rs:1
- [x] WEB-174 (P3) MusicBrainz artists, releases, recordings. crates/web/src/sites/musicbrainz.rs:1
- [x] WEB-175 (P3) Open VSX metadata and README. crates/web/src/sites/open_vsx.rs:1
- [x] WEB-176 (P3) OpenCorporates company record. crates/web/src/sites/opencorporates.rs:1
- [x] WEB-177 (P3) Open Library work, edition, ISBN with up to 5 authors. crates/web/src/sites/openlibrary.rs:1
- [x] WEB-178 (P3) ORCID person record with up to 50 works. crates/web/src/sites/orcid.rs:1
- [x] WEB-179 (P3) pub.dev metadata and README; subpages generic. crates/web/src/sites/pub_dev.rs:1
- [x] WEB-180 (P3) RAWG game metadata. crates/web/src/sites/rawg.rs:1
- [x] WEB-181 (P3) Repology packaging status. crates/web/src/sites/repology.rs:1
- [x] WEB-182 (P3) searchcode snippet and search pages. crates/web/src/sites/searchcode.rs:1
- [x] WEB-183 (P3) SEC EDGAR company submissions profile. crates/web/src/sites/sec_edgar.rs:1
- [x] WEB-184 (P3) Snapcraft snap, publisher, channel map. crates/web/src/sites/snapcraft.rs:1
- [x] WEB-185 (P3) Sourcegraph search, repo metadata, file contents. crates/web/src/sites/sourcegraph.rs:1
- [x] WEB-186 (P3) SPDX license metadata and text. crates/web/src/sites/spdx.rs:1
- [x] WEB-187 (P3) Spotify oEmbed plus Open Graph. crates/web/src/sites/spotify.rs:1
- [x] WEB-188 (P3) Vimeo oEmbed and progressive qualities. crates/web/src/sites/vimeo.rs:1
- [x] WEB-189 (P3) W3C TR spec metadata, latest version, editors. crates/web/src/sites/w3c.rs:1
- [x] WEB-190 (P3) Wikidata entity labels, claims, sitelinks. crates/web/src/sites/wikidata.rs:1

### HTML to Markdown writer and selection

- [x] WEB-191 (P1) Reader selection keeps the article: page landmarks, navigation, teasers, rails, feedback prompts and promos are dropped; `<details>` with prose and collapsed accordion/tab panels are revealed, link-menu `<details>` removed; `hidden: reachable` is what `read` uses. crates/web/src/select/pipeline.rs:1
- [x] WEB-192 (P1) Markdown is CommonMark with GFM tables and strikethrough; metacharacters are escaped, whitespace collapsed, links resolved against the base URL. crates/web/src/write/markdown.rs:1
- [x] WEB-193 (P1) Code blocks: language from classes/toolbar, fences longer than inner backticks, line-number gutters, copy buttons and spacer cells excluded; source tables and linked `<pre>` keep lines. crates/web/src/write/markdown.rs:14
- [x] WEB-194 (P1) Tables: rectangular tables become pipe tables (cell breaks preserved), header/column/row spans never invent cells, layout tables flatten to blocks. crates/web/src/write/markdown.rs:1
- [x] WEB-195 (P1) Malformed HTML: optional end tags (`li`, `p`, `tr`, `td`, …) close implicitly; charsets are decoded before parsing. crates/web/src/dom.rs:1
- [x] WEB-196 (P2) Heading permalinks are dropped; class-named headings (`md-h1`, `heading-h2`, `role=heading`, `p.rubric`) become headings; admonitions and GitHub alerts become labelled blockquotes; block links keep their blocks. crates/web/src/write/markdown.rs:11
- [x] WEB-197 (P2) Decorative or alt-less images are omitted, data-URI images keep only alt, Cloudflare-obfuscated e-mail addresses are decoded, scripts (sub/sup) read as text, lists and definition lists never indent into code. crates/web/src/write/markdown.rs:15
- [x] WEB-198 (P2) Math keeps the equation source (LaTeX delimiters) instead of rendered glyphs; code and currency are left alone. crates/web/src/write/math.rs:1
- [ ] WEB-199 (P2) Plain-text mode lays out pages like `lynx -dump -nolist`, including tables, lists and form controls (`full` mode keeps landmarks). crates/web/src/write/text.rs:1

### browser tool: surface and settings

- [ ] WEB-200 (P1) The browser is the Eval global `browser` (JS and Python preludes), approval `exec`, gated by `browser.enabled` (default true); the model gets a short core guide on first call and the full reference in docs; Python takes keyword args as the trailing options object. packages/coding-agent/src/tools/browser/prelude-definition.ts:60
- [ ] WEB-201 (P1) `browser.open({name,url,app,argv,target,viewport,wait_until,dialogs,allowed_domains,init_scripts,downloads,user_agent,insecure,headed,timeout,persist})` returns a tab; default name `main`; `tab(name)` never opens; `tabs()`, `targets()`, `close({name,all,kill,timeout})`. packages/coding-agent/src/tools/browser/prelude.js:523
- [x] WEB-202 (P1) `timeout` on open/close/run is seconds (default 30, 1–300, capped by `tools.maxTimeout`), ms on `waitFor*`; helpers inherit a longer cell timeout; quick ops cap 20 s, actions 8 s, zero-match selectors fail fast at 2 s ("<label> failed fast after …"). packages/coding-agent/src/tools/browser/op-timeouts.ts:1
- [ ] WEB-203 (P1) Backend choice without `app`: relay (if enabled, not for subagents) → `browser.cdpUrl` → Tern (in a Tern pane) → cmux → omp's own (WebKit if installed and allowed, else managed Chromium). packages/coding-agent/src/tools/browser/select-kind.ts:60
- [ ] WEB-204 (P1) `app`: `relay|tern|webkit|chromium|own|auto`, a `scheme://` CDP URL, or an executable path (only then `argv` is allowed: "argv needs `app` to be a browser executable path; no other app takes CLI args."). packages/coding-agent/src/tools/browser/select-kind.ts:55
- [ ] WEB-205 (P1) Settings: `browser.headless` true, `browser.relay` false, `browser.relayUrl`, `browser.relayBrowser` auto, `browser.cdpUrl`, `browser.cmux`/`tern`/`webkit` true, `browser.webkitPath`, `browser.freezeOnTurnEnd` true, `browser.idleCloseSec` 1800, `browser.screenshotDir`. packages/coding-agent/src/tools/browser/settings.ts:7
- [ ] WEB-206 (P1) `/browser headless|visible` switches mode: WebKit windows show or hide in place, headless Chromium tabs are dropped and reopened in the new mode. packages/coding-agent/src/tools/browser.ts:25
- [x] WEB-207 (P1) Without Chrome installed, a Chrome for Testing stable build is downloaded once and checked for a newer release every 12 h; stale staging (1 h) and partial downloads (7 days) are cleaned; linux/arm64 gives the install hint "Chrome for Testing ships no linux/arm64 build to download". packages/coding-agent/src/tools/browser/launch.ts:488
- [x] WEB-208 (P1) Managed Chromium launch: viewport 1365×768@1.25, `--remote-debugging-pipe` and port 0, default automation flags removed, `--disable-blink-features=AutomationControlled`, `en-US` locale, WebMCP features, `--window-position=-10000,-10000` for hidden headed windows. packages/coding-agent/src/tools/browser/launch.ts:63
- [ ] WEB-209 (P1) Managed headless pages get the 14 stealth scripts (tampering, activity, hairline, botd, iframe, webgl, screen, fonts, audio, locale, plugins, hardware, codecs, worker) and a user agent without "Headless", applied to pages, frames and workers. packages/coding-agent/src/tools/browser/launch.ts:1646
- [ ] WEB-210 (P1) `kill:true` stops only browser processes this session spawned; `close` closes omp-opened pages and only releases borrowed or adopted tabs; `close({all:true})` only the caller's. packages/coding-agent/src/tools/browser/tab-supervisor.ts:2029
- [x] WEB-211 (P1) Idle non-relay tabs freeze at turn end (`browser.freezeOnTurnEnd`) and close after `browser.idleCloseSec`; `persist:true` keeps one live; unresumable → `Tab "n" is frozen and could not be resumed. Close and reopen it.` packages/coding-agent/src/tools/browser/tab-supervisor.ts:1640
- [ ] WEB-212 (P1) A busy tab rejects another run with `Tab "n" is busy: <reason>`; a timed-out run recycles the worker, dismissing dialogs and stopping loads, and says so; a crashed renderer is reattached and reloaded with a note. packages/coding-agent/src/tools/browser/tab-supervisor.ts:358
- [ ] WEB-213 (P2) `app:"tern"` outside Tern and `app:"webkit"` without engine fail with the texts naming `TERN_PANE_SOCKET`/`TERN_PANE` and the host path, `PI_BROWSER_WEBKIT_PATH`, `browser.webkitPath`. packages/coding-agent/src/tools/browser/select-kind.ts:100
- [ ] WEB-214 (P2) `PI_BROWSER_RELAY=only` allows only the relay ("…has no other browser; app: \"x\" is unavailable…"), `PI_PANEL_RELAY_URL` overrides the URL; `PI_BROWSER_RELAY` 0/1 overrides `browser.relay`. packages/coding-agent/src/tools/browser/select-kind.ts:45
- [ ] WEB-215 (P2) One shared Chromium daemon per project/profile is reused across omp processes (ready on "DevTools listening on ws://" within 30 s), with health probes and restart; a competing start says "<key> is being started by another omp process; try again shortly". packages/coding-agent/src/tools/browser/shared-daemon.ts:30
- [ ] WEB-216 (P2) Executable `app` spawns that program with omp's profile unless `argv` sets `--user-data-dir`, attaches over CDP ("Failed to attach to <exe> on <url>: …"); `insecure` adds `--ignore-certificate-errors`. packages/coding-agent/src/tools/browser/registry.ts:420
- [ ] WEB-217 (P2) Attaching to a running browser picks a page by `target` URL/title substring, skipping internal pages; no match → `No page target matched "<m>". Available pages:` list; no pages → "No page targets available on the attached browser"; unreachable `/json` → "The browser at <url> did not list its pages (GET /json failed)." packages/coding-agent/src/tools/browser/attach.ts:955
- [ ] WEB-218 (P2) A browser left by a dead session is reaped after 15 s grace with retries (close confirm 5 s, 30 s budget). packages/coding-agent/src/tools/browser/orphan-registry.ts:34

### browser tool: page operations

- [x] WEB-219 (P1) Navigation: `url`, `title`, `goto(url,{waitUntil})`, `back`, `forward`, `reload`, `pushState`; open reports slow navigation. packages/coding-agent/src/tools/browser/navigation.ts:1
- [x] WEB-220 (P1) `observe({selector,compact,viewportOnly,includeAll,filter})` returns `{url,title,viewport,scroll,elements}` from the accessibility tree with numeric ids (path ≤100); `filter` string or RegExp; missing selector → `tab.observe: selector "s" matched no element`. packages/coding-agent/src/tools/browser/tab-worker.ts:376
- [x] WEB-221 (P1) `tab.id(n)` errors "Unknown element id N. Run tab.observe() to refresh the element list." or "Element id N is stale. Run tab.observe() again."; navigation invalidates ids and refs. packages/coding-agent/src/tools/browser/tab-worker.ts:1
- [x] WEB-222 (P1) `ariaSnapshot(selector,{interactive,compact,urls,diff})` gives a Playwright-style tree with `[ref=eN]` used by `tab.ref()`. packages/coding-agent/src/tools/browser/aria/aria-snapshot.ts:1
- [x] WEB-223 (P1) Selectors: CSS, `aria/ text/ xpath/ pierce/ label/ placeholder/ testid/ alt/ title/` and `role/<role>[name="…" exact]`, also in comma lists; invalid CSS is rewritten into a clear message; no Playwright selectors. packages/coding-agent/src/tools/browser/query-handlers.ts:1
- [x] WEB-224 (P1) `extract("markdown"|"text",{selector,outline,filter})`: the main article only if it holds ≥85% of page text, else the visible page; keeps code, math and table structure; outline mode lists headings. packages/coding-agent/src/tools/browser/readable.ts:151
- [ ] WEB-225 (P1) `text`, `html` (default `body`), `value`, `attr`, `count`, `box`, `styles`, `isVisible`, `isEnabled`, `isChecked`. packages/coding-agent/src/tools/browser/queries.ts:1
- [x] WEB-226 (P1) `form(selector?)` returns labels, current values, hidden inputs and submit buttons for all forms plus loose controls, never raw HTML. packages/coding-agent/src/tools/browser/forms.ts:1
- [ ] WEB-227 (P1) `click` (button, count, `waitUnobscured` ms ≥0 else "waitUnobscured must be a non-negative number of milliseconds"), `dblclick`, `hover`, `focus`; a covered or disabled element refuses "<label> blocked: <cover>" listing banner buttons; count ≤0 → "Click must occur a positive number of times." packages/coding-agent/src/tools/browser/interactions.ts:487
- [x] WEB-228 (P1) `fill`/`type`/`press`/`keyDown`/`keyUp`: fill verifies focus and retained value ("…the field did not take focus", "…did not retain the requested value"), handles contenteditable and date/colour pickers by value format. packages/coding-agent/src/tools/browser/interactions.ts:972
- [x] WEB-229 (P1) `select(selector,…values)` accepts value or label strings, `{value}`, `{label}`, `{index}`; returns `{value,label,index}` (array for multiple); non-select → "<label> requires a <select> element". packages/coding-agent/src/tools/browser/select-options.ts:1
- [ ] WEB-230 (P1) `check`/`uncheck` need checkbox, radio or switch and verify ("…the control did not become checked"). packages/coding-agent/src/tools/browser/interactions.ts:1
- [ ] WEB-231 (P1) `uploadFile(selector,…paths)` needs ≥1 path; sets file inputs, or drives the file chooser / drop (chunks of 8 MiB, 4 in flight) for other elements. packages/coding-agent/src/tools/browser/upload-files.ts:1
- [x] WEB-232 (P1) `waitFor`/`waitForSelector` (selector only), `waitForUrl` (substring, glob `*`/`**`, RegExp), `waitForText` (case-insensitive) resolve as soon as true; default timeout = cell budget. packages/coding-agent/src/tools/browser/selector-wait.ts:1
- [x] WEB-233 (P1) After actions that navigate, the call settles (150 ms quiet, ≤3 s) before returning. packages/coding-agent/src/tools/browser/tab-worker.ts:438
- [ ] WEB-234 (P1) `screenshot({selector,fullPage,silent,annotate,format,quality,ifChanged,threshold})`: image shown to the model with longest edge ≤2000 (and model limits) keeping CSS pixel space when possible; `quality` only with jpeg/webp; stored in `browser.screenshotDir` when set or when `format` given. packages/coding-agent/src/tools/browser/screenshot.ts:292
- [ ] WEB-235 (P1) `evaluate(fnOrExpression)` runs in page; string is an expression without top-level return; on elements a function receiving the element. packages/coding-agent/src/tools/browser/tab-worker.ts:1
- [x] WEB-236 (P1) Native dialogs: `alert`/`beforeunload` auto-accept, `confirm`/`prompt` wait for `handleDialog`; `dialog`, `setDialogs`, `dialogs` open option. packages/coding-agent/src/tools/browser/dialogs.ts:1
- [ ] WEB-237 (P1) Downloads: `waitForDownload({dir,filename,timeout})` returns state (`complete|interrupted|blocked`) and path, `downloads()`, attachment/PDF-viewer links auto-save; `browser.allowDownloads(origin)` in relay. packages/coding-agent/src/tools/browser/downloads.ts:97
- [ ] WEB-238 (P1) `close()` on the handle and invalid calls report "browser received invalid arguments: <summary>". packages/coding-agent/src/tools/browser/tab-call.ts:1
- [x] WEB-239 (P1) URL reads fall back to a headless browser load when `browser.enabled` (blank scratch page, create timeout 5 min). packages/coding-agent/src/tools/browser/scratch-page.ts:31
- [ ] WEB-240 (P2) `mouseMove/Down/Up`, `clickAt`, `wheel`, `scroll(dx,dy)`, `drag(from,to)`, `highlight`, `scrollIntoView`; coordinates are latest-screenshot pixels unless `{css:true}`. packages/coding-agent/src/tools/browser/pointer-space.ts:1
- [ ] WEB-241 (P2) `ifChanged` skips unchanged images; `diffScreenshot(baseline,{threshold,output})`; `annotate` labels elements. packages/coding-agent/src/tools/browser/screenshot.ts:150
- [x] WEB-242 (P2) `pdf({path,format,landscape,scale,printBackground,margin,pageRanges})` (Chromium). packages/coding-agent/src/tools/browser/actions.ts:1
- [x] WEB-243 (P2) `tab.run(fnOrCode,{args,timeout})` runs in a separate JS runtime with Puppeteer `page`/`browser`, `{tab,wait,assert}`, args incl. functions and RegExp; not sandboxed; Python passes a code string; prints and screenshots reach the outer cell; thrown values are described with code and data. packages/coding-agent/src/tools/browser/tab-worker.ts:1
- [ ] WEB-244 (P2) `frames()`, `frame(selector|name|url|glob)` with click/fill/type/press/text/html/value/attr/count/isVisible/ariaSnapshot/evaluate/waitFor/screenshot. packages/coding-agent/src/tools/browser/frames.ts:1
- [x] WEB-245 (P2) `pageDialogs()` lists in-page modals; `tab.onDialog(fn)` ("tab.onDialog() takes a function"). packages/coding-agent/src/tools/browser/page-dialogs.ts:1
- [ ] WEB-246 (P2) `emulate` (device, viewport `{width,height,scale|deviceScaleFactor,isMobile,hasTouch}` rejecting unknown keys, geo, network/offline, media, headers/auth, UA, timezone/locale, CPU) and `devices()`. packages/coding-agent/src/tools/browser/emulation.ts:1
- [x] WEB-247 (P2) Clipboard read/write/copy/paste. packages/coding-agent/src/tools/browser/actions.ts:1
- [ ] WEB-248 (P2) `cookies/setCookies/clearCookies` (objects, `Cookie:` header, cURL dump, JSON), `storage/setStorage/clearStorage`, `saveState/loadState`. packages/coding-agent/src/tools/browser/storage-state.ts:1
- [x] WEB-249 (P2) `addInitScript/removeInitScript/initScripts` and `init_scripts` open option (file path relative to cwd, else inline source). packages/coding-agent/src/tools/browser/open-options.ts:6
- [x] WEB-250 (P2) `fetchFile(url,{dir,filename})` downloads with page cookies in 2 MiB chunks (same-site/CORS, Chromium). packages/coding-agent/src/tools/browser/downloads.ts:760
- [ ] WEB-251 (P2) `console({level,since,limit,clear})`/`errors` return `{entries,nextSeq,dropped}` (buffer 500, args 8 KiB, text 16 KiB, stack 32 KiB); local/private/`file:`/`data:` pages capture from load, public sites from first use. packages/coding-agent/src/tools/browser/console-capture.ts:104
- [x] WEB-252 (P2) `requests({filter,type,method,status,since,limit})` keeps 200, `request(id)` adds bodies ≤1 MiB; cookie/authorization headers read `[redacted]`. packages/coding-agent/src/tools/browser/network.ts:10
- [x] WEB-253 (P2) `route(glob,{abort,status,headers,contentType,body,delay,resourceType})`, `unroute`, `routes`; unknown option is rejected naming that list. packages/coding-agent/src/tools/browser/network.ts:581
- [ ] WEB-254 (P2) `allowed_domains` (exact or `*.example.com` incl. apex) aborts all other requests; unsupported on cmux. packages/coding-agent/src/tools/browser/tab-supervisor.ts:1087
- [ ] WEB-255 (P2) `recordStart(path,{…})/Stop/Restart` writes .mp4/.webm at 30 fps, quality 80, with contact sheet (≤12 tiles, change 0.02). packages/coding-agent/src/tools/browser/recording.ts:16
- [x] WEB-256 (P2) `tab.act(intent,{fill,select,threshold,dryRun})` and `tab.expect(condition)` use the judge model when enabled ("tab.act() needs an intent"); unsure → throws with candidate refs. packages/coding-agent/src/tools/act/decide.ts:1
- [x] WEB-257 (P2) Local HTML files opened in the browser get their charset detected. packages/coding-agent/src/tools/browser/local-html-charset.ts:1
- [ ] WEB-258 (P3) `browser.chromeDialogs()`/`answerChromeDialog(id,button|"Escape")` for Chrome popups outside the page (macOS). packages/coding-agent/src/tools/browser/chrome-dialogs.ts:1
- [ ] WEB-259 (P3) `harStart`/`harStop`, `traceStart/Stop`, `profileStart/Stop`, `metrics`. packages/coding-agent/src/tools/browser/tracing.ts:1
- [x] WEB-260 (P3) `vitals`, `reactEnable` (reloads), `reactTree/Inspect/Renders/Suspense`. packages/coding-agent/src/tools/browser/react/tree.ts:1
- [x] WEB-261 (P3) `a11y` audit of the page. packages/coding-agent/src/tools/browser/a11y/audit.ts:1
- [x] WEB-262 (P3) `webmcpList/Invoke/Events` (Chromium); page-provided data is untrusted and discovery never authorises invocation. packages/coding-agent/src/tools/browser/webmcp.ts:1

### browser: relay, Tern, cmux, WebKit

- [ ] WEB-263 (P2) `omp browser-relay install|sync|chill|native-host`, `--dir` (default `~/.omp/browser-relay/extension`), `--no-chrome`, `--profile`; installs the extension, registers native host `sh.omp.browser`, restarts Chrome when needed; "No supported Chromium browser was found."; sync with nothing: "No omp extension directories registered. Use `omp browser-relay install` to register one." packages/coding-agent/src/cli/browser-relay-cli.ts:45
- [ ] WEB-264 (P2) Relay server binds 127.0.0.1 only: `/json/version` (503 until an extension said hello, includes `ompRelayInstance`), `/json`, `/json/list`, `WS /cdp?claim=` (rejects any Origin), `WS /ext` (extension origin only); 30 s pings, 256 MiB payloads. packages/coding-agent/src/tools/browser/relay/server.ts:66
- [ ] WEB-265 (P2) The relay translates CDP to `chrome.debugger` for several clients: 20 s RPC timeout, hides ineligible URLs (`chrome:`, `devtools:`, …), groups driven tabs in a cyan "omp" group, reattaches after detaches, honours user cancel ("the user cancelled Chrome's debugging bar"). packages/coding-agent/src/tools/browser/relay/bridge.ts:374
- [ ] WEB-266 (P2) Relays publish `<pid>-<port>` files; discovery keeps live ones, newest first (WSL mirrored mode checks the listening socket owner). packages/coding-agent/src/tools/browser/relay/discovery.ts:1
- [ ] WEB-267 (P2) Foreign extension frames that block the debugger are emptied and hidden, and the next result says which extension and frame. prompts/tools/browser-hidden-frames.md, packages/coding-agent/src/tools/browser/tab-supervisor.ts:387
- [ ] WEB-268 (P2) Relay tabs omp opened close at session end unless `persist:true`; borrowed tabs are never navigated without authorisation; guidance from `browser-relay.md` and `browser-user-session.md` enters the prompt. packages/coding-agent/src/tools/browser/prelude-definition.ts:75
- [ ] WEB-269 (P3) The Chrome side panel runs omp sessions over native messaging (chat, attached-tab `<chrome-tab target= url= title=/>` prompts, Teach workflows, schedules). packages/coding-agent/src/tools/browser/relay/native-host.ts:1
- [x] WEB-270 (P3) Linux X11 guidance about Chrome raising its window on clicks is appended on Linux or remote browser URLs. packages/coding-agent/src/tools/browser/prelude-definition.ts:40
- [ ] WEB-271 (P3) cmux backend: `CMUX_SOCKET_PATH`/`CMUX_SOCKET_PASSWORD`, relay auth `CMUX_RELAY_ID/TOKEN` (or `~/.cmux/relay/<port>.auth`), 10 s connect, 30 s request; same tab API where supported. packages/coding-agent/src/tools/browser/cmux/socket-client.ts:8
- [ ] WEB-272 (P3) Tern backend: picture-in-picture WKWebView tabs over the omp pane, `target` adopts a user browser block; `PI_BROWSER_TERN=0` disables; `route` only fetch/xhr. packages/coding-agent/src/tools/browser/tern/kind.ts:22
- [ ] WEB-273 (P3) WebKit (ABKit) engine is downloaded and updated once per process into `~/.o2/lib/abkit`, verified by size and SHA-256, versioned dir behind a link; no TLS support falls back to Chromium; mobile/touch viewport unsupported ("This browser cannot emulate a mobile or touch viewport; open the tab with app: \"chromium\"."). packages/coding-agent/src/tools/browser/webkit/install.ts:51
- [ ] WEB-274 (P3) WebKit shows a focused window without automation flags; no `target`; response bodies unavailable. packages/coding-agent/src/tools/browser/webkit/kind.ts:1

### computer tool

- [ ] WEB-275 (P2) The desktop is the Eval global `computer` (JS and Python), off by default (`computer.enabled` false); not a standalone tool; core guide on first call, full reference at `help://eval/computer`; rendered text varies with takeover mode and `act`. packages/coding-agent/src/tools/settings.ts:967
- [x] WEB-276 (P2) Settings: `computer.display` `active`|`all`|id, `computer.maxWidth` 3840, `computer.maxHeight` 2400, `computer.agentCursor` true, `computer.takeover` `fallback|foreground|always|refuse` (default fallback), `tools.agentCursorStyle` `raster|umbra`. packages/coding-agent/src/tools/settings.ts:1017
- [ ] WEB-277 (P2) Approval: inspection helpers are `read`, input/mutation `exec`; `computer.run(…,{read_only:true})` blocks mutation ("read-only run: '<m>' requires read_only: false"). packages/coding-agent/src/tools/computer.ts:11
- [ ] WEB-278 (P2) Desktop session is a persistent worker (start 10 s, close 1.5 s, capabilities 10 s); a restart says "computer worker restarted; captures and ax refs were reset"; `close()` ends it. packages/coding-agent/src/tools/computer/supervisor.ts:34
- [ ] WEB-279 (P2) `windows({app,title})` returns ≤48 plain records `{id,app,title,pid?,x,y,width,height,focused}`; `window()` needs exactly one (lists candidates), `title` substring or RegExp, `wait` 0–10000 ms; closed window → `window N is not listed`. packages/coding-agent/src/tools/computer/worker.ts:184
- [ ] WEB-280 (P2) Screenshots are downscaled to the caps, shown as Eval images with `path`; `zoom` never changes the click frame; click coordinates are pixels of the latest full screenshot of that target. crates/natives/src/desktop/frame.rs:1
- [ ] WEB-281 (P2) `ax({all,maxDepth})` returns one text line per node `- role "label" [ref=eN]: "value"` with states; refs persist until role/label changes; a ref missing from two snapshots → `StaleRef`; long values are previewed (200 chars macOS, 80 elsewhere). crates/natives/src/desktop/ax.rs:1
- [ ] WEB-282 (P2) `find({role,title,value,limit})`, `ref`, `elementAt`, `focusedElement`, element methods `value,setValue,press,type,click,doubleClick,focus,parent,children,attributes,actions,perform,bounds,selectText`. packages/coding-agent/src/tools/computer/worker.ts:1296
- [ ] WEB-283 (P2) Input: `click(x,y,{button,count,modifiers})`, `move`, `drag`, `scroll`, `type`, `press("cmd+shift+p")` with named keys; `holdKeys`/`holdMouse` 0–100 s released on every exit. crates/natives/src/desktop/keys.rs:1
- [ ] WEB-284 (P2) Background input by default; unavailable route reruns in takeover per setting, else `BackgroundUnavailable` with "nothing was sent"; with `refuse`, takeover, raise, activating opens and desktop-root input are refused. packages/coding-agent/src/tools/computer/worker.ts:653
- [ ] WEB-285 (P2) Error codes surface as `<Code>: …`: PermissionDenied, CaptureFailed, InputFailed, InputBusy, Cancelled, UserIntervened, BackgroundUnavailable, WindowNotFound, WindowUnavailable, InvalidTarget, InvalidKey, InvalidCoordinateFrame, StaleRef, AxUnsupported, AxFailed, AxUnconfirmed, Unsupported, SpaceUnsupported, SpaceMoveDenied, Timeout, Closed, Internal. crates/natives/src/desktop/error.rs:5
- [ ] WEB-286 (P2) Physical Escape stops takeover input; every later computer call of that turn fails before sending (escape prompts). packages/coding-agent/src/tools/computer/protocol.ts:124
- [ ] WEB-287 (P2) `UserIntervened` (user typing/clicking until admission deadline) starts no takeover and is never rerun. packages/coding-agent/src/tools/computer/worker.ts:413
- [ ] WEB-288 (P2) `clipboard.read/write`. packages/coding-agent/src/tools/computer.ts:11
- [ ] WEB-289 (P2) `apps.list({query,runningOnly})` and `apps.open(idOrNameOrPath,{activate})` (Linux: XDG desktop entries, activation tokens removed, no window returned). crates/natives/src/desktop/linux/applications.rs:1
- [ ] WEB-290 (P2) `menu.items(path?)` (≤150 expanded) and `menu.select(path)` case-insensitive, tolerating ellipsis, failing on missing/disabled/ambiguous; counts as input. packages/coding-agent/src/tools/computer/worker.ts:737
- [ ] WEB-291 (P2) `control.acquire({reason})` needs live confirmation: `{active:true}` or `{active:false,reason:"denied"|"no-ui"|"unanswered"}`; `release`, `state`; revoked on interrupt/completion. packages/coding-agent/src/tools/computer/owner-state.ts:1
- [ ] WEB-292 (P2) Linux X11 backend: window capture, background input (MPX/uinput/XTest), AT-SPI accessibility, window-manager handling. crates/natives/src/desktop/linux/x11/mod.rs:1
- [ ] WEB-293 (P3) Wayland backend: portal + PipeWire capture, libei input, no per-window native input or raise; host interrupt instead of global Escape. crates/natives/src/desktop/linux/wayland/mod.rs:1
- [ ] WEB-294 (P3) macOS backend: AX, ScreenCaptureKit capture, background clicks and keys, menus, spaces (`bringToCurrentSpace`), lock-screen note, secure-input handling. crates/natives/src/desktop/macos/mod.rs:1
- [ ] WEB-295 (P3) Windows backend: UIA, WGC capture, covered-window `covered` notice, delivery routing. crates/natives/src/desktop/win32/mod.rs:1
- [ ] WEB-296 (P3) `win.act(intent,{type,setValue,threshold:0.85,dryRun})` and `expect(condition,{threshold:0.5})` use the judge; unsure picks throw candidates; second look with screenshot accepts from 0.6. packages/coding-agent/src/tools/computer/act.ts:1
- [ ] WEB-297 (P3) `capabilities()` and `features()` report permissions and support flags. packages/coding-agent/src/tools/computer/worker.ts:1448
- [ ] WEB-298 (P3) Canvas overlays (`canvasBasis`, `canvas` add/addMany, `renderCanvas`, `presentCanvas` 60 s default, max 600 s; limits 16,384 marks, 262,144 points, 2,048 per path, 8 MiB command, 16 canvases). crates/natives/src/desktop/canvas/mod.rs:1
- [ ] WEB-299 (P3) Scoped capture, frames, gestures (1–128 steps), paste (≤1 MiB, text/markdown/html) and viewer screenshot each need a local confirmation. packages/coding-agent/src/tools/computer/worker.ts:184
- [ ] WEB-300 (P3) `systemAudio.record({purpose,durationMs,maxBytes,saveTo})` needs exec and new confirmation; `saveTo` must be a new local `.wav`. packages/coding-agent/src/tools/computer/worker.ts:184

### media generation and analysis (tools/media)

- [x] WEB-301 (P2) The Eval global `media` (`media.<kind>.<action>`, positional args plus options object; Python snake_case) exposes only the groups the session's credentials and roles allow; `media.enabled` default true; an unoffered call errors "media.<op> is not available. Read help://eval/media for this session's actions." packages/coding-agent/src/tools/media/prelude-definition.ts:1
- [x] WEB-302 (P2) Argument binding: a lone object is merged as options (a `{path|url|data}` or job handle stays a value), duplicate names error "media.<op>: <name> supplied twice."; `job.models`/`job.schema` need `read`, everything else `write`; `silent` hides text but not images or errors. packages/coding-agent/src/tools/media/prelude-definition.ts:40
- [ ] WEB-303 (P2) Group gating: image gen/edit from the role chain (all eight actions with hosted image), speech speak/transcribe by available TTS/STT backends, dialogue/convert hosted only, video `gen` alone with OpenRouter, mesh needs kind `3d`; `--offline` removes hosted kinds unless the model is Stencil. packages/coding-agent/src/tools/media/prelude-definition.ts:100
- [x] WEB-304 (P2) Outputs: `{files:[{path,size,contentType?,field?}],model,provider?,jobId?,text?,adjustments?}`; no `outputPath` → `<tmp>/omp-media/<call>/`; directory (trailing `/`) or file; extras numbered `-2`, taken names numbered; extension follows the produced format. packages/coding-agent/src/tools/media-files.ts:206
- [ ] WEB-305 (P2) Input files: local paths are uploaded (≤512 MiB, "Input file not found: <p> (<field>)", "Input file is over 512 MiB: …", special files refused), data URIs refused for jobs ("<field> holds a data URI; save the file and pass its path instead."), HTTPS URLs pass through. packages/coding-agent/src/tools/media-files.ts:84
- [ ] WEB-306 (P2) Downloads retry 3 times (1 s); at most 4 images (≤20 MiB) are shown inline. packages/coding-agent/src/tools/media-files.ts:22
- [x] WEB-307 (P2) `media.image.gen/edit` without `model` walks the `image` role (`openai/gpt-image-2`, codex, xai, openrouter/google Nano Banana, google, deepinfra FLUX …); with no role "model" is required. packages/catalog/src/compat/rules/runtime/behavior.kdl:590
- [ ] WEB-308 (P2) Role-based image backends: OpenAI Images, Codex hosted tool, Gemini, Antigravity, OpenRouter, xAI (≤3 edit images), Stencil (≤5); unsupported knobs dropped and listed in `adjustments`; 3 min timeout, 35 MiB cap; empty answer → "<provider>/<model> returned no image." plus model text; failure reasons cut to 300 chars. packages/coding-agent/src/tools/media-image.ts:30
- [ ] WEB-309 (P2) Image options: `aspectRatio`, `resolution` 0.5K–4K, `size`, `count`, `outputFormat`, `negativePrompt`, `seed`, `guidanceScale`, `steps`, `style`, `strength`, `references`, `extra`; a requested size is enforced by resampling ("size: resampled …"). packages/coding-agent/src/tools/media-image.ts:36
- [ ] WEB-310 (P2) Hosted image transforms with default models per action (removeBg, upscale, inpaint, erase, outpaint, vectorize) and the required-input errors ("media.image.inpaint requires a mask image." etc.). packages/coding-agent/src/tools/media/image.ts:46
- [ ] WEB-311 (P2) `media.video.gen` routes by inputs (text/image/first+last/references/reference videos/audio) to the fixed fal models, or OpenRouter (`google/veo-3.1`, poll 1 s growing 1.5× to 5 s, inline ≤20 MiB). packages/coding-agent/src/tools/media/video.ts:76
- [ ] WEB-312 (P2) `media.video.edit/extend/lipsync/upscale/interpolate` default-model routing by options (refs, mask, startTime, direction backward, 6K+/fps>60, factor 2–5); extend default prompt "Continue the video smoothly and naturally". packages/coding-agent/src/tools/media/video.ts:94
- [ ] WEB-313 (P2) Video option aliases and units are normalised per action (`firstFrame`, `"6s"`, aspect separators). packages/coding-agent/src/tools/media/video.ts:282
- [ ] WEB-314 (P2) `media.speech.speak`: walks `speech` role (`local/phonon-31m`, `xai/grok-tts`, `xai-oauth/grok-tts`), else hosted fallbacks; `voice, language, speed, pitch, volume, emotion, instructions, referenceAudio, format (mp3|wav|pcm|opus|aac|flac), sampleRate, bitRate, seed, timestamps`; text caps xAI 60,000, f5-tts 5,000; local writes WAV with speed 0.8–1.3. packages/coding-agent/src/tools/media/speech.ts:74
- [x] WEB-315 (P2) Speech backends: xAI TTS (voice `eve`, language `auto`, 24 kHz, 128 kbps; voices ara/eve/leo/rex/sal), OpenAI-compatible speech, Xiaomi; 60 s timeout (150 s Stencil). packages/ai/src/speech/xai-tts.ts:6
- [ ] WEB-316 (P2) `media.speech.transcribe(audio)`: `dictation` role plus API transcription models (OpenAI-compatible, xAI STT); returns `{text,language?,duration?,segments?,words?,…}`; `outputPath` writes `.txt/.srt/.vtt/.json`; audio ≤100 MiB; prompt `media-transcript*.md` for chat-model transcription. packages/coding-agent/src/tools/media/speech.ts:118
- [ ] WEB-317 (P2) `media.speech.dialogue(turns|script, speakers)` and `convert(audio,{voice|referenceAudio})` with default hosted models and default voice lists. packages/coding-agent/src/tools/media/speech.ts:84
- [x] WEB-318 (P2) Parameter aliases for speech and audio (`voice_id`, `rate`, `lang`, …) and language names are healed and reported in `adjustments`. packages/coding-agent/src/tools/media/speech.ts:156
- [ ] WEB-319 (P2) `media.audio.sfx/music`: defaults ElevenLabs; sfx >22 s → stable-audio (≤120 s); music routes by lyrics, image, referenceAudio. packages/coding-agent/src/tools/media/audio.ts:39
- [ ] WEB-320 (P2) `media.audio.separate/isolate/fromVideo/edit/extend`: demucs stems (`guitar`/`piano` upgrade to `htdemucs_6s`), SAM routes by prompt/spans/video, Kling prompts ≤200 chars, extend defaults `after` 15 s; `stems` keyed by field. packages/coding-agent/src/tools/media/audio.ts:48
- [ ] WEB-321 (P2) `media.job.models(query,{kind,category,cursor,limit})` pages of 20 (max 200), descriptions cut to 200; unknown kind → "Unknown media kind '<k>'; choose one of: image, video, audio, tts, 3d, stt". packages/coding-agent/src/tools/media/job.ts:48
- [ ] WEB-322 (P2) `media.job.schema(model)` prints a compact field summary, cached 30 min, 256 entries. packages/coding-agent/src/tools/media/schema-cache.ts:21
- [ ] WEB-323 (P2) Schema healing for `run/submit` (`heal` default true): key typos and camelCase, scalar/array coercion, unit conversion, enum snapping, clamping, object merge, boolean `sync_mode` stripped; errors "Unknown field '<p>'. Accepted fields: …", "Requires one of: …", "Invalid media input.…". packages/coding-agent/src/tools/media/heal.ts:1186
- [ ] WEB-324 (P2) Hosted jobs on Stencil Cloud `/v1/media/{models,uploads,jobs,jobs/<id>/cancel}`: submit 4 attempts with idempotency, polls 1 s ×1.5 to 5 s, 10 failures tolerated, 401 refreshes login; status `queued|running|succeeded|failed|cancelled`; "<model> <status> (job <id>): <reason>". packages/coding-agent/src/stencil/media-client.ts:17
- [ ] WEB-325 (P2) `job.get(id,{wait})` never bills; aborting stops waiting without cancel; unsettled errors end "Fetch its result with media.job.get(\"<id>\") in eval."; `cancel` leaves finished jobs. packages/coding-agent/src/tools/media-job.ts:1
- [ ] WEB-326 (P2) Job results longer than 20,000 chars are cut. packages/coding-agent/src/tools/media/job-runner.ts:16
- [ ] WEB-327 (P2) The hosted-kind roster is cached in settings (30 days, refresh after 10 min). packages/coding-agent/src/stencil/media-roster.ts:20
- [ ] WEB-328 (P3) `media.mesh.gen/retexture/rig/motion` routing over trellis, meshy, hunyuan, rodin; animation id default 92 (0–696), ≤10 animations. packages/coding-agent/src/tools/media/mesh.ts:24

### text to speech and speech mode

- [ ] WEB-329 (P2) `omp say [text]` / `--file` (not both: "error: pass either text or --file, not both"), `--voice`, `--speed` 0.8–1.3, `--model`, `--out` WAV; no speakable text → "error: nothing speakable in the input"; download progress on stderr; prints `spoke|saved … (voice, model, Ns, …)`. packages/coding-agent/src/commands/say.ts:27
- [x] WEB-330 (P2) Settings `tts.localVoice` (default `harper`), `tts.localSpeed` 1, `speech.enabled` false, `speech.cloud` false, `speech.mode` all|assistant|yield (`assistant`), `speech.enhanced` false, `speech.voice`, `speech.speed`. packages/coding-agent/src/tts/settings.ts:14
- [ ] WEB-331 (P2) Local TTS is Phonon 31M (English, 12 voices), files fetched from pinned Hugging Face revisions and verified by sha256 on first use. packages/coding-agent/src/tts/models.ts:17
- [ ] WEB-332 (P2) With `speech.enabled`, streamed assistant text is spoken as it arrives (`all` adds thinking; `yield` speaks only the final message); buffered text is spoken after 1 s of stall. packages/coding-agent/src/tts/vocalizer.ts:1
- [x] WEB-333 (P2) Speakable transform: code fences and tables dropped, heading/bullet markers stripped, links speak their label, bare URLs their host, deep paths their basename, markup removed; segments without letters or digits are silent. packages/coding-agent/src/tts/speakable.ts:1
- [x] WEB-334 (P2) Segmentation: emit at sentence end (abbreviations excluded); first segment ≥12 chars may cut at a clause after 40, forced at 140; later minimum 24, soft clause cut at 160, hard cap 280; queued segments are batched up to ~400 chars per synthesis. packages/coding-agent/src/tts/speakable.ts:12
- [ ] WEB-335 (P2) A new turn, a sent message or Esc/Ctrl+C stops playback and synthesis at once; dictation ducks volume to 0.25; utterances never overlap; synthesis errors never fail the turn. packages/coding-agent/src/tts/vocalizer.ts:108
- [ ] WEB-336 (P2) The `ask` tool's questions are spoken when vocalization is on. packages/coding-agent/src/tools/ask.ts:666
- [ ] WEB-337 (P2) The shell `say` builtin uses the session speech chain when set up (`-v` voice, `-r` words/min over 175, clamped), else falls back to the system `say`. packages/coding-agent/src/tts/shell-speech.ts:48
- [ ] WEB-338 (P3) `speech.enhanced` rewrites blocks to spoken prose with the `tiny` role (6 s timeout, 1536 tokens, 4000-char blocks, 2 in flight, ≥400-char coalescing); failure falls back to mechanical cleanup. packages/coding-agent/src/tts/speech-enhancer.ts:1
- [ ] WEB-339 (P3) `speech.cloud` uses an explicitly configured cloud `speech` model returning WAV; a permanently failing model is skipped for 5 min; offline admits only the session provider. packages/coding-agent/src/tts/vocalizer.ts:14
- [ ] WEB-340 (P3) Local speech and recognition run in one warm worker owned by the daemon (binary frames, f32 audio), killed on daemon stop. packages/coding-agent/src/stt/asr-protocol.ts:1

### speech to text (dictation)

- [x] WEB-341 (P2) Settings `stt.enabled` false, `stt.language` "en" (empty = auto-detect), `stt.submitTrigger` never. packages/coding-agent/src/stt/settings.ts:9
- [ ] WEB-342 (P2) Holding space (`app.stt.pushToTalk`) records and release stops; a tap types a space; only while `stt.enabled`; `app.stt.toggle` is unbound by default. packages/coding-agent/src/config/keybindings/app-keybindings.ts:374
- [ ] WEB-343 (P2) Warnings "Speech-to-text is disabled. Enable it in settings: stt.enabled", "End live mode before using push-to-talk speech input.", "Transcription in progress...", "No speech detected.". packages/coding-agent/src/modes/interactive-mode.ts:7967
- [ ] WEB-344 (P2) While recording the caret becomes a hue-cycling mic glyph, grey while transcribing; assistant speech ducks. packages/coding-agent/src/stt/push-to-talk.ts:20
- [ ] WEB-345 (P2) Text is inserted at the cursor; streaming models show a volatile partial preview replaced by committed phrases, joined with natural spacing. packages/coding-agent/src/stt/stt-controller.ts:331
- [x] WEB-346 (P2) Submit triggers: `release` (≥2 words), `release-complete` (ends in . ? ! … 。？！), `say-submit` (last word containing "submit", which is stripped). packages/coding-agent/src/stt/submit-trigger.ts:30
- [ ] WEB-347 (P2) Default dictation model `fluid-speech-pro`; also whisper-base/small/large-v3-turbo, parakeet-tdt-0.6b-v2, gigaam-multilingual-v2, nemotron-streaming-en-0.6b; `modelRoles.dictation` selects; unknown → "Dictation model <m> not found; using the built-in local model". packages/coding-agent/src/stt/models.ts:1
- [ ] WEB-348 (P2) First use downloads the model into the tiny-models cache with 0–100 progress; `.part` files mean not cached. packages/coding-agent/src/stt/downloader.ts:1
- [ ] WEB-349 (P2) 16 kHz mono; Silero VAD endpointing: pre-roll 240 ms, tail 120 ms, onset lookback 500 ms, partials every 450 ms, forced cut window 20 s. packages/coding-agent/src/stt/endpointer.ts:1
- [ ] WEB-350 (P2) A cloud dictation model records the whole utterance and sends one WAV `dictation.wav`; offline mode refuses other providers ("No dictation model matches the active session provider in offline mode.", "Unsupported speech-to-text API: <api>"). packages/coding-agent/src/stt/stt-controller.ts:157
- [ ] WEB-351 (P2) Stop while capture is still starting cancels it; mic errors end recording with a warning and clear the preview. packages/coding-agent/src/stt/stt-controller.ts:130
- [ ] WEB-352 (P3) Whisper with empty language detects it from the audio in the same decode pass. packages/coding-agent/src/stt/whisper-language.ts:1
- [ ] WEB-353 (P3) RPC `dictation_start` is offered only when `stt.enabled` (and a matching model offline). packages/coding-agent/src/modes/rpc/rpc-types.ts:234

### live voice mode

- [ ] WEB-354 (P2) `/live` and `ctrl+l` (`app.live.toggle`) start/stop a voice call; blockers are shown as warnings. packages/coding-agent/src/slash-commands/builtin-control.ts:145
- [x] WEB-355 (P2) Settings `live.provider` auto|codex|stencil|…, `live.model`, `live.voice` "", `live.inputDevice`, `live.outputDevice`, `echoCancellation`/`noiseSuppression`/`autoGain` true, `live.endpoint`, `live.apiKey`, `live.sleepPrevention` off|idle|display, `live.idleStopMinutes` 10. packages/coding-agent/src/live/settings.ts:16
- [ ] WEB-356 (P2) `auto` = Codex with a Codex login, else Stencil Cloud with a Stencil credential, else an error naming both. packages/coding-agent/src/live/transport.ts:1
- [ ] WEB-357 (P2) Codex transport: SDP offer posted to `/codex/realtime/calls?intent=quicksilver&architecture=avas` (originator "Codex Desktop"), sideband WebSocket with 5 connect attempts of 15 s; model `gpt-live-1.1-codex`; context sent in 500-byte chunks. packages/coding-agent/src/live/transport.ts:1
- [ ] WEB-358 (P2) Stencil GPT-Live: `/v1/live/sessions` `session.start` → `session.created` SDP answer, 30 s start timeout. packages/coding-agent/src/live/transport.ts:1
- [ ] WEB-359 (P2) Instructions come from `live/prompts/live-instructions.md` with `{firstName, username}`; the voice hands repository work to the session through delegations; answers return as "Agent Final Message", background news as "Agent Update". packages/coding-agent/src/live/prompts/live-instructions.md:1
- [ ] WEB-360 (P2) Delegation context is 12 turns/2000 chars; seed history 10 turns (600 each, 4000 total); reconnect carries 40 turns/12,000 chars. packages/coding-agent/src/live/controller.ts:1
- [ ] WEB-361 (P2) A quiet call stops after `live.idleStopMinutes` (speech, replies, barge-in, requests count as use; an open agent run holds at most 3 periods; 15 s speech grace). packages/coding-agent/src/live/controller.ts:1
- [ ] WEB-362 (P2) Call panel: phases (connecting, listening, speaking, muted …), mute, levels, voice-model picker (disabled rows explain "Needs a Stencil account: /login stencil" / "Needs this machine's microphone and speaker"); switching model or device reconnects the call. packages/coding-agent/src/live/models.ts:1
- [ ] WEB-363 (P2) `live.voice` offers the Codex voices (fathom="Arbor" … arrullo), and the account's voice list is fetched from `/settings/voices?voice_mode=wingman`. packages/coding-agent/src/live/voices.ts:3
- [ ] WEB-364 (P2) Assistant speech is detected from output level >0.015, released after 400 ms. packages/coding-agent/src/live/output-activity.ts:1
- [ ] WEB-365 (P3) Grok Voice on Stencil: one WebSocket `/v1/realtime` carrying events and Opus audio, takes turns, local devices only. packages/coding-agent/src/live/voice-transport.ts:1
- [ ] WEB-366 (P3) `live.endpoint` sends calls to a custom server (bearer `live.apiKey`: literal, env name or `!command`; "live.apiKey resolved to no key: …"; ≤5 redirects) which picks the model. packages/coding-agent/src/live/transport.ts:1
- [ ] WEB-367 (P3) Codex calls carry a CBOR device attestation header when the macOS ChatGPT app is present. packages/coding-agent/src/live/attestation.ts:1
- [ ] WEB-368 (P3) On a Tern pane a remote viewer may host mic, speaker and WebRTC peer (`live-offer` 15 s, queries 5 s, fallback to host if it ends). packages/coding-agent/src/live/remote-audio.ts:1
- [ ] WEB-369 (P3) Extensions can start a live session with their own WebRTC peer (`sdpOffer`). packages/coding-agent/src/modes/interactive-mode.ts:8064
- [ ] WEB-370 (P3) Live usage and cost are recorded in the session. packages/coding-agent/src/live/usage-cost.ts:1

### native audio (crates/voice)

- [ ] WEB-371 (P2) Capture and playback expose mono f32 at the requested rate over PulseAudio/ALSA (Linux), CoreAudio (macOS), WASAPI (Windows), with device listing and ids; unsupported platforms error. crates/voice/src/audio.rs:1
- [ ] WEB-372 (P2) Playback: gain, drain-on-end, immediate clear with 5 ms fade, underrun counting; capture period 20–50 ms; opening never blocks the caller. crates/voice/src/audio.rs:1
- [ ] WEB-373 (P2) Live peer: WebRTC with Opus, echo cancellation, noise suppression and auto gain on the host microphone. crates/voice/src/live.rs:1
- [ ] WEB-374 (P3) Jitter buffer holds a target depth by stretching or trimming only silence (below -50 dBFS, pauses ≥120 ms). crates/voice/src/audio.rs:1
- [ ] WEB-375 (P3) Loopback capture of system output per platform and audio debug dumps. crates/voice/src/loopback.rs:1

### github tool

- [x] WEB-376 (P1) `gh` runs non-interactively (`GH_PROMPT_DISABLED=1`); errors "GitHub CLI (gh) is not installed. Install it from https://cli.github.com/.", "GitHub CLI is not authenticated. Run `gh auth login`.", "GitHub repository context is unavailable. Pass `repo` explicitly or run the tool inside a GitHub checkout.". packages/coding-agent/src/utils/github.ts:25
- [x] WEB-377 (P1) `read issue://<n>` / `pr://<n>` (also `owner/repo/n`, `host/…`) renders title, state, author, labels, body, comments, and for PRs files, reviews, review comments; `?comments=0` suppresses; hidden/minimized comments are counted. packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:1
- [x] WEB-378 (P2) Tool `github` (discoverable) exists when `github.enabled` (default false) and `gh` is installed; ops repo_view, file_read, pr_create, pr_update, pr_checkout, pr_push, search_issues/prs/code/commits/repos, run_watch; read ops need `read`, mutations `exec`. packages/coding-agent/src/tools/gh.ts:64
- [x] WEB-379 (P2) `repo` is `[host/]owner/repo` (GHE hosts); a full PR/issue URL wins over `repo` (a conflicting one errors). packages/coding-agent/src/tools/gh-common.ts:15
- [x] WEB-380 (P2) `repo_view`: description, default branch, visibility, viewer permission, language, stars, forks, topics, state. packages/coding-agent/src/tools/gh-view.ts:235
- [x] WEB-381 (P2) `file_read`: numbered `N|line`, path suffix `:a-b`, `:a-`, `:-N` ("Invalid line range …", "[Line N is beyond end of file (T lines total).]", "[Showing lines a-b of T]", "[File is empty.]"); images returned as images; binaries/oversize point to the web URL. packages/coding-agent/src/tools/gh.ts:61
- [x] WEB-382 (P2) `file_read` of a directory lists `[dir|file] name` (≤1000, "may be truncated"); line ranges on directories and absolute paths are refused. packages/coding-agent/src/tools/gh.ts:95
- [x] WEB-383 (P2) `pr_create`: `title` required unless `fill` (exclusive with title/body), `head` defaults to the current branch, error adds a fork hint ("retry with head=\"owner:branch\""). packages/coding-agent/src/tools/gh-pr-checkout.ts:455
- [x] WEB-384 (P2) `pr_update`: title, body, base, reviewer, assignee, label, draft toggle, state; "pr_update requires at least one field to update"; partial failure lists what was already applied. packages/coding-agent/src/tools/gh-pr-checkout.ts:575
- [x] WEB-385 (P2) `pr_checkout`: one or many PRs into dedicated git worktrees (never the working tree), reuses an existing one, fork remotes `fork-<owner>`, push metadata in branch config; an existing branch elsewhere needs `force=true`; all failing → one combined error; fetch timeout 30 min. packages/coding-agent/src/tools/gh-pr-checkout.ts:196
- [x] WEB-386 (P2) `pr_push` needs a prior checkout ("branch <b> has no PR push metadata; check it out via op: pr_checkout first"), supports `forceWithLease`. packages/coding-agent/src/tools/gh-pr-checkout.ts:128
- [x] WEB-387 (P2) `search_*`: limit default 10, max 50; `repo` defaults to the checkout unless the query has repo:/org:/user:; `search_repos` ignores `repo`. packages/coding-agent/src/tools/gh-search.ts:26
- [x] WEB-388 (P2) `since`/`until` (`3d`, `12h`, `2w`, `mo`, `y`, ISO date/datetime) with `dateField` created|updated become qualifiers; query optional then; `search_code` rejects them and notes that OR is literal. packages/coding-agent/src/tools/gh-search.ts:35
- [x] WEB-389 (P2) `run_watch`: a `run` id/URL or all runs for the HEAD commit; polls 3 s then 15 s after 60 s; no runs after 90 s → explanation; 5 poll failures; rate limits tolerated; progress streams to the UI. packages/coding-agent/src/tools/gh-run-watch.ts:31
- [x] WEB-390 (P2) First job failure: wait 5 s for concurrent ones, show the last 15 lines (`tail` ≤200) per failed job, save full logs as a session artifact; success waits once more for late runs. packages/coding-agent/src/tools/gh-run-watch.ts:36
- [x] WEB-391 (P2) `issue://` / `pr://` (and `…/owner/repo`) list: `?state=&limit=&author=&label=`, default 30, max 100, errors for unknown parameter, state or limit. packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:42
- [x] WEB-392 (P2) `pr://<n>/diff` lists files, `/diff/<i>` one file (1-indexed), `/diff/all` everything; >3000 files refused; "Diff revision changed while fetching; try again.". packages/coding-agent/src/tools/gh-pr-diff.ts:6
- [x] WEB-393 (P2) SQLite view cache keyed by auth identity, repo, kind, number, comments; `github.cache.enabled` true, `softTtlSec` 300 (15 s for open items), `hardTtlSec` 604800; refresh failure serves "WARNING: showing cached content from …; live refresh failed", else "Cached: …"; DB failures mean no cache. packages/coding-agent/src/tools/github-cache.ts:1
- [x] WEB-394 (P2) `gh`/`glab` issue/PR mutations in a bash command invalidate the rows before running; a successful `git push` drops that repo's PR rows. packages/coding-agent/src/tools/gh-cache-invalidation.ts:1
- [ ] WEB-395 (P3) `?at=<generation>` reads a pinned diff snapshot (used by `/review`); expired or other-account → "… is not available: the pinned snapshot expired, …". packages/coding-agent/src/internal-urls/issue-pr-protocol.ts:275 — built and tested in web, nothing calls it yet.
- [ ] WEB-396 (P3) Listed and viewed items feed an index used for `#123` autocomplete (200 newest per repo). packages/coding-agent/src/tools/github-cache.ts:322 — built and tested in web, nothing calls it yet.

### gitlab

- [x] WEB-397 (P2) Tool `gitlab` (discoverable) when `gitlab.enabled` (default false) and `glab` is installed (`GLAB_NO_PROMPT=1`, no update check); install and `glab auth login [--hostname h]` errors. packages/coding-agent/src/utils/gitlab.ts:15
- [x] WEB-398 (P2) Ops repo_view, file_read, issue_view, search_mrs/issues/code/commits/projects, mr_discussions, pipeline_list/view/watch, job_log are `read`; mr_create/update/checkout/push/note/discussion_resolve, job_retry, ci_lint are `exec`. packages/coding-agent/src/tools/gl.ts:61
- [x] WEB-399 (P2) `repo` `[host/]group…/project` with nested groups; `group` for search scoping ("repo and group are mutually exclusive."); identifiers accept IID, `!IID`, `#IID`, URL or branch. packages/coding-agent/src/tools/gl-common.ts:45
- [x] WEB-400 (P2) `repo_view` (README cut at 4000 chars), `file_read` (directory listing ≤1000), `issue_view`. packages/coding-agent/src/tools/gl-view.ts:22
- [x] WEB-401 (P2) `mr_create` never pushes, `fill` exclusive with title/body; `mr_update` needs a field. packages/coding-agent/src/tools/gl-mr.ts:47
- [x] WEB-402 (P2) `mr_discussions` (state unresolved|resolved|all, noteType diff|general|system|all, system hidden by default, path filter). packages/coding-agent/src/tools/gl-mr.ts:185
- [x] WEB-403 (P2) `mr_note`: reply by `discussionId` (≥8-char prefix), diff comment (`path` with `line`/`oldLine`, not internal), or general note; `mr_discussion_resolve`. packages/coding-agent/src/tools/gl-mr.ts:245
- [x] WEB-404 (P2) `mr_checkout`/`mr_push` with worktrees and push metadata, refusing a remote without push URL. packages/coding-agent/src/tools/gl-mr-checkout.ts:318
- [x] WEB-405 (P2) Searches with state sets (MR opened|closed|merged|all), dates validated, code search rejects dates. packages/coding-agent/src/tools/gl-search.ts:20
- [x] WEB-406 (P2) `pipeline_list/view/watch`: defaults to the branch's open MR head pipeline; watch ignores `allow_failure`, fails fast, saves up to 20 failed traces (4 at a time). packages/coding-agent/src/tools/gl-ci.ts:38
- [x] WEB-407 (P2) `job_log` tail default 200, max 2000, section markers stripped; `job_retry`; `ci_lint` (`dryRun`, `includeJobs`, config path not starting with `-`). packages/coding-agent/src/tools/gl-ci.ts:38
- [x] WEB-408 (P2) `mr://` list, `mr://<iid>` (`?comments=0&unresolved=1`), `/diff`, `/diff/<i>`, `/diff/all`, same cache; invalid forms list the accepted ones; old glab → "upgrade glab". packages/coding-agent/src/internal-urls/mr-protocol.ts:16

## Gaps

- Large files were only searched, not read through: browser tab worker, supervisor, interactions, launch and the Tern, cmux and relay bridge code; computer worker and the native desktop crate; most search providers; the media routing files; GitHub and GitLab op files; live controller and transport; TTS and STT workers.
- Several site handlers are described from their doc comments only.
- The browser-relay extension sources, most upstream tests and `crates/voice` device backends were not read; rows for them are coarse.
- `read` on audio and video files and the `git://` handler were left to other areas.
- Sister-port and Blood reuse was judged from file names and header comments.
- `docs/port/DECISIONS.md` did not exist when this was written.
