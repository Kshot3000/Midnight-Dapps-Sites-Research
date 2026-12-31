// Draws public/share-card.png, the picture shown when someone shares a link,
// from the page's own first screen. Run `npm run build` first and again after.
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });
await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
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
await browser.close();
await server.close();
