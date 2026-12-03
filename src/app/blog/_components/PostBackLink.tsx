'use client'
// Back link on a post: goes home if the visitor came from the home page, otherwise to /blog.
import { useEffect, useState } from 'react'
import Link from 'next/link'

export default function PostBackLink() {
  const [fromHome, setFromHome] = useState(false)

  useEffect(() => {
    if (!document.referrer) return
    const ref = new URL(document.referrer)
    setFromHome(ref.origin === location.origin && ref.pathname === '/')
  }, [])

  return fromHome ? (
    <Link href="/" className="std-back-link">← Alex Roginski</Link>
  ) : (
    <Link href="/blog/" className="std-back-link">← All posts</Link>
  )
}
