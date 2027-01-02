// Gives every hosted page its share card, the picture shown when its link is posted.
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { cards } from "./cards.mjs";

export const site = "https://midnight.kshot.tech/";
// Page address → card, where the page isn't named after its card. Pages below it share the card.
const byRoute = {
  ideas: "ideas",
  "ideas/freelance-escrow": "escrow",
  "ideas/eligibility-widget": "eligibility",
  "ideas/private-payroll": "payroll",
  "ideas/rotating-savings": "rosca",
  "blackbox/real": "real-box",
  "ideas/dapp-privacy-auditor": "dapp-auditor",
  "ideas/privacy-directory": "privacy-score",
};
const escape = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");

export function cardFor(route) {
  const parts = route.split("/").filter(Boolean);
  for (let end = parts.length; end; end--) {
    const path = parts.slice(0, end).join("/");
    const card = byRoute[path] ?? (cards[parts[end - 1]] && parts[end - 1]);
    // The ideas list's own card is no stand-in for an idea without one.
    if (card && !(path === "ideas" && parts.length > 1)) return card;
  }
  return parts.length ? undefined : "hub";
}

export function shareTags(name, route) {
  const card = cards[name];
  const meta = [
    ["og:type", "website"], ["og:site_name", "Midnight Dapps"], ["og:url", site + route],
    ["og:title", `${card.name}: ${card.headline.replaceAll("|", " ")}`], ["og:description", card.line],
    ["og:image", `${site}assets/share/${name}.png`], ["og:image:width", "1200"], ["og:image:height", "630"], ["og:image:alt", card.alt],
  ];
  return [...meta.map(([property, content]) => `  <meta property="${property}" content="${escape(content)}">`),
    '  <meta name="twitter:card" content="summary_large_image">'].join("\n");
}

// Adds the card's tags to each page under root/folder that has none of its own.
export async function addShareCards(root, folders) {
  for (const folder of folders) {
    for (const file of await readdir(join(root, folder), { recursive: true })) {
      if (!/(^|[\\/])index\.html$/.test(file)) continue;
      const path = join(root, folder, file);
      const route = `${folder}/${file}`.replaceAll("\\", "/").replace(/index\.html$/, "");
      const html = await readFile(path, "utf8");
      // Apps that draw their own card have no page here until they are built.
      if (html.includes('property="og:image"') || html.includes("data-not-built")) continue;
      const card = cardFor(route);
      if (!card) throw new Error(`${route} has no share card. Add one in scripts/share-cards/cards.mjs, or og:image tags to the page.`);
      const tagged = html.replace(/<\/title>/, (end) => `${end}\n${shareTags(card, route)}`);
      if (tagged === html) throw new Error(`${route} has no <title> to put its share card after.`);
      await writeFile(path, tagged);
    }
  }
}
