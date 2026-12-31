// Draws public/share-card.png, the picture shown when someone shares a link,
// from the page's own building. Run `npm run build` first and again after.
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });
await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
await page.waitForSelector("#apply:enabled");
// Play the whole practice round, so the picture shows one renter introduced.
await page.click("#apply");
await page.waitForSelector("#step-wait:visible");
await page.locator(".own button").click();
await page.waitForSelector("#step-introduce:visible");
await page.click("#introduce");
await page.waitForSelector("#step-done:visible");
await page.addStyleTag({ content: `
  body { height: 630px; overflow: hidden; background: var(--sky); }
  .top nav, .bar, .renter, .landlord > :not(#building), .landlord button, .landlord details, footer, main > :not(.hero, .tool), .sky ~ * { display: none !important; }
  .top { position: absolute; left: 56px; top: 44px; padding: 0; width: auto; } .brand { font-size: 36px; gap: 14px; } .brand svg { width: 52px; height: 52px; }
  .hero { position: absolute; left: 56px; top: 150px; width: 540px; padding: 0; }
  h1 { font-size: 78px; max-width: none; margin-bottom: 26px; } .lead { font-size: 28px; line-height: 1.35; }
  .tool { position: absolute; left: 640px; top: 40px; width: 520px; margin: 0; } .sides { display: block; } .landlord { background: none; padding: 0; }
` });
await page.locator(".hero .lead").evaluate((node) => { node.textContent = "A test network demo on Midnight."; });
await page.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); });
await page.screenshot({ path: fileURLToPath(new URL("../public/share-card.png", import.meta.url)) });
await browser.close();
await server.close();
