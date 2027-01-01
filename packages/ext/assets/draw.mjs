// What extensions draw, as rows for omp: pi-tui nodes, objects that render themselves, lists of lines. Loaded when something draws.
import * as tui from "./tui.mjs";
import { facts, reportError } from "./api.mjs";
import { ask, tell } from "./wire.mjs";

const SPINNER_MS = 80;

// ── The theme ────────────────────────────────────────────────────────────────

const HELPERS = { bold: tui.bold, underline: tui.underline, strikethrough: tui.strikethrough, inverse: tui.inverse };

/** A theme as extensions get it: its methods stand alone, and the text attributes have names. */
function extensionTheme(theme) {
	return new Proxy(theme, {
		get(target, key) {
			if (key === "italic") return text => theme.style("em", text);
			if (Object.hasOwn(HELPERS, key)) return HELPERS[key];
			const value = Reflect.get(target, key, target);
			return typeof value === "function" ? value.bind(target) : value;
		},
		has: (target, key) => key === "italic" || Object.hasOwn(HELPERS, key) || Reflect.has(target, key),
	});
}

let shown = tui.PLAIN_THEME;
let facade = extensionTheme(shown);
let told = "null";
/** omp's theme, told as `{name, depth, symbolPreset, colorBlindMode}`. Without a screen there are no colours. */
export function themeNow() {
	const now = JSON.stringify(facts.theme ?? null);
	if (now !== told) {
		told = now;
		try {
			shown = facts.theme ? tui.loadThemeSync(facts.theme.name, facts.theme) : tui.PLAIN_THEME;
		} catch {
			shown = tui.loadThemeSync("dark", facts.theme);
		}
		facade = extensionTheme(shown);
		if (facts.theme) tui.setCurrentTheme(shown);
	}
	return facade;
}

export async function namedTheme(name) {
	try {
		return extensionTheme(await tui.loadTheme(name, facts.theme));
	} catch {
		return undefined;
	}
}

// ── Nodes ────────────────────────────────────────────────────────────────────

const isRows = value => typeof value === "object" && value !== null && !Array.isArray(value) && !tui.isUiNode(value) && typeof value.render === "function";

function paintRows(rows, width, onError) {
	try {
		return rows.render(width).map(row => tui.truncate(String(row), width, ""));
	} catch (error) {
		onError(error);
		const message = error instanceof Error ? error.message : String(error);
		return [tui.truncate(`${shown.symbols.symbol("status.warning")} extension render failed: ${message}`, width)];
	}
}

/** An object that renders itself, as a node. In a custom view it gets keys and pastes as a terminal sends them. */
function canvas(rows, { revision, takesInput, onError }) {
	const again = tui.signal(0);
	tui.onCleanup(() => rows.dispose?.());
	const paint = width => {
		revision();
		again();
		return paintRows(rows, width, onError);
	};
	if (!takesInput || typeof rows.handleInput !== "function") return tui.jsx("canvas", { paint });
	const deliver = data => {
		try {
			rows.handleInput(data);
		} catch (error) {
			onError(error);
		}
		again.set(tui.untrack(again) + 1);
		return true;
	};
	return tui.jsx("canvas", { paint, onKey: key => key.kind !== "release" && deliver(key.raw), onPaste: paste => deliver(`\u001b[200~${paste.text}\u001b[201~`) });
}

/** What a renderer returned, as nodes; nothing when it draws nothing. */
function nodesOf(output, options) {
	if (output === undefined || output === null || typeof output === "boolean" || output === "") return undefined;
	if (["string", "number", "function"].includes(typeof output) || tui.isUiNode(output)) return output;
	if (Array.isArray(output)) {
		const nodes = output.map(item => nodesOf(item, options)).filter(item => item !== undefined);
		return nodes.length > 0 ? nodes : undefined;
	}
	if (isRows(output)) return canvas(output, options);
	throw new TypeError("Extension UI returned neither pi-tui nodes nor a { render(width) } rows object");
}

/** Whether an output is one object that renders itself. */
export const hasOwnRows = output => typeof output === "object" && output !== null && !Array.isArray(output) && !tui.isUiNode(output) && isRows(output);

const single = nodes => (tui.isUiNode(nodes) ? nodes : tui.jsx("col", { children: nodes }));

/** The rows of a renderer's output, once; nothing when it draws nothing. */
export function rowsOnce(output, width, onError) {
	themeNow();
	return tui.createRoot(dispose => {
		try {
			const nodes = nodesOf(output, { revision: () => 0, onError });
			return nodes === undefined ? undefined : [...tui.renderBlock(single(nodes), width, { theme: shown }).rows];
		} finally {
			dispose();
		}
	});
}

/** One row of styled text: a string or spans. */
export const textRow = (spans, width) => rowsOnce(tui.jsx("text", { spans: typeof spans === "string" ? [{ t: spans }] : spans, truncate: true }), width, () => {})?.[0] ?? "";
export const widthOf = text => tui.visibleWidth(text);
export const boxGlyphs = () => (themeNow(), shown.symbols.box);

// ── Views that stay ──────────────────────────────────────────────────────────

const size = tui.signal({ columns: 80, rows: 24 });
const themeSignal = tui.signal(shown);
/** After omp told something: open views are drawn again when it concerns them. */
export function factsChanged() {
	const { columns = 80, rows = 24 } = facts;
	const old = tui.untrack(size);
	if (old.columns !== columns || old.rows !== rows) size.set({ columns, rows });
	themeNow();
	if (tui.untrack(themeSignal) !== shown) themeSignal.set(shown);
}

const hostOf = revision => ({
	requestRender: () => revision.set(tui.untrack(revision) + 1),
	size,
	suspend: async () => {
		throw new Error("not ported yet: ui.suspend");
	},
});

/** One view: drawn again whenever a signal it read changes, and every frame while it shows something that moves. */
class View {
	#dispose;
	#ticker;
	#focus;
	#root;

	constructor(make, { revision = tui.signal(0), takesInput = false, onError, onRows }) {
		factsChanged();
		const clock = tui.signal(0);
		const started = performance.now();
		tui.createRoot(dispose => {
			this.#dispose = dispose;
			this.#root = single(nodesOf(make(hostOf(revision)), { revision, takesInput, onError }) ?? []);
			this.#focus = tui.signal(takesInput ? this.#root : null);
			const fixed = value => () => value;
			const env = {
				theme: themeSignal,
				focus: this.#focus,
				reduceMotion: fixed(false),
				spinnerInterval: fixed(SPINNER_MS),
				hyperlinks: fixed(false),
				clock: () => {
					this.#ticker ??= setInterval(() => clock.set(performance.now() - started), SPINNER_MS);
					return clock();
				},
			};
			let last;
			tui.effect(() => {
				const rows = [...tui.paintNode(env, this.#root, size().columns).rows];
				const now = rows.join("\n");
				if (now !== last) onRows(rows);
				last = now;
			});
		});
	}

	#widget() {
		const path = tui.pathTo([this.#root], this.#focus());
		return { path, widget: path.length > 0 ? tui.widgetFor(path.at(-1)) : undefined, context: path.length > 0 && tui.widgetContext(path, { focus: node => this.#focus.set(node), pageRows: 10 }) };
	}

	key(key) {
		tui.batch(() => {
			const { path, widget, context } = this.#widget();
			if (!tui.bubbleKey(path, key)) widget?.key?.(path.at(-1), key, context);
		});
	}

	paste(paste) {
		tui.batch(() => {
			const { path, widget, context } = this.#widget();
			if (!tui.bubblePaste(path, paste)) widget?.paste?.(path.at(-1), paste, context);
		});
	}

	close() {
		clearInterval(this.#ticker);
		this.#dispose();
	}
}

const placed = new Map();
/** A widget, header or footer. `content` are lines, a factory, or nothing to take it away. */
export function place(slot, key, content, options) {
	const name = `${slot}:${key}`;
	placed.get(name)?.close();
	placed.delete(name);
	const show = (rows, drawn) => tell("ui", { slot, key, rows, options, drawn });
	if (content === undefined || content === null) return show(null);
	if (typeof content !== "function") return show([content].flat().map(String));
	try {
		placed.set(name, new View(host => content(host, themeNow()), { onRows: rows => show(rows, true), onError: error => reportError("<ui>", slot, error) }));
	} catch (error) {
		show(null);
		reportError("<ui>", slot, error);
	}
}

const keybindings = {
	matchesId: (id, action) => facts.keys?.[action]?.includes(id) ?? false,
	matches: (event, action) => event?.kind !== "release" && keybindings.matchesId(typeof event === "string" ? event : event?.id, action),
	getKeys: action => [...(facts.keys?.[action] ?? [])],
};

const open = new Map();
let lastView = 0;
/** `ctx.ui.custom`: a view with the keyboard until `done` is called, `options.signal` stops it or omp closes it. */
export function custom(factory, { signal, onHandle, ...options } = {}) {
	return new Promise((resolve, reject) => {
		const id = ++lastView;
		const revision = tui.signal(0);
		let closed = false;
		const finish = settle => {
			if (closed) return;
			closed = true;
			signal?.removeEventListener("abort", stop);
			open.get(id)?.close();
			open.delete(id);
			tell("view", { view: id, rows: null });
			settle();
		};
		const stop = () => finish(() => reject(signal.reason ?? new DOMException("Dialog aborted", "AbortError")));
		if (signal?.aborted) return stop();
		signal?.addEventListener("abort", stop, { once: true });
		const fail = error => finish(() => reject(error));
		const mount = output => {
			if (closed) return output?.dispose?.();
			// omp answers when the view is gone, or at once with an error when it has no place for one.
			ask("ui.custom", { view: id, ...options }).then(() => finish(() => resolve(undefined)), fail);
			const onRows = rows => tell("view", { view: id, rows });
			open.set(id, new View(() => output, { revision, takesInput: true, onRows, onError: error => reportError("<ui>", "custom view", error) }));
			const handle = { close: () => finish(() => resolve(undefined)), isFocused: () => !closed };
			onHandle?.(Object.defineProperty(handle, "closed", { get: () => closed }));
		};
		const done = result => finish(() => resolve(result));
		(async () => mount(await factory(hostOf(revision), themeNow(), keybindings, done)))().catch(fail);
	});
}

/** A key or a paste of the person, for an open view. */
export function input({ view, key, paste }) {
	const target = open.get(view);
	if (key) target?.key(key);
	if (paste) target?.paste(paste);
}

export function closeViews() {
	for (const view of placed.values()) view.close();
	placed.clear();
}
