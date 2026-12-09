import { ScrollTrigger } from 'gsap/ScrollTrigger'

const SRC = '/wheels/chiron-hero.webp' // hero image (1600px webp, preloaded in index.html); Blender chiron.jpg is for the model picker
const D = 'min(58vh, 86vw)' // image size; rim is ~90% of it
const RING = `calc(${D} * 1.231)` // ≈1.2 × D (71.4vh at desktop); r=49/50 of this
// circular mask on the image itself (closest-side = image edge), so no square corners ever show
const MASK = 'radial-gradient(circle closest-side, #000 90.5%, transparent 99%)'

export default function WheelStage() {
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
      {/* one container: ring and disc share the same center */}
      <div className="relative" style={{ width: D, height: D, transform: 'translateY(-4vh)' }}>
        {/* ring of light: centered by a flex wrapper so GSAP owns the svg transform (scale) */}
        <div className="absolute inset-0 flex items-center justify-center">
        <svg
          className="wheel-ring shrink-0 overflow-visible"
          style={{ width: RING, height: RING }}
          viewBox="0 0 100 100"
          fill="none"
          aria-hidden
        >
          <defs>
            <linearGradient id="ring-line" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
              <stop offset="0" stopColor="#bcd7ff" stopOpacity="1" />
              <stop offset="1" stopColor="#bcd7ff" stopOpacity="0.1" />
            </linearGradient>
            <linearGradient id="ring-glow" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">
              <stop offset="0" stopColor="#bcd7ff" stopOpacity="1" />
              <stop offset="0.7" stopColor="#bcd7ff" stopOpacity="0.1" />
              <stop offset="1" stopColor="#bcd7ff" stopOpacity="0.02" />
            </linearGradient>
            <filter id="ring-blur" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="1.8" />
            </filter>
          </defs>
          <circle cx="50" cy="50" r="49" stroke="url(#ring-glow)" strokeWidth="1.8" filter="url(#ring-blur)" />
          <circle cx="50" cy="50" r="49" stroke="url(#ring-line)" strokeWidth="0.35" />
        </svg>
        </div>

        {/* opaque backing circle (rim diameter) so the wordmark never shows through */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-bg"
          style={{ width: '90%', height: '90%', clipPath: 'circle(50%)' }}
        />

        {/* wheel disc: outer wrapper = scroll rotation, img = idle rotation. Only these rotate. */}
        <div className="wheel-scroll absolute inset-0 mix-blend-screen">
          <img
            src={SRC}
            alt="Wheel"
            onLoad={() => ScrollTrigger.refresh()}
            className="wheel-idle h-full w-full object-cover"
            style={{
              maskImage: MASK,
              WebkitMaskImage: MASK,
            }}
          />
        </div>

        {/* static shading, does not rotate with the wheel */}
        <div
          className="absolute inset-0"
          style={{
            background: 'radial-gradient(circle at 50% 30%, transparent 25%, rgba(5,6,7,0.7) 70%)',
            maskImage: MASK,
            WebkitMaskImage: MASK,
          }}
        />

        {/* glare: static container clipped to the rim circle (radius 0.45·D), does not rotate;
            only the band inside moves (translateX via xPercent) */}
        <div className="absolute inset-0 overflow-hidden mix-blend-screen" style={{ clipPath: 'circle(45%)' }}>
          <div
            className="wheel-glare absolute inset-0"
            style={{
              background:
                'linear-gradient(115deg, transparent 38%, rgba(232,234,237,0.35) 48%, rgba(232,234,237,0.35) 52%, transparent 62%)',
            }}
          />
        </div>

        {/* floor reflection: container is 30% of D tall; fade in over first ~5% of D, out by 30%.
            Clipped to the rim circle of the flipped disc (center 0.4·D below container top, radius 0.45·D). */}
        <div
          className="absolute left-0 w-full"
          style={{
            top: '100%',
            height: '30%',
            clipPath: `circle(calc(${D} * 0.45) at 50% calc(${D} * 0.4))`,
            maskImage: 'linear-gradient(to bottom, transparent 0%, #000 17%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, #000 17%, transparent 100%)',
          }}
        >
          {/* flipped copy; inner wrappers repeat the disc rotation (mirrored by the flip) */}
          <div
            className="absolute left-0 w-full opacity-[0.35] mix-blend-screen"
            style={{
              top: `calc(${D} * -0.1)`,
              height: D,
              transform: 'scaleY(-1)',
              filter: 'blur(4px)',
            }}
          >
            <div className="wheel-scroll h-full w-full">
              <img
                src={SRC}
                alt=""
                aria-hidden
                className="wheel-idle h-full w-full object-cover"
                style={{
                  maskImage: MASK,
              WebkitMaskImage: MASK,
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
