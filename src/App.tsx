import { useEffect, useState } from 'react'
import Nav from './components/Nav'
import Hero from './components/Hero'
import ModelsSection from './components/ModelsSection'
import Footer from './components/Footer'
import { initScroll } from './lib/scroll'

export default function App() {
  useEffect(() => initScroll(), [])

  // selected model: shared by the models section and the fullscreen menu
  const [selected, setSelected] = useState(0)

  return (
    <div className="relative min-h-screen bg-bg">
      <Nav onSelectModel={setSelected} />
      <Hero />
      <ModelsSection selected={selected} setSelected={setSelected} />
      <Footer onSelectModel={setSelected} />
    </div>
  )
}
