// Home page — edit the text in content/home.md.
import fs from 'node:fs'
import path from 'node:path'
import type { Metadata } from 'next'
import { marked } from 'marked'
import { getPosts } from './blog/_lib/posts'

export const metadata: Metadata = {
  title: 'Alex Roginski',
}

export default function Home() {
  // Posts with "featured: true" are listed, indented, where home.md has the "featured posts" comment.
  const featured = getPosts()
    .filter((p) => p.featured)
    .map((p) => `    - [${p.title}](/blog/${p.slug}/)`)
    .join('\n')
  const md = fs
    .readFileSync(path.join(process.cwd(), 'content', 'home.md'), 'utf8')
    .replace(/<!-- featured posts.*-->/, featured)
  return <main className="home" dangerouslySetInnerHTML={{ __html: marked.parse(md) as string }} />
}
