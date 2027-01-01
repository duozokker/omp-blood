// The dialogs a page shows in itself, outermost only, in the document and the frames of the same origin. Each element gets an id that lasts as long as its document.
(() => {
	const SHOWN = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], .modal.in, .modal.show, dialog[open]';
	const BUTTONS = 'button, [role="button"], input[type="button"], input[type="submit"], input[type="reset"], a.btn';
	const counter = Symbol.for("omp.pageDialogCounter");
	const tag = Symbol.for("omp.pageDialogId");
	if (!window[counter]) Object.defineProperty(window, counter, { value: { next: 0, origin: String(performance.timeOrigin) } });
	const ids = window[counter];
	const flat = (text, max) => {
		const collapsed = String(text ?? "").replace(/\s+/g, " ").trim();
		return collapsed.length > max ? collapsed.slice(0, max - 1) + "\u2026" : collapsed;
	};
	const shown = element => {
		const visible = element.checkVisibility
			? element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
			: element.getClientRects().length > 0;
		if (!visible) return false;
		const rect = element.getBoundingClientRect();
		return rect.width >= 1 && rect.height >= 1;
	};
	const unique = (doc, selector) => {
		try {
			return doc.querySelectorAll(selector).length === 1;
		} catch {
			return false;
		}
	};
	const selectorOf = (element, doc) => {
		const byId = element.id ? "#" + CSS.escape(element.id) : "";
		if (byId && unique(doc, byId)) return byId;
		const role = element.getAttribute("role");
		const own =
			element.localName +
			Array.from(element.classList).slice(0, 3).map(name => "." + CSS.escape(name)).join("") +
			(role ? "[role=" + JSON.stringify(role) + "]" : "");
		if (unique(doc, own)) return own;
		const parts = [];
		for (let node = element; node.parentElement; node = node.parentElement) {
			const nodeId = node.id ? "#" + CSS.escape(node.id) : "";
			if (nodeId && unique(doc, nodeId)) {
				parts.unshift(nodeId);
				break;
			}
			const same = Array.from(node.parentElement.children).filter(child => child.localName === node.localName);
			parts.unshift(same.length > 1 ? node.localName + ":nth-of-type(" + (same.indexOf(node) + 1) + ")" : node.localName);
		}
		return parts.join(" > ");
	};
	const found = [];
	const visit = (doc, frame, depth) => {
		for (const element of doc.querySelectorAll(SHOWN)) {
			if (!shown(element)) continue;
			const outer = element.parentElement?.closest(SHOWN);
			if (outer && shown(outer)) continue;
			if (!element[tag]) Object.defineProperty(element, tag, { value: ids.origin + ":" + ids.next++ });
			const id = element[tag];
			const buttons = [];
			for (const button of element.querySelectorAll(BUTTONS)) {
				if (!shown(button)) continue;
				const label = flat(button.innerText || button.value || button.getAttribute("aria-label") || button.title, 60);
				if (label && !buttons.includes(label)) buttons.push(label);
				if (buttons.length >= 10) break;
			}
			const dialog = { id, selector: selectorOf(element, doc), text: flat(element.innerText, 1000), buttons };
			if (frame) dialog.frame = frame;
			found.push(dialog);
		}
		if (depth >= 3) return;
		for (const child of doc.querySelectorAll("iframe, frame")) {
			let inner = null;
			try {
				inner = child.contentDocument;
			} catch {}
			if (inner && shown(child)) visit(inner, inner.location.href, depth + 1);
		}
	};
	visit(document, undefined, 0);
	return found;
})()
