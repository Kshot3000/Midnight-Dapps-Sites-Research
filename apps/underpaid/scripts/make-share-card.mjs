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
  body { height: 630px; overflow: hidden; background: var(--green); }
  .top { padding: 40px 60px 0; } .top nav { display: none; }
  .brand { gap: 14px; font-size: 38px; } .brand svg { height: 42px; }
  .hero { grid-template-columns: 600px 1fr; gap: 30px; height: 540px; min-height: 0; overflow: visible; padding: 0 0 40px 60px; }
  h1 { font-size: 112px; } .hero .lead { margin: 30px 0 0; font-size: 32px; line-height: 1.35; } .hero .buttons { display: none; }
  .pile { min-height: 0; height: 500px; } .pile b { font-size: 38px; }
` });
await page.locator(".hero .lead").evaluate((node) => { node.textContent = "Compare pay with your coworkers. Nobody sees your salary. On Midnight’s testnet."; });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: fileURLToPath(new URL("../public/share-card.png", import.meta.url)) });
await browser.close();
await server.close();
