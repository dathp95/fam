/**
 * Data of the public screens (About links, bank details, contact). The texts around them are in messages.ts.
 * The account number below is shown publicly on the Donate screen (and is in the repo): edit or remove it here.
 */

export const SITE_NAME = 'FAM'
export const OWNER_NAME = 'Trần Đức Đạt'
export const BANK_NAME = 'Techcombank'
export const ACCOUNT_NUMBER = '19038496949011'
export const TRANSFER_NOTE = 'Ủng hộ FAM'
export const CONTACT_EMAIL = 'tranducdat.eng@gmail.com'

/** QR image, relative to public/ (resolved with assetUrl so it works under a sub-path). */
export const QR_IMAGE = 'images/support-qr.jpg'

/** Links of the About screen; the texts around them are in messages.ts (Vietnamese and English). */
export const ABOUT = {
  lessonSource: { linkLabel: 'VOA Learning English', url: 'https://learningenglish.voanews.com/' },
  /** Sites the lessons were made with the help of (reference only, not public domain). */
  references: {
    links: [
      { label: 'DailyDictation', url: 'https://dailydictation.com/' },
      { label: 'VnExpress', url: 'https://vnexpress.net/' },
      { label: 'YouTube', url: 'https://www.youtube.com/' },
    ],
  },
} as const

export const mailto = (email: string = CONTACT_EMAIL) => `mailto:${email}`
