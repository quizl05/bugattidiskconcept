import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { gsap } from 'gsap'
import { models } from '../data/models'
import { prefersReducedMotion } from '../lib/scroll'

const N = models.length
const pad = (n: number) => String(n).padStart(2, '0')
const wrap = (i: number) => (i + N) % N

// three / r3f / drei live in this chunk only: not part of the first load
const WheelViewer = lazy(() => import('./WheelViewer'))

/** Number that counts from its previous value to the new one (GSAP, 0.6s). */
function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const el = useRef<HTMLSpanElement>(null)
  const state = useRef({ v: value })

  useLayoutEffect(() => {
    const node = el.current
    if (!node) return
    const render = () => (node.textContent = state.current.v.toFixed(decimals))
    if (prefersReducedMotion()) {
      state.current.v = value
      render()
      return
    }
    const tween = gsap.to(state.current, { v: value, duration: 0.6, ease: 'power2.out', onUpdate: render })
    return () => {
      tween.kill()
    }
  }, [value, decimals])

  return <span ref={el}>{value.toFixed(decimals)}</span>
}

/** Static 3/4 image, same placement as the viewer's own loading preview */
function Preview({ src, alt }: { src: string; alt: string }) {
  return (
    <img src={src} alt={alt} loading="eager" className="pointer-events-none absolute inset-0 m-auto h-full w-auto max-w-full object-contain" />
  )
}

// Softbox light behind the disc. Opacity cannot exceed 1, so the outer element sits at
// FLASH_BASE (1/1.2) with gradient alphas ×1.2: at rest it matches the spec values
// (0.42 / 0.14), and the flash lifts the outer opacity to 1 = 1.2× brightness.
const FLASH_BASE = 1 / 1.2

type Props = {
  /** selected model index; state lives in App (also set from the fullscreen menu) */
  selected: number
  setSelected: React.Dispatch<React.SetStateAction<number>>
}

export default function ModelsSection({ selected, setSelected }: Props) {
  // model actually rendered; lags behind `selected` during the exit animation
  const [shown, setShown] = useState(0)
  const sectionRef = useRef<HTMLElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)

  const go = (dir: 1 | -1) => setSelected((i) => wrap(i + dir))

  // exit old disc (fade + slight turn), swap, enter new one.
  // Depends on `selected` only: setShown must not restart (and kill) the running timeline.
  const shownRef = useRef(0)
  useEffect(() => {
    if (selected === shownRef.current) return
    const stage = stageRef.current
    const swap = () => {
      shownRef.current = selected
      setShown(selected)
    }
    if (!stage || prefersReducedMotion()) {
      swap()
      return
    }
    const tl = gsap
      .timeline()
      .to(stage, { opacity: 0, rotation: -6, duration: 0.3, ease: 'power2.in' })
      .call(swap)
      .fromTo(
        stage,
        { opacity: 0, rotation: 6 },
        // done: drop the inline transform/opacity entirely, the stage is back to identity
        { opacity: 1, rotation: 0, duration: 0.45, ease: 'power2.out', clearProps: 'transform,opacity' },
      )
    return () => {
      // interrupted by a newer selection: leave the stage visible and untransformed, the next run takes over
      tl.kill()
      gsap.set(stage, { clearProps: 'transform,opacity' })
    }
  }, [selected])

  // softbox flashes briefly on model change: 1× → 1.2× → 1× over 0.3s + 0.3s
  const flashRef = useRef<HTMLDivElement>(null)
  const flashPrev = useRef(selected)
  useEffect(() => {
    if (selected === flashPrev.current) return
    flashPrev.current = selected
    const el = flashRef.current
    if (!el || prefersReducedMotion()) return
    const tw = gsap.fromTo(el, { opacity: FLASH_BASE }, { opacity: 1, duration: 0.3, ease: 'power1.out', yoyo: true, repeat: 1 })
    return () => {
      tw.kill()
      gsap.set(el, { opacity: FLASH_BASE })
    }
  }, [selected])

  // near: section within ~1 screen of the viewport → load the 3D chunk and mount the Canvas (stays mounted).
  // onScreen: section actually visible → render loop runs; off screen it stops.
  const [near, setNear] = useState(false)
  const [onScreen, setOnScreen] = useState(false)
  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    const nearIO = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setNear(true)
          nearIO.disconnect()
        }
      },
      { rootMargin: '100% 0px' },
    )
    const visIO = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting))
    nearIO.observe(el)
    visIO.observe(el)
    return () => {
      nearIO.disconnect()
      visIO.disconnect()
    }
  }, [])

  // keyboard ← → while the section is on screen, wraps around
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      const r = sectionRef.current?.getBoundingClientRect()
      if (!r || r.bottom < 0 || r.top > window.innerHeight) return
      e.preventDefault()
      go(e.key === 'ArrowRight' ? 1 : -1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const m = models[selected]
  const view = models[shown]
  const reduced = typeof window !== 'undefined' && prefersReducedMotion()

  const specs: { label: string; value: React.ReactNode }[] = [
    { label: 'Diameter', value: <><CountUp value={m.specs.diameter} />"</> },
    { label: 'Weight', value: <><CountUp value={m.specs.weight} decimals={1} /> kg</> },
    { label: 'Material', value: m.specs.material },
    { label: 'Spokes', value: m.specs.spokes },
    { label: 'Finish', value: m.specs.finish },
  ]

  return (
    // >= 900px: exactly one screen, rows = header / stage (fills the rest) / bottom bar.
    // < 900px: natural height, one column; every child min-w-0 + w-full so nothing exceeds the screen.
    <section
      id="models"
      ref={sectionRef}
      className="relative grid w-full grid-cols-[minmax(0,1fr)] gap-y-4 overflow-hidden bg-bg px-[4vw] py-[6vh] min-[900px]:h-screen min-[900px]:min-h-[640px] min-[900px]:grid-rows-[auto_minmax(0,1fr)_auto] min-[900px]:gap-y-0"
    >
      {/* top: name + year */}
      <header className="pointer-events-none w-full min-w-0">
        <h2 className="break-words font-light uppercase leading-none tracking-[0.18em] text-text" style={{ fontSize: 'clamp(32px, 7vw, 120px)' }}>
          {m.name}
        </h2>
        <p className="mt-3 text-[11px] uppercase tracking-[0.3em] text-muted">{m.year}</p>
      </header>

      {/* middle: viewer takes the rest, specs fixed 300px on the right; stacked below 900px */}
      <div className="flex min-h-0 w-full min-w-0 flex-col gap-6 py-[3vh] min-[900px]:grid min-[900px]:grid-cols-[minmax(0,1fr)_300px] min-[900px]:grid-rows-[minmax(0,1fr)] min-[900px]:items-center min-[900px]:gap-[4vw]">
        <div className="relative h-[45vh] w-full min-w-0 shrink-0 min-[900px]:h-auto min-[900px]:min-h-0 min-[900px]:flex-1 min-[900px]:self-stretch">
          {/* backdrop under the Canvas, above bg. Width = viewer column (never reaches the specs);
              extends 15% above/below the column (clipped only by the section). Radial mask fades the
              light out in every direction, so there is no straight edge anywhere. */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -inset-y-[15%]"
            style={{
              maskImage: 'radial-gradient(ellipse 50% 50% at 50% 50%, #000 35%, transparent 100%)',
              WebkitMaskImage: 'radial-gradient(ellipse 50% 50% at 50% 50%, #000 35%, transparent 100%)',
            }}
          >
            {/* soft elongated softbox centred on the wheel: outer = flash, inner = breathing + shape */}
            <div ref={flashRef} className="absolute inset-0" style={{ opacity: FLASH_BASE }}>
              <div
                className="halo-breathe absolute inset-0"
                style={{
                  background:
                    'radial-gradient(ellipse 95% 26% at 50% 50%, rgba(205,225,255,0.504), rgba(188,215,255,0.168) 45%, transparent 72%)',
                  filter: 'blur(30px)',
                  transform: 'rotate(-5deg) scale(1.5)',
                }}
              />
            </div>
            {/* round spot right behind the disc, radius ~35% of the viewer width */}
            <div
              className="absolute left-1/2 top-1/2 aspect-square w-[70%] -translate-x-1/2 -translate-y-1/2"
              style={{ background: 'radial-gradient(closest-side, rgba(188,215,255,0.12), transparent)' }}
            />
          </div>
          <div ref={stageRef} className="absolute inset-0">
            {/* until the 3D chunk is in: the model's 3/4 image */}
            {near ? (
              <Suspense fallback={<Preview src={view.image} alt={`${view.name} wheel`} />}>
                <WheelViewer
                  model={view.model}
                  preload={[models[wrap(selected - 1)].model, models[wrap(selected + 1)].model]}
                  active={onScreen}
                  image={view.image}
                  alt={`${view.name} wheel`}
                  autoRotate={!reduced}
                />
              </Suspense>
            ) : (
              <Preview src={view.image} alt={`${view.name} wheel`} />
            )}
          </div>
        </div>

        {/* specs, separated by 1px lines */}
        <dl className="pointer-events-none w-full min-w-0 text-[11px] uppercase tracking-[0.25em]">
          {specs.map(({ label, value }) => (
            <div key={label} className="flex w-full min-w-0 items-baseline justify-between gap-6 border-t border-muted/30 py-3 last:border-b">
              <dt className="shrink-0 text-muted">{label}</dt>
              <dd className="min-w-0 break-words text-right text-text">{value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* bottom: thumbnails, index, arrows. < 900px: thumbnails scroll sideways, controls on their own row */}
      <div className="flex w-full min-w-0 flex-col gap-4 min-[900px]:flex-row min-[900px]:items-center min-[900px]:gap-10">
        <div className="flex w-full min-w-0 snap-x snap-mandatory items-center gap-4 overflow-x-auto min-[900px]:w-auto min-[900px]:snap-none min-[900px]:overflow-visible">
          {models.map((x, i) => (
            <button
              key={x.id}
              onClick={() => setSelected(i)}
              aria-label={x.name}
              aria-current={i === selected}
              className={`h-14 w-14 shrink-0 snap-start transition-opacity duration-300 motion-reduce:transition-none ${
                i === selected ? 'opacity-100' : 'opacity-40 hover:opacity-70'
              }`}
            >
              <img src={x.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
            </button>
          ))}
        </div>

        <span className="hidden h-px flex-1 bg-muted/30 min-[900px]:block" />

        <div className="flex w-full min-w-0 items-center justify-between gap-6 text-[11px] uppercase tracking-[0.3em] min-[900px]:w-auto min-[900px]:justify-start">
          <button onClick={() => go(-1)} aria-label="Previous model" className="text-muted transition-colors hover:text-text">
            ←
          </button>
          <span className="text-text">
            {pad(selected + 1)} <span className="text-muted">/ {pad(N)}</span>
          </span>
          <button onClick={() => go(1)} aria-label="Next model" className="text-muted transition-colors hover:text-text">
            →
          </button>
        </div>
      </div>
    </section>
  )
}
