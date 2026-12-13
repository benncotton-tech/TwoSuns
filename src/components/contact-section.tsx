import dynamic from "next/dynamic"
import { HemisphereClocks } from "@/components/hemisphere-clocks"
import { PageIntro } from "@/components/page-intro"
import { site, social } from "@/lib/site"

const ContactForm = dynamic(
  () =>
    import("@/components/contact-form").then((mod) => ({
      default: mod.ContactForm,
    })),
  {
    loading: () => (
      <div
        className="space-y-4"
        aria-busy="true"
        aria-live="polite"
      >
        <p className="sr-only">Loading the letter</p>
        <div className="h-11 animate-pulse bg-cream/5" />
        <div className="h-11 animate-pulse bg-cream/5" />
        <div className="h-11 animate-pulse bg-cream/5" />
        <div className="h-40 animate-pulse bg-cream/5" />
        <div className="h-12 w-full animate-pulse bg-gold/20 sm:w-44" />
      </div>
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
                One inbox for the house — new drama and narrative projects,
                festivals, press, and the rest. Billy and Benjamin read it. We
                answer as people — not a no-reply machine.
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
              Swedish drama and narrative production · Stockholm · {site.domain}
            </p>
            <p className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {social.map((link) => (
                <a
                  key={link.id}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-cream/80 hover:text-gold"
                >
                  {link.label}
                </a>
              ))}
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
