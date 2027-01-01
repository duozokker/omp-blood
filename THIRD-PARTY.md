# Third-party parts

omp-blood is a rewrite of oh-my-pi in Blood and is under the [MIT License](LICENSE). It contains code, tables, texts and data of others. The tables name each part, its licence and where it lies. Below them stands the text of each licence once, with the copyright lines it covers.

- "not stated" means: neither the source nor oh-my-pi says it. Nothing was guessed.
- "Changed" says whether the part differs from its source.
- † marks a place that comes with another branch and may be missing in the commit you read.
- Blood's standard library and the packages in `package.lock` are not in this repository. A built program contains them too; their notices are in `THIRD-PARTY-NOTICES.md` of [Blood](https://github.com/anomalyco/blood).

134 parts.

## oh-my-pi and its sister projects

| Part | Version or commit | Licence | Copyright | Source | Where | Changed |
| --- | --- | --- | --- | --- | --- | --- |
| oh-my-pi | 19.9.1, commit ec57302d | [MIT License](#mit-license) | Copyright (c) 2025 Mario Zechner<br>Copyright (c) 2025-2026 Can Bölük<br>Copyright (c) 2026 Stencil Labs, Inc. | https://github.com/can1357/oh-my-pi | everywhere; its files word for word in `packages/**/assets/`, its answers in `packages/**/testdata/`, bundled JavaScript in `packages/ext/assets/bundled/` and `packages/code/eval/assets/host.mjs` | rewritten in Blood; most assets unchanged, scripts for pages and the extension host adapted or bundled |
| hermes-agent-blood (port of hermes-agent) | not stated | [MIT License](#mit-license) | Copyright (c) 2025 Nous Research | https://github.com/NousResearch/hermes-agent (the original) | `packages/tui/math.blood`, `packages/tui/line.blood`, `packages/tui/color.blood`, `packages/core/beside.blood`, `packages/core/json.blood`, `packages/config/edit.blood`, `packages/config/yaml.blood`, `packages/shell/proc.blood`, and tests beside them | yes: renamed, partly rewritten |
| hermes-agent: sign-in to xAI | not stated | [MIT License](#mit-license) | Copyright (c) 2025 Nous Research | https://github.com/NousResearch/hermes-agent | the `xai-oauth` rules in `packages/catalog/assets/rules.json` and `packages/auth/policy_data.blood` | yes, by oh-my-pi |
| llm-git | not stated | [MIT License](#mit-license) | Copyright (c) 2025 can1357 \<me@can.ac\> | https://github.com/can1357/llm-git | `packages/git/conventional/`, `packages/git/assets/conventional-*` | yes, by oh-my-pi; then rewritten in Blood |

## Code from Blood

| Part | Version or commit | Licence | Copyright | Source | Where | Changed |
| --- | --- | --- | --- | --- | --- | --- |
| bjq | v0.0.28, commit c3b7430d1 | [MIT License](#mit-license) | Copyright (c) 2026 Anomaly | https://github.com/anomalyco/blood (`apps/bjq`) | `packages/jq/` (its licence also in `packages/jq/LICENSE`) | a few files: made a library, messages of jq 1.8 |
| tree_sitter | v0.0.28, commit c3b7430d1 | [MIT License](#mit-license) | Copyright (c) 2026 Anomaly | https://github.com/anomalyco/blood (`pkg/tree_sitter`) | `packages/syntax/engine/` | yes: error recovery and more external scanners |
| bgrep: table of file types | v0.0.28, commit c3b7430d1 | [MIT License](#mit-license) | Copyright (c) 2026 Anomaly | https://github.com/anomalyco/blood (`apps/bgrep`) | `packages/shell/tools/types.blood` | layout only |

## Programs and libraries rewritten in Blood

| Part | Version or commit | Licence | Copyright | Source | Where | Changed |
| --- | --- | --- | --- | --- | --- | --- |
| uutils coreutils | 0.8.0 | [MIT License](#mit-license) | Copyright (c) uutils developers | https://github.com/uutils/coreutils | `packages/shell/tools/`: `cat`, `cksum` and the digests, `cp`, `cut`, `date`, `head`, `ln`, `ls`, `mv`, `rm`, `seq`, `sort`, `stat`, `tail`, `tr`, `uniq`, `wc` and the small tools | yes, by oh-my-pi; then rewritten in Blood |
| uutils findutils | 0.8.0 (xargs); find: not stated | [MIT License](#mit-license) | Copyright (c) Google Inc.<br>Copyright (c) uutils developers | https://github.com/uutils/findutils | `packages/shell/tools/find.blood`, `find_parse.blood`, `xargs.blood` | yes, by oh-my-pi; then rewritten in Blood |
| uutils sed | 0.1.1 | [MIT License](#mit-license) | Copyright (c) 2025 Diomidis Spinellis | https://github.com/uutils/sed | `packages/shell/tools/sed.blood`, `sed_parse.blood` | yes, by oh-my-pi; then rewritten in Blood |
| GoAWK | 1.32.0 | [MIT License](#mit-license) | Copyright (c) 2022 Ben Hoyt | https://github.com/benhoyt/goawk | `packages/shell/tools/awk.blood`, `awk_parse.blood`, `awk_eval.blood` | yes, by oh-my-pi; then rewritten in Blood |
| ripgrep: table of file types | not stated | [MIT License](#mit-license) | Copyright (c) 2015 Andrew Gallant | https://github.com/BurntSushi/ripgrep | `packages/shell/tools/types.blood` | layout only |
| jq: help text | 1.8.2 | [MIT License](#mit-license) | jq is copyright (C) 2012 Stephen Dolan | https://github.com/jqlang/jq | `packages/jq/assets/help.txt` | no |
| RTK | commit 878af7de (pytest); filter files: not stated | [Apache License 2.0](#apache-license-20) | Copyright 2024 rtk-ai and rtk-ai Labs | https://github.com/rtk-ai/rtk | `packages/shell/minimizer/python.blood`, parts of the Maven, RSpec and RuboCop filters beside it, the files in `packages/shell/minimizer/assets/defs/` that name it, and `packages/shell/minimizer/defs_data.blood` | yes, by oh-my-pi; then rewritten in Blood |
| markit-ai | not stated | [MIT License](#mit-license) | Copyright (c) 2026 Michael Liv | https://github.com/shift-labs-ai/markit | `packages/files/documents/docx.blood`, `pptx.blood`, `xlsx.blood`, `epub.blood` | yes, by oh-my-pi; then rewritten in Blood |
| Mnemosyne | not stated | [MIT License](#mit-license) | Copyright (c) 2026 Abdias J | https://github.com/mnemosyne-oss/mnemosyne | the `mnemopi` memory in `packages/memory/`, with its word lists in `words_data.blood` | yes, by oh-my-pi; then rewritten in Blood |
| ast-grep | 0.41.1 | [MIT License](#mit-license) | Copyright (c) 2022 Herrington Darkholme | https://github.com/ast-grep/ast-grep | `packages/syntax/pattern.blood`, `template.blood`, `languages.blood` | yes, rewritten in Blood |
| tree-sitter | 0.26.13 | [MIT License](#mit-license) | Copyright (c) 2018 Max Brunsfeld | https://github.com/tree-sitter/tree-sitter | `packages/syntax/engine/` (`recover.blood` and the weighing of errors in `tree.blood`) | yes, rewritten in Blood |
| Wyhash of the Zig standard library | not stated | [MIT License](#mit-license) | Copyright (c) Zig contributors | https://github.com/ziglang/zig | `packages/util/bun_hash.blood` | yes, rewritten in Blood |

## The shell and GNU bash

oh-my-pi publishes its shell under the MIT License, and says in its sources that parts of it are ports of GNU bash 5.3. GNU bash is under the GNU General Public License, version 3 or later (Copyright (C) Free Software Foundation, Inc., https://www.gnu.org/software/bash/, licence text at https://www.gnu.org/licenses/gpl-3.0.html). oh-my-pi names these parts:

- tokens and words of the parser: `read_token`, `special_case_tokens`, `read_token_word` and the rules of quoting
- printing functions: `print_cmd.c`
- matching patterns: `lib/glob/sm_loop.c`; expanding file names: `glob_filename`, `glob_vector`; the operand of `=~`
- `test` and `[`: `test.c`

The shell of omp-blood, `packages/shell/bash/`, was written in Blood after oh-my-pi's shell, not after the sources of GNU bash. It repeats the synopses and messages of bash that a person sees, such as `exec [-cl] [-a name] [command [argument ...]] [redirection ...]`, but not the help texts that oh-my-pi's shell has. The notice of GNU bash was missing in oh-my-pi and is given here. Whether these parts are a work based on GNU bash, so that the GPL applies to them and to a program built with them, is not settled. If you pass omp-blood on and this matters to you, have it checked.

## Parse tables of tree-sitter grammars

| Part | Version or commit | Licence | Copyright | Source | Where | Changed |
| --- | --- | --- | --- | --- | --- | --- |
| tree-sitter-bash | 0.25.1 | [MIT License](#mit-license) | Copyright (c) 2017 Max Brunsfeld | https://github.com/tree-sitter/tree-sitter-bash | `packages/syntax/tables/bash.blood`; scanner in `engine/scan_bash.blood` | table converted to Blood's format |
| tree-sitter-c | 0.24.2 | [MIT License](#mit-license) | Copyright (c) 2014 Max Brunsfeld | https://github.com/tree-sitter/tree-sitter-c | `packages/syntax/tables/c.blood` | table converted to Blood's format |
| tree-sitter-cpp | 0.23.4 | [MIT License](#mit-license) | Copyright (c) 2014 Max Brunsfeld | https://github.com/tree-sitter/tree-sitter-cpp | `packages/syntax/tables/cpp.blood`; scanner in `engine/scan_native.blood` | table converted to Blood's format |
| tree-sitter-css | 0.25.0 | [MIT License](#mit-license) | Copyright (c) 2018 Max Brunsfeld | https://github.com/tree-sitter/tree-sitter-css | `packages/syntax/tables/css.blood`; scanner in `engine/scan_web.blood` | table converted to Blood's format |
| tree-sitter-go | 0.25.0, with changes of oh-my-pi | [MIT License](#mit-license) | Copyright (c) 2014 Max Brunsfeld | https://github.com/tree-sitter/tree-sitter-go | `packages/syntax/tables/go.blood` | table converted to Blood's format |
| tree-sitter-html | 0.23.2 | [MIT License](#mit-license) | Copyright (c) 2014 Max Brunsfeld | https://github.com/tree-sitter/tree-sitter-html | `packages/syntax/tables/html.blood`; scanner in `engine/scan_web.blood` | table converted to Blood's format |
| tree-sitter-java | 0.23.5 | [MIT License](#mit-license) | Copyright (c) 2017 Ayman Nadeem | https://github.com/tree-sitter/tree-sitter-java | `packages/syntax/tables/java.blood` | table converted to Blood's format |
| tree-sitter-javascript | 0.25.0 | [MIT License](#mit-license) | Copyright (c) 2014 Max Brunsfeld | https://github.com/tree-sitter/tree-sitter-javascript | `packages/syntax/tables/javascript.blood`; scanner in `engine/scanner.blood` | table converted to Blood's format |
| tree-sitter-json | 0.24.8 | [MIT License](#mit-license) | Copyright (c) 2014 Max Brunsfeld | https://github.com/tree-sitter/tree-sitter-json | `packages/syntax/tables/json.blood` | table converted to Blood's format |
| tree-sitter-python | 0.25.0 | [MIT License](#mit-license) | Copyright (c) 2016 Max Brunsfeld | https://github.com/tree-sitter/tree-sitter-python | `packages/syntax/tables/python.blood`; scanner in `engine/scan_python.blood` | table converted to Blood's format |
| tree-sitter-rust | 0.24.2 | [MIT License](#mit-license) | Copyright (c) 2017 Maxim Sokolov | https://github.com/tree-sitter/tree-sitter-rust | `packages/syntax/tables/rust.blood`; scanner in `engine/scan_native.blood` | table converted to Blood's format |
| tree-sitter-toml-ng | 0.7.0 | [MIT License](#mit-license) | Copyright (c) Ika \<ikatyang@gmail.com\> (https://github.com/ikatyang) | https://github.com/tree-sitter-grammars/tree-sitter-toml | `packages/syntax/tables/toml.blood`; scanner in `engine/scan_native.blood` | table converted to Blood's format |
| tree-sitter-typescript | 0.23.2 | [MIT License](#mit-license) | Copyright (c) 2017 Max Brunsfeld | https://github.com/tree-sitter/tree-sitter-typescript | `packages/syntax/tables/typescript.blood` and `tsx.blood`; scanner in `engine/scan_web.blood` | table converted to Blood's format |

## JavaScript in bundles

| Part | Version or commit | Licence | Copyright | Source | Where | Changed |
| --- | --- | --- | --- | --- | --- | --- |
| react | 19.3.1 | [MIT License](#mit-license) | Copyright (c) Meta Platforms, Inc. and affiliates. | https://github.com/react/react | `packages/session/assets/stats/index.js`, packed in `packages/session/stats_page.blood` | bundled and minified |
| react-dom | 19.3.1 | [MIT License](#mit-license) | Copyright (c) Meta Platforms, Inc. and affiliates. | https://github.com/react/react | `packages/session/assets/stats/index.js`, packed in `packages/session/stats_page.blood` | bundled and minified |
| scheduler | 0.28.0 | [MIT License](#mit-license) | Copyright (c) Meta Platforms, Inc. and affiliates. | https://github.com/react/react | `packages/session/assets/stats/index.js`, packed in `packages/session/stats_page.blood` | bundled and minified |
| lucide-react | 1.79.0 | [ISC License](#isc-license) | Copyright (c) 2026 Lucide Icons and Contributors | https://github.com/lucide-icons/lucide | `packages/session/assets/stats/index.js`, packed in `packages/session/stats_page.blood` | bundled and minified |
| Feather (icons within Lucide) | not stated | [MIT License](#mit-license) | Copyright (c) 2013-present Cole Bemis | https://github.com/feathericons/feather | `packages/session/assets/stats/index.js`, packed in `packages/session/stats_page.blood` | yes, by Lucide |
| @babel/parser | 8.1.9 | [MIT License](#mit-license) | Copyright (C) 2012-2014 by various contributors (see AUTHORS) | https://github.com/babel/babel | `packages/code/eval/assets/host.mjs`, packed in `packages/code/eval/packed.blood`; † `packages/web/browser/assets/tab-host.mjs` | bundled and minified |
| Playwright: ARIA snapshot | 1.61.0 | [Apache License 2.0](#apache-license-20) | Copyright (c) Microsoft Corporation<br>Portions Copyright (c) Microsoft Corporation.<br>Portions Copyright 2017 Google Inc. | https://github.com/microsoft/playwright | `packages/web/browser/assets/page-kit.js`, packed in `packages/web/browser/packed.blood` | bundled and minified by oh-my-pi |
| puppeteer-core | 25.18.1 | [Apache License 2.0](#apache-license-20) | Copyright 2017 Google Inc. | https://github.com/puppeteer/puppeteer | `packages/web/browser/assets/page-kit.js`, packed in `packages/web/browser/packed.blood` (selectors); start arguments in `packages/web/browser/launch.blood`, presets in `state.blood`; † `packages/web/browser/assets/tab-host.mjs` | yes: rewritten; in the bundle with the patch of oh-my-pi |
| mitt | 3.0.1 | [MIT License](#mit-license) | Copyright (c) 2021 Jason Miller | https://github.com/developit/mitt | † `packages/web/browser/assets/tab-host.mjs`, within puppeteer-core | bundled and minified |
| RxJS | not stated (puppeteer-core asks for ^7.8.2) | [Apache License 2.0](#apache-license-20) | Copyright (c) 2015-2018 Google, Inc., Netflix, Inc., Microsoft Corp. and contributors | https://github.com/ReactiveX/rxjs | † `packages/web/browser/assets/tab-host.mjs`, within puppeteer-core | bundled and minified |
| parsel-js | 1.2.3 | [MIT License](#mit-license) | Copyright (c) 2020 Lea Verou | https://github.com/LeaVerou/parsel | † `packages/web/browser/assets/tab-host.mjs`, within puppeteer-core | bundled and minified |
| axe-core | 4.14.1 | [Mozilla Public License 2.0](#mozilla-public-license-20) | Copyright (c) 2015 - 2026 Deque Systems, Inc. | https://github.com/dequelabs/axe-core/tree/v4.14.1 and https://registry.npmjs.org/axe-core/-/axe-core-4.14.1.tgz | † `packages/web/browser/assets/` | no |

## Texts, tables and data

| Part | Version or commit | Licence | Copyright | Source | Where | Changed |
| --- | --- | --- | --- | --- | --- | --- |
| OpenAI Codex | not stated | [Apache License 2.0](#apache-license-20) | Copyright 2025 OpenAI | https://github.com/openai/codex | `packages/files/edit/assets/apply_patch.lark`, `apply_patch.md`; `goals/goal-budget-limit.md` in `packages/prompt/assets/prompts/` | grammar: no; prompts: yes, by oh-my-pi |
| claude-api skill (build-eval, eval-audit, hillclimb) | not stated | [Apache License 2.0](#apache-license-20) | Copyright 2026 Anthropic, PBC. | https://github.com/anthropics/skills | `packages/prompt/assets/prompts/tools/ratchet.md`, packed in `packages/prompt/tools_data.blood` | yes, by oh-my-pi |
| unique-names-generator: word lists | not stated | [MIT License](#mit-license) | Copyright (c) 2018-2022 AndreaSonny \<andreasonny83@gmail.com\> (https://github.com/andreasonny83) | https://github.com/andreasonny83/unique-names-generator | `packages/tasks/name_words.blood` | layout only |
| models.dev: facts about models | not stated | [MIT License](#mit-license) | Copyright (c) 2025 models.dev | https://github.com/anomalyco/models.dev | `packages/catalog/assets/models.json`, packed in `packages/catalog/assets.blood` | yes, merged with other sources by oh-my-pi |
| emoji names | not stated | not stated | not stated | not stated; taken from oh-my-pi, most names are those of https://github.com/github/gemoji | `packages/ui/assets/emojis.json`, `packages/ui/emoji_data.blood` | no |
| Adobe Glyph List For New Fonts | not stated | [BSD 3-Clause License](#bsd-3-clause-license) | Copyright 2002-2019 Adobe (http://www.adobe.com/). | https://github.com/adobe-type-tools/agl-aglfn | `packages/files/documents/pdf_tables.blood` | layout only |
| widths of the standard PDF fonts | not stated | not stated | not stated | not stated | `packages/files/documents/pdf_tables.blood` | not stated |
| DejaVu Sans Mono | 2.37 | [DejaVu Fonts License](#dejavu-fonts-license) | Copyright (c) 2003 by Bitstream, Inc. All Rights Reserved.<br>Copyright (c) 2006 by Tavmjong Bah. All Rights Reserved. | https://dejavu-fonts.github.io/ | `packages/memory/assets/dejavu-sans-mono.ttf.zst`, in base64 in `packages/memory/archive_assets.blood` | yes: fewer characters, no hinting |
| word counts `count_1w` and `count_2w` | not stated | not stated for the data; the code beside it is under the [MIT License](#mit-license) | Code copyright (c) 2008-2009 by Peter Norvig | https://norvig.com/ngrams/ (derived from the Google Web Trillion Word Corpus, distributed by the Linguistic Data Consortium) | `packages/memory/prior_data.blood` | yes: the 150,000 most frequent words, packed by oh-my-pi |
| list of dictionary words | not stated | not stated | not stated | not stated; `/usr/share/dict/words` of the computer oh-my-pi packed it on | `packages/memory/prior_data.blood` | yes: packed by oh-my-pi |
| Unicode Character Database | 16.0 | [Unicode License V3](#unicode-license-v3) | Copyright © 1991-2026 Unicode, Inc. | https://www.unicode.org/Public/16.0.0/ucd/ | `packages/util/tokens/classes.blood`, `claude_class.blood`, `nfc_tables.blood`; `packages/util/width_data.blood`, `packages/ext/assets/widths.mjs`; `packages/memory/fold_data.blood` (version not stated) | yes, tables generated from it |
| xutf: widths of characters | 2.4.1 | [MIT License](#mit-license) | Copyright (c) 2026 Can Bölük | https://github.com/can1357/xutf | `packages/util/width_data.blood`, `packages/ext/assets/widths.mjs` | yes, tables generated from its answers |

## Vocabularies of tokenizers

| Part | Version or commit | Licence | Copyright | Source | Where | Changed |
| --- | --- | --- | --- | --- | --- | --- |
| ctok | 1.0.0, commit df3b59b5 | [MIT License](#mit-license) | Copyright (c) 2026 Sander Land<br>Copyright (c) 2026 Can Bölük and the omp contributors<br>Copyright (c) 2026 Stencil Labs, Inc. | https://github.com/sanderland/ctok | `packages/util/tokens/ctok_v3.blood`, `ctok_v4_7.blood`, `claude*.blood` (licence also in `LICENSE.ctok`) | vocabulary repacked by oh-my-pi; here in base64 |
| tiktoken: `cl100k_base`, `o200k_base` | not stated | [MIT License](#mit-license) (of the library; for the files themselves not stated) | Copyright (c) 2022 OpenAI, Shantanu Jain | https://github.com/openai/tiktoken | `packages/util/tokens/cl100k_base.blood`, `o200k_base.blood` | repacked by oh-my-pi; here in base64 |
| DeepSeek V4 | not stated | [MIT License](#mit-license) | Copyright (c) 2023 DeepSeek | https://huggingface.co/deepseek-ai | `packages/util/tokens/deepseek3.blood` | repacked by oh-my-pi; here in base64 |
| GLM-5 | not stated | [MIT License](#mit-license) (named on the model page) | not stated | https://huggingface.co/zai-org/GLM-5 | `packages/util/tokens/glm5.blood` | repacked by oh-my-pi; here in base64 |
| Kimi K2, the same as in Kimi K3 | not stated | [Modified MIT License of Kimi K2](#modified-mit-license-of-kimi-k2); [Kimi K3 License](#kimi-k3-license) | Copyright (c) 2025 Moonshot AI<br>Copyright (c) 2026 Moonshot AI | https://huggingface.co/moonshotai | `packages/util/tokens/kimi_k2.blood` | repacked by oh-my-pi; here in base64 |
| Muse Glimmer 30B, the same as in Llama 4 | revision 1297fd7d | [Apache License 2.0](#apache-license-20) | Copyright Meta Platforms, Inc. | https://huggingface.co/meta-models/Muse-Glimmer-30B | `packages/util/tokens/llama4.blood` | repacked by oh-my-pi; here in base64 |
| MiniMax-M1-80k | revision 8d1494b1 | [Apache License 2.0](#apache-license-20) | Copyright 2025 MiniMax | https://huggingface.co/MiniMaxAI/MiniMax-M1-80k | `packages/util/tokens/minimax.blood` | repacked by oh-my-pi; here in base64 |
| Qwen2.5-7B-Instruct | revision a09a3545 | [Apache License 2.0](#apache-license-20) | Copyright 2024 Alibaba Cloud | https://huggingface.co/Qwen/Qwen2.5-7B-Instruct | `packages/util/tokens/qwen2.blood` | repacked by oh-my-pi; here in base64 |
| Qwen3.8-27B | not stated | [Apache License 2.0](#apache-license-20) | Copyright 2026 Alibaba Cloud | https://huggingface.co/Qwen/Qwen3.8-27B | `packages/util/tokens/qwen3.blood` | repacked by oh-my-pi; here in base64 |

## Grammars of the highlighter

| Part | Version or commit | Licence | Copyright | Source | Where | Changed |
| --- | --- | --- | --- | --- | --- | --- |
| sublimehq/Packages: Markdown, Rust, Git Ignore and the default grammars of Sublime Text | not stated | [Sublime HQ notice](#sublime-hq-notice); Rust: [MIT License](#mit-license) | not stated | https://github.com/sublimehq/Packages | † `packages/tui/grammars/data.blood` | compiled |
| TypeScript, TypeScriptReact (also in bat) | not stated | [Apache License 2.0](#apache-license-20) | not stated | https://github.com/microsoft/TypeScript-TmLanguage | † `packages/tui/grammars/data.blood` | compiled |
| Gleam | not stated | [Apache License 2.0](#apache-license-20) | copyright Cora Grant | https://github.com/digitalcora/sublime-text-gleam | † `packages/tui/grammars/data.blood` | compiled |
| Kotlin | not stated | Unlicense (public domain) | not stated | https://github.com/guille/sublime-kotlin | † `packages/tui/grammars/data.blood` | compiled |
| Mermaid | not stated | [MIT License](#mit-license) | copyright (c) 2017 Peng Wang | https://github.com/SublimeText/Mermaid | † `packages/tui/grammars/data.blood` | compiled |
| two-face, which packs the grammars of bat | 0.5.3, bat 0.27.0 | [MIT License](#mit-license) | Copyright (c) 2023-2025 The `two-face` developers (https://codeberg.org/CosmicHarper/two-face). | https://codeberg.org/CosmicHarper/two-face | † `packages/tui/grammars/data.blood` | compiled |
| AWK | not stated | [MIT License](#mit-license) | Copyright (c) 2012-2014 John Nilsson | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Ada | not stated | [MIT License](#mit-license) | Copyright (c) 2020 Simon Rowe | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Apache | not stated | [BSD 2-Clause License](#bsd-2-clause-license) | Copyright (c) 2012, Colin T.A. Gray | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| AsciiDoc | not stated | [MIT License](#mit-license) | Copyright 2014 Matt Neuburg \<http://www.apeth.net/matt/default.html\><br>Copyright 2015 Jakub Jirutka \<jakub@jirutka.cz\> and the Asciidoctor Project. | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| CFML | not stated | [MIT License](#mit-license) | Copyright (c) 2015 | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| CMake | not stated | [MIT License](#mit-license) | Copyright (c) 2012-2020 The Sublime CMake authors | https://github.com/zyxar/Sublime-CMakeLists | † `packages/tui/grammars/data.blood` | compiled |
| COBOL | not stated | [BSD 2-Clause License](#bsd-2-clause-license) | Copyright (c) 2012, Colin T.A. Gray | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| CUE | not stated | [MIT License](#mit-license) | Original Work Copyright (c) 2019-2020 Andrew Hodges<br>Current Work and Modifications Copyright (c) 2020-present The CUE Authors | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Caddy | not stated | [Apache License 2.0](#apache-license-20) | not stated | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| CoffeeScript | not stated | [MIT License](#mit-license) | Copyright (c) 2019 sustained | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Crontab | not stated | [MIT License](#mit-license) | Copyright (c) 2018 Varun Nayyar<br>Copyright (c) 2019 Michael Lyons | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Crontab/cron descriptor | not stated | [MIT License](#mit-license) | Copyright (c) 2016 Adam Schubert | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Crystal | not stated | [Apache License 2.0](#apache-license-20) | Copyright 2014-2015 Manas Technology Solutions. | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Dart | not stated | [MIT License](#mit-license) | Copyright (c) 2020 | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Docker | not stated | [MIT License](#mit-license) | Copyright 2014 Asbjorn Enge | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| DotENV | not stated | [MIT License](#mit-license) | Copyright (c) 2016 Zayn Ali | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Elixir | not stated | [MIT License](#mit-license) | Copyright (c) 2017 Po Chen | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Elm | not stated | [MIT License](#mit-license) | Copyright (c) 2013-2014 Alex Neslusan | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Email | not stated | [MIT License](#mit-license) | Copyright (c) 2020 Mario Zaizar | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Fish | not stated | [MIT License](#mit-license) | Copyright (c) 2017 Phidica Veia | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| GDScript-sublime | not stated | [MIT License](#mit-license) | Copyright (c) 2016 Michael Alexander | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Groff | not stated | [MIT License](#mit-license) | Copyright (c) 2013 carsonoid | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| HTML (Twig) | not stated | [BSD 3-Clause License](#bsd-3-clause-license) | Copyright (c) 2014, Andrew Fricke | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Idris2 | not stated | [Apache License 2.0](#apache-license-20) | not stated | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| JavaScript (Babel) | not stated | [MIT License](#mit-license) | Copyright (c) 2015 Andres Suarez | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Jsonnet | not stated | [Apache License 2.0](#apache-license-20) | not stated | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Julia | not stated | [MIT License](#mit-license) | Copyright (c) 2016-2021 Viktor Qvarfordt and other contributors | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| LLVM | not stated | [MIT License](#mit-license) | Copyright (c) 2013 Peter Zotov  \<whitequark@whitequark.org\> | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Lean | not stated | [Apache License 2.0](#apache-license-20) | not stated | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| MediaWiki | not stated | [MIT License](#mit-license) | Copyright (c) 2012 Anton S. Gnidenko (aka tosher) | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| NSIS | not stated | [Apache License 2.0](#apache-license-20) | Copyright 2014 Sublime HQ Pty Ltd | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Nginx | not stated | [MIT License](#mit-license) | Copyright (c) 2014 Brandon Wamboldt | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Ninja | not stated | [MIT License](#mit-license) | Copyright (c) 2015 K. Adam Christensen | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Nix | not stated | [MIT License](#mit-license) | Copyright (c) 2016 Wout Mertens | https://github.com/wmertens/sublime-nix | † `packages/tui/grammars/data.blood` | compiled |
| Org mode | not stated | [BSD 2-Clause License](#bsd-2-clause-license) | Copyright (c) 2014, Jez Cope | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| PowerShell | not stated | [MIT License](#mit-license) | Copyright (c) Microsoft Corporation | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Protobuf | not stated | [MIT License](#mit-license) | Copyright (c) 2013-2014 Yuxi Evan You | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Puppet | not stated | [MIT License](#mit-license) | Copyright (c) 2014 Peter Souter | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| PureScript | not stated | [MIT License](#mit-license) | Copyright (c) 2024 tellnobody1<br>Copyright (c) 2017 b123400 | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| QML | not stated | [MIT License](#mit-license) | Copyright (c) 2013 Sergey Kozlov | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Robot | not stated | [MIT License](#mit-license) | Copyright (c) 2016 Andriy Hrytskiv Tatu Aalto | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| SCSS Sass | not stated | [MIT License](#mit-license) | Copyright (c) 2018 Koen Lageveen | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| SLS | not stated | [Apache License 2.0](#apache-license-20) | Copyright 2014-2015 SaltStack Team | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Slim | not stated | [MIT License](#mit-license) | Copyright (c) 2014 Slim Team | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| SmartVHDL | not stated | [Apache License 2.0](#apache-license-20) | Copyright 2014 Clams | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Stylus | not stated | [MIT License](#mit-license) | Copyright (c) 2011-2013 Billy Moon \<billy@itaccess.org\><br>Copyright (c) 2013 Dmitriy Kubyshkin \<dmitriy@kubyshkin.ru\> | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| SublimeEthereum | not stated | [MIT License](#mit-license) | Copyright (c) 2015+ uniqpath | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Svelte | not stated | [MIT License](#mit-license) | Copyright (c) 2018 Cornelius Ukena | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Swift | not stated | [MIT License](#mit-license) | Copyright (c) 2014 Matthew Alexander \<matt@queg.net\> | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| SystemVerilog | not stated | [Apache License 2.0](#apache-license-20) | Copyright 2014 Clams | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| TOML | not stated | [MIT License](#mit-license) | Copyright (c) 2021 Jason Williams | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Terraform | not stated | [MIT License](#mit-license) | Copyright (c) 2016 Alex Louden | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| VimL | not stated | [MIT License](#mit-license) | Copyright (c) 2014 Salvatore Gentile | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Vue | not stated | [MIT License](#mit-license) | Copyright (c) 2013-2016 Evan You | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| Zig | not stated | [MIT License](#mit-license) | Copyright (c) 2018 Jeff Fowler | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| cmd-help | not stated | [MIT License](#mit-license) | Copyright (c) 2022 Víctor González Prieto | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| gnuplot | not stated | [MIT License](#mit-license) | Copyright (c) 2014 hesstobi | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| hosts | not stated | [MIT License](#mit-license) | Copyright (c) 2015 Tijn Schuurmans | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| http-request-response | not stated | [MIT License](#mit-license) | Copyright (c) 2021 Keith Hall | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| sublime-odin | not stated | [MIT License](#mit-license) | Copyright (c) 2019 Ginger Bill | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| typst-syntax-highlight | not stated | [MIT License](#mit-license) | Copyright (c) 2023 hyrious | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| varlink | not stated | [MIT License](#mit-license) | Copyright (c) 2019 | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |
| vscode-wgsl | not stated | [MIT License](#mit-license) | Copyright (c) 2021 Bartłomiej Maryńczak | part of bat 0.27.0, as two-face 0.5.3 lists it | † `packages/tui/grammars/data.blood` | compiled |

## Notices

The Apache License asks to pass on the NOTICE file of a work.

Playwright:

````text
Playwright
Copyright (c) Microsoft Corporation

This software contains code derived from the Puppeteer project (https://github.com/puppeteer/puppeteer),
available under the Apache 2.0 license (https://github.com/puppeteer/puppeteer/blob/master/LICENSE).
````

OpenAI Codex:

````text
OpenAI Codex
Copyright 2025 OpenAI

This project includes code derived from [Ratatui](https://github.com/ratatui/ratatui), licensed under the MIT license.
Copyright (c) 2016-2022 Florian Dehau
Copyright (c) 2023-2025 The Ratatui Developers
````

# Licence texts

## MIT License

- oh-my-pi: Copyright (c) 2025 Mario Zechner
- oh-my-pi: Copyright (c) 2025-2026 Can Bölük
- oh-my-pi, ctok: Copyright (c) 2026 Stencil Labs, Inc.
- hermes-agent-blood (port of hermes-agent), hermes-agent: sign-in to xAI: Copyright (c) 2025 Nous Research
- llm-git: Copyright (c) 2025 can1357 \<me@can.ac\>
- bjq, tree_sitter, bgrep: table of file types: Copyright (c) 2026 Anomaly
- uutils coreutils, uutils findutils: Copyright (c) uutils developers
- uutils findutils: Copyright (c) Google Inc.
- uutils sed: Copyright (c) 2025 Diomidis Spinellis
- GoAWK: Copyright (c) 2022 Ben Hoyt
- ripgrep: table of file types: Copyright (c) 2015 Andrew Gallant
- jq: help text: jq is copyright (C) 2012 Stephen Dolan
- markit-ai: Copyright (c) 2026 Michael Liv
- Mnemosyne: Copyright (c) 2026 Abdias J
- ast-grep: Copyright (c) 2022 Herrington Darkholme
- tree-sitter, tree-sitter-css: Copyright (c) 2018 Max Brunsfeld
- Wyhash of the Zig standard library: Copyright (c) Zig contributors
- tree-sitter-bash, tree-sitter-typescript: Copyright (c) 2017 Max Brunsfeld
- tree-sitter-c, tree-sitter-cpp, tree-sitter-go, tree-sitter-html, tree-sitter-javascript, tree-sitter-json: Copyright (c) 2014 Max Brunsfeld
- tree-sitter-java: Copyright (c) 2017 Ayman Nadeem
- tree-sitter-python: Copyright (c) 2016 Max Brunsfeld
- tree-sitter-rust: Copyright (c) 2017 Maxim Sokolov
- tree-sitter-toml-ng: Copyright (c) Ika \<ikatyang@gmail.com\> (https://github.com/ikatyang)
- react, react-dom, scheduler: Copyright (c) Meta Platforms, Inc. and affiliates.
- Feather (icons within Lucide): Copyright (c) 2013-present Cole Bemis
- @babel/parser: Copyright (C) 2012-2014 by various contributors (see AUTHORS)
- mitt: Copyright (c) 2021 Jason Miller
- parsel-js: Copyright (c) 2020 Lea Verou
- unique-names-generator: word lists: Copyright (c) 2018-2022 AndreaSonny \<andreasonny83@gmail.com\> (https://github.com/andreasonny83)
- models.dev: facts about models: Copyright (c) 2025 models.dev
- word counts `count_1w` and `count_2w`: Code copyright (c) 2008-2009 by Peter Norvig
- xutf: widths of characters: Copyright (c) 2026 Can Bölük
- ctok: Copyright (c) 2026 Sander Land
- ctok: Copyright (c) 2026 Can Bölük and the omp contributors
- tiktoken: `cl100k_base`, `o200k_base`: Copyright (c) 2022 OpenAI, Shantanu Jain
- DeepSeek V4: Copyright (c) 2023 DeepSeek
- GLM-5: copyright line not stated
- Mermaid: copyright (c) 2017 Peng Wang
- two-face, which packs the grammars of bat: Copyright (c) 2023-2025 The `two-face` developers (https://codeberg.org/CosmicHarper/two-face).
- AWK: Copyright (c) 2012-2014 John Nilsson
- Ada: Copyright (c) 2020 Simon Rowe
- AsciiDoc: Copyright 2014 Matt Neuburg \<http://www.apeth.net/matt/default.html\>
- AsciiDoc: Copyright 2015 Jakub Jirutka \<jakub@jirutka.cz\> and the Asciidoctor Project.
- CFML: Copyright (c) 2015
- CMake: Copyright (c) 2012-2020 The Sublime CMake authors
- CUE: Original Work Copyright (c) 2019-2020 Andrew Hodges
- CUE: Current Work and Modifications Copyright (c) 2020-present The CUE Authors
- CoffeeScript: Copyright (c) 2019 sustained
- Crontab: Copyright (c) 2018 Varun Nayyar
- Crontab: Copyright (c) 2019 Michael Lyons
- Crontab/cron descriptor: Copyright (c) 2016 Adam Schubert
- Dart: Copyright (c) 2020
- Docker: Copyright 2014 Asbjorn Enge
- DotENV: Copyright (c) 2016 Zayn Ali
- Elixir: Copyright (c) 2017 Po Chen
- Elm: Copyright (c) 2013-2014 Alex Neslusan
- Email: Copyright (c) 2020 Mario Zaizar
- Fish: Copyright (c) 2017 Phidica Veia
- GDScript-sublime: Copyright (c) 2016 Michael Alexander
- Groff: Copyright (c) 2013 carsonoid
- JavaScript (Babel): Copyright (c) 2015 Andres Suarez
- Julia: Copyright (c) 2016-2021 Viktor Qvarfordt and other contributors
- LLVM: Copyright (c) 2013 Peter Zotov  \<whitequark@whitequark.org\>
- MediaWiki: Copyright (c) 2012 Anton S. Gnidenko (aka tosher)
- Nginx: Copyright (c) 2014 Brandon Wamboldt
- Ninja: Copyright (c) 2015 K. Adam Christensen
- Nix: Copyright (c) 2016 Wout Mertens
- PowerShell: Copyright (c) Microsoft Corporation
- Protobuf: Copyright (c) 2013-2014 Yuxi Evan You
- Puppet: Copyright (c) 2014 Peter Souter
- PureScript: Copyright (c) 2024 tellnobody1
- PureScript: Copyright (c) 2017 b123400
- QML: Copyright (c) 2013 Sergey Kozlov
- Robot: Copyright (c) 2016 Andriy Hrytskiv Tatu Aalto
- SCSS Sass: Copyright (c) 2018 Koen Lageveen
- Slim: Copyright (c) 2014 Slim Team
- Stylus: Copyright (c) 2011-2013 Billy Moon \<billy@itaccess.org\>
- Stylus: Copyright (c) 2013 Dmitriy Kubyshkin \<dmitriy@kubyshkin.ru\>
- SublimeEthereum: Copyright (c) 2015+ uniqpath
- Svelte: Copyright (c) 2018 Cornelius Ukena
- Swift: Copyright (c) 2014 Matthew Alexander \<matt@queg.net\>
- TOML: Copyright (c) 2021 Jason Williams
- Terraform: Copyright (c) 2016 Alex Louden
- VimL: Copyright (c) 2014 Salvatore Gentile
- Vue: Copyright (c) 2013-2016 Evan You
- Zig: Copyright (c) 2018 Jeff Fowler
- cmd-help: Copyright (c) 2022 Víctor González Prieto
- gnuplot: Copyright (c) 2014 hesstobi
- hosts: Copyright (c) 2015 Tijn Schuurmans
- http-request-response: Copyright (c) 2021 Keith Hall
- sublime-odin: Copyright (c) 2019 Ginger Bill
- typst-syntax-highlight: Copyright (c) 2023 hyrious
- varlink: Copyright (c) 2019
- vscode-wgsl: Copyright (c) 2021 Bartłomiej Maryńczak

sublimehq/Packages: the grammar for Rust comes with this text too, its copyright line is not stated.

````text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
````

## Apache License 2.0

- RTK: Copyright 2024 rtk-ai and rtk-ai Labs
- Playwright: ARIA snapshot: Copyright (c) Microsoft Corporation
- Playwright: ARIA snapshot: Portions Copyright (c) Microsoft Corporation.
- Playwright: ARIA snapshot: Portions Copyright 2017 Google Inc.
- puppeteer-core: Copyright 2017 Google Inc.
- RxJS: Copyright (c) 2015-2018 Google, Inc., Netflix, Inc., Microsoft Corp. and contributors
- OpenAI Codex: Copyright 2025 OpenAI
- claude-api skill (build-eval, eval-audit, hillclimb): Copyright 2026 Anthropic, PBC.
- Muse Glimmer 30B, the same as in Llama 4: Copyright Meta Platforms, Inc.
- MiniMax-M1-80k: Copyright 2025 MiniMax
- Qwen2.5-7B-Instruct: Copyright 2024 Alibaba Cloud
- Qwen3.8-27B: Copyright 2026 Alibaba Cloud
- TypeScript, TypeScriptReact (also in bat), Caddy, Idris2, Jsonnet, Lean: copyright line not stated
- Gleam: copyright Cora Grant
- Crystal: Copyright 2014-2015 Manas Technology Solutions.
- NSIS: Copyright 2014 Sublime HQ Pty Ltd
- SLS: Copyright 2014-2015 SaltStack Team
- SmartVHDL, SystemVerilog: Copyright 2014 Clams

````text
                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

1.  Definitions.

    "License" shall mean the terms and conditions for use, reproduction,
    and distribution as defined by Sections 1 through 9 of this document.

    "Licensor" shall mean the copyright owner or entity authorized by
    the copyright owner that is granting the License.

    "Legal Entity" shall mean the union of the acting entity and all
    other entities that control, are controlled by, or are under common
    control with that entity. For the purposes of this definition,
    "control" means (i) the power, direct or indirect, to cause the
    direction or management of such entity, whether by contract or
    otherwise, or (ii) ownership of fifty percent (50%) or more of the
    outstanding shares, or (iii) beneficial ownership of such entity.

    "You" (or "Your") shall mean an individual or Legal Entity
    exercising permissions granted by this License.

    "Source" form shall mean the preferred form for making modifications,
    including but not limited to software source code, documentation
    source, and configuration files.

    "Object" form shall mean any form resulting from mechanical
    transformation or translation of a Source form, including but
    not limited to compiled object code, generated documentation,
    and conversions to other media types.

    "Work" shall mean the work of authorship, whether in Source or
    Object form, made available under the License, as indicated by a
    copyright notice that is included in or attached to the work
    (an example is provided in the Appendix below).

    "Derivative Works" shall mean any work, whether in Source or Object
    form, that is based on (or derived from) the Work and for which the
    editorial revisions, annotations, elaborations, or other modifications
    represent, as a whole, an original work of authorship. For the purposes
    of this License, Derivative Works shall not include works that remain
    separable from, or merely link (or bind by name) to the interfaces of,
    the Work and Derivative Works thereof.

    "Contribution" shall mean any work of authorship, including
    the original version of the Work and any modifications or additions
    to that Work or Derivative Works thereof, that is intentionally
    submitted to Licensor for inclusion in the Work by the copyright owner
    or by an individual or Legal Entity authorized to submit on behalf of
    the copyright owner. For the purposes of this definition, "submitted"
    means any form of electronic, verbal, or written communication sent
    to the Licensor or its representatives, including but not limited to
    communication on electronic mailing lists, source code control systems,
    and issue tracking systems that are managed by, or on behalf of, the
    Licensor for the purpose of discussing and improving the Work, but
    excluding communication that is conspicuously marked or otherwise
    designated in writing by the copyright owner as "Not a Contribution."

    "Contributor" shall mean Licensor and any individual or Legal Entity
    on behalf of whom a Contribution has been received by Licensor and
    subsequently incorporated within the Work.

2.  Grant of Copyright License. Subject to the terms and conditions of
    this License, each Contributor hereby grants to You a perpetual,
    worldwide, non-exclusive, no-charge, royalty-free, irrevocable
    copyright license to reproduce, prepare Derivative Works of,
    publicly display, publicly perform, sublicense, and distribute the
    Work and such Derivative Works in Source or Object form.

3.  Grant of Patent License. Subject to the terms and conditions of
    this License, each Contributor hereby grants to You a perpetual,
    worldwide, non-exclusive, no-charge, royalty-free, irrevocable
    (except as stated in this section) patent license to make, have made,
    use, offer to sell, sell, import, and otherwise transfer the Work,
    where such license applies only to those patent claims licensable
    by such Contributor that are necessarily infringed by their
    Contribution(s) alone or by combination of their Contribution(s)
    with the Work to which such Contribution(s) was submitted. If You
    institute patent litigation against any entity (including a
    cross-claim or counterclaim in a lawsuit) alleging that the Work
    or a Contribution incorporated within the Work constitutes direct
    or contributory patent infringement, then any patent licenses
    granted to You under this License for that Work shall terminate
    as of the date such litigation is filed.

4.  Redistribution. You may reproduce and distribute copies of the
    Work or Derivative Works thereof in any medium, with or without
    modifications, and in Source or Object form, provided that You
    meet the following conditions:

    (a) You must give any other recipients of the Work or
    Derivative Works a copy of this License; and

    (b) You must cause any modified files to carry prominent notices
    stating that You changed the files; and

    (c) You must retain, in the Source form of any Derivative Works
    that You distribute, all copyright, patent, trademark, and
    attribution notices from the Source form of the Work,
    excluding those notices that do not pertain to any part of
    the Derivative Works; and

    (d) If the Work includes a "NOTICE" text file as part of its
    distribution, then any Derivative Works that You distribute must
    include a readable copy of the attribution notices contained
    within such NOTICE file, excluding those notices that do not
    pertain to any part of the Derivative Works, in at least one
    of the following places: within a NOTICE text file distributed
    as part of the Derivative Works; within the Source form or
    documentation, if provided along with the Derivative Works; or,
    within a display generated by the Derivative Works, if and
    wherever such third-party notices normally appear. The contents
    of the NOTICE file are for informational purposes only and
    do not modify the License. You may add Your own attribution
    notices within Derivative Works that You distribute, alongside
    or as an addendum to the NOTICE text from the Work, provided
    that such additional attribution notices cannot be construed
    as modifying the License.

    You may add Your own copyright statement to Your modifications and
    may provide additional or different license terms and conditions
    for use, reproduction, or distribution of Your modifications, or
    for any such Derivative Works as a whole, provided Your use,
    reproduction, and distribution of the Work otherwise complies with
    the conditions stated in this License.

5.  Submission of Contributions. Unless You explicitly state otherwise,
    any Contribution intentionally submitted for inclusion in the Work
    by You to the Licensor shall be under the terms and conditions of
    this License, without any additional terms or conditions.
    Notwithstanding the above, nothing herein shall supersede or modify
    the terms of any separate license agreement you may have executed
    with Licensor regarding such Contributions.

6.  Trademarks. This License does not grant permission to use the trade
    names, trademarks, service marks, or product names of the Licensor,
    except as required for reasonable and customary use in describing the
    origin of the Work and reproducing the content of the NOTICE file.

7.  Disclaimer of Warranty. Unless required by applicable law or
    agreed to in writing, Licensor provides the Work (and each
    Contributor provides its Contributions) on an "AS IS" BASIS,
    WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
    implied, including, without limitation, any warranties or conditions
    of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
    PARTICULAR PURPOSE. You are solely responsible for determining the
    appropriateness of using or redistributing the Work and assume any
    risks associated with Your exercise of permissions under this License.

8.  Limitation of Liability. In no event and under no legal theory,
    whether in tort (including negligence), contract, or otherwise,
    unless required by applicable law (such as deliberate and grossly
    negligent acts) or agreed to in writing, shall any Contributor be
    liable to You for damages, including any direct, indirect, special,
    incidental, or consequential damages of any character arising as a
    result of this License or out of the use or inability to use the
    Work (including but not limited to damages for loss of goodwill,
    work stoppage, computer failure or malfunction, or any and all
    other commercial damages or losses), even if such Contributor
    has been advised of the possibility of such damages.

9.  Accepting Warranty or Additional Liability. While redistributing
    the Work or Derivative Works thereof, You may choose to offer,
    and charge a fee for, acceptance of support, warranty, indemnity,
    or other liability obligations and/or rights consistent with this
    License. However, in accepting such obligations, You may act only
    on Your own behalf and on Your sole responsibility, not on behalf
    of any other Contributor, and only if You agree to indemnify,
    defend, and hold each Contributor harmless for any liability
    incurred by, or claims asserted against, such Contributor by reason
    of your accepting any such warranty or additional liability.

END OF TERMS AND CONDITIONS
````

## BSD 2-Clause License

- Apache, COBOL: Copyright (c) 2012, Colin T.A. Gray

````text
Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

The views and conclusions contained in the software and documentation are those
of the authors and should not be interpreted as representing official policies,
either expressed or implied, of this project.
````

- Org mode: Copyright (c) 2014, Jez Cope

````text
Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS"
AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
````

## BSD 3-Clause License

- HTML (Twig): Copyright (c) 2014, Andrew Fricke

````text
Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are met:

* Redistributions of source code must retain the above copyright notice, this
  list of conditions and the following disclaimer.

* Redistributions in binary form must reproduce the above copyright notice,
  this list of conditions and the following disclaimer in the documentation
  and/or other materials provided with the distribution.

* The names of its contributors may not be used to endorse or promote products
  derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE
FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER
CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY,
OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
````

- Adobe Glyph List For New Fonts

````text
Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

Redistributions of source code must retain the above copyright notice,
this list of conditions and the following disclaimer.

Redistributions in binary form must reproduce the above copyright
notice, this list of conditions and the following disclaimer in the
documentation and/or other materials provided with the distribution.

Neither the name of Adobe nor the names of its contributors may be
used to endorse or promote products derived from this software without
specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
````

## ISC License

- lucide-react; the text names the icons of Feather, which are under the MIT License

````text
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
````

## Mozilla Public License 2.0

- axe-core: Copyright (c) 2015 - 2026 Deque Systems, Inc. Its source code is at the address in the table.

````text
Mozilla Public License, version 2.0

1. Definitions

1.1. "Contributor"

     means each individual or legal entity that creates, contributes to the
     creation of, or owns Covered Software.

1.2. "Contributor Version"

     means the combination of the Contributions of others (if any) used by a
     Contributor and that particular Contributor's Contribution.

1.3. "Contribution"

     means Covered Software of a particular Contributor.

1.4. "Covered Software"

     means Source Code Form to which the initial Contributor has attached the
     notice in Exhibit A, the Executable Form of such Source Code Form, and
     Modifications of such Source Code Form, in each case including portions
     thereof.

1.5. "Incompatible With Secondary Licenses"
     means

     a. that the initial Contributor has attached the notice described in
        Exhibit B to the Covered Software; or

     b. that the Covered Software was made available under the terms of
        version 1.1 or earlier of the License, but not also under the terms of
        a Secondary License.

1.6. "Executable Form"

     means any form of the work other than Source Code Form.

1.7. "Larger Work"

     means a work that combines Covered Software with other material, in a
     separate file or files, that is not Covered Software.

1.8. "License"

     means this document.

1.9. "Licensable"

     means having the right to grant, to the maximum extent possible, whether
     at the time of the initial grant or subsequently, any and all of the
     rights conveyed by this License.

1.10. "Modifications"

     means any of the following:

     a. any file in Source Code Form that results from an addition to,
        deletion from, or modification of the contents of Covered Software; or

     b. any new file in Source Code Form that contains any Covered Software.

1.11. "Patent Claims" of a Contributor

      means any patent claim(s), including without limitation, method,
      process, and apparatus claims, in any patent Licensable by such
      Contributor that would be infringed, but for the grant of the License,
      by the making, using, selling, offering for sale, having made, import,
      or transfer of either its Contributions or its Contributor Version.

1.12. "Secondary License"

      means either the GNU General Public License, Version 2.0, the GNU Lesser
      General Public License, Version 2.1, the GNU Affero General Public
      License, Version 3.0, or any later versions of those licenses.

1.13. "Source Code Form"

      means the form of the work preferred for making modifications.

1.14. "You" (or "Your")

      means an individual or a legal entity exercising rights under this
      License. For legal entities, "You" includes any entity that controls, is
      controlled by, or is under common control with You. For purposes of this
      definition, "control" means (a) the power, direct or indirect, to cause
      the direction or management of such entity, whether by contract or
      otherwise, or (b) ownership of more than fifty percent (50%) of the
      outstanding shares or beneficial ownership of such entity.


2. License Grants and Conditions

2.1. Grants

     Each Contributor hereby grants You a world-wide, royalty-free,
     non-exclusive license:

     a. under intellectual property rights (other than patent or trademark)
        Licensable by such Contributor to use, reproduce, make available,
        modify, display, perform, distribute, and otherwise exploit its
        Contributions, either on an unmodified basis, with Modifications, or
        as part of a Larger Work; and

     b. under Patent Claims of such Contributor to make, use, sell, offer for
        sale, have made, import, and otherwise transfer either its
        Contributions or its Contributor Version.

2.2. Effective Date

     The licenses granted in Section 2.1 with respect to any Contribution
     become effective for each Contribution on the date the Contributor first
     distributes such Contribution.

2.3. Limitations on Grant Scope

     The licenses granted in this Section 2 are the only rights granted under
     this License. No additional rights or licenses will be implied from the
     distribution or licensing of Covered Software under this License.
     Notwithstanding Section 2.1(b) above, no patent license is granted by a
     Contributor:

     a. for any code that a Contributor has removed from Covered Software; or

     b. for infringements caused by: (i) Your and any other third party's
        modifications of Covered Software, or (ii) the combination of its
        Contributions with other software (except as part of its Contributor
        Version); or

     c. under Patent Claims infringed by Covered Software in the absence of
        its Contributions.

     This License does not grant any rights in the trademarks, service marks,
     or logos of any Contributor (except as may be necessary to comply with
     the notice requirements in Section 3.4).

2.4. Subsequent Licenses

     No Contributor makes additional grants as a result of Your choice to
     distribute the Covered Software under a subsequent version of this
     License (see Section 10.2) or under the terms of a Secondary License (if
     permitted under the terms of Section 3.3).

2.5. Representation

     Each Contributor represents that the Contributor believes its
     Contributions are its original creation(s) or it has sufficient rights to
     grant the rights to its Contributions conveyed by this License.

2.6. Fair Use

     This License is not intended to limit any rights You have under
     applicable copyright doctrines of fair use, fair dealing, or other
     equivalents.

2.7. Conditions

     Sections 3.1, 3.2, 3.3, and 3.4 are conditions of the licenses granted in
     Section 2.1.


3. Responsibilities

3.1. Distribution of Source Form

     All distribution of Covered Software in Source Code Form, including any
     Modifications that You create or to which You contribute, must be under
     the terms of this License. You must inform recipients that the Source
     Code Form of the Covered Software is governed by the terms of this
     License, and how they can obtain a copy of this License. You may not
     attempt to alter or restrict the recipients' rights in the Source Code
     Form.

3.2. Distribution of Executable Form

     If You distribute Covered Software in Executable Form then:

     a. such Covered Software must also be made available in Source Code Form,
        as described in Section 3.1, and You must inform recipients of the
        Executable Form how they can obtain a copy of such Source Code Form by
        reasonable means in a timely manner, at a charge no more than the cost
        of distribution to the recipient; and

     b. You may distribute such Executable Form under the terms of this
        License, or sublicense it under different terms, provided that the
        license for the Executable Form does not attempt to limit or alter the
        recipients' rights in the Source Code Form under this License.

3.3. Distribution of a Larger Work

     You may create and distribute a Larger Work under terms of Your choice,
     provided that You also comply with the requirements of this License for
     the Covered Software. If the Larger Work is a combination of Covered
     Software with a work governed by one or more Secondary Licenses, and the
     Covered Software is not Incompatible With Secondary Licenses, this
     License permits You to additionally distribute such Covered Software
     under the terms of such Secondary License(s), so that the recipient of
     the Larger Work may, at their option, further distribute the Covered
     Software under the terms of either this License or such Secondary
     License(s).

3.4. Notices

     You may not remove or alter the substance of any license notices
     (including copyright notices, patent notices, disclaimers of warranty, or
     limitations of liability) contained within the Source Code Form of the
     Covered Software, except that You may alter any license notices to the
     extent required to remedy known factual inaccuracies.

3.5. Application of Additional Terms

     You may choose to offer, and to charge a fee for, warranty, support,
     indemnity or liability obligations to one or more recipients of Covered
     Software. However, You may do so only on Your own behalf, and not on
     behalf of any Contributor. You must make it absolutely clear that any
     such warranty, support, indemnity, or liability obligation is offered by
     You alone, and You hereby agree to indemnify every Contributor for any
     liability incurred by such Contributor as a result of warranty, support,
     indemnity or liability terms You offer. You may include additional
     disclaimers of warranty and limitations of liability specific to any
     jurisdiction.

4. Inability to Comply Due to Statute or Regulation

   If it is impossible for You to comply with any of the terms of this License
   with respect to some or all of the Covered Software due to statute,
   judicial order, or regulation then You must: (a) comply with the terms of
   this License to the maximum extent possible; and (b) describe the
   limitations and the code they affect. Such description must be placed in a
   text file included with all distributions of the Covered Software under
   this License. Except to the extent prohibited by statute or regulation,
   such description must be sufficiently detailed for a recipient of ordinary
   skill to be able to understand it.

5. Termination

5.1. The rights granted under this License will terminate automatically if You
     fail to comply with any of its terms. However, if You become compliant,
     then the rights granted under this License from a particular Contributor
     are reinstated (a) provisionally, unless and until such Contributor
     explicitly and finally terminates Your grants, and (b) on an ongoing
     basis, if such Contributor fails to notify You of the non-compliance by
     some reasonable means prior to 60 days after You have come back into
     compliance. Moreover, Your grants from a particular Contributor are
     reinstated on an ongoing basis if such Contributor notifies You of the
     non-compliance by some reasonable means, this is the first time You have
     received notice of non-compliance with this License from such
     Contributor, and You become compliant prior to 30 days after Your receipt
     of the notice.

5.2. If You initiate litigation against any entity by asserting a patent
     infringement claim (excluding declaratory judgment actions,
     counter-claims, and cross-claims) alleging that a Contributor Version
     directly or indirectly infringes any patent, then the rights granted to
     You by any and all Contributors for the Covered Software under Section
     2.1 of this License shall terminate.

5.3. In the event of termination under Sections 5.1 or 5.2 above, all end user
     license agreements (excluding distributors and resellers) which have been
     validly granted by You or Your distributors under this License prior to
     termination shall survive termination.

6. Disclaimer of Warranty

   Covered Software is provided under this License on an "as is" basis,
   without warranty of any kind, either expressed, implied, or statutory,
   including, without limitation, warranties that the Covered Software is free
   of defects, merchantable, fit for a particular purpose or non-infringing.
   The entire risk as to the quality and performance of the Covered Software
   is with You. Should any Covered Software prove defective in any respect,
   You (not any Contributor) assume the cost of any necessary servicing,
   repair, or correction. This disclaimer of warranty constitutes an essential
   part of this License. No use of  any Covered Software is authorized under
   this License except under this disclaimer.

7. Limitation of Liability

   Under no circumstances and under no legal theory, whether tort (including
   negligence), contract, or otherwise, shall any Contributor, or anyone who
   distributes Covered Software as permitted above, be liable to You for any
   direct, indirect, special, incidental, or consequential damages of any
   character including, without limitation, damages for lost profits, loss of
   goodwill, work stoppage, computer failure or malfunction, or any and all
   other commercial damages or losses, even if such party shall have been
   informed of the possibility of such damages. This limitation of liability
   shall not apply to liability for death or personal injury resulting from
   such party's negligence to the extent applicable law prohibits such
   limitation. Some jurisdictions do not allow the exclusion or limitation of
   incidental or consequential damages, so this exclusion and limitation may
   not apply to You.

8. Litigation

   Any litigation relating to this License may be brought only in the courts
   of a jurisdiction where the defendant maintains its principal place of
   business and such litigation shall be governed by laws of that
   jurisdiction, without reference to its conflict-of-law provisions. Nothing
   in this Section shall prevent a party's ability to bring cross-claims or
   counter-claims.

9. Miscellaneous

   This License represents the complete agreement concerning the subject
   matter hereof. If any provision of this License is held to be
   unenforceable, such provision shall be reformed only to the extent
   necessary to make it enforceable. Any law or regulation which provides that
   the language of a contract shall be construed against the drafter shall not
   be used to construe this License against a Contributor.


10. Versions of the License

10.1. New Versions

      Mozilla Foundation is the license steward. Except as provided in Section
      10.3, no one other than the license steward has the right to modify or
      publish new versions of this License. Each version will be given a
      distinguishing version number.

10.2. Effect of New Versions

      You may distribute the Covered Software under the terms of the version
      of the License under which You originally received the Covered Software,
      or under the terms of any subsequent version published by the license
      steward.

10.3. Modified Versions

      If you create software not governed by this License, and you want to
      create a new license for such software, you may create and use a
      modified version of this License if you rename the license and remove
      any references to the name of the license steward (except to note that
      such modified license differs from this License).

10.4. Distributing Source Code Form that is Incompatible With Secondary
      Licenses If You choose to distribute Source Code Form that is
      Incompatible With Secondary Licenses under the terms of this version of
      the License, the notice described in Exhibit B of this License must be
      attached.

Exhibit A - Source Code Form License Notice

      This Source Code Form is subject to the
      terms of the Mozilla Public License, v.
      2.0. If a copy of the MPL was not
      distributed with this file, You can
      obtain one at
      http://mozilla.org/MPL/2.0/.

If it is not possible or desirable to put the notice in a particular file,
then You may include the notice in a location (such as a LICENSE file in a
relevant directory) where a recipient would be likely to look for such a
notice.

You may add additional accurate notices of copyright ownership.

Exhibit B - "Incompatible With Secondary Licenses" Notice

      This Source Code Form is "Incompatible
      With Secondary Licenses", as defined by
      the Mozilla Public License, v. 2.0.
````

axe-core contains these parts itself:

````text
-----------------------------------------------------------------------------
                              MIT License
  Applies to:
  - colorjs.io; Copyright (c) 2021 Lea Verou, Chris Lilley
  - core-js-pure; Copyright (c) 2014-2023 Denis Pushkarev
  - css-selector-parser; Copyright (c) 2013 Dulin Marat
  - doT.js; Copyright (c) 2011 Laura Doktorova
      Software includes portions from jQote2 Copyright (c) 2010 aefxx,
      http://aefxx.com/ licensed under the MIT license.
  - emoji-regex; Copyright (c) Mathias Bynens <https://mathiasbynens.be/>
  - es6-iterator; Copyright (c) 2013-2017 Mariusz Nowak (www.medikoo.com)
  - es6-promise;
      Copyright (c) 2014 Yehuda Katz, Tom Dale, Stefan Penner and contributors
  - event-emitter; Copyright (C) 2012-2015 Mariusz Nowak (www.medikoo.com)
  - is-promise; Copyright (c) 2014 Forbes Lindesay
  - lru-queue; Copyright (C) 2014 Mariusz Nowak (www.medikoo.com)
  - typedarray;
      Copyright (c) 2010, Linden Research, Inc.
      Copyright (c) 2012, Joshua Bell
  - weakmap-polyfill; Copyright (c) 2015-2021 polygonplanet
-----------------------------------------------------------------------------

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.


-----------------------------------------------------------------------------
                              ISC License
  Applies to:
  - d; Copyright (c) 2013-2019, Mariusz Nowak, @medikoo, medikoo.com
  - es5-ext; Copyright (c) 2011-2022, Mariusz Nowak, @medikoo, medikoo.com
  - es6-symbol; Copyright (c) 2013-2019, Mariusz Nowak, @medikoo, medikoo.com
  - es6-weak-map; Copyright (c) 2013-2018, Mariusz Nowak, @medikoo, medikoo.com
  - ext; Copyright (c) 2011-2022, Mariusz Nowak, @medikoo, medikoo.com
  - memoizee; Copyright (c) 2012-2018, Mariusz Nowak, @medikoo, medikoo.com
  - next-tick; Copyright (c) 2012-2020, Mariusz Nowak, @medikoo, medikoo.com
  - timers-ext; Copyright (c) 2013-2018, Mariusz Nowak, @medikoo, medikoo.com
  - type; Copyright (c) 2019, Mariusz Nowak, @medikoo, medikoo.com
-----------------------------------------------------------------------------

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE
OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.
````

## Modified MIT License of Kimi K2

````text
Modified MIT License

Copyright (c) 2025 Moonshot AI

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the “Software”), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

Our only modification part is that, if the Software (or any derivative works
thereof) is used for any of your commercial products or services that have
more than 100 million monthly active users, or more than 20 million US dollars
(or equivalent in other currencies) in monthly revenue, you shall prominently
display "Kimi K2" on the user interface of such product or service.
````

## Kimi K3 License

````text
Kimi K3 License

Copyright (c) 2026 Moonshot AI

Permission is hereby granted, free of charge, to any person (the "Licensee")
obtaining a copy of this software — including the model weights, parameters,
configuration files, inference and training code, and associated documentation
(collectively, the "Software") — to deal in the Software without restriction.
This includes, without limitation, the rights to use, copy, modify, merge,
publish, distribute, sublicense, and/or sell copies of the Software; to run,
deploy, fine-tune, or otherwise modify the Software and create derivative works
from it; and to permit persons to whom the Software is furnished to do so, in
each case subject to the following conditions:

1. The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software. Licensee's use of the
Software must comply with applicable laws and regulations.

2. "Model as a Service" means giving a third party access to language model
inference or fine-tuning (e.g., via API) in a manner that allows such third
party to exercise meaningful control over the inputs, parameters, or training
data. This does not include (a) end-user products with model capabilities solely
embedded within specific features or harnesses, or (b) mere relaying of requests
to models hosted by others.

If the Licensee or any of its affiliates operates a Model as a Service business,
and the aggregate revenue of the Licensee and its affiliates exceeds 20 million
US dollars (or the equivalent in other currencies) in total over any consecutive
12 months, the Licensee must enter into a separate agreement with Moonshot AI
before using the Software or its derivative works for any commercial purpose.

3. If the Software (or any derivative works thereof) is used for any of the
Licensee's commercial products or services that have more than 100 million
monthly active users, or more than 20 million US dollars (or equivalent in other
currencies) in monthly revenue, "Kimi K3" must be prominently displayed on the
user interface of such product or service.

4. The requirements set forth in Sections 2 and 3 do not apply to: (a) internal
use of the Software, defined as any use that does not make the Software, its
outputs, or its underlying capabilities available to third parties; or (b) any
use of the Software accessed through Moonshot AI's official products or
certified inference partners.

5. THE SOFTWARE AND ANY OUTPUT AND RESULTS THEREFROM ARE PROVIDED ON AN “AS IS”
BASIS, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE
AND NONINFRINGEMENT. IN NO EVENT SHALL MOONSHOT AI OR ITS AFFILIATES OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER
IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

For any questions regarding this license, please contact <license@moonshot.ai>.
````

## DejaVu Fonts License

````text
Fonts are (c) Bitstream (see below). DejaVu changes are in public domain.
Glyphs imported from Arev fonts are (c) Tavmjong Bah (see below)


Bitstream Vera Fonts Copyright
------------------------------

Copyright (c) 2003 by Bitstream, Inc. All Rights Reserved. Bitstream Vera is
a trademark of Bitstream, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of the fonts accompanying this license ("Fonts") and associated
documentation files (the "Font Software"), to reproduce and distribute the
Font Software, including without limitation the rights to use, copy, merge,
publish, distribute, and/or sell copies of the Font Software, and to permit
persons to whom the Font Software is furnished to do so, subject to the
following conditions:

The above copyright and trademark notices and this permission notice shall
be included in all copies of one or more of the Font Software typefaces.

The Font Software may be modified, altered, or added to, and in particular
the designs of glyphs or characters in the Fonts may be modified and
additional glyphs or characters may be added to the Fonts, only if the fonts
are renamed to names not containing either the words "Bitstream" or the word
"Vera".

This License becomes null and void to the extent applicable to Fonts or Font
Software that has been modified and is distributed under the "Bitstream
Vera" names.

The Font Software may be sold as part of a larger software package but no
copy of one or more of the Font Software typefaces may be sold by itself.

THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF COPYRIGHT, PATENT,
TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL BITSTREAM OR THE GNOME
FOUNDATION BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, INCLUDING
ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL DAMAGES,
WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF
THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM OTHER DEALINGS IN THE
FONT SOFTWARE.

Except as contained in this notice, the names of Gnome, the Gnome
Foundation, and Bitstream Inc., shall not be used in advertising or
otherwise to promote the sale, use or other dealings in this Font Software
without prior written authorization from the Gnome Foundation or Bitstream
Inc., respectively. For further information, contact: fonts at gnome dot
org.

Arev Fonts Copyright
------------------------------

Copyright (c) 2006 by Tavmjong Bah. All Rights Reserved.

Permission is hereby granted, free of charge, to any person obtaining
a copy of the fonts accompanying this license ("Fonts") and
associated documentation files (the "Font Software"), to reproduce
and distribute the modifications to the Bitstream Vera Font Software,
including without limitation the rights to use, copy, merge, publish,
distribute, and/or sell copies of the Font Software, and to permit
persons to whom the Font Software is furnished to do so, subject to
the following conditions:

The above copyright and trademark notices and this permission notice
shall be included in all copies of one or more of the Font Software
typefaces.

The Font Software may be modified, altered, or added to, and in
particular the designs of glyphs or characters in the Fonts may be
modified and additional glyphs or characters may be added to the
Fonts, only if the fonts are renamed to names not containing either
the words "Tavmjong Bah" or the word "Arev".

This License becomes null and void to the extent applicable to Fonts
or Font Software that has been modified and is distributed under the
"Tavmjong Bah Arev" names.

The Font Software may be sold as part of a larger software package but
no copy of one or more of the Font Software typefaces may be sold by
itself.

THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL
TAVMJONG BAH BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.

Except as contained in this notice, the name of Tavmjong Bah shall not
be used in advertising or otherwise to promote the sale, use or other
dealings in this Font Software without prior written authorization
from Tavmjong Bah. For further information, contact: tavmjong @ free
. fr.

TeX Gyre DJV Math
-----------------
Fonts are (c) Bitstream (see below). DejaVu changes are in public domain.

Math extensions done by B. Jackowski, P. Strzelczyk and P. Pianowski
(on behalf of TeX users groups) are in public domain.

Letters imported from Euler Fraktur from AMSfonts are (c) American
Mathematical Society (see below).
Bitstream Vera Fonts Copyright
Copyright (c) 2003 by Bitstream, Inc. All Rights Reserved. Bitstream Vera
is a trademark of Bitstream, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of the fonts accompanying this license (“Fonts”) and associated
documentation
files (the “Font Software”), to reproduce and distribute the Font Software,
including without limitation the rights to use, copy, merge, publish,
distribute,
and/or sell copies of the Font Software, and to permit persons  to whom
the Font Software is furnished to do so, subject to the following
conditions:

The above copyright and trademark notices and this permission notice
shall be
included in all copies of one or more of the Font Software typefaces.

The Font Software may be modified, altered, or added to, and in particular
the designs of glyphs or characters in the Fonts may be modified and
additional
glyphs or characters may be added to the Fonts, only if the fonts are
renamed
to names not containing either the words “Bitstream” or the word “Vera”.

This License becomes null and void to the extent applicable to Fonts or
Font Software
that has been modified and is distributed under the “Bitstream Vera”
names.

The Font Software may be sold as part of a larger software package but
no copy
of one or more of the Font Software typefaces may be sold by itself.

THE FONT SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS
OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF COPYRIGHT, PATENT,
TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL BITSTREAM OR THE GNOME
FOUNDATION
BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, INCLUDING ANY GENERAL,
SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL DAMAGES, WHETHER IN AN
ACTION
OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF THE USE OR
INABILITY TO USE
THE FONT SOFTWARE OR FROM OTHER DEALINGS IN THE FONT SOFTWARE.
Except as contained in this notice, the names of GNOME, the GNOME
Foundation,
and Bitstream Inc., shall not be used in advertising or otherwise to promote
the sale, use or other dealings in this Font Software without prior written
authorization from the GNOME Foundation or Bitstream Inc., respectively.
For further information, contact: fonts at gnome dot org.

AMSFonts (v. 2.2) copyright

The PostScript Type 1 implementation of the AMSFonts produced by and
previously distributed by Blue Sky Research and Y&Y, Inc. are now freely
available for general use. This has been accomplished through the
cooperation
of a consortium of scientific publishers with Blue Sky Research and Y&Y.
Members of this consortium include:

Elsevier Science IBM Corporation Society for Industrial and Applied
Mathematics (SIAM) Springer-Verlag American Mathematical Society (AMS)

In order to assure the authenticity of these fonts, copyright will be
held by
the American Mathematical Society. This is not meant to restrict in any way
the legitimate use of the fonts, such as (but not limited to) electronic
distribution of documents containing these fonts, inclusion of these fonts
into other public domain or commercial font collections or computer
applications, use of the outline data to create derivative fonts and/or
faces, etc. However, the AMS does require that the AMS copyright notice be
removed from any derivative versions of the fonts which have been altered in
any way. In addition, to ensure the fidelity of TeX documents using Computer
Modern fonts, Professor Donald Knuth, creator of the Computer Modern faces,
has requested that any alterations which yield different font metrics be
given a different name.

$Id$
````

## Unicode License V3

````text
UNICODE LICENSE V3

COPYRIGHT AND PERMISSION NOTICE

Copyright © 1991-2026 Unicode, Inc.

NOTICE TO USER: Carefully read the following legal agreement. BY
DOWNLOADING, INSTALLING, COPYING OR OTHERWISE USING DATA FILES, AND/OR
SOFTWARE, YOU UNEQUIVOCALLY ACCEPT, AND AGREE TO BE BOUND BY, ALL OF THE
TERMS AND CONDITIONS OF THIS AGREEMENT. IF YOU DO NOT AGREE, DO NOT
DOWNLOAD, INSTALL, COPY, DISTRIBUTE OR USE THE DATA FILES OR SOFTWARE.

Permission is hereby granted, free of charge, to any person obtaining a
copy of data files and any associated documentation (the "Data Files") or
software and any associated documentation (the "Software") to deal in the
Data Files or Software without restriction, including without limitation
the rights to use, copy, modify, merge, publish, distribute, and/or sell
copies of the Data Files or Software, and to permit persons to whom the
Data Files or Software are furnished to do so, provided that either (a)
this copyright and permission notice appear with all copies of the Data
Files or Software, or (b) this copyright and permission notice appear in
associated Documentation.

THE DATA FILES AND SOFTWARE ARE PROVIDED "AS IS", WITHOUT WARRANTY OF ANY
KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT OF
THIRD PARTY RIGHTS.

IN NO EVENT SHALL THE COPYRIGHT HOLDER OR HOLDERS INCLUDED IN THIS NOTICE
BE LIABLE FOR ANY CLAIM, OR ANY SPECIAL INDIRECT OR CONSEQUENTIAL DAMAGES,
OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS,
WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION,
ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THE DATA
FILES OR SOFTWARE.

Except as contained in this notice, the name of a copyright holder shall
not be used in advertising or otherwise to promote the sale, use or other
dealings in these Data Files or Software without prior written
authorization of the copyright holder.
````

## Sublime HQ notice

- sublimehq/Packages: Markdown, Rust, Git Ignore and the default grammars of Sublime Text

````text
Permission to copy, use, modify, sell and distribute this software is
granted. This software is provided "as is" without express or implied
warranty, and with no claim as to its suitability for any purpose.
````
