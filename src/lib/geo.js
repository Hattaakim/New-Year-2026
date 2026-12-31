import { COUNTRIES, COUNTRY_BY_CODE, countryName, flagEmoji } from '../data/countries.js';

/**
 * Pemetaan zona waktu IANA → ISO-3166-1 alpha-2.
 * Dipakai hanya sebagai fallback bila ipwho.is tidak dapat dihubungi.
 * Tidak ada koordinat presisi, GPS, atau alamat IP yang disimpan.
 */
const TIMEZONE_COUNTRY = {
  'Asia/Jakarta': 'ID', 'Asia/Pontianak': 'ID', 'Asia/Makassar': 'ID', 'Asia/Jayapura': 'ID',
  'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR', 'Asia/Shanghai': 'CN', 'Asia/Chongqing': 'CN',
  'Asia/Urumqi': 'CN', 'Asia/Harbin': 'CN', 'Asia/Hong_Kong': 'HK', 'Asia/Macau': 'MO',
  'Asia/Taipei': 'TW', 'Asia/Singapore': 'SG', 'Asia/Kuala_Lumpur': 'MY', 'Asia/Kuching': 'MY',
  'Asia/Manila': 'PH', 'Asia/Bangkok': 'TH', 'Asia/Ho_Chi_Minh': 'VN', 'Asia/Saigon': 'VN',
  'Asia/Phnom_Penh': 'KH', 'Asia/Vientiane': 'LA', 'Asia/Yangon': 'MM', 'Asia/Rangoon': 'MM',
  'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN', 'Asia/Dhaka': 'BD', 'Asia/Karachi': 'PK',
  'Asia/Kathmandu': 'NP', 'Asia/Colombo': 'LK', 'Asia/Dubai': 'AE', 'Asia/Muscat': 'OM',
  'Asia/Riyadh': 'SA', 'Asia/Qatar': 'QA', 'Asia/Kuwait': 'KW', 'Asia/Bahrain': 'BH',
  'Asia/Tehran': 'IR', 'Asia/Baghdad': 'IQ', 'Asia/Amman': 'JO', 'Asia/Beirut': 'LB',
  'Asia/Damascus': 'SY', 'Asia/Jerusalem': 'IL', 'Asia/Tel_Aviv': 'IL', 'Asia/Gaza': 'PS',
  'Asia/Baku': 'AZ', 'Asia/Tbilisi': 'GE', 'Asia/Yerevan': 'AM', 'Asia/Almaty': 'KZ',
  'Asia/Aqtobe': 'KZ', 'Asia/Tashkent': 'UZ', 'Asia/Bishkek': 'KG', 'Asia/Dushanbe': 'TJ',
  'Asia/Ashgabat': 'TM', 'Asia/Ulaanbaatar': 'MN', 'Asia/Pyongyang': 'KP', 'Asia/Hanoi': 'VN',
  'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE',
  'Europe/Madrid': 'ES', 'Europe/Rome': 'IT', 'Europe/Amsterdam': 'NL', 'Europe/Brussels': 'BE',
  'Europe/Lisbon': 'PT', 'Europe/Vienna': 'AT', 'Europe/Zurich': 'CH', 'Europe/Stockholm': 'SE',
  'Europe/Oslo': 'NO', 'Europe/Copenhagen': 'DK', 'Europe/Helsinki': 'FI', 'Europe/Warsaw': 'PL',
  'Europe/Prague': 'CZ', 'Europe/Budapest': 'HU', 'Europe/Bucharest': 'RO', 'Europe/Sofia': 'BG',
  'Europe/Athens': 'GR', 'Europe/Istanbul': 'TR', 'Europe/Kyiv': 'UA', 'Europe/Kiev': 'UA',
  'Europe/Moscow': 'RU', 'Europe/Minsk': 'BY', 'Europe/Belgrade': 'RS', 'Europe/Zagreb': 'HR',
  'Europe/Ljubljana': 'SI', 'Europe/Sarajevo': 'BA', 'Europe/Skopje': 'MK', 'Europe/Tirane': 'AL',
  'Europe/Tallinn': 'EE', 'Europe/Riga': 'LV', 'Europe/Vilnius': 'LT', 'Europe/Reykjavik': 'IS',
  'Europe/Luxembourg': 'LU', 'Europe/Malta': 'MT', 'Europe/Monaco': 'MC', 'Europe/Chisinau': 'MD',
  'America/New_York': 'US', 'America/Detroit': 'US', 'America/Chicago': 'US', 'America/Denver': 'US',
  'America/Phoenix': 'US', 'America/Los_Angeles': 'US', 'America/Anchorage': 'US',
  'Pacific/Honolulu': 'US', 'America/Indiana/Indianapolis': 'US', 'America/Toronto': 'CA',
  'America/Vancouver': 'CA', 'America/Edmonton': 'CA', 'America/Winnipeg': 'CA',
  'America/Halifax': 'CA', 'America/St_Johns': 'CA', 'America/Mexico_City': 'MX',
  'America/Tijuana': 'MX', 'America/Monterrey': 'MX', 'America/Guatemala': 'GT',
  'America/Costa_Rica': 'CR', 'America/Panama': 'PA', 'America/Havana': 'CU',
  'America/Santo_Domingo': 'DO', 'America/Puerto_Rico': 'PR', 'America/Jamaica': 'JM',
  'America/Bogota': 'CO', 'America/Caracas': 'VE', 'America/Guayaquil': 'EC', 'America/Lima': 'PE',
  'America/La_Paz': 'BO', 'America/Santiago': 'CL', 'America/Asuncion': 'PY',
  'America/Montevideo': 'UY', 'America/Argentina/Buenos_Aires': 'AR',
  'America/Sao_Paulo': 'BR', 'America/Bahia': 'BR', 'America/Fortaleza': 'BR',
  'America/Manaus': 'BR', 'America/Recife': 'BR', 'America/Belem': 'BR',
  'Africa/Cairo': 'EG', 'Africa/Lagos': 'NG', 'Africa/Johannesburg': 'ZA', 'Africa/Nairobi': 'KE',
  'Africa/Casablanca': 'MA', 'Africa/Algiers': 'DZ', 'Africa/Tunis': 'TN', 'Africa/Tripoli': 'LY',
  'Africa/Accra': 'GH', 'Africa/Addis_Ababa': 'ET', 'Africa/Dar_es_Salaam': 'TZ',
  'Africa/Kampala': 'UG', 'Africa/Khartoum': 'SD', 'Africa/Abidjan': 'CI', 'Africa/Dakar': 'SN',
  'Africa/Luanda': 'AO', 'Africa/Harare': 'ZW', 'Africa/Zambia': 'ZM', 'Africa/Lusaka': 'ZM',
  'Africa/Maputo': 'MZ', 'Africa/Kinshasa': 'CD', 'Africa/Douala': 'CM',
  'Australia/Sydney': 'AU', 'Australia/Melbourne': 'AU', 'Australia/Brisbane': 'AU',
  'Australia/Perth': 'AU', 'Australia/Adelaide': 'AU', 'Australia/Hobart': 'AU',
  'Australia/Darwin': 'AU', 'Pacific/Auckland': 'NZ', 'Pacific/Fiji': 'FJ',
  'Pacific/Port_Moresby': 'PG', 'Asia/Beirut': 'LB', 'Atlantic/Reykjavik': 'IS',
};

const CACHE_KEY = 'lumen_geo_v1';
const MANUAL_KEY = 'lumen_country_manual_v1';

function isValidCode(code) {
  if (!/^[A-Z]{2}$/.test(code || '')) return false;
  if (code === 'ZZ') return false;
  try {
    return Boolean(new Intl.DisplayNames(['id'], { type: 'region' }).of(code));
  } catch {
    return Boolean(COUNTRY_BY_CODE[code]);
  }
}

function result(code, source) {
  return { code, name: countryName(code), flag: flagEmoji(code), source };
}

export function getManualCountry() {
  try {
    const code = localStorage.getItem(MANUAL_KEY);
    return isValidCode(code) ? result(code, 'manual') : null;
  } catch {
    return null;
  }
}

export function setManualCountry(code) {
  try {
    if (isValidCode(code)) localStorage.setItem(MANUAL_KEY, code);
  } catch { /* ignore */ }
}

function fromTimezone() {
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* ignore */ }
  if (TIMEZONE_COUNTRY[tz]) return result(TIMEZONE_COUNTRY[tz], 'timezone');
  // Coba zona waktu utama dari region seperti "Asia/Jakarta" → "Asia/Jakarta" (sudah dicakup).
  return null;
}

function fromLocale() {
  try {
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const lang of langs) {
      let region = '';
      try { region = new Intl.Locale(lang).region || ''; } catch { region = ''; }
      if (!region) {
        const parts = String(lang).split('-');
        const candidate = parts.find((p) => /^[A-Za-z]{2}$/.test(p) && p.toLowerCase() !== 'id' && p.toLowerCase() !== 'en');
        region = (candidate || parts[1] || '').toUpperCase();
      }
      if (isValidCode(region)) return result(region, 'locale');
    }
  } catch { /* ignore */ }
  return null;
}

async function fromIpWho() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);
  try {
    const res = await fetch('https://ipwho.is/?fields=success,country_code,country', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const code = String(data?.country_code || '').toUpperCase();
    if (data?.success && isValidCode(code)) return result(code, 'ip');
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Deteksi negara tanpa izin GPS:
 * manual (pilihan pengguna) → cache sesi → ipwho.is → zona waktu → locale → ID.
 */
export async function detectCountry({ refresh = false } = {}) {
  const manual = getManualCountry();
  if (manual) return manual;

  if (!refresh) {
    try {
      const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null');
      if (cached && isValidCode(cached.code)) return result(cached.code, cached.source || 'cache');
    } catch { /* ignore */ }
  }

  const geo = (await fromIpWho()) || fromTimezone() || fromLocale() || result('ID', 'default');
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ code: geo.code, source: geo.source })); } catch { /* ignore */ }
  return geo;
}

export const GEO_SOURCE_LABEL = {
  ip: 'Perkiraan dari jaringan (ipwho.is)',
  timezone: 'Perkiraan dari zona waktu perangkat',
  locale: 'Perkiraan dari bahasa perangkat',
  manual: 'Dipilih manual',
  default: 'Belum terdeteksi — silakan pilih',
  cache: 'Terdeteksi sebelumnya',
};

export function countryOptions() {
  return COUNTRIES;
}
