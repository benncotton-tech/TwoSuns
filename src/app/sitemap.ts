import type { MetadataRoute } from "next"
import { films } from "@/lib/films"
import { posts } from "@/lib/news"
import { absoluteUrl } from "@/lib/seo"

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date()

  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/work",
    "/news",
    "/about",
    "/contact",
    "/merch",
  ].map((path) => ({
    url: absoluteUrl(path || "/"),
    lastModified: now,
    changeFrequency: path === "" ? "weekly" : "monthly",
    priority: path === "" ? 1 : path === "/work" || path === "/about" ? 0.9 : 0.7,
  }))

  const filmRoutes: MetadataRoute.Sitemap = films.map((film) => ({
    url: absoluteUrl(`/work/${film.slug}`),
    lastModified: now,
    changeFrequency: "monthly",
    priority: 0.8,
  }))

  const newsRoutes: MetadataRoute.Sitemap = posts.map((post) => ({
    url: absoluteUrl(`/news/${post.slug}`),
    lastModified: new Date(`${post.date}T12:00:00Z`),
    changeFrequency: "monthly",
    priority: 0.6,
  }))

  return [...staticRoutes, ...filmRoutes, ...newsRoutes]
}
