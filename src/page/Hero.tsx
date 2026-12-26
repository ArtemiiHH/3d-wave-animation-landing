import { Component, type ReactNode, Suspense, lazy, useState } from 'react'
import { Logo } from './Logo'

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

  return (
    <section className="hero" data-hold-area data-riding={riding || undefined} aria-labelledby="hero-title">
      <SceneBoundary>
        <Suspense fallback={null}>
          <HeroCanvas onRide={setRiding} />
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
            Talk to sales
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
            Talk to sales
          </a>
          <a className="button button--quiet" href="#payments">
            See the dashboard
          </a>
        </div>
      </div>

      <div className="hero__foot wrap">
        <button type="button" className="hold" data-hold>
          <span className="hold__ball" aria-hidden="true" />
          Press and hold to follow a payment
        </button>
      </div>
    </section>
  )
}
