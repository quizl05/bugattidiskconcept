import Lenis from 'lenis'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'

gsap.registerPlugin(ScrollTrigger)

export const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// live Lenis instance; null with reduced motion (native scroll) or before init
let lenis: Lenis | null = null

/** Lenis smooth scroll driven by the GSAP ticker. Returns a cleanup function. */
export function initScroll(): () => void {
  if (prefersReducedMotion()) return () => {}

  const instance = new Lenis()
  lenis = instance
  instance.on('scroll', ScrollTrigger.update)

  const raf = (time: number) => instance.raf(time * 1000)
  gsap.ticker.add(raf)
  gsap.ticker.lagSmoothing(0)

  // triggers were created before Lenis (child layout effects run first): re-measure
  ScrollTrigger.refresh()

  return () => {
    gsap.ticker.remove(raf)
    gsap.ticker.lagSmoothing(500, 33)
    instance.destroy()
    if (lenis === instance) lenis = null
  }
}

/** Smooth scroll to an element (Lenis), instant native jump without it. */
export function scrollToTarget(el: HTMLElement) {
  if (lenis) lenis.scrollTo(el)
  else el.scrollIntoView()
}

/** Pause / resume page scrolling (Lenis stop/start; overflow lock without Lenis). */
export function setScrollLocked(locked: boolean) {
  if (lenis) {
    if (locked) lenis.stop()
    else lenis.start()
  } else {
    document.documentElement.style.overflow = locked ? 'hidden' : ''
  }
}
