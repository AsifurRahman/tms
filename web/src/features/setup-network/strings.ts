import { defineStrings } from '../../i18n/strings'

/** Strings owned by setup-network (routes, stops, fares). Shared words: setup-shared/strings.ts. */
export const setupNetworkStrings = defineStrings({
  bn: {
    routesTitle: 'রুট ও স্টপ',
    routesDesc: 'রুট, স্টপের ক্রম ও প্রথম স্টপ থেকে প্রতিটি স্টপে পৌঁছানোর সময় (মিনিট)।',
    faresTitle: 'ভাড়ার তালিকা',
    faresDesc: 'প্রতিটি রুট ও কোচের ধরন অনুযায়ী স্টপ থেকে স্টপ ভাড়া (টাকা)।',
  },
  en: {
    routesTitle: 'Routes and stops',
    routesDesc: 'Routes, stop order and minutes from the first stop to each stop.',
    faresTitle: 'Fare matrix',
    faresDesc: 'Stop-to-stop fares (taka) per route and coach type.',
  },
})
