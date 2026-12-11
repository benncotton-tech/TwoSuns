import type { Metadata } from "next"
import { Suspense } from "react"
import { SectionAlias } from "@/components/section-alias"
import { pageMeta } from "@/lib/seo"

export const metadata: Metadata = pageMeta({
  title: "Work — Swedish drama and narrative films",
  description:
    "The TwoSuns slate: Swedish drama and narrative shorts from Stockholm and Gotland, and BONDE, the next feature going into production in Sweden.",
  path: "/work",
})

export default function WorkPage() {
  return (
    <Suspense fallback={null}>
      <SectionAlias hash="work" />
    </Suspense>
  )
}
