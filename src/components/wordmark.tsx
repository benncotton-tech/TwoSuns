import Image from "next/image"

const SRC = "/twosuns-wordmark.png"
const WIDTH = 2859
const HEIGHT = 1181

export function Wordmark({
  className = "h-auto w-full",
  /** Hero / LCP wordmark — preload + high fetch priority. */
  priority = false,
  /** CSS sizes hint; keep generous for hero, small for chrome. */
  sizes = "(min-width: 1024px) 64rem, 82vw",
}: {
  className?: string
  priority?: boolean
  sizes?: string
}) {
  return (
    <Image
      src={SRC}
      alt="TwoSuns"
      width={WIDTH}
      height={HEIGHT}
      sizes={sizes}
      quality={100}
      {...(priority
        ? { preload: true as const, fetchPriority: "high" as const }
        : { loading: "lazy" as const })}
      className={className}
    />
  )
}
