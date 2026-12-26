import { useId, useState } from 'react'

type Status = 'Paid' | 'Authorised' | 'Refunded' | 'Declined'

interface Payment {
  order: string
  customer: string
  amount: number
  method: string
  status: Status
  time: string
  steps: { label: string; time: string }[]
}

const PAYMENTS: Payment[] = [
  {
    order: '10482',
    customer: 'Oskar Lindahl',
    amount: 84.5,
    method: 'Card ending 4417',
    status: 'Paid',
    time: '14:32',
    steps: [
      { label: 'Approved by the bank', time: '14:31' },
      { label: 'Captured', time: '14:32' },
      { label: 'Added to Friday’s payout', time: '14:32' },
    ],
  },
  {
    order: '10481',
    customer: 'Meret Vogel',
    amount: 219,
    method: 'Bank transfer',
    status: 'Paid',
    time: '14:18',
    steps: [
      { label: 'Approved in the bank’s app', time: '14:17' },
      { label: 'Money received', time: '14:18' },
      { label: 'Added to Friday’s payout', time: '14:18' },
    ],
  },
  {
    order: '10480',
    customer: 'Joana Pires',
    amount: 36.9,
    method: 'Mobile wallet',
    status: 'Authorised',
    time: '13:56',
    steps: [
      { label: 'Confirmed by fingerprint', time: '13:55' },
      { label: 'Approved by the bank', time: '13:56' },
      { label: 'Waiting for you to ship', time: 'Now' },
    ],
  },
  {
    order: '10479',
    customer: 'Timo Aalto',
    amount: 142.25,
    method: 'Card ending 0932',
    status: 'Declined',
    time: '13:41',
    steps: [
      { label: 'Sent to the bank', time: '13:41' },
      { label: 'Declined: card expired', time: '13:41' },
    ],
  },
  {
    order: '10478',
    customer: 'Camille Rey',
    amount: 58,
    method: 'Card ending 7705',
    status: 'Paid',
    time: '13:20',
    steps: [
      { label: 'Approved by the bank', time: '13:19' },
      { label: 'Captured', time: '13:20' },
      { label: 'Added to Friday’s payout', time: '13:20' },
    ],
  },
  {
    order: '10477',
    customer: 'Piotr Zając',
    amount: 312.4,
    method: 'Bank transfer',
    status: 'Refunded',
    time: '12:47',
    steps: [
      { label: 'Approved in the bank’s app', time: '09:12' },
      { label: 'Money received', time: '09:13' },
      { label: 'Refunded in full', time: '12:47' },
    ],
  },
]

const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' })

function StatusTag({ status }: { status: Status }) {
  return <span className={`status status--${status.toLowerCase()}`}>{status}</span>
}

/** The product itself: a working list that can be searched, opened and refunded. */
export function Payments() {
  const searchId = useId()
  const [payments, setPayments] = useState(PAYMENTS)
  const [search, setSearch] = useState('')
  const [openOrder, setOpenOrder] = useState(PAYMENTS[0].order)

  const term = search.trim().toLowerCase()
  const shown = payments.filter((p) =>
    [p.order, p.customer, p.method, p.status, euros.format(p.amount)].some((value) =>
      value.toLowerCase().includes(term),
    ),
  )
  const open = payments.find((p) => p.order === openOrder)!

  const refund = () =>
    setPayments((all) =>
      all.map((p) =>
        p.order === open.order
          ? {
              ...p,
              status: 'Refunded',
              steps: [...p.steps.slice(0, 2), { label: 'Refunded in full', time: 'Now' }],
            }
          : p,
      ),
    )

  return (
    <section className="section section--light" id="payments" aria-labelledby="payments-title">
      <div className="wrap">
        <div className="section__head">
          <h2 id="payments-title">Every payment, refund and payout in one list</h2>
          <p>
            Search by order, customer or amount. Open a payment to see each step it went through,
            and refund it from the same screen.
          </p>
        </div>

        <div className="app">
          <div className="app__list">
            <div className="app__bar">
              <h3>Payments today</h3>
              <label className="visually-hidden" htmlFor={searchId}>
                Search payments
              </label>
              <input
                id={searchId}
                type="search"
                placeholder="Search payments"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <ul>
              {shown.map((p) => (
                <li key={p.order}>
                  <button
                    type="button"
                    className="row"
                    aria-pressed={p.order === openOrder}
                    onClick={() => setOpenOrder(p.order)}
                  >
                    <span className="row__who">
                      <strong>{p.customer}</strong>
                      <span>Order {p.order}</span>
                    </span>
                    <span className="row__method">{p.method}</span>
                    <StatusTag status={p.status} />
                    <span className="row__amount">{euros.format(p.amount)}</span>
                  </button>
                </li>
              ))}
            </ul>
            {shown.length === 0 && (
              <p className="app__empty">No payment matches “{search}”. Try an order number.</p>
            )}
          </div>

          <div className="app__detail" aria-live="polite">
            <p className="app__order">Order {open.order}</p>
            <p className="app__amount">{euros.format(open.amount)}</p>
            <StatusTag status={open.status} />
            <dl>
              <div>
                <dt>Customer</dt>
                <dd>{open.customer}</dd>
              </div>
              <div>
                <dt>Method</dt>
                <dd>{open.method}</dd>
              </div>
            </dl>
            <ol className="steps">
              {open.steps.map((step) => (
                <li key={step.label}>
                  <span>{step.label}</span>
                  <time>{step.time}</time>
                </li>
              ))}
            </ol>
            {open.status === 'Paid' && (
              <button type="button" className="button button--outline" onClick={refund}>
                Refund {euros.format(open.amount)}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
