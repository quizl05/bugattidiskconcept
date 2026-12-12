# Bugatti Wheels — unofficial concept site

Scroll-driven showcase of wheels for different Bugatti models. Portfolio concept, NOT official: footer must say it is unofficial and not affiliated with Bugatti.

## Stack
Vite, React, TypeScript, Tailwind, GSAP (ScrollTrigger), Lenis, three, @react-three/fiber, @react-three/drei. Wheels built procedurally in Blender (see Wheel approach).

## Design rules
- Cinematic dark style: no panels, boxes, HUD, grid, brackets. Light and scale carry the design.
- Colors: bg #050607, text #e8eaed, muted #7b818a, glow #bcd7ff (cool white-blue, sparingly).
- Font: Manrope 300/400/500 for everything; uppercase small text with wide letter-spacing.
- Hero: huge spaced wordmark behind the wheel, thin glowing ring of light behind it, floor reflection, vignette.
- UI minimal: tiny nav in corners, model index "01 / 06 — NAME" bottom left, "EXPLORE" bottom right, 1px line.
- Shapes: radius 0–2px, no chamfers.
- Overall look: near-black full-bleed screen lit by one cool ring of light; a front-facing metallic wheel in the center over a floor reflection; a huge thin light-grey wordmark ROTARE, three letters each side, tucked behind the wheel on landscape and set just below it on portrait/mobile; tiny spaced nav at the top, model index, 1px line and "EXPLORE" at the bottom; lots of empty dark space.

## Motion spec
- Smooth scroll: Lenis synced with GSAP ScrollTrigger.
- Only animate transform and opacity. Respect prefers-reduced-motion with a static fallback.
- Preloader: thin line draws, wordmark letters reveal staggered via clip-path, then the ring draws in.
- Wordmark: parallax slower than wheel, letters drift apart and fade on scroll.
- Wheel: slow idle rotation plus scroll-scrubbed rotation, pinned in center; subtle cursor tilt on desktop.
- Ring of light: stroke draw-in on load, brightness and scale tied to scroll.
- Glare: gradient sweep across the wheel, scrubbed by scroll, does not rotate with wheel.
- Floor reflection: mirrors wheel transform, blurred, low opacity.
- Model switch: wheel exits with slight rotate and fade, wordmark letters stagger out/in, index digits roll.
- Nav: hides on scroll down, shows on scroll up; link underline draws on hover.
- Bottom line: fills with scroll progress.
- Specs: numbers count up, thin lines draw in.
- Mobile: no cursor effects, reduced intensity.

## Rules for working
- Do only the step requested, nothing extra. Keep reports short: what changed, what to check.
- Keep this file's Roadmap updated: tick finished steps.
- Blender path: D:\SteamLibrary\steamapps\common\Blender\blender.exe (not in PATH)

## Project map
- public/wheels/<id>-34.webp — transparent 3/4 thumbnails; chiron-hero.webp — hero image
- public/models/<id>.glb — generated 3D models
- design/blend/<id>_v2.blend — Blender sources
- scripts/blender/generate_wheels.py — DEPRECATED (first procedural generator; wheels are now modeled by hand in design/blend/<id>_v2.blend)
- src/data/models.ts — model list and specs
- src/components/ — Hero, WheelStage, SpecPanel, Nav, Footer
- src/lib/scroll.ts — GSAP ScrollTrigger setup
- src/styles/ — tokens and effects (glare, ring of light, reflection)

## Roadmap
- [x] 1. Scaffold Vite + React + TS + Tailwind, tokens, fonts
- [x] 2. Wheels modeled in Blender → glb + 3/4 thumbnails
- [x] 3. Models section: picker with pagination + 3D viewer
- [x] 4. Layout: hero, nav, minimal UI
- [x] 5. WheelStage: pinned wheel, scroll change, glare
- [ ] 6. Spec text and light effects
- [ ] 7. Motion pass per Motion spec
- [ ] 8. Mobile and performance pass
- [ ] 9. Footer disclaimer, deploy

## Wheel approach
- Wheels are modeled in Blender, sources in design/blend/<id>_v2.blend; exported public/models/<id>.glb (Draco) and public/wheels/<id>-34.webp (transparent 3/4 thumbnail). Hero uses public/wheels/chiron-hero.webp.
- Hero image is rotated in-plane; layers for glare/ring/reflection do not rotate.
- Models section: paginated picker (thumbnails, "01 / 06", prev/next arrows, keyboard ← →) and a 3D viewer of the selected wheel (react-three-fiber + drei: OrbitControls with limited zoom and no pan, slow auto-rotate, studio lighting matching the site). Lazy-load each glb on selection; show the front image while loading.
