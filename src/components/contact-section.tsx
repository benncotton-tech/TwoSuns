import dynamic from "next/dynamic"
import { HemisphereClocks } from "@/components/hemisphere-clocks"
import { PageIntro } from "@/components/page-intro"
import { site } from "@/lib/site"

const ContactForm = dynamic(
  () =>
    import("@/components/contact-form").then((mod) => ({
      default: mod.ContactForm,
    })),
  {
    loading: () => (
      <div
        className="min-h-80 animate-pulse bg-cream/5"
        aria-hidden
      />
    ),
  }
)

export function ContactSection() {
  return (
    <section
      id="contact"
      className="scroll-mt-20 border-t border-cream/10"
      aria-label="Contact"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-28">
        <div className="grid items-start gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
          <div>
            <PageIntro heading="h2" eyebrow="Contact" title="Write to Stockholm.">
              <p>
                One inbox for the house. Billy and Benjamin read it. We answer as
                people — not a no-reply machine.
              </p>
            </PageIntro>
            <p className="mt-8 font-heading text-2xl text-gold sm:text-3xl">
              <a
                href={`mailto:${site.email}`}
                className="hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/50"
              >
                {site.email}
              </a>
            </p>
            <p className="mt-3 text-sm text-silver">
              Swedish production house · Stockholm · {site.domain}
            </p>
            <div className="mt-10 sm:mt-12">
              <HemisphereClocks />
            </div>
          </div>
          <div className="border-t border-cream/15 pt-8 lg:border lg:border-cream/15 lg:p-8 lg:pt-8">
            <p className="mb-6 text-[0.65rem] uppercase tracking-[0.28em] text-silver lg:sr-only">
              The letter
            </p>
            <ContactForm />
          </div>
        </div>
      </div>
    </section>
  )
}
