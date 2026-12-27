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
  body { height: 630px; overflow: hidden; background: var(--label); }
  .top { padding: 44px 60px 0; } .top nav { display: none; }
  .brand { gap: 14px; font-size: 40px; } .brand svg { height: 56px; }
  .hero .wrap { width: auto; margin: 0 60px; grid-template-columns: 620px 1fr; gap: 40px; height: 530px; min-height: 0; }
  .hero .words { align-self: center; padding: 0 0 40px; }
  h1 { font-size: 100px; } .hero .lead { margin: 28px 0 0; font-size: 32px; line-height: 1.3; }
  .hero .primary { display: none; }
  .crowd { gap: 6px; margin: 0; } .crowd .slip { height: 50px; } .crowd .slip.you { height: 110px; } .column b { font-size: 28px; }
` });
await page.locator(".hero .lead").evaluate((node) => { node.textContent = "A private price check, on Midnight’s testnet."; });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: fileURLToPath(new URL("../public/share-card.png", import.meta.url)) });
await browser.close();
await server.close();
