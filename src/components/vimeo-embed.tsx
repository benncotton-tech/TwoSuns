"use client"

import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"

/**
 * Loads the Vimeo iframe only after the viewer asks, or when the frame
 * enters the viewport — keeps third-party JS off the critical path.
 */
export function VimeoEmbed({
  id,
  title,
  className,
}: {
  id: string
  title: string
  className?: string
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(false)

  useEffect(() => {
    if (active) return
    const node = hostRef.current
    if (!node || typeof IntersectionObserver === "undefined") return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setActive(true)
          observer.disconnect()
        }
      },
      { rootMargin: "200px 0px" }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [active])

  return (
    <div
      ref={hostRef}
      className={cn(
        "relative aspect-video w-full overflow-hidden border border-cream/15 bg-black",
        className
      )}
    >
      {active ? (
        <iframe
          src={`https://player.vimeo.com/video/${id}?title=0&byline=0&portrait=0`}
          title={title}
          className="absolute inset-0 h-full w-full"
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          allowFullScreen
          loading="lazy"
        />
      ) : (
        <button
          type="button"
          onClick={() => setActive(true)}
          className="absolute inset-0 flex cursor-pointer items-center justify-center bg-ink text-[0.7rem] uppercase tracking-[0.28em] text-cream hover:text-gold"
          aria-label={`Play ${title}`}
        >
          Play trailer
        </button>
      )}
    </div>
  )
}
