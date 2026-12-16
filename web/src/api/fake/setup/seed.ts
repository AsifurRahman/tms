// Stands in for: the demo tenant as created by backend demo/DemoSeeder.java (seedDemoTenant) + V1/V2/V3/V7 column defaults.
import type {
  CrewMember,
  FarePeriod,
  LayoutSeat,
  OperatorProfile,
  SeatLayout,
  SetupBus,
  SetupCounter,
  SetupFare,
  SetupPolicy,
  SetupRoute,
  SetupStop,
  StaffUser,
  TripCrewOverride,
  TripSchedule,
} from './types'

/**
 * Seed of the FAKE setup store: exactly the "Demo Paribahan" tenant of DemoSeeder.java.
 * Ids are DemoSeeder's deterministic UUID.nameUUIDFromBytes(tenant + "/" + key), so they match the real API's ids.
 * Fields the backend does not have yet ("NEW" in types.ts) get plausible demo values.
 */

export const DEMO_IDS = {
  tenant: '00000000-0000-0000-0000-00000000d001',
  counterDhaka: 'efdd5dd7-2ae6-3b3f-a717-1654f2eef55c',
  counterCumilla: '9573efe2-d335-31db-a70c-102ae8fad809',
  route: 'deb2394e-0c77-3fdf-8a3f-3e1c22b78fa4',
  layout: '22d17240-9fc8-3745-8ce7-b12cc2e68684',
  bus1: '788e290c-b64b-3b3d-8449-93d67df288dd',
  bus2: 'bb8aac8a-9c67-3e12-89a2-9e5afdc5c15b',
  userOwner: 'af7504b3-1b18-3425-a465-8c22c9cdcce3',
  userManager: 'd80d2855-1ba1-335d-8756-8c969ce641c3',
  userCountermanDhaka: '9b5b012c-23f1-35d9-b1f4-2c6f27a7a998',
  userCountermanCumilla: '310c99f2-63e5-3c79-9ce7-12fe2ad44bd9',
  userSupervisor: 'dfbf9129-3e21-3c15-b8db-f23953b32a6c',
  // NEW entities (no backend table yet): fixed ids so demo links stay stable
  stopDhaka: '5709d000-0000-4000-8000-000000000001',
  stopCumilla: '5709d000-0000-4000-8000-000000000002',
  stopFeni: '5709d000-0000-4000-8000-000000000003',
  stopChattogram: '5709d000-0000-4000-8000-000000000004',
  stopCoxsBazar: '5709d000-0000-4000-8000-000000000005',
  driver1: 'c4e30000-0000-4000-8000-000000000001',
  driver2: 'c4e30000-0000-4000-8000-000000000002',
  driver3: 'c4e30000-0000-4000-8000-000000000003',
  supervisor1: 'c4e30000-0000-4000-8000-000000000101',
  supervisor2: 'c4e30000-0000-4000-8000-000000000102',
  periodEid: 'f4e10000-0000-4000-8000-000000000001',
  routeReturn: 'deb2394e-0000-4000-8000-0000000000b2',
} as const

/** Full grid like DemoSeeder.insertLayout: rows A.., cols 1..cols ("A1".."J4"). */
export function generateSeats(rows: number, cols: number): LayoutSeat[] {
  const seats: LayoutSeat[] = []
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) seats.push({ seatNo: `${String.fromCharCode(64 + r)}${c}`, row: r, col: c, deck: 1, kind: 'SEAT' })
  }
  return seats
}

const operator: OperatorProfile = {
  name: 'Demo Paribahan',
  nameBn: 'ডেমো পরিবহন',
  ticketPrefix: 'DP',
  phone: '01700000001',
  address: 'Sayedabad Bus Terminal, Dhaka',
  addressBn: 'সায়েদাবাদ বাস টার্মিনাল, ঢাকা',
  logoDataUrl: null,
  ticketFooter: 'Please arrive 15 minutes before departure. Thank you for travelling with us.',
  ticketFooterBn: 'যাত্রার ১৫ মিনিট আগে কাউন্টারে আসুন। আমাদের সাথে ভ্রমণের জন্য ধন্যবাদ।',
  smsSenderName: 'DEMO PARIBA',
}

const counters: SetupCounter[] = [
  {
    id: DEMO_IDS.counterDhaka,
    name: 'Dhaka (Sayedabad)',
    nameBn: 'ঢাকা (সায়েদাবাদ)',
    stopName: 'Dhaka',
    phone: '01700000003',
    active: true,
  },
  { id: DEMO_IDS.counterCumilla, name: 'Cumilla', nameBn: 'কুমিল্লা', stopName: 'Cumilla', phone: '01700000004', active: true },
]

const users: StaffUser[] = [
  { id: DEMO_IDS.userOwner, name: 'Demo Owner', phone: '01700000001', role: 'OWNER', counterId: null, active: true, passwordResetAt: null },
  { id: DEMO_IDS.userManager, name: 'Demo Manager', phone: '01700000002', role: 'MANAGER', counterId: null, active: true, passwordResetAt: null },
  {
    id: DEMO_IDS.userCountermanDhaka,
    name: 'Dhaka Counterman',
    phone: '01700000003',
    role: 'COUNTERMAN',
    counterId: DEMO_IDS.counterDhaka,
    active: true,
    passwordResetAt: null,
  },
  {
    id: DEMO_IDS.userCountermanCumilla,
    name: 'Cumilla Counterman',
    phone: '01700000004',
    role: 'COUNTERMAN',
    counterId: DEMO_IDS.counterCumilla,
    active: true,
    passwordResetAt: null,
  },
  { id: DEMO_IDS.userSupervisor, name: 'Demo Supervisor', phone: '01700000005', role: 'SUPERVISOR', counterId: null, active: true, passwordResetAt: null },
]

const policy: SetupPolicy = {
  // DemoSeeder.insertPolicyBands: 24h or more 90%, 2h to 24h 50%, under 2h nothing
  refundBands: [
    { minMinutesBefore: 1440, maxMinutesBefore: null, refundPercent: 90 },
    { minMinutesBefore: 120, maxMinutesBefore: 1440, refundPercent: 50 },
    { minMinutesBefore: 0, maxMinutesBefore: 120, refundPercent: 0 },
  ],
  holdMinutes: 5, // tenant.hold_minutes default (V1)
  salesCloseMinutesBefore: 0, // SeatService.requireSalesOpen: open until the bus leaves the boarding stop
  cashShortfallTolerancePoisha: 0, // no tolerance in the backend today
  quotaCutoffMinutes: 120, // tenant.quota_cutoff_minutes default (V1)
  refundApprovalLimitPoisha: 100000, // tenant.refund_approval_limit_poisha default (V1): 1000 taka
}

const stops: SetupStop[] = [
  { id: DEMO_IDS.stopDhaka, name: 'Dhaka', nameBn: 'ঢাকা', active: true },
  { id: DEMO_IDS.stopCumilla, name: 'Cumilla', nameBn: 'কুমিল্লা', active: true },
  { id: DEMO_IDS.stopFeni, name: 'Feni', nameBn: 'ফেনী', active: true },
  { id: DEMO_IDS.stopChattogram, name: 'Chattogram', nameBn: 'চট্টগ্রাম', active: true },
  { id: DEMO_IDS.stopCoxsBazar, name: "Cox's Bazar", nameBn: 'কক্সবাজার', active: true },
]

const crew: CrewMember[] = [
  { id: DEMO_IDS.driver1, name: 'Abdul Karim', nameBn: 'আব্দুল করিম', role: 'DRIVER', phone: '01811000001', licenseNo: 'DK-0123456', active: true },
  { id: DEMO_IDS.driver2, name: 'Rafiqul Islam', nameBn: 'রফিকুল ইসলাম', role: 'DRIVER', phone: '01811000002', licenseNo: 'DK-0234567', active: true },
  { id: DEMO_IDS.driver3, name: 'Jamal Uddin', nameBn: 'জামাল উদ্দিন', role: 'DRIVER', phone: '01811000003', licenseNo: 'CT-0345678', active: true },
  { id: DEMO_IDS.supervisor1, name: 'Shahin Alam', nameBn: 'শাহীন আলম', role: 'SUPERVISOR', phone: '01811000101', licenseNo: null, active: true },
  { id: DEMO_IDS.supervisor2, name: 'Nasir Ahmed', nameBn: 'নাসির আহমেদ', role: 'SUPERVISOR', phone: '01811000102', licenseNo: null, active: true },
]

const routes: SetupRoute[] = [
  {
    id: DEMO_IDS.route,
    name: 'Dhaka - Chattogram',
    nameBn: 'ঢাকা - চট্টগ্রাম',
    active: true,
    stops: [
      { seq: 1, stopId: DEMO_IDS.stopDhaka, name: 'Dhaka', nameBn: 'ঢাকা', minutesFromOrigin: 0 },
      { seq: 2, stopId: DEMO_IDS.stopCumilla, name: 'Cumilla', nameBn: 'কুমিল্লা', minutesFromOrigin: 120 },
      { seq: 3, stopId: DEMO_IDS.stopFeni, name: 'Feni', nameBn: 'ফেনী', minutesFromOrigin: 210 },
      { seq: 4, stopId: DEMO_IDS.stopChattogram, name: 'Chattogram', nameBn: 'চট্টগ্রাম', minutesFromOrigin: 330 },
    ],
  },
  {
    // NEW (decision 9): the return route, so buses can come back (no backend trips for it yet)
    id: DEMO_IDS.routeReturn,
    name: 'Chattogram - Dhaka',
    nameBn: 'চট্টগ্রাম - ঢাকা',
    active: true,
    returnOfRouteId: DEMO_IDS.route,
    stops: [
      { seq: 1, stopId: DEMO_IDS.stopChattogram, name: 'Chattogram', nameBn: 'চট্টগ্রাম', minutesFromOrigin: 0 },
      { seq: 2, stopId: DEMO_IDS.stopFeni, name: 'Feni', nameBn: 'ফেনী', minutesFromOrigin: 120 },
      { seq: 3, stopId: DEMO_IDS.stopCumilla, name: 'Cumilla', nameBn: 'কুমিল্লা', minutesFromOrigin: 210 },
      { seq: 4, stopId: DEMO_IDS.stopDhaka, name: 'Dhaka', nameBn: 'ঢাকা', minutesFromOrigin: 330 },
    ],
  },
]

const fares: SetupFare[] = (
  [
    [1, 2, 350],
    [1, 3, 450],
    [1, 4, 600],
    [2, 3, 200],
    [2, 4, 400],
    [3, 4, 250],
  ] as const
).map(([fromSeq, toSeq, taka]): SetupFare => ({ routeId: DEMO_IDS.route, busType: 'NON_AC', periodId: null, fromSeq, toSeq, amountPoisha: taka * 100 }))

/** Return route fares: the same price per segment, mirrored (Chattogram 1 .. Dhaka 4). */
const returnFares: SetupFare[] = fares.map((f) => ({ ...f, routeId: DEMO_IDS.routeReturn, fromSeq: 5 - f.toSeq, toSeq: 5 - f.fromSeq }))

/** Demo special-fare period (owner decision 5). */
const farePeriods: FarePeriod[] = [
  { id: DEMO_IDS.periodEid, name: 'Eid-ul-Adha 2027', nameBn: 'ঈদুল আজহা ২০২৭', from: '2027-05-12', to: '2027-05-20', active: true },
]

/** Eid fares for the long segments (about +30%); the other segments keep the normal fare. */
const eidFares: SetupFare[] = (
  [
    [1, 3, 590],
    [1, 4, 780],
    [2, 4, 520],
  ] as const
).map(([fromSeq, toSeq, taka]): SetupFare => ({
  routeId: DEMO_IDS.route,
  busType: 'NON_AC',
  periodId: DEMO_IDS.periodEid,
  fromSeq,
  toSeq,
  amountPoisha: taka * 100,
}))

const layouts: SeatLayout[] = [
  { id: DEMO_IDS.layout, name: '2+2 Non-AC 40', rows: 10, cols: 4, aisleAfterCol: 2, decks: 1, seats: generateSeats(10, 4) },
]

const buses: SetupBus[] = [
  { id: DEMO_IDS.bus1, registrationNo: 'DHAKA METRO-BA 11-0001', busType: 'NON_AC', layoutId: DEMO_IDS.layout, name: 'Bus 1', active: true },
  { id: DEMO_IDS.bus2, registrationNo: 'DHAKA METRO-BA 11-0002', busType: 'NON_AC', layoutId: DEMO_IDS.layout, name: 'Bus 2', active: true },
]

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7] as TripSchedule['daysOfWeek']

/** DemoSeeder creates tomorrow's 07:00 / 14:00 / 22:00 trips alternating bus 1 / bus 2; shown here as daily schedules. */
const schedules: TripSchedule[] = [
  { id: '5e7d0000-0000-4000-8000-000000000701', routeId: DEMO_IDS.route, departureTime: '07:00', daysOfWeek: ALL_DAYS, busId: DEMO_IDS.bus1, active: true, coachType: 'NON_AC', defaultDriverId: DEMO_IDS.driver1, defaultSupervisorId: DEMO_IDS.supervisor1 },
  { id: '5e7d0000-0000-4000-8000-000000001401', routeId: DEMO_IDS.route, departureTime: '14:00', daysOfWeek: ALL_DAYS, busId: DEMO_IDS.bus2, active: true, coachType: 'NON_AC', defaultDriverId: DEMO_IDS.driver2, defaultSupervisorId: DEMO_IDS.supervisor2 },
  { id: '5e7d0000-0000-4000-8000-000000002201', routeId: DEMO_IDS.route, departureTime: '22:00', daysOfWeek: ALL_DAYS, busId: DEMO_IDS.bus1, active: true, coachType: 'NON_AC', defaultDriverId: DEMO_IDS.driver3, defaultSupervisorId: DEMO_IDS.supervisor1 },
  // Return trips (decision 2): Bus 1 comes back the same afternoon, Bus 2 the next morning. Bus 1 still cannot make the
  // 22:00 departure AND the next 07:00 from Dhaka, so the preview shows that one real warning each day.
  { id: '5e7d0000-0000-4000-8000-000000011301', routeId: DEMO_IDS.routeReturn, departureTime: '13:30', daysOfWeek: ALL_DAYS, busId: DEMO_IDS.bus1, active: true, coachType: 'NON_AC', defaultDriverId: DEMO_IDS.driver1, defaultSupervisorId: DEMO_IDS.supervisor1 },
  { id: '5e7d0000-0000-4000-8000-000000010601', routeId: DEMO_IDS.routeReturn, departureTime: '06:00', daysOfWeek: ALL_DAYS, busId: DEMO_IDS.bus2, active: true, coachType: 'NON_AC', defaultDriverId: DEMO_IDS.driver2, defaultSupervisorId: DEMO_IDS.supervisor2 },
]

const tripCrew: TripCrewOverride[] = []

/** One entry per localStorage key (see storage.ts). */
export const SEED = {
  operator,
  counters,
  users,
  crew,
  policy,
  stops,
  routes,
  fares: [...fares, ...returnFares, ...eidFares],
  farePeriods,
  layouts,
  buses,
  schedules,
  tripCrew,
}
