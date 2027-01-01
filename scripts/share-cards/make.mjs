// Draws the share cards into sites/hub/assets/share/. Needs Playwright.
// node scripts/share-cards/make.mjs [card ...]   (all of them by default)
import { mkdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { cards } from "./cards.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const root = new URL("../../", import.meta.url);
const out = new URL("sites/hub/assets/share/", root);
const data = async (file, type) => `data:${type};base64,${await readFile(new URL(file, root), "base64")}`;
const font = await data("sites/hub/assets/fonts/schibsted-grotesk.woff2", "font/woff2");
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(cards);

await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const name of names) {
  const { name: title, bg, ink, size, headline, line, art = "", photo } = cards[name];
  const picture = photo
    ? `<img src="${await data(photo.file, "image/webp")}" alt="" style="left:${photo.left}px;width:${photo.width}px;--light:${photo.light ?? 1}"><i style="background:linear-gradient(90deg,${bg} ${photo.left}px,transparent ${photo.fade ?? 900}px)"></i>`
    : `<svg viewBox="0 0 1200 630" width="1200" height="630">${art}</svg>`;
  await page.setContent(`<!doctype html><style>
    @font-face { font-family: Schibsted; src: url(${font}); font-weight: 400 900; }
    * { box-sizing: border-box; margin: 0; }
    body { width: 1200px; height: 630px; overflow: hidden; background: ${bg}; color: ${ink}; font-family: Schibsted; position: relative; }
    svg, i, img { position: absolute; inset: 0; } svg { font-family: Schibsted; } i { width: 100%; height: 100%; }
    img { right: auto; bottom: auto; height: 630px; object-fit: cover; filter: brightness(var(--light)); }
    main { position: relative; display: flex; flex-direction: column; width: 590px; height: 630px; padding: 52px 0 54px 60px; gap: 30px; }
    b { font-size: 34px; font-weight: 800; letter-spacing: -.01em; white-space: nowrap; }
    h1 { margin: auto 0; font-size: ${size}px; font-weight: 900; line-height: .96; letter-spacing: -.035em; text-wrap: balance; }
    p { font-size: 31px; line-height: 1.3; text-wrap: balance; }
  </style>${picture}<main><b>${title}</b><h1${headline.includes("|") ? ' style="white-space:nowrap"' : ""}>${headline.replaceAll("|", "<br>")}</h1><p>${line}</p></main>`);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((image) => image.decode())]));
  const fits = await page.evaluate(() => {
    const main = document.querySelector("main"), h1 = document.querySelector("h1");
    const tooBig = () => h1.scrollWidth > h1.clientWidth || main.scrollHeight > 630
      || document.querySelector("p").getBoundingClientRect().bottom > 580;
    let px = parseFloat(getComputedStyle(h1).fontSize);
    while (tooBig() && px > 70) h1.style.fontSize = `${px -= 2}px`;
    return !tooBig();
  });
  if (!fits) throw new Error(`The words on the ${name} card do not fit.`);
  await page.screenshot({ path: fileURLToPath(new URL(`${name}.png`, out)) });
}
await browser.close();
console.log(`Drew ${names.length} share cards.`);
