// Serves the practice site on this computer only.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const files = { "/": ["index.html", "text/html"], "/demo.js": ["demo.js", "text/javascript"], "/practice-wallet.js": ["practice-wallet.js", "text/javascript"], "/transactions.json": ["transactions.json", "application/json"], "/outfit.woff2": ["../node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2", "font/woff2"], "/moon.svg": ["../src/art/moon.svg", "image/svg+xml"] };
export function serveDemo(port = 4173) {
  const server = createServer(async (request, response) => {
    const file = files[new URL(request.url, "http://x").pathname];
    if (!file) { response.writeHead(404).end(); return; }
    response.writeHead(200, { "content-type": file[1].startsWith("text/") ? `${file[1]}; charset=utf-8` : file[1], "cache-control": "no-store" });
    response.end(await readFile(new URL(`../demo/${file[0]}`, import.meta.url)));
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}
if (import.meta.main) {
  await serveDemo();
  console.log("Practice site: http://localhost:4173");
}
