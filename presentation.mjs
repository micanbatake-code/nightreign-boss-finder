// UI Ver.1.2.0 display values. This module is independent of the candidate engine.
const attributes = {
  holy: ['聖', '#B18A36', '#F3E6B6',
    '<path d="M12 2 Q13 10 22 12 Q13 13 12 22 Q11 13 2 12 Q11 10 12 2Z"/>',
    '<path d="M4 4 L6.5 6.5 M17.5 6.5 L20 4 M4 20 L6.5 17.5 M17.5 17.5 L20 20"/>'],
  fire: ['炎', '#C94732', '#F9D5CC',
    '<path d="M12 22 C5 22 2 15 6 10 C6 14 10 14 10 10 C10 7 12 4 14 2 C13 7 21 9 21 15 A9 9 0 0 1 12 22Z"/>',
    '<path d="M12 22 C8 22 7 18 10 15 Q11 18 13 13 C18 18 16 22 12 22Z"/>'],
  lightning: ['雷', '#B38B14', '#FFF0A1', '<path d="M13 2 L3 14 H11 L10 22 L21 10 H13 L13 2Z"/>'],
  poison: ['毒', '#648B25', '#E5EFD2',
    '<circle cx="8" cy="7" r="4.7"/><circle cx="17.5" cy="12" r="3.7"/><circle cx="7" cy="18" r="2.9"/><circle cx="16" cy="21" r="1.5"/>'],
  madness: ['発狂', '#CB900C', '#FFF0BB',
    '<path d="M12 22 C5 22 2 18 4 12 Q6 9 6 5 Q10 7 9 11 Q15 5 12 2 Q19 5 17 11 Q20 9 20 6 Q23 12 21 17 Q19 22 12 22Z"/>',
    '<circle cx="12.5" cy="16" r="3"/>'],
  sleep: ['睡眠', '#8053B0', '#E9DDF6',
    '<path d="M20.9 13.35 A9 9 0 1 1 10.65 3.1 A7 7 0 0 0 20.9 13.35Z"/>'],
};

const layouts = {
  1: [[31, 32]],
  2: [[22, 23], [45, 46]],
  3: [[31, 21], [18, 50], [44, 50]],
};

export const nightlordDisplay = {
  gladius: { weaknesses: ['holy'] },
  edele: { weaknesses: ['poison'] },
  gnoster: { weaknesses: ['fire'] },
  maris: { weaknesses: ['lightning'] },
  libra: { weaknesses: ['madness', 'holy', 'fire'] },
  fulghor: { weaknesses: ['lightning'] },
  caligo: { weaknesses: ['fire'] },
  nameless: { weaknesses: ['holy', 'lightning'] },
  balancers: { weaknesses: ['sleep'] },
  straghess: { label: 'ストラゲス', weaknesses: ['holy', 'fire'] },
};

export const reasonDisplay = {
  namelessPair: 'すべての出現パターンが確認されていないため、ナメレスである可能性があります。',
};

export function weaknessLabels(weaknesses) {
  return weaknesses.map(id => attributes[id][0]);
}

export function weaknessMarkup(weaknesses) {
  const circles = weaknesses.map((id, index) => {
    const [label, stroke, background, ...shapes] = attributes[id];
    const [x, y] = layouts[weaknesses.length][index];
    const radius = index === 0 ? 19 : 10.5;
    const size = index === 0 ? 24 : 14;
    return `<g class="attribute" data-attribute="${id}" style="--attribute-line:${stroke};--attribute-background:${background}">
      <circle class="attribute-background" cx="${x}" cy="${y}" r="${radius}"/>
      <svg class="attribute-symbol" aria-label="${label}" x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}"
        viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">${shapes.join('')}</svg>
    </g>`;
  });
  return `<svg viewBox="0 0 62 64" class="weaknesses" aria-hidden="true" focusable="false">${circles.join('')}</svg>`;
}
