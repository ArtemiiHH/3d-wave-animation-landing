import { useEffect, useRef } from 'react'

/** The part of the page where a press starts the ride. */
const AREA = '[data-hold-area]'
/** A button that starts it too, so that it also works from the keyboard. */
const BUTTON = '[data-hold]'
const CONTROLS = 'a, button, input, textarea, select, label, [role="button"], [data-no-hold]'

/** True while the hero, or its hold button, is held down. Other controls are left alone. */
export function useHold() {
  const held = useRef(false)

  useEffect(() => {
    const inside = (e: Event, selector: string) =>
      e.target instanceof Element && !!e.target.closest(selector)
    const press = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return
      if (inside(e, BUTTON) || (inside(e, AREA) && !inside(e, CONTROLS))) held.current = true
    }
    const keyDown = (e: KeyboardEvent) => {
      if ((e.code !== 'Space' && e.code !== 'Enter') || !inside(e, BUTTON)) return
      e.preventDefault()
      held.current = true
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
    window.addEventListener('keydown', keyDown)
    window.addEventListener('keyup', release)
    window.addEventListener('contextmenu', contextMenu)
    return () => {
      window.removeEventListener('pointerdown', press)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('blur', release)
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', release)
      window.removeEventListener('contextmenu', contextMenu)
    }
  }, [])

  return held
}
