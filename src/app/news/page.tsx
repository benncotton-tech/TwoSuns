import type { Metadata } from "next"
import { Suspense } from "react"
import { SectionAlias } from "@/components/section-alias"
import { pageMeta } from "@/lib/seo"

export const metadata: Metadata = pageMeta({
  title: "News — From the Stockholm house",
  description:
    "Premieres, production dates, and notes from TwoSuns — Swedish drama and narrative film production in Stockholm.",
  path: "/news",
})

export default function NewsPage() {
  return (
    <Suspense fallback={null}>
      <SectionAlias hash="news" />
    </Suspense>
  )
}
