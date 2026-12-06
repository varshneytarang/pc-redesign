import { useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { Draggable } from 'gsap/Draggable'
import { InertiaPlugin } from 'gsap/InertiaPlugin'
import { Flip } from 'gsap/Flip'
import './OrbitGallery.css'

gsap.registerPlugin(useGSAP, Draggable, InertiaPlugin, Flip)

const normalizeIndex = (index, length) => ((index % length) + length) % length
const normalizeDegrees = (degrees) => ((degrees + 180) % 360 + 360) % 360 - 180
const getItemKey = (item) => `${item.course}-${item.session}-${item.name}`

function OrbitGallery({ items = [] }) {
  const hostRef = useRef(null)
  const stageRef = useRef(null)
  const ringRef = useRef(null)
  const proxyRef = useRef(null)
  const detailRef = useRef(null)
  const detailCloseRef = useRef(null)
  const captionRef = useRef(null)
  const cursorRef = useRef(null)
  const cursorSettersRef = useRef(null)
  const cardButtonsRef = useRef([])
  const cardFacesRef = useRef([])
  const cardEntriesRef = useRef([])
  const mobileOffsetsRef = useRef([])
  const rotationRef = useRef(0)
  const activeIndexRef = useRef(0)
  const activeKeyRef = useRef(null)
  const entrancePlayedRef = useRef(false)
  const detailClosingRef = useRef(false)
  const returnFocusRef = useRef(null)
  const wheelSnapTimerRef = useRef(null)
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth)
  const [activeKey, setActiveKey] = useState(null)
  const [hasInteracted, setHasInteracted] = useState(false)
  const [hovering, setHovering] = useState(false)
  const [focused, setFocused] = useState(false)
  const [cursorVisible, setCursorVisible] = useState(false)
  const [cursorMode, setCursorMode] = useState('Drag')
  const [expandedIndex, setExpandedIndex] = useState(null)

  const isMobile = viewportWidth < 640
  const cardWidth = isMobile
    ? Math.min(Math.max(viewportWidth * 0.61, 200), 240)
    : Math.min(Math.max(viewportWidth * 0.22, 200), 300)
  const angleStep = items.length ? 360 / items.length : 0
  const radius = items.length > 2
    ? (cardWidth / 2) / Math.tan(Math.PI / items.length)
    : items.length === 2 ? cardWidth * 0.75 : 0
  const selectedIndex = items.findIndex((item) => getItemKey(item) === activeKey)
  const currentIndex = selectedIndex >= 0 ? selectedIndex : 0
  const activeItem = items[currentIndex]
  const activeAccent = activeItem?.accentColor || '#b91c1c'
  const activeHeading = activeItem?.rank || activeItem?.title || activeItem?.result || 'Student achiever'
  const paused = hovering || focused || expandedIndex !== null

  const updateRotation = useCallback((rotation) => {
    if (!items.length) return
    rotationRef.current = rotation
    if (ringRef.current) gsap.set(ringRef.current, { rotationY: isMobile ? 0 : rotation })

    if (isMobile) {
      const visibleLimit = Math.min(145, Math.max(75, angleStep * 2.1))
      items.forEach((_, index) => {
        const degrees = normalizeDegrees(index * angleStep + rotation)
        const relative = angleStep ? degrees / angleStep : 0
        const radians = degrees * (Math.PI / 180)
        const arcRadius = cardWidth * 0.72
        const x = Math.sin(radians) * arcRadius
        const y = Math.abs(relative) * 16
        const twist = relative * 8
        const position = cardButtonsRef.current[index]?.closest('.orbit-card-position')
        const offset = mobileOffsetsRef.current[index]
        if (offset) gsap.set(offset, { x, y, rotation: twist })
        if (position) {
          position.style.visibility = Math.abs(degrees) <= visibleLimit ? 'visible' : 'hidden'
          position.style.zIndex = String(100 - Math.round(Math.abs(degrees)))
        }
        mobileOffsetsRef.current[index] = { x, y }
      })
    }

    const nearest = normalizeIndex(Math.round(-rotation / angleStep), items.length)
    if (nearest !== activeIndexRef.current) {
      activeIndexRef.current = nearest
      const nearestKey = getItemKey(items[nearest])
      activeKeyRef.current = nearestKey
      setActiveKey(nearestKey)
    }
  }, [angleStep, cardWidth, isMobile, items])

  const goToIndex = useCallback((index, duration = 0.65) => {
    if (items.length < 2) return
    setHasInteracted(true)
    const nextIndex = normalizeIndex(index, items.length)
    const baseRotation = -nextIndex * angleStep
    const targetRotation = baseRotation + 360 * Math.round((rotationRef.current - baseRotation) / 360)
    const driver = rotationRef.current
    gsap.killTweensOf(rotationDriverRef.current)
    rotationDriverRef.current.rotation = driver
    gsap.to(rotationDriverRef.current, {
      rotation: targetRotation,
      duration,
      ease: 'power3.out',
      onUpdate: () => updateRotation(rotationDriverRef.current.rotation),
      onComplete: () => updateRotation(targetRotation),
    })
  }, [angleStep, items.length, updateRotation])

  const rotationDriverRef = useRef({ rotation: 0 })

  useEffect(() => {
    if (!items.length) return
    const storedIndex = items.findIndex((item) => getItemKey(item) === activeKeyRef.current)
    const nextIndex = storedIndex >= 0 ? storedIndex : 0
    activeIndexRef.current = nextIndex
    const alignedRotation = -nextIndex * angleStep
    rotationRef.current = alignedRotation
    gsap.killTweensOf(rotationDriverRef.current)
    gsap.set(rotationDriverRef.current, { rotation: alignedRotation })
    updateRotation(alignedRotation)
  }, [angleStep, items, updateRotation])

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', onResize, { passive: true })
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (!items.length || !hostRef.current) return
    gsap.to(hostRef.current, { '--orbit-accent': activeAccent, duration: 0.6, ease: 'power2.out' })
  }, [activeAccent, items.length])

  useEffect(() => {
    if (!items.length || !ringRef.current || hasInteracted || paused) return undefined
    gsap.set(rotationDriverRef.current, { rotation: rotationRef.current })
    const idleTween = gsap.to(rotationDriverRef.current, {
      rotation: rotationRef.current - 360,
      duration: 150,
      repeat: -1,
      ease: 'none',
      onUpdate: () => updateRotation(rotationDriverRef.current.rotation),
    })
    return () => idleTween.kill()
  }, [hasInteracted, items.length, paused, updateRotation])

  useEffect(() => {
    if (!stageRef.current || !items.length || entrancePlayedRef.current) return undefined
    updateRotation(rotationRef.current)
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || entrancePlayedRef.current) return
      entrancePlayedRef.current = true
      const entries = cardEntriesRef.current.filter(Boolean)
      const fromVars = {
        opacity: 0,
        scale: 0.12,
        z: isMobile ? 0 : -radius,
        duration: 1.2,
        stagger: 0.065,
        ease: 'back.out(1.25)',
      }
      if (isMobile) {
        fromVars.x = (index) => -(mobileOffsetsRef.current[index]?.x || 0)
        fromVars.y = (index) => -(mobileOffsetsRef.current[index]?.y || 0)
      }
      gsap.fromTo(entries, fromVars, {
        opacity: 1,
        scale: 1,
        z: 0,
        x: 0,
        y: 0,
        duration: 1.2,
        stagger: 0.065,
        ease: 'back.out(1.25)',
      })
      observer.disconnect()
    }, { threshold: 0.2 })
    observer.observe(stageRef.current)
    return () => observer.disconnect()
  }, [isMobile, items.length, radius, updateRotation])

  useEffect(() => {
    if (!stageRef.current || !proxyRef.current || items.length < 2) return undefined
    let pressX = 0
    let pressRotation = 0
    let draggableInstance
    ;[draggableInstance] = Draggable.create(proxyRef.current, {
      trigger: stageRef.current,
      type: 'x',
      inertia: true,
      throwResistance: 2600,
      allowNativeTouchScrolling: true,
      onPress() {
        gsap.killTweensOf(rotationDriverRef.current)
        pressX = this.x
        pressRotation = rotationRef.current
        setHasInteracted(true)
        setHovering(true)
      },
      onDrag() {
        updateRotation(pressRotation + (this.x - pressX) * 0.62)
      },
      onThrowUpdate() {
        updateRotation(pressRotation + (this.x - pressX) * 0.62)
      },
      onRelease() {
        setTimeout(() => {
          if (!this.isThrowing) goToIndex(Math.round(-rotationRef.current / angleStep), 0.55)
          setHovering(false)
        }, 70)
      },
      onThrowComplete() {
        goToIndex(Math.round(-rotationRef.current / angleStep), 0.55)
        setHovering(false)
      },
    })
    return () => draggableInstance?.kill()
  }, [angleStep, goToIndex, items.length, updateRotation])

  useEffect(() => {
    const cursor = cursorRef.current
    if (!cursor) return undefined
    cursorSettersRef.current = {
      x: gsap.quickTo(cursor, 'x', { duration: 0.12, ease: 'power2.out' }),
      y: gsap.quickTo(cursor, 'y', { duration: 0.12, ease: 'power2.out' }),
    }
    return () => {
      gsap.killTweensOf(cursor)
      cursorSettersRef.current = null
    }
  }, [])

  useGSAP(() => {
    if (!captionRef.current) return
    const lines = captionRef.current.querySelectorAll('[data-caption-line]')
    gsap.fromTo(lines, { y: 12, opacity: 0 }, {
      y: 0,
      opacity: 1,
      duration: 0.28,
      stagger: 0.045,
      ease: 'power2.out',
    })
  }, { scope: hostRef, dependencies: [currentIndex], revertOnUpdate: true })

  const closeDetail = useCallback(() => {
    if (expandedIndex === null || detailClosingRef.current) return
    const panel = detailRef.current
    const source = cardButtonsRef.current[expandedIndex]
    if (!panel || !source) {
      setExpandedIndex(null)
      return
    }
    detailClosingRef.current = true
    const state = Flip.getState(panel)
    Flip.from(state, {
      targets: source,
      duration: 0.45,
      ease: 'power3.inOut',
      onComplete: () => {
        detailClosingRef.current = false
        setExpandedIndex(null)
      },
    })
  }, [expandedIndex])

  const openDetail = useCallback((index) => {
    if (index !== activeIndexRef.current) {
      goToIndex(index)
      return
    }
    setHasInteracted(true)
    returnFocusRef.current = cardButtonsRef.current[index]
    setExpandedIndex(index)
    requestAnimationFrame(() => {
      const source = cardButtonsRef.current[index]
      const panel = detailRef.current
      if (!source || !panel) return
      const state = Flip.getState(source)
      Flip.from(state, {
        targets: panel,
        duration: 0.62,
        ease: 'power3.out',
      })
    })
  }, [goToIndex])

  useEffect(() => {
    if (expandedIndex === null) return undefined
    detailCloseRef.current?.focus()
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeDetail()
      }
      if (event.key !== 'Tab') return
      const focusable = [...detailRef.current.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])')]
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      returnFocusRef.current?.focus()
    }
  }, [closeDetail, expandedIndex])

  const onWheel = (event) => {
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY)
      ? event.deltaX
      : event.shiftKey ? event.deltaY : 0
    if (!delta || items.length < 2) return
    event.preventDefault()
    setHasInteracted(true)
    gsap.killTweensOf(rotationDriverRef.current)
    updateRotation(rotationRef.current - delta * 0.24)
    window.clearTimeout(wheelSnapTimerRef.current)
    wheelSnapTimerRef.current = window.setTimeout(() => {
      goToIndex(Math.round(-rotationRef.current / angleStep), 0.55)
    }, 140)
  }

  const onStageKeyDown = (event) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      goToIndex(activeIndexRef.current - 1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      goToIndex(activeIndexRef.current + 1)
    }
  }

  const onPointerMove = (event) => {
    if (event.pointerType !== 'mouse') return
    setCursorVisible(true)
    cursorSettersRef.current?.x(event.clientX)
    cursorSettersRef.current?.y(event.clientY)
  }

  const setTilt = (event, index) => {
    if (isMobile || event.pointerType !== 'mouse' || index !== activeIndexRef.current) return
    const face = cardFacesRef.current[index]
    if (!face) return
    const bounds = face.getBoundingClientRect()
    const x = (event.clientX - bounds.left) / bounds.width - 0.5
    const y = (event.clientY - bounds.top) / bounds.height - 0.5
    gsap.to(face, {
      rotateX: -y * 8,
      rotateY: x * 8,
      transformPerspective: 900,
      duration: 0.24,
      ease: 'power2.out',
      overwrite: true,
    })
  }

  const resetTilt = (index) => {
    const face = cardFacesRef.current[index]
    if (face) gsap.to(face, { rotateX: 0, rotateY: 0, duration: 0.35, ease: 'power2.out' })
  }

  const setCurrent = (index) => {
    const nextIndex = normalizeIndex(index, items.length)
    setHasInteracted(true)
    goToIndex(nextIndex)
  }

  const depthFor = (index) => {
    if (items.length <= 1) return 0
    const distance = Math.min(Math.abs(index - currentIndex), items.length - Math.abs(index - currentIndex))
    return Math.min(distance / Math.max(1, Math.floor(items.length / 2)), 1)
  }

  if (!items.length) {
    return <div className="orbit-empty" role="status">No topper highlights match these filters.</div>
  }

  return (
    <div
      className={`orbit-gallery ${isMobile ? 'orbit-gallery-mobile' : ''}`}
      ref={hostRef}
      onPointerEnter={() => setHovering(true)}
      onPointerLeave={() => { setHovering(false); setCursorVisible(false) }}
      onPointerMove={onPointerMove}
      onFocusCapture={() => { setFocused(true); setHasInteracted(true) }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
      onTouchStart={() => { setHasInteracted(true); setHovering(true) }}
      onTouchEnd={() => setHovering(false)}
    >
      <div
        className="orbit-stage"
        ref={stageRef}
        role="region"
        aria-label="Our Toppers circular image gallery"
        tabIndex={0}
        onKeyDown={onStageKeyDown}
        onWheel={onWheel}
      >
        <div className="orbit-ring" ref={ringRef}>
          {items.map((item, index) => {
            const depth = depthFor(index)
            const isActive = index === currentIndex
            const distance = Math.min(Math.abs(index - currentIndex), items.length - Math.abs(index - currentIndex))
            const visibleLimit = Math.min(145, Math.max(75, angleStep * 2.1))
            const isVisible = !isMobile || distance * angleStep <= visibleLimit
            const cardAccent = item.accentColor || '#b91c1c'
            return (
              <div
                className="orbit-card-position"
                key={`${item.course}-${item.session}-${item.name}-${index}`}
                style={{
                  '--orbit-angle': `${index * angleStep}deg`,
                  '--orbit-radius': `${radius}px`,
                  '--orbit-card-width': `${cardWidth}px`,
                  '--orbit-card-height': `${cardWidth * 4 / 3}px`,
                }}
                aria-hidden={!isVisible}
              >
                <div className="orbit-card-mobile-offset" ref={(node) => { mobileOffsetsRef.current[index] = node }}>
                  <div className="orbit-card-entry" ref={(node) => { cardEntriesRef.current[index] = node }}>
                    <button
                      className={`orbit-card ${isActive ? 'is-active' : ''}`}
                      type="button"
                      ref={(node) => { cardButtonsRef.current[index] = node }}
                      style={{
                        '--item-accent': cardAccent,
                        '--card-scale': 1 - depth * 0.3,
                        '--card-opacity': 1 - depth * 0.4,
                        '--card-brightness': 1 - depth * 0.5,
                        '--card-blur': `${isMobile ? 0 : depth * 2}px`,
                      }}
                      tabIndex={isVisible ? 0 : -1}
                      aria-current={isActive ? 'true' : undefined}
                      aria-label={`${item.name}, ${item.rank || item.title || item.result}, ${item.session}, ${item.course}. ${isActive ? 'Press Enter to view details.' : 'Press Enter to bring this result forward.'}`}
                      onClick={() => openDetail(index)}
                      onPointerEnter={(event) => {
                        setCursorMode(isActive ? 'View' : 'Drag')
                        setTilt(event, index)
                      }}
                      onPointerMove={(event) => setTilt(event, index)}
                      onPointerLeave={() => resetTilt(index)}
                    >
                      <div className="orbit-card-face" ref={(node) => { cardFacesRef.current[index] = node }}>
                        {item.image
                          ? <img src={item.image} alt={`${item.name}, ${item.course} achiever`} width="600" height="800" loading="lazy" decoding="async" />
                          : <div className="orbit-image-placeholder" role="img" aria-label={`${item.name} photo placeholder`}><span>PCB</span><small>PHOTO<br />PLACEHOLDER</small></div>}
                        <div className="orbit-card-shade" />
                        <span className="orbit-course-badge">{item.course}</span>
                        <span className="orbit-card-title">{item.rank || item.title || item.result || 'Student achiever'}</span>
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
        <div className={`orbit-cursor ${cursorVisible ? 'is-visible' : ''}`} ref={cursorRef} aria-hidden="true"><span>{cursorMode}</span></div>
      </div>

      <div className="orbit-controls" aria-label="Gallery controls">
        <button type="button" className="orbit-arrow" onClick={() => setCurrent(currentIndex - 1)} aria-label="Previous topper">←</button>
        <div className="orbit-pagination">
          <div className="orbit-progress-dots" aria-label={`Topper ${currentIndex + 1} of ${items.length}`}>
            {items.map((item, index) => <button key={`${item.name}-${index}`} type="button" className={index === currentIndex ? 'is-current' : ''} aria-label={`Show topper ${index + 1}: ${item.name}`} aria-current={index === currentIndex ? 'step' : undefined} onClick={() => setCurrent(index)} />)}
          </div>
          <span><strong>{String(currentIndex + 1).padStart(2, '0')}</strong> / {String(items.length).padStart(2, '0')}</span>
        </div>
        <button type="button" className="orbit-arrow" onClick={() => setCurrent(currentIndex + 1)} aria-label="Next topper">→</button>
      </div>

      <div className="orbit-caption" ref={captionRef} aria-live="polite">
        <span className="orbit-caption-course" data-caption-line style={{ '--item-accent': activeAccent }}>{activeItem.course}</span>
        <h3 data-caption-line>{activeItem.name}</h3>
        <p data-caption-line><strong>{activeHeading}</strong><span> · {activeItem.session}</span></p>
        {activeItem.note && <small data-caption-line>{activeItem.note} · Verify before publishing</small>}
      </div>

      {expandedIndex !== null && <div className="orbit-detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDetail() }}>
        <div className="orbit-detail-panel" role="dialog" aria-modal="true" aria-labelledby="orbit-detail-name" ref={detailRef}>
          <button className="orbit-detail-close" type="button" ref={detailCloseRef} onClick={closeDetail} aria-label="Close topper details">×</button>
          <div className="orbit-detail-image" style={{ '--item-accent': items[expandedIndex].accentColor || '#b91c1c' }}>
            {items[expandedIndex].image
              ? <img src={items[expandedIndex].image} alt={`${items[expandedIndex].name}, topper`} width="600" height="800" loading="lazy" decoding="async" />
              : <div className="orbit-image-placeholder" role="img" aria-label={`${items[expandedIndex].name} photo placeholder`}><span>PCB</span><small>PHOTO<br />PLACEHOLDER</small></div>}
          </div>
          <div className="orbit-detail-copy">
            <span className="orbit-course-badge" style={{ '--item-accent': items[expandedIndex].accentColor || '#b91c1c' }}>{items[expandedIndex].course} · {items[expandedIndex].session}</span>
            <h2 id="orbit-detail-name">{items[expandedIndex].name}</h2>
            <p className="orbit-detail-rank">{items[expandedIndex].rank || items[expandedIndex].title || items[expandedIndex].result}</p>
            <p>{items[expandedIndex].details || items[expandedIndex].note || 'Student story and verified result details will be added here.'}</p>
            <a className="button button-primary" href="/#contact">Join the next batch <span aria-hidden="true">→</span></a>
          </div>
        </div>
      </div>}
    </div>
  )
}

export default OrbitGallery
