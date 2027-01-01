import { pathToFileURL } from "node:url";
const [script, html, output] = process.argv.slice(-3);
let fn;
try {
  ({ default: fn } = await import(pathToFileURL(script).href));
  if (typeof fn !== "function") throw new Error("share script must export a default function");
} catch (error) {
  await Bun.write(output, JSON.stringify({ error: "Failed to load share script: " + (error.message ?? String(error)) }));
  process.exit(1);
}
try {
  const result = await fn(html);
  await Bun.write(output, JSON.stringify({ result: result ?? null }));
} catch (error) {
  await Bun.write(output, JSON.stringify({ error: error.message ?? String(error) }));
  process.exit(1);
}
