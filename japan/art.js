// japan/art.js — Ukiyo-e holographic posters, eki-stamps, and pointer/scroll holo controller
// Plain ES module, zero external deps.

export const SCENES = [
  'tokyo',
  'tokyo-bay',
  'osaka',
  'himeji-kobe',
  'nara',
  'kyoto',
  'flight-out',
  'flight-home',
  'shinkansen',
];

const PERSON_COLOR = {
  me: '#d6336c',
  her: '#0f9488',
};

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function palette(theme) {
  const dark = theme === 'dark';
  return {
    dark,
    ink: dark ? '#f0e4f6' : '#1c1c24',
    inkDeep: '#1c1c24',
    paper: dark ? '#231d30' : '#fbf4e8',
    skyA: dark ? '#141a2e' : '#5b3a6e',
    skyB: dark ? '#2a1f3d' : '#c44b48',
    skyC: dark ? '#3c294c' : '#ed8a3d',
    skyD: dark ? '#251e38' : '#f6c555',
    sunA: dark ? '#f6c555' : '#fff0b8',
    sunB: dark ? '#ed8a3d' : '#f6c555',
    holoA: '#f6c555',
    holoB: '#ed8a3d',
    holoC: '#f4c1cc',
    holoD: '#b9a6ff',
    waterA: dark ? '#1c2340' : '#5b3a6e',
    waterB: dark ? '#2a1f3d' : '#b74d58',
    waterC: dark ? '#3e2d56' : '#ed8a3d',
    cloudFill: dark ? '#2f2446' : '#fbf4e8',
    cloudOp: dark ? '0.55' : '0.76',
    cardFrame: dark ? 'rgba(246,197,85,0.22)' : 'rgba(28,28,36,0.16)',
  };
}

// Shared ukiyo-e motifs (zero text, pure geometric paths)
function kasumiClouds(p, y1 = 76, y2 = 128) {
  return `<g opacity="${p.cloudOp}" fill="${p.cloudFill}" stroke="${p.ink}" stroke-width="1.6" stroke-linejoin="round">
    <path d="M-10 ${y1} h128 c16 0 18 16 2 16 h-34 c-12 0-12 14 2 14 h62 c14 0 14 14 0 14 H-10 Z"/>
    <path d="M650 ${y2} h-148 c-16 0-18 16-2 16 h42 c12 0 12 14-2 14 h-76 c-14 0-14 14 0 14 H650 Z"/>
  </g>`;
}

function fujiBack(id, p, cx = 320, baseY = 266, scale = 1) {
  const w = 165 * scale;
  const h = 108 * scale;
  const xL = cx - w;
  const xR = cx + w;
  const topY = baseY - h;
  const cr = 22 * scale;
  return `<g>
    <path d="M${xL} ${baseY} Q${cx - w * 0.38} ${baseY - h * 0.25} ${cx - cr} ${topY} L${cx + cr} ${topY} Q${cx + w * 0.38} ${baseY - h * 0.25} ${xR} ${baseY} Z"
      fill="url(#${id}-fuji)" stroke="${p.ink}" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M${cx - cr} ${topY} L${cx + cr} ${topY} Q${cx + cr * 1.9} ${topY + h * 0.24} ${cx + cr * 2.35} ${topY + h * 0.35}
      L${cx + cr * 1.1} ${topY + h * 0.26} L${cx + cr * 0.2} ${topY + h * 0.38} L${cx - cr * 0.7} ${topY + h * 0.25}
      L${cx - cr * 2.25} ${topY + h * 0.36} Q${cx - cr * 1.8} ${topY + h * 0.24} ${cx - cr} ${topY} Z"
      fill="${p.dark ? '#eef4ff' : '#ffffff'}" stroke="${p.ink}" stroke-width="1.6" stroke-linejoin="round"/>
  </g>`;
}

function hokusaiWaves(id, p, y = 312) {
  return `<g>
    <path d="M-8 ${y + 18} Q78 ${y - 34} 166 ${y + 6} T344 ${y + 4} T520 ${y - 6} T650 ${y + 14} V408 H-8 Z"
      fill="url(#${id}-water)" stroke="${p.ink}" stroke-width="2.2"/>
    <path d="M-8 ${y + 42} Q62 ${y + 6} 126 ${y + 38} Q156 ${y + 18} 198 ${y + 40} T368 ${y + 36} T540 ${y + 28} T650 ${y + 44} V408 H-8 Z"
      fill="${p.dark ? '#172242' : '#eef7fa'}" opacity="0.88" stroke="${p.ink}" stroke-width="2"/>
    <path d="M54 ${y + 26} C68 ${y - 8} 102 ${y - 8} 110 ${y + 12} C100 ${y + 4} 84 ${y + 10} 82 ${y + 22}"
      fill="none" stroke="${p.ink}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M472 ${y + 22} C486 ${y - 12} 522 ${y - 10} 530 ${y + 10} C518 ${y + 2} 502 ${y + 8} 500 ${y + 20}"
      fill="none" stroke="${p.ink}" stroke-width="2.2" stroke-linecap="round"/>
    <g fill="${p.dark ? '#9ff3e0' : '#ffffff'}" stroke="${p.ink}" stroke-width="1.2">
      <circle cx="116" cy="${y + 4}" r="3.2"/><circle cx="128" cy="${y + 11}" r="2.2"/>
      <circle cx="536" cy="${y + 2}" r="3.2"/><circle cx="548" cy="${y + 9}" r="2.2"/>
    </g>
  </g>`;
}

function sceneBody(sceneId, id, p) {
  const ink = p.ink;
  switch (sceneId) {
    case 'tokyo':
      return `
        <circle cx="468" cy="116" r="56" fill="url(#${id}-sun)" stroke="${ink}" stroke-width="2"/>
        ${kasumiClouds(p, 64, 148)}
        ${fujiBack(id, p, 178, 278, 0.86)}
        <!-- Skytree spire -->
        <g stroke="${ink}" stroke-width="2" stroke-linejoin="round">
          <path d="M494 282 L505 142 L512 72 L519 142 L530 282 Z" fill="url(#${id}-holo)"/>
          <rect x="498" y="168" width="28" height="10" rx="3" fill="${p.paper}"/>
          <rect x="502" y="132" width="20" height="8" rx="3" fill="${p.paper}"/>
          <line x1="512" y1="42" x2="512" y2="74" stroke-width="2.4" stroke-linecap="round"/>
        </g>
        <!-- Tokyo Tower lattice -->
        <g stroke="${ink}" stroke-width="2.2" stroke-linejoin="round">
          <path d="M276 292 Q302 224 313 116 L327 116 Q338 224 364 292 L344 292 Q334 260 320 260 Q306 260 296 292 Z" fill="url(#${id}-accent)"/>
          <rect x="296" y="198" width="48" height="14" rx="2" fill="${p.paper}"/>
          <rect x="307" y="142" width="26" height="10" rx="2" fill="${p.paper}"/>
          <line x1="320" y1="74" x2="320" y2="116" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M300 264 L340 232 M340 264 L300 232 M306 198 L334 152 M334 198 L306 152" stroke-width="1.4" opacity="0.78"/>
        </g>
        <!-- Kaminarimon gate & lantern -->
        <g stroke="${ink}" stroke-width="2" stroke-linejoin="round">
          <path d="M104 246 Q172 226 240 246 L232 258 H112 Z" fill="${p.dark ? '#2b3966' : '#1d2a4d'}"/>
          <rect x="122" y="258" width="12" height="52" fill="${p.paper}"/>
          <rect x="210" y="258" width="12" height="52" fill="${p.paper}"/>
          <ellipse cx="172" cy="280" rx="26" ry="30" fill="url(#${id}-sun)"/>
          <path d="M148 272 H196 M147 282 H197 M150 292 H194" stroke-width="1.3" opacity="0.7"/>
          <rect x="158" y="248" width="28" height="7" rx="2" fill="${ink}"/>
          <rect x="160" y="306" width="24" height="6" rx="2" fill="${ink}"/>
        </g>
        <!-- Yamanote green speed ribbon & Shibuya crosswalk lines -->
        <path d="M-8 312 Q184 294 344 316 T650 304 L650 326 Q464 338 320 328 T-8 332 Z"
          fill="#9ff3e0" stroke="${ink}" stroke-width="2"/>
        <path d="M236 338 L268 394 M276 338 L300 394 M316 338 L332 394 M356 338 L364 394 M396 338 L396 394"
          stroke="${ink}" stroke-width="4" stroke-linecap="round" opacity="0.35"/>
        ${hokusaiWaves(id, p, 332)}
      `;

    case 'tokyo-bay':
      return `
        <circle cx="320" cy="148" r="64" fill="url(#${id}-sun)" stroke="${ink}" stroke-width="2"/>
        ${kasumiClouds(p, 58, 108)}
        ${fujiBack(id, p, 146, 256, 0.72)}
        <!-- Rainbow Bridge suspension towers & cables -->
        <g stroke="${ink}" stroke-width="2.2" fill="none" stroke-linejoin="round">
          <path d="M-8 258 Q144 242 320 242 T648 258" stroke-width="5"/>
          <path d="M-8 265 Q144 249 320 249 T648 265" stroke="${p.holoC}" stroke-width="2.2"/>
          <path d="M192 264 V152 M220 264 V152 M192 174 H220 M192 206 H220" stroke-width="3.2"/>
          <path d="M420 264 V152 M448 264 V152 M420 174 H448 M420 206 H448" stroke-width="3.2"/>
          <path d="M18 254 Q112 240 206 154 Q320 238 434 154 Q528 240 622 254" stroke-width="2.2"/>
          <path d="M250 206 V242 M285 224 V242 M320 230 V242 M355 224 V242 M390 206 V242" stroke-width="1.3" opacity="0.72"/>
        </g>
        <!-- teamLab Planets glowing holo orbs -->
        <g stroke="${ink}" stroke-width="1.8">
          <circle cx="110" cy="306" r="18" fill="url(#${id}-holo)"/>
          <circle cx="152" cy="296" r="12" fill="url(#${id}-sun)"/>
          <circle cx="512" cy="298" r="22" fill="url(#${id}-holo)"/>
          <circle cx="556" cy="312" r="14" fill="url(#${id}-accent)"/>
          <circle cx="470" cy="314" r="11" fill="#9ff3e0"/>
        </g>
        ${hokusaiWaves(id, p, 314)}
      `;

    case 'osaka':
      return `
        <circle cx="152" cy="108" r="48" fill="url(#${id}-sun)" stroke="${ink}" stroke-width="2"/>
        ${kasumiClouds(p, 54, 118)}
        <!-- Osaka Castle silhouette in back -->
        <g stroke="${ink}" stroke-width="2" stroke-linejoin="round">
          <path d="M398 280 L414 234 H546 L562 280 Z" fill="${p.dark ? '#25325b' : '#dce4f5'}"/>
          <path d="M422 234 L434 212 H526 L538 234 Z" fill="url(#${id}-water)"/>
          <rect x="444" y="190" width="72" height="22" fill="${p.paper}"/>
          <path d="M432 192 L448 172 H512 L528 192 Z" fill="url(#${id}-water)"/>
          <rect x="456" y="152" width="48" height="20" fill="${p.paper}"/>
          <path d="M446 154 L480 128 L514 154 Z" fill="url(#${id}-holo)"/>
          <circle cx="480" cy="124" r="4" fill="#ffd28f"/>
        </g>
        <!-- Umeda Sky floating ring -->
        <g stroke="${ink}" stroke-width="2" stroke-linejoin="round">
          <rect x="52" y="178" width="22" height="106" fill="${p.paper}"/>
          <rect x="108" y="178" width="22" height="106" fill="${p.paper}"/>
          <rect x="44" y="168" width="94" height="16" rx="4" fill="url(#${id}-holo)"/>
          <ellipse cx="91" cy="176" rx="18" ry="5" fill="${p.paper}"/>
        </g>
        <!-- Dotonbori holo runner billboard -->
        <g stroke="${ink}" stroke-width="2.2" stroke-linejoin="round">
          <rect x="196" y="138" width="124" height="142" rx="10" fill="url(#${id}-holo)"/>
          <rect x="206" y="148" width="104" height="122" rx="6" fill="url(#${id}-accent)" opacity="0.9"/>
          <!-- Runner silhouette -->
          <circle cx="258" cy="176" r="10" fill="${p.paper}"/>
          <path d="M232 162 L248 192 L268 192 L284 162 M258 192 V224 M258 222 L236 252 M258 222 L278 242 L270 258"
            fill="none" stroke="${p.paper}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <!-- Waving Dotonbori crab emblem -->
        <g stroke="${ink}" stroke-width="2" stroke-linejoin="round" fill="url(#${id}-sun)">
          <ellipse cx="358" cy="242" rx="28" ry="18"/>
          <path d="M332 234 Q314 214 326 202 Q334 210 338 224 M384 234 Q402 214 390 202 Q382 210 378 224" stroke-width="2.4"/>
          <path d="M332 246 L316 260 M338 254 L326 270 M384 246 L400 260 M378 254 L390 270" stroke-width="2" stroke-linecap="round"/>
        </g>
        <!-- Tsutenkaku spire -->
        <path d="M574 282 L584 194 H598 L608 282 M580 210 H602 M591 164 V194"
          fill="url(#${id}-accent)" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
        ${hokusaiWaves(id, p, 294)}
      `;

    case 'himeji-kobe':
      return `
        <circle cx="486" cy="104" r="50" fill="url(#${id}-sun)" stroke="${ink}" stroke-width="2"/>
        ${kasumiClouds(p, 56, 134)}
        <!-- White Heron Himeji Castle -->
        <g stroke="${ink}" stroke-width="2" stroke-linejoin="round">
          <path d="M126 308 L156 244 H348 L378 308 Z" fill="url(#${id}-fuji)"/>
          <path d="M148 244 Q252 222 356 244 L344 256 H160 Z" fill="${p.dark ? '#2b3a68' : '#1d2a4d'}"/>
          <rect x="176" y="212" width="152" height="28" fill="${p.paper}"/>
          <path d="M164 214 Q252 192 340 214 L328 224 H176 Z" fill="${p.dark ? '#2b3a68' : '#1d2a4d'}"/>
          <rect x="198" y="182" width="108" height="26" fill="${p.paper}"/>
          <path d="M188 184 Q252 164 316 184 L306 194 H198 Z" fill="${p.dark ? '#2b3a68' : '#1d2a4d'}"/>
          <rect x="218" y="152" width="68" height="24" fill="${p.paper}"/>
          <path d="M204 154 Q252 124 300 154 Z" fill="url(#${id}-holo)"/>
        </g>
        <!-- Koinobori carp streamers rippling -->
        <g stroke="${ink}" stroke-width="1.8" stroke-linejoin="round">
          <line x1="74" y1="84" x2="74" y2="294" stroke-width="2.6"/>
          <path d="M74 98 C108 86 138 106 168 96 L158 110 L168 122 C136 128 106 112 74 118 Z" fill="url(#${id}-accent)"/>
          <path d="M74 132 C102 122 128 138 152 130 L144 142 L152 152 C126 156 102 144 74 148 Z" fill="url(#${id}-holo)"/>
          <path d="M74 164 C96 156 118 168 136 162 L130 172 L136 180 C116 184 96 174 74 176 Z" fill="#9ff3e0"/>
        </g>
        <!-- Kobe Port Tower hyperboloid -->
        <g stroke="${ink}" stroke-width="2" stroke-linejoin="round">
          <path d="M472 296 Q500 226 488 162 H524 Q512 226 540 296 Z" fill="url(#${id}-accent)"/>
          <path d="M478 162 H534 L526 144 H486 Z" fill="url(#${id}-sun)"/>
          <line x1="506" y1="112" x2="506" y2="144" stroke-width="2.4"/>
          <path d="M482 270 L530 194 M530 270 L482 194" stroke-width="1.4" opacity="0.72"/>
        </g>
        ${hokusaiWaves(id, p, 308)}
      `;

    case 'nara':
      return `
        <circle cx="320" cy="112" r="56" fill="url(#${id}-sun)" stroke="${ink}" stroke-width="2"/>
        ${kasumiClouds(p, 62, 118)}
        <!-- Soft Mt Wakakusa hill -->
        <path d="M-10 318 Q172 224 344 268 T650 248 V408 H-10 Z" fill="url(#${id}-water)" stroke="${ink}" stroke-width="2"/>
        <!-- Todai-ji Great Buddha Hall silhouette -->
        <g stroke="${ink}" stroke-width="2.2" stroke-linejoin="round">
          <path d="M132 214 Q320 174 508 214 L490 228 H150 Z" fill="${p.dark ? '#283662' : '#1d2a4d'}"/>
          <path d="M168 182 Q320 144 472 182 L456 196 H184 Z" fill="url(#${id}-holo)"/>
          <path d="M276 160 Q320 140 364 160" fill="none" stroke-width="3"/>
          <rect x="174" y="226" width="292" height="58" fill="${p.paper}"/>
          <path d="M214 226 V284 M264 226 V284 M320 226 V284 M376 226 V284 M426 226 V284" stroke-width="2"/>
        </g>
        <!-- Floating Kasuga lanterns -->
        <g stroke="${ink}" stroke-width="1.8" fill="url(#${id}-sun)">
          <rect x="86" y="204" width="20" height="24" rx="4"/>
          <path d="M80 204 L96 192 L112 204 Z" fill="${ink}"/>
          <rect x="530" y="192" width="22" height="26" rx="4"/>
          <path d="M524 192 L541 178 L558 192 Z" fill="${ink}"/>
        </g>
        <!-- Two low-poly bowing Nara deer silhouettes -->
        <g stroke="${ink}" stroke-width="2.2" stroke-linejoin="round">
          <path d="M196 346 L204 306 L252 302 L268 346 M216 306 L224 346 M246 306 L256 346" fill="none"/>
          <path d="M202 308 L254 304 L276 322 L288 318 L278 332 L252 324 L206 326 Z" fill="url(#${id}-sun)"/>
          <path d="M270 314 L276 298 M274 304 L284 300" fill="none" stroke-width="1.8"/>
          <path d="M388 346 L396 306 L444 306 L452 346 M408 308 L414 346 M436 308 L442 346" fill="none"/>
          <path d="M396 308 L444 308 L440 326 L392 324 L374 294 L362 292 L372 280 L388 288 Z" fill="url(#${id}-holo)"/>
          <path d="M376 282 L372 266 M374 272 L364 268" fill="none" stroke-width="1.8"/>
        </g>
      `;

    case 'kyoto':
      return `
        <circle cx="478" cy="108" r="54" fill="url(#${id}-sun)" stroke="${ink}" stroke-width="2"/>
        ${kasumiClouds(p, 58, 128)}
        <!-- Arashiyama bamboo grove stalks on left -->
        <g stroke="${ink}" stroke-width="2" fill="url(#${id}-water)">
          <rect x="44" y="54" width="12" height="252" rx="4"/>
          <rect x="74" y="34" width="14" height="272" rx="4"/>
          <rect x="108" y="66" width="10" height="240" rx="4"/>
          <path d="M44 114 H56 M44 176 H56 M74 96 H88 M74 162 H88 M74 228 H88 M108 134 H118 M108 198 H118" stroke-width="1.8"/>
        </g>
        <!-- Yasaka 5-story pagoda -->
        <g stroke="${ink}" stroke-width="2" stroke-linejoin="round">
          <line x1="256" y1="68" x2="256" y2="108" stroke-width="2.6"/>
          <path d="M230 124 Q256 106 282 124 Z" fill="url(#${id}-holo)"/>
          <path d="M220 156 Q256 138 292 156 Z" fill="url(#${id}-holo)"/>
          <path d="M210 188 Q256 170 302 188 Z" fill="url(#${id}-holo)"/>
          <path d="M200 220 Q256 202 312 220 Z" fill="url(#${id}-holo)"/>
          <path d="M190 254 Q256 234 322 254 Z" fill="url(#${id}-holo)"/>
          <rect x="234" y="124" width="44" height="168" fill="${p.paper}" opacity="0.92"/>
          <path d="M230 124 Q256 106 282 124 Z M220 156 Q256 138 292 156 Z M210 188 Q256 170 302 188 Z M200 220 Q256 202 312 220 Z M190 254 Q256 234 322 254 Z"
            fill="${p.dark ? '#2b3966' : '#1d2a4d'}"/>
        </g>
        <!-- Fushimi Inari torii rhythm on right -->
        <g stroke="${ink}" stroke-width="2" stroke-linejoin="round">
          ${[0, 1, 2, 3].map((i) => {
            const s = 1 - i * 0.14;
            const cx = 446 + i * 32;
            const by = 304 - i * 10;
            const w = 78 * s;
            const h = 104 * s;
            return `<g>
              <rect x="${(cx - w * 0.34).toFixed(1)}" y="${(by - h).toFixed(1)}" width="${(8 * s).toFixed(1)}" height="${h.toFixed(1)}" fill="url(#${id}-accent)"/>
              <rect x="${(cx + w * 0.24).toFixed(1)}" y="${(by - h).toFixed(1)}" width="${(8 * s).toFixed(1)}" height="${h.toFixed(1)}" fill="url(#${id}-accent)"/>
              <path d="M${(cx - w * 0.56).toFixed(1)} ${(by - h + 4).toFixed(1)} Q${cx.toFixed(1)} ${(by - h - 10 * s).toFixed(1)} ${(cx + w * 0.56).toFixed(1)} ${(by - h + 4).toFixed(1)} L${(cx + w * 0.5).toFixed(1)} ${(by - h + 14 * s).toFixed(1)} H${(cx - w * 0.5).toFixed(1)} Z" fill="url(#${id}-accent)"/>
              <rect x="${(cx - w * 0.42).toFixed(1)}" y="${(by - h + 22 * s).toFixed(1)}" width="${(w * 0.84).toFixed(1)}" height="${(6 * s).toFixed(1)}" fill="url(#${id}-sun)"/>
            </g>`;
          }).join('')}
        </g>
        <!-- Gion lanterns -->
        <g stroke="${ink}" stroke-width="1.6" fill="url(#${id}-sun)">
          <ellipse cx="348" cy="242" rx="10" ry="14"/>
          <ellipse cx="378" cy="252" rx="9" ry="12"/>
        </g>
        ${hokusaiWaves(id, p, 308)}
      `;

    case 'flight-out':
      return `
        <circle cx="512" cy="108" r="54" fill="url(#${id}-sun)" stroke="${ink}" stroke-width="2"/>
        ${kasumiClouds(p, 54, 152)}
        <!-- Dotted curved globe horizon -->
        <circle cx="320" cy="494" r="286" fill="url(#${id}-water)" stroke="${ink}" stroke-width="2.4"/>
        <circle cx="320" cy="494" r="264" fill="none" stroke="${ink}" stroke-width="1.6" stroke-dasharray="3 10" opacity="0.55"/>
        <circle cx="320" cy="494" r="236" fill="none" stroke="${ink}" stroke-width="1.6" stroke-dasharray="3 12" opacity="0.4"/>
        <!-- Great circle arc MUC -> HND -->
        <path d="M126 266 Q312 88 524 238" fill="none" stroke="url(#${id}-holo)" stroke-width="7" stroke-linecap="round" opacity="0.65"/>
        <path d="M126 266 Q312 88 524 238" fill="none" stroke="${ink}" stroke-width="2.4" stroke-dasharray="8 8" stroke-linecap="round"/>
        <circle cx="126" cy="266" r="7" fill="#d6336c" stroke="${ink}" stroke-width="2"/>
        <circle cx="524" cy="238" r="8" fill="#0f9488" stroke="${ink}" stroke-width="2"/>
        <!-- 787 plane silhouette along arc -->
        <g transform="translate(332,148) rotate(8)" fill="${p.paper}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round">
          <path d="M-28 0 L18 -4 L34 0 L18 4 L-28 0 Z"/>
          <path d="M-6 -2 L-16 -24 L-4 -24 L8 -2 Z" fill="url(#${id}-holo)"/>
          <path d="M-6 2 L-16 24 L-4 24 L8 2 Z" fill="url(#${id}-holo)"/>
          <path d="M-24 0 L-32 -12 L-24 -12 L-18 0 Z" fill="url(#${id}-accent)"/>
        </g>
      `;

    case 'flight-home':
      return `
        <circle cx="132" cy="112" r="52" fill="url(#${id}-holo)" stroke="${ink}" stroke-width="2"/>
        ${kasumiClouds(p, 64, 134)}
        <circle cx="320" cy="494" r="286" fill="url(#${id}-fuji)" stroke="${ink}" stroke-width="2.4"/>
        <circle cx="320" cy="494" r="264" fill="none" stroke="${ink}" stroke-width="1.6" stroke-dasharray="3 10" opacity="0.55"/>
        <!-- Reverse arc HND -> MUC -->
        <path d="M518 264 Q326 86 118 240" fill="none" stroke="url(#${id}-sun)" stroke-width="7" stroke-linecap="round" opacity="0.65"/>
        <path d="M518 264 Q326 86 118 240" fill="none" stroke="${ink}" stroke-width="2.4" stroke-dasharray="8 8" stroke-linecap="round"/>
        <circle cx="518" cy="264" r="7" fill="#0f9488" stroke="${ink}" stroke-width="2"/>
        <circle cx="118" cy="240" r="8" fill="#d6336c" stroke="${ink}" stroke-width="2"/>
        <!-- Returning A350 plane facing left -->
        <g transform="translate(308,148) rotate(172)" fill="${p.paper}" stroke="${ink}" stroke-width="2.2" stroke-linejoin="round">
          <path d="M-28 0 L18 -4 L34 0 L18 4 L-28 0 Z"/>
          <path d="M-6 -2 L-16 -24 L-4 -24 L8 -2 Z" fill="url(#${id}-sun)"/>
          <path d="M-6 2 L-16 24 L-4 24 L8 2 Z" fill="url(#${id}-sun)"/>
          <path d="M-24 0 L-32 -12 L-24 -12 L-18 0 Z" fill="url(#${id}-holo)"/>
        </g>
        <!-- Floating circular stamp tokens -->
        <g fill="none" stroke-width="2" opacity="0.82">
          <circle cx="470" cy="144" r="14" stroke="#d6336c"/><circle cx="470" cy="144" r="9" stroke="#d6336c" stroke-dasharray="2 3"/>
          <circle cx="424" cy="112" r="11" stroke="#0f9488"/><circle cx="424" cy="112" r="7" stroke="#0f9488" stroke-dasharray="2 3"/>
        </g>
      `;

    case 'shinkansen':
    default:
      return `
        <circle cx="486" cy="102" r="52" fill="url(#${id}-sun)" stroke="${ink}" stroke-width="2"/>
        ${kasumiClouds(p, 58, 124)}
        ${fujiBack(id, p, 338, 282, 1.15)}
        <!-- Viaduct & speed lines -->
        <path d="M-10 302 H650 V346 H-10 Z" fill="${p.paper}" stroke="${ink}" stroke-width="2.2"/>
        <path d="M-10 318 H650" stroke="#0072bc" stroke-width="5"/>
        <path d="M-10 326 H650" stroke="url(#${id}-holo)" stroke-width="3"/>
        <!-- N700 bullet train nose sweeping right -->
        <g stroke="${ink}" stroke-width="2.4" stroke-linejoin="round">
          <path d="M-10 244 H354 C424 244 486 266 534 294 C544 300 540 306 524 306 H-10 Z" fill="${p.paper}"/>
          <path d="M-10 282 H462 C482 282 498 288 510 294 H-10 Z" fill="#0072bc"/>
          <path d="M-10 293 H496" stroke="#9ff3e0" stroke-width="2.6"/>
          <!-- Cockpit & passenger windows -->
          <path d="M368 258 C398 258 424 266 442 276 H368 Z" fill="url(#${id}-holo)"/>
          <rect x="40" y="258" width="38" height="14" rx="4" fill="url(#${id}-holo)"/>
          <rect x="96" y="258" width="38" height="14" rx="4" fill="url(#${id}-holo)"/>
          <rect x="152" y="258" width="38" height="14" rx="4" fill="url(#${id}-holo)"/>
          <rect x="208" y="258" width="38" height="14" rx="4" fill="url(#${id}-holo)"/>
          <rect x="264" y="258" width="38" height="14" rx="4" fill="url(#${id}-holo)"/>
        </g>
        <!-- Drifting sakura petals -->
        <g fill="#ff8fb1" stroke="${ink}" stroke-width="1.2">
          <ellipse cx="144" cy="186" rx="7" ry="3.5" transform="rotate(-24 144 186)"/>
          <ellipse cx="222" cy="144" rx="6" ry="3" transform="rotate(18 222 144)"/>
          <ellipse cx="566" cy="218" rx="7" ry="3.5" transform="rotate(-14 566 218)"/>
          <ellipse cx="596" cy="182" rx="5.5" ry="2.8" transform="rotate(26 596 182)"/>
        </g>
        ${hokusaiWaves(id, p, 344)}
      `;
  }
}

export function poster(sceneId = 'tokyo', { theme = 'light' } = {}) {
  const safeScene = SCENES.includes(sceneId) ? sceneId : 'tokyo';
  const p = palette(theme);
  const id = `jp-${safeScene}-${p.dark ? 'd' : 'l'}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" role="img" aria-label="${escXml(safeScene)} yuyake woodblock scene" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="${id}-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${p.skyA}"/>
      <stop offset="34%" stop-color="${p.skyB}"/>
      <stop offset="68%" stop-color="${p.skyC}"/>
      <stop offset="100%" stop-color="${p.skyD}"/>
    </linearGradient>
    <linearGradient id="${id}-holo" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${p.holoA}"/>
      <stop offset="38%" stop-color="${p.holoB}"/>
      <stop offset="72%" stop-color="${p.holoC}"/>
      <stop offset="100%" stop-color="${p.holoD}"/>
    </linearGradient>
    <linearGradient id="${id}-sun" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${p.sunA}"/>
      <stop offset="100%" stop-color="${p.sunB}"/>
    </linearGradient>
    <linearGradient id="${id}-accent" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ed8a3d"/>
      <stop offset="55%" stop-color="#d44b3e"/>
      <stop offset="100%" stop-color="#7c4268"/>
    </linearGradient>
    <linearGradient id="${id}-water" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${p.waterA}"/>
      <stop offset="52%" stop-color="${p.waterB}"/>
      <stop offset="100%" stop-color="${p.waterC}"/>
    </linearGradient>
    <linearGradient id="${id}-fuji" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${p.dark ? '#4c3b6e' : '#7b5485'}"/>
      <stop offset="100%" stop-color="${p.dark ? '#1c2340' : '#4a3560'}"/>
    </linearGradient>
  </defs>
  <rect width="640" height="400" fill="url(#${id}-sky)"/>
  ${sceneBody(safeScene, id, p)}
  <rect x="8" y="8" width="624" height="384" rx="10" fill="none" stroke="${p.cardFrame}" stroke-width="1.5"/>
</svg>`;
}

// Eki-stamp icons per city (clean rubber-stamp ink motifs)
function cityStampMotif(city) {
  const c = String(city || 'Tokyo').toLowerCase();
  if (c.includes('osaka')) {
    return `<path d="M36 74 L42 62 H78 L84 74 Z M44 62 L48 53 H72 L76 62 Z M50 53 L60 41 L70 53 Z M42 74 H78" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M48 79 Q60 74 72 79" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`;
  }
  if (c.includes('kyoto')) {
    return `<path d="M60 37 V46 M48 50 Q60 44 72 50 M44 59 Q60 53 76 59 M40 68 Q60 62 80 68 M52 50 V75 M68 50 V75 M46 75 H74" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  if (c.includes('nara')) {
    return `<path d="M44 74 L48 58 H68 L74 74 M54 58 L56 74 M64 58 L66 74 M48 58 L42 48 L36 48 M44 48 L42 40 M43 44 L37 42" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  if (c.includes('himeji')) {
    return `<path d="M38 75 L46 61 H74 L82 75 Z M44 61 Q60 53 76 61 M48 55 Q60 47 72 55 M52 49 Q60 40 68 49" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round"/>`;
  }
  if (c.includes('kobe')) {
    return `<path d="M49 75 Q57 58 53 45 H67 Q63 58 71 75 Z M50 45 H70 L66 40 H54 Z M60 35 V40 M52 67 L68 51 M68 67 L52 51" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/>`;
  }
  if (c.includes('munich')) {
    return `<path d="M44 75 V50 C44 43 52 43 52 50 V75 M68 75 V50 C68 43 76 43 76 50 V75 M40 75 H80 M52 60 H68" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  // Tokyo default: Tokyo Tower + Fuji arc
  return `<path d="M44 75 Q54 56 58 39 H62 Q66 56 76 75 M50 61 H70 M54 50 H66 M60 33 V39 M38 75 H82" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`;
}

export function stampArt({ city = 'Tokyo', title = '', date = '', who = 'me' } = {}) {
  const color = PERSON_COLOR[who] || '#1d2a4d';
  const cLower = String(city || 'Tokyo').toLowerCase();
  const octagonal = cLower.includes('kyoto') || cLower.includes('nara') || cLower.includes('himeji');
  const cleanCity = String(city || 'TOKYO').toUpperCase().slice(0, 12);
  const cleanTitle = String(title || cleanCity).toUpperCase().slice(0, 18);
  const cleanDate = String(date || '').slice(0, 12);
  const uid = `st-${cLower.replace(/[^a-z0-9]/g, '')}-${who}-${cleanTitle.length}`;

  const outerFrame = octagonal
    ? `<polygon points="38,7 82,7 113,38 113,82 82,113 38,113 7,82 7,38" fill="none" stroke="${color}" stroke-width="3.6" stroke-dasharray="18 2 10 1.5"/>
       <polygon points="41,13 79,13 107,41 107,79 79,107 41,107 13,79 13,41" fill="none" stroke="${color}" stroke-width="1.4" opacity="0.75"/>`
    : `<circle cx="60" cy="60" r="53" fill="none" stroke="${color}" stroke-width="3.8" stroke-dasharray="22 2 14 1.5"/>
       <circle cx="60" cy="60" r="46" fill="none" stroke="${color}" stroke-width="1.4" opacity="0.75"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="${escXml(cleanTitle)} eki stamp" style="color:${color}">
  <defs>
    <path id="${uid}-top" d="M22,60 A38,38 0 0,1 98,60"/>
    <path id="${uid}-bot" d="M19,61 A41,41 0 0,0 101,61"/>
  </defs>
  <g opacity="0.93">
    ${outerFrame}
    ${cityStampMotif(city)}
    <text font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" font-size="8.2" font-weight="700" letter-spacing="1.4" fill="${color}">
      <textPath href="#${uid}-top" startOffset="50%" text-anchor="middle">${escXml(cleanTitle)}</textPath>
    </text>
    <text font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="7.6" font-weight="600" letter-spacing="1" fill="${color}" opacity="0.88">
      <textPath href="#${uid}-bot" startOffset="50%" text-anchor="middle">${escXml(cleanDate || cleanCity)}</textPath>
    </text>
    <circle cx="24" cy="60" r="2" fill="${color}" opacity="0.7"/>
    <circle cx="96" cy="60" r="2" fill="${color}" opacity="0.7"/>
  </g>
</svg>`;
}

export function coupleSvg({ selected = null, theme = 'light' } = {}) {
  const p = palette(theme);
  const ink = p.ink;
  const hiMe = selected === 'me';
  const hiHer = selected === 'her';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220" role="img" aria-label="Mykola and Киця figurines">
  <defs>
    <linearGradient id="jp-cp-sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${p.skyA}"/>
      <stop offset="40%" stop-color="${p.skyB}"/>
      <stop offset="76%" stop-color="${p.skyC}"/>
      <stop offset="100%" stop-color="${p.skyD}"/>
    </linearGradient>
    <linearGradient id="jp-cp-holo" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f6c555"/>
      <stop offset="45%" stop-color="#ed8a3d"/>
      <stop offset="100%" stop-color="#f4c1cc"/>
    </linearGradient>
  </defs>
  <rect width="360" height="220" fill="url(#jp-cp-sky)"/>
  <ellipse cx="180" cy="184" rx="134" ry="22" fill="url(#jp-cp-holo)" opacity="0.55" stroke="${ink}" stroke-width="1.6"/>
  <ellipse cx="180" cy="180" rx="122" ry="16" fill="${p.paper}" stroke="${ink}" stroke-width="1.2"/>
  <!-- Mykola (left) -->
  <g transform="translate(${hiMe ? '118,22) scale(1.08' : '116,32) scale(0.96'})" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
    ${hiMe ? '<circle cx="0" cy="64" r="56" fill="#d6336c" opacity="0.16" stroke="none"/>' : ''}
    <rect x="-14" y="102" width="10" height="36" rx="5" fill="#282e45"/>
    <rect x="4" y="102" width="10" height="36" rx="5" fill="#282e45"/>
    <ellipse cx="-9" cy="140" rx="8.5" ry="4.8" fill="#252838"/>
    <ellipse cx="9" cy="140" rx="8.5" ry="4.8" fill="#252838"/>
    <rect x="-21" y="58" width="42" height="48" rx="15" fill="#3b486b"/>
    <path d="M-21 66 Q-33 86 -25 102" fill="none" stroke="#3b486b" stroke-width="10"/>
    <path d="M21 66 Q33 ${hiMe ? '46 39 36' : '86 27 100'}" fill="none" stroke="#3b486b" stroke-width="10"/>
    <ellipse cx="0" cy="59" rx="16" ry="6" fill="#f4ead8"/>
    <circle cx="0" cy="30" r="24" fill="#f7dfcc"/>
    <path d="M-24 25 C-22 2 22 0 24 23 C17 15 4 13 -9 17 C-17 19 -22 23 -24 25 Z" fill="#7b583a"/>
    <path d="M-12 10 Q4 -2 18 11 Q8 16 -12 13 Z" fill="#8f6948"/>
    <circle cx="-8" cy="31" r="2.8" fill="#2f4734" stroke="none"/>
    <circle cx="8" cy="31" r="2.8" fill="#2f4734" stroke="none"/>
    <circle cx="-9" cy="30" r="1" fill="#ffffff" stroke="none"/>
    <circle cx="7" cy="30" r="1" fill="#ffffff" stroke="none"/>
    <ellipse cx="-14" cy="37" rx="4" ry="2.2" fill="#f4a0a6" stroke="none" opacity="0.78"/>
    <ellipse cx="14" cy="37" rx="4" ry="2.2" fill="#f4a0a6" stroke="none" opacity="0.78"/>
    <path d="M-4.5 40 Q0 44.5 4.5 40" fill="none" stroke="#a4665c" stroke-width="1.9"/>
  </g>
  <!-- Киця (right) -->
  <g transform="translate(${hiHer ? '242,22) scale(1.08' : '244,32) scale(0.96'})" stroke="${ink}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">
    ${hiHer ? '<circle cx="0" cy="64" r="56" fill="#0f9488" opacity="0.16" stroke="none"/>' : ''}
    <!-- smooth espresso bob -->
    <path d="M-26 28 C-28 52 -24 66 -14 68 H14 C24 66 28 52 26 28 C24 4 -24 4 -26 28 Z" fill="#2c201e"/>
    <rect x="-11" y="108" width="8.5" height="30" rx="4.2" fill="#f7dfcc"/>
    <rect x="2.5" y="108" width="8.5" height="30" rx="4.2" fill="#f7dfcc"/>
    <ellipse cx="-7.5" cy="140" rx="7.8" ry="4.5" fill="#7a4854"/>
    <ellipse cx="7.5" cy="140" rx="7.8" ry="4.5" fill="#7a4854"/>
    <path d="M-17 60 H17 C24 84 28 104 28 112 H-28 C-28 104 -24 84 -17 60 Z" fill="#dc9ca0"/>
    <rect x="-18" y="80" width="36" height="5.5" rx="2.8" fill="#e3a826"/>
    <ellipse cx="0" cy="60" rx="13" ry="5" fill="#fffdf8"/>
    <path d="M-17 68 Q-29 ${hiHer ? '48 -35 38' : '86 -23 100'}" fill="none" stroke="#dc9ca0" stroke-width="9"/>
    <path d="M17 68 Q29 86 23 100" fill="none" stroke="#dc9ca0" stroke-width="9"/>
    <circle cx="0" cy="31" r="23" fill="#f7dfcc"/>
    <path d="M-24 27 C-24 4 24 4 24 27 C14 14 -6 14 -24 27 Z" fill="#2c201e"/>
    <circle cx="-8" cy="32" r="2.9" fill="#3c261c" stroke="none"/>
    <circle cx="8" cy="32" r="2.9" fill="#3c261c" stroke="none"/>
    <circle cx="-9" cy="31" r="1" fill="#ffffff" stroke="none"/>
    <circle cx="7" cy="31" r="1" fill="#ffffff" stroke="none"/>
    <ellipse cx="-14" cy="38" rx="4.2" ry="2.2" fill="#f4a0a6" stroke="none" opacity="0.82"/>
    <ellipse cx="14" cy="38" rx="4.2" ry="2.2" fill="#f4a0a6" stroke="none" opacity="0.82"/>
    <path d="M-4.5 41 Q0 45.5 4.5 41" fill="none" stroke="#c9646f" stroke-width="1.9"/>
  </g>
</svg>`;
}

// Shared device tilt state (explicit opt-in ONLY via enableTilt() from a user tap)
let tiltActive = false;
let tiltState = { x: 0, y: 0 }; // normalized -1..1
const tiltListeners = new Set();

export function isTiltEnabled() {
  return tiltActive;
}

export function onTilt(fn) {
  tiltListeners.add(fn);
  return () => tiltListeners.delete(fn);
}

export async function enableTilt() {
  if (tiltActive) return true;
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return false;
  try {
    const DOE = window.DeviceOrientationEvent;
    if (typeof DOE.requestPermission === 'function') {
      const res = await DOE.requestPermission();
      if (res !== 'granted') return false;
    }
    const onOrient = (e) => {
      if (e.gamma == null && e.beta == null) return;
      const nx = Math.max(-1, Math.min(1, (e.gamma || 0) / 35));
      const ny = Math.max(-1, Math.min(1, ((e.beta || 45) - 45) / 35));
      tiltState.x += (nx - tiltState.x) * 0.22;
      tiltState.y += (ny - tiltState.y) * 0.22;
      for (const fn of tiltListeners) fn(tiltState.x, tiltState.y);
    };
    window.addEventListener('deviceorientation', onOrient, { passive: true });
    tiltActive = true;
    return true;
  } catch {
    return false;
  }
}

export function attachHolo(el) {
  if (!el || typeof window === 'undefined') return () => {};
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let raf = 0;
  let hx = 50;
  let hy = 50;
  let tilt = 0;

  const commit = () => {
    raf = 0;
    el.style.setProperty('--holo-x', `${hx.toFixed(1)}%`);
    el.style.setProperty('--holo-y', `${hy.toFixed(1)}%`);
    el.style.setProperty('--tilt', tilt.toFixed(3));
    el.style.setProperty('--holo-angle', `${(118 + tilt * 38).toFixed(1)}deg`);
  };

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(commit);
  };

  commit();
  if (reduced) return () => {};

  const onPointerMove = (e) => {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    hx = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
    hy = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
    tilt = (hx - 50) / 50;
    schedule();
  };

  const onPointerLeave = () => {
    hx = 50;
    hy = 50;
    tilt = 0;
    schedule();
  };

  const onScroll = () => {
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    const p = Math.max(-1, Math.min(1, ((r.top + r.height * 0.5) / vh - 0.5) * 2));
    hy = 50 + p * 26;
    tilt = p * 0.65;
    schedule();
  };

  const offTilt = onTilt((tx, ty) => {
    hx = 50 + tx * 42;
    hy = 50 + ty * 36;
    tilt = tx;
    schedule();
  });

  el.addEventListener('pointermove', onPointerMove, { passive: true });
  el.addEventListener('pointerleave', onPointerLeave, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });

  return () => {
    if (raf) cancelAnimationFrame(raf);
    el.removeEventListener('pointermove', onPointerMove);
    el.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('scroll', onScroll);
    offTilt();
  };
}
