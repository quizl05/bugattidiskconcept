import { useLayoutEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import WheelStage from './WheelStage'

gsap.registerPlugin(ScrollTrigger)

// ROTARE: three letters on each side of the disc, T/A peek out from behind the rim.
// drift: horizontal shift on scroll, in vw (outer letters travel furthest)
// left = landscape position; leftM = portrait or < 768px (see .hero-letter in index.css):
// there the word is one evenly spaced row just below the disc.
const DM = 'min(58vh, 86vw)'
const LETTERS = [
  { c: 'R', left: '7%', leftM: '9%', drift: -8 },
  { c: 'O', left: 'calc(28.5% - 13vh - 0.75vw)', leftM: '25.4%', drift: -6 },
  { c: 'T', left: 'calc(50% - 26vh - 1.5vw)', leftM: '41.8%', drift: -4 },
  { c: 'A', left: 'calc(50% + 26vh + 1.5vw)', leftM: '58.2%', drift: 4 },
  { c: 'R', left: 'calc(71.5% + 13vh + 0.75vw)', leftM: '74.6%', drift: 6 },
  { c: 'E', left: '93%', leftM: '91%', drift: 8 },
]

export default function Hero() {
  const ref = useRef<HTMLElement>(null)
  const wordRef = useRef<HTMLDivElement>(null)
  const letterRefs = useRef<(HTMLSpanElement | null)[]>([])

  useLayoutEffect(() => {
    // ONE ScrollTrigger: pins the section for 300% of viewport and drives the whole timeline
    const trigger = (): ScrollTrigger.Vars => ({
      trigger: ref.current,
      start: 'top top',
      end: '+=300%',
      pin: true,
      scrub: 1,
      anticipatePin: 1,
      invalidateOnRefresh: true,
    })

    const mm = gsap.matchMedia(ref)

    mm.add('(prefers-reduced-motion: no-preference)', () => {
      // idle: 360deg per 60s, forever (time-based, not part of the scroll timeline)
      gsap.to('.wheel-idle', { rotation: 360, duration: 60, ease: 'none', repeat: -1 })

      // total duration = 1 (= whole pin)
      const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: trigger() })

      // disc: +540deg
      tl.to('.wheel-scroll', { rotation: 540, duration: 1 }, 0)
      // glare: band sweeps left -> right twice (reduced motion: stays centered)
      tl.fromTo('.wheel-glare', { xPercent: -100 }, { xPercent: 100, duration: 0.5, repeat: 1 }, 0)
      // wordmark: letters drift outward, whole word rises (landscape) and fades out
      LETTERS.forEach(({ drift }, k) => {
        tl.to(letterRefs.current[k], { x: () => (window.innerWidth * drift) / 100, duration: 1 }, 0)
      })
      // (portrait / mobile: no rise, the row sits right under the disc and would slide behind it)
      const rise = () => (window.matchMedia('(max-width: 767px), (orientation: portrait)').matches ? 0 : -window.innerHeight * 0.06)
      tl.to(wordRef.current, { y: rise, opacity: 0, duration: 1 }, 0)
      // ring: swell and dim in the first half, back in the second
      tl.to('.wheel-ring', { scale: 1.08, opacity: 0.6, transformOrigin: '50% 50%', duration: 0.5 }, 0)
      tl.to('.wheel-ring', { scale: 1, opacity: 1, duration: 0.5 }, 0.5)
    })

    // reduced motion: same single trigger, pin only, nothing animates
    mm.add('(prefers-reduced-motion: reduce)', () => {
      const { scrub: _scrub, ...pinOnly } = trigger()
      ScrollTrigger.create(pinOnly)
    })

    return () => mm.revert()
  }, [])

  return (
    <section ref={ref} className="relative h-screen w-full overflow-x-clip bg-bg">
      {/* wordmark: R/E at the edges, T/A peek out from behind the disc (rim radius ~26vh) */}
      <div ref={wordRef} className="absolute inset-0 z-0 overflow-hidden" style={{ opacity: 0.85 }} aria-hidden>
        {LETTERS.map(({ c, left, leftM }, k) => (
          // outer span positions (static CSS transform), inner span is animated by GSAP
          <span
            key={k}
            className="hero-letter absolute font-light leading-none"
            style={{ '--l': left, '--lm': leftM, '--tm': `calc(50% - 4vh + ${DM} * 0.56)`, transform: 'translate(-50%, -50%)' } as React.CSSProperties}
          >
          <span
            ref={(el) => {
              letterRefs.current[k] = el
            }}
            className="inline-block"
            style={{
              color: 'transparent',
              backgroundImage: 'linear-gradient(to bottom, #e8eaed, #6b7079)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
            }}
          >
            {c}
          </span>
          </span>
        ))}
      </div>

      <WheelStage />

      {/* vignette */}
      <div
        className="pointer-events-none absolute inset-0 z-20"
        style={{ background: 'radial-gradient(ellipse at center, transparent 45%, rgba(5,6,7,0.85) 100%)' }}
      />

      {/* bottom bar */}
      <div className="absolute inset-x-0 bottom-[6vh] z-30 flex items-center gap-8 px-[4vw] text-[11px] uppercase tracking-[0.3em] text-muted">
        <span className="whitespace-nowrap">01 / 06 &nbsp;— MODEL ONE</span>
        <span className="h-px flex-1 bg-muted/30" />
        <span className="whitespace-nowrap">EXPLORE</span>
      </div>
    </section>
  )
}
