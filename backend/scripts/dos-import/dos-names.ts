/**
 * The old program stored every name in ALL CAPS. These turn them into title
 * case while keeping what should stay upper case: codes with digits (AD35),
 * short words without vowels (NBK, BDG, SMD: abbreviations, place codes,
 * initials) and a list of known abbreviations per kind of text.
 */
export interface NiceNameRules {
  /** Words kept upper case even though the general rule would not. */
  keepUpper: ReadonlySet<string>;
  /** Short vowel-less words that are ordinary abbreviations: Jl, Gg, Dr. */
  titleCase?: ReadonlySet<string>;
  /** II, IV, VII stay upper case. */
  romanNumerals?: boolean;
  /** VALENTINE'S → Valentine's, not Valentine'S. */
  lowerAfterApostrophe?: boolean;
  /** Up to 3 letters in brackets is a code: ANGKASA JAYA (IS) keeps IS. */
  keepShortInBrackets?: boolean;
}

export const MATERIAL_NAME_RULES: NiceNameRules = {
  keepUpper: new Set(['PU', 'PVC', 'TPR', 'EVA', 'ISS']),
};

export const CUSTOMER_NAME_RULES: NiceNameRules = {
  // Indonesian company forms and organisations.
  keepUpper: new Set(['UD', 'PT', 'CV', 'TB', 'RS', 'KH', 'NTT', 'PLN']),
  titleCase: new Set(['DR']),
  romanNumerals: true,
  lowerAfterApostrophe: true,
  keepShortInBrackets: true,
};

export const ADDRESS_RULES: NiceNameRules = {
  // ITC malls; SMU / SMA / SMP schools.
  keepUpper: new Set([
    'RT',
    'RW',
    'KM',
    'KH',
    'NTT',
    'PLN',
    'ITC',
    'SMU',
    'SMA',
    'SMP',
  ]),
  // Jalan, Gang, Lantai, Blok, Depan, Kampung, Desa, Dusun, Dokter / Doktor.
  titleCase: new Set(['JL', 'GG', 'LT', 'BLK', 'DPN', 'KP', 'DS', 'DSN', 'DR']),
  romanNumerals: true,
  lowerAfterApostrophe: true,
};

const SEPARATORS = /([./+\-()#&,"'])/;
// I to XXIX: enough for shop branches and street numbers, strict enough
// that a name like VIVI is not taken for one.
const ROMAN = /^X{0,2}(IX|IV|V?I{0,3})$/;

/** "K.MILL BLACK" → "K.Mill Black"; "JL.DR.RAJIMAN NO.151" → "Jl.Dr.Rajiman No.151". */
export function niceName(
  raw: string,
  rules: NiceNameRules = MATERIAL_NAME_RULES,
): string {
  let depth = 0; // open brackets so far, across words
  return raw
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((word) =>
      word
        .split(SEPARATORS)
        .map((part, i, parts) => {
          if (part === '(') depth++;
          if (part === ')') depth = Math.max(0, depth - 1);
          if (!/[A-Za-z]/.test(part)) return part;
          const upper = part.toUpperCase();
          if (rules.lowerAfterApostrophe && parts[i - 1] === "'") {
            return upper.toLowerCase();
          }
          if (/\d/.test(part)) return upper;
          if (rules.keepUpper.has(upper)) return upper;
          if (rules.keepShortInBrackets && depth > 0 && upper.length <= 3) {
            return upper;
          }
          if (rules.titleCase?.has(upper)) return title(upper);
          if (rules.romanNumerals && upper.length > 1 && ROMAN.test(upper)) {
            return upper;
          }
          if (upper.length <= 3 && !/[AEIOU]/.test(upper)) return upper;
          return title(upper);
        })
        .join(''),
    )
    .join(' ');
}

const title = (upper: string) => upper.charAt(0) + upper.slice(1).toLowerCase();
