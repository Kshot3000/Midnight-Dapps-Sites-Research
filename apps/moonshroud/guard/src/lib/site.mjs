// What a site's address alone can tell us. These are clues, not proof: a new
// scam site can pass every check here.
export const OFFICIAL = [
  { domain: "midnight.network", name: "Midnight" },
  { domain: "lace.io", name: "Lace" },
  { domain: "1am.xyz", name: "1AM" },
  { domain: "gerowallet.io", name: "Gero" },
  { domain: "ctrl.xyz", name: "Ctrl" },
];
const BRANDS = ["midnight", "gerowallet", "lacewallet", "1amwallet", "ctrlwallet"];
const BAIT = /claim|airdrop|reward|redeem|register|restore|recover|validat|verif|bonus|giveaway|support|sync|glacier|migrat|unlock|eligib/;
const SHARED = new Set(["github.io", "vercel.app", "netlify.app", "pages.dev", "workers.dev", "web.app", "firebaseapp.com", "co.uk", "com.au", "co.jp", "com.br"]);
const LOOKS_LIKE = { 0: "o", 1: "l", 3: "e", 4: "a", 5: "s", 7: "t", "!": "i", "|": "l" };

const within = (host, domain) => host === domain || host.endsWith(`.${domain}`);
const skeleton = (text) => [...text].map((c) => LOOKS_LIKE[c] ?? c).join("").replaceAll("rn", "m").replaceAll("vv", "w").replaceAll("i", "l");

export function registrable(host) {
  const parts = host.split(".");
  const take = SHARED.has(parts.slice(-2).join(".")) ? 3 : 2;
  return parts.slice(-take).join(".");
}

function distance(a, b) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j += 1) rows[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

const finding = (level, code, text) => ({ level, code, text });

export function inspectSite(origin) {
  let url;
  try { url = new URL(origin); } catch { url = null; }
  if (!url || origin === "null") {
    return { host: "Hidden address", official: null, findings: [finding("critical", "no-origin", "This request comes from a page that hides its address, so there is no way to tell who is asking.")] };
  }
  const host = url.hostname;
  const findings = [];
  const local = host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost");
  if (local) return { host: url.host, official: null, local: true, findings: [finding("info", "local", "This site runs on your own computer.")] };
  const official = OFFICIAL.find(({ domain }) => within(host, domain)) ?? null;

  if (url.protocol !== "https:") findings.push(finding("danger", "insecure", "This site has no secure connection, so anyone on the network can change what it asks for."));
  if (official) return { host: url.host, official, findings };

  if (/^[\d.]+$/.test(host) || host.startsWith("[")) findings.push(finding("caution", "ip", "This site is a bare number instead of a name. Real services rarely do that."));
  if (host.split(".").some((label) => label.startsWith("xn--"))) {
    findings.push(finding("danger", "letters", "This address uses special letters that can look the same as ordinary ones."));
  }

  const imitated = OFFICIAL.find(({ domain }) => {
    const tail = domain.split(".")[1];
    const label = domain.split(".")[0];
    if (`.${host}.`.includes(`.${domain}.`)) return true; // midnight.network.example.com
    return registrable(host).split(".").at(-1) === tail && registrable(host).split(".")[0].split("-").includes(label); // register-midnight.network
  });
  const labels = host.split(".").slice(0, -1).flatMap((label) => [label, ...label.split("-")]);
  const nearly = labels.some((label) => BRANDS.some((brand) => label !== brand && (skeleton(label) === skeleton(brand) || distance(label, brand) === 1)));
  const named = /midnight|lace-?wallet|gero-?wallet|1am-?wallet/.test(host);
  if (imitated) findings.push(finding("danger", "imitates", `This address is made to look like ${imitated.domain}, but it is not that site.`));
  else if (nearly) findings.push(finding("danger", "imitates", "This address is a near copy of a Midnight name with a letter changed."));
  else if (named && BAIT.test(host)) findings.push(finding("danger", "bait", "This address mixes the Midnight name with words scam sites use, such as claim, reward or verify."));
  else if (named) findings.push(finding("info", "unofficial", "This address uses the Midnight name but is not one of the official sites."));
  return { host: url.host, official, findings };
}
