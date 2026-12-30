import type { RoomProp, RoomTheme } from './types';

export interface RoomThemeProfile {
  id: RoomTheme;
  name: string;
  desc: string;
  bgTop: string;
  bgBottom: string;
  wallColor: string;
  floorColor: string;
  floorEdge: string;
  accent: string;
  ink: string;
  muted: string;
  surface: string;
  line: string;
  windowSky: string;
  isDark: boolean;
}

export const ROOM_THEMES: Record<RoomTheme, RoomThemeProfile> = {
  study: {
    id: 'study',
    name: 'Cozy Study',
    desc: 'Warm oat desk & brass lamp',
    bgTop: '#FFFBF3',
    bgBottom: '#EFE4D3',
    wallColor: '#F5EADB',
    floorColor: '#D6BE9F',
    floorEdge: '#B89B7A',
    accent: '#B84A2B',
    ink: '#241E1B',
    muted: '#6D5E53',
    surface: 'rgba(255,252,247,0.92)',
    line: '#E2D4C0',
    windowSky: '#C7DFF0',
    isDark: false
  },
  sunny: {
    id: 'sunny',
    name: 'Sunny Window',
    desc: 'Golden morning light beams',
    bgTop: '#FFFDF4',
    bgBottom: '#F4E6C5',
    wallColor: '#FAF1D6',
    floorColor: '#DEC196',
    floorEdge: '#C2A071',
    accent: '#B85A1F',
    ink: '#2B2218',
    muted: '#73604B',
    surface: 'rgba(255,253,245,0.94)',
    line: '#E7D6B3',
    windowSky: '#B8E0FA',
    isDark: false
  },
  rainy: {
    id: 'rainy',
    name: 'Rainy Afternoon',
    desc: 'Calm slate window & tea',
    bgTop: '#E7EEF2',
    bgBottom: '#CDD8DF',
    wallColor: '#DCE4EA',
    floorColor: '#A9B6BF',
    floorEdge: '#8A9AA5',
    accent: '#3F657E',
    ink: '#1F2A33',
    muted: '#4D5E6B',
    surface: 'rgba(247,250,252,0.92)',
    line: '#C4D1DA',
    windowSky: '#8DA3B5',
    isDark: false
  },
  moonlit: {
    id: 'moonlit',
    name: 'Moonlit Bedroom',
    desc: 'Deep indigo sky & soft lamp',
    bgTop: '#1F2538',
    bgBottom: '#131726',
    wallColor: '#252C42',
    floorColor: '#36324A',
    floorEdge: '#262336',
    accent: '#E2B46E',
    ink: '#F4EFE7',
    muted: '#B5B0C4',
    surface: 'rgba(34,40,60,0.88)',
    line: '#3F4866',
    windowSky: '#161C30',
    isDark: true
  },
  garden: {
    id: 'garden',
    name: 'Tiny Garden',
    desc: 'Soft sage foliage & breeze',
    bgTop: '#F3F8F1',
    bgBottom: '#D8E7D2',
    wallColor: '#E5EFE1',
    floorColor: '#C5BE9F',
    floorEdge: '#A59E7E',
    accent: '#3A6B47',
    ink: '#1E2A20',
    muted: '#536656',
    surface: 'rgba(250,253,249,0.92)',
    line: '#C9D9C3',
    windowSky: '#CBE8DA',
    isDark: false
  },
  booknook: {
    id: 'booknook',
    name: 'Book Nook',
    desc: 'Cocoa wood & glowing garland',
    bgTop: '#F3E8DA',
    bgBottom: '#DBC8B0',
    wallColor: '#E6D4BF',
    floorColor: '#9C7858',
    floorEdge: '#7A5B40',
    accent: '#8F3F2B',
    ink: '#261C16',
    muted: '#665143',
    surface: 'rgba(252,246,238,0.92)',
    line: '#D4BFA6',
    windowSky: '#D9C2A3',
    isDark: false
  }
};

export const ROOM_THEME_LIST: RoomTheme[] = ['study', 'sunny', 'rainy', 'moonlit', 'garden', 'booknook'];

export const ROOM_PROPS: Record<RoomProp, { id: RoomProp; label: string }> = {
  window: { id: 'window', label: 'Window' },
  plant: { id: 'plant', label: 'Plant' },
  lamp: { id: 'lamp', label: 'Desk lamp' },
  books: { id: 'books', label: 'Bookshelf' },
  rug: { id: 'rug', label: 'Woven rug' },
  garland: { id: 'garland', label: 'Garland' }
};

export const ROOM_PROP_LIST: RoomProp[] = ['window', 'plant', 'lamp', 'books', 'rug', 'garland'];

export function buildRoomDioramaSvg(themeId: RoomTheme, props: RoomProp[]): string {
  const t = ROOM_THEMES[themeId] ?? ROOM_THEMES.study;
  const has = (p: RoomProp) => props.includes(p);
  const stroke = t.isDark ? '#141724' : '#4A392E';

  const windowSvg = has('window')
    ? `<g class="rm-window" transform="translate(174, 18)">
         <rect x="0" y="0" width="172" height="92" rx="10" fill="${t.windowSky}" stroke="${stroke}" stroke-width="2.5"/>
         ${themeId === 'moonlit'
           ? `<circle cx="132" cy="28" r="14" fill="#F6E3B2"/>
              <circle cx="138" cy="23" r="12" fill="${t.windowSky}"/>
              <circle cx="32" cy="24" r="2.2" fill="#FFF7DC"/>
              <circle cx="66" cy="38" r="1.8" fill="#FFF7DC"/>
              <circle cx="48" cy="64" r="1.6" fill="#FFF7DC"/>
              <circle cx="104" cy="58" r="1.5" fill="#FFF7DC"/>`
           : themeId === 'rainy'
             ? `<path d="M28 14 L20 38 M64 20 L56 44 M102 16 L94 40 M140 22 L132 46 M44 54 L36 78 M88 50 L80 74 M126 52 L118 76" stroke="rgba(255,255,255,0.6)" stroke-width="2.2" stroke-linecap="round"/>`
             : `<polygon points="0,0 70,0 148,92 78,92" fill="rgba(255,255,255,0.32)"/>`}
         <line x1="86" y1="0" x2="86" y2="92" stroke="${stroke}" stroke-width="2.5"/>
         <line x1="0" y1="46" x2="172" y2="46" stroke="${stroke}" stroke-width="2.5"/>
         <rect x="-8" y="88" width="188" height="8" rx="4" fill="${t.floorEdge}" stroke="${stroke}" stroke-width="2"/>
       </g>`
    : '';

  const garlandSvg = has('garland')
    ? `<g class="rm-garland">
         <path d="M28 18 Q130 58 260 22 Q390 58 492 18" fill="none" stroke="${stroke}" stroke-width="1.8"/>
         <circle cx="84" cy="36" r="5" fill="#F8DC8E" stroke="${stroke}" stroke-width="1.2"/>
         <circle cx="154" cy="42" r="5" fill="#F2B872" stroke="${stroke}" stroke-width="1.2"/>
         <circle cx="260" cy="24" r="5" fill="#FFF1BD" stroke="${stroke}" stroke-width="1.2"/>
         <circle cx="366" cy="42" r="5" fill="#F2B872" stroke="${stroke}" stroke-width="1.2"/>
         <circle cx="436" cy="36" r="5" fill="#F8DC8E" stroke="${stroke}" stroke-width="1.2"/>
       </g>`
    : '';

  const booksSvg = has('books')
    ? `<g class="rm-books" transform="translate(46, 86)">
         <rect x="0" y="0" width="96" height="8" rx="3" fill="${t.floorEdge}" stroke="${stroke}" stroke-width="1.8"/>
         <rect x="10" y="-34" width="12" height="34" rx="2" fill="#C96F55" stroke="${stroke}" stroke-width="1.5"/>
         <rect x="24" y="-28" width="11" height="28" rx="2" fill="#8FA88B" stroke="${stroke}" stroke-width="1.5"/>
         <rect x="37" y="-38" width="13" height="38" rx="2" fill="#EBCB78" stroke="${stroke}" stroke-width="1.5"/>
         <rect x="52" y="-31" width="11" height="31" rx="2" fill="#8FAFC4" stroke="${stroke}" stroke-width="1.5"/>
         <rect x="65" y="-24" width="14" height="24" rx="2" fill="#B5A3C8" stroke="${stroke}" stroke-width="1.5" transform="rotate(-8 65 0)"/>
       </g>`
    : '';

  const plantSvg = has('plant')
    ? `<g class="rm-plant" transform="translate(64, 152)">
         <ellipse cx="26" cy="70" rx="20" ry="5" fill="rgba(0,0,0,0.16)"/>
         <path d="M26 38 C12 22 4 28 10 38 C16 44 22 42 26 38 Z" fill="#6F9A75" stroke="${stroke}" stroke-width="1.6"/>
         <path d="M26 36 C40 20 48 26 42 36 C36 42 30 40 26 36 Z" fill="#5D8764" stroke="${stroke}" stroke-width="1.6"/>
         <path d="M26 38 C22 14 30 8 34 22 C36 30 30 36 26 38 Z" fill="#86B08B" stroke="${stroke}" stroke-width="1.6"/>
         <path d="M12 40 L40 40 L35 68 L17 68 Z" fill="#D97E5B" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
         <rect x="9" y="36" width="34" height="7" rx="3" fill="#E39273" stroke="${stroke}" stroke-width="1.8"/>
       </g>`
    : '';

  const lampSvg = has('lamp')
    ? `<g class="rm-lamp" transform="translate(384, 108)">
         <circle cx="28" cy="48" r="56" fill="rgba(255,222,138,${t.isDark ? '0.26' : '0.18'})"/>
         <ellipse cx="44" cy="112" rx="18" ry="5" fill="#C9964F" stroke="${stroke}" stroke-width="1.8"/>
         <path d="M44 110 L56 44 L28 28" fill="none" stroke="#5A4535" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
         <path d="M14 36 L34 18 L44 36 L22 48 Z" fill="#D9AE68" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
         <ellipse cx="28" cy="44" rx="7" ry="4" fill="#FFF3C7"/>
       </g>`
    : '';

  const rugSvg = has('rug')
    ? `<ellipse class="rm-rug" cx="260" cy="224" rx="152" ry="26" fill="${t.accent}" opacity="${t.isDark ? '0.42' : '0.24'}" stroke="${t.accent}" stroke-width="2" stroke-dasharray="6 4"/>`
    : '';

  return `<svg class="room-diorama-svg" viewBox="0 0 520 264" width="520" height="264" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="10" width="480" height="178" rx="22" fill="${t.wallColor}" stroke="${stroke}" stroke-width="2.2"/>
    <path d="M20 184 L500 184 L512 246 Q260 262 8 246 Z" fill="${t.floorColor}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round"/>
    <line x1="20" y1="184" x2="500" y2="184" stroke="${t.floorEdge}" stroke-width="5"/>
    ${windowSvg}
    ${garlandSvg}
    ${booksSvg}
    ${rugSvg}
    ${plantSvg}
    ${lampSvg}
  </svg>`;
}
