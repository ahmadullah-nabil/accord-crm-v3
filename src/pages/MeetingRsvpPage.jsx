// ─── MeetingRsvpPage ──────────────────────────────────────────────────────────
// step116 Batch 3. /meeting-rsvp?t=<token>&a=yes|maybe|no - the page behind the Yes / Maybe / No buttons in a meeting email.
// PUBLIC: no sign-in, no sidebar (it sits outside ProtectedRoute, like /accept-invite). It uses the auth card (AuthLayout).
//
// SAFE BY DESIGN: opening this page only READS (GET). The ?a= in the link only PRE-SELECTS a button. Nothing is recorded
// until the person presses "Confirm my answer", so a mail scanner or a link preview that opens the link records nothing.
// States the server can report: current / replaced / expired / cancelled / invalid (see lib/meetingRsvp.js for the words).
import React, { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AuthLayout } from '../layouts/AuthLayout.jsx'
import { AuthAlert, AuthSubmitButton } from '../components/auth/AuthShared.jsx'
import { PageSpinner } from '../components/ui/Spinner.jsx'
import { getRsvp, sendRsvp } from '../services/meetingRsvpService.js'
import { ANSWERS, ANSWER_LABEL, STATE_MESSAGE, STATE_HEADING, formatWhen, rsvpParams, firstScreen } from '../lib/meetingRsvp.js'

const CHOICE = 'min-h-12 rounded-lg border text-ds-15 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-teal-600'
const CHOICE_OFF = 'bg-white border-gray-300 text-gray-900 hover:bg-gray-50'
const CHOICE_ON = 'bg-teal-50 border-teal-600 text-teal-800'

function MeetingSummary({ view }) {
  const when = formatWhen(view.startsAt, view.endsAt, view.timezone)
  return (
    <div className="flex flex-col gap-1">
      <div className="text-ds-12.5 text-gray-500">{view.name ? `Hello ${view.name}. Meeting:` : 'Meeting:'}</div>
      <div className="text-[18px] leading-[1.3] font-bold text-gray-900 break-words">{view.title}</div>
      {when && <div className="text-ds-15 text-gray-500">{when}</div>}
    </div>
  )
}

function RsvpBody() {
  const { search } = useLocation()
  const { token, preselect } = rsvpParams(search)

  const [phase, setPhase] = useState('loading')   // loading | choose | thanks | closed | error
  const [view, setView] = useState(null)
  const [closedState, setClosedState] = useState('invalid')
  const [selected, setSelected] = useState(null)
  const [previous, setPrevious] = useState(null)
  const [answered, setAnswered] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!token) { setClosedState('invalid'); setPhase('closed'); return }
    let alive = true
    getRsvp(token)
      .then((v) => {
        if (!alive) return
        setView(v)
        const s = firstScreen(v, preselect)
        if (s.mode === 'closed') { setClosedState(s.state); setPhase('closed') }
        else if (s.mode === 'thanks') { setAnswered(s.answer); setPhase('thanks') }
        else { setSelected(s.selected); setPrevious(s.previous); setPhase('choose') }
      })
      .catch((e) => { if (alive) { setError(e.message); setPhase('error') } })
    return () => { alive = false }
  }, [token, preselect])

  const confirm = async (e) => {
    e.preventDefault()
    if (!selected || busy) return
    setBusy(true); setError('')
    try {
      const r = await sendRsvp(token, selected)
      if (r.ok) { setAnswered(r.answer || selected); setPhase('thanks'); return }
      setClosedState(r.state || 'invalid'); setPhase('closed')      // the link was replaced / expired / cancelled meanwhile
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  if (phase === 'loading') return <PageSpinner />

  if (phase === 'error') {
    return (
      <div className="flex flex-col gap-[18px]">
        <h1 className="m-0 text-2xl font-bold text-gray-900">Meeting reply</h1>
        <AuthAlert type="error" message={error} />
      </div>
    )
  }

  if (phase === 'closed') {
    return (
      <div className="flex flex-col gap-[18px]">
        <h1 className="m-0 text-2xl font-bold text-gray-900">{STATE_HEADING[closedState] ?? STATE_HEADING.invalid}</h1>
        {view?.title && closedState !== 'replaced' && <MeetingSummary view={view} />}
        <AuthAlert type={closedState === 'cancelled' ? 'info' : 'error'} message={STATE_MESSAGE[closedState] ?? STATE_MESSAGE.invalid} />
      </div>
    )
  }

  if (phase === 'thanks') {
    return (
      <div className="flex flex-col gap-[18px]">
        <h1 className="m-0 text-2xl font-bold text-gray-900">Thanks, you replied {ANSWER_LABEL[answered]}</h1>
        {view && <MeetingSummary view={view} />}
        <p className="m-0 text-ds-15 text-gray-500">Your answer has been recorded. The organizer can see it.</p>
        <button type="button" className="btn-secondary min-h-12 w-full text-ds-15"
                onClick={() => { setSelected(answered); setPrevious(answered); setPhase('choose') }}>Change my answer</button>
      </div>
    )
  }

  return (
    <form onSubmit={confirm} className="flex flex-col gap-[18px]" noValidate>
      <h1 className="m-0 text-2xl font-bold text-gray-900">Will you come?</h1>
      {view && <MeetingSummary view={view} />}
      <div role="group" aria-label="Your answer" className="grid grid-cols-3 gap-2.5">
        {ANSWERS.map((a) => (
          <button key={a} type="button" aria-pressed={selected === a} disabled={busy}
                  className={`${CHOICE} ${selected === a ? CHOICE_ON : CHOICE_OFF}`} onClick={() => { setSelected(a); setError('') }}>
            {ANSWER_LABEL[a]}
          </button>
        ))}
      </div>
      {previous && <p className="m-0 text-ds-13.5 text-gray-500">Your answer now: {ANSWER_LABEL[previous]}. Nothing changes until you confirm.</p>}
      {!previous && <p className="m-0 text-ds-13.5 text-gray-500">Nothing is recorded until you press Confirm.</p>}
      <div aria-live="polite" className="contents">{error && <AuthAlert type="error" message={error} />}</div>
      <AuthSubmitButton isLoading={busy} disabled={!selected} label="Confirm my answer" loadingLabel="Saving…" className="min-h-12" />
    </form>
  )
}

export function MeetingRsvpPage() {
  return <AuthLayout><RsvpBody /></AuthLayout>
}

export default MeetingRsvpPage
