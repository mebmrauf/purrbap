import type { GiftKind } from '../shared/types';

/**
 * Shared procedural SVG definitions:
 * - PBR-inspired multi-stop specular, diffuse, and rim lighting gradients
 * - Procedural noise texture (woven fabric / ceramic micro-grain) via feTurbulence
 * - Multi-stage soft contact shadow mapping & emissive bloom filter
 */
export function buildProceduralDefsSvg(): string {
  return `
<svg class="pb-defs-svg" width="0" height="0" aria-hidden="true" style="position:absolute;pointer-events:none;">
  <defs>
    <!-- Procedural woven/ceramic micro-grain texture -->
    <filter id="pb-tex-grain" x="-10%" y="-10%" width="120%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="0.78" numOctaves="2" seed="7" result="noise"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.27  0 0 0 0 0.20  0 0 0 0.08 0" in="noise" result="tinted"/>
      <feBlend mode="multiply" in="SourceGraphic" in2="tinted"/>
    </filter>

    <!-- Soft ambient occlusion & directional cast shadow map -->
    <filter id="pb-ao-shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur in="SourceAlpha" stdDeviation="4.5" result="blur1"/>
      <feOffset dx="2" dy="6" in="blur1" result="off1"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0.14  0 0 0 0 0.10  0 0 0 0 0.07  0 0 0 0.28 0" in="off1" result="shadow1"/>
      <feGaussianBlur in="SourceAlpha" stdDeviation="1.4" result="blur2"/>
      <feOffset dx="0" dy="2" in="blur2" result="off2"/>
      <feColorMatrix type="matrix" values="0 0 0 0 0.12  0 0 0 0 0.08  0 0 0 0 0.05  0 0 0 0.22 0" in="off2" result="shadow2"/>
      <feMerge>
        <feMergeNode in="shadow1"/>
        <feMergeNode in="shadow2"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>

    <!-- Warm emissive bloom for desk lamp, hearth flicker, and breathing ring -->
    <filter id="pb-emissive-bloom" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="5" result="glow"/>
      <feMerge>
        <feMergeNode in="glow"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>

    <!-- PBR-style glazed ceramic mug shading -->
    <linearGradient id="pb-pbr-ceramic" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFDF9"/>
      <stop offset="45%" stop-color="#F1E5D3"/>
      <stop offset="82%" stop-color="#D7C3AA"/>
      <stop offset="100%" stop-color="#C2AA8E"/>
    </linearGradient>

    <!-- PBR-style brushed brass desk lamp shading -->
    <linearGradient id="pb-pbr-brass" x1="0%" y1="0%" x2="100%" y2="85%">
      <stop offset="0%" stop-color="#F7DFAC"/>
      <stop offset="38%" stop-color="#C9964F"/>
      <stop offset="78%" stop-color="#8B6230"/>
      <stop offset="100%" stop-color="#E7C27D"/>
    </linearGradient>

    <!-- Emissive warm lamp light cone (fades completely to 0 before SVG edge) -->
    <radialGradient id="pb-lamp-cone" cx="50%" cy="46%" r="50%">
      <stop offset="0%" stop-color="#FFE6A8" stop-opacity="0.46"/>
      <stop offset="48%" stop-color="#F7C774" stop-opacity="0.16"/>
      <stop offset="82%" stop-color="#F5B25A" stop-opacity="0.03"/>
      <stop offset="100%" stop-color="#F5B25A" stop-opacity="0"/>
    </radialGradient>

    <!-- Procedural knit wool blanket gradient -->
    <linearGradient id="pb-pbr-blanket" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#E89D86"/>
      <stop offset="55%" stop-color="#D27960"/>
      <stop offset="100%" stop-color="#A8553F"/>
    </linearGradient>

    <!-- Specular wing sheen for butterfly -->
    <linearGradient id="pb-pbr-wing" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFF5D9"/>
      <stop offset="48%" stop-color="#F3B878"/>
      <stop offset="100%" stop-color="#D87D6A"/>
    </linearGradient>

    <!-- Golden cookie glaze -->
    <radialGradient id="pb-pbr-cookie" cx="35%" cy="30%" r="70%">
      <stop offset="0%" stop-color="#E8C089"/>
      <stop offset="65%" stop-color="#C98E4F"/>
      <stop offset="100%" stop-color="#9A6430"/>
    </radialGradient>
  </defs>
</svg>`;
}

/** Procedural knit blanket wrap with woven sine seams & fringe */
export function buildBlanketSvg(): string {
  let knitWaves = '';
  for (let row = 0; row < 3; row++) {
    const y = 14 + row * 11;
    let d = `M 6 ${y}`;
    for (let x = 6; x <= 90; x += 12) {
      d += ` Q ${x + 3} ${y - 4} ${x + 6} ${y} T ${x + 12} ${y}`;
    }
    knitWaves += `<path d="${d}" fill="none" stroke="rgba(255,245,235,0.34)" stroke-width="1.3" stroke-linecap="round"/>`;
  }
  return `
<svg class="pb-blanket-svg" viewBox="0 0 100 54" width="90" height="46" aria-hidden="true" style="filter:url(#pb-ao-shadow)">
  <path d="M 10 10 Q 50 -2 90 10 L 94 42 Q 50 52 6 42 Z" fill="url(#pb-pbr-blanket)" filter="url(#pb-tex-grain)" stroke="#4C3028" stroke-width="2" stroke-linejoin="round"/>
  ${knitWaves}
  <path d="M 16 44 L 14 50 M 30 46 L 29 51 M 44 47 L 44 52 M 58 47 L 58 52 M 72 46 L 73 51 M 84 44 L 86 50" stroke="#F6E6D4" stroke-width="2" stroke-linecap="round"/>
</svg>`;
}

/** Evening glazed ceramic tea mug with emissive warm rim & rising steam */
export function buildEveningMugSvg(): string {
  return `
<svg class="pb-evening-mug-svg" viewBox="0 0 46 48" width="38" height="40" aria-hidden="true" style="filter:url(#pb-ao-shadow)">
  <path class="pb-steam pb-steam-1" d="M 15 15 C 12 10 18 7 15 2" fill="none" stroke="rgba(255,250,242,0.82)" stroke-width="1.8" stroke-linecap="round"/>
  <path class="pb-steam pb-steam-2" d="M 23 15 C 20 9 26 6 23 1" fill="none" stroke="rgba(255,250,242,0.72)" stroke-width="1.8" stroke-linecap="round"/>
  <path d="M 32 23 C 41 23 41 35 32 35" fill="none" stroke="#D7C3AA" stroke-width="3.6" stroke-linecap="round"/>
  <rect x="8" y="18" width="25" height="24" rx="6" fill="url(#pb-pbr-ceramic)" filter="url(#pb-tex-grain)" stroke="#4C3B31" stroke-width="1.8"/>
  <ellipse cx="20.5" cy="19.5" rx="11.5" ry="3.6" fill="#7D4C32" stroke="#4C3B31" stroke-width="1.5"/>
  <ellipse cx="16.5" cy="24" rx="3" ry="6" fill="rgba(255,255,255,0.42)"/>
</svg>`;
}

/** Warm evening brass desk lamp with soft emissive bloom cone */
export function buildDeskLampSvg(): string {
  return `
<svg class="pb-lamp-svg" viewBox="0 0 140 160" width="126" height="144" aria-hidden="true" style="overflow:visible;">
  <circle cx="62" cy="74" r="62" fill="url(#pb-lamp-cone)"/>
  <path d="M 86 126 L 96 60 L 70 44" fill="none" stroke="#5A4535" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
  <ellipse cx="86" cy="128" rx="14" ry="4" fill="url(#pb-pbr-brass)" stroke="#3B2F28" stroke-width="1.4"/>
  <path d="M 54 50 L 76 36 L 82 52 L 60 62 Z" fill="url(#pb-pbr-brass)" stroke="#3B2F28" stroke-width="1.5" stroke-linejoin="round"/>
  <ellipse cx="63" cy="57" rx="6" ry="3.5" fill="#FFF3C7" filter="url(#pb-emissive-bloom)"/>
</svg>`;
}

/** Parametric gift illustration delivered by the cat */
export function buildGiftSvg(kind: GiftKind): string {
  if (kind === 'crane') {
    return `<svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">
      <polygon points="6,24 20,16 34,20 20,28" fill="#FAF1E2" stroke="#4E3B30" stroke-width="1.4" stroke-linejoin="round"/>
      <polygon points="20,16 14,5 25,18" fill="#F2D7B9" stroke="#4E3B30" stroke-width="1.3" stroke-linejoin="round"/>
      <polygon points="20,16 30,8 28,20" fill="#FFFFFF" stroke="#4E3B30" stroke-width="1.3" stroke-linejoin="round"/>
      <polygon points="6,24 2,17 11,21" fill="#E89A7E" stroke="#4E3B30" stroke-width="1.2" stroke-linejoin="round"/>
    </svg>`;
  }
  if (kind === 'leaf') {
    return `<svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">
      <path d="M 20 5 C 32 10 34 24 20 33 C 6 24 8 10 20 5 Z" fill="#E69E52" stroke="#4E3B30" stroke-width="1.4"/>
      <path d="M 20 8 L 20 36 M 20 17 L 13 13 M 20 22 L 27 18 M 20 26 L 14 23" fill="none" stroke="#854B22" stroke-width="1.4" stroke-linecap="round"/>
    </svg>`;
  }
  if (kind === 'flower') {
    let petals = '';
    for (let i = 0; i < 6; i++) {
      petals += `<ellipse cx="20" cy="11" rx="4.2" ry="6.8" fill="#FFFDF9" stroke="#4E3B30" stroke-width="1.1" transform="rotate(${i * 60} 20 20)"/>`;
    }
    return `<svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">
      ${petals}
      <circle cx="20" cy="20" r="5" fill="#F0C25B" stroke="#4E3B30" stroke-width="1.2"/>
    </svg>`;
  }
  // Parametric warm cookie
  return `<svg viewBox="0 0 40 40" width="32" height="32" aria-hidden="true">
    <circle cx="20" cy="20" r="14" fill="url(#pb-pbr-cookie)" stroke="#4E3B30" stroke-width="1.4"/>
    <circle cx="14" cy="15" r="2.1" fill="#4A2F1F"/>
    <circle cx="25" cy="14" r="1.8" fill="#4A2F1F"/>
    <circle cx="22" cy="24" r="2.3" fill="#4A2F1F"/>
    <circle cx="13" cy="24" r="1.6" fill="#4A2F1F"/>
    <circle cx="27" cy="22" r="1.5" fill="#4A2F1F"/>
    <ellipse cx="14" cy="11" rx="4" ry="1.8" fill="rgba(255,250,235,0.4)"/>
  </svg>`;
}

/** Parametric flying butterfly & floating feather micro-toys */
export function buildToySvg(kind: 'butterfly' | 'feather'): string {
  if (kind === 'butterfly') {
    return `<svg class="pb-toy-butterfly" viewBox="0 0 36 28" width="32" height="24" aria-hidden="true" style="filter:url(#pb-emissive-bloom)">
      <path class="pb-wing-l" d="M 18 14 C 10 2 1 6 5 15 C 8 22 14 20 18 16 Z" fill="url(#pb-pbr-wing)" stroke="#4A342B" stroke-width="1.2"/>
      <path class="pb-wing-r" d="M 18 14 C 26 2 35 6 31 15 C 28 22 22 20 18 16 Z" fill="url(#pb-pbr-wing)" stroke="#4A342B" stroke-width="1.2"/>
      <ellipse cx="18" cy="14" rx="1.6" ry="5.5" fill="#3B2F28"/>
      <path d="M 17 9 C 15 4 13 4 12 3 M 19 9 C 21 4 23 4 24 3" fill="none" stroke="#3B2F28" stroke-width="1" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg class="pb-toy-feather" viewBox="0 0 38 38" width="32" height="32" aria-hidden="true">
    <path d="M 6 32 C 12 20 20 8 33 5 C 31 17 20 26 8 30 Z" fill="#9BC0AA" stroke="#3B2F28" stroke-width="1.2"/>
    <path d="M 5 33 L 32 6" fill="none" stroke="#FAF3E7" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M 16 20 L 22 22 M 21 15 L 26 17 M 14 15 L 18 19" fill="none" stroke="#476E57" stroke-width="1.1" stroke-linecap="round"/>
  </svg>`;
}
