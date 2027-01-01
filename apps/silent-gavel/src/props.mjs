// What stands in the practice saleroom: the stone, the gavel, and a paddle for every bidder.

/** The lot: black obsidian, cut into flat faces that catch the lamp. */
export const stone = `<svg viewBox="0 0 220 260" aria-hidden="true">${[
  ["62 20 108 4 96 70", "#4a4048"], ["108 4 152 22 96 70", "#81727a"], ["152 22 176 74 96 70", "#2c2429"], ["62 20 96 70 34 84", "#1d171b"],
  ["96 70 176 74 138 138", "#16100f"], ["96 70 138 138 74 142", "#3a3037"], ["34 84 96 70 74 142", "#5d5059"], ["176 74 196 142 138 138", "#3d2a2c"],
  ["34 84 74 142 22 152", "#120d10"], ["138 138 196 142 166 214", "#1a1316"], ["74 142 138 138 118 212", "#211a1e"], ["138 138 166 214 118 212", "#6b4f4c"],
  ["22 152 74 142 60 216", "#332a30"], ["74 142 118 212 60 216", "#0e0a0c"], ["60 216 118 212 112 244", "#2a2125"], ["118 212 166 214 112 244", "#150f11"],
].map(([points, fill]) => `<polygon points="${points}" fill="${fill}" stroke="${fill}" stroke-width=".8"/>`).join("")}<polygon points="108 4 152 22 126 42" fill="#d9c4bd" opacity=".55"/><polygon points="34 84 66 77 52 112" fill="#cdb6b1" opacity=".35"/></svg>`;

export const gavel = `<svg viewBox="0 0 320 190" aria-hidden="true"><defs>
  <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#9a4b37"/><stop offset=".25" stop-color="#6d2a1e"/><stop offset=".7" stop-color="#3f130e"/><stop offset="1" stop-color="#200706"/></linearGradient>
  <linearGradient id="side" x1="0" x2="1"><stop stop-color="#2a0a08"/><stop offset=".3" stop-color="#a3543e"/><stop offset=".6" stop-color="#5c2018"/><stop offset="1" stop-color="#1d0605"/></linearGradient>
  <linearGradient id="gilt" x1="0" x2="1"><stop stop-color="#7a5219"/><stop offset=".3" stop-color="#ffe3a0"/><stop offset=".6" stop-color="#d9a44d"/><stop offset="1" stop-color="#5f3f10"/></linearGradient></defs>
  <ellipse cx="86" cy="176" rx="84" ry="12" fill="#000" opacity=".5"/><path d="M18 152H154V166Q154 178 86 178T18 166Z" fill="url(#side)"/><ellipse cx="86" cy="152" rx="68" ry="11" fill="#7f3626"/><path d="M18 158Q20 170 86 170T154 158V162Q150 174 86 174T18 162Z" fill="url(#gilt)"/>
  <g class="swing"><path d="M128 78L300 108Q316 112 312 122 308 130 296 126L126 98Z" fill="url(#wood)"/><path d="M268 102L278 104 274 122 264 120Z" fill="url(#gilt)"/>
  <path d="M44 42Q44 32 86 32T128 42V132Q128 142 86 142T44 132Z" fill="url(#side)"/><ellipse cx="86" cy="42" rx="42" ry="9" fill="#8d3f2d"/><path d="M42 56Q44 66 86 66T130 56V66Q128 76 86 76T42 66ZM42 104Q44 114 86 114T130 104V114Q128 124 86 124T42 114Z" fill="url(#gilt)"/></g></svg>`;

const WAX = `<svg class="wax" viewBox="-50 -50 100 100" aria-hidden="true"><path d="M0-44C10-46 14-36 24-38S38-28 36-20 46-8 44 2 34 14 36 24 24 36 16 36 4 46-6 44-18 36-26 36-36 24-36 16-46 4-44-6-36-16-36-26-24-38-16-36-8-43 0-44Z" fill="#8f1620"/><circle r="28" fill="#a91f2a"/><circle r="28" fill="none" stroke="#6d0d15" stroke-width="3"/><path d="M-20-22A30 30 0 0 1 16-26" fill="none" stroke="#e0666e" stroke-width="3" stroke-linecap="round"/><path d="M0-14A8 8 0 0 1 5 0L8 15H-8L-5 0A8 8 0 0 1 0-14Z" fill="#5c0a12"/></svg>`;

/** state: sealed, opened (only the auctioneer has read it), won, lost or forfeited. */
export function paddle({ number, state, mine, price, words }) {
  const item = document.createElement("li");
  item.dataset.state = state;
  if (mine) item.dataset.mine = "";
  item.innerHTML = `<i class="stick"></i><div class="face">${WAX}<b class="price"></b></div><p><b></b><span></span></p>`;
  item.querySelector(".price").textContent = price ?? "";
  item.querySelector("p b").textContent = mine ? `You, no. ${number}` : `No. ${number}`;
  item.querySelector("p span").textContent = words;
  return item;
}

/** Three sealed bids and the gavel, for a saleroom nobody has opened yet. */
const raised = (x, y, turn, number) => `<g transform="translate(${x} ${y}) rotate(${turn})"><path d="M-9 60H9L7 222H-7Z" fill="#6d2a1e"/><circle r="78" fill="#c9b48f"/><circle r="78" cy="-4" fill="#f4ead8"/><circle r="68" cy="-4" fill="none" stroke="#b98a3e" stroke-width="2"/><text y="-22" text-anchor="middle">${number}</text>${WAX.replace("<svg ", '<svg x="-29" y="-8" width="58" height="58" ')}</g>`;
export const sealedBids = `<svg viewBox="0 0 560 430" aria-hidden="true">${raised(130, 130, -13, 3)}${raised(430, 130, 12, 8)}${raised(282, 96, -2, 5)}${gavel.replace("<svg ", '<svg x="88" y="196" width="384" height="228" ').replaceAll(/(id="|url\(#)(wood|side|gilt)/g, "$1real-$2")}</svg>`;
