import { Component, type ReactNode, Suspense, lazy, useCallback, useRef, useState } from 'react'
import { HoldRing, type HoldRingHandle } from './HoldRing'
import { Logo } from './Logo'
import { RideWords, type RideWordsHandle } from './RideWords'

// The 3D scene is by far the heaviest part, so the words do not wait for it.
const HeroCanvas = lazy(() => import('../scene/HeroCanvas'))

/** Without WebGL the hero keeps its plain dark ground. */
class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function Hero() {
  const [riding, setRiding] = useState(false)
  const ring = useRef<HoldRingHandle>(null)
  const words = useRef<RideWordsHandle>(null)
  const lastPart = useRef(0)
  const followRide = useCallback((part: number, racingFor: number) => {
    ring.current?.fill(part)
    // No words on the way back.
    words.current?.show(part >= lastPart.current ? racingFor : -1)
    lastPart.current = part
  }, [])

  return (
    <section className="hero" data-hold-area data-riding={riding || undefined} aria-labelledby="hero-title">
      <SceneBoundary>
        <Suspense fallback={null}>
          <HeroCanvas onRide={setRiding} onElapsed={followRide} />
        </Suspense>
      </SceneBoundary>

      <header className="nav wrap">
        <a href="/" aria-label="Foldane home">
          <Logo />
        </a>
        <nav aria-label="Main">
          <a href="#payments">Payments</a>
          <a href="#methods">Payment methods</a>
          <a className="button button--small" href="#contact">
            See demo
          </a>
        </nav>
      </header>

      <div className="hero__copy wrap">
        <h1 id="hero-title">Online payments, from checkout to payout</h1>
        <p>
          Foldane takes card, wallet and bank transfer payments through one integration, and shows
          every charge, refund and payout in one place.
        </p>
        <div className="actions">
          <a className="button" href="#contact">
            See demo
          </a>
          <a className="button button--quiet" href="#payments">
            See the dashboard
          </a>
        </div>
      </div>

      <RideWords ref={words} />

      <HoldRing ref={ring} />
    </section>
  )
}
