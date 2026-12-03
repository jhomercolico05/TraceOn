import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { buildCampusMapHtml } from './campusMapHtml'

/**
 * Web version of the campus map. Leaflet runs inside a small self-contained
 * iframe so its CSS cannot leak into the app, and the app talks to it through
 * postMessage.
 *
 * The document is built once; later prop changes are pushed into the iframe so
 * the map never reloads (which would reset the viewport and pins).
 */
export default function CampusMap({
  campus,
  buildings,
  items = [],
  filter = 'All',
  selectedId,
  focusId,
  onSelect,
  pickMode = false,
  pin = null,
  onPick,
}) {
  const frameRef = useRef(null)
  const [ready, setReady] = useState(false)
  const initialHtml = useMemo(
    () => buildCampusMapHtml({ campus, buildings, items, filter, pickMode, pin }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const itemsKey = JSON.stringify(items)

  const post = useCallback((payload) => {
    const frame = frameRef.current
    if (!frame?.contentWindow) return
    frame.contentWindow.postMessage(payload, '*')
  }, [])

  useEffect(() => {
    function handleMessage(event) {
      const frame = frameRef.current
      if (!frame?.contentWindow) return

      const data = event.data
      if (!data || data.source !== 'traceon-map') return

      if (data.type === 'ready') {
        setReady(true)
      } else if (data.type === 'select') {
        onSelect?.(data.id ?? null, { x: data.x, y: data.y })
      } else if (data.type === 'pick') {
        onPick?.({ lat: data.lat, lng: data.lng })
      }
    }

    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [onSelect, onPick])

  useEffect(() => {
    if (!ready) return
    post({ type: 'filter', filter: String(filter).toLowerCase() })
  }, [filter, post, ready])

  useEffect(() => {
    if (!ready) return
    post({ type: 'items', items: JSON.parse(itemsKey) })
  }, [itemsKey, post, ready])

  useEffect(() => {
    if (!ready) return
    post({ type: 'select', id: selectedId })
  }, [post, ready, selectedId])

  useEffect(() => {
    if (!ready || !focusId) return
    post({ type: 'focus', id: focusId })
  }, [focusId, post, ready])

  useEffect(() => {
    if (!ready) return
    post({ type: 'pin', lat: pin?.lat ?? null, lng: pin?.lng ?? null })
  }, [post, ready, pin])

  return (
    <iframe
      ref={frameRef}
      title="CvSU Main Campus map"
      srcDoc={initialHtml}
      style={{ border: 0, width: '100%', height: '100%', display: 'block' }}
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
    />
  )
}
