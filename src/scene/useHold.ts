import { useEffect, useRef } from 'react'

const INTERACTIVE = 'a, button, input, textarea, select, label, [role="button"], [data-no-hold]'

/**
 * True while the pointer or the space bar is held down. Listens on the window so
 * it also works through page content laid over the canvas, but ignores controls.
 */
export function useHold() {
  const held = useRef(false)

  useEffect(() => {
    const isControl = (e: Event) => e.target instanceof Element && !!e.target.closest(INTERACTIVE)
    const press = (e: PointerEvent) => {
      if (e.isPrimary && e.button === 0 && !isControl(e)) held.current = true
    }
    const keyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || isControl(e)) return
      e.preventDefault()
      held.current = true
    }
    const keyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') held.current = false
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
    window.addEventListener('keyup', keyUp)
    window.addEventListener('contextmenu', contextMenu)
    return () => {
      window.removeEventListener('pointerdown', press)
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('blur', release)
      window.removeEventListener('keydown', keyDown)
      window.removeEventListener('keyup', keyUp)
      window.removeEventListener('contextmenu', contextMenu)
    }
  }, [])

  return held
}
