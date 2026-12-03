/*
 * Blog posts are Markdown files in content/blog/. See the example post there.
 * Images go in public/blog/images/ and are linked as /public/blog/images/<file>,
 * which works in VS Code's Markdown preview and on the site.
 * To shrink images and get a ready-to-paste slideshow block, run:
 *   .\scripts\blog-images.ps1 <post-slug> C:\path\to\images\*.png
 */

import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import { Marked } from 'marked'

const POSTS_DIR = path.join(process.cwd(), 'content', 'blog')

export interface Post {
  slug: string // file name without .md — the URL is /blog/<slug>/
  title: string
  date: string // YYYY-MM-DD
  description: string
  folder: string
  draft: boolean // drafts get a page but aren't listed on /blog
  featured: boolean // "featured: true" also lists it on the home page, under Blog
  content: string
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// "/public/blog/images/a.jpg" (so VS Code's preview finds it) → "/blog/images/a.jpg" on the site
const sitePath = (src: string) => src.replace(/^\/public\//, '/')

// "## 1. Block apps (iPhone)" → id "1-block-apps-iphone", used by the heading and the outline link
const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const marked: Marked = new Marked({
  breaks: true, // a single Enter in the .md starts a new line, no blank line needed
  walkTokens(token) {
    if (token.type === 'image' || token.type === 'link') token.href = sitePath(token.href)
  },
  renderer: {
    // blank lines in the .md show as the same number of empty lines on the page
    space({ raw }) {
      const blank = raw.split('\n').length - 2
      return blank > 0 ? `<div style="height:${blank * 1.6}em"></div>` : ''
    },
    heading({ tokens, depth, text }) {
      return `<h${depth} id="${slug(text)}">${this.parser.parseInline(tokens)}</h${depth}>\n`
    },
    // ```slideshow
    // /public/blog/images/a.jpg | Caption
    // ```
    code({ text, lang }) {
      if (lang !== 'slideshow') return false // normal code block
      const slides = text
        .split('\n')
        .filter((line) => line.trim())
        .map((line) => {
          const [src, ...caption] = line.split('|')
          const cap = caption.join('|').trim()
          return `<figure><img src="${esc(sitePath(src.trim()))}" alt="${esc(cap)}" loading="lazy">${
            cap ? `<figcaption>${marked.parseInline(cap)}</figcaption>` : ''
          }</figure>`
        })
      // Plain HTML, so the small scripts are inline handlers: the arrows scroll by one slide,
      // and scrolling (arrows or a swipe) updates the "3 / 10" counter.
      const strip = `this.closest('.slideshow').querySelector('.slides')`
      const arrow = (dir: number, label: string, char: string) =>
        `<button type="button" aria-label="${label}" onclick="var s=${strip};s.scrollBy({left:${dir}*s.clientWidth,behavior:'smooth'})">${char}</button>`
      const count = `this.closest('.slideshow').querySelector('.slide-count').textContent=Math.round(this.scrollLeft/this.clientWidth)+1+' / ${slides.length}'`
      return `<div class="slideshow"><div class="slide-nav">${arrow(-1, 'Previous step', '‹')}<span class="slide-count">1 / ${
        slides.length
      }</span>${arrow(1, 'Next step', '›')}</div><div class="slides" onscroll="${count}">${slides.join('')}</div></div>`
    },
  },
})

/** Every .md file in content/blog, drafts included, newest first. */
export function getAllPosts(): Post[] {
  if (!fs.existsSync(POSTS_DIR)) return []
  return fs
    .readdirSync(POSTS_DIR)
    .filter((file) => file.endsWith('.md'))
    .flatMap((file): Post[] => {
      const { data, content } = matter(fs.readFileSync(path.join(POSTS_DIR, file), 'utf8'))
      const date = data.date instanceof Date ? data.date.toISOString().slice(0, 10) : String(data.date ?? '')
      return [{
        slug: file.replace(/\.md$/, ''),
        title: String(data.title ?? file),
        date,
        description: String(data.description ?? ''),
        folder: String(data.folder ?? ''),
        draft: data.draft !== false, // a post without "draft: false" is a draft
        featured: data.featured === true,
        content,
      }]
    })
    .sort((a, b) => b.date.localeCompare(a.date))
}

/** Posts listed on /blog (draft: false). */
export const getPosts = () => getAllPosts().filter((p) => !p.draft)

export const getPost = (slug: string) => getAllPosts().find((p) => p.slug === slug)

export const renderMarkdown = (md: string) => marked.parse(md) as string

/** The post's ## and ### headings, for the outline sidebar. */
export const getOutline = (md: string) =>
  marked
    .lexer(md)
    .flatMap((t) => (t.type === 'heading' && (t.depth === 2 || t.depth === 3) ? [t] : []))
    .map((t) => ({ id: slug(t.text), text: t.text.replace(/[*_`]/g, ''), depth: t.depth as number }))

/** "November 29, 2026" */
export const formatDate = (date: string) =>
  date ? new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: date.startsWith(String(new Date().getFullYear())) ? undefined : 'numeric',
    timeZone: 'UTC',
  }) : ''
