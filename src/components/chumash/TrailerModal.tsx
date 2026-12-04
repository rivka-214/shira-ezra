import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { chumashContent as c } from '../../data/chumash'
import { sendLeadDetailed } from '../../lib/sendLead'

/** Remembered so a returning visitor goes straight to the trailer. */
export const UNLOCK_KEY = 'chumash-trailer-unlocked'

export function readUnlocked() {
  try {
    return window.localStorage.getItem(UNLOCK_KEY) === '1'
  } catch {
    return false
  }
}

function rememberUnlocked() {
  try {
    window.localStorage.setItem(UNLOCK_KEY, '1')
  } catch {
    // private mode: they will just be asked again next visit
  }
}

/** At least 9 digits, so a typo like "05" isn't saved as a lead. */
const PHONE_RE = /^[+\d][\d\s-]{7,}\d$/

type Props = {
  open: boolean
  unlocked: boolean
  onClose: () => void
  onUnlocked: () => void
  onBook: () => void
}

type Phase = 'form' | 'sending' | 'breaking' | 'video'

function TrailerPlayer() {
  const { youtubeId, videoSrc, poster } = c.trailer
  if (youtubeId) {
    return (
      <iframe
        className="ch-player"
        src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0&modestbranding=1`}
        title="הטריילר של חלקינו בתורתך"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
      />
    )
  }
  if (videoSrc) {
    return <video className="ch-player" src={videoSrc} poster={poster} controls autoPlay playsInline />
  }
  return (
    <div className="ch-player ch-player-soon">
      <img src={poster} alt="" />
      <p>{c.gate.comingSoon}</p>
    </div>
  )
}

function Seal({ broken }: { broken: boolean }) {
  return (
    <div className={broken ? 'ch-seal is-broken' : 'ch-seal'} aria-hidden="true">
      <span className="ch-seal-half is-right" />
      <span className="ch-seal-half is-left" />
      <svg className="ch-seal-mark" viewBox="0 0 40 40">
        <path d="M20 6 L23.5 16.5 L34 20 L23.5 23.5 L20 34 L16.5 23.5 L6 20 L16.5 16.5 Z" fill="currentColor" />
      </svg>
    </div>
  )
}

export function TrailerModal({ open, unlocked, onClose, onUnlocked, onBook }: Props) {
  const id = useId()
  const [phase, setPhase] = useState<Phase>(unlocked ? 'video' : 'form')
  const [error, setError] = useState('')
  const [mailed, setMailed] = useState(false)
  const firstField = useRef<HTMLInputElement>(null)
  const closeBtn = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    setPhase(unlocked ? 'video' : 'form')
    setError('')
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    const t = window.setTimeout(() => (unlocked ? closeBtn.current : firstField.current)?.focus(), 80)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (phase !== 'form') return
    const data = new FormData(e.currentTarget)
    const text = (k: string) => String(data.get(k) ?? '').trim()

    if (text('company')) {
      setPhase('video')
      return
    }
    const name = text('name')
    const phone = text('phone')
    if (!name || !PHONE_RE.test(phone)) {
      setError(c.gate.missing)
      return
    }
    setError('')
    setPhase('sending')
    const result = await sendLeadDetailed({
      form: 'chumash',
      intent: 'trailer',
      name,
      phone,
    })
    // The trailer opens even if saving failed: a visitor should never be punished for our error.
    setMailed(result.mailed)
    rememberUnlocked()
    onUnlocked()
    setPhase('breaking')
    window.setTimeout(() => setPhase('video'), 900)
  }

  if (!open) return null

  const showVideo = phase === 'video'

  return (
    <div className="ch-modal" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
      <button className="ch-modal-scrim" type="button" aria-label="סגירה" tabIndex={-1} onClick={onClose} />
      <div className={showVideo ? 'ch-modal-card is-video' : 'ch-modal-card'}>
        <button ref={closeBtn} className="ch-modal-x" type="button" onClick={onClose} aria-label="סגירה">
          ×
        </button>

        {showVideo ? (
          <div className="ch-modal-video">
            <h2 className="ch-visually-hidden" id={`${id}-title`}>
              הטריילר
            </h2>
            <div className="ch-player-frame">
              <TrailerPlayer />
            </div>
            <div className="ch-modal-after">
              {mailed ? <p className="ch-modal-note">{c.gate.mailed}</p> : null}
              <button className="ch-btn ch-btn-gold" type="button" onClick={onBook}>
                {c.gate.afterCta} ←
              </button>
            </div>
          </div>
        ) : (
          <form className="ch-letter" onSubmit={onSubmit} noValidate>
            <Seal broken={phase === 'breaking'} />
            <h2 className="ch-letter-title" id={`${id}-title`}>
              {c.gate.title}
            </h2>
            <p className="ch-letter-lead">{c.gate.lead}</p>

            <label className="ch-hp" aria-hidden="true">
              חברה
              <input name="company" tabIndex={-1} autoComplete="off" />
            </label>

            <div className="ch-field">
              <label htmlFor={`${id}-name`}>{c.gate.name}</label>
              <input ref={firstField} className="ch-input" id={`${id}-name`} name="name" autoComplete="name" required />
            </div>
            <div className="ch-field">
              <label htmlFor={`${id}-tel`}>{c.gate.phone}</label>
              <input className="ch-input is-ltr" id={`${id}-tel`} name="phone" type="tel" dir="ltr" autoComplete="tel" required />
            </div>

            <button className="ch-btn ch-btn-gold ch-btn-block ch-btn-lg" type="submit" disabled={phase !== 'form'}>
              <PlayIcon /> {phase === 'form' ? c.gate.submit : c.gate.sending}
            </button>
            {error ? (
              <p className="ch-msg is-err" role="alert">
                {error}
              </p>
            ) : null}
            <p className="ch-consent">{c.gate.consent}</p>
          </form>
        )}
      </div>
    </div>
  )
}

export function PlayIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18">
      <path d="M5 3.2v11.6c0 .6.7 1 1.2.7l9-5.8c.5-.3.5-1 0-1.3l-9-5.8C5.7 2.2 5 2.6 5 3.2z" fill="currentColor" />
    </svg>
  )
}
