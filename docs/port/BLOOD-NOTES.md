# Blood 0.0.28: what trips people up here

Read `skills/blood/SKILL.md` in the pinned Blood source first. This page only lists traps this repo already hit.

## Language

- No `import`. `namespace a.b` at the top; name things in full (`omp.core.Message`). `pub`/`priv` on every item.
- Always `let x`, never `let mut x`. Mark `mut`/`move` at the call site: `f(mut x)`, `f(move x)`. Methods take it unmarked.
- `priv` methods are file-local. No trait objects, no closures stored in fields: use a `service` with layers, or an enum.
- Failures: `f()?` passes on, `f() ?? fallback` replaces, `match (try f()) { .Ok(x) => .., .Err(e) => .. }` inspects.
  `catch { e: Type => }` is a syntax error. `(try f()).ok()` gives an `Option`. There is no `.unwrap()`.
- Lookups raise `NotFound` instead of returning `Option`: `v.get("k")`, `s.split_once(..)`, `s.find(..)`.
- Closure parameters state their convention when asked: `opt.map({ move x => .. })`.
- `[a, b]` is a fixed array. For a `Vec` annotate it (`let v: Vec<T> = [..]`) or call `.to_vec()`.
- `Option.and_then`/`map` move the option. Match on it or `.clone()` when you need it twice.
- Several errors in one `fails` row each need their own `catch` arm.

## Text and JSON

- `str` appends with `.push(more)`. `std.bytes.Bytes` has `.push_str`.
- Lower-case ASCII: `std.text.ascii_lower_str(s)`. Length is `.len()`. Cut with `omp.core.clip(s, n)`.
- JSON: build with `omp.core.Obj`, read with `omp.core.at`, `text_at`, `text_or`, `uint_at`, `flag_at`, `items_at`.
  `Value.Object` keeps key order.

## System

- Env: `std.sys.Env.var("NAME")` gives an `Option`. Stdout: `std.sys.Stdio.write_out(text) ?? ()`. Stderr: `eprintln`.
- HTTP: every layer and function says `needs { http.Client }` and nothing below it (`http.Tls`, `HttpStream` and
  `std.sys.Net` stay out of product code). `app/` provides `http.Client.Reactor(config)` over AWS-LC, one per trust
  level, so FFI lives in `app/` only. Read server-sent events with `omp.llm.EventStream`.
  Tests provide `http.Client.Reactor(..)` with `allow_http` and `allow_private_ips` for a loopback server.
- WebSocket: `needs { omp.net.Sockets }` (`packages/net`): `open`, `next(mut c, wait_ms)`, `send`, `close`. The app answers
  it with `Sockets.Live` over AWS-LC, tests with `Sockets.Live` over `tls.Unaudited`. Set `local: true` only for a server the user configured.
- Keep to three `fork`s in one function. With a fourth, `bl check` and the package's tests pass and the build of the program
  stops with "UseUninit: reading from an uninitialized or already-moved slot". Give one task two jobs, or split the function. The same words come for `f(g(x, f))` with a closure `f`: keep what `g` gives in a `let` first.
  It also comes from a `loop` that overwrites a captured argument and calls a function with a closure and services (`llm/wire/google.blood`):
  tests pass, the program does not build. Write it as a first call and a `while`.
  The same message comes from a `fork` in a loop that uses a closure parameter or a layer provided in that function. Put the loop in
  a function that takes the services with `needs`.
- Inside a turn never `fork` a block that calls a service. The compiler copies everything the block can reach into one packet,
  once per use: with the layers of a turn that was over 18,000 entries and more than 48 GB while building. Use
  `omp.core.beside({ => work }, { => watch })`; it hands the work over as one pointer. Only the build of the program shows it.
- Core services are `shareable`: they may be called from forked tasks, and their layers may only need shareable
  services. `std.sys.Env` is not one: read the environment before you build the layer, or use `Env.Snapshot`.
- `std.tasks.PoolTasks` in a test needs `test_caps: [.Scheduler]` in the manifest.
- Tests use `std.sys.Clock.Fixed` and `std.tasks.Tasks.Deterministic`; loopback servers live in the test file.
- One `provide` list is sorted by dependencies: a layer that needs `S` gets `S` with every wrapper of that list around it, also a
  wrapper written after it. A layer that must see the bare `S` goes into an outer `provide` of its own.
- A test or `main` must `provide` every service it reaches, also one that has a `default` layer.
- `Dep.caps` must cover everything the dependency declares, its own dependencies included.
- A package folder without a `.blood` source makes the whole workspace refuse. Add the manifest and a source together.
- `bsqlite` has FTS5 and WAL, but no recursive CTE, `json_group_*`, right/full join or `ATTACH`.

## Working fast

- `bl check <package>` first, then `bl test -k <name> <file>`. The compiler reports every error at once: fix them in one pass.
- Look at how Blood's own packages do it before guessing: `grep` the pinned source under `pkg/` and `std/`.

## Limits of the code generator (learned in the sister port)

- `blood check` does not see refusals of the code generator. Only a test that calls the function, or a full build, does.
- A layer carries the state fields of every layer below it, once per way it is reached. One call may carry 65,536 and nest 64 deep;
  beyond that a full build says "[solve] unsupported generics" while `check` is green. So: few layers, each with few `needs`, and
  toolsets are plain functions (see DECISIONS D3), not layers around layers.
- The code of a `fork` grows with the SQUARE of the fields its block can reach: each field is stored with the type of the whole packet beside it. At
  9,000 fields four functions had 1.2 to 2.6 GB of text each and the program no longer built ("translation unit is too large"). What keeps it small:
  - A block that reaches the session's layers is handed over as a closure parameter, `fn beside(job: || -> ()) { scope { let t = fork { job() } … } }`.
    Then the packet is one pointer. See `beside_screen` in `app/screen.blood` and `beside_reader` in `packages/modes/rpc.blood`.
  - That only moves the cost: the closure itself is as large as the packet was. What helps is fewer fields. The tools, the model requests, the side questions, the addresses and the routes
    of a session stand behind desks (`packages/core/desk.blood`, `app/desks.blood`): one task has the real services, everybody else sees a channel. A new service that needs several of the
    session's own services, and that many others need, gets a desk too. A new function in one of these services needs its case in `*_desk.blood`, or callers over the desk get the default answer.
  - A layer that many others need (`omp.ext.App`, `omp.core.Front`) needs next to nothing itself. What it does now and then goes through a channel to
    one task that has the services; see `run_extension_jobs`.
  - A layer does not ask a second large service for one function when a service it has already can pass it on (`Panels.compact`, `Panels.limits`).
- `std.sys.Host` and an Env or Stdio test layer go into separate `provide`s.

- Files named `*_tests.blood` and `*_spec.blood` are left out of builds, and a `test` block in a product file must not use helpers from them (the build loads it). Product code must never carry such a name; `bl check` and `bl test` stay green and only the build fails.
- Building the whole program (and testing `app/`) takes more than 12 GB of memory since the extensions are in. A build that ends with exit 137 and no message was stopped by a memory limit.
- Two test files of one package must not give a layer the same name: `bl check` refuses the second one (`duplicate_definition`), also for `priv` layers.
- A layer that provides a service and needs the same one must pass on every function it does not change. One that is left out is answered
  by the service's own default, for everything inside, and neither `check` nor a package test says so. A function new in a service means a look at every such layer.
- Every different stack of layers makes a copy of all code below it. Never choose between layers with a `match` whose arms each hold `provide { … } { the_rest(…) }`:
  three ways to be in front times two extension desks had the whole session in the program nine times (505 MB, builds over 20 GB; afterwards 191 MB and five minutes).
  Write one layer that takes the choice as a parameter and looks it up in each function; see `app/ways.blood`. The same holds for a layer that can be off: pass an `Option`.
- A layer cannot be provided inside a closure, and a failure cannot leave a `Shared.with` callback with `?`: call a function that provides, take the result out with `try`, and match outside.
- A value filled inside the closure of a service call (`Servers.with { … }`) and then moved out, in a function that also passes a closure on, can stop the program build although the type check passes. Fetch the value in a function of its own.
- More ways to "UseUninit" and "view_escapes" that only the program build refuses: a closure handed on inside a loop; a pair that is written again
  in a loop that calls a closure; a closure written as an argument inside a large function. Put the call in a small function of its own, turn the loop
  into a function that calls itself, and take what it keeps with `move`. Build with `--all-errors`, or each build shows only the first refusal.
- `std.os.host_cpu()` counts as FFI: nothing that a worker's layer reaches (an `http.WorkerHandler`, for one) may call it, however deep. Ask for it outside and pass the text in, as `MediaCall.arch` does.
- `Task.cancel` cancels the whole `scope` the task was forked in, not the task alone: `scope_token().is_cancelled()` is true from then on, and
  reads and writes on sockets fail. Cancel as the last thing in a scope, and put what still has to work (requests, goodbyes) behind it.
- `std.sys.Fs.stat` and `exists` do not follow links: a link to a folder is not a folder, and a link that leads nowhere exists. Use `omp.util.stat_of` and `omp.util.is_there`; keep `Fs.stat` only for what is deleted, renamed or hidden.
- SQLite keeps its log beside the real file, `bsqlite` beside the path it was given: open a database through `omp.util.database_file(path)`, or two programs write a linked one with two logs and can destroy it.
