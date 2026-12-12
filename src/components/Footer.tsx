import { useLayoutEffect, useRef } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { models } from '../data/models'
import { scrollToTarget } from '../lib/scroll'

gsap.registerPlugin(ScrollTrigger)

const contact = [
  { label: 'demnik385@gmail.com', href: 'mailto:demnik385@gmail.com' },
  { label: 'GitHub', href: 'https://github.com/quizl05' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/nikita-demianets-057360306' },
]

const credits = ['Design & development — Nikita Demianets', '3D wheels modeled in Blender']

/** Text link / button with the nav's hover underline (draws from the left). */
const underline =
  'absolute -bottom-1 left-0 h-px w-full origin-left scale-x-0 bg-current transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none'

export default function Footer({ onSelectModel }: { onSelectModel: (i: number) => void }) {
  const ref = useRef<HTMLElement>(null)
  const lineRef = useRef<HTMLSpanElement>(null)

  // reveal once: line draws in, columns rise with a stagger; reduced motion: static
  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap
        .timeline({ scrollTrigger: { trigger: root, start: 'top 85%', once: true } })
        .fromTo(lineRef.current, { scaleX: 0 }, { scaleX: 1, duration: 1.2, ease: 'power3.inOut' })
        .fromTo(
          root.querySelectorAll('[data-footer-col]'),
          { y: 30, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.8, ease: 'power3.out', stagger: 0.12 },
          0.3,
        )
    })
    return () => mm.revert()
  }, [])

  const pick = (i: number) => {
    onSelectModel(i)
    const el = document.getElementById('models')
    if (el) scrollToTarget(el)
  }

  const head = 'mb-6 text-muted'

  return (
    <footer
      id="contact"
      ref={ref}
      className="relative w-full overflow-hidden bg-bg px-[4vw] pb-[6vh] pt-[14vh] text-[11px] uppercase tracking-[0.3em]"
    >
      {/* top 1px line, full width */}
      <span ref={lineRef} className="absolute inset-x-0 top-0 block h-px origin-left bg-muted/30" />

      {/* background wordmark */}
      <span
        aria-hidden
        className="pointer-events-none absolute left-[3vw] top-1/2 -translate-y-1/2 select-none font-light leading-none text-text opacity-[0.08]"
        style={{ fontSize: '15vw', letterSpacing: '0.2em' }}
      >
        ROTARE
      </span>

      {/* three columns over the wordmark */}
      <div className="relative grid gap-12 min-[700px]:grid-cols-3 min-[700px]:gap-[4vw]">
        <div data-footer-col>
          <p className={head}>Contact</p>
          <ul className="space-y-3 text-text">
            {contact.map((c) => (
              <li key={c.label}>
                <a
                  href={c.href}
                  {...(c.href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}
                  className={`group relative ${c.href.startsWith('mailto') ? 'normal-case tracking-[0.15em]' : ''}`}
                >
                  {c.label}
                  <span className={underline} />
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div data-footer-col>
          <p className={head}>Models</p>
          <ul className="space-y-3 text-text">
            {models.map((m, i) => (
              <li key={m.id}>
                <button onClick={() => pick(i)} className="group relative uppercase tracking-[0.3em]">
                  {m.name}
                  <span className={underline} />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div data-footer-col>
          <p className={head}>Credits</p>
          <ul className="space-y-3 text-text">
            {credits.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* disclaimer + year */}
      <div
        data-footer-col
        className="relative mt-[14vh] flex flex-col gap-4 text-muted min-[700px]:flex-row min-[700px]:items-end min-[700px]:justify-between min-[700px]:gap-[4vw]"
      >
        <p className="max-w-[720px] leading-[1.9]">
          Unofficial concept project. Not affiliated with, endorsed by or connected to Bugatti Automobiles. All model
          names are used for illustrative purposes only.
        </p>
        <p className="shrink-0">© {new Date().getFullYear()}</p>
      </div>
    </footer>
  )
}
