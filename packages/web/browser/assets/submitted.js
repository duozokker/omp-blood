// What the form around a field submits, and setting the value of the custom element the field sits in, as upstream's
// forms.ts does it. Runs in the page's own world. Without `beforeKey` it only reads.
async function (control, beforeKey, waitMs, requested) {
	const up = node => node.parentElement || (node.parentNode && node.parentNode.host) || null;
	const hostOf = control => {
		for (let node = control; node; node = up(node)) if (node.localName && node.localName.includes("-")) return node;
		return null;
	};
	const formOf = (control, host) => {
		if (control.form && control.form.localName === "form") return control.form;
		for (let node = host || control; node; node = up(node)) if (node.localName === "form") return node;
		return null;
	};
	const asText = value => {
		if (value === null || value === undefined) return "";
		if (typeof value === "string") return value;
		if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString();
		try {
			return typeof value === "object" ? JSON.stringify(value) : String(value);
		} catch {
			return String(value);
		}
	};
	const hiddenIn = host => {
		const found = Array.from(host.querySelectorAll("input[type=hidden]"));
		if (host.shadowRoot) found.push(...host.shadowRoot.querySelectorAll("input[type=hidden]"));
		return found;
	};
	const snapshot = (control, host) => {
		const form = formOf(control, host);
		const entries = [];
		if (form) {
			try {
				for (const [name, value] of new FormData(form)) entries.push([name, typeof value === "string" ? value : value.name]);
			} catch {}
		}
		const hidden = host ? hiddenIn(host) : [];
		for (const input of hidden) {
			if (!form || input.form !== form) entries.push(["hidden " + (input.name || input.id), input.value]);
		}
		const hasValue = !!host && host !== control && "value" in host;
		if (hasValue) entries.push([host.localName + ".value", asText(host.value)]);
		const watched = hidden.map(input => input.name || input.id || "input[type=hidden]");
		if (hasValue) watched.push(host.localName + ".value");
		if (host && host.constructor && host.constructor.formAssociated === true) watched.push("<" + host.localName + ">'s form value");
		const visible = "value" in control ? asText(control.value) : control.textContent || "";
		return { host: host ? host.localName : null, visible, entries, watched, hasValue, waits: hidden.length > 0 || !!form };
	};
	if (beforeKey === null) return snapshot(control, hostOf(control));
	const doc = document;
	const host = hostOf(control);
	const shown = ("value" in control ? asText(control.value) : control.textContent || "").trim();
	const ISO = /^\d{4}-\d{2}-\d{2}$/;
	const pad = number => String(number).padStart(2, "0");
	const iso = (year, month, day) => {
		const [y, m, d] = [Number(year), Number(month), Number(day)];
		const date = new Date(Date.UTC(y, m - 1, d));
		return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
			? String(y).padStart(4, "0") + "-" + pad(m) + "-" + pad(d)
			: undefined;
	};
	const toIso = text => {
		if (ISO.test(text)) return iso(...text.split("-"));
		const adapter = host.dateAdapter;
		if (adapter && typeof adapter.parse === "function") {
			try {
				// duet's adapters call createDate(year, month, day) with a one-based month; its ISO one returns a Date.
				const parsed = adapter.parse(text, (year, month, day) => ({ year, month, day }));
				if (parsed instanceof Date && !Number.isNaN(parsed.getTime())) {
					return iso(parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate());
				}
				if (parsed && "year" in parsed) {
					const date = iso(parsed.year, parsed.month, parsed.day);
					if (date) return date;
				}
			} catch {}
		}
		let match = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(text);
		if (match) return iso(match[1], match[2], match[3]);
		match = /^(\d{1,2})([./-])(\d{1,2})\2(\d{4})$/.exec(text);
		if (!match) return undefined;
		const [, first, separator, second, year] = match;
		const lang = ((host.closest("[lang]") || doc.documentElement).getAttribute("lang") || navigator.language || "").toLowerCase();
		// Day first unless only a month can come first, or a US slash date.
		const monthFirst = Number(first) <= 12 && (Number(second) > 12 || (separator === "/" && (lang === "en" || lang.startsWith("en-us"))));
		return monthFirst ? iso(year, first, second) : iso(year, second, first);
	};
	const current = asText(host.value);
	const dated =
		/date/i.test(host.localName) ||
		(host.dateAdapter && typeof host.dateAdapter.parse === "function") ||
		ISO.test(current) ||
		hiddenIn(host).some(input => ISO.test(input.value));
	const next = dated ? toIso(shown) : requested ?? shown;
	if (next === undefined) return { set: null, state: snapshot(control, host) };
	host.value = next;
	host.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
	host.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
	// The host's own value reads back at once; its hidden input or form value follows its next render.
	const followed = () => {
		const state = snapshot(control, host);
		const key = JSON.stringify(state.entries.filter(([name]) => name !== host.localName + ".value"));
		const before = JSON.stringify(JSON.parse(beforeKey).filter(([name]) => name !== host.localName + ".value"));
		return { state, done: key !== before };
	};
	let result = followed();
	const deadline = Date.now() + waitMs;
	while (!result.done && result.state.waits && Date.now() < deadline) {
		await new Promise(resolve => setTimeout(resolve, 25));
		result = followed();
	}
	return { set: next, state: result.state };
}
