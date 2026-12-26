// VelvetSeal v1.0.0 Free Preview configuration.
// Strictly locked to "free_preview" with checkoutEnabled: false — zero external links or network calls.
window.VELVETSEAL_CHECKOUT_CONFIG = Object.freeze({
  launchPhase: 'free_preview',
  productName: 'VelvetSeal',
  tagline: 'Interactive Wax-Sealed Digital Keepsake Letters & Time-Locked Gift Cards',
  domain: 'https://seal.deepfundai.com',
  supportEmail: 'support@deepfundai.com',
  checkoutEnabled: false,
  freeTier: {
    name: 'Free Forever',
    priceUsd: 0,
    allowUnlimitedLocalPreview: true,
    allowLocalPolaroidPreview: true,
    allowTextWaxSealLink: true,
    allowPrintableQrPostcardPreview: true
  },
  plannedPricing: {
    foreverKeepsake: {
      name: 'Forever Keepsake',
      priceUsd: 9.9,
      billing: 'one_time',
      checkoutUrl: '',
      maxPhotos: 5,
      maxTotalPhotoBytes: 2621440,
      includes: [
        'Up to 5 Polaroid photos hosted (<= 2.5 MB total)',
        'Server-enforced recipient timezone midnight lock',
        'Curated Spotify/YouTube song or built-in ambient audio',
        'Watermark-free printable A5 & 4x6 QR keepsake PDF',
        'Private permanent /for/<slug> link (noindex) & unseal receipt'
      ]
    },
    yearPass: {
      name: 'Year Pass (5 Keepsakes)',
      priceUsd: 19.9,
      billing: 'one_time_annual_pack',
      checkoutUrl: '',
      keepsakeCredits: 5,
      includes: [
        '5 full Forever Keepsake bundles for New Year, Valentine, birthdays & anniversaries',
        'Every keepsake includes 5 hosted photos, midnight lock & printable QR PDF',
        'No recurring subscription — pay once'
      ]
    },
    competitorAnchorNote:
      'All-in-one $9.90 bundle vs. $19.93 when buying 5 photos, timed unlock, audio & printable QR card separately on piecemeal letter apps.'
  },
  legalNotice:
    '100% Client-Side Preview & Fragment Link Studio · Zero Upload Before Checkout · Zero Cookies · Zero Tracking.'
});
