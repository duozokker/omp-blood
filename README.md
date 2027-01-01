# omp-blood

A rewrite of the coding agent [oh-my-pi](https://github.com/can1357/oh-my-pi) (`omp`) in
[Blood](https://github.com/anomalyco/blood). One native binary instead of a TypeScript and Rust install.

> **Unofficial community port.** oh-my-pi is made by [Can Bölük](https://github.com/can1357) and contributors, who are not
> affiliated with this project. For the real thing, with support and docs, go to
> [can1357/oh-my-pi](https://github.com/can1357/oh-my-pi).

**Status: work in progress.** 3,836 of 6,389 upstream behaviours are proven by a test or a recorded run against the
original. What is missing says "not ported yet" instead of pretending. The lists are in [docs/port](docs/port).

## What works

Checked with the built program, or package by package, against fake servers on one machine. No provider and no channel has been tried with a real account yet.

| | |
|---|---|
| **One question** | `omp -p "…"`, piped input, `--mode json`, `--continue`, exit codes and error texts |
| **Chat** | `omp` opens the full-screen chat: streaming answers, approvals, questions, model picker, settings, themes, session list. Parts of the screens still differ from the original |
| **Tools** | `read`, `write`, `edit`, `grep`, `glob`, `bash` with its own shell engine, subagents, to-do lists, code cells, web search and pages, long-term memory, MCP servers and `/mcp` |
| **Models** | OpenAI-compatible, Anthropic, OpenAI Responses, Codex, Azure, Google, Bedrock, Ollama and some more formats, retries, the original's model catalogue |
| **Sessions** | Reads and writes the original's session files |
| **Git and editors** | `omp commit` and `/commit`, the git screens, `omp acp` for editors. Each still has open rows in the lists |

Written and tested on its own, but not connected to the program yet: JavaScript extensions, and what language servers report after an edit.

## Build

You need the Blood compiler, version 0.0.28. The optimized build takes several minutes and a lot of memory.

```bash
git clone https://github.com/duozokker/omp-blood
cd omp-blood
blood build --release omp.main -o omp
./omp --help
./omp
```

The port uses the same `~/.omp` folder as the original: settings, `models.yml`, sessions, skills and rules. Try it on a copy first:

```bash
cp -r ~/.omp /tmp/omp-try/.omp
HOME=/tmp/omp-try ./omp
```

## What is different from the original

- **Claude subscriptions:** the original presents itself to Anthropic as the official Claude Code client. This port does not: it signs in
  as omp. Whether Anthropic accepts that is untested; it may refuse such requests or bill them differently. API keys are not affected.
- **JavaScript extensions** run in the `bun` or `node` on your machine, as a separate process. Without one of them, extensions are not loaded.
- **Saved secrets** are kept in a file only you can read. The system keychain is not used yet.
- **Google sign-ins:** the original carries Google's OAuth clients for Google AI Ultra and Antigravity; this port does not. Set
  `OMP_GOOGLE_AI_ULTRA_CLIENT_ID` and `OMP_GOOGLE_AI_ULTRA_CLIENT_SECRET`, or `OMP_ANTIGRAVITY_CLIENT_ID` and
  `OMP_ANTIGRAVITY_CLIENT_SECRET`, in the environment or in `~/.omp/agent/.env`. Without them, signing in to Google AI Ultra and
  renewing an Antigravity login do not work.
- **The exported session page** loads its viewer from the original's address.

## How it was made

The port was written by AI agents, working from upstream commit
[`ec57302d`](https://github.com/can1357/oh-my-pi/commit/ec57302d) (version 19.9.1). For every area they first listed what
upstream does, line by line, then ported it and compared the two programs side by side: the same scripted conversation against
the same fake provider, with output, requests, changed files, session files and screens laid next to each other. A box in those
lists is ticked only when a test or a run proves it.

## Tests

```bash
blood test                # everything
blood test packages/shell # one package
```

Tests use temporary folders and local fake servers. They never touch `~/.omp` or real accounts.

## Contributing

Pick an open row in [docs/port](docs/port), port the behaviour, add a test that proves it, tick the box.
[AGENTS.md](AGENTS.md) has the rules for people and for agents.

## License

[MIT](LICENSE), like the original. Copyright of the original work: Mario Zechner, Can Bölük, Stencil Labs, Inc. Code and data of others, with their licenses, are listed in [THIRD-PARTY.md](THIRD-PARTY.md). It also says what is open about the shell, parts of
which go back to GNU bash by way of the original.
