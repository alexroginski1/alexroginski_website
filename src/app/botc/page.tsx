/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * Route: /botc — a no-storyteller helper for Blood on the Clocktower
 * (Trouble Brewing only). All BOTC code lives in this directory.
 */
import type { Metadata, Viewport } from 'next'
import BotcApp from './_components/BotcApp'

export const metadata: Metadata = {
  title: 'BOTC Helper',
  description: 'Play Blood on the Clocktower (Trouble Brewing) without a storyteller — the app runs the night for you.',
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#1c1917',
}

export default function BotcPage() {
  return <BotcApp />
}
