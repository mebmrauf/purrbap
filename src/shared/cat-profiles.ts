import type { CatAccessory, CatBreed, CatPersona } from './types';

export interface CatBreedProfile {
  id: CatBreed;
  name: string;
  vibe: string;
  baseFur: string;
  secondaryFur: string;
  accentFur: string;
  earInnerLeft: string;
  earInnerRight: string;
  nose: string;
  cheek: string;
  lensTint: string;
  glassesFrame: string;
  eyeColor: string;
  pawPad: string;
  outline: string;
  fluffy: boolean;
  tabby: boolean;
  tuxedo: boolean;
}

export interface CatPersonaProfile {
  id: CatPersona;
  name: string;
  vibe: string;
  caughtLine: string;
  warnLead: string;
  excuseLead: string;
  neckColor: string;
  neckDark: string;
}

export const CAT_BREEDS: Record<CatBreed, CatBreedProfile> = {
  calico: {
    id: 'calico',
    name: 'Calico',
    vibe: 'Balanced and studious',
    baseFur: '#FAF3E7',
    secondaryFur: '#E78A3E',
    accentFur: '#3B332F',
    earInnerLeft: '#F2B1BD',
    earInnerRight: '#E2A4B0',
    nose: '#E88EA0',
    cheek: '#F09FB0',
    lensTint: 'rgba(209, 236, 217, 0.34)',
    glassesFrame: '#5B4A3E',
    eyeColor: '#2A3A2E',
    pawPad: '#EFA2B2',
    outline: '#3B2F28',
    fluffy: false,
    tabby: false,
    tuxedo: false
  },
  persian: {
    id: 'persian',
    name: 'Persian',
    vibe: 'Fluffy, calm, royal',
    baseFur: '#FDF9F2',
    secondaryFur: '#E8DFD3',
    accentFur: '#D5C7B6',
    earInnerLeft: '#F5CAD3',
    earInnerRight: '#F5CAD3',
    nose: '#EC9AAE',
    cheek: '#F4B6C4',
    lensTint: 'rgba(222, 232, 248, 0.36)',
    glassesFrame: '#7B6756',
    eyeColor: '#3B5875',
    pawPad: '#F2B0BF',
    outline: '#4F4238',
    fluffy: true,
    tabby: false,
    tuxedo: false
  },
  deshi: {
    id: 'deshi',
    name: 'Deshi',
    vibe: 'Alert, witty, street-smart',
    baseFur: '#D9A76E',
    secondaryFur: '#8C5E34',
    accentFur: '#593A20',
    earInnerLeft: '#E6B29E',
    earInnerRight: '#E6B29E',
    nose: '#C46D5E',
    cheek: '#E29880',
    lensTint: 'rgba(235, 240, 200, 0.32)',
    glassesFrame: '#3E2D20',
    eyeColor: '#2F4D2A',
    pawPad: '#D99182',
    outline: '#362619',
    fluffy: false,
    tabby: true,
    tuxedo: false
  },
  tuxedo: {
    id: 'tuxedo',
    name: 'Tuxedo',
    vibe: 'Sharp, tidy, focused',
    baseFur: '#2E2B2A',
    secondaryFur: '#FAF7F2',
    accentFur: '#1C1918',
    earInnerLeft: '#D69CA6',
    earInnerRight: '#D69CA6',
    nose: '#E093A2',
    cheek: '#D88D9D',
    lensTint: 'rgba(218, 232, 238, 0.36)',
    glassesFrame: '#8E734B',
    eyeColor: '#D4A138',
    pawPad: '#D89AA8',
    outline: '#171413',
    fluffy: false,
    tabby: false,
    tuxedo: true
  },
  orange: {
    id: 'orange',
    name: 'Orange',
    vibe: 'Playful, bold, energetic',
    baseFur: '#F29D4B',
    secondaryFur: '#CE6E24',
    accentFur: '#FCE8CD',
    earInnerLeft: '#F5B5AD',
    earInnerRight: '#F5B5AD',
    nose: '#DF7868',
    cheek: '#F29F8A',
    lensTint: 'rgba(214, 240, 224, 0.34)',
    glassesFrame: '#4C3627',
    eyeColor: '#3B5E38',
    pawPad: '#ED9C8E',
    outline: '#422917',
    fluffy: false,
    tabby: true,
    tuxedo: false
  }
};

export const CAT_PERSONAS: Record<CatPersona, CatPersonaProfile> = {
  female: {
    id: 'female',
    name: 'Female',
    vibe: 'Daisy pin and soft ribbon bow',
    caughtLine: 'Caught you. Back to your notes.',
    warnLead: 'Off-task check',
    excuseLead: 'Watching closely.',
    neckColor: '#E57A8E',
    neckDark: '#CE6075'
  },
  male: {
    id: 'male',
    name: 'Male',
    vibe: 'Dapper collar and cool glasses',
    caughtLine: 'Nice try. Stay locked in.',
    warnLead: 'Focus check',
    excuseLead: 'Clock is ticking.',
    neckColor: '#4E7A9E',
    neckDark: '#3A5F7D'
  },
  classic: {
    id: 'classic',
    name: 'Classic',
    vibe: 'Clean scarf, minimal look',
    caughtLine: 'Back to studying.',
    warnLead: 'Off-task check',
    excuseLead: 'Timed pass active.',
    neckColor: '#6D967A',
    neckDark: '#52785E'
  }
};

export const BREED_LIST: CatBreed[] = ['calico', 'persian', 'deshi', 'tuxedo', 'orange'];
export const PERSONA_LIST: CatPersona[] = ['female', 'male', 'classic'];

export function buildCatSvg(
  breed: CatBreed = 'calico',
  persona: CatPersona = 'female',
  options: { width?: number; height?: number; interactive?: boolean; accessory?: CatAccessory } = {}
): string {
  const b = CAT_BREEDS[breed] ?? CAT_BREEDS.calico;
  const p = CAT_PERSONAS[persona] ?? CAT_PERSONAS.female;
  const w = options.width ?? 184;
  const h = options.height ?? 168;
  const interactive = options.interactive ?? true;
  const accessory = options.accessory ?? 'none';

  // Tail shape varies for Persian (plush cloud) vs Deshi/others (sleek curve)
  const tailMarkup = b.fluffy
    ? `<g class="pb-tail">
         <path d="M138 152 C178 154, 198 118, 178 90 C168 78, 152 88, 156 104 C162 124, 156 140, 138 142 Z" fill="${b.baseFur}" stroke="${b.outline}" stroke-width="2.2" stroke-linejoin="round"/>
         <path d="M170 88 C184 94, 188 114, 176 124" fill="none" stroke="${b.secondaryFur}" stroke-width="4" stroke-linecap="round" opacity="0.65"/>
       </g>`
    : `<g class="pb-tail">
         <path d="M142 152 C176 150, 186 118, 174 102 C170 97, 163 102, 166 109 C174 123, 165 140, 140 142 Z" fill="${b.baseFur}" stroke="${b.outline}" stroke-width="2.2" stroke-linejoin="round"/>
         ${b.tabby
           ? `<path d="M167 110 L175 113 M165 121 L173 125 M160 132 L166 138" stroke="${b.secondaryFur}" stroke-width="2.6" stroke-linecap="round"/>`
           : `<path d="M168 102 C176 102, 181 114, 175 123 C170 119, 165 112, 166 106 Z" fill="${b.accentFur}"/>`}
       </g>`;

  // Body markings by breed
  const bodyMarkings = b.fluffy
    ? `<path d="M74 114 C62 122, 60 136, 76 142 C88 147, 130 147, 142 142 C158 136, 156 122, 144 114 Z" fill="${b.baseFur}" stroke="${b.outline}" stroke-width="1.8" opacity="0.98"/>
       <path d="M76 122 Q88 132 100 124 Q109 134 118 124 Q130 132 142 122" fill="none" stroke="${b.secondaryFur}" stroke-width="2.2" stroke-linecap="round"/>`
    : b.tuxedo
      ? `<path d="M94 116 L124 116 L130 164 L88 164 Z" fill="${b.secondaryFur}"/>`
      : b.tabby
        ? `<path d="M74 128 L88 132 M71 140 L86 142 M144 128 L130 132 M147 140 L132 142" stroke="${b.secondaryFur}" stroke-width="3" stroke-linecap="round" opacity="0.72"/>
           <ellipse cx="109" cy="148" rx="18" ry="18" fill="${b.accentFur}" opacity="${breed === 'orange' ? '0.88' : '0.32'}"/>`
        : `<path d="M126 118 C140 124, 148 140, 147 156 L132 156 C128 140, 124 128, 126 118 Z" fill="${b.accentFur}" opacity="0.92"/>
           <path d="M72 126 C80 124, 88 134, 84 148 L70 148 C68 138, 69 130, 72 126 Z" fill="${b.secondaryFur}" opacity="0.92"/>`;

  // Head patches / stripes by breed
  const headMarkings = b.tuxedo
    ? `<path d="M109 73 C98 73, 91 84, 88 98 C98 104, 120 104, 130 98 C127 84, 120 73, 109 73 Z" fill="${b.secondaryFur}"/>`
    : b.tabby
      ? `<path d="M98 48 L102 58 L109 50 L116 58 L120 48" fill="none" stroke="${b.secondaryFur}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
         <path d="M72 70 L84 72 M71 78 L83 78 M146 70 L134 72 M147 78 L135 78" stroke="${b.secondaryFur}" stroke-width="2.8" stroke-linecap="round" opacity="0.8"/>`
      : b.fluffy
        ? `<ellipse cx="83" cy="86" rx="13" ry="10" fill="${b.baseFur}"/>
           <ellipse cx="135" cy="86" rx="13" ry="10" fill="${b.baseFur}"/>
           <path d="M74 60 C82 50, 96 46, 104 48" fill="none" stroke="${b.secondaryFur}" stroke-width="3.2" stroke-linecap="round" opacity="0.6"/>`
        : `<path d="M69 68 C73 48, 92 42, 102 45 C98 58, 86 68, 69 72 Z" fill="${b.secondaryFur}"/>
           <path d="M149 69 C145 48, 128 43, 118 46 C122 60, 133 68, 149 72 Z" fill="${b.accentFur}"/>`;

  // Ear shape: Persian softer/shorter rounded, Deshi taller/pointed
  const earsMarkup = b.fluffy
    ? `<path d="M77 62 C70 46, 70 34, 78 30 C86 28, 94 36, 98 48 Z" fill="${b.baseFur}" stroke="${b.outline}" stroke-width="2.2" stroke-linejoin="round"/>
       <path d="M80 54 C76 44, 77 37, 81 35 C86 35, 90 42, 92 49 Z" fill="${b.earInnerLeft}"/>
       <path d="M141 62 C148 46, 148 34, 140 30 C132 28, 124 36, 120 48 Z" fill="${b.baseFur}" stroke="${b.outline}" stroke-width="2.2" stroke-linejoin="round"/>
       <path d="M138 54 C142 44, 141 37, 137 35 C132 35, 128 42, 126 49 Z" fill="${b.earInnerRight}"/>`
    : breed === 'deshi'
      ? `<path d="M75 62 L66 19 L99 46 Z" fill="${b.baseFur}" stroke="${b.outline}" stroke-width="2.3" stroke-linejoin="round"/>
         <path d="M77 54 L71 29 L91 48 Z" fill="${b.earInnerLeft}"/>
         <path d="M143 62 L152 19 L119 46 Z" fill="${b.baseFur}" stroke="${b.outline}" stroke-width="2.3" stroke-linejoin="round"/>
         <path d="M141 54 L147 29 L127 48 Z" fill="${b.earInnerRight}"/>`
      : `<path d="M76 62 L69 24 L98 46 Z" fill="${breed === 'calico' ? b.secondaryFur : b.baseFur}" stroke="${b.outline}" stroke-width="2.3" stroke-linejoin="round"/>
         <path d="M78 55 L74 34 L91 48 Z" fill="${b.earInnerLeft}"/>
         <path d="M142 62 L149 24 L120 46 Z" fill="${breed === 'calico' ? b.accentFur : b.baseFur}" stroke="${b.outline}" stroke-width="2.3" stroke-linejoin="round"/>
         <path d="M140 55 L144 34 L127 48 Z" fill="${b.earInnerRight}"/>`;

  // Persona accessories: Female (daisy + bow), Male (bowtie/collar + brow tuft), Classic (neat scarf)
  const earAccessory = persona === 'female'
    ? `<g transform="translate(131, 47)">
         <circle cx="0" cy="-6" r="4" fill="#FFFDF8" stroke="${b.outline}" stroke-width="1.1"/>
         <circle cx="5.5" cy="-2" r="4" fill="#FFFDF8" stroke="${b.outline}" stroke-width="1.1"/>
         <circle cx="3.5" cy="5" r="4" fill="#FFFDF8" stroke="${b.outline}" stroke-width="1.1"/>
         <circle cx="-3.5" cy="5" r="4" fill="#FFFDF8" stroke="${b.outline}" stroke-width="1.1"/>
         <circle cx="-5.5" cy="-2" r="4" fill="#FFFDF8" stroke="${b.outline}" stroke-width="1.1"/>
         <circle cx="0" cy="0" r="3.4" fill="#F2B84B" stroke="${b.outline}" stroke-width="1"/>
       </g>`
    : persona === 'male'
      ? `<path d="M103 44 L108 37 L111 43 L115 38 L117 45" fill="none" stroke="${b.outline}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
      : '';

  const neckAccessory = persona === 'classic'
    ? `<g transform="translate(109, 112)">
         <path d="M-24 -2 Q0 7 24 -2 L21 7 Q0 14 -21 7 Z" fill="${p.neckColor}" stroke="${b.outline}" stroke-width="1.8" stroke-linejoin="round"/>
         <path d="M8 6 L15 20 L6 22 L3 9 Z" fill="${p.neckDark}" stroke="${b.outline}" stroke-width="1.7" stroke-linejoin="round"/>
       </g>`
    : persona === 'male'
      ? `<g transform="translate(109, 114)">
           <path d="M-24 -3 Q0 3 24 -3 L22 2 Q0 8 -22 2 Z" fill="${p.neckDark}" stroke="${b.outline}" stroke-width="1.5"/>
           <path d="M0 0 L-12 -6 L-12 6 Z" fill="${p.neckColor}" stroke="${b.outline}" stroke-width="1.7" stroke-linejoin="round"/>
           <path d="M0 0 L12 -6 L12 6 Z" fill="${p.neckColor}" stroke="${b.outline}" stroke-width="1.7" stroke-linejoin="round"/>
           <rect x="-3.5" y="-3.5" width="7" height="7" rx="1.8" fill="${p.neckDark}" stroke="${b.outline}" stroke-width="1.6"/>
         </g>`
      : `<g class="pb-bowtie" transform="translate(109, 114)">
           <path d="M0 0 L-14 -7 C-17 -3, -17 3, -14 7 Z" fill="${p.neckColor}" stroke="${b.outline}" stroke-width="1.8" stroke-linejoin="round"/>
           <path d="M0 0 L14 -7 C17 -3, 17 3, 14 7 Z" fill="${p.neckColor}" stroke="${b.outline}" stroke-width="1.8" stroke-linejoin="round"/>
           <circle cx="0" cy="0" r="3.9" fill="${p.neckDark}" stroke="${b.outline}" stroke-width="1.7"/>
         </g>`;

  // Soft eyelash flicks for female persona
  const lashes = persona === 'female'
    ? `<path d="M88 73 L85 70 M130 73 L133 70" stroke="${b.outline}" stroke-width="1.7" stroke-linecap="round"/>`
    : '';

  const pawColor = b.tuxedo ? b.secondaryFur : b.baseFur;

  const headRadiusX = b.fluffy ? 46 : 41;
  const headRadiusY = b.fluffy ? 35 : 33;

  const accessoryHeadMarkup = accessory === 'headphones'
    ? `<g class="pb-acc-headphones">
         <path d="M68 72 C68 33, 150 33, 150 72" fill="none" stroke="#363B42" stroke-width="5.5" stroke-linecap="round"/>
         <rect x="60" y="64" width="12" height="24" rx="5" fill="#E27A5B" stroke="${b.outline}" stroke-width="1.9"/>
         <rect x="146" y="64" width="12" height="24" rx="5" fill="#E27A5B" stroke="${b.outline}" stroke-width="1.9"/>
       </g>`
    : accessory === 'gradcap'
      ? `<g class="pb-acc-gradcap" transform="translate(109, 34)">
           <polygon points="0,-16 32,-5 0,6 -32,-5" fill="#2E3036" stroke="${b.outline}" stroke-width="1.8" stroke-linejoin="round"/>
           <rect x="-15" y="1" width="30" height="10" rx="2" fill="#3D4048" stroke="${b.outline}" stroke-width="1.6"/>
           <line x1="25" y1="-3" x2="29" y2="14" stroke="#E5B95C" stroke-width="2.2" stroke-linecap="round"/>
           <circle cx="29" cy="15" r="2.8" fill="#E5B95C"/>
         </g>`
      : accessory === 'beret'
        ? `<g class="pb-acc-beret" transform="translate(109, 41) rotate(-7)">
             <ellipse cx="0" cy="0" rx="30" ry="11" fill="#A6464F" stroke="${b.outline}" stroke-width="1.9"/>
             <line x1="0" y1="-11" x2="1" y2="-17" stroke="${b.outline}" stroke-width="2.2" stroke-linecap="round"/>
           </g>`
        : accessory === 'sunglasses'
          ? `<g class="pb-acc-shades">
               <rect x="81" y="67" width="26" height="16" rx="5" fill="#242224" opacity="0.88" stroke="${b.outline}" stroke-width="1.8"/>
               <rect x="111" y="67" width="26" height="16" rx="5" fill="#242224" opacity="0.88" stroke="${b.outline}" stroke-width="1.8"/>
               <line x1="107" y1="73" x2="111" y2="73" stroke="${b.outline}" stroke-width="2.3"/>
               <line x1="85" y1="71" x2="91" y2="78" stroke="#FFFFFF" stroke-width="1.6" opacity="0.45" stroke-linecap="round"/>
               <line x1="115" y1="71" x2="121" y2="78" stroke="#FFFFFF" stroke-width="1.6" opacity="0.45" stroke-linecap="round"/>
             </g>`
          : '';

  const accessoryNeckMarkup = accessory === 'scarf'
    ? `<g class="pb-acc-scarf" transform="translate(109, 113)">
         <path d="M-28 -3 Q0 9 28 -3 L25 9 Q0 19 -25 9 Z" fill="#C9594D" stroke="${b.outline}" stroke-width="1.9" stroke-linejoin="round"/>
         <path d="M9 9 L17 28 L6 30 L2 11 Z" fill="#B2483D" stroke="${b.outline}" stroke-width="1.8" stroke-linejoin="round"/>
         <line x1="6" y1="22" x2="14" y2="21" stroke="#F4DFC0" stroke-width="2.1"/>
       </g>`
    : '';

  const interactiveParts = interactive
    ? `
      <!-- Mini mouse -->
      <g class="pb-mini-mouse" transform="translate(36, 162)">
        <ellipse cx="12" cy="11" rx="11" ry="7.5" fill="#F2E9DD" stroke="${b.outline}" stroke-width="1.9"/>
        <ellipse cx="12" cy="11" rx="7" ry="4" fill="#E47A67"/>
        <line x1="12" y1="3.5" x2="12" y2="9" stroke="${b.outline}" stroke-width="1.4"/>
      </g>

      <!-- Tiny mechanical keyboard -->
      <g transform="translate(62, 152)">
        <rect x="0" y="0" width="96" height="28" rx="6" fill="#D5C8B8" stroke="${b.outline}" stroke-width="2.1"/>
        <rect x="5" y="4" width="86" height="20" rx="3" fill="#B6A897"/>
        <g fill="#F8F1E7" stroke="#6E6256" stroke-width="0.9">
          <rect x="7" y="6" width="8" height="5" rx="1"/>
          <rect x="17" y="6" width="8" height="5" rx="1"/>
          <rect x="27" y="6" width="8" height="5" rx="1"/>
          <rect x="37" y="6" width="8" height="5" rx="1"/>
          <rect x="47" y="6" width="8" height="5" rx="1"/>
          <rect x="57" y="6" width="8" height="5" rx="1"/>
          <rect x="67" y="6" width="8" height="5" rx="1"/>
          <rect x="77" y="6" width="12" height="5" rx="1" fill="#E99A73"/>
          <rect x="7" y="13" width="10" height="5" rx="1"/>
          <rect x="19" y="13" width="8" height="5" rx="1"/>
          <rect x="29" y="13" width="8" height="5" rx="1"/>
          <rect x="39" y="13" width="22" height="5" rx="1"/>
          <rect x="63" y="13" width="8" height="5" rx="1"/>
          <rect x="73" y="13" width="16" height="5" rx="1" fill="#E5BE78"/>
        </g>
      </g>

      <!-- Resting / typing paws -->
      <g class="pb-paw-left">
        <ellipse cx="89" cy="151" rx="9" ry="7" fill="${pawColor}" stroke="${b.outline}" stroke-width="2.1"/>
        <circle cx="89" cy="152.5" r="2.2" fill="${b.pawPad}" opacity="0.72"/>
      </g>
      <g class="pb-paw-right">
        <ellipse cx="129" cy="151" rx="9" ry="7" fill="${pawColor}" stroke="${b.outline}" stroke-width="2.1"/>
        <circle cx="129" cy="152.5" r="2.2" fill="${b.pawPad}" opacity="0.72"/>
      </g>

      <!-- Paw-adjusting-glasses gesture -->
      <g class="pb-paw-stare">
        <path d="M127 124 C134 106, 134 92, 128 80" fill="none" stroke="${pawColor}" stroke-width="11" stroke-linecap="round"/>
        <path d="M127 124 C134 106, 134 92, 128 80" fill="none" stroke="${b.outline}" stroke-width="2" stroke-linecap="round"/>
        <ellipse cx="128" cy="79" rx="9" ry="8" fill="${pawColor}" stroke="${b.outline}" stroke-width="2"/>
        <circle cx="128" cy="80" r="2.8" fill="${b.pawPad}"/>
      </g>

      <!-- Long stretching swat paw -->
      <g class="pb-paw-swat">
        <path d="M124 128 L178 -140" stroke="${b.outline}" stroke-width="18" stroke-linecap="round"/>
        <path d="M124 128 L178 -140" stroke="${pawColor}" stroke-width="13" stroke-linecap="round"/>
        <ellipse cx="179" cy="-144" rx="14" ry="12" fill="${pawColor}" stroke="${b.outline}" stroke-width="2.4"/>
        <circle cx="179" cy="-142" r="4.5" fill="${b.pawPad}"/>
        <circle cx="172" cy="-149" r="2.4" fill="${b.pawPad}"/>
        <circle cx="179" cy="-151" r="2.4" fill="${b.pawPad}"/>
        <circle cx="186" cy="-149" r="2.4" fill="${b.pawPad}"/>
      </g>

      <!-- Cozy tea mug (break mood) -->
      <g class="pb-break-mug" transform="translate(159, 148)">
        <rect x="0" y="6" width="20" height="19" rx="4" fill="#E5A07D" stroke="${b.outline}" stroke-width="2"/>
        <path d="M20 10 C27 10, 27 20, 20 20" fill="none" stroke="${b.outline}" stroke-width="2"/>
        <path d="M6 2 Q4 -3 7 -6" fill="none" stroke="#FAF3E7" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M13 2 Q11 -3 14 -6" fill="none" stroke="#FAF3E7" stroke-width="1.8" stroke-linecap="round"/>
      </g>

      <!-- Playable yarn ball (break toy) -->
      <g class="pb-yarn-ball" transform="translate(18, 152)" style="cursor:pointer;">
        <circle cx="11" cy="11" r="10.5" fill="#D96B4C" stroke="${b.outline}" stroke-width="1.9"/>
        <path d="M3 10 Q11 4 19 11 M4 16 Q12 12 20 15 M9 2 Q14 11 8 20" fill="none" stroke="#F8D8CB" stroke-width="1.4" stroke-linecap="round"/>
      </g>

      <!-- Subtle nap glyph -->
      <g class="pb-nap-z" fill="${b.outline}" font-family="-apple-system, sans-serif" font-weight="800" font-size="13">
        <text x="148" y="42">z</text>
        <text x="159" y="29" font-size="10">z</text>
      </g>`
    : `
      <g class="pb-partner-paws">
        <ellipse cx="89" cy="164" rx="10" ry="7.5" fill="${pawColor}" stroke="${b.outline}" stroke-width="2.1"/>
        <circle cx="89" cy="165.5" r="2.3" fill="${b.pawPad}" opacity="0.72"/>
        <ellipse cx="129" cy="164" rx="10" ry="7.5" fill="${pawColor}" stroke="${b.outline}" stroke-width="2.1"/>
        <circle cx="129" cy="165.5" r="2.3" fill="${b.pawPad}" opacity="0.72"/>
      </g>`;

  return `
<svg class="pb-cat-svg" data-breed="${b.id}" data-persona="${p.id}" viewBox="0 0 220 200" width="${w}" height="${h}" aria-label="PurrBap ${b.name} ${p.name} cat" xmlns="http://www.w3.org/2000/svg">
  <ellipse cx="110" cy="182" rx="82" ry="9" fill="rgba(26, 20, 18, 0.22)" />
  ${tailMarkup}

  <g class="pb-body">
    <path d="M74 114 C64 134, 62 158, 72 168 Q109 175 146 168 C156 158, 154 134, 144 114 Z" fill="${b.baseFur}" stroke="${b.outline}" stroke-width="2.3" stroke-linejoin="round"/>
    ${bodyMarkings}
    ${neckAccessory}
    ${accessoryNeckMarkup}
  </g>

  <g class="pb-head-track">
  <g class="pb-head">
    ${earsMarkup}
    <ellipse cx="109" cy="76" rx="${headRadiusX}" ry="${headRadiusY}" fill="${b.baseFur}" stroke="${b.outline}" stroke-width="2.3"/>
    ${headMarkings}
    ${earAccessory}

    <ellipse cx="83" cy="88" rx="6.5" ry="3.5" fill="${b.cheek}" opacity="0.5"/>
    <ellipse cx="135" cy="88" rx="6.5" ry="3.5" fill="${b.cheek}" opacity="0.5"/>

    <g stroke="${b.outline}" stroke-width="1.5" stroke-linecap="round" opacity="0.68">
      <line x1="65" y1="81" x2="77" y2="83"/>
      <line x1="64" y1="87" x2="77" y2="87"/>
      <line x1="153" y1="81" x2="141" y2="83"/>
      <line x1="154" y1="87" x2="141" y2="87"/>
    </g>

    <g class="pb-eyes">
      <g class="pb-eye-open">
        <g class="pb-pupil-left">
          <ellipse cx="94" cy="76" rx="5.2" ry="6" fill="${b.eyeColor}"/>
          <circle cx="92.2" cy="73.5" r="1.9" fill="#FFFFFF"/>
        </g>
        <g class="pb-pupil-right">
          <ellipse cx="124" cy="76" rx="5.2" ry="6" fill="${b.eyeColor}"/>
          <circle cx="122.2" cy="73.5" r="1.9" fill="#FFFFFF"/>
        </g>
        ${lashes}
      </g>
      <g class="pb-eye-sleep">
        <path d="M88 77 Q94 82 100 77" fill="none" stroke="${b.outline}" stroke-width="2.2" stroke-linecap="round"/>
        <path d="M118 77 Q124 82 130 77" fill="none" stroke="${b.outline}" stroke-width="2.2" stroke-linecap="round"/>
      </g>
      <g class="pb-eye-judge">
        <ellipse cx="94" cy="78" rx="5" ry="3.8" fill="${b.eyeColor}"/>
        <line x1="87" y1="71.5" x2="101" y2="74" stroke="${b.outline}" stroke-width="2.3" stroke-linecap="round"/>
        <ellipse cx="124" cy="78" rx="5" ry="3.8" fill="${b.eyeColor}"/>
        <line x1="131" y1="71.5" x2="117" y2="74" stroke="${b.outline}" stroke-width="2.3" stroke-linecap="round"/>
      </g>
    </g>

    <g class="pb-glasses">
      <circle class="pb-lens-left" cx="94" cy="76" r="12.5" fill="${b.lensTint}" stroke="${b.glassesFrame}" stroke-width="2.4"/>
      <circle class="pb-lens-right" cx="124" cy="76" r="12.5" fill="${b.lensTint}" stroke="${b.glassesFrame}" stroke-width="2.4"/>
      <path d="M106.5 75 Q109 72 111.5 75" fill="none" stroke="${b.glassesFrame}" stroke-width="2.3" stroke-linecap="round"/>
    </g>

    <path d="M106 84 L112 84 L109 88 Z" fill="${b.nose}"/>
    <path d="M109 88 Q105 93 101 90" fill="none" stroke="${b.outline}" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M109 88 Q113 93 117 90" fill="none" stroke="${b.outline}" stroke-width="1.8" stroke-linecap="round"/>
    ${accessoryHeadMarkup}
  </g>
  </g>

  ${interactiveParts}
</svg>
`;
}
