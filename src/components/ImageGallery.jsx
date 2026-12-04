import { useEffect, useRef, useState } from 'react'

// Sketch and image thumbnails, plus a full-size viewer with previous/next/close.
function tabLabel(image) {
  return image.source_sheet ? `${image.source_sheet} tab` : null
}

function ImageFallback({ name, large = false }) {
  return (
    <div className={`image-fallback${large ? ' image-fallback-large' : ''}`} role="img" aria-label={`${name} could not be loaded`}>
      <span aria-hidden="true">🖼</span>
      <span>Image unavailable</span>
    </div>
  )
}

// Keeps its own "failed" state, so a broken image only affects itself
function SafeImage({ image, large = false, ...props }) {
  const [failed, setFailed] = useState(false)
  if (failed) return <ImageFallback name={image.file_name} large={large} />
  return <img src={image.url} alt={image.file_name} onError={() => setFailed(true)} {...props} />
}

function ImageViewer({ images, index, onChange, onClose }) {
  const image = images[index]
  const many = images.length > 1
  const closeRef = useRef(null)

  const go = (step) => onChange((index + step + images.length) % images.length)

  // Keyboard: Esc closes, arrow keys move between images
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight' && many) onChange((index + 1) % images.length)
      else if (e.key === 'ArrowLeft' && many) onChange((index - 1 + images.length) % images.length)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [index, images.length, many, onChange, onClose])

  // Focus the close button when the viewer opens, and stop the page behind it from scrolling
  useEffect(() => {
    closeRef.current?.focus()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = previous }
  }, [])

  return (
    <div className="viewer-backdrop" onClick={onClose}>
      <div
        className="viewer"
        role="dialog"
        aria-modal="true"
        aria-label={`${image.file_name} (${index + 1} of ${images.length})`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="viewer-bar">
          <span className="viewer-title">
            {image.file_name}
            {tabLabel(image) && <span className="viewer-tab">From the {tabLabel(image)}</span>}
          </span>
          <span className="viewer-count">{index + 1} / {images.length}</span>
          <a href={image.url} target="_blank" rel="noreferrer" className="viewer-link">Open original</a>
          <button ref={closeRef} type="button" className="viewer-close" onClick={onClose} aria-label="Close viewer">
            ×
          </button>
        </div>

        <div className="viewer-stage">
          {many && (
            <button type="button" className="viewer-nav viewer-prev" onClick={() => go(-1)} aria-label="Previous image">
              ‹
            </button>
          )}
          <SafeImage key={image.id} image={image} large className="viewer-image" />
          {many && (
            <button type="button" className="viewer-nav viewer-next" onClick={() => go(1)} aria-label="Next image">
              ›
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// With many images, the gallery starts as a preview: the first one large, two small, and a "+N more" tile
// that expands the full grid in place. Short galleries always show everything.
const PREVIEW_COUNT = 3
const PREVIEW_ABOVE = 4

export default function ImageGallery({ images, emptyMessage = 'No sketches or images uploaded yet' }) {
  const [openIndex, setOpenIndex] = useState(null)
  const [expanded, setExpanded] = useState(false)
  const thumbRefs = useRef([])
  const moreRef = useRef(null)

  function close() {
    const last = openIndex
    setOpenIndex(null)
    
    requestAnimationFrame(() => thumbRefs.current[last]?.focus())
  }

  function expand() {
    setExpanded(true)
    // Keyboard users land on the first image that just appeared
    requestAnimationFrame(() => thumbRefs.current[PREVIEW_COUNT]?.focus())
  }

  function collapse() {
    setExpanded(false)
    requestAnimationFrame(() => moreRef.current?.focus())
  }

  if (images.length === 0) {
    return <div className="sketch-placeholder">{emptyMessage}</div>
  }

  const canCollapse = images.length > PREVIEW_ABOVE
  const preview = canCollapse && !expanded
  const shown = preview ? images.slice(0, PREVIEW_COUNT) : images
  const hidden = images.length - PREVIEW_COUNT

  return (
    <>
      <ul className={`sketch-grid${preview ? ' is-preview' : ''}`} aria-label="Sketches and images">
        {shown.map((image, i) => (
          <li key={image.id}>
            <button
              ref={(el) => { thumbRefs.current[i] = el }}
              type="button"
              className="thumb"
              onClick={() => setOpenIndex(i)}
              title={image.file_name}
              aria-label={`Open ${image.file_name}${tabLabel(image) ? ` from the ${tabLabel(image)}` : ''} full size`}
            >
              <SafeImage image={image} loading="lazy" />
              <span>{image.file_name}</span>
              {tabLabel(image) && <span className="thumb-tab">{tabLabel(image)}</span>}
            </button>
          </li>
        ))}
        {preview && (
          <li>
            <button
              ref={moreRef}
              type="button"
              className="sketch-more"
              onClick={expand}
              aria-expanded={false}
              aria-label={`Show all ${images.length} images`}
            >
              +{hidden} more
            </button>
          </li>
        )}
      </ul>

      {canCollapse && expanded && (
        <button type="button" className="link-like sketch-less" onClick={collapse} aria-expanded={true}>
          Show fewer
        </button>
      )}

      {openIndex !== null && (
        <ImageViewer images={images} index={openIndex} onChange={setOpenIndex} onClose={close} />
      )}
    </>
  )
}
