// React in the page, through the hook of react-hook.js. Every action answers { missingHook }, { notFound } or { value }.
function (action, options) {
	const hook = globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;
	if (!hook || !hook.__ompReact) return { missingHook: true };
	const internals = hook.__ompReact;
	const actions = {
		enabled() {
			const renderer = [...hook.renderers.values()].find(entry => entry && typeof entry.version === "string");
			return { value: { installed: true, reactVersion: renderer && renderer.version } };
		},
		tree() {
			const maxDepth = Number.isFinite(options.maxDepth) ? Math.max(0, Math.min(100, Math.floor(options.maxDepth))) : 20;
			const primitive = value => {
				if (value === null || typeof value === "boolean" || typeof value === "number") return value;
				if (typeof value === "string") return value.length > 160 ? value.slice(0, 157) + "..." : value;
				if (typeof value === "undefined") return "undefined";
				if (typeof value === "function") return "[Function]";
				if (Array.isArray(value)) return "[Array(" + value.length + ")]";
				return "[Object]";
			};
			const summarizeProps = props => {
				if (!props || typeof props !== "object") return {};
				const summary = {};
				const keys = Object.keys(props).filter(key => key !== "children");
				for (const key of keys.slice(0, 20)) {
					try { summary[key] = primitive(props[key]); } catch { summary[key] = "[Unavailable]"; }
				}
				if (keys.length > 20) summary["..."] = "truncated";
				return summary;
			};
			const visit = (fiber, depth) => {
				if (!fiber || depth > maxDepth) return [];
				const kind = internals.fiberType(fiber);
				const internalWrapper = kind === "fragment" || kind === "mode" || kind === "offscreen";
				const include = fiber.tag !== 3 && fiber.tag !== 6 && !internalWrapper && (options.includeHost === true || kind !== "host");
				const children = [];
				for (let child = fiber.child; child; child = child.sibling) children.push(...visit(child, include ? depth + 1 : depth));
				if (!include) return children;
				const name = internals.fiberName(fiber) || kind;
				const node = { id: internals.getFiberId(fiber), name, type: kind, props: summarizeProps(fiber.memoizedProps), children };
				if (fiber.key != null) node.key = String(fiber.key);
				return [node];
			};
			const value = [];
			for (const rendererRoots of internals.roots.values()) {
				for (const root of rendererRoots) value.push(...visit(root && root.current, 0));
			}
			return { value };
		},
		inspect() {
			const fiber = internals.fibersById.get(options);
			if (!fiber) return { notFound: true };
			const bounded = (value, depth, seen) => {
				if (value === null || typeof value === "boolean" || typeof value === "number") return value;
				if (typeof value === "string") return value.length > 500 ? value.slice(0, 497) + "..." : value;
				if (typeof value === "undefined") return "undefined";
				if (typeof value === "bigint" || typeof value === "symbol") return String(value);
				if (typeof value === "function") return "[Function " + (value.name || "anonymous") + "]";
				if (typeof value !== "object") return String(value);
				if (depth >= 4) return Array.isArray(value) ? "[Array(" + value.length + ")]" : "[Object]";
				if (seen.has(value)) return "[Circular]";
				seen.add(value);
				if (Array.isArray(value)) {
					const result = value.slice(0, 20).map(item => bounded(item, depth + 1, seen));
					if (value.length > 20) result.push("... truncated");
					return result;
				}
				const result = {};
				const keys = Object.keys(value);
				for (const key of keys.slice(0, 20)) {
					try { result[key] = bounded(value[key], depth + 1, seen); } catch { result[key] = "[Unavailable]"; }
				}
				if (keys.length > 20) result["..."] = "truncated";
				return result;
			};
			const summarize = value => bounded(value, 0, new WeakSet());
			const hookKind = (name, hookNode) => {
				if (typeof name === "string" && name.length > 0) {
					const clean = name.startsWith("use") ? name.slice(3) : name;
					return clean || "Unknown";
				}
				const state = hookNode && hookNode.memoizedState;
				if (hookNode && hookNode.queue && typeof hookNode.queue.dispatch === "function") return "State";
				if (state && typeof state === "object" && "current" in state) return "Ref";
				if (state && typeof state === "object" && "create" in state && "deps" in state) return "Effect";
				if (Array.isArray(state) && state.length === 2 && Array.isArray(state[1])) return "Memo";
				return "Unknown";
			};
			const hooks = [];
			let hookNode = fiber.memoizedState;
			let index = 0;
			const debugTypes = Array.isArray(fiber._debugHookTypes) ? fiber._debugHookTypes : [];
			while (hookNode && index < 100) {
				hooks.push({ index, kind: hookKind(debugTypes[index], hookNode), value: summarize(hookNode.memoizedState) });
				hookNode = hookNode.next;
				index += 1;
			}
			const source = {};
			const debugSource = fiber._debugSource || {};
			for (const [key, type] of [["fileName", "string"], ["lineNumber", "number"], ["columnNumber", "number"]]) {
				if (typeof debugSource[key] === type) source[key] = debugSource[key];
			}
			if (fiber._debugOwner) source.owner = internals.fiberName(fiber._debugOwner) || undefined;
			const firstHost = start => {
				const stack = start ? [start] : [];
				while (stack.length > 0) {
					const current = stack.pop();
					if (current && current.tag === 5 && current.stateNode instanceof Element) return current.stateNode;
					if (current && current.sibling) stack.push(current.sibling);
					if (current && current.child) stack.push(current.child);
				}
				return null;
			};
			const selectorFor = element => {
				if (!element) return undefined;
				if (element.id) return "#" + CSS.escape(element.id);
				const parts = [];
				let current = element;
				while (current && current.nodeType === 1 && parts.length < 6) {
					let part = current.localName;
					const parent = current.parentElement;
					if (parent) {
						const sameTag = Array.from(parent.children).filter(child => child.localName === current.localName);
						if (sameTag.length > 1) part += ":nth-of-type(" + (sameTag.indexOf(current) + 1) + ")";
					}
					parts.unshift(part);
					current = parent;
				}
				return parts.join(" > ");
			};
			const kind = internals.fiberType(fiber);
			const value = { name: internals.fiberName(fiber) || kind, props: summarize(fiber.memoizedProps) };
			if (kind === "class") value.state = summarize(fiber.memoizedState);
			else if (hooks.length > 0) value.state = hooks;
			if (Object.keys(source).length > 0) value.source = source;
			const domSelector = selectorFor(firstHost(fiber));
			if (domSelector) value.domSelector = domSelector;
			return { value };
		},
		renders() {
			const recording = internals.recording;
			const action = options.action;
			if (action === "start") {
				recording.commits = 0;
				recording.components.clear();
				recording.active = true;
			}
			const components = Array.from(recording.components.values())
				.map(component => ({
					name: component.name,
					renders: component.renders,
					totalMs: Math.round(component.totalMs * 100) / 100,
				}))
				.sort((left, right) => right.totalMs - left.totalMs || right.renders - left.renders || left.name.localeCompare(right.name));
			const value = { commits: recording.commits, components };
			if (action === "status") value.active = recording.active === true;
			if (action === "stop") recording.active = false;
			return { value };
		},
		suspense() {
			const onlyDynamic = options.onlyDynamic === true;
			const fallbackSummary = value => {
				if (value == null || typeof value === "boolean" || typeof value === "number") return value;
				if (typeof value === "string") return value.length > 160 ? value.slice(0, 157) + "..." : value;
				if (Array.isArray(value)) return "[Array(" + value.length + ")]";
				if (typeof value === "object" && value.type) {
					const type = value.type;
					if (typeof type === "string") return "<" + type + ">";
					if (typeof type === "function") return "<" + (type.displayName || type.name || "Anonymous") + ">";
					if (type && typeof type === "object") {
						const inner = type.type || type.render;
						return "<" + (type.displayName || (inner && (inner.displayName || inner.name)) || "Component") + ">";
					}
				}
				return "[Object]";
			};
			const value = [];
			for (const rendererRoots of internals.roots.values()) {
				for (const root of rendererRoots) {
					const stack = root && root.current ? [root.current] : [];
					while (stack.length > 0) {
						const fiber = stack.pop();
						if (fiber.tag === 13) {
							const id = internals.getFiberId(fiber);
							const dynamic = internals.dynamicSuspenseIds.has(id);
							if (!onlyDynamic || dynamic) {
								const boundary = {
									id,
									state: fiber.memoizedState == null ? "resolved" : "pending",
									classification: dynamic ? "dynamic" : "static",
								};
								const ownerName = internals.fiberName(fiber._debugOwner);
								if (ownerName) boundary.name = ownerName;
								if (fiber.memoizedProps && "fallback" in fiber.memoizedProps) {
									boundary.fallback = fallbackSummary(fiber.memoizedProps.fallback);
								}
								value.push(boundary);
							}
						}
						if (fiber.sibling) stack.push(fiber.sibling);
						if (fiber.child) stack.push(fiber.child);
					}
				}
			}
			return { value };
		},
	};
	return actions[action]();
}
