(() => {
	const state = globalThis.__ompBrowserVitals;
	if (!state) return { installed: false, fromDocumentStart: false };
	const round = value => Math.round((Number(value) || 0) * 100) / 100;
	const nav = performance.getEntriesByType("navigation")[0];
	const paint = performance.getEntriesByName("first-contentful-paint")[0];
	if (paint && !state.fcp) state.fcp = round(paint.startTime);
	if (!state.hydration) {
		if (document.querySelector("[data-reactroot], #__next")) state.hydration = { framework: "React" };
		else if (globalThis.__VUE__ || document.querySelector("[data-v-app]")) state.hydration = { framework: "Vue" };
		else if (globalThis.__SVELTE_HMR || document.querySelector("[data-svelte-h], [data-sveltekit-preload-data]")) {
			state.hydration = { framework: "Svelte" };
		}
	}
	return {
		installed: true,
		fromDocumentStart: state.fromDocumentStart === true,
		value: {
			url: location.href,
			lcp: round(state.lcp),
			cls: round(state.cls),
			fcp: round(state.fcp),
			ttfb: round(nav ? nav.responseStart - nav.requestStart : 0),
			inp: round(state.inp),
			domContentLoaded: round(nav ? nav.domContentLoadedEventEnd : 0),
			load: round(nav ? nav.loadEventEnd : 0),
			hydration: state.hydration,
			longTasks: round(state.longTasks),
		},
	};
})()
