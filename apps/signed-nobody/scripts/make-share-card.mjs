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
  .hero { height: 630px; } main, footer, .top nav, .hero .primary { display: none; }
  .wrap { width: auto; margin: 0 60px; } .top { padding: 44px 0 0; }
  .brand { gap: 14px; font-size: 38px; } .brand i { width: 130px; height: 36px; }
  .opening { grid-template-columns: 570px 1fr; gap: 50px; height: 545px; }
  .opening .words { align-self: center; padding: 0 0 50px; }
  h1 { font-size: 92px; } .opening .lead { margin: 26px 0 0; font-size: 31px; line-height: 1.3; }
  .letter { margin-bottom: -40px; padding: 34px 34px 90px; }
  .letter .stamp { font-size: 14px; }
` });
await page.locator(".opening .lead").evaluate((node) => { node.textContent = "Prove you work there without saying who you are. On Midnight’s testnet."; });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: fileURLToPath(new URL("../public/share-card.png", import.meta.url)) });
await browser.close();
await server.close();
