// Stands in for: GET   /api/v1/setup/operator                        (proposed) tenant profile
// Stands in for: PUT   /api/v1/setup/operator                        (proposed)
// Stands in for: GET   /api/v1/setup/counters                        (proposed; also replaces fake/tenant.ts fakeCounters)
// Stands in for: POST  /api/v1/setup/counters                        (proposed)
// Stands in for: PUT   /api/v1/setup/counters/{id}                   (proposed)
// Stands in for: PATCH /api/v1/setup/counters/{id} {active}          (proposed; no delete: closings and tickets reference counters)
// Stands in for: GET   /api/v1/setup/users                           (proposed)
// Stands in for: POST  /api/v1/setup/users                           (proposed) returns a one-time temporary password
// Stands in for: PUT   /api/v1/setup/users/{id}                      (proposed)
// Stands in for: PATCH /api/v1/setup/users/{id} {active}             (proposed; no delete: tickets and audit reference users)
// Stands in for: POST  /api/v1/setup/users/{id}/reset-password       (proposed) returns a one-time temporary password
// Stands in for: GET   /api/v1/setup/policy                          (proposed) cancellation_policy rows + tenant settings
// Stands in for: PUT   /api/v1/setup/policy                          (proposed)
import type { Uuid } from '../../types'
import { PHONE_RE, SetupError, delay, invalid, load, newId, notFound, update } from './storage'
import type { OperatorProfile, SetupCounter, SetupPolicy, StaffUser } from './types'

/** FAKE org setup: operator profile, counters, users (staff logins) and policy. Persisted in localStorage. */

// ---------- operator profile ----------

export async function getOperator(): Promise<OperatorProfile> {
  return delay(load('operator'))
}

export async function updateOperator(input: OperatorProfile): Promise<OperatorProfile> {
  if (!input.name.trim() || !input.nameBn.trim()) invalid('name', 'Name in Bangla and English is required', 'বাংলা ও ইংরেজি নাম দিন')
  const prefix = input.ticketPrefix.trim().toUpperCase()
  if (!/^[A-Z]{2,4}$/.test(prefix)) invalid('ticketPrefix', 'Ticket prefix: 2-4 capital letters', 'টিকেট প্রিফিক্স: ২-৪টি ইংরেজি বড় হাতের অক্ষর')
  if (input.phone && !PHONE_RE.test(input.phone)) invalid('phone', 'Phone: 11 digits starting with 01', 'মোবাইল নম্বর: ০১ দিয়ে শুরু ১১ সংখ্যা')
  const sender = input.smsSenderName.trim().toUpperCase()
  if (!/^[A-Z0-9 ]{3,11}$/.test(sender)) invalid('smsSenderName', 'SMS sender name: 3-11 letters, digits or spaces', 'এসএমএস প্রেরকের নাম: ৩-১১টি ইংরেজি অক্ষর/সংখ্যা')
  const next: OperatorProfile = { ...input, name: input.name.trim(), nameBn: input.nameBn.trim(), ticketPrefix: prefix, smsSenderName: sender }
  update('operator', () => next)
  return delay(next)
}

// ---------- counters ----------

export type CounterInput = Omit<SetupCounter, 'id'>

function validateCounter(c: CounterInput, others: SetupCounter[]): void {
  if (!c.name.trim() || !c.nameBn.trim()) invalid('name', 'Name in Bangla and English is required', 'বাংলা ও ইংরেজি নাম দিন')
  if (others.some((o) => o.name.trim().toLowerCase() === c.name.trim().toLowerCase()))
    throw new SetupError('DUPLICATE', 'A counter with this name exists', 'এই নামে কাউন্টার আগেই আছে', 'name')
  if (!c.stopName.trim()) invalid('stopName', 'Choose the stop the counter is at', 'কাউন্টারটি কোন স্টপে তা বাছুন')
  if (c.phone && !PHONE_RE.test(c.phone)) invalid('phone', 'Phone: 11 digits starting with 01', 'মোবাইল নম্বর: ০১ দিয়ে শুরু ১১ সংখ্যা')
}

export async function listCounters(): Promise<SetupCounter[]> {
  return delay(load('counters'))
}

export async function createCounter(input: CounterInput): Promise<SetupCounter> {
  validateCounter(input, load('counters'))
  const created: SetupCounter = { ...input, id: newId(), name: input.name.trim(), nameBn: input.nameBn.trim() }
  update('counters', (all) => [...all, created])
  return delay(created)
}

export async function updateCounter(id: Uuid, input: CounterInput): Promise<SetupCounter> {
  const all = load('counters')
  if (!all.some((c) => c.id === id)) notFound('Counter', 'কাউন্টার')
  validateCounter(input, all.filter((c) => c.id !== id))
  const updated: SetupCounter = { ...input, id, name: input.name.trim(), nameBn: input.nameBn.trim() }
  update('counters', (cs) => cs.map((c) => (c.id === id ? updated : c)))
  return delay(updated)
}

/** Deactivating a counter does not touch its users (the UI should warn if active countermen are assigned). */
export async function setCounterActive(id: Uuid, active: boolean): Promise<SetupCounter> {
  const c = load('counters').find((x) => x.id === id)
  if (!c) notFound('Counter', 'কাউন্টার')
  const updated = { ...c, active }
  update('counters', (all) => all.map((x) => (x.id === id ? updated : x)))
  return delay(updated)
}

// ---------- users (staff logins) ----------

export type UserInput = Omit<StaffUser, 'id' | 'passwordResetAt'>

/** Result of creating a user or resetting a password: the temporary password is shown to the owner once. */
export interface UserWithPassword {
  user: StaffUser
  tempPassword: string
}

function tempPassword(): string {
  return String(Math.floor(100000 + Math.random() * 900000))
}

function validateUser(u: UserInput, others: StaffUser[]): void {
  if (!u.name.trim()) invalid('name', 'Name is required', 'নাম দিন')
  if (!PHONE_RE.test(u.phone)) invalid('phone', 'Phone: 11 digits starting with 01', 'মোবাইল নম্বর: ০১ দিয়ে শুরু ১১ সংখ্যা')
  if (others.some((o) => o.phone === u.phone))
    throw new SetupError('DUPLICATE', 'This phone number already has a login', 'এই মোবাইল নম্বরে আগেই লগইন আছে', 'phone')
  if (u.role === 'COUNTERMAN') {
    if (!u.counterId) invalid('counterId', 'A counterman needs a counter', 'কাউন্টারম্যানের জন্য কাউন্টার বাছুন')
    if (!load('counters').some((c) => c.id === u.counterId)) invalid('counterId', 'Unknown counter', 'কাউন্টার পাওয়া যায়নি')
  }
}

function requireAnotherActiveOwner(id: Uuid, users: StaffUser[]): void {
  if (!users.some((u) => u.id !== id && u.role === 'OWNER' && u.active))
    invalid('role', 'There must always be at least one active owner', 'অন্তত একজন সক্রিয় মালিক থাকতেই হবে')
}

export async function listUsers(): Promise<StaffUser[]> {
  return delay(load('users'))
}

export async function createUser(input: UserInput): Promise<UserWithPassword> {
  validateUser(input, load('users'))
  const user: StaffUser = {
    ...input,
    id: newId(),
    name: input.name.trim(),
    counterId: input.role === 'COUNTERMAN' ? input.counterId : null,
    passwordResetAt: null,
  }
  update('users', (all) => [...all, user])
  return delay({ user, tempPassword: tempPassword() })
}

export async function updateUser(id: Uuid, input: UserInput): Promise<StaffUser> {
  const all = load('users')
  const current = all.find((u) => u.id === id)
  if (!current) notFound('User', 'ব্যবহারকারী')
  validateUser(input, all.filter((u) => u.id !== id))
  if (current.role === 'OWNER' && current.active && (input.role !== 'OWNER' || !input.active)) requireAnotherActiveOwner(id, all)
  const updated: StaffUser = {
    ...current,
    ...input,
    name: input.name.trim(),
    counterId: input.role === 'COUNTERMAN' ? input.counterId : null,
  }
  update('users', (us) => us.map((u) => (u.id === id ? updated : u)))
  return delay(updated)
}

export async function setUserActive(id: Uuid, active: boolean): Promise<StaffUser> {
  const all = load('users')
  const u = all.find((x) => x.id === id)
  if (!u) notFound('User', 'ব্যবহারকারী')
  if (!active && u.role === 'OWNER') requireAnotherActiveOwner(id, all)
  const updated = { ...u, active }
  update('users', (us) => us.map((x) => (x.id === id ? updated : x)))
  return delay(updated)
}

/** Fake: the real login password (demo1234) does NOT change; only the reset time is stored. */
export async function resetUserPassword(id: Uuid): Promise<UserWithPassword> {
  const u = load('users').find((x) => x.id === id)
  if (!u) notFound('User', 'ব্যবহারকারী')
  const updated = { ...u, passwordResetAt: new Date().toISOString() }
  update('users', (us) => us.map((x) => (x.id === id ? updated : x)))
  return delay({ user: updated, tempPassword: tempPassword() })
}

// ---------- policy ----------

export async function getPolicy(): Promise<SetupPolicy> {
  return delay(load('policy'))
}

/**
 * Bands are sorted (largest minMinutesBefore first) and must tile 0..infinity without gaps:
 * first band open-ended (max null), each band's max = the previous band's min, last band starts at 0.
 * Refund % may not rise closer to departure.
 */
export async function updatePolicy(input: SetupPolicy): Promise<SetupPolicy> {
  const bands = [...input.refundBands].sort((a, b) => b.minMinutesBefore - a.minMinutesBefore)
  if (bands.length === 0) invalid('refundBands', 'Add at least one refund band', 'অন্তত একটি ফেরতের ধাপ দিন')
  bands.forEach((b, i) => {
    const f = `refundBands.${i}`
    if (!Number.isInteger(b.refundPercent) || b.refundPercent < 0 || b.refundPercent > 100)
      invalid(f, 'Refund % must be 0-100', 'ফেরতের হার ০-১০০% হতে হবে')
    if (!Number.isInteger(b.minMinutesBefore) || b.minMinutesBefore < 0) invalid(f, 'Hours must be 0 or more', 'ঘণ্টা ০ বা বেশি হতে হবে')
    const expectedMax = i === 0 ? null : bands[i - 1].minMinutesBefore
    if (b.maxMinutesBefore !== expectedMax) invalid(f, 'Bands must follow each other without gaps', 'ধাপগুলোর মাঝে ফাঁক বা মিল থাকা চলবে না')
    if (i > 0 && b.minMinutesBefore === bands[i - 1].minMinutesBefore) invalid(f, 'Two bands start at the same time', 'দুটি ধাপ একই সময়ে শুরু')
    if (i > 0 && b.refundPercent > bands[i - 1].refundPercent)
      invalid(f, 'Refund cannot grow closer to departure', 'যাত্রার কাছাকাছি সময়ে ফেরতের হার বাড়তে পারে না')
  })
  if (bands[bands.length - 1].minMinutesBefore !== 0) invalid('refundBands', 'The last band must start at 0 hours', 'শেষ ধাপ ০ ঘণ্টা থেকে শুরু হতে হবে')
  if (!Number.isInteger(input.holdMinutes) || input.holdMinutes < 1 || input.holdMinutes > 60)
    invalid('holdMinutes', 'Seat hold: 1-60 minutes', 'আসন ধরে রাখা: ১-৬০ মিনিট')
  if (!Number.isInteger(input.salesCloseMinutesBefore) || input.salesCloseMinutesBefore < 0 || input.salesCloseMinutesBefore > 240)
    invalid('salesCloseMinutesBefore', 'Sales close: 0-240 minutes', 'বিক্রি বন্ধ: ০-২৪০ মিনিট')
  if (!Number.isInteger(input.cashShortfallTolerancePoisha) || input.cashShortfallTolerancePoisha < 0)
    invalid('cashShortfallTolerancePoisha', 'Tolerance must be 0 or more', 'সহনসীমা ০ বা বেশি হতে হবে')
  if (!Number.isInteger(input.quotaCutoffMinutes) || input.quotaCutoffMinutes < 0)
    invalid('quotaCutoffMinutes', 'Quota release must be 0 or more minutes', 'কোটা ছাড়ার সময় ০ বা বেশি মিনিট')
  if (!Number.isInteger(input.refundApprovalLimitPoisha) || input.refundApprovalLimitPoisha < 0)
    invalid('refundApprovalLimitPoisha', 'Approval limit must be 0 or more', 'অনুমোদনের সীমা ০ বা বেশি হতে হবে')
  const next: SetupPolicy = { ...input, refundBands: bands }
  update('policy', () => next)
  return delay(next)
}
