import type { Metadata } from "next"
import { Suspense } from "react"
import { SectionAlias } from "@/components/section-alias"
import { pageMeta } from "@/lib/seo"
import { site } from "@/lib/site"

export const metadata: Metadata = pageMeta({
  title: "About — Drama and narrative film production in Stockholm",
  description: site.description,
  path: "/about",
})

export default function AboutPage() {
  return (
    <Suspense fallback={null}>
      <SectionAlias hash="about" />
    </Suspense>
  )
}
