import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"
import { DualRule } from "@/components/dual-sun"
import { getFilm } from "@/lib/films"
import {
  formatNewsDate,
  getPost,
  newsKindLabel,
  nextPost,
  posts,
} from "@/lib/news"
import { newsPageMeta } from "@/lib/seo"

type Props = {
  params: Promise<{ slug: string }>
}

export const dynamicParams = false

export function generateStaticParams() {
  return posts.map((post) => ({ slug: post.slug }))
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const post = getPost(slug)
  if (!post) notFound()
  const film = post.film ? getFilm(post.film) : undefined
  const image = post.image ?? film?.poster
  const imageAlt = post.image
    ? post.title
    : film
      ? `${film.title} poster`
      : post.title
  return newsPageMeta(post, image, imageAlt)
}

export default async function NewsPostPage({ params }: Props) {
  const { slug } = await params
  const post = getPost(slug)
  if (!post) notFound()
  const next = nextPost(post.slug)
  const film = post.film ? getFilm(post.film) : undefined

  return (
    <article className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
      <p className="text-[0.7rem] uppercase tracking-[0.32em] text-gold">
        <Link href="/#news" className="hover:text-cream">
          News
        </Link>
        <span className="text-silver"> / {newsKindLabel[post.kind]}</span>
      </p>
      <p className="mt-4 font-mono text-xs tabular-nums text-silver">
        {formatNewsDate(post.date)}
      </p>
      <h1 className="mt-4 max-w-3xl font-heading text-5xl leading-[0.95] text-cream sm:text-6xl">
        {post.title}
      </h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-silver">{post.dek}</p>
      <DualRule className="mt-10" />
      {post.trailerVimeoId ? (
        <div className="mt-10 aspect-video w-full max-w-3xl overflow-hidden border border-cream/15 bg-black">
          <iframe
            src={`https://player.vimeo.com/video/${post.trailerVimeoId}?title=0&byline=0&portrait=0`}
            title="BONDE — official trailer"
            className="h-full w-full"
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
          />
        </div>
      ) : null}
      {post.image ? (
        <div className="relative mt-10 aspect-[2/3] w-full max-w-md overflow-hidden border border-cream/15 bg-black">
          <Image
            src={post.image}
            alt=""
            fill
            className="object-cover"
            sizes="(max-width: 768px) 100vw, 28rem"
            quality={100}
          />
        </div>
      ) : null}
      <div className="mt-10 max-w-2xl space-y-5 text-base leading-relaxed text-cream/85">
        {post.body.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      {film ? (
        <p className="mt-10">
          <Link
            href={`/work/${film.slug}`}
            className="text-[0.7rem] uppercase tracking-[0.22em] text-gold hover:text-cream"
          >
            On the slate · {film.title}
          </Link>
        </p>
      ) : null}
      <div className="mt-20 flex flex-col gap-4 border-t border-cream/10 pt-8 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[0.7rem] uppercase tracking-[0.28em] text-silver">
          Next on the board
        </p>
        <Link
          href={`/news/${next.slug}`}
          className="inline-flex h-11 items-center border border-cream/30 px-6 text-[0.7rem] uppercase tracking-[0.28em] text-cream"
        >
          {next.title} →
        </Link>
      </div>
    </article>
  )
}
