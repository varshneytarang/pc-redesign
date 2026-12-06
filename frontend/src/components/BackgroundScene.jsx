import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { BACKGROUND_CONFIG } from './backgroundConfig.js'
import { registerScroller } from '../scrollManager.js'
import './BackgroundScene.css'

gsap.registerPlugin(useGSAP, ScrollTrigger)

const ICONS = {
  rupee: <><path d="M5 5h14M5 9h14M8 5c7 0 7 8 0 8H5l10 7" /></>,
  percent: <><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /><path d="m18.5 5.5-13 13" /></>,
  sigma: <path d="M18 5H6l7 7-7 7h12" />,
  code: <><path d="m8 6-6 6 6 6M16 6l6 6-6 6M14 4l-4 16" /></>,
  section: <><path d="M17 5a4 4 0 1 0-4 4H9a4 4 0 1 0 0 8h4a4 4 0 1 0 4 4M13 3v18" /></>,
  bars: <><path d="M4 20V12h4v8M10 20V5h4v15M16 20V9h4v11M2 20h20" /></>,
  pie: <><path d="M12 3v9h9A9 9 0 1 1 12 3Z" /><path d="M15 3.5A9 9 0 0 1 20.5 9H15Z" /></>,
  calculator: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8 7h8v3H8zM8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01M16 17h.01" /></>,
  book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22zM4 5.5V22M8 7h8M8 11h7" /></>,
  cap: <><path d="m2 9 10-5 10 5-10 5L2 9Z" /><path d="M6 11v5c3 3 9 3 12 0v-5M22 9v6" /></>,
  ledger: <><rect x="4" y="3" width="16" height="18" rx="1" /><path d="M8 3v18M11 7h6M11 11h6M11 15h6" /></>,
  balance: <><path d="M12 4v16M7 20h10M4 7h16M7 7l-4 8h8L7 7ZM17 7l-4 8h8l-4-8Z" /></>,
  pencil: <><path d="m4 16-1 5 5-1L20 8l-4-4L4 16Z" /><path d="m14 6 4 4M3 21h18" /></>,
}

function StudySymbol({ icon }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {ICONS[icon]}
    </svg>
  )
}

function buildPath(width, height, mobile) {
  const baseX = width * (mobile ? BACKGROUND_CONFIG.path.mobileX : BACKGROUND_CONFIG.path.desktopX)
  const amplitude = width * (mobile
    ? BACKGROUND_CONFIG.path.mobileAmplitude
    : BACKGROUND_CONFIG.path.desktopAmplitude)
  const segments = BACKGROUND_CONFIG.path.segments
  const segmentHeight = height / segments
  let path = `M ${baseX} 0`
  for (let index = 0; index < segments; index += 1) {
    const y0 = index * segmentHeight
    const y1 = (index + 1) * segmentHeight
    const direction = index % 2 === 0 ? -1 : 1
    path += ` C ${baseX + amplitude * direction} ${y0 + segmentHeight * 0.25}, ${baseX - amplitude * direction} ${y0 + segmentHeight * 0.75}, ${baseX} ${y1}`
  }
  return path
}

// The fixed scene owns viewport glows; this document-sized canvas holds scroll-parallax art.
function BackgroundScene({ active = true }) {
  const sceneRef = useRef(null)
  const canvasRef = useRef(null)
  const farRef = useRef(null)
  const midRef = useRef(null)
  const nearRef = useRef(null)
  const pointerRef = useRef(null)
  const atmosphereRef = useRef(null)
  const svgRef = useRef(null)
  const pathRef = useRef(null)
  const progressDotRef = useRef(null)
  const markerRefs = useRef([])
  const symbolRefs = useRef([])

  useGSAP(() => {
    if (!active || !BACKGROUND_CONFIG.enabled || !sceneRef.current) return undefined

    const media = gsap.matchMedia(sceneRef)
    media.add(
      {
        isMobile: '(max-width: 640px)',
        isDesktop: '(min-width: 641px)',
        reducedMotion: '(prefers-reduced-motion: reduce)',
        touch: '(hover: none), (pointer: coarse)',
      },
      (context) => {
        const { isMobile, reducedMotion, touch } = context.conditions
        const scene = sceneRef.current
        const canvas = canvasRef.current
        const path = pathRef.current
        const markers = markerRefs.current.filter(Boolean)
        const symbols = symbolRefs.current.filter(Boolean)
        const docHeight = () => Math.max(
          document.documentElement.scrollHeight,
          document.body.scrollHeight,
          window.innerHeight,
        )
        const maxScroll = () => Math.max(1, ScrollTrigger.maxScroll(window))
        const measure = () => {
          const height = docHeight()
          const width = Math.max(1, window.innerWidth)
          canvas.style.height = `${height}px`
          svgRef.current.setAttribute('viewBox', `0 0 ${width} ${height}`)
          path.setAttribute('d', buildPath(width, height, isMobile))
          const length = path.getTotalLength()
          path.style.strokeDasharray = `${length}`
          if (reducedMotion) path.style.strokeDashoffset = '0'
          else if (!path.dataset.initialized) path.style.strokeDashoffset = `${length}`
          path.dataset.initialized = 'true'
          positionMarkers(length)
          return length
        }
        const positionMarkers = (length) => {
          markers.forEach((marker, index) => {
            const point = path.getPointAtLength(length * BACKGROUND_CONFIG.milestones[index].progress)
            marker.setAttribute('transform', `translate(${point.x} ${point.y})`)
          })
        }

        let length = measure()
        const reachedMilestones = new Set()
        const updateProgress = (progress) => {
          const point = path.getPointAtLength(length * progress)
          progressDotRef.current?.setAttribute('transform', `translate(${point.x} ${point.y})`)
          BACKGROUND_CONFIG.milestones.forEach((milestone, index) => {
            const marker = markers[index]
            if (!marker) return
            const reached = progress >= milestone.progress
            marker.style.opacity = reached ? '1' : '0.24'
            const label = marker.querySelector('.bg-milestone-label')
            if (label) label.style.opacity = reached ? '1' : '0.45'
            if (reached && !reachedMilestones.has(index) && !reducedMotion) {
              reachedMilestones.add(index)
              gsap.fromTo(
                marker,
                { scale: 0.72 },
                { scale: 1, duration: 0.42, ease: 'back.out(2)' },
              )
            }
          })
        }

        let disposed = false
        let refreshCall
        const requestRefresh = () => {
          if (disposed) return
          refreshCall?.kill()
          refreshCall = gsap.delayedCall(0.12, () => ScrollTrigger.refresh())
        }
        const onRefreshInit = () => { length = measure() }
        ScrollTrigger.addEventListener('refreshInit', onRefreshInit)
        window.addEventListener('load', requestRefresh, { once: true })
        document.addEventListener('load', requestRefresh, true)
        document.fonts?.ready.then(requestRefresh)

        const atmosphereState = (kind) => {
          const factor = BACKGROUND_CONFIG.mode === 'light' ? 0.62 : 1
          const opacity = BACKGROUND_CONFIG.opacity.atmosphere[kind]
          if (kind === 'dark') {
            return {
              '--glow-blue': opacity.blue * factor,
              '--glow-lime': opacity.lime * factor,
              '--glow-violet': opacity.violet * factor,
              '--symbol-intensity': isMobile ? 0.55 : 1,
              '--path-intensity': isMobile
                ? BACKGROUND_CONFIG.opacity.path.mobile
                : BACKGROUND_CONFIG.opacity.path.desktop,
            }
          }
          if (kind === 'quiet') {
            return {
              '--glow-blue': opacity.blue * factor,
              '--glow-lime': opacity.lime * factor,
              '--glow-violet': opacity.violet * factor,
              '--symbol-intensity': 0.25,
              '--path-intensity': BACKGROUND_CONFIG.opacity.path.quiet,
            }
          }
          return {
            '--glow-blue': opacity.blue * factor,
            '--glow-lime': opacity.lime * factor,
            '--glow-violet': opacity.violet * factor,
            '--symbol-intensity': isMobile ? 0.5 : 0.8,
            '--path-intensity': isMobile
              ? BACKGROUND_CONFIG.opacity.path.mobile
              : BACKGROUND_CONFIG.opacity.path.desktop,
          }
        }

        if (reducedMotion) {
          scene.dataset.motion = 'static'
          gsap.set(scene, atmosphereState('light'))
          gsap.set(symbols, { clearProps: 'transform' })
          path.style.strokeDashoffset = '0'
          const endPoint = path.getPointAtLength(length)
          progressDotRef.current?.setAttribute('transform', `translate(${endPoint.x} ${endPoint.y})`)
          markers.forEach((marker) => {
            marker.style.opacity = '1'
            const label = marker.querySelector('.bg-milestone-label')
            if (label) label.style.opacity = '1'
          })
          return () => {
            disposed = true
            refreshCall?.kill()
            ScrollTrigger.removeEventListener('refreshInit', onRefreshInit)
            window.removeEventListener('load', requestRefresh)
            document.removeEventListener('load', requestRefresh, true)
          }
        }

        delete scene.dataset.motion
        gsap.set(scene, atmosphereState('dark'))
        const lenis = new Lenis({ autoRaf: false, smoothWheel: true, lerp: 0.1 })
        const unregisterScroller = registerScroller(lenis)
        const updateLenis = () => ScrollTrigger.update()
        const rafLenis = (time) => lenis.raf(time * 1000)
        lenis.on('scroll', updateLenis)
        gsap.ticker.add(rafLenis)

        const sections = [...document.querySelectorAll('[data-bg]')]
        const scrollDistance = maxScroll()
        // The master scrub timeline maps document scroll to parallax, atmosphere, and path drawing.
        const timeline = gsap.timeline({
          scrollTrigger: {
            trigger: document.documentElement,
            start: 'top top',
            end: () => `+=${maxScroll()}`,
            scrub: BACKGROUND_CONFIG.scroll.scrub,
            invalidateOnRefresh: true,
            onUpdate: (self) => updateProgress(self.progress),
          },
        })

        timeline.to(canvas, {
          y: () => -maxScroll(),
          duration: 1,
          ease: 'none',
        }, 0)
        timeline.to(farRef.current, {
          y: () => maxScroll() * (1 - BACKGROUND_CONFIG.scroll.far),
          duration: 1,
          ease: 'none',
        }, 0)
        timeline.to(midRef.current, {
          y: () => maxScroll() * (1 - BACKGROUND_CONFIG.scroll.mid),
          duration: 1,
          ease: 'none',
        }, 0)
        timeline.to(nearRef.current, {
          y: () => maxScroll() * (1 - BACKGROUND_CONFIG.scroll.near),
          duration: 1,
          ease: 'none',
        }, 0)
        timeline.fromTo(path, {
          strokeDashoffset: () => path.getTotalLength(),
        }, {
          strokeDashoffset: 0,
          duration: 1,
          ease: 'none',
        }, 0)
        timeline.to(atmosphereRef.current.children, {
          xPercent: (index) => (index % 2 ? -BACKGROUND_CONFIG.motion.blobXPercent : BACKGROUND_CONFIG.motion.blobXPercent),
          yPercent: (index) => (index % 2 ? BACKGROUND_CONFIG.motion.blobYPercent : -BACKGROUND_CONFIG.motion.blobYPercent),
          scale: (index) => (index % 2
            ? 1 + BACKGROUND_CONFIG.motion.blobScale
            : 1 - BACKGROUND_CONFIG.motion.blobScale),
          duration: 1,
          ease: 'none',
        }, 0)

        const sectionsWithPosition = sections.map((section) => ({
          section,
          progress: Math.max(0, Math.min(
            1,
            (section.getBoundingClientRect().top + window.scrollY) / scrollDistance,
          )),
        })).sort((a, b) => a.progress - b.progress)
        sectionsWithPosition.forEach(({ section, progress }, index) => {
          const next = sectionsWithPosition[index + 1]
          const position = Math.min(0.94, progress)
          timeline.to(
            scene,
            {
              ...atmosphereState(section.dataset.bg),
              duration: Math.max(
                0.025,
                Math.min(BACKGROUND_CONFIG.motion.tintTransitionSeconds, (next?.progress ?? 1) - progress),
              ),
              ease: 'none',
            },
            position,
          )
        })

        // Keep the mobile idle loop to the eight symbols that remain visible.
        const idleSymbols = isMobile
          ? symbols.filter((symbol) => !symbol.classList.contains('bg-symbol-mobile-hidden'))
          : symbols
        const idleTweens = idleSymbols.map((symbol, index) => {
          const amplitude = BACKGROUND_CONFIG.motion.idleFloatPx +
            (index % 3) * BACKGROUND_CONFIG.motion.idleFloatVariationPx
          return gsap.to(symbol, {
            y: `+=${amplitude}`,
            rotation: `+=${index % 2
              ? BACKGROUND_CONFIG.motion.idleRotationDegrees
              : -BACKGROUND_CONFIG.motion.idleRotationDegrees}`,
            duration: BACKGROUND_CONFIG.motion.idleDurationSeconds.min +
              (index % BACKGROUND_CONFIG.motion.idleDurationSeconds.variation),
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
            delay: (index % 7) * BACKGROUND_CONFIG.motion.idleDelaySeconds,
          })
        })
        const nearX = gsap.quickTo(pointerRef.current, 'x', {
          duration: BACKGROUND_CONFIG.motion.pointerEaseSeconds,
          ease: 'power2.out',
        })
        const nearY = gsap.quickTo(pointerRef.current, 'y', {
          duration: BACKGROUND_CONFIG.motion.pointerEaseSeconds,
          ease: 'power2.out',
        })
        const onPointerMove = (event) => {
          nearX((event.clientX / window.innerWidth - 0.5) * -BACKGROUND_CONFIG.motion.pointerX)
          nearY((event.clientY / window.innerHeight - 0.5) * -BACKGROUND_CONFIG.motion.pointerY)
        }
        if (!isMobile && !touch) {
          window.addEventListener('pointermove', onPointerMove, { passive: true })
        }

        const onVisibilityChange = () => {
          idleTweens.forEach((tween) => {
            if (document.hidden) tween.pause()
            else tween.resume()
          })
          if (document.hidden) lenis.stop()
          else lenis.start()
        }
        document.addEventListener('visibilitychange', onVisibilityChange)

        const initialProgress = scrollDistance
          ? Math.max(0, Math.min(1, window.scrollY / scrollDistance))
          : 0
        updateProgress(initialProgress)

        return () => {
          disposed = true
          refreshCall?.kill()
          idleTweens.forEach((tween) => tween.kill())
          window.removeEventListener('pointermove', onPointerMove)
          document.removeEventListener('visibilitychange', onVisibilityChange)
          ScrollTrigger.removeEventListener('refreshInit', onRefreshInit)
          window.removeEventListener('load', requestRefresh)
          document.removeEventListener('load', requestRefresh, true)
          gsap.ticker.remove(rafLenis)
          lenis.off('scroll', updateLenis)
          unregisterScroller()
          lenis.destroy()
        }
      },
    )
    return () => media.revert()
  }, {
    scope: sceneRef,
    dependencies: [active],
    revertOnUpdate: true,
  })

  if (!BACKGROUND_CONFIG.enabled) return null

  return (
    <div
      className="background-scene"
      ref={sceneRef}
      aria-hidden="true"
      data-active={active ? 'true' : 'false'}
      style={{ '--symbol-mobile-opacity': BACKGROUND_CONFIG.opacity.symbols.mobile }}
    >
      {/* Layer 1: fixed radial glows drift and change opacity as section data-bg states scrub by. */}
      <div className="bg-atmosphere" ref={atmosphereRef}>
        {BACKGROUND_CONFIG.blobs.map((blob, index) => (
          <span
            className={`bg-blob bg-blob-${index + 1}`}
            key={blob.color + blob.x}
            style={{
              '--blob-size': blob.size,
              '--blob-x': blob.x,
              '--blob-y': blob.y,
              '--blob-color': BACKGROUND_CONFIG.colors[blob.color],
            }}
          />
        ))}
      </div>
      {/* Layer 2: document-positioned icons counter-scroll at three configured depth speeds. */}
      <div className="bg-document" ref={canvasRef}>
        {['far', 'mid', 'near'].map((depth) => {
          const layerRef = depth === 'far' ? farRef : depth === 'mid' ? midRef : nearRef
          return (
            <div className={`bg-symbol-layer bg-symbol-${depth}`} key={depth} ref={layerRef}>
              <div className={depth === 'near' ? 'bg-symbol-pointer' : undefined} ref={depth === 'near' ? pointerRef : undefined}>
              {BACKGROUND_CONFIG.symbols.filter((symbol) => symbol.depth === depth).map((symbol, index) => {
                const symbolIndex = BACKGROUND_CONFIG.symbols.indexOf(symbol)
                return (
                  <span
                    className={`bg-symbol ${symbolIndex % 2 ? 'bg-symbol-mobile-hidden' : ''}`}
                    key={`${symbol.icon}-${symbol.y}`}
                    ref={(element) => { symbolRefs.current[symbolIndex] = element }}
                    style={{
                      '--symbol-left': `${symbol.x}%`,
                      '--symbol-top': `${symbol.y}%`,
                      '--symbol-size': `${symbol.size}px`,
                      '--symbol-rotation': `${symbol.rotation}deg`,
                      '--symbol-opacity': BACKGROUND_CONFIG.opacity.symbols[depth],
                      '--symbol-color': BACKGROUND_CONFIG.colors[index % 2 ? 'lime' : 'blueLight'],
                    }}
                  >
                    <StudySymbol icon={symbol.icon} />
                  </span>
                )
              })}
              </div>
            </div>
          )
        })}
        {/* Layer 3: SVG stroke progress tracks total scroll and reverses naturally on scroll-up. */}
        <svg className="bg-success-svg" ref={svgRef} viewBox="0 0 1000 1000" preserveAspectRatio="none">
          <defs>
            <filter id="bg-path-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="1.25" result="soft-glow" />
              <feMerge><feMergeNode in="soft-glow" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          {/* One path maps page progress to stroke offset; the marker follows the current path point. */}
          <path
            className="bg-success-path"
            ref={pathRef}
            fill="none"
            stroke={BACKGROUND_CONFIG.colors.path}
            strokeWidth={BACKGROUND_CONFIG.path.strokeWidth}
            vectorEffect="non-scaling-stroke"
            filter="url(#bg-path-glow)"
          />
          {BACKGROUND_CONFIG.milestones.map((milestone, index) => (
            <g
              className="bg-milestone"
              key={milestone.label}
              ref={(element) => { markerRefs.current[index] = element }}
            >
              <circle r="7" className="bg-milestone-ring" />
              <circle r="2.5" className="bg-milestone-dot" />
              <text className="bg-milestone-label" x={window.innerWidth < 640 ? 15 : -14} y="-10" textAnchor={window.innerWidth < 640 ? 'start' : 'end'}>{milestone.label}</text>
            </g>
          ))}
          <g className="bg-progress-dot" ref={progressDotRef}>
            <circle r="11" className="bg-progress-halo" />
            <circle r="4" className="bg-progress-core" />
          </g>
        </svg>
      </div>
    </div>
  )
}

export default BackgroundScene
