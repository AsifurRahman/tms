import { defineStrings } from '../../i18n/strings'

/** Strings owned by setup-fleet (buses, seat layouts, trip schedule). Shared words: setup-shared/strings.ts. */
export const setupFleetStrings = defineStrings({
  bn: {
    busesTitle: 'বাস',
    busesDesc: 'বাসের রেজিস্ট্রেশন, কোচের ধরন ও আসন লেআউট।',
    layoutsTitle: 'আসন লেআউট',
    layoutsDesc: 'আসনের নকশা তৈরি করুন বা টেমপ্লেট থেকে শুরু করুন।',
    scheduleTitle: 'ট্রিপ সূচি',
    scheduleDesc: 'নিয়মিত ট্রিপ: রুট, ছাড়ার সময়, সপ্তাহের দিন ও বাস; সামনের দিনগুলোর ট্রিপ দেখুন।',
  },
  en: {
    busesTitle: 'Buses',
    busesDesc: 'Bus registration, coach type and seat layout.',
    layoutsTitle: 'Seat layouts',
    layoutsDesc: 'Design seat layouts or start from a template.',
    scheduleTitle: 'Trip schedule',
    scheduleDesc: 'Recurring trips: route, departure time, days of week and bus; preview the coming trips.',
  },
})
