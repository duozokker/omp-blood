# omp-blood: rules for every worker

A rewrite of [oh-my-pi](https://github.com/can1357/oh-my-pi) (`omp`, MIT) in [Blood](https://github.com/anomalyco/blood).
Unofficial community port.

## Pinned inputs (read-only, outside this repo; `$S` = `~/.local/share/omp-blood-swarm`)

- `$S/upstream`: upstream source, the behaviour oracle (commit ec57302d, version 19.9.1)
- `$S/blood`: Blood 0.0.28 source, packages, docs. Skill: `$S/blood/skills/blood/SKILL.md`. Read it before writing Blood.
- `~/.t3/scratch/2026-12-31-how-many-locs-is-https-e87448c1/packages`: the sister port hermes-agent-blood (MIT, same author), 400,000
  lines of working Blood. Look there first and copy what fits (rename `hermes.` to `omp.`, drop what is Hermes-only). Never edit it.

## Running things

This machine is shared with live services. Run the compiler ONLY through `$S/bin/bl` (same arguments as `blood`; it waits for a free
slot). Never call `blood` directly, never more than one `bl` at a time per worker. Everything that executes code runs inside
`$S/bin/box`, a throwaway container without network except its own 127.0.0.1; `bl test|run|build` does that by itself, `check`,
`lint`, `fmt` and `pkg` run outside. Never run a built binary or test binary outside `box`. Shared folder for results: `/tmp/omp-box/<your slice>`.
Test the narrowest target first (`bl test -k "name part" path/file_tests.blood`), your packages once at the end.

`$S/bin/old` runs the real upstream omp in a throwaway home inside a box (`OLD_HOME=/tmp/omp-box/<slice>/home` keeps it). Use it to
settle "what does upstream do" instead of guessing. A fake server and a program need one box:
`$S/bin/box bash -c 'python3 -I $S/bin/fake-provider.py PORT LOG & sleep 1; …'`. Never real accounts, real keys or `~/.omp`.

Scripted conversations: `$S/bin/duel --old-only case.json` runs one against upstream with a fake provider (chat completions, Anthropic
messages or OpenAI responses) and keeps stdout, stderr, every request, changed files and session files in
`/tmp/omp-box/duel/<case>.old.json`; `$S/bin/duel --port BINARY case.json` runs the port too and prints the differences. The case format is
in its first lines, examples in `$S/duels/`. A case with `"screen"` drives both programs in a
real terminal (type, keys, paste, resize, wait for text) and compares the pictures: that is the proof for everything in the terminal interface.
 Use it for what a tool returns to the model instead of writing a server of your own.

## Signals

`IoChild.pid()` is 0 once a child is reaped, and 0 is the parent of process 1. Signal only a process this code started and has not
reaped; refuse 0, 1, the own process and its ancestors; never `kill -1`, never a negative or zero id from an unchecked value, never by
name. Every function that signals has a test for id 0 that sends nothing.
The two exceptions, for `omp ps` and Ctrl+Z, are in `docs/port/DECISIONS.md`.

## Ground rules

- Upstream code is the spec: behaviour, wire formats, file formats, config keys, tool schemas, prompts and user-visible text stay the
  same. Do not port TypeScript structure; merge what upstream split for JavaScript reasons.
- No feature is dropped because of a policy somebody made up. OAuth flows, providers, modes and bridges are ported as upstream has
  them. Upstream is MIT: copy its data files, prompts and tables verbatim into `assets/` folders and embed them.
- Every product line is Blood. The only exceptions are assets for an outside interpreter that upstream also starts (Python kernel
  runner, JS extension host), kept in `assets/`. FFI only where Blood's own packages already use it.
- Use Blood's packages before writing your own (`bl pkg search`, `bl map --sig`).
- Own only the paths your brief names. Need a change elsewhere? Report it.
- No stubs that pretend to work. An unported feature answers "not ported yet: <feature>" and its row stays open. Tick a box only
  with a test or a recorded run that proves it.
- Tests use temp dirs and fake servers. Scripts that produce expected values from upstream (`.ts`, `.py`) live in `$S/oracles/<package>/`,
  never in the repo; the repo keeps their JSON output in `testdata/`. The merge script refuses anything else.
- No personal data, machine names, account names or local paths in committed files, except in this file's pinned inputs.
- Small commits on your own branch, author as configured in the repo, message ends with
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>` (Claude workers only). Never push. The orchestrator integrates.
- No subagents.

## Working a slice

Read this file, `docs/port/BLOOD-NOTES.md`, `docs/port/DECISIONS.md`, your rows in `docs/port/*.md`, `packages/core/*.blood`, then the
upstream files your rows cite. Breadth before polish: what a user meets first comes first. Commit every working step. A new package
needs a manifest, a source and a test. `app/` is wired by the orchestrator: export functions or one layer and say how to wire them.
`package.lock` is generated; you may add packages of Blood's own catalog (`bl pkg add`, tag v0.0.28), no other source.
Report: commits, ticked ids, open ids with the reason, wiring, what you did not check.
