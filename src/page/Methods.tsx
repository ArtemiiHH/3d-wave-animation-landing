import { useState } from 'react'
import { Routes } from './Routes'

const METHODS = [
  {
    id: 'card',
    name: 'Cards',
    summary: 'Charge at checkout, or capture the amount when you ship.',
    steps: [
      'The customer enters their card at your checkout.',
      'Their bank approves the amount, and asks them to confirm it if needed.',
      'You capture the payment, and it joins your next payout.',
    ],
    end: 'Card network',
  },
  {
    id: 'wallet',
    name: 'Mobile wallets',
    summary: 'The customer pays with the card already saved on their phone.',
    steps: [
      'The customer picks their wallet at your checkout.',
      'They confirm with a face, a fingerprint or a passcode.',
      'The payment runs as a card payment, and your refunds work the same way.',
    ],
    end: 'Wallet',
  },
  {
    id: 'bank',
    name: 'Bank transfers',
    summary: 'Money moves straight from the customer’s account to yours.',
    steps: [
      'The customer chooses their bank at your checkout.',
      'They approve the transfer in their bank’s own app.',
      'Foldane matches the money to the order and marks it paid.',
    ],
    end: 'Bank',
  },
]

/** One checkout, three routes: choosing a method sends a payment down its lane. */
export function Methods() {
  const [chosen, setChosen] = useState(METHODS[0])

  return (
    <section className="section section--green" id="methods" aria-labelledby="methods-title">
      <div className="wrap">
        <div className="section__head">
          <h2 id="methods-title">One integration for cards, wallets and bank transfers</h2>
          <p>Your checkout connects to Foldane once. Each payment then takes its own route.</p>
        </div>

        <Routes ends={METHODS.map((m) => m.end)} chosen={METHODS.indexOf(chosen)} />

        <div className="methods">
          <div className="methods__list" role="group" aria-label="Payment method">
            {METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={m === chosen}
                onClick={() => setChosen(m)}
              >
                <strong>{m.name}</strong>
                <span>{m.summary}</span>
              </button>
            ))}
          </div>
          <ol className="methods__steps" aria-live="polite">
            {chosen.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
