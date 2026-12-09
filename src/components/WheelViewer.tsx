import { Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Bounds, Center, Environment, Lightformer, OrbitControls, useBounds, useGLTF } from '@react-three/drei'
import { ACESFilmicToneMapping, Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'

// Draco decoder is served locally from public/draco (no CDN)
useGLTF.setDecoderPath('/draco/')

// ±35° from the horizon
const POLAR_RANGE = (35 * Math.PI) / 180
// 3/4 view direction: ~25° azimuth, ~8° above. Distance always comes from <Bounds>.
const AZ = (25 * Math.PI) / 180
const EL = (8 * Math.PI) / 180
const DIR = new Vector3(Math.sin(AZ) * Math.cos(EL), Math.sin(EL), Math.cos(AZ) * Math.cos(EL))
// initial camera only; replaced by the Bounds fit as soon as the first model is in
const START_POS = DIR.clone().multiplyScalar(1.15).toArray() as [number, number, number]

function Wheel({ model }: { model: string }) {
  const { scene } = useGLTF(model)
  // Exported from Blender with the wheel face toward +Z, no rotation needed
  return (
    <Center>
      <primitive object={scene} />
    </Center>
  )
}

/**
 * Rendered next to the wheel inside Suspense, so it mounts once the new glb is in the scene.
 * One Bounds animation: re-measure the model, then glide to the 3/4 view at the fitted distance.
 * Bounds itself cancels the glide when the user starts dragging (controls 'start').
 * Resizes are handled by <Bounds observe> (refit keeping the current angle).
 */
function FitThreeQuarter({ model }: { model: string }) {
  const bounds = useBounds()
  useLayoutEffect(() => {
    bounds.refresh()
    const { center, distance } = bounds.getSize()
    bounds.moveTo(center.clone().addScaledVector(DIR, distance)).lookAt({ target: center })
    bounds.clip()
  }, [model, bounds])
  return null
}

/**
 * OrbitControls sets touch-action: none on its DOM element, which would block page scroll on touch.
 * Restore pan-y after it connects: vertical swipe scrolls the page, horizontal drag rotates.
 * Must be rendered after <OrbitControls> so its effect runs after the controls connect.
 */
function TouchPanY({ controls }: { controls: React.RefObject<OrbitControlsImpl | null> }) {
  const canvas = useThree((s) => s.gl.domElement)
  useEffect(() => {
    const els = [canvas, controls.current?.domElement].filter(Boolean) as HTMLElement[]
    els.forEach((el) => (el.style.touchAction = 'pan-y'))
  }, [canvas, controls])
  return null
}

/** Suspense fallback inside the Canvas: reports loading state to the DOM overlay */
function Loading({ onChange }: { onChange: (loading: boolean) => void }) {
  useEffect(() => {
    onChange(true)
    return () => onChange(false)
  }, [onChange])
  return null
}

type Props = {
  model: string
  /** glbs to fetch in the background (neighbours of the selected model) */
  preload?: string[]
  /** false while the section is off screen: render loop stops (no GPU work) */
  active?: boolean
  /** preview image shown while the glb loads */
  image: string
  alt: string
  autoRotate?: boolean
}

export default function WheelViewer({ model, preload = [], active = true, image, alt, autoRotate = true }: Props) {
  const controls = useRef<OrbitControlsImpl>(null)
  // set by the in-Canvas Suspense fallback; stays false when the glb is already cached
  const [loading, setLoading] = useState(false)
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  // mobile (< 768px): device pixel ratio capped at 1.5
  const [maxDpr] = useState(() => (window.matchMedia('(max-width: 767px)').matches ? 1.5 : 2))

  const preloadKey = preload.join('|')
  useEffect(() => {
    if (preloadKey) preloadKey.split('|').forEach((url) => useGLTF.preload(url))
  }, [preloadKey])

  return (
    <div className="relative h-full w-full" style={{ touchAction: 'pan-y' }}>
      {/* preview while the glb loads */}
      <img
        src={image}
        alt={alt}
        className="pointer-events-none absolute inset-0 m-auto h-full w-auto max-w-full object-contain transition-opacity duration-300 motion-reduce:transition-none"
        style={{ opacity: loading ? 1 : 0 }}
      />
      <Canvas
        // offsetSize: measure layout size, not getBoundingClientRect — a CSS-rotated wrapper (model switch)
        // must not inflate the canvas. scroll: false: no re-measure on every (Lenis) scroll frame.
        resize={{ scroll: false, offsetSize: true }}
        dpr={[1, maxDpr]}
        frameloop={active ? 'always' : 'never'}
        gl={{ alpha: true, antialias: true, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.15 }}
        camera={{ position: START_POS, fov: 35, near: 0.01, far: 20 }}
        style={{ background: 'transparent' }}
      >
        {/* local studio: black environment + strip lights, no external HDR files */}
        <Environment resolution={256}>
          <color attach="background" args={['#000000']} />
          <Lightformer form="rect" intensity={12} scale={[0.5, 8]} position={[-4, 0, 3]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={12} scale={[0.5, 8]} position={[4, 0, 3]} target={[0, 0, 0]} />
          <Lightformer form="rect" intensity={8} scale={[8, 0.5]} position={[0, 4, 3]} target={[0, 0, 0]} />
          {/* large soft panel behind the camera: keeps spoke shapes readable in shadow */}
          <Lightformer form="rect" intensity={0.6} scale={[10, 10]} position={[0, 0, 8]} target={[0, 0, 0]} />
        </Environment>
        {/* camera fit: on every Canvas resize (observe) and on model change (FitThreeQuarter) */}
        <Bounds fit clip observe margin={1.25} maxDuration={reduced ? 0.001 : 0.8}>
          <Suspense fallback={<Loading onChange={setLoading} />}>
            <Wheel model={model} />
            <FitThreeQuarter model={model} />
          </Suspense>
        </Bounds>
        <OrbitControls
          ref={controls}
          makeDefault // Bounds reads the controls from the store (target sync + drag cancels its glide)
          enablePan={false}
          enableZoom={false} // no wheel and no pinch zoom; wheel always scrolls the page
          minPolarAngle={Math.PI / 2 - POLAR_RANGE}
          maxPolarAngle={Math.PI / 2 + POLAR_RANGE}
          autoRotate={autoRotate}
          autoRotateSpeed={0.6}
          onStart={() => {
            // stop auto-rotation once the user drags
            if (controls.current) controls.current.autoRotate = false
          }}
        />
        <TouchPanY controls={controls} />
      </Canvas>
    </div>
  )
}
