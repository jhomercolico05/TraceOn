import { useEffect, useMemo, useRef, useState } from 'react'
import { WebView } from 'react-native-webview'

import { buildCampusMapHtml } from './campusMapHtml'

/**
 * Native version of the campus map. The same Leaflet document used on web is
 * displayed in a WebView, so iOS and Android get the identical OSM map in
 * Expo Go without adding a native map SDK.
 *
 * The HTML is built once and later changes are injected, so the map does not
 * reload when reports finish loading.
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
  const webviewRef = useRef(null)
  const [ready, setReady] = useState(false)
  const html = useMemo(
    () => buildCampusMapHtml({ campus, buildings, items, filter, pickMode, pin }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  const itemsKey = JSON.stringify(items)

  const run = (script) => {
    webviewRef.current?.injectJavaScript(`${script}; true;`)
  }

  useEffect(() => {
    if (!ready) return
    run(`window.traceonSetFilter(${JSON.stringify(String(filter).toLowerCase())})`)
  }, [filter, ready])

  useEffect(() => {
    if (!ready) return
    run(`window.traceonSetItems(${itemsKey})`)
  }, [itemsKey, ready])

  useEffect(() => {
    if (!ready) return
    run(`window.traceonSetSelected(${JSON.stringify(selectedId || '')})`)
  }, [ready, selectedId])

  useEffect(() => {
    if (!ready || !focusId) return
    run(`window.traceonSetFocus(${JSON.stringify(focusId)})`)
  }, [focusId, ready])

  useEffect(() => {
    if (!ready) return
    run(
      `window.traceonSetPin(${JSON.stringify(pin?.lat ?? null)}, ${JSON.stringify(
        pin?.lng ?? null,
      )})`,
    )
  }, [ready, pin])

  const handleMessage = (event) => {
    let data
    try {
      data = JSON.parse(event.nativeEvent.data)
    } catch (error) {
      return
    }

    if (!data || data.source !== 'traceon-map') return

    if (data.type === 'ready') {
      setReady(true)
    } else if (data.type === 'select') {
      onSelect?.(data.id ?? null, { x: data.x, y: data.y })
    } else if (data.type === 'pick') {
      onPick?.({ lat: data.lat, lng: data.lng })
    }
  }

  return (
    <WebView
      ref={webviewRef}
      source={{ html }}
      originWhitelist={['*']}
      onMessage={handleMessage}
      javaScriptEnabled
      domStorageEnabled
      setSupportMultipleWindows={false}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      style={{ flex: 1, backgroundColor: '#EFEDE2' }}
      containerStyle={{ flex: 1, backgroundColor: '#EFEDE2' }}
    />
  )
}
