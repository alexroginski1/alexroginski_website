// /experimental — the old typewriter home page.
import type { Metadata } from 'next'
import HomeClient from './HomeClient'

export const metadata: Metadata = {
  title: 'Experimental',
}

export default function Experimental() {
  return <HomeClient />
}
