import { rand, pick, chance } from '../core/rng.js';

// Phonological styles: onsets, vowels, codas, place endings, realm endings.
const S = (on, nu, co, place, realm) => ({
  on: on.split(' '), nu: nu.split(' '), co: co ? co.split(' ') : [], place: place.split(' '), realm: realm.split(' '),
});

export const STYLES = {
  latin: S('b c d f g l m n p r s t v qu', 'a e i o u a', 'l n r s x', 'um ia a ae ona entum ium', 'ia um ania'),
  greek: S('k p t th ph l m n r s d', 'a e o i y', 'n s r', 'os ia polis on ai ene', 'ia os is'),
  semitic: S('b d g h k l m n q r s sh t z', 'a i u a', 'b d k l m n r sh t', 'at ur esh un ah ir', 'a ur at ash'),
  sumer: S('u e l n k g d s z m', 'a e i u', 'g k r n m s', 'uk ash ag ur an', 'er ag um'),
  egypt: S('k m n t r s h w dj', 'a e o i', 'n t s', 'et is u ra amun', 'et is ra'),
  germanic: S('b d f g h k l m n r s st th w', 'a e i o u', 'd g k l n r s t', 'burg heim ford stad wick dorf', 'land mark ria'),
  norse: S('b d f g h k l n r s sk t th v', 'a e i o u y', 'r n k g d', 'vik gard heim fjord by dal', 'land gard ia'),
  slavic: S('b v d g k l m n p r s t z zh', 'a e i o u y', 'k l n r v sk', 'grad ov sk ets ino ava', 'ia ova ania'),
  celtic: S('b c d g l m n r t br dr', 'a e i o u', 'n r d l', 'dun acum ach more wen', 'ia ain or'),
  iberian: S('b c d g l m n r s t v', 'a e i o u', 'n r s l', 'ona ega illa ares obra', 'ia ana ar'),
  sinitic: S('zh ch sh j q x h l n m b d t g k w y', 'a ai ao an ang e ei en i in ing o ong u uan', '', 'an zhou ing du yang jing', 'an ou ing'),
  japonic: S('k s t n h m y r w', 'a i u e o', 'n', 'yama shima gawa kyo saka no', 'to wa ra'),
  korean: S('g n d r m b s j ch k t p h', 'a eo o u i ae', 'ng n l k m', 'ju san won pyeong', 'ryeo seon ra'),
  indic: S('b bh d dh g j k kh m n p r s sh t v', 'a aa i u e o', 'n r m', 'pur abad nagar pura ganj', 'a ra desh'),
  dravid: S('k t p m n v l r ch', 'a i u e o', 'l r n m', 'ur palli nadu kottai', 'a am ala'),
  persian: S('b d f g h k kh m n p r s sh t z', 'a e i o u', 'd n r s sh z', 'shahr abad stan gird kand', 'ran stan ia'),
  turkic: S('b ch k g t s y o a q', 'a e i o u ü ı', 'k n r t z sh', 'kent kul tash balik orda', 'stan ia ar'),
  bantu: S('b k l m n nd ng s t w z mb', 'a e i o u', '', 'ga wa ndo mbe zi', 'a we ra'),
  nilotic: S('d g k l m n r t w y', 'a e i o u', 'k l n t', 'ok ur ait ang', 'a an ok'),
  berber: S('t m z g k n r s y', 'a i u e', 'n t r s', 'ast ift ugh izem', 'a ane ir'),
  nahua: S('tl t ch k m n p s x y w', 'a e i o', 'n tl k', 'tlan co pan pec', 'ca tlan eca'),
  mayan: S('b ch k l m n p t tz x y', 'a e i o u', 'b k l n m', 'kal tun lam ub', 'al um ek'),
  quechua: S('ch k ll m n p q r s t w y', 'a i u', 'n q y', 'marca pampa cocha huasi', 'suyu ay pa'),
  tupi: S('p t k m n r s y g', 'a e i o u y', '', 'ba tiba guaçu ara', 'a ara i'),
  polynesian: S('h k l m n p t v w', 'a e i o u', '', 'nui loa iki moana', 'ua i a'),
  uralic: S('h j k l m n p r s t v', 'a e i o u y', 'n s t l', 'la maki jarvi koski', 'ia maa'),
  inuit: S('k q n t s p m', 'a i u', 'q k t n', 'juaq vik tuuq', 'it ut'),
  aboriginal: S('b g d j k m n ng w y', 'a i u', 'l n r', 'inga arra ulla', 'a i'),
  papuan: S('b g k m n p t w y', 'a e i o u', 'm n k', 'aka ubu ime', 'a o'),
  algonquian: S('k m n p s t w ch sh', 'a e i o', 'k n t', 'aki ango ewa itok', 'aki a'),
  elvish: S('l m n r s th v f', 'a e i o ae', 'l n r th', 'ion ath iel ond', 'ia or ion'),
};
export const STYLE_NAMES = Object.keys(STYLES);

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function word(styleKey, minSyl = 1, maxSyl = 3) {
  const st = STYLES[styleKey] || STYLES.latin;
  const n = minSyl + ((rand() * (maxSyl - minSyl + 1)) | 0);
  let w = '';
  for (let i = 0; i < n; i++) {
    if (i > 0 || chance(0.8)) w += pick(st.on);
    w += pick(st.nu);
    if (st.co.length && chance(i === n - 1 ? 0.45 : 0.2)) w += pick(st.co);
  }
  return cap(w.replace(/(.)\1\1+/g, '$1$1'));
}

export function placeName(styleKey) {
  const st = STYLES[styleKey] || STYLES.latin;
  if (styleKey === 'sinitic') return word(styleKey, 1, 1) + pick(st.place);
  const base = word(styleKey, 1, 2);
  return chance(0.55) ? base + pick(st.place) : base;
}

export function realmName(styleKey) {
  const st = STYLES[styleKey] || STYLES.latin;
  let base = word(styleKey, 2, 2);
  if (base.length < 4) base = word(styleKey, 2, 3);
  return chance(0.5) ? base + pick(st.realm) : base;
}

export function adjective(name) {
  const n = name.replace(/\s+/g, '');
  if (/ia$/.test(n)) return n + 'n';
  if (/a$/.test(n)) return n + 'n';
  if (/[eiouy]$/.test(n)) return n + 'an';
  if (/(an|en|in|on)$/.test(n)) return n + 'ese';
  if (/(sh|ch)$/.test(n)) return n + 'i';
  if (/[aeiou][a-z]$/.test(n) && n.length > 5) return n + 'ic';
  return n + 'ian';
}

/** Slightly mutate a style when a language branches off its parent. */
export function mutateStyle(styleKey) {
  return chance(0.8) ? styleKey : pick(STYLE_NAMES.filter((s) => s !== 'elvish'));
}

const NOUNS = ['Sun', 'Moon', 'Stars', 'Flame', 'Waters', 'Mountain', 'Serpent', 'Eagle', 'Ancestors', 'Sky',
  'Seven Lights', 'Eternal Spring', 'Storm', 'Dawn', 'Twin Gods', 'Great Tree', 'Silent Sea', 'Iron Crown',
  'White Lotus', 'Burning Wheel', 'Hidden Path', 'Morning Star', 'First Fire', 'Golden Bull'];

export function religionName(styleKey) {
  const w = word(styleKey, 1, 2);
  switch ((rand() * 7) | 0) {
    case 0: return w + 'ism';
    case 1: return 'Faith of ' + w;
    case 2: return 'Way of the ' + pick(NOUNS);
    case 3: return w + ' Mysteries';
    case 4: return 'Church of the ' + pick(NOUNS);
    case 5: return 'Cult of ' + w;
    default: return 'Path of ' + w;
  }
}

export function schismName(parent) {
  const base = parent.replace(/^(Reformed|Orthodox|New|High|Free) /, '');
  return pick(['Reformed', 'Orthodox', 'New', 'High', 'Free']) + ' ' + base;
}

export const GOVS = {
  tribe: (b, a) => `${a} Tribes`,
  chiefdom: (b) => `Chiefdom of ${b}`,
  citystate: (b) => `City of ${b}`,
  kingdom: (b) => `Kingdom of ${b}`,
  empire: (b, a) => `${a} Empire`,
  khanate: (b, a) => `${a} Khanate`,
  republic: (b) => `Republic of ${b}`,
  federation: (b, a) => `${a} Federation`,
  union: (b, a) => `${a} Union`,
  country: (b) => b,
};
