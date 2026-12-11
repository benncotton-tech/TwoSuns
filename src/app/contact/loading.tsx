export default function ContactLoading() {
  return (
    <div
      className="mx-auto grid w-full max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8 lg:py-24"
      aria-busy="true"
      aria-live="polite"
    >
      <p className="sr-only">Loading the Stockholm letter</p>
      <div>
        <div className="h-3 w-24 animate-pulse bg-gold/30" />
        <div className="mt-6 h-12 w-64 max-w-full animate-pulse bg-cream/10" />
        <div className="mt-6 h-24 animate-pulse bg-cream/5" />
        <div className="mt-8 h-8 w-48 animate-pulse bg-gold/15" />
      </div>
      <div className="space-y-4 border-t border-cream/10 pt-8 lg:border lg:border-cream/10 lg:p-8 lg:pt-8">
        <div className="h-11 animate-pulse bg-cream/5" />
        <div className="h-11 animate-pulse bg-cream/5" />
        <div className="h-11 animate-pulse bg-cream/5" />
        <div className="h-40 animate-pulse bg-cream/5" />
        <div className="h-12 w-full animate-pulse bg-gold/20 sm:w-44" />
      </div>
    </div>
  )
}
