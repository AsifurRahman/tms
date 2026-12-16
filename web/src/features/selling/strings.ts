import { defineStrings } from '../../i18n/strings'

/** Strings owned by the selling feature (example of the per-feature pattern). */
export const sellingStrings = defineStrings({
  bn: {
    tripsTitle: 'আজকের ট্রিপ',
    tripTitle: 'আসন বিক্রি',
    seatsFree: (n: string) => `${n}টি আসন খালি`,
  },
  en: {
    tripsTitle: "Today's trips",
    tripTitle: 'Sell seats',
    seatsFree: (n: string) => `${n} seats free`,
  },
})
