// Takes the pictures that stand in for an app's 3D opening (see check-3d.js) and writes their names into its page.
// node shoot-scenes.mjs <built folder> <folder for the pictures> <index.html to update>
// AT=.9 takes the middle pictures later in their part. Needs Playwright with Chromium. Run it again after changing a scene, then rebuild the app.
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join } from "node:path";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || "playwright");
const [root, out, html] = process.argv.slice(2);
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".wasm": "application/wasm" };
const server = createServer((request, response) => {
  let file = join(root, new URL(request.url, "http://x").pathname);
  if (file.endsWith("/")) file += "index.html";
  if (!existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": types[extname(file)] ?? "text/plain" });
  createReadStream(file).pipe(response);
});
await new Promise((done) => server.listen(0, done));
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
mkdirSync(out, { recursive: true });
let names;
for (const [shape, width, height, sharp] of [["tall", 412, 892, 1.75], ["wide", 1440, 860, 1.25]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: sharp, reducedMotion: "reduce", bypassCSP: true, hasTouch: shape === "tall", isMobile: shape === "tall" });
  page.on("pageerror", (error) => console.log("error", error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/?world=on`);
  await page.waitForSelector("#hero.ready", { timeout: 60000 });
  await page.addStyleTag({ content: "body *{visibility:hidden!important} #hero canvas{visibility:visible!important;opacity:1!important} #hero.holds,#hero .holds{visibility:visible!important} html{scroll-behavior:auto!important}" });
  // The colour behind a see-through scene comes from the boxes around it.
  await page.evaluate(() => { for (let box = document.querySelector("#hero canvas").parentElement; box !== document.body; box = box.parentElement) box.classList.add("holds"); });
  const to = (at) => page.evaluate((at) => { const hero = document.getElementById("hero"); scrollTo(0, hero.offsetTop + (hero.offsetHeight - innerHeight) * at); return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(hero.dataset.part)))); }, at);
  const spans = new Map();
  for (let at = 0; at <= 1.001; at += .03) { const part = await to(at); if (part) spans.set(part, [...(spans.get(part) ?? []), at]); }
  names = [...spans.keys()];
  for (const [i, [name, seen]] of [...spans].entries()) {
    await to(i === 0 ? 0 : i === spans.size - 1 ? 1 : seen[Math.floor(seen.length * (process.env.AT ?? .6))]);
    await page.waitForTimeout(700);
    const png = await page.screenshot();
    // Chromium itself turns the picture into WebP.
    const webp = await page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(data)).blob()), canvas = new OffscreenCanvas(image.width, image.height);
      canvas.getContext("2d").drawImage(image, 0, 0);
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/webp", quality: .78 })).arrayBuffer());
      let text = ""; for (const byte of bytes) text += String.fromCharCode(byte);
      return btoa(text);
    }, `data:image/png;base64,${png.toString("base64")}`).catch((error) => { throw new Error(`${name}: ${error.message}`); });
    writeFileSync(join(out, `${name}-${shape}.webp`), Buffer.from(webp, "base64"));
  }
  await page.close();
}
await browser.close();
server.close();
const page = readFileSync(html, "utf8");
writeFileSync(html, page.replace(/<canvas class="(\w+)"( data-pictures="[^"]*")? /, `<canvas class="$1" data-pictures="${names.join(" ")}" `));
console.log(html, names.join(" "));
