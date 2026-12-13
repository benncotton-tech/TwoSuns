import { NextResponse } from "next/server"
import {
  allowedInquiry,
  contactLimits,
  emailPattern,
  isHoneypotTripped,
  isTimingSuspicious,
} from "@/lib/contact"
import { sendContactLetter } from "@/lib/contact-mail"

// Soft per-instance throttle — enough to blunt naive bursts on a warm isolate.
const recentHits = new Map<string, number[]>()
const RATE_WINDOW_MS = 60_000
const RATE_MAX = 8

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown"
  return request.headers.get("x-real-ip") || "unknown"
}

function isRateLimited(key: string, now: number): boolean {
  const hits = (recentHits.get(key) ?? []).filter(
    (t) => now - t < RATE_WINDOW_MS
  )
  hits.push(now)
  recentHits.set(key, hits)
  if (recentHits.size > 500) {
    for (const [k, times] of recentHits) {
      if (times.every((t) => now - t >= RATE_WINDOW_MS)) recentHits.delete(k)
    }
  }
  return hits.length > RATE_MAX
}

function ok() {
  return NextResponse.json({ ok: true })
}

export async function POST(request: Request) {
  const now = Date.now()
  const key = clientKey(request)

  if (isRateLimited(key, now)) {
    return NextResponse.json(
      { error: "Too many letters in a short span. Wait a minute, then try again." },
      { status: 429 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(
      { error: "The letter never arrived intact." },
      { status: 400 }
    )
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Nothing to read." }, { status: 400 })
  }

  const {
    name,
    email,
    company,
    inquiry,
    message,
    website,
    openedAt,
  } = body as Record<string, unknown>

  // Bots that fill every field — acknowledge quietly, do not tip them off.
  if (isHoneypotTripped(website)) {
    return ok()
  }

  // Instant posts and ancient tabs look wrong; same quiet ack for the fast path.
  if (isTimingSuspicious(openedAt, now)) {
    return ok()
  }

  if (typeof name !== "string" || !name.trim()) {
    return NextResponse.json({ error: "A name is required." }, { status: 400 })
  }
  if (name.trim().length > contactLimits.name) {
    return NextResponse.json(
      { error: "Keep the name a little shorter." },
      { status: 400 }
    )
  }

  if (
    typeof email !== "string" ||
    !emailPattern.test(email.trim()) ||
    email.trim().length > contactLimits.email
  ) {
    return NextResponse.json(
      { error: "That email is not usable." },
      { status: 400 }
    )
  }

  if (typeof inquiry !== "string" || !allowedInquiry.has(inquiry)) {
    return NextResponse.json({ error: "Choose a lane." }, { status: 400 })
  }

  if (typeof message !== "string" || message.trim().length < contactLimits.messageMin) {
    return NextResponse.json(
      { error: "Give us a little more to go on." },
      { status: 400 }
    )
  }
  if (message.trim().length > contactLimits.message) {
    return NextResponse.json(
      { error: "That letter is too long for this inbox." },
      { status: 400 }
    )
  }

  if (company !== undefined && typeof company !== "string") {
    return NextResponse.json({ error: "Company must be text." }, { status: 400 })
  }
  if (typeof company === "string" && company.trim().length > contactLimits.company) {
    return NextResponse.json(
      { error: "Company or project name is too long." },
      { status: 400 }
    )
  }

  // Brief pause so the house feels considered — not a machine blink.
  await new Promise((resolve) => setTimeout(resolve, 450))

  const delivery = await sendContactLetter({
    name: name.trim(),
    email: email.trim(),
    company: typeof company === "string" ? company.trim() : "",
    inquiry,
    message: message.trim(),
  })

  if (!delivery.ok) {
    return NextResponse.json(
      {
        error:
          "The letter could not be delivered just now. Write hello@twosuns.se, or try again in a minute.",
      },
      { status: 502 }
    )
  }

  return ok()
}
