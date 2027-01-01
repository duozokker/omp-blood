// Entering text into a field, as upstream's interactions.ts does it inside the page, and its field-format.ts: whether a
// page only formatted what was entered. Adds to the helpers of `page-kit.js`.
(() => {
"use strict";
const kit = globalThis.__ompTernKit;
if (!kit || kit.focusField) return;
const TEXT_ENTRY_INPUT_TYPES = ["text", "search", "email", "url", "tel", "password", "number"];
const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
const PICKER_INPUT_TYPES = ["color", "date", "datetime-local", "month", "time", "week", "range"];

// The field the running call enters text into.
let node = null;

/** A currency as locales write it: a symbol (`€`, `CA$`, `$US`), an ISO code, or a local abbreviation. */
const CURRENCY = `\\p{Lu}{0,3}\\p{Sc}(?:\\s?\\p{Lu}{2,3})?|${Intl.supportedValuesOf("currency").join("|")}|kr\\.?|zł|Kč|Ft|Fr\\.?|lei|Rp|RM|R`;

/**
 * A whole amount: sign, currency, integer (plain, or grouped in one locale's way), decimals, unit. One comma before
 * three digits groups them (`1,234`); one point before three digits is a decimal point (`1.234`), so an integer that
 * comes back as `1.234` is not read as grouped. One or two digits after a group are decimals even behind the mark that
 * groups (`1.234.56`).
 */
const AMOUNT = new RegExp(
	`^\\s*(?<sign>[-−]?)\\s?(?<currency>(?:${CURRENCY})?)\\s?(?<inner>[-−]?)(?:` +
		"(?<grouped>[1-9]\\d{0,2}(?:(?:,\\d{3})+(?!,)|(?:\\.\\d{3})+(?=,)|(?<mark>[.,])\\d{3}(?:\\k<mark>\\d{3})*(?=\\k<mark>\\d{1,2}(?!\\d))|(?:\\.\\d{3}){2,}(?!\\.)|(?:['’\\s]\\d{3})+)" +
		"|[1-9]\\d?(?:,\\d{2})+,\\d{3}(?!,))" +
		`|(?<plain>\\d*))(?:[.,](?<decimals>\\d+))?\\s?(?<unit>(?:${CURRENCY}|%)?)\\s*$`,
	"u",
);

function readAmount(text) {
	const parts = AMOUNT.exec(text)?.groups;
	if (!parts) return undefined;
	const integer = (parts.grouped ?? parts.plain ?? "").replace(/\D/g, "");
	const decimals = parts.decimals ?? "";
	if (!integer && !decimals) return undefined;
	return {
		sign: (parts.sign + parts.inner).replace("−", "-"),
		unit: parts.currency + parts.unit,
		grouped: parts.grouped !== undefined,
		integer,
		decimals,
	};
}

/**
 * The same number: the page may add a currency or `%`, grouping, a zero before a bare decimal, or zeros after the
 * decimals. Zeros that make three decimals are refused where they could be a thousand: `459.000` is 459,000 to a page
 * that groups with points.
 */
function isSameAmount(wanted, actual) {
	if (actual.decimals.length === 3 && wanted.decimals.length < 3 && /^[1-9]\d{0,2}$/.test(actual.integer))
		return false;
	return (
		actual.sign === wanted.sign &&
		(!wanted.unit || actual.unit === wanted.unit) &&
		(!wanted.grouped || actual.grouped) &&
		(actual.integer === wanted.integer || (!wanted.integer && actual.integer === "0")) &&
		actual.decimals.startsWith(wanted.decimals) &&
		/^0*$/.test(actual.decimals.slice(wanted.decimals.length))
	);
}

/**
 * Marks that only separate characters: blanks, brackets around a leading area code, `-`, `/` or `:` between two
 * characters, and two or more points in one run of digits (`25.12.2026`). A minus before a number, brackets around a
 * whole one (`(50)`, a negative amount) and a single point, which marks decimals, are not among them.
 */
const SEPARATOR = new RegExp(
	[
		"\\s",
		"\\((?=\\d{1,5}\\)[\\s-]{0,3}[\\p{L}\\p{N}])",
		"(?<=\\(\\d{1,5})\\)(?=[\\s-]{0,3}[\\p{L}\\p{N}])",
		"(?<=[\\p{L}\\p{N})])[-/:](?=[\\p{L}\\p{N}])",
		"(?<=[\\p{L}\\p{N})]\\s)[-/:](?=\\s[\\p{L}\\p{N}])",
		"(?<=\\d)\\.(?=\\d+\\.\\d)",
		"(?<=\\d\\.\\d+)\\.(?=\\d)",
	].join("|"),
	"gu",
);

/** Split `text` into its characters and the separators before each index of them. */
function splitSeparators(text) {
	const separators = new Map();
	let characters = "";
	let end = 0;
	for (const { 0: mark, index } of text.matchAll(SEPARATOR)) {
		characters += text.slice(end, index);
		end = index + mark.length;
		// The bracket that closes an area code is the separator; the one that opens it stands before nothing.
		if (mark !== "(") separators.set(characters.length, (separators.get(characters.length) ?? "") + mark);
	}
	return { characters: characters + text.slice(end), separators };
}

/**
 * The same characters in the same order: the page may change their case and add separators, or restyle one between
 * digits. Digits asked for with separators between them keep their groups: `12/2026` cut to `12/20/26` is another date.
 */
function isSameText(requested, shown) {
	const wanted = splitSeparators(requested);
	const actual = splitSeparators(shown);
	if (!wanted.characters || actual.characters.toLowerCase() !== wanted.characters.toLowerCase()) return false;
	const betweenDigits = index => /^\d\d$/.test(wanted.characters.slice(Math.max(0, index - 1), index + 1));
	let grouped = false;
	for (const [index, separator] of wanted.separators) {
		const now = actual.separators.get(index);
		if (now === undefined) return false;
		if (betweenDigits(index)) grouped = true;
		else if (now !== separator) return false;
	}
	if (!grouped) return true;
	for (const index of actual.separators.keys()) {
		if (!wanted.separators.has(index) && betweenDigits(index)) return false;
	}
	return true;
}

/** Longest text read as a formatted value: no card, phone, date or amount comes near it, and the patterns backtrack. */
const MAX_FORMATTED_CHARS = 200;

/**
 * Whether a field shows `requested` with nothing but formatting the page added, as card, phone, date and amount fields
 * do. A digit, sign or decimal point that was dropped, added, moved or reordered is a different value.
 */
function isFormattedValue(kind, requested, shown) {
	if (Math.max(requested.length, shown.length) > MAX_FORMATTED_CHARS) return false;
	switch (kind) {
		case "text":
		case "tel":
		case "search": {
			const wanted = readAmount(requested);
			const actual = wanted && readAmount(shown);
			if (actual) return isSameAmount(wanted, actual);
			// Behind a currency only blanks and case may differ (`R12345678`, an id, as `R 1234 5678`): as text, the minus
			// in `CHF - 50` would pass for a separator.
			const [asked, now] = [requested, shown].map(text => text.replace(/\s/g, "").toLowerCase());
			return (!wanted?.unit || asked === now) && isSameText(requested, shown);
		}
		case "email":
			return shown !== "" && shown.toLowerCase() === requested.toLowerCase();
		default:
			return false;
	}
}

Object.assign(kit, {
	focusField: (sel, replacing) => {
		node = kit.requireFirst(sel);
		// Focusing a contenteditable puts the caret at its start, which an editor syncs into its own state
		// and may apply back to the page a task later (Slate renders it), over the selection fill makes. A
		// fill selects the contents first, so focusing keeps them selected and the editor syncs that.
		if (replacing && node.isContentEditable) {
			const range = node.ownerDocument.createRange();
			range.selectNodeContents(node);
			const selection = node.ownerDocument.getSelection();
			selection?.removeAllRanges();
			selection?.addRange(range);
		}
		// Whether the field itself took focus, even if its focus handler then moved it on.
		let tookFocus = false;
		const onFocus = () => {
			tookFocus = true;
		};
		node.addEventListener?.("focus", onFocus);
		node.focus?.();
		node.removeEventListener?.("focus", onFocus);
		if (node.isConnected === false) return { refusal: "detached" };
		if (node.matches(":disabled")) return { refusal: "disabled" };
		if (node.readOnly) return { refusal: "read-only" };
		const kind =
			node.namespaceURI !== HTML_NAMESPACE
				? undefined
				: node.localName === "textarea"
					? "textarea"
					: node.localName === "input" && node.type && TEXT_ENTRY_INPUT_TYPES.includes(node.type)
						? node.type
						: undefined;
		// A native text field itself must take focus. Inside a rich editor, the editing host can take it instead.
		const active = node.getRootNode().activeElement;
		const focused =
			active === node ||
			(!kind &&
				!!active &&
				(node.contains(active) || (active.isContentEditable === true && active.contains(node))));
		if (!focused) {
			// A field whose focus handler moves focus on to another text field (a picker opening its own
			// input over it) takes typed keys there, the way a user's keys go: nothing to verify on this one.
			// Focus some other field already held while this one never took it is no handoff.
			const handedOff =
				kind &&
				!replacing &&
				tookFocus &&
				!!active &&
				!active.contains(node) &&
				// A modal dialog is no picker field: it makes the target inert. Its root is the active
				// element's own, which the page-level modal check cannot see into when it is a shadow root.
				!active.closest?.("dialog:modal") &&
				active.namespaceURI === HTML_NAMESPACE &&
				(active.localName === "textarea" ||
					(active.localName === "input" && !!active.type && TEXT_ENTRY_INPUT_TYPES.includes(active.type)));
			if (handedOff) return { customHost: false, handedOff: true };
			return { refusal: kind ? "field-unfocused" : "unfocused" };
		}
		// A control inside a custom element (a date picker) may show text its host never submits; the caller
		// then compares the form's submitted values around the input. Walks out of shadow roots to their hosts.
		let customHost = false;
		for (
			let current = node;
			current && !customHost;
			current = current.parentElement ?? current.parentNode?.host ?? null
		) {
			customHost = current.localName?.includes("-") === true;
		}
		if (kind && !replacing) {
			const selection = {
				kind,
				value: node.value,
				start: node.selectionStart,
				end: node.selectionEnd,
				badInput: node.validity.badInput,
			};
			return { selection, customHost };
		}
		return { customHost };
	},
	writeField: wanted => {
		if (node.isContentEditable) node.focus?.();
		// The native setter bypasses value trackers that frameworks (React) install on the element, so
		// they see the new value as a change instead of their own write. It is looked up past the
		// prototypes of a customized built-in (`<input is=…>`), which do not own `value`. A page class
		// that defines its own `value` accessor is not on the chain this function sees, so that accessor
		// never runs here.
		let proto = Object.getPrototypeOf(node);
		let descriptor;
		while (proto && !(descriptor = Object.getOwnPropertyDescriptor(proto, "value"))) {
			proto = Object.getPrototypeOf(proto);
		}
		const setValue = descriptor?.set;
		const write = next => (setValue ? setValue.call(node, next) : (node.value = next));
		// Like the browser's own, input leaves a shadow root and change stays inside it.
		const report = () => {
			node.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
			node.dispatchEvent(new Event("change", { bubbles: true }));
		};
		const kind = node.type?.toLowerCase() ?? "";
		// localName, not tagName: an XHTML page keeps the tag's lower case.
		if (node.namespaceURI === HTML_NAMESPACE && node.localName === "input" && PICKER_INPUT_TYPES.includes(kind)) {
			const before = node.value ?? "";
			// Tried on a plain input with the same type, min, max and step: a value written to the live
			// control and then put back would still cut it off from its value attribute, and a copy of a
			// customized built-in would run the page's constructor. It takes the target's namespace, which
			// an XML document's createElement would drop for a generic element that keeps any value.
			const probe = node.ownerDocument.createElementNS(node.namespaceURI, "input");
			for (const name of ["type", "min", "max", "step"]) {
				const attribute = node.getAttribute(name);
				if (attribute !== null) probe.setAttribute(name, attribute);
			}
			probe.value = wanted;
			// The browser normalises what it accepts (a colour to #rrggbb, a time's seconds), turns what
			// it rejects into "" (a colour into #000000, a range into its midpoint) and clamps a range. A
			// colour stored as #000000 is accepted only if it draws black, so the browser resolves it rather
			// than a parser saying it is well-formed (`var(--missing)` is, and is still refused). A
			// rejected range number can land on the midpoint it coerces to (`0x5`), so its spelling is
			// checked against the decimal form the browser parses. Only the date and time types can be
			// cleared.
			const actual = probe.value;
			let refused;
			if (kind === "color") {
				// A colour the canvas cannot parse keeps the white set first, so it draws white.
				const paint = new OffscreenCanvas(1, 1).getContext("2d");
				let drawsBlack = false;
				if (paint) {
					paint.fillStyle = "#ffffff";
					paint.fillStyle = wanted;
					paint.fillRect(0, 0, 1, 1);
					const [red, green, blue] = Array.from(paint.getImageData(0, 0, 1, 1).data);
					drawsBlack = red === 0 && green === 0 && blue === 0;
				}
				refused = actual === "#000000" && !drawsBlack;
			} else if (kind === "range") {
				refused =
					!/^-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(wanted) || Number(actual) !== Number(wanted);
			} else {
				refused = wanted !== "" && actual === "";
			}
			// A picker reports a pick that changes the value, not one that keeps it.
			if (!refused && actual !== before) {
				write(wanted);
				report();
			}
			return { target: "picker", kind, refused, expected: actual };
		}
		if (node.isContentEditable) {
			// An element inside an editing host is usually not focusable, so its host is focused. Input goes to
			// whatever holds focus, so focus has to end on the host or on an element between it and the target;
			// a host whose focus handler moved it elsewhere (or an inert one, which leaves it on the body) would
			// have the replacement land outside it. The element's own root (its document, or a shadow root,
			// closed ones included) says which of its elements holds focus.
			let host = node.parentElement?.isContentEditable ? node.parentElement : null;
			while (host?.parentElement?.isContentEditable) host = host.parentElement;
			host?.focus();
			const active = node.getRootNode().activeElement;
			if (!active?.contains(node) || !(host ?? node).contains(active)) return { target: "unfocused" };
			// Rich-text editors (Slate, Lexical) keep their own document and either undo a direct DOM write
			// or stop tracking the element, so the old text is selected for the input that replaces it.
			const range = node.ownerDocument.createRange();
			range.selectNodeContents(node);
			const selection = node.ownerDocument.getSelection();
			selection?.removeAllRanges();
			selection?.addRange(range);
			// The browser keeps a deletion inside the editing host, so a host with any contents is cleared.
			// Inside a host, Backspace over contents that draw nothing deletes the character before them, so
			// an element there is cleared only when its contents draw something (text, an image).
			const deletable = node.parentElement?.isContentEditable
				? Array.from(range.getClientRects()).some(rect => rect.width > 0 && rect.height > 0)
				: !range.collapsed;
			return { target: "editable", deletable };
		}
		const fieldKind =
			node.namespaceURI !== HTML_NAMESPACE
				? undefined
				: node.localName === "textarea"
					? "textarea"
					: node.localName === "input" && TEXT_ENTRY_INPUT_TYPES.includes(kind)
						? kind
						: undefined;
		if (fieldKind && node.getRootNode().activeElement !== node) return { target: "unfocused" };
		const before = node.value;
		if ("value" in node) write("");
		// Inserting a value fires its own input event; an empty value inserts nothing,
		// so report the clear itself when there was something to clear.
		if (wanted === "" && before) report();
		return { target: "field", kind: fieldKind };
	},
	// The field holds `expected`, or what it shows instead.
	fieldHolds: (kind, expected, numeric) => {
		if (!node.isConnected || (kind === "textarea" ? node.localName !== kind : node.localName !== "input" || node.type !== kind)) {
			return { state: "replaced" };
		}
		if (kind === "email") {
			// Email's value getter applies the browser's whitespace and comma-list rules.
			const probe = node.ownerDocument.createElementNS(node.namespaceURI, "input");
			probe.type = kind;
			probe.multiple = node.multiple;
			probe.value = expected;
			expected = probe.value;
		}
		const actual = node.value;
		if (actual === expected || (numeric && actual !== "" && Number(actual) === Number(expected))) return { state: "matched" };
		return { state: "mismatch", shown: kind === "password" ? "" : actual, formatted: isFormattedValue(kind, expected, actual) };
	},
	// Text that goes in at once fires no key events, which pages that search as you type wait for.
	fieldKeys: key => {
		for (const type of ["keydown", "keyup"]) {
			const field =
				node.namespaceURI === HTML_NAMESPACE &&
				(node.localName === "textarea" || (node.localName === "input" && TEXT_ENTRY_INPUT_TYPES.includes(node.type)));
			if (!field || node.getRootNode().activeElement !== node) return;
			node.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true, composed: true }));
		}
	},
	markField: () => kit.markElement(node),
});
})();
