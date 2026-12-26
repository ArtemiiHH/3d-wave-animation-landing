import { Contact } from './page/Contact'
import { Hero } from './page/Hero'
import { Methods } from './page/Methods'
import { Payments } from './page/Payments'

export default function App() {
  return (
    <>
      <a className="skip-link" href="#payments">
        Skip to content
      </a>
      <main>
        <Hero />
        <Payments />
        <Methods />
        <Contact />
      </main>
    </>
  )
}
