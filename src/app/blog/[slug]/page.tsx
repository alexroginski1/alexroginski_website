// /blog/<slug> — one post, from content/blog/<slug>.md
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Footer from '@/components/Footer'
import { formatDate, getAllPosts, getOutline, getPost, renderMarkdown } from '../_lib/posts'

export const dynamicParams = false

// Every .md file gets a page, drafts included (they're just not listed on /blog).
// A static export needs at least one page, so with no files a placeholder 404 is built.
export function generateStaticParams() {
  const posts = getAllPosts()
  return posts.length ? posts.map((p) => ({ slug: p.slug })) : [{ slug: '_none' }]
}

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = getPost((await params).slug)
  return post ? { title: post.title, description: post.description } : {}
}

export default async function BlogPost({ params }: Props) {
  const post = getPost((await params).slug)
  if (!post) notFound()
  const outline = getOutline(post.content)

  return (
    <>
      {outline.length > 0 && (
        <nav className="blog-outline" aria-label="Outline">
          {outline.map((h) => (
            <a key={h.id} href={`#${h.id}`} className={h.depth === 3 ? 'sub' : undefined}>{h.text}</a>
          ))}
        </nav>
      )}
      <main className="blog">
        <Link href="/blog/" className="std-back-link">← All posts</Link>
        <h1>{post.title}</h1>
        <small>{formatDate(post.date)}</small>
        <article dangerouslySetInnerHTML={{ __html: renderMarkdown(post.content) }} />
      </main>
      <Footer />
    </>
  )
}
