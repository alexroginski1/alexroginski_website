// /blog — not linked from the home page.
import type { Metadata } from 'next'
import Link from 'next/link'
import Footer from '@/components/Footer'
import { getPosts } from './_lib/posts'

export const metadata: Metadata = { title: 'Blog' }

export default function BlogIndex() {
  const posts = getPosts()
  // "thoughts" first, then the rest in post order
  const folders = [...new Set(posts.map((p) => p.folder))].sort((a, b) => Number(b === 'thoughts') - Number(a === 'thoughts'))

  return (
    <>
      <main className="blog">
        <Link href="/" className="std-back-link">← Alex Roginski</Link>
        <h1>Blog</h1>
        {posts.length === 0 && <p>Nothing here yet.</p>}
        {folders.map((folder) => (
          <section key={folder}>
            {folder && <h2>{folder}</h2>}
            {posts
              .filter((p) => p.folder === folder)
              .map((p) => (
                <Link key={p.slug} href={`/blog/${p.slug}/`} className="blog-item">
                  <strong>{p.title}</strong>
                  {p.description && <span>{p.description}</span>}
                </Link>
              ))}
          </section>
        ))}
      </main>
      <Footer />
    </>
  )
}
