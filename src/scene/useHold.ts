import { useEffect, useRef } from 'react'

/** The part of the page where a press starts the ride. */
const AREA = '[data-hold-area]'
const CONTROLS = 'a, button, input, textarea, select, label, [role="button"], [data-no-hold]'

/** True while the hero is held down. Links and buttons on it are left alone. */
export function useHold() {
  const held = useRef(false)

  useEffect(() => {
    const inside = (e: Event, selector: string) =>
      e.target instanceof Element && !!e.target.closest(selector)
    const press = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return
      if (inside(e, AREA) && !inside(e, CONTROLS)) held.current = true
    }
    const release = () => {
      held.current = false
    }
    // Long-pressing on touch screens would otherwise open the context menu.
    const contextMenu = (e: Event) => {
      if (held.current) e.preventDefault()
    }
    window.addEventListener('pointerdown', press)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    window.addEventListener('blur', release)
    window.addEventListener('contextmenu', contextMenu)
    return () => {
      window.removeEventListener('pointerdown', press)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('blur', release)
      window.removeEventListener('contextmenu', contextMenu)
    }
  }, [])

  return held
}
