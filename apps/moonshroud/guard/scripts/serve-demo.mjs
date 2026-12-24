// Serves the practice site on this computer only.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const files = { "/": ["index.html", "text/html"], "/demo.js": ["demo.js", "text/javascript"], "/practice-wallet.js": ["practice-wallet.js", "text/javascript"], "/transactions.json": ["transactions.json", "application/json"] };
export function serveDemo(port = 4173) {
  const server = createServer(async (request, response) => {
    const file = files[new URL(request.url, "http://x").pathname];
    if (!file) { response.writeHead(404).end(); return; }
    response.writeHead(200, { "content-type": `${file[1]}; charset=utf-8`, "cache-control": "no-store" });
    response.end(await readFile(new URL(`../demo/${file[0]}`, import.meta.url)));
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}
if (import.meta.main) {
  await serveDemo();
  console.log("Practice site: http://localhost:4173");
}
