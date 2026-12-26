import { type FormEvent, useState } from 'react'
import { Logo } from './Logo'

/** Placeholder address. Swap it for a real one, or post the form to a service instead. */
const SALES_EMAIL = 'sales@foldane.example'

export function Contact() {
  const [opened, setOpened] = useState(false)

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const body = [
      `Name: ${data.get('name')}`,
      `Work email: ${data.get('email')}`,
      `Website: ${data.get('website') || 'not given'}`,
      '',
      `${data.get('message')}`,
    ].join('\n')
    window.location.href = `mailto:${SALES_EMAIL}?subject=${encodeURIComponent(
      'Payments for our business',
    )}&body=${encodeURIComponent(body)}`
    setOpened(true)
  }

  return (
    <section className="section section--dark" id="contact" aria-labelledby="contact-title">
      <div className="wrap contact">
        <div className="contact__intro">
          <h2 id="contact-title">Talk to sales about your payments</h2>
          <p>Tell us how you take payments today. These three things help us give you a useful answer:</p>
          <ul>
            <li>the payment provider you use now, if you have one</li>
            <li>roughly how much you process in a month</li>
            <li>the countries you sell in</li>
          </ul>
        </div>

        <form onSubmit={submit}>
          <div className="field">
            <label htmlFor="name">Name</label>
            <input id="name" name="name" autoComplete="name" required />
          </div>
          <div className="field">
            <label htmlFor="email">Work email</label>
            <input id="email" name="email" type="email" autoComplete="email" required />
          </div>
          <div className="field field--wide">
            <label htmlFor="website">Website (optional)</label>
            <input id="website" name="website" autoComplete="url" />
          </div>
          <div className="field field--wide">
            <label htmlFor="message">How you take payments today</label>
            <textarea id="message" name="message" rows={4} required />
          </div>
          <button type="submit" className="button">
            Email the sales team
          </button>
          <p className="form-note" role="status">
            {opened
              ? 'Your email app should now show the message. Press send there to finish.'
              : 'Opens your email app with the message filled in.'}
          </p>
        </form>
      </div>

      <footer className="footer wrap">
        <Logo />
        <nav aria-label="Footer">
          <a href="#payments">Payments</a>
          <a href="#methods">Payment methods</a>
        </nav>
        <p>© {new Date().getFullYear()} Foldane</p>
      </footer>
    </section>
  )
}
