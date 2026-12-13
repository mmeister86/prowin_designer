// Core faces from TASK-25, Fontsource 5.3.0; licenses accompany public/fonts.
// LTKai-Regular is the user-supplied SIL OFL original, converted to WOFF2.
// Kaushan Script is the documented placeholder for the unlicensed LumiosBrush role.
// LumiosBrush-Regular is added only when a licensed asset exists.
const LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
const LATIN_EXT =
  'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'

export const BRAND_FONTS = [
  {
    family: 'Sofia Sans',
    weight: 300,
    file: 'sofia-sans-latin-ext-300-normal.woff2',
    range:
      'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
  {
    family: 'Sofia Sans',
    weight: 300,
    file: 'sofia-sans-latin-300-normal.woff2',
    range:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  {
    family: 'Sofia Sans',
    weight: 500,
    file: 'sofia-sans-latin-ext-500-normal.woff2',
    range:
      'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
  {
    family: 'Sofia Sans',
    weight: 500,
    file: 'sofia-sans-latin-500-normal.woff2',
    range:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  {
    family: 'Sofia Sans Condensed',
    weight: 700,
    file: 'sofia-sans-condensed-latin-ext-700-normal.woff2',
    range:
      'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
  {
    family: 'Sofia Sans Condensed',
    weight: 700,
    file: 'sofia-sans-condensed-latin-700-normal.woff2',
    range:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  // Social design system weights (text 400–900, display 800): without them a bold
  // headline was synthesized from the 500 cut and rendered smeared.
  ...([400, 600, 700, 800, 900] as const).flatMap((weight) => [
    { family: 'Sofia Sans', weight, file: `sofia-sans-latin-ext-${weight}-normal.woff2`, range: LATIN_EXT },
    { family: 'Sofia Sans', weight, file: `sofia-sans-latin-${weight}-normal.woff2`, range: LATIN },
  ]),
  {
    family: 'Sofia Sans Condensed',
    weight: 800,
    file: 'sofia-sans-condensed-latin-ext-800-normal.woff2',
    range: LATIN_EXT,
  },
  { family: 'Sofia Sans Condensed', weight: 800, file: 'sofia-sans-condensed-latin-800-normal.woff2', range: LATIN },
  // Marker hand for notes and ribbons: Kalam Bold (OFL 1.1), the free stand-in for the commercial LTC Flash
  // seen in proWIN print. It writes mixed case with real lowercase, as the original does.
  { family: 'Kalam', weight: 700, file: 'kalam-latin-ext-700-normal.woff2', range: LATIN_EXT },
  { family: 'Kalam', weight: 700, file: 'kalam-latin-700-normal.woff2', range: LATIN },
  // Retired marker hand (all letters drawn as capitals); still hosted so frames saved with it keep rendering.
  { family: 'Permanent Marker', weight: 400, file: 'permanent-marker-latin-400-normal.woff2', range: LATIN },
  {
    family: 'Roboto',
    weight: 300,
    file: 'roboto-latin-ext-300-normal.woff2',
    range:
      'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
  {
    family: 'Roboto',
    weight: 300,
    file: 'roboto-latin-300-normal.woff2',
    range:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  {
    family: 'Roboto',
    weight: 500,
    file: 'roboto-latin-ext-500-normal.woff2',
    range:
      'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
  {
    family: 'Roboto',
    weight: 500,
    file: 'roboto-latin-500-normal.woff2',
    range:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  {
    family: 'Roboto',
    weight: 900,
    file: 'roboto-latin-ext-900-normal.woff2',
    range:
      'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
  {
    family: 'Roboto',
    weight: 900,
    file: 'roboto-latin-900-normal.woff2',
    range:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
  // Single file, glyphs as shipped in the original; the range only widens the download hint.
  {
    family: 'LT Kai',
    weight: 400,
    file: 'lt-kai-latin-400-normal.woff2',
    range:
      'U+0000-00FF,U+0131,U+0141-0142,U+0152-0153,U+0160-0161,U+0174-0178,U+017D-017E,U+0192,U+02C6-02C7,U+02DA,U+02DC,U+1E80-1E85,U+1EF2-1EF3,U+2000-206F,U+20AC,U+2122',
  },
  // Placeholder for the brush role until the LumiosBrush license is cleared; same OFL terms as the core faces.
  {
    family: 'Kaushan Script',
    weight: 400,
    file: 'kaushan-script-latin-ext-400-normal.woff2',
    range:
      'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  },
  {
    family: 'Kaushan Script',
    weight: 400,
    file: 'kaushan-script-latin-400-normal.woff2',
    range:
      'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  },
] as const

export { BRAND_TOKENS } from '../../shared/prowin/brandTokens.ts'
