import { useId, useState, type FormEvent } from 'react'
import { chumashContent as c } from '../../data/chumash'
import { sendLead } from '../../lib/sendLead'

type Status = 'idle' | 'sending' | 'success' | 'missing' | 'send-error'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type Props = {
  /** Package picked on the page's package cards ('' = not decided). */
  plan: string
  onPlanChange: (plan: string) => void
}

/** "Book a date" form at the bottom of the chumash page; mails the lead to Shira. */
export function QuoteForm({ plan, onPlanChange }: Props) {
  const id = useId()
  const [status, setStatus] = useState<Status>('idle')

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (status === 'sending') return
    const form = e.currentTarget
    const data = new FormData(form)
    const text = (k: string) => String(data.get(k) ?? '').trim()

    if (text('company')) {
      setStatus('success')
      return
    }
    const name = text('name')
    const institution = text('institution')
    const phone = text('phone')
    const email = text('email')
    if (!name || !phone || !EMAIL_RE.test(email)) {
      setStatus('missing')
      return
    }
    setStatus('sending')
    const ok = await sendLead({
      form: 'chumash',
      intent: 'quote',
      name,
      institution,
      phone,
      email,
      role: text('role'),
      plan: plan || c.packages.formUndecided,
      message: text('message'),
    })
    if (!ok) {
      setStatus('send-error')
      return
    }
    setStatus('success')
    form.reset()
  }

  if (status === 'success') {
    return (
      <div className="ch-form-card ch-form-done" role="status">
        <div className="ch-done-star" aria-hidden="true">
          ✦
        </div>
        <p>{c.form.success}</p>
      </div>
    )
  }

  return (
    <form className="ch-form-card" onSubmit={onSubmit} noValidate>
      <label className="ch-hp" aria-hidden="true">
        חברה
        <input name="company" tabIndex={-1} autoComplete="off" />
      </label>
      <div className="ch-field">
        <label htmlFor={`${id}-name`}>{c.gate.name}</label>
        <input className="ch-input" id={`${id}-name`} name="name" autoComplete="name" required />
      </div>
      <div className="ch-row">
        <div className="ch-field">
          <label htmlFor={`${id}-tel`}>{c.gate.phone}</label>
          <input className="ch-input is-ltr" id={`${id}-tel`} name="phone" type="tel" dir="ltr" autoComplete="tel" required />
        </div>
        <div className="ch-field">
          <label htmlFor={`${id}-mail`}>{c.gate.email}</label>
          <input className="ch-input is-ltr" id={`${id}-mail`} name="email" type="email" dir="ltr" autoComplete="email" required />
        </div>
      </div>
      <div className="ch-row">
        <div className="ch-field">
          <label htmlFor={`${id}-inst`}>
            {c.gate.institution} <span className="ch-optional">{c.gate.optional}</span>
          </label>
          <input className="ch-input" id={`${id}-inst`} name="institution" autoComplete="organization" />
        </div>
        <div className="ch-field">
          <label htmlFor={`${id}-role`}>
            {c.gate.role} <span className="ch-optional">{c.gate.optional}</span>
          </label>
          <select className="ch-input" id={`${id}-role`} name="role" defaultValue="">
            <option value="">בחירה…</option>
            {c.gate.roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="ch-field">
        <label htmlFor={`${id}-plan`}>
          {c.packages.formLabel} <span className="ch-optional">{c.gate.optional}</span>
        </label>
        <select
          className={plan ? 'ch-input is-chosen' : 'ch-input'}
          id={`${id}-plan`}
          value={plan}
          onChange={(e) => onPlanChange(e.currentTarget.value)}
        >
          <option value="">{c.packages.formUndecided}</option>
          {c.packages.plans.map((p) => (
            <option key={p.id} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div className="ch-field">
        <label htmlFor={`${id}-msg`}>
          {c.form.message} <span className="ch-optional">{c.gate.optional}</span>
        </label>
        <textarea className="ch-input" id={`${id}-msg`} name="message" rows={3} />
      </div>
      <button className="ch-btn ch-btn-gold ch-btn-block ch-btn-lg" type="submit" disabled={status === 'sending'}>
        {status === 'sending' ? c.form.sending : `${c.form.submit} ←`}
      </button>
      {status === 'missing' ? (
        <p className="ch-msg is-err" role="alert">
          {c.form.missing}
        </p>
      ) : null}
      {status === 'send-error' ? (
        <p className="ch-msg is-err" role="alert">
          {c.form.sendError}
        </p>
      ) : null}
      <p className="ch-consent">{c.gate.consent}</p>
    </form>
  )
}
