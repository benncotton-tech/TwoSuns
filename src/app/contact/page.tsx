import type { Metadata } from "next"
import { Suspense } from "react"
import { SectionAlias } from "@/components/section-alias"
import { pageMeta } from "@/lib/seo"
import { site } from "@/lib/site"

export const metadata: Metadata = pageMeta({
  title: "Contact — Write to Stockholm",
  description: `Reach TwoSuns in Stockholm — Swedish drama and narrative film production. One inbox at ${site.email} for new projects, festivals, press, and merch.`,
  path: "/contact",
})

export default function ContactPage() {
  return (
    <Suspense fallback={null}>
      <SectionAlias hash="contact" />
    </Suspense>
  )
}
