/** Нарисованные портреты анкет: чужие фотографии в открытый репозиторий не кладём. */

export type Look = {
  hair: 'long' | 'bob' | 'bun' | 'curly' | 'short' | 'waves' | 'crop';
  hairColor: string;
  skin: string;
  top: string;
  sky: [string, string];
  glasses?: boolean;
  beard?: boolean;
};

const BACK: Record<Look['hair'], string> = {
  long: '<path d="M232 400q-14-214 168-214t168 214l26 330H206z"/>',
  waves: '<path d="M236 390q-20-206 164-206t164 206q-6 60 30 100t0 100-30 90H236q-60-30-30-90t0-100 30-100z"/>',
  bob: '<path d="M226 410q-10-226 174-226t174 226l8 130H218z"/>',
  bun: '<circle cx="400" cy="166" r="70"/><path d="M256 400q-16-200 144-200t144 200z"/>',
  curly: '<g><circle cx="272" cy="330" r="78"/><circle cx="528" cy="330" r="78"/><circle cx="318" cy="238" r="84"/><circle cx="482" cy="238" r="84"/><circle cx="400" cy="206" r="84"/><circle cx="250" cy="430" r="66"/><circle cx="550" cy="430" r="66"/></g>',
  short: '<path d="M262 380q-24-190 138-190t138 190z"/>',
  crop: '<path d="M270 350q-10-150 130-150t130 150z"/>',
};

const FRONT: Record<Look['hair'], string> = {
  long: '<path d="M274 372q4-130 146-136-20 92-146 136zM526 372q0-120-110-136 10 90 110 136z"/>',
  waves: '<path d="M272 384q-6-140 164-150-30 110-164 150zM528 380q4-110-100-146 0 90 100 146z"/>',
  bob: '<path d="M270 366q0-134 130-134t130 134q-130-54-260 0z"/>',
  bun: '<path d="M272 362q0-126 128-126t128 126q-60-74-128-74t-128 74z"/>',
  curly: '<g><circle cx="318" cy="270" r="42"/><circle cx="380" cy="250" r="44"/><circle cx="446" cy="254" r="44"/><circle cx="494" cy="286" r="36"/></g>',
  short: '<path d="M268 366q-14-150 150-146 122 4 114 146-30-76-92-84-104 20-172 84z"/>',
  crop: '<path d="M272 340q0-112 128-112t128 112q-60-50-128-50t-128 50z"/>',
};

export function portrait(look: Look): string {
  const { hair, hairColor, skin, top, sky, glasses, beard } = look;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000" width="800" height="1000">
<defs><linearGradient id="b" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs>
<rect width="800" height="1000" fill="url(#b)"/><circle cx="620" cy="220" r="130" fill="#fff" opacity=".16"/><circle cx="130" cy="640" r="210" fill="#fff" opacity=".09"/>
<g fill="${hairColor}">${BACK[hair]}</g>
<path d="M110 1000q10-260 210-290h160q200 30 210 290z" fill="${top}"/>
<path d="M340 560h120v150q-60 66-120 0z" fill="${skin}"/><path d="M340 600q60 60 120 0v50q-60 50-120 0z" opacity=".12"/>
<ellipse cx="400" cy="430" rx="128" ry="168" fill="${skin}"/>
${beard ? `<path d="M274 450q8 158 126 158t126-158q-16 66-66 66-60-22-120 0-50 0-66-66z" fill="${hairColor}"/>` : ''}
<g fill="${hairColor}">${FRONT[hair]}</g>
<g fill="none" stroke="#2b1d1a" stroke-width="8" stroke-linecap="round"><path d="M326 392q24-14 48 0M426 392q24-14 48 0"/><path d="M400 440q-14 30 4 34" opacity=".35"/></g>
<g fill="#2b1d1a"><ellipse cx="350" cy="424" rx="10" ry="13"/><ellipse cx="450" cy="424" rx="10" ry="13"/></g>
<g fill="#e2705f" opacity=".22"><circle cx="314" cy="476" r="26"/><circle cx="486" cy="476" r="26"/></g>
<path d="M352 512q48 48 96 0z" fill="#fff" stroke="#9c3f3a" stroke-width="7" stroke-linejoin="round"/>
${glasses ? '<g fill="none" stroke="#25211f" stroke-width="8"><circle cx="350" cy="426" r="42"/><circle cx="450" cy="426" r="42"/><path d="M392 426q8-8 16 0"/></g>' : ''}
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
