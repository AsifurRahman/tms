import { defineStrings } from '../../i18n/strings'

/** Strings owned by setup-org (operator, counters, staff, policy). Shared words: setup-shared/strings.ts. */
export const setupOrgStrings = defineStrings({
  bn: {
    operatorTitle: 'পরিবহনের তথ্য',
    operatorDesc: 'নাম, টিকেট প্রিফিক্স, ফোন, ঠিকানা, লোগো, টিকেটের নিচের লেখা ও এসএমএস প্রেরকের নাম।',
    countersTitle: 'কাউন্টার',
    countersDesc: 'কাউন্টারের নাম, কোন স্টপে, ফোন ও চালু/বন্ধ।',
    staffTitle: 'স্টাফ ও লগইন',
    staffDesc: 'ব্যবহারকারী, মোবাইল নম্বর, ভূমিকা, কাউন্টার ও পাসওয়ার্ড রিসেট।',
    policyTitle: 'নিয়ম ও নীতি',
    policyDesc: 'টিকেট বাতিলে ফেরতের হার, আসন ধরে রাখার সময়, বিক্রি বন্ধের সময় ও ক্যাশ ঘাটতির সীমা।',
  },
  en: {
    operatorTitle: 'Operator profile',
    operatorDesc: 'Name, ticket prefix, phone, address, logo, ticket footer and SMS sender name.',
    countersTitle: 'Counters',
    countersDesc: 'Counter names, stop, phone and active.',
    staffTitle: 'Staff and logins',
    staffDesc: 'Users, mobile number, role, counter and password reset.',
    policyTitle: 'Rules and policy',
    policyDesc: 'Cancellation refund bands, seat hold time, sales close time and cash shortfall tolerance.',
  },
})
