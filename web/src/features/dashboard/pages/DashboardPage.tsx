import { useCallback, useMemo, useState } from 'react'
import { fakeSentSms } from '../../../api/fake/dashboard'
import { todayDhaka } from '../../../api/format'
import { useSessionInfo } from '../../../auth/AuthProvider'
import { ErrorText } from '../../../components/ErrorText'
import { common } from '../../../i18n/common'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { CashSection, CounterSalesSection, SmsSection, TotalsSection, TripsSection } from '../components/sections'
import { TripDrawer } from '../components/TripDrawer'
import { useSecondsSince } from '../components/ui'
import { dashboardStrings } from '../strings'
import { useDashboardData } from '../useDashboardData'

/** /dashboard : owner/manager dashboard (phone-first, polls every 5s). */
export function DashboardPage() {
  const s = useStrings(dashboardStrings)
  const c = useStrings(common)
  const f = useFormat()
  const info = useSessionInfo()
  const [day, setDay] = useState<'today' | 'yesterday'>('today')
  const isToday = day === 'today'
  const date = useMemo(() => todayDhaka(isToday ? new Date() : new Date(Date.now() - 86_400_000)), [isToday])
  const data = useDashboardData(info.user.tenantId, date, isToday)
  const [openTripId, setOpenTripId] = useState<string | null>(null)
  const closeDrawer = useCallback(() => setOpenTripId(null), [])
  const openTrip = data.trips.find((t) => t.id === openTripId)

  const sms = fakeSentSms(info.user.tenantId, info.operatorName, data.loadedSheets, data.detailById)

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-4 sm:px-5 sm:py-6">
      {/* header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{isToday ? s.title : s.titleYesterday}</h1>
          <div className="mt-0.5 text-sm text-slate-500">{f.date(new Date(`${date}T12:00:00+06:00`))}</div>
        </div>
        <div className="flex items-center gap-3">
          {isToday && <LiveIndicator updatedAt={data.updatedAt} fetching={data.fetching} error={!!data.error} />}
          <div className="flex rounded-full bg-white p-1 text-sm shadow-sm ring-1 ring-slate-200">
            {(['today', 'yesterday'] as const).map((d) => (
              <button
                key={d}
                onClick={() => {
                  setDay(d)
                  setOpenTripId(null)
                }}
                className={`rounded-full px-3 py-1 ${day === d ? 'bg-emerald-700 font-semibold text-white' : 'text-slate-600 hover:bg-slate-50'}`}
              >
                {d === 'today' ? s.today : s.yesterday}
              </button>
            ))}
          </div>
        </div>
      </div>

      {data.error ? <ErrorText error={data.error} /> : null}
      {data.loading ? (
        <p className="py-10 text-center text-slate-500">{c.loading}</p>
      ) : (
        <>
          <TotalsSection data={data} isToday={isToday} />
          <div className="grid gap-4 lg:grid-cols-5">
            <div className="space-y-4 lg:col-span-3">
              <TripsSection data={data} isToday={isToday} onOpen={setOpenTripId} />
              <CounterSalesSection data={data} />
            </div>
            <div className="space-y-4 lg:col-span-2">
              <CashSection data={data} isToday={isToday} />
              <SmsSection sms={sms} />
            </div>
          </div>
        </>
      )}

      {openTrip && (
        <TripDrawer
          trip={openTrip}
          sheet={data.sheetById[openTrip.id]}
          detail={data.detailById[openTrip.id]}
          onClose={closeDrawer}
        />
      )}
    </div>
  )
}

function LiveIndicator({ updatedAt, fetching, error }: { updatedAt: number; fetching: boolean; error: boolean }) {
  const s = useStrings(dashboardStrings)
  const f = useFormat()
  const secs = useSecondsSince(updatedAt)
  const stale = error || secs > 20
  return (
    <div className="flex items-center gap-2 text-xs text-slate-500" aria-live="polite">
      <span className="relative flex h-2.5 w-2.5">
        {!stale && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${stale ? 'bg-slate-400' : 'bg-emerald-500'}`} />
      </span>
      <span className={`font-semibold ${stale ? 'text-slate-500' : 'text-emerald-700'}`}>{stale ? s.paused : s.live}</span>
      <span className="tabular-nums">
        {fetching && secs < 1 ? s.updating : secs < 2 ? s.updatedJustNow : s.updatedAgo(f.num(secs))}
      </span>
    </div>
  )
}
