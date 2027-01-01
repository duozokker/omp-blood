(() => {
	const existing = globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__;
	if (existing && existing.__ompReact) return true;
	const renderers = new Map();
	const roots = new Map();
	const fiberIds = new WeakMap();
	const fibersById = new Map();
	const dynamicSuspenseIds = new Set();
	let nextRendererId = 1;
	let nextFiberId = 1;
	const recording = { active: false, commits: 0, components: new Map() };

	const fiberName = fiber => {
		if (!fiber) return null;
		const type = fiber.type || fiber.elementType;
		if (typeof type === "string") return type;
		if (typeof type === "function") return type.displayName || type.name || "Anonymous";
		if (type && typeof type === "object") {
			const inner = type.type || type.render;
			return type.displayName || (inner && (inner.displayName || inner.name)) || null;
		}
		if (fiber.tag === 13) return "Suspense";
		if (fiber.tag === 7) return "Fragment";
		return null;
	};
	const FIBER_TYPES = {
		0: "function", 1: "class", 2: "function", 5: "host", 6: "host", 7: "fragment", 8: "mode", 9: "consumer",
		10: "provider", 11: "forwardRef", 12: "profiler", 13: "suspense", 14: "memo", 15: "memo", 16: "lazy",
		19: "suspense-list", 22: "offscreen", 23: "offscreen",
	};
	const fiberType = fiber => FIBER_TYPES[fiber.tag] || "other";
	const getFiberId = fiber => {
		let id = fiberIds.get(fiber);
		if (id === undefined && fiber.alternate) id = fiberIds.get(fiber.alternate);
		if (id === undefined) id = nextFiberId++;
		fiberIds.set(fiber, id);
		if (fiber.alternate) fiberIds.set(fiber.alternate, id);
		fibersById.set(id, fiber);
		return id;
	};
	const didRender = fiber => {
		const previous = fiber.alternate;
		if (!previous || fiber.flags !== 0) return true;
		return fiber.memoizedProps !== previous.memoizedProps || fiber.memoizedState !== previous.memoizedState;
	};
	const walkCommit = rootFiber => {
		const stack = rootFiber ? [rootFiber] : [];
		while (stack.length > 0) {
			const fiber = stack.pop();
			const id = getFiberId(fiber);
			if (fiber.tag === 13 && fiber.memoizedState != null) dynamicSuspenseIds.add(id);
			if (recording.active && didRender(fiber)) {
				const kind = fiberType(fiber);
				const name = fiberName(fiber);
				if (name && kind !== "host" && kind !== "fragment" && kind !== "mode" && kind !== "offscreen") {
					const previous = recording.components.get(name) || { name, renders: 0, totalMs: 0 };
					previous.renders += 1;
					previous.totalMs += typeof fiber.actualDuration === "number" ? fiber.actualDuration : 0;
					recording.components.set(name, previous);
				}
			}
			if (fiber.sibling) stack.push(fiber.sibling);
			if (fiber.child) stack.push(fiber.child);
		}
	};
	const hook = {
		supportsFiber: true,
		renderers,
		inject(renderer) {
			const id = nextRendererId++;
			renderers.set(id, renderer);
			roots.set(id, new Set());
			return id;
		},
		getFiberRoots(rendererId) {
			if (!roots.has(rendererId)) roots.set(rendererId, new Set());
			return roots.get(rendererId);
		},
		onCommitFiberRoot(rendererId, root) {
			this.getFiberRoots(rendererId).add(root);
			walkCommit(root && root.current);
			if (recording.active) recording.commits += 1;
			const vitals = globalThis.__ompBrowserVitals;
			if (vitals && !vitals.hydration) vitals.hydration = { framework: "React", hydratedAt: performance.now() };
		},
		onCommitFiberUnmount(_rendererId, fiber) {
			const id = fiberIds.get(fiber);
			if (id !== undefined) fibersById.delete(id);
		},
	};
	Object.defineProperty(hook, "__ompReact", {
		value: { roots, fiberIds, fibersById, dynamicSuspenseIds, recording, fiberName, fiberType, getFiberId },
	});
	try {
		Object.defineProperty(globalThis, "__REACT_DEVTOOLS_GLOBAL_HOOK__", { value: hook, configurable: true });
	} catch {
		globalThis.__REACT_DEVTOOLS_GLOBAL_HOOK__ = hook;
	}
	return true;
})()
