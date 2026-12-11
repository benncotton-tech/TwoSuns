import type { Metadata } from "next"
import { Suspense } from "react"
import { SectionAlias } from "@/components/section-alias"
import { pageMeta } from "@/lib/seo"

export const metadata: Metadata = pageMeta({
  title: "Work — Swedish films from Stockholm",
  description:
    "The TwoSuns slate: Swedish short films from Stockholm and Gotland, and BONDE, the next feature going into production in Sweden.",
  path: "/work",
})

export default function WorkPage() {
  return (
    <Suspense fallback={null}>
      <SectionAlias hash="work" />
    </Suspense>
  )
}
