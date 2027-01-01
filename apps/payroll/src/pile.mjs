// Payday before anybody has signed in: a pile of envelopes. The pay is blacked out, and the landlord's
// one question is answered in yellow.
const waves = (y) => `M-170 ${y}q15-12 30 0t30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0 30 0`;
const envelope = (number, x, y, turn) => `<g transform="translate(${x} ${y}) rotate(${turn})">
  <rect x="-150" y="-92" width="300" height="190" fill="#1c36c9"/><g clip-path="url(#pile-back)"><path d="${Array.from({ length: 17 }, (_, i) => waves(i * 12 - 96)).join("")}" stroke="#8fa0f5" stroke-width="3" fill="none"/></g>
  <g class="pile-slip" data-slip="${number}"><rect x="-132" y="-176" width="264" height="230" fill="#fff"/><path d="M-132-176h264v13h-264z" fill="#2f4df0"/>
    <text x="-112" y="-126" class="pile-title">Payslip</text><path d="M-112-96h86M-112-76h62" stroke="#a9b4e6" stroke-width="7"/><path d="M10-96h102M44-76h68" stroke="#10195a" stroke-width="13"/></g>
  <path d="M-150-92L0 24 150-92V98H-150Z" fill="#fff"/><path d="M-150 98L-18 8q18-12 36 0L150 98Z" fill="#e9edfb"/><path d="M-150 98L-18 8q18-12 36 0L150 98" fill="none" stroke="#b9c3ec" stroke-width="2.500"/>
  <path d="M-150-92L0 24 150-92" fill="none" stroke="#b9c3ec" stroke-width="2.500"/></g>`;
export const PILE = `<svg viewBox="0 0 540 470" aria-hidden="true"><defs><clipPath id="pile-back"><path d="M-150-92h300v190h-300z"/></clipPath></defs>
  ${envelope(0, 205, 196, -9)}${envelope(1, 348, 268, 8)}${envelope(2, 212, 356, -3)}
  <g transform="translate(400 398) rotate(-7)"><path d="M-112-38h224v76h-224z" fill="#ffd84a"/><text y="15" text-anchor="middle" class="pile-yes">Yes, enough</text></g></svg>`;
