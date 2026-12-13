import type { Metadata } from "next"
import type { Film } from "@/lib/films"
import type { NewsPost } from "@/lib/news"
import { house, site, social } from "@/lib/site"

const DEFAULT_OG = "/og.jpg"

export function absoluteUrl(path = "/") {
  if (path.startsWith("http://") || path.startsWith("https://")) return path
  const normalized = path.startsWith("/") ? path : `/${path}`
  return `${site.url}${normalized === "/" ? "" : normalized}`
}

export function runtimeToIso8601(runtime: string): string | undefined {
  const match = runtime.trim().match(/^(\d+)\s*min$/i)
  if (!match) return undefined
  return `PT${match[1]}M`
}

type PageMetaInput = {
  title: string
  description: string
  path: string
  /** Absolute title — skips the root `%s · TwoSuns` template. */
  absoluteTitle?: boolean
  image?: string
  imageAlt?: string
  type?: "website" | "article"
}

/** Shared title, description, canonical, Open Graph, and Twitter card. */
export function pageMeta({
  title,
  description,
  path,
  absoluteTitle = false,
  image = DEFAULT_OG,
  imageAlt = site.name,
  type = "website",
}: PageMetaInput): Metadata {
  const resolvedTitle = absoluteTitle
    ? title
    : title.includes(site.name)
      ? title
      : `${title} · ${site.name}`

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: {
      canonical: absoluteUrl(path),
    },
    openGraph: {
      title: resolvedTitle,
      description,
      url: absoluteUrl(path),
      siteName: site.name,
      locale: "en_SE",
      type,
      images: [
        {
          url: image,
          alt: imageAlt,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: resolvedTitle,
      description,
      images: [image],
    },
  }
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site.name,
    url: site.url,
    email: site.email,
    description: site.description,
    slogan: site.tagline,
    logo: absoluteUrl("/twosuns-logo.png"),
    image: absoluteUrl(DEFAULT_OG),
    sameAs: social.map((link) => link.href),
    address: {
      "@type": "PostalAddress",
      addressLocality: house.city,
      addressCountry: "SE",
    },
    areaServed: {
      "@type": "Place",
      name: "Worldwide",
    },
  }
}

function creditValue(film: Film, label: string) {
  return film.credits?.find(
    (row) => row.label.toLowerCase() === label.toLowerCase(),
  )?.value
}

function peopleFromCredit(value: string | undefined) {
  if (!value) return undefined
  return value.split(/\s*&\s*|\s*,\s*/).map((name) => ({
    "@type": "Person" as const,
    name: name.trim(),
  }))
}

/** Movie JSON-LD from film data already on the slate — no invented claims. */
export function movieJsonLd(film: Film) {
  const duration = runtimeToIso8601(film.runtime)
  const director = peopleFromCredit(creditValue(film, "Director"))
  const producers =
    peopleFromCredit(creditValue(film, "Producers")) ??
    peopleFromCredit(creditValue(film, "Producer"))
  const cast = peopleFromCredit(creditValue(film, "Cast"))

  return {
    "@context": "https://schema.org",
    "@type": "Movie",
    name: film.title,
    url: absoluteUrl(`/work/${film.slug}`),
    image: absoluteUrl(film.poster),
    description: film.logline,
    dateCreated: film.year,
    ...(duration ? { duration } : {}),
    genre:
      film.format === "Short" ? ["Drama", "Short film"] : ["Drama", "Feature film"],
    productionCompany: {
      "@type": "Organization",
      name: site.name,
      url: site.url,
      address: {
        "@type": "PostalAddress",
        addressLocality: house.city,
        addressCountry: "SE",
      },
    },
    ...(film.location && film.location !== "TBC"
      ? {
          locationCreated: {
            "@type": "Place",
            name: film.location,
          },
        }
      : {}),
    ...(director ? { director } : {}),
    ...(producers ? { producer: producers } : {}),
    ...(cast ? { actor: cast } : {}),
  }
}

export function filmPageMeta(film: Film): Metadata {
  const placeNote =
    film.location && film.location !== "TBC" ? `, ${film.location}` : ""
  const formatLabel =
    film.format === "Short"
      ? "Swedish drama short"
      : film.format === "Feature"
        ? "Swedish drama feature"
        : film.format

  const title =
    film.location === "United States"
      ? `${film.title} — drama short`
      : `${film.title} — ${formatLabel}${placeNote}`

  const description = `${film.logline} A narrative ${film.format.toLowerCase()} from TwoSuns, the Stockholm house for Swedish drama and narrative film.`

  return pageMeta({
    title,
    description,
    path: `/work/${film.slug}`,
    image: film.poster,
    imageAlt: `${film.title} poster`,
  })
}

export function newsPageMeta(
  post: NewsPost,
  image?: string,
  imageAlt?: string,
): Metadata {
  return pageMeta({
    title: post.title,
    description: post.dek,
    path: `/news/${post.slug}`,
    image: image ?? DEFAULT_OG,
    imageAlt: imageAlt ?? post.title,
    type: "article",
  })
}
