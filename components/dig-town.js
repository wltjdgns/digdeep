(() => {
// ---- the yard's buildings, their keepers and the shop's item pictures, drawn as SVG (the crash-landed survey base) ----
const OUT = '#231a3a';
const S = `stroke="${OUT}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"`;
const T = `stroke="${OUT}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"`;
const at = (x, y, s, body) => `<g transform="translate(${x},${y}) scale(${s})">${body}</g>`;
const DEFS = `<defs>
  <radialGradient id="gy" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6c8" stop-opacity=".9"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient>
  <radialGradient id="gc" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#e6ffff" stop-opacity=".9"/><stop offset="1" stop-color="#5fe3ff" stop-opacity="0"/></radialGradient>
  <radialGradient id="gp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffd9f2" stop-opacity=".9"/><stop offset="1" stop-color="#ff6ac1" stop-opacity="0"/></radialGradient>
</defs>`;
const FONT = `font-family="'Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif" font-weight="800"`;
// ---- small sign pictures, centred on 0,0, about ±28 ----
const gem = (c = '#7ef0ff') => `<polygon points="0,-28 22,-8 0,28 -22,-8" fill="${c}" ${T}/><path d="M-22,-8 h44 M0,-28 l-8,20 l8,36 l8,-36z" fill="none" ${T}/>`;
const pickI = (h = '#b9793f', m = '#cfd8e3') => `<g transform="rotate(40)"><path d="M0,30 V-22" stroke="${OUT}" stroke-width="13" stroke-linecap="round"/><path d="M0,30 V-22" stroke="${h}" stroke-width="5" stroke-linecap="round"/><path d="M-28,-14 Q0,-40 28,-14 Q0,-26 -28,-14Z" fill="${m}" ${T}/></g>`;
const heart = (c = '#ff6f7d') => `<path d="M0,24 C-34,2 -26,-26 -8,-22 C-2,-21 0,-16 0,-14 C0,-16 2,-21 8,-22 C26,-26 34,2 0,24Z" fill="${c}" ${T}/>`;
const SIGN = { shop: gem, workshop: pickI, shelter: heart };
const NAME = { shop: '수정 상점', workshop: '도구 공방', shelter: '쉼터' };

// ---- buildings: a 460 x 520 box, ground at y = 520, door in the middle ----
const plate = (name, y, bg = '#fff4d6', fg = OUT) => `<rect x="${230 - name.length * 17 - 16}" y="${y}" width="${name.length * 34 + 32}" height="48" rx="14" fill="${bg}" ${T}/><text ${FONT} x="230" y="${y + 35}" font-size="29" text-anchor="middle" fill="${fg}">${name}</text>`;
function base(k, shape, col) {
  const neon = { shop: '#7ef0ff', workshop: '#ffd23f', shelter: '#ff8ad0' }[k], glow = { shop: 'gc', workshop: 'gy', shelter: 'gp' }[k];
  const sign = `<path d="M360,${shape === 'dome' ? 250 : 190} V120" ${S}/><circle cx="360" cy="84" r="110" fill="url(#${glow})"/><rect x="298" y="36" width="124" height="96" rx="16" fill="#1b1f3a" ${S}/><rect x="308" y="46" width="104" height="76" rx="10" fill="none" stroke="${neon}" stroke-width="4"/>${at(360, 84, 0.95, SIGN[k](neon, neon))}`;
  const door = `<rect x="182" y="374" width="96" height="146" rx="${shape === 'box' ? 8 : 44}" fill="#394066" ${S}/><rect x="196" y="388" width="68" height="132" rx="${shape === 'box' ? 4 : 32}" fill="#5d6aa8" ${T}/><rect x="212" y="408" width="36" height="26" rx="8" fill="${neon}" ${T}/>`;
  const body = shape === 'capsule'
    ? `<path d="M110,500 l-40,20 M350,500 l40,20" ${S}/><rect x="70" y="150" width="320" height="356" rx="150" fill="#e6ecf5" ${S}/><rect x="74" y="304" width="312" height="44" fill="${col}"/><path d="M70,304 h320 M70,348 h320" ${T}/><path d="M230,150 V96" ${S}/><circle cx="230" cy="88" r="13" fill="#ff6f7d" ${S}/>
       <circle cx="140" cy="238" r="32" fill="#9fe7ff" ${S}/><path d="M124,228 q10,-12 24,-10" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="230" cy="220" r="24" fill="#9fe7ff" ${S}/>`
    : shape === 'box'
      ? `<rect x="92" y="150" width="40" height="90" fill="#6b7280" ${S}/><rect x="84" y="138" width="56" height="22" rx="6" fill="#4b5563" ${S}/><g fill="#fff" opacity=".5"><circle cx="118" cy="108" r="16"/><circle cx="140" cy="76" r="22"/></g>
         <rect x="46" y="226" width="368" height="294" rx="12" fill="${col}" ${S}/><path d="M86,238 v270 M126,238 v270 M334,238 v270 M374,238 v270" stroke="${OUT}" stroke-width="5" opacity=".25"/><rect x="46" y="226" width="368" height="34" rx="12" fill="#000" opacity=".16"/>
         <circle cx="110" cy="330" r="30" fill="#cfd8e3" ${S}/><circle cx="110" cy="330" r="11" fill="#394066" ${T}/><path d="M110,292 v-10 M110,368 v10 M72,330 h-10 M148,330 h10" ${S}/>`
      : `<path d="M36,520 Q36,196 230,196 Q424,196 424,520Z" fill="${col}" ${S}/><path d="M230,196 V370 M120,236 Q150,330 150,520 M340,236 Q310,330 310,520 M48,400 H412" fill="none" stroke="${OUT}" stroke-width="5" opacity=".3"/><path d="M90,300 q40,-60 100,-76" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round" opacity=".6"/>`;
  return `${body}${door}${sign}${plate(NAME[k], 306, '#1b1f3a', neon)}`;
}
const face = (y, d = 17) => `<circle cx="${60 - d}" cy="${y}" r="7" fill="#1b1b22"/><circle cx="${60 + d}" cy="${y}" r="7" fill="#1b1b22"/><circle cx="${58 - d}" cy="${y - 3}" r="2.5" fill="#fff"/><circle cx="${58 + d}" cy="${y - 3}" r="2.5" fill="#fff"/><ellipse cx="${60 - d - 12}" cy="${y + 12}" rx="8" ry="5" fill="#ff8f8a" opacity=".7"/><ellipse cx="${60 + d + 12}" cy="${y + 12}" rx="8" ry="5" fill="#ff8f8a" opacity=".7"/><path d="M52,${y + 12} q8,8 16,0" fill="none" ${T}/>`;
const NEON = { shop: '#7ef0ff', workshop: '#ffd23f', shelter: '#ff8ad0' };
// keepers: dinosaurs in cyber gear. a 120 x 160 box, feet at y = 160. st: 1 crew, 2 street, 3 lab
function cyK(k, st) {
  const [c, cd] = { shop: ['#ff9d5c', '#e0703a'], workshop: ['#6fb7ff', '#3f84d6'], shelter: ['#d79bf0', '#a868cf'] }[k], n = NEON[k];
  const E = { shop: { cx: 60, cy: 70, w: 78, l: 20, r: 100, top: 36 }, workshop: { cx: 60, cy: 68, w: 74, l: 18, r: 102, top: 32 }, shelter: { cx: 76, cy: 28, w: 48, l: 48, r: 100, top: 6 } }[k];
  const feet = `<ellipse cx="42" cy="154" rx="17" ry="9" fill="${cd}" ${T}/><ellipse cx="78" cy="154" rx="17" ry="9" fill="${cd}" ${T}/>`;
  const cover = st === 1 ? `<ellipse cx="60" cy="120" rx="34" ry="34" fill="${c}" ${T}/><ellipse cx="60" cy="126" rx="20" ry="22" fill="#fff4d6"/><path d="M30,104 q30,16 60,0" fill="none" stroke="${OUT}" stroke-width="10"/><path d="M30,104 q30,16 60,0" fill="none" stroke="#394066" stroke-width="5"/><rect x="40" y="110" width="40" height="28" rx="7" fill="#1b1f3a" ${T}/>${at(60, 124, 0.36, SIGN[k](n, n))}`
    : st === 2 ? `<ellipse cx="60" cy="120" rx="35" ry="35" fill="#262b52" ${T}/><path d="M60,92 v60" stroke="${n}" stroke-width="3"/><path d="M38,98 q22,18 44,0" fill="none" stroke="${n}" stroke-width="5" stroke-linecap="round"/><rect x="38" y="128" width="44" height="14" rx="6" fill="#1b1f3a" stroke="${n}" stroke-width="2.5"/>`
      : `<ellipse cx="60" cy="120" rx="35" ry="35" fill="#f4f8ff" ${T}/><path d="M42,90 L60,128 L78,90Z" fill="${c}" ${T}/><path d="M60,128 v26" ${T}/><rect x="68" y="124" width="16" height="12" rx="3" fill="${n}" ${T}/>`;
  const head = k === 'shop' ? `<path d="M6,70 Q-2,20 40,14 Q60,2 80,14 Q122,20 114,70 Q100,96 60,96 Q20,96 6,70Z" fill="${cd}" ${T}/><g fill="${n}" ${T}><circle cx="14" cy="38" r="7"/><circle cx="40" cy="14" r="7"/><circle cx="80" cy="14" r="7"/><circle cx="106" cy="38" r="7"/></g>
      <path d="M34,40 Q26,10 40,4 Q52,22 50,40Z M70,40 Q68,22 80,4 Q94,10 86,40Z" fill="#fff1cf" ${T}/><ellipse cx="60" cy="68" rx="40" ry="32" fill="${c}" ${T}/><path d="M52,64 Q60,40 68,64Z" fill="#fff1cf" ${T}/>${face(70, 22)}`
    : k === 'workshop' ? `<path d="M26,34 l10,-26 l14,22z M48,24 l12,-28 l12,28z M72,30 l14,-22 l10,26z" fill="${n}" ${T}/><ellipse cx="60" cy="66" rx="42" ry="34" fill="${c}" ${T}/>${face(68, 20)}`
      : `<path d="M44,100 V40 Q44,6 70,6 Q100,6 100,32 Q100,54 76,56 V100Z" fill="${c}" ${T}/><path d="M48,100 h26" stroke="${st === 1 ? c : st === 2 ? '#262b52' : '#f4f8ff'}" stroke-width="8"/><circle cx="66" cy="28" r="5.5" fill="#1b1b22"/><circle cx="86" cy="28" r="5.5" fill="#1b1b22"/><ellipse cx="94" cy="40" rx="6" ry="4" fill="#ff8f8a" opacity=".7"/><path d="M70,40 q7,6 14,0" fill="none" ${T}/><path d="M44,70 h32 v12 h-32z" fill="${n}" ${T}/>`;
  const gear = st === 1 ? `<rect x="${E.cx - E.w / 2}" y="${E.cy - 13}" width="${E.w}" height="24" rx="12" fill="${n}" fill-opacity=".4" ${T}/><path d="M${E.cx - E.w / 2 + 10},${E.cy - 6} h14" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M${E.l - 2},${E.cy} V${E.cy - 40}" ${T}/><circle cx="${E.l - 2}" cy="${E.cy - 44}" r="6" fill="${n}" ${T}/><rect x="${E.l - 10}" y="${E.cy - 10}" width="14" height="22" rx="5" fill="#4b5563" ${T}/>`
    : st === 2 ? `<path d="M${E.l},${E.cy} Q${E.cx},${E.top - 44} ${E.r},${E.cy}" fill="none" stroke="${OUT}" stroke-width="11"/><path d="M${E.l},${E.cy} Q${E.cx},${E.top - 44} ${E.r},${E.cy}" fill="none" stroke="${n}" stroke-width="5"/><rect x="${E.l - 9}" y="${E.cy - 14}" width="16" height="28" rx="7" fill="#262b52" ${T}/><rect x="${E.r - 7}" y="${E.cy - 14}" width="16" height="28" rx="7" fill="#262b52" ${T}/><circle cx="${E.l - 1}" cy="${E.cy}" r="4" fill="${n}"/><circle cx="${E.r + 1}" cy="${E.cy}" r="4" fill="${n}"/>`
      : `<circle cx="${E.cx + E.w / 2 - 17}" cy="${E.cy}" r="${k === 'shelter' ? 10 : 13}" fill="${n}" fill-opacity=".4" ${T}/><path d="M${E.cx + E.w / 2 - 4},${E.cy} H${E.r}" ${T}/><circle cx="${E.r}" cy="${E.cy}" r="5" fill="#4b5563" ${T}/>`;
  const prop = k === 'shop' ? `<rect x="-2" y="100" width="32" height="26" rx="6" fill="#1b1f3a" ${T}/><path d="M5,113 h6 l3,-6 l5,12 l3,-6 h5" fill="none" stroke="${n}" stroke-width="2.5"/>`
    : k === 'workshop' ? `<path d="M86,128 q40,4 44,-26 q-20,12 -40,4z" fill="${cd}" ${T}/><path d="M94,118 l22,-32" stroke="${OUT}" stroke-width="13" stroke-linecap="round"/><path d="M94,118 l22,-32" stroke="#cfd8e3" stroke-width="6" stroke-linecap="round"/><path d="M106,78 a12,12 0 1 1 20,10" fill="none" stroke="${OUT}" stroke-width="12"/><path d="M106,78 a12,12 0 1 1 20,10" fill="none" stroke="#cfd8e3" stroke-width="5"/>`
      : `<path d="M94,112 h28 v26 h-28z" fill="#fff" ${T}/><path d="M108,118 v14 M101,125 h14" stroke="#3fbf7a" stroke-width="5"/><path d="M100,112 q8,-10 16,0" fill="none" ${T}/>`;
  return `${k === 'workshop' ? prop : ''}${feet}${cover}${head}${gear}${k === 'workshop' ? '' : prop}`;
}
const stick = (x1, y1, x2, y2, c, w = 6) => `<path d="M${x1},${y1} L${x2},${y2}" stroke="${OUT}" stroke-width="${w + 9}" stroke-linecap="round"/><path d="M${x1},${y1} L${x2},${y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
const ITEM_KEYS = ['pick', 'lantern', 'bag', 'cloak', 'charm', 'scroll', 'fire', 'ladder'];
const ITEMS = [
    `<g transform="rotate(40 50 50)">${stick(50, 90, 50, 26, '#4b5563')}<path d="M50,90 V66" stroke="#ffd23f" stroke-width="7" stroke-linecap="round"/><polygon points="8,36 50,8 92,36 82,42 50,24 18,42" fill="#6fb7ff" ${T}/><circle cx="50" cy="24" r="5" fill="#fff" ${T}/></g>`,
    `<polygon points="70,36 100,14 100,90 70,64" fill="#b8fbff" opacity=".6"/><path d="M4,50 h30" stroke="${OUT}" stroke-width="20" stroke-linecap="round"/><path d="M4,50 h30" stroke="#4b5563" stroke-width="11" stroke-linecap="round"/><rect x="26" y="28" width="42" height="44" rx="10" fill="#ffd23f" ${T}/><ellipse cx="70" cy="50" rx="10" ry="22" fill="#c9fbff" ${T}/><ellipse cx="72" cy="44" rx="3" ry="8" fill="#fff"/>`,
    `<path d="M26,26 Q26,8 50,8 Q74,8 74,26" fill="none" ${T}/><rect x="14" y="24" width="72" height="66" rx="10" fill="#cfd8e3" ${T}/><rect x="14" y="44" width="72" height="14" fill="#3b82f6" ${T}/><rect x="24" y="64" width="16" height="12" rx="3" fill="#4b5563" ${T}/><rect x="60" y="64" width="16" height="12" rx="3" fill="#4b5563" ${T}/><path d="M50,24 v20" ${T}/>`,
    `<path d="M24,18 h52 l16,22 l-12,10 v38 h-60 v-38 l-12,-10z" fill="#eef3fb" ${T}/><path d="M20,62 h60 v26 h-60z" fill="#4f7bd9" ${T}/><circle cx="50" cy="42" r="22" fill="url(#gc)"/><circle cx="50" cy="42" r="10" fill="#7ef0ff" ${T}/><path d="M36,18 q14,14 28,0" fill="none" ${T}/>`,
    `<polygon points="18,86 38,86 28,100" fill="#7ef0ff"/><polygon points="62,86 82,86 72,100" fill="#7ef0ff"/><path d="M14,62 l-12,24 h14z M86,62 l12,24 h-14z" fill="#3b82f6" ${T}/><rect x="12" y="14" width="32" height="66" rx="14" fill="#dfe7f1" ${T}/><rect x="56" y="14" width="32" height="66" rx="14" fill="#dfe7f1" ${T}/><rect x="12" y="14" width="32" height="18" rx="9" fill="#3b82f6" ${T}/><rect x="56" y="14" width="32" height="18" rx="9" fill="#3b82f6" ${T}/><rect x="40" y="38" width="20" height="22" rx="5" fill="#4b5563" ${T}/><path d="M18,80 h20 l-4,8 h-12z M62,80 h20 l-4,8 h-12z" fill="#4b5563" ${T}/>`,
    `<circle cx="50" cy="22" r="26" fill="url(#gp)"/><path d="M50,4 l5,12 l13,1 l-10,8 l3,13 l-11,-7 l-11,7 l3,-13 l-10,-8 l13,-1z" fill="#ff8ad0" ${T}/><rect x="38" y="40" width="24" height="52" rx="7" fill="#ef5b52" ${T}/><rect x="38" y="58" width="24" height="12" fill="#fff4d6" ${T}/><rect x="34" y="86" width="32" height="10" rx="4" fill="#4b5563" ${T}/>`,
    `<rect x="22" y="14" width="56" height="78" rx="12" fill="#f2a34b" ${T}/><rect x="16" y="8" width="68" height="14" rx="6" fill="#4b5563" ${T}/><rect x="30" y="34" width="40" height="24" rx="5" fill="#1b1f3a" ${T}/><text ${FONT} x="50" y="53" font-size="17" text-anchor="middle" fill="#ff6f7d">0:03</text><path d="M30,70 l8,10 l8,-10 l8,10 l8,-10 l8,10" fill="none" stroke="${OUT}" stroke-width="5"/>`,
    `${stick(28, 8, 28, 88, '#cfd8e3', 7)}${stick(72, 8, 72, 88, '#cfd8e3', 7)}${[22, 40, 58, 76].map(y => stick(28, y, 72, y, '#9aa3b5', 5)).join('')}<rect x="18" y="86" width="20" height="10" rx="4" fill="#ffd23f" ${T}/><rect x="62" y="86" width="20" height="10" rx="4" fill="#ffd23f" ${T}/>`,
  ];
const BADGE = `<polygon points="75,2 140,38 140,112 75,148 10,112 10,38" fill="#262b52" ${S}/><polygon points="75,14 129,44 129,106 75,136 21,106 21,44" fill="none" stroke="#7ef0ff" stroke-width="3" opacity=".7"/>`;
const url = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
const icons = {};
// a picture of a shop item on its badge, as an image address
function DTW_icon(key) {
  if (!icons[key]) icons[key] = url(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 150 150">${DEFS}${BADGE}${at(13, 13, 1.24, ITEMS[ITEM_KEYS.indexOf(key)])}</svg>`);
  return icons[key];
}
const SHAPE = { shop: ['capsule', '#3b82f6'], workshop: ['box', '#f2a34b'], shelter: ['dome', '#bfe9e0'] };
// one building with its keeper beside the door: 5 tiles wide for 460 units, the ground at y = 520
const DTW_BOX = { x: -20, y: -40, w: 560, h: 580, k: 5 / 460 };
function DTW_building(key) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${DTW_BOX.w}" height="${DTW_BOX.h}" viewBox="${DTW_BOX.x} ${DTW_BOX.y} ${DTW_BOX.w} ${DTW_BOX.h}">${DEFS}${base(key, SHAPE[key][0], SHAPE[key][1])}${at(292, 520 - 160 * 0.64, 0.64, cyK(key, 1))}</svg>`;
}
// paints the buildings onto the yard picture once their images are ready; draw(img, key) is the caller's
function DTW_load(keys, draw) {
  for (const key of keys) {
    const img = new Image();
    img.onload = () => { draw(img, key); window.dispatchEvent(new Event('dn-sprite')); };
    img.src = url(DTW_building(key));
  }
}
Object.assign(window, { DTW_icon, DTW_load, DTW_BOX });
})();
