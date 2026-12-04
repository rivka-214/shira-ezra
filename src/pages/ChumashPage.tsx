import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { FadeUp } from '../components/motion/FadeUp'
import { QuoteForm } from '../components/chumash/QuoteForm'
import { PlayIcon, readUnlocked, TrailerModal } from '../components/chumash/TrailerModal'
import '../components/chumash/chumash.css'
import { chumashContent as c } from '../data/chumash'
import { site } from '../data/site'
import { prefersReducedMotion } from '../motion/useReducedMotion'
import { useScrollProgress } from '../motion/useScrollProgress'

const FORM_ID = 'book'

/** Golden sparkles that run after the mouse (desktop pointers only, off for reduced motion). */
function GoldTrail() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const layer = ref.current
    if (!layer) return
    if (!window.matchMedia('(pointer: fine)').matches || prefersReducedMotion()) return
    let last = 0
    const onMove = (e: PointerEvent) => {
      const now = performance.now()
      if (now - last < 28) return
      last = now
      const spark = document.createElement('span')
      const size = 4 + Math.random() * 7
      spark.className = Math.random() < 0.35 ? 'ch-spark is-star' : 'ch-spark'
      spark.style.width = `${size * (spark.className.includes('star') ? 2 : 1)}px`
      spark.style.height = spark.style.width
      spark.style.setProperty('--x', `${e.clientX - size / 2}px`)
      spark.style.setProperty('--y', `${e.clientY - size / 2}px`)
      spark.style.setProperty('--dx', `${(Math.random() - 0.5) * 40}px`)
      spark.style.setProperty('--dy', `${12 + Math.random() * 30}px`)
      spark.addEventListener('animationend', () => spark.remove())
      layer.appendChild(spark)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => window.removeEventListener('pointermove', onMove)
  }, [])
  return <div className="ch-trail" ref={ref} aria-hidden="true" />
}

/** Gold dust drifting up like sparks from a candle; fixed positions so renders stay stable. */
const DUST = Array.from({ length: 28 }, (_, i) => ({
  left: `${(i * 37) % 100}%`,
  delay: `-${((i * 0.73) % 9).toFixed(2)}s`,
  duration: `${9 + ((i * 1.7) % 8)}s`,
  size: `${2 + (i % 4)}px`,
}))

function Dust() {
  return (
    <div className="ch-dust" aria-hidden="true">
      {DUST.map((d, i) => (
        <span
          key={i}
          style={
            {
              left: d.left,
              width: d.size,
              height: d.size,
              animationDelay: d.delay,
              animationDuration: d.duration,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}

function Flourish({ className = '' }: { className?: string }) {
  return (
    <svg className={`ch-flourish ${className}`} viewBox="0 0 240 24" aria-hidden="true">
      <path d="M4 12 H96 M144 12 H236" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M120 2 L126 12 L120 22 L114 12 Z" fill="currentColor" />
      <circle cx="104" cy="12" r="2.4" fill="currentColor" />
      <circle cx="136" cy="12" r="2.4" fill="currentColor" />
    </svg>
  )
}

function KitIcon({ name }: { name: string }) {
  const common = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <svg className="ch-kit-icon" viewBox="0 0 32 32" aria-hidden="true">
      {name === 'star' ? (
        <g {...common}>
          <path d="M16 3.5l3.4 7.6 8.1.8-6.1 5.5 1.8 8-7.2-4.3-7.2 4.3 1.8-8-6.1-5.5 8.1-.8z" />
        </g>
      ) : null}
      {name === 'scroll' ? (
        <g {...common}>
          <path d="M9 5h15a3 3 0 0 1 3 3v1H12" />
          <path d="M12 9v17a3 3 0 0 1-6 0v-2h3" />
          <path d="M12 26h12a3 3 0 0 0 3-3V9" />
          <path d="M16 14h7M16 18h7M16 22h4" />
        </g>
      ) : null}
      {name === 'music' ? (
        <g {...common}>
          <path d="M12 23V7l14-3v16" />
          <circle cx="9" cy="23" r="3.2" />
          <circle cx="23" cy="20" r="3.2" />
          <path d="M12 12l14-3" />
        </g>
      ) : null}
      {name === 'mic' ? (
        <g {...common}>
          <rect x="12" y="4" width="8" height="15" rx="4" />
          <path d="M8 15a8 8 0 0 0 16 0M16 23v5M11 28h10" />
        </g>
      ) : null}
      {name === 'screen' ? (
        <g {...common}>
          <rect x="4" y="6" width="24" height="16" rx="2" />
          <path d="M4 18l6-5 5 4 4-3 9 6M12 27h8M16 22v5" />
        </g>
      ) : null}
      {name === 'doc' ? (
        <g {...common}>
          <path d="M8 4h11l6 6v18H8z" />
          <path d="M19 4v6h6M12 16h9M12 20h9M12 24h5" />
        </g>
      ) : null}
    </svg>
  )
}

function Story() {
  const ref = useRef<HTMLOListElement>(null)
  const progress = useScrollProgress(ref)
  return (
    <ol className="ch-acts" ref={ref} style={{ ['--p' as string]: progress } as CSSProperties}>
      <span className="ch-acts-line" aria-hidden="true" />
      {c.story.acts.map((act, i) => (
        <FadeUp as="li" className={i % 2 ? 'ch-act is-alt' : 'ch-act'} key={act.title}>
          <span className="ch-act-dot" aria-hidden="true">
            <span />
          </span>
          <div className="ch-act-card">
            <span className="ch-act-tag">{act.tag}</span>
            <h3 className="ch-act-title">{act.title}</h3>
            <p>{act.text}</p>
          </div>
        </FadeUp>
      ))}
    </ol>
  )
}

export function ChumashPage() {
  // Arrived from the trailer email (?watch=1): open it straight away.
  const [fromEmail] = useState(() => new URLSearchParams(window.location.search).get('watch') === '1')
  const [modalOpen, setModalOpen] = useState(fromEmail)
  const [unlocked, setUnlocked] = useState(() => fromEmail || readUnlocked())
  const [showBar, setShowBar] = useState(false)
  const heroRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const prev = document.title
    document.title = c.meta.title
    document.documentElement.classList.add('route-chumash')
    window.scrollTo(0, 0)
    return () => {
      document.title = prev
      document.documentElement.classList.remove('route-chumash')
    }
  }, [])

  useEffect(() => {
    const hero = heroRef.current
    if (!hero) return
    const io = new IntersectionObserver(([entry]) => setShowBar(!entry.isIntersecting), { threshold: 0.05 })
    io.observe(hero)
    return () => io.disconnect()
  }, [])

  const [chosenPlan, setChosenPlan] = useState('')
  const openTrailer = useCallback(() => setModalOpen(true), [])
  const goBook = useCallback(() => {
    setModalOpen(false)
    window.setTimeout(() => document.getElementById(FORM_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }, [])

  function choosePlan(name: string) {
    setChosenPlan(name)
    document.getElementById(FORM_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="ch" dir="rtl">
      {/* HERO */}
      <section className="ch-hero" ref={heroRef}>
        <div className="ch-hero-glow" aria-hidden="true" />
        <Dust />
        <div className="ch-hero-inner">
          <div className="ch-logo ch-rise ch-d1">
            <img src="/chumash/logo.png" alt="חלקינו בתורתך — מסיבת חומש כיתה א׳" width={1754} height={1241} />
            <span className="ch-logo-shine" aria-hidden="true" />
          </div>
          <h1 className="ch-hero-title ch-rise ch-d2">
            {c.hero.title} <span className="ch-gold-text">{c.hero.titleAccent}</span>
          </h1>
          <p className="ch-hero-lead ch-rise ch-d3">{c.hero.lead}</p>
          <p className="ch-hero-promise ch-rise ch-d4">
            {c.hero.promise} <span className="ch-gold-text">{c.hero.promiseAccent}</span>
          </p>
          <div className="ch-hero-ctas ch-stack ch-rise ch-d4">
            <button className="ch-btn ch-btn-ghost ch-btn-lg" type="button" onClick={goBook}>
              {c.form.submit} ←
            </button>
            <button className="ch-btn ch-btn-gold ch-btn-lg ch-btn-glow" type="button" onClick={openTrailer}>
              <PlayIcon /> {c.hero.watch}
            </button>
          </div>
          <ul className="ch-facts ch-rise ch-d5">
            {c.hero.facts.map((f) => (
              <li key={f.label}>
                <strong>{f.n}</strong>
                <span>{f.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* PAIN → RELIEF */}
      <section className="ch-sec ch-parchment">
        <div className="ch-narrow ch-center">
          <FadeUp>
            <h2 className="ch-h2">
              {c.pain.title}
              <br />
              <span className="ch-h2-soft ch-ink-gold">{c.pain.titleAccent}</span>
            </h2>
          </FadeUp>
          <ul className="ch-pains">
            {c.pain.items.map((item, i) => (
              <FadeUp as="li" key={item} delay={i * 0.08}>
                {item}
              </FadeUp>
            ))}
          </ul>
          <FadeUp>
            <p className="ch-punch">
              {c.pain.punch} {c.pain.punchAccent}
            </p>
            <p className="ch-punch-more">{c.pain.punchMore}</p>
          </FadeUp>
          <FadeUp className="ch-after">
            <button className="ch-btn ch-btn-ink ch-btn-lg" type="button" onClick={goBook}>
              {c.form.submit} ←
            </button>
          </FadeUp>
        </div>
      </section>

      {/* TRAILER */}
      <section className="ch-sec ch-night" id="trailer">
        <Dust />
        <div className="ch-wide ch-center">
          <FadeUp>
            <p className="ch-kicker">{c.trailerBlock.kicker}</p>
            <h2 className="ch-h2 is-light">
              {c.trailerBlock.title} <span className="ch-gold-text">{c.trailerBlock.titleAccent}</span>
            </h2>
          </FadeUp>
          <FadeUp>
            <button className="ch-screen" type="button" onClick={openTrailer} aria-label={c.hero.watch}>
              <img src={c.trailer.poster} alt="" loading="lazy" />
              <span className="ch-screen-veil" aria-hidden="true" />
              <span className="ch-play" aria-hidden="true">
                <span className="ch-play-ring" />
                <span className="ch-play-ring is-late" />
                <PlayIcon />
              </span>
              <span className="ch-screen-label">{unlocked ? c.hero.watch : c.trailerBlock.locked}</span>
            </button>
          </FadeUp>
        </div>
      </section>

      {/* STORY */}
      <section className="ch-sec ch-story">
        <div className="ch-wide">
          <FadeUp className="ch-center">
            <p className="ch-kicker">{c.story.kicker}</p>
            <h2 className="ch-h2 is-light">
              {c.story.title} <span className="ch-gold-text">{c.story.titleAccent}</span>
            </h2>
            <Flourish />
          </FadeUp>
          <Story />
        </div>
      </section>

      {/* MESSAGE */}
      <section className="ch-sec ch-message">
        <Dust />
        <div className="ch-narrow ch-center">
          <FadeUp>
            <Flourish />
            <blockquote className="ch-quote">״{c.message.quote}״</blockquote>
            <p className="ch-message-text">{c.message.text}</p>
          </FadeUp>
        </div>
      </section>

      {/* KIT */}
      <section className="ch-sec ch-parchment" id="kit">
        <div className="ch-wide">
          <FadeUp className="ch-center">
            <h2 className="ch-h2">
              {c.kit.title} <span className="ch-ink-gold">{c.kit.titleAccent}</span>
            </h2>
          </FadeUp>
          <div className="ch-kit">
            {c.kit.items.map((item, i) => (
              <FadeUp
                className={'featured' in item && item.featured ? 'ch-kit-card is-featured' : 'ch-kit-card'}
                key={item.title}
                delay={i * 0.07}
              >
                {'featured' in item && item.featured ? <span className="ch-kit-badge">בלעדי</span> : null}
                <KitIcon name={item.icon} />
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </FadeUp>
            ))}
          </div>
          <div className="ch-center ch-after ch-stack">
            <button className="ch-btn ch-btn-ink ch-btn-lg" type="button" onClick={openTrailer}>
              <PlayIcon /> {c.hero.watch}
            </button>
            <button className="ch-btn ch-btn-gold ch-btn-lg" type="button" onClick={goBook}>
              {c.form.submit} ←
            </button>
          </div>
        </div>
      </section>

      {/* PACKAGES */}
      <section className="ch-sec ch-night ch-packages" id="packages">
        <Dust />
        <div className="ch-wide">
          <FadeUp className="ch-center">
            <h2 className="ch-h2 is-light">
              {c.packages.title} <span className="ch-gold-text">{c.packages.titleAccent}</span>
            </h2>
            <p className="ch-packages-sub">{c.packages.subtitle}</p>
          </FadeUp>
          <div className="ch-plans">
            {c.packages.plans.map((plan, i) => (
              <FadeUp className={plan.badge ? 'ch-plan is-best' : 'ch-plan'} key={plan.id} delay={i * 0.12}>
                {plan.badge ? <span className="ch-plan-badge">★ {plan.badge}</span> : null}
                <h3 className="ch-plan-name">{plan.name}</h3>
                <p className="ch-plan-tagline">{plan.tagline}</p>
                <p className="ch-plan-intro">
                  {plan.intro}
                  <span className="ch-plan-intro-gold">{plan.introAccent}</span>
                </p>
                <p className="ch-plan-label">{plan.featuresTitle}</p>
                <ul className="ch-plan-list">
                  {plan.features.map((f) => (
                    <li key={f}>
                      <span className="ch-plan-check" aria-hidden="true">
                        ✦
                      </span>
                      {f}
                    </li>
                  ))}
                </ul>
                {plan.extras.length > 0 ? (
                  <>
                    <p className="ch-plan-includes">{plan.extrasTitle}</p>
                    <ul className="ch-plan-list ch-plan-extras">
                      {plan.extras.map((x) => (
                        <li key={x.name}>
                          <span className="ch-plan-check ch-plan-plus" aria-hidden="true">
                            +
                          </span>
                          <strong>{x.name}</strong>
                          <span className="ch-plan-note">{x.note}</span>
                          {x.sub ? <span className="ch-plan-sub">{x.sub}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
                <button
                  className={plan.badge ? 'ch-btn ch-btn-gold ch-btn-block' : 'ch-btn ch-btn-ghost ch-btn-block'}
                  type="button"
                  onClick={() => choosePlan(plan.name)}
                >
                  {plan.cta} ←
                </button>
              </FadeUp>
            ))}
          </div>
        </div>
      </section>

      {/* HOW */}
      <section className="ch-sec ch-night ch-night-soft">
        <div className="ch-wide">
          <FadeUp className="ch-center">
            <h2 className="ch-h2 is-light">{c.how.title}</h2>
          </FadeUp>
          <ol className="ch-steps">
            {c.how.steps.map((s, i) => (
              <FadeUp as="li" className="ch-step" key={s.title} delay={i * 0.1}>
                <span className="ch-step-num">{['א', 'ב', 'ג', 'ד'][i]}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </FadeUp>
            ))}
          </ol>
        </div>
      </section>

      {/* FORM */}
      <section className="ch-sec ch-parchment ch-form-sec" id={FORM_ID}>
        <div className="ch-narrow">
          <FadeUp className="ch-center">
            <img className="ch-form-logo" src="/chumash/logo.png" alt="" width={1754} height={1241} loading="lazy" />
            <h2 className="ch-h2">{c.form.title}</h2>
            <p className="ch-form-lead">{c.form.lead}</p>
          </FadeUp>
          <QuoteForm plan={chosenPlan} onPlanChange={setChosenPlan} />
          <p className="ch-direct">
            מעדיפים לדבר?{' '}
            <a href={site.phoneHref} dir="ltr">
              {site.phoneDisplay}
            </a>
          </p>
        </div>
      </section>

      <footer className="ch-footer">
        <span>הפקה: {site.name}</span>
        <span aria-hidden="true">·</span>
        <a href={site.phoneHref} dir="ltr">
          {site.phoneDisplay}
        </a>
        <span aria-hidden="true">·</span>
        <a href={`mailto:${site.email}`} dir="ltr">
          {site.email}
        </a>
      </footer>

      {/* Mobile: the trailer is always one tap away once the hero scrolls out. */}
      <div className={showBar && !modalOpen ? 'ch-bar is-shown' : 'ch-bar'}>
        <button className="ch-btn ch-btn-gold ch-btn-block" type="button" onClick={openTrailer} tabIndex={showBar ? 0 : -1}>
          <PlayIcon /> {c.mobileBar}
        </button>
      </div>

      <GoldTrail />

      <TrailerModal
        open={modalOpen}
        unlocked={unlocked}
        onClose={() => setModalOpen(false)}
        onUnlocked={() => setUnlocked(true)}
        onBook={goBook}
      />
    </div>
  )
}
