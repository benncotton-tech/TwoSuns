import type { Metadata } from "next"
import { Suspense } from "react"
import { SectionAlias } from "@/components/section-alias"
import { pageMeta } from "@/lib/seo"

export const metadata: Metadata = pageMeta({
  title: "News — From the Stockholm house",
  description:
    "Now, coming up, and notes from TwoSuns in Stockholm — premieres, production dates, and the occasional house letter.",
  path: "/news",
})

export default function NewsPage() {
  return (
    <Suspense fallback={null}>
      <SectionAlias hash="news" />
    </Suspense>
  )
}
