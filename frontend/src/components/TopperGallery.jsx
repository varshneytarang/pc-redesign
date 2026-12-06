import { useCallback, useEffect, useRef, useState } from 'react'
import './TopperGallery.css'

function TopperGallery({ items = [] }) {
  const [expandedKey, setExpandedKey] = useState(null)
  const detailRef = useRef(null)
  const closeButtonRef = useRef(null)
  const returnFocusRef = useRef(null)
  const expandedItem = items.find((item) => `${item.course}-${item.session}-${item.name}` === expandedKey)

  const closeDetails = useCallback(() => {
    setExpandedKey(null)
    requestAnimationFrame(() => returnFocusRef.current?.focus())
  }, [])

  useEffect(() => {
    if (!expandedItem) return undefined

    closeButtonRef.current?.focus()
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeDetails()
        return
      }

      if (event.key !== 'Tab') return
      const focusable = [...detailRef.current.querySelectorAll('button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])')]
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

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [closeDetails, expandedItem])

  if (!items.length) {
    return <div className="topper-empty" role="status">No topper highlights match these filters.</div>
  }

  return (
    <div className="topper-showcase" role="region" aria-label="Our toppers">
      <div className={`topper-grid ${items.length === 3 ? 'has-three-items' : ''}`} role="list">
        {items.map((item, index) => {
          const itemKey = `${item.course}-${item.session}-${item.name}`
          const rank = item.rank || item.title || item.result || 'Student achiever'
          return (
            <article className="topper-card" key={`${itemKey}-${index}`} role="listitem">
              <button
                className="topper-card-trigger"
                type="button"
                aria-label={`${item.name}, ${rank}, ${item.session}, ${item.course}. View result details.`}
                aria-haspopup="dialog"
                onClick={(event) => {
                  returnFocusRef.current = event.currentTarget
                  setExpandedKey(itemKey)
                }}
              >
                <span className="topper-photo">
                  {item.image
                    ? <img src={item.image} alt={item.imageAlt || `${item.course} achiever`} width="600" height="800" loading="lazy" decoding="async" />
                    : <span className="topper-photo-placeholder" aria-hidden="true">PC</span>}
                  <span className="topper-photo-shade" />
                  <span className="topper-course-badge">{item.course}</span>
                  {item.imageLabel && <span className="topper-image-note">{item.imageLabel}</span>}
                  <span className="topper-rank">{rank}</span>
                </span>
                <span className="topper-card-copy">
                  <span className="topper-session">{item.level} <i>·</i> {item.session}</span>
                  <strong>{item.name}</strong>
                  <span className="topper-card-link">View result details <span aria-hidden="true">↗</span></span>
                </span>
              </button>
            </article>
          )
        })}
      </div>

      {expandedItem && <div className="topper-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeDetails() }}>
        <section className="topper-modal" role="dialog" aria-modal="true" aria-labelledby="topper-modal-title" ref={detailRef}>
          <button className="topper-modal-close" type="button" ref={closeButtonRef} onClick={closeDetails} aria-label="Close topper details">×</button>
          <div className="topper-modal-photo">
            {expandedItem.image
              ? <img src={expandedItem.image} alt={expandedItem.imageAlt || `${expandedItem.course} achiever`} width="600" height="800" decoding="async" />
              : <span className="topper-photo-placeholder" aria-hidden="true">PC</span>}
            {expandedItem.imageLabel && <span className="topper-image-note">{expandedItem.imageLabel}</span>}
          </div>
          <div className="topper-modal-copy">
            <span className="topper-modal-course">{expandedItem.course} <i>·</i> {expandedItem.session}</span>
            <h2 id="topper-modal-title">{expandedItem.name}</h2>
            <p className="topper-modal-rank">{expandedItem.rank || expandedItem.title || expandedItem.result}</p>
            <p>{expandedItem.details || expandedItem.note || 'Verified result details will be added here.'}</p>
            <a className="button button-primary" href="/#contact">Join the next batch <span aria-hidden="true">→</span></a>
          </div>
        </section>
      </div>}
    </div>
  )
}

export default TopperGallery
