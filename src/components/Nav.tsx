import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { models } from '../data/models'
import { prefersReducedMotion, scrollToTarget, setScrollLocked } from '../lib/scroll'

gsap.registerPlugin(ScrollTrigger)

const links = [
  { label: 'MODELS', id: 'models' },
  { label: 'CONTACT', id: 'contact' },
]

const scrollToId = (id: string) => {
  const el = document.getElementById(id)
  if (el) scrollToTarget(el)
}

export default function Nav({ onSelectModel }: { onSelectModel: (i: number) => void }) {
  const navRef = useRef<HTMLElement>(null)
  const shadeRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [hovered, setHovered] = useState<number | null>(null)

  // hide on scroll down / show on scroll up; shade under the header while it is shown and scrollY > 50.
  // While the menu is open the header is always shown and the shade is off.
  const openRef = useRef(false)
  const syncHeader = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    const reduced = prefersReducedMotion()
    let hidden = false
    let shaded = false
    const apply = (y: number, direction: number) => {
      const menu = openRef.current
      // reduced motion: nav never hides
      const hide = !reduced && !menu && y >= 50 && direction === 1
      if (hide !== hidden) {
        hidden = hide
        gsap.to(navRef.current, { yPercent: hide ? -100 : 0, duration: 0.4, ease: 'power2.out', overwrite: true })
      }
      const shade = !menu && y > 50 && !hidden
      if (shade !== shaded) {
        shaded = shade
        const vars = { opacity: shade ? 1 : 0, overwrite: true }
        if (reduced) gsap.set(shadeRef.current, vars)
        else gsap.to(shadeRef.current, { ...vars, duration: 0.3, ease: 'power2.out' })
      }
    }
    const st = ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: (self) => apply(self.scroll(), self.direction),
    })
    // menu toggled: re-evaluate with no direction (shows the header, shade follows scrollY)
    syncHeader.current = () => apply(st.scroll(), 0)
    return () => {
      st.kill()
      syncHeader.current = () => {}
    }
  }, [])

  useLayoutEffect(() => {
    openRef.current = open
    syncHeader.current()
  }, [open])

  // active link: last section (in link order) at least half on screen
  useEffect(() => {
    const visible = new Set<string>()
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting && e.intersectionRatio >= 0.5) visible.add(e.target.id)
          else visible.delete(e.target.id)
        }
        setActive([...links].reverse().find((l) => visible.has(l.id))?.id ?? null)
      },
      { threshold: [0, 0.5, 1] },
    )
    for (const l of links) {
      const el = document.getElementById(l.id)
      if (el) io.observe(el)
    }
    return () => io.disconnect()
  }, [])

  // fullscreen menu: pause scroll, fade bg 0.4s, names rise one by one (stagger 0.06s)
  const firstRun = useRef(true)
  useLayoutEffect(() => {
    const overlay = overlayRef.current
    if (!overlay) return
    if (firstRun.current) {
      firstRun.current = false
      return
    }
    const items = overlay.querySelectorAll('[data-menu-item]')
    const reduced = prefersReducedMotion()
    setScrollLocked(open)
    if (!open) setHovered(null)
    if (reduced) {
      gsap.set(overlay, { autoAlpha: open ? 1 : 0 })
      gsap.set(items, { yPercent: 0, opacity: 1 })
      return
    }
    const tl = gsap.timeline()
    if (open) {
      tl.to(overlay, { autoAlpha: 1, duration: 0.4, ease: 'power2.out' }).fromTo(
        items,
        { yPercent: 100, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.6, ease: 'power3.out', stagger: 0.06 },
        0.1,
      )
    } else {
      tl.to(overlay, { autoAlpha: 0, duration: 0.3, ease: 'power2.in' })
    }
    return () => {
      tl.kill()
    }
  }, [open])

  // Esc closes the menu
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const pick = (i: number) => {
    setScrollLocked(false) // resume before scrolling: a stopped Lenis ignores scrollTo
    setOpen(false)
    onSelectModel(i)
    scrollToId('models')
  }

  return (
    <>
      <nav
        ref={navRef}
        className="fixed inset-x-0 top-0 z-50 flex items-center justify-between bg-transparent px-[4vw] pt-[6vh] text-[11px] uppercase tracking-[0.3em]"
      >
        {/* soft shade under the header: bg 0.85 → transparent, no panel, no blur */}
        <div
          ref={shadeRef}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[120px] opacity-0"
          style={{ background: 'linear-gradient(to bottom, rgba(5,6,7,0.85), rgba(5,6,7,0))' }}
        />
        <a href="#" className="whitespace-nowrap font-medium text-text">
          APEX WHEELS
        </a>
        <div className="flex items-center gap-10">
          {links.map((l) => (
            <a
              key={l.id}
              href={`#${l.id}`}
              onClick={(e) => {
                e.preventDefault()
                if (open) {
                  setScrollLocked(false)
                  setOpen(false)
                }
                scrollToId(l.id)
              }}
              className={`group relative font-normal max-md:hidden ${active === l.id ? 'text-text' : 'text-muted'}`}
            >
              {l.label}
              {/* hover underline: draws from the left */}
              <span className="absolute -bottom-1.5 left-0 h-px w-full origin-left scale-x-0 bg-current transition-transform duration-300 group-hover:scale-x-100 motion-reduce:transition-none" />
            </a>
          ))}
          {/* two equal lines → symmetric X crossing at the centre */}
          <button
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? 'Close menu' : 'Menu'}
            aria-expanded={open}
            className="relative ml-2 h-6 w-6"
          >
            <span
              className="absolute inset-x-0 top-1/2 h-px origin-center bg-muted transition-transform duration-300 motion-reduce:transition-none"
              style={{ transform: open ? 'translateY(0) rotate(45deg)' : 'translateY(-4px)' }}
            />
            <span
              className="absolute inset-x-0 top-1/2 h-px origin-center bg-muted transition-transform duration-300 motion-reduce:transition-none"
              style={{ transform: open ? 'translateY(0) rotate(-45deg)' : 'translateY(4px)' }}
            />
          </button>
        </div>
      </nav>

      {/* fullscreen menu, under the nav bar so the cross stays clickable */}
      <div
        ref={overlayRef}
        role="dialog"
        aria-modal="true"
        aria-label="Models"
        aria-hidden={!open}
        className="invisible fixed inset-0 z-40 flex items-center justify-center bg-bg opacity-0"
      >
        <ul className="flex flex-col items-center">
          {models.map((m, i) => (
            <li key={m.id} className="overflow-hidden">
              <button
                data-menu-item
                tabIndex={open ? 0 : -1}
                onClick={() => pick(i)}
                onMouseEnter={() => setHovered(i)}
                onMouseLeave={() => setHovered((h) => (h === i ? null : h))}
                onFocus={() => setHovered(i)}
                onBlur={() => setHovered((h) => (h === i ? null : h))}
                className="block font-light uppercase leading-[1.15] tracking-[0.08em] text-text text-[length:min(8.5vh,11vw)] md:tracking-[0.18em] md:text-[length:clamp(36px,8.5vh,104px)]"
              >
                {/* brightness via opacity of the label only (the button itself is animated on open) */}
                <span
                  className="block transition-opacity duration-300 motion-reduce:transition-none"
                  style={{ opacity: hovered === i ? 1 : 0.4 }}
                >
                  {m.name}
                </span>
              </button>
            </li>
          ))}
        </ul>

        {/* preview of the hovered model, on the right (desktop only) */}
        <div className="pointer-events-none absolute right-[6vw] top-1/2 hidden aspect-square w-[min(26vw,420px)] -translate-y-1/2 min-[900px]:block">
          {models.map((m, i) => (
            <img
              key={m.id}
              src={m.image}
              alt=""
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-contain transition-[opacity,transform] duration-500 ease-out motion-reduce:transition-none"
              style={{
                opacity: hovered === i ? 1 : 0,
                transform: hovered === i ? 'translateX(0)' : 'translateX(24px)',
              }}
            />
          ))}
        </div>
      </div>
    </>
  )
}
