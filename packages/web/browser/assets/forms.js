function (target) {
	const doc = document;
	const NOT_TEXT = new Set(["script", "style", "svg", "template", "noscript", "select", "textarea", "datalist", "option"]);
	const collapse = text => String(text).replace(/\s+/g, " ").trim();
	const clip = (text, max = 160) => (text.length > max ? text.slice(0, max - 1) + "…" : text);
	const textOf = (node, skip) => {
		let out = "";
		const walk = current => {
			for (const child of current.childNodes) {
				if (child.nodeType === 3) out += child.data;
				else if (child.nodeType === 1 && child !== skip && !NOT_TEXT.has(child.localName)) {
					if (child.localName === "img" && child.alt) out += " " + child.alt + " ";
					else walk(child);
				}
			}
		};
		walk(node);
		return clip(collapse(out));
	};
	const unique = selector => {
		try {
			return doc.querySelectorAll(selector).length === 1;
		} catch {
			return false;
		}
	};
	const selectorOf = el => {
		if (el.id && unique("#" + CSS.escape(el.id))) return "#" + CSS.escape(el.id);
		const name = el.getAttribute("name");
		if (name) {
			const byName = el.localName + '[name="' + CSS.escape(name) + '"]';
			if (unique(byName)) return byName;
		}
		const parts = [];
		for (let node = el; node && node.nodeType === 1 && node !== doc.documentElement; node = node.parentElement) {
			if (node !== el && node.id && unique("#" + CSS.escape(node.id))) {
				parts.unshift("#" + CSS.escape(node.id));
				break;
			}
			let index = 1;
			for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
				if (sibling.localName === node.localName) index++;
			}
			parts.unshift(node.localName + ":nth-of-type(" + index + ")");
		}
		return parts.join(" > ");
	};
	const attributeText = (el, name) => collapse(el.getAttribute(name) || "");
	const labelOf = el => {
		const ids = el.getAttribute("aria-labelledby");
		if (ids) {
			const named = collapse(ids.split(/\s+/).map(id => {
				const node = doc.getElementById(id);
				return node ? textOf(node, el) : "";
			}).join(" "));
			if (named) return clip(named);
		}
		const aria = attributeText(el, "aria-label");
		if (aria) return clip(aria);
		const labels = el.labels ? Array.from(el.labels) : [];
		if (labels.length === 0 && el.id) labels.push(...doc.querySelectorAll('label[for="' + CSS.escape(el.id) + '"]'));
		if (labels.length === 0) {
			const wrapping = el.closest("label");
			if (wrapping) labels.push(wrapping);
		}
		const labelled = collapse(labels.map(label => textOf(label, el)).join(" "));
		if (labelled) return clip(labelled);
		for (const name of ["placeholder", "title"]) {
			const text = attributeText(el, name);
			if (text) return clip(text);
		}
		return null;
	};
	const isHidden = el =>
		typeof el.checkVisibility === "function" ? !el.checkVisibility({ visibilityProperty: true }) : el.getClientRects().length === 0;
	const valueText = value => {
		if (value === null || value === undefined) return null;
		if (typeof value === "string") return clip(value, 500);
		if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString();
		try {
			return clip(typeof value === "object" ? JSON.stringify(value) : String(value), 500);
		} catch {
			return clip(String(value), 500);
		}
	};
	const isCustomField = el =>
		el.localName.includes("-") && ((el.constructor && el.constructor.formAssociated === true) || "value" in el);
	const isSubmit = (el, explicitOnly) => {
		if (el.localName === "input") return el.type === "submit" || el.type === "image";
		if (el.localName !== "button") return false;
		return explicitOnly ? (el.getAttribute("type") || "").toLowerCase() === "submit" : el.type === "submit";
	};
	const summarize = (scope, kind) => {
		const isForm = kind === "form";
		let controls;
		if (isForm) {
			// Read through the prototype: a control named "elements" shadows the property.
			const listed = Array.from(Object.getOwnPropertyDescriptor(HTMLFormElement.prototype, "elements").get.call(scope));
			const custom = Array.from(scope.querySelectorAll("*")).filter(el => isCustomField(el) && !listed.includes(el));
			controls = listed.concat(custom);
		} else {
			controls = Array.from(scope.querySelectorAll("input, select, textarea, button, *")).filter(el =>
				(["input", "select", "textarea", "button"].includes(el.localName) || isCustomField(el)) &&
				(kind === "element" || (!el.form && !el.closest("form"))),
			);
		}
		const fields = [];
		const hidden = [];
		const submit = [];
		const radios = new Map();
		for (const el of controls) {
			const tag = el.localName;
			if (tag === "fieldset" || tag === "object" || tag === "output") continue;
			if (tag === "button" || (tag === "input" && ["submit", "image", "reset", "button"].includes(el.type))) {
				if (kind === "element" ? el.type !== "reset" : isSubmit(el, kind === "loose")) {
					const text = tag === "button" ? textOf(el) : collapse(el.value || el.getAttribute("alt") || "");
					submit.push({ selector: selectorOf(el), text: text || labelOf(el) || "" });
				}
				continue;
			}
			if (tag === "input" && el.type === "hidden") {
				if (el.name) hidden.push({ name: el.name, value: clip(el.value, 200) });
				continue;
			}
			const custom = tag.includes("-");
			const name = (custom ? el.getAttribute("name") : el.name) || null;
			const field = {
				selector: selectorOf(el),
				name,
				type: custom ? tag : tag === "textarea" ? "textarea" : el.type,
				label: labelOf(el),
				value: null,
				required: !!el.required || el.getAttribute("aria-required") === "true",
			};
			if (tag === "input" && el.type === "radio") {
				const key = name ?? field.selector;
				let group = radios.get(key);
				if (!group) {
					const legend = el.closest("fieldset")?.querySelector("legend");
					group = { ...field, label: legend ? textOf(legend) || null : field.label, options: [] };
					radios.set(key, group);
					fields.push(group);
				}
				group.options.push({ value: el.value, label: labelOf(el) || el.value });
				if (el.checked) group.value = el.value;
				if (el.required) group.required = true;
				continue;
			}
			if (custom) field.value = "value" in el ? valueText(el.value) : null;
			else if (tag === "select") {
				const options = Array.from(el.options);
				field.value = el.multiple ? options.filter(option => option.selected).map(option => option.value) : el.value;
				field.options = options.slice(0, 100).map(option => ({ value: option.value, label: option.label }));
				if (options.length > 100) field.moreOptions = options.length - 100;
			} else if (el.type === "checkbox") {
				field.value = el.value;
				field.checked = el.checked;
			} else if (el.type === "password") field.value = el.value ? "********" : "";
			else if (el.type === "file") field.value = Array.from(el.files || []).map(file => file.name).join(", ");
			else field.value = clip(el.value, 500);
			if (el.matches(":disabled") || el.getAttribute("aria-disabled") === "true") field.disabled = true;
			if (isHidden(el)) field.hidden = true;
			fields.push(field);
		}
		let action = null;
		let method = null;
		if (isForm) {
			// Attributes, not properties: a control named "action" or "method" shadows those.
			try {
				action = new URL(scope.getAttribute("action") || "", doc.baseURI).href;
			} catch {
				action = scope.getAttribute("action");
			}
			const declared = (scope.getAttribute("method") || "").toLowerCase();
			method = declared === "post" || declared === "dialog" ? declared : "get";
		}
		return { selector: kind === "loose" ? null : selectorOf(scope), action, method, fields, hidden, submit };
	};
	if (target) {
		const owner = "form" in target && target.form && target.form.localName === "form" ? target.form : null;
		const form = target.localName === "form" ? target : owner || target.closest("form");
		return form ? summarize(form, "form") : summarize(target, "element");
	}
	const summaries = Array.from(doc.querySelectorAll("form"), form => summarize(form, "form"));
	const loose = summarize(doc.body || doc.documentElement, "loose");
	if (loose.fields.length > 0 || loose.hidden.length > 0 || loose.submit.length > 0) summaries.push(loose);
	return summaries;
}
