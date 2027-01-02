// Draws share-card.png for both pages, the picture shown when someone shares a link,
// from each page's own first screen. Run `npm run build` first and again after.
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });
const home = `http://127.0.0.1:${server.httpServer.address().port}/`;
await page.goto(home);
await page.addStyleTag({ content: `
  body { height: 630px; overflow: hidden; }
  .top { padding: 44px 60px 0; width: auto; } .top nav { display: none; }
  .brand { gap: 16px; font-size: 38px; } .brand svg { width: 54px; height: 54px; }
  main > :not(.hero), footer { display: none; }
  .hero { width: auto; margin: 0 60px; padding: 40px 0 0; grid-template-columns: 1fr; gap: 34px; }
  h1 { font-size: 104px; max-width: none; } .lead { font-size: 34px; line-height: 1.3; max-width: none; }
  .strip { position: absolute; left: 60px; right: 60px; bottom: 0; height: 128px; padding: 0 36px; background: var(--sheet); border: 3px solid var(--ink); border-bottom: 0; display: flex; align-items: center; justify-content: space-between; font-size: 38px; font-weight: 700; }
  .strip i { width: 610px; height: 64px; background: var(--ink); }
` });
await page.locator(".hero .lead").evaluate((node) => { node.textContent = "A secret ballot for ADA holders, on Midnight’s testnet."; });
await page.evaluate(() => {
  const strip = Object.assign(document.createElement("div"), { className: "strip" });
  strip.append("My vote", document.createElement("i"), "1,000 ADA");
  document.body.append(strip);
  return document.fonts.ready.then(() => {});
});
await page.screenshot({ path: fileURLToPath(new URL("../public/share-card.png", import.meta.url)) });
// The ballots people start: the words, a ballot paper and the three keys.
await page.goto(`${home}ballot/`);
await page.addStyleTag({ content: `
  body { height: 630px; overflow: hidden; } #room { height: 630px; padding: 0; }
  #room .top { width: auto; padding: 48px 60px 0; } #room nav, .desk, #room .lead { display: none; } .brand { font-size: 36px; }
  #room .intro { width: auto; margin: 0 60px; padding: 54px 0 0; } #room h1 { max-width: none; font-size: 92px; line-height: .98; }
  #room .rosette { top: 112%; left: 88%; width: 1300px; mask: none; }
  .card { position: absolute; left: 60px; right: 60px; bottom: 0; display: flex; align-items: center; justify-content: space-between; height: 190px; padding: 0 44px; color: var(--ink); background: var(--sheet); box-shadow: inset 0 0 0 9px var(--sheet), inset 0 0 0 12px var(--green); font-size: 42px; font-weight: 800; letter-spacing: -.03em; }
  .card svg { width: 168px; overflow: visible; fill: none; stroke: #a07c2c; stroke-width: 4.5; stroke-linejoin: round; stroke-linecap: round; } .card span { display: flex; gap: 34px; }
` });
await page.evaluate((key) => {
  const card = Object.assign(document.createElement("div"), { className: "card", innerHTML: `<b>Two of three keys<br>open the total.</b><span>${key.repeat(3)}</span>` });
  document.querySelector("#room").append(card);
  return document.fonts.ready.then(() => {});
}, '<svg viewBox="0 0 64 28"><circle cx="13" cy="14" r="9.5"/><circle cx="13" cy="14" r="3.5"/><path d="M22.5 14H59v8M50 14v6"/></svg>');
await mkdir(new URL("../public/ballot/", import.meta.url), { recursive: true });
await page.screenshot({ path: fileURLToPath(new URL("../public/ballot/share-card.png", import.meta.url)) });
await browser.close();
await server.close();
