// Runs a private copy of axe-core in one frame; axe.min.js is put into its middle. Its bundle assigns `window.axe`, so the
// property is shadowed while it loads and put back after. Without `partials` the frame is examined, with them the report is made.
function (request, partials) {
	const previousAxe = Object.getOwnPropertyDescriptor(window, "axe");
	let agentAxe;
	try {
		if (previousAxe && !previousAxe.configurable) throw new Error("Accessibility audit world has a locked axe property");
		const enumerable = previousAxe ? previousAxe.enumerable : false;
		Object.defineProperty(window, "axe", { value: undefined, writable: true, enumerable, configurable: true });
		const module = { exports: {} };
		const define = undefined;
		AXE_CORE
		agentAxe = module.exports;
	} finally {
		if (previousAxe) Object.defineProperty(window, "axe", previousAxe);
		else delete window.axe;
	}
	const options = { resultTypes: ["violations", "incomplete", "passes"], iframes: false };
	if (request.rules.length > 0) options.runOnly = { type: "rule", values: request.rules };
	else if (request.tags.length > 0) options.runOnly = { type: "tag", values: request.tags };
	if (partials) return agentAxe.finishRun(partials, options);
	let context = document;
	if (request.frameContext !== undefined) {
		context = request.frameContext;
	} else if (request.selector !== undefined) {
		let match;
		try {
			match = document.querySelector(request.selector);
		} catch {
			throw new Error("Invalid selector: " + request.selector);
		}
		if (!match) throw new Error("No element matches selector: " + request.selector);
		context = request.selector;
	}
	const frameContexts = agentAxe.utils.getFrameContexts(context).map(entry => entry.frameContext);
	return agentAxe.runPartial(context, options).then(partial => ({ partial, frameContexts }));
}
