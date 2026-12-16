import { defineStrings } from '../../../i18n/strings'

/** Extra strings of the /setup overview added with the owner decisions (stops, crew, fare periods, view-only). */
export const overviewStrings = defineStrings({
  bn: {
    secCrew: 'চালক ও সুপারভাইজার',
    secCrewDesc: 'বাসের সাথে যাওয়া ক্রু; শিডিউলে ডিফল্ট, যাত্রী তালিকায় নাম',
    countCrew: (n: string) => `${n} জন ক্রু`,
    countStops: (n: string) => `${n}টি স্টপ`,
    countPeriods: (n: string) => `${n}টি বিশেষ ভাড়া-সময়`,
  },
  en: {
    secCrew: 'Drivers and supervisors',
    secCrewDesc: 'Crew who ride the bus; schedule defaults, names on the departure sheet',
    countCrew: (n: string) => `${n} crew`,
    countStops: (n: string) => `${n} stop(s)`,
    countPeriods: (n: string) => `${n} fare period(s)`,
  },
})
