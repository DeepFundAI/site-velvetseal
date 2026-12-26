// VelvetSeal themes, wax seal palettes, and curated occasion templates.

export const THEMES = Object.freeze({
  'crimson-cream': {
    id: 'crimson-cream',
    name: 'Crimson Wax & Cream Cotton',
    shortName: 'Crimson Cotton',
    description: 'Deep burgundy wax over textured ivory cotton stock.',
    envelopeBg: '#f6efe4',
    envelopeFlap: '#ebdecb',
    paperBg: '#fffdf8',
    paperInk: '#2c1e1a',
    accent: '#8f1d2c',
    accentSoft: '#b83242',
    waxColor: '#8e1b29',
    waxHighlight: '#c94957',
    waxMonogram: 'V',
    pdfAccentRgb: [0.56, 0.11, 0.17],
    pdfPaperRgb: [0.99, 0.98, 0.95]
  },
  'midnight-gold': {
    id: 'midnight-gold',
    name: 'Midnight New Year Gold',
    shortName: 'Midnight Gold',
    description: 'Velvet navy cardstock stamped in brushed antique gold.',
    envelopeBg: '#172033',
    envelopeFlap: '#212e47',
    paperBg: '#fcfaf3',
    paperInk: '#1b2230',
    accent: '#c29843',
    accentSoft: '#e0bc6f',
    waxColor: '#b58932',
    waxHighlight: '#e8c77b',
    waxMonogram: '★',
    pdfAccentRgb: [0.71, 0.54, 0.2],
    pdfPaperRgb: [0.99, 0.98, 0.95]
  },
  'rose-valentine': {
    id: 'rose-valentine',
    name: 'Pressed Rose Valentine',
    shortName: 'Pressed Rose',
    description: 'Blush parchment paired with antique rose-petal wax.',
    envelopeBg: '#f7e4e8',
    envelopeFlap: '#ecd0d7',
    paperBg: '#fffafc',
    paperInk: '#361c24',
    accent: '#a93855',
    accentSoft: '#cf5d7a',
    waxColor: '#a22f4d',
    waxHighlight: '#dc738e',
    waxMonogram: '♥',
    pdfAccentRgb: [0.64, 0.18, 0.3],
    pdfPaperRgb: [1.0, 0.98, 0.99]
  },
  'botanical-linen': {
    id: 'botanical-linen',
    name: 'Botanical Linen',
    shortName: 'Botanical Linen',
    description: 'Warm sage-linen weave sealed in forest moss wax.',
    envelopeBg: '#e7ece4',
    envelopeFlap: '#d6dfd1',
    paperBg: '#fcfdf9',
    paperInk: '#1f2b22',
    accent: '#375943',
    accentSoft: '#527d60',
    waxColor: '#30523c',
    waxHighlight: '#679175',
    waxMonogram: '✦',
    pdfAccentRgb: [0.19, 0.32, 0.24],
    pdfPaperRgb: [0.99, 0.99, 0.97]
  }
});

export const THEME_IDS = Object.freeze(Object.keys(THEMES));

export function getTheme(id) {
  return THEMES[id] || THEMES['crimson-cream'];
}

export const TEMPLATES = Object.freeze({
  'new-year': {
    id: 'new-year',
    label: 'New Year Midnight 2027',
    theme: 'midnight-gold',
    ambient: 'music-box',
    presetLock: 'new-year-2027',
    recipient: 'Elena',
    sender: 'Marcus',
    title: 'Open at Midnight — Here Is to 2027',
    body:
      'If you are breaking this seal, the clock has finally turned.\n\n' +
      'Thank you for every late-night laugh, every quiet coffee morning, and every mile you walked beside me this year. No matter what 2027 brings, I want you to read this first minute of the year knowing how deeply loved you are.\n\n' +
      'Save a dance for me tonight.'
  },
  'valentine': {
    id: 'valentine',
    label: 'Valentine Keepsake',
    theme: 'rose-valentine',
    ambient: 'music-box',
    presetLock: 'valentine-2027',
    recipient: 'Claire',
    sender: 'Daniel',
    title: 'A Wax-Sealed Note for February 14',
    body:
      'I tucked five of my favorite Polaroids from our year into this envelope so you can hold them all in one quiet place.\n\n' +
      'You make ordinary Tuesdays feel like a holiday. Keep this link whenever you want a reminder that you are my favorite chapter.'
  },
  'open-when': {
    id: 'open-when',
    label: 'Open When You Miss Me',
    theme: 'crimson-cream',
    ambient: 'fireplace',
    presetLock: 'unlock-now',
    recipient: 'Maya',
    sender: 'Noah',
    title: 'Open When the Miles Feel Too Long',
    body:
      'Take a slow breath, tap the hearth sound on, and read this at your own pace.\n\n' +
      'Distance only measures maps, never how close I feel to you. I am counting down the days until the next airport hug—until then, keep this sealed letter in your pocket.'
  },
  'anniversary': {
    id: 'anniversary',
    label: 'Long-Distance Anniversary',
    theme: 'botanical-linen',
    ambient: 'rain-piano',
    presetLock: 'birthday-midnight',
    recipient: 'Hannah',
    sender: 'Leo',
    title: 'Three Years & Counting Across Time Zones',
    body:
      'Even six hours apart, we kept every promise we made on day one.\n\n' +
      'Flip through the Polaroids we collected this year—every blurred train window and midnight screenshot brought us here. Happy anniversary, my love.'
  }
});

export function getTemplate(id) {
  return TEMPLATES[id] || TEMPLATES['new-year'];
}
