/**
 * Filter kata kasar multibahasa (Indonesia + Inggris) dengan normalisasi
 * leetspeak, pemisah, dan pengulangan huruf.
 *
 * Modul ini murni (tanpa DOM) sehingga dipakai bersama oleh browser dan
 * serverless function. Tidak ada data yang dikirim ke pihak ketiga.
 */

const CHAR_MAP = {
  0: 'o',
  3: 'e',
  4: 'a',
  5: 's',
  6: 'g',
  7: 't',
  8: 'b',
  9: 'g',
  '@': 'a',
  '$': 's',
  '€': 'e',
  '£': 'l',
  '¥': 'y',
  '!': 'i',
  '|': 'i',
  '+': 't',
  '^': 'a',
  '%': 'x',
};

// Karakter yang bisa berarti lebih dari satu huruf. "1" umum dipakai untuk i
// ("sh1t") maupun l ("s1ut"), jadi keduanya diuji.
const AMBIGUOUS = {
  1: ['i', 'l'],
  2: ['z', 'r'],
  '!': ['i', 'l'],
  '|': ['i', 'l'],
  '+': ['t', 'f'],
};

// Kata dasar yang difilter. Untuk root >= 4 huruf, varian dengan imbuhan
// (mis. "bangsatnya", "fucking") ikut tertangkap lewat pencocokan substring.
const ROOTS = [
  // Indonesia
  'anjing', 'anjir', 'njing', 'njir', 'bangsat', 'bangsad', 'bajingan', 'babi',
  'bejat', 'brengsek', 'keparat', 'kontol', 'kntl', 'memek', 'ngentot', 'ngentod',
  'entot', 'jembut', 'pukimak', 'kimak', 'puki', 'pepek', 'peler', 'lonte',
  'perek', 'sundal', 'pelacur', 'jablay', 'goblok', 'goblog', 'tolol', 'kampret',
  'kampang', 'jancok', 'jancuk', 'dancok', 'dancuk', 'pantek', 'asu', 'tai',
  'tahi', 'setan', 'sialan', 'ngewe', 'ngewen', 'coli', 'colmek', 'bokep',
  'porno', 'porn', 'bugil', 'telanjang', 'pukimak',
  // Inggris
  'fuck', 'fck', 'fuk', 'phuck', 'fux', 'fucker', 'fckr', 'motherfuck',
  'shit', 'sht', 'bullshit', 'bitch', 'btch', 'betch', 'asshole', 'ahole',
  'bastard', 'cunt', 'dick', 'dickhead', 'cock', 'cockhead', 'pussy', 'whore',
  'slut', 'nigger', 'nigga', 'niglet', 'faggot', 'fagot', 'fag', 'retard',
  'twat', 'wanker', 'prick', 'bollocks', 'douche', 'douchebag', 'jackass',
  'dumbass', 'dipshit', 'shithead', 'asshat', 'piss', 'skank', 'thot', 'pedo',
  'pedophile', 'pornography', 'sexual', 'sexy',
  // Tiga huruf / singkatan umum (hanya cocok persis atau dengan imbuhan pendek)
  'ass', 'cum', 'hoe', 'wtf', 'stfu', 'kys',
];

// Kata yang kebetulan memuat root di atas tetapi bukan umpatan.
const ALLOWED = [
  'cocktail', 'cockpit', 'peacock', 'cockerel', 'dickens', 'dickinson',
  'shiitake', 'shitake', 'pussycat', 'pussywillow', 'scunthorpe', 'penistone',
  'cocktails', 'cockpits', 'peacocks', 'assessment', 'assessments', 'assess',
  'assassin', 'classic', 'classics', 'classroom', 'classification', 'grassland',
  'passport', 'passenger', 'embassy', 'harassment', 'therapist', 'therapists',
  'therapy', 'analyst', 'analysis', 'canal', 'cancel', 'cancellation',
];

const ALLOWED_RE = new RegExp(`^(?:${ALLOWED.join('|')})`);

// Root pendek hanya dicocokkan persis (plus imbuhan ringan) agar tidak salah
// menangkap kata wajar seperti "class", "pass", "hello", atau "peacock".
const SHORT_SUFFIXES = new Set([
  '', 's', 'es', 'ed', 'er', 'ers', 'ing', 'in', 'y', 'a', 'nya', 'lah', 'kah',
  'mu', 'ku', 'nya', 'hole', 'holes', 'head', 'heads', 'hat', 'hats', 'bag',
  'bags', 'face', 'faces', 'you', 'u', 'off', 'this', 'that', 'it',
]);

const ROOT_SET = new Set(ROOTS);

function deburr(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function stripInvisible(value) {
  return value
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
}

function mapLeet(value) {
  let out = '';
  for (const ch of value) {
    if (AMBIGUOUS[ch]) out += ch;
    else if (CHAR_MAP[ch]) out += CHAR_MAP[ch];
    else if (ch === '*' || ch === '_' || ch === '.') out += ''; // f*ck -> fck
    else out += ch;
  }
  return out;
}

function dedupe(value) {
  return value.replace(/(.)\1+/g, '$1');
}

/** Hasilkan maksimal 24 varian dari token yang mengandung karakter ambigu. */
function expand(token) {
  let variants = [''];
  for (const ch of token) {
    const options = AMBIGUOUS[ch] || [ch];
    const next = [];
    for (const prefix of variants) {
      for (const option of options) {
        next.push(prefix + option);
        if (next.length >= 24) break;
      }
      if (next.length >= 24) break;
    }
    variants = next;
  }
  return variants;
}

function variantMatches(token) {
  if (!token) return false;
  if (ALLOWED_RE.test(token)) return false;

  // Kata pendek: harus persis atau memakai imbuhan yang sangat umum.
  const candidates = [token, dedupe(token)];
  for (const candidate of candidates) {
    if (ALLOWED_RE.test(candidate)) continue;
    if (candidate.length <= 4) {
      if (ROOT_SET.has(candidate)) return true;
    }
    for (const root of ROOTS) {
      if (root.length <= 3) {
        if (candidate === root) return true;
        if (candidate.startsWith(root) && SHORT_SUFFIXES.has(candidate.slice(root.length))) return true;
      } else if (candidate.includes(root)) {
        return true;
      }
    }
  }
  return false;
}

const TOKEN_RE = /[a-z0-9@$!|+€£¥^%]+/g;

/**
 * Analisis teks dan kembalikan daftar root yang terdeteksi.
 * @param {string} text
 * @returns {string[]}
 */
export function findProfanity(text) {
  if (!text) return [];
  const normalized = stripInvisible(deburr(text));
  const mapped = mapLeet(normalized);
  const tokens = mapped.match(TOKEN_RE) || [];
  const hits = new Set();

  // 1) Token biasa + varian leetspeak.
  for (const token of tokens) {
    if (token.length < 3) continue;
    for (const v of expand(token)) {
      if (variantMatches(v)) {
        hits.add(v === token ? token : token);
        break;
      }
    }
  }

  // 2) Huruf yang dipisahkan spasi/tanda baca: "f u c k", "b.a.n.g.s.a.t".
  let run = '';
  const flush = () => {
    if (run.length >= 3) {
      for (const v of expand(run)) {
        if (variantMatches(v)) hits.add(v);
      }
    }
    run = '';
  };
  for (const token of tokens) {
    if (token.length === 1) run += token;
    else {
      flush();
      // Gabungan token tunggal + token terakhir, mis. "f u c k you".
      run = token;
    }
  }
  flush();

  return [...hits];
}

export function containsProfanity(text) {
  return findProfanity(text).length > 0;
}

export const FILTER_INFO = {
  languages: ['id', 'en'],
  normalized: ['leetspeak', 'pemisah', 'pengulangan huruf', 'diakritik'],
};
