(() => {
	const root = globalThis;
	if (root.__ompBrowserVitals) return root.__ompBrowserVitals;
	const round = value => Math.round(value * 100) / 100;
	const state = {
		fromDocumentStart: document.readyState === "loading" && performance.now() < 50,
		lcp: 0,
		cls: 0,
		fcp: 0,
		inp: 0,
		longTasks: 0,
		hydration: undefined,
	};
	root.__ompBrowserVitals = state;
	const observe = (type, callback, options) => {
		try {
			const observer = new PerformanceObserver(list => callback(list.getEntries()));
			observer.observe(options || { type, buffered: true });
		} catch {}
	};
	observe("largest-contentful-paint", entries => {
		const entry = entries[entries.length - 1];
		if (entry) state.lcp = round(entry.renderTime || entry.loadTime || entry.startTime || 0);
	});
	observe("layout-shift", entries => {
		for (const entry of entries) {
			if (!entry.hadRecentInput) state.cls = round(state.cls + (entry.value || 0));
		}
	});
	observe("paint", entries => {
		for (const entry of entries) {
			if (entry.name === "first-contentful-paint") state.fcp = round(entry.startTime || 0);
		}
	});
	const recordInput = entries => {
		for (const entry of entries) state.inp = Math.max(state.inp, round(entry.duration || 0));
	};
	observe("first-input", recordInput);
	observe("event", recordInput, { type: "event", buffered: true, durationThreshold: 16 });
	observe("navigation", () => {});
	observe("longtask", entries => {
		for (const entry of entries) state.longTasks = round(state.longTasks + (entry.duration || 0));
	});
	return state;
})()
