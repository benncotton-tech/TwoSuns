import { inquiryLanes, site } from "@/lib/site"

export type ContactLetter = {
  name: string
  email: string
  company: string
  inquiry: string
  message: string
}

export type SendContactResult =
  | { ok: true; mode: "resend" | "mock"; id?: string }
  | { ok: false; error: string }

const DEFAULT_FROM = `TwoSuns <hello@${site.domain}>`
const DEFAULT_TO = site.email

function env(name: string): string | undefined {
  const value = process.env[name]?.trim()
  return value ? value : undefined
}

function inquiryLabel(value: string): string {
  return inquiryLanes.find((lane) => lane.value === value)?.label ?? value
}

function contactSubject(letter: ContactLetter): string {
  return `Contact from ${letter.name} · ${inquiryLabel(letter.inquiry)}`
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

function buildBodies(letter: ContactLetter): { text: string; html: string } {
  const lane = inquiryLabel(letter.inquiry)
  const company = letter.company.trim() || "—"
  const text = [
    `Contact from ${letter.name} · ${lane}`,
    "",
    `Name: ${letter.name}`,
    `Email: ${letter.email}`,
    `Company / project: ${company}`,
    `Lane: ${lane}`,
    "",
    letter.message,
  ].join("\n")

  const html = `
    <div style="font-family:Georgia,serif;line-height:1.5;color:#111">
      <p><strong>Contact from ${escapeHtml(letter.name)} · ${escapeHtml(lane)}</strong></p>
      <p>
        <strong>Name:</strong> ${escapeHtml(letter.name)}<br />
        <strong>Email:</strong> ${escapeHtml(letter.email)}<br />
        <strong>Company / project:</strong> ${escapeHtml(company)}<br />
        <strong>Lane:</strong> ${escapeHtml(lane)}
      </p>
      <p style="white-space:pre-wrap">${escapeHtml(letter.message)}</p>
    </div>
  `.trim()

  return { text, html }
}

/**
 * Deliver a contact letter via Resend when RESEND_API_KEY is set.
 * Without a key, log a mock delivery so local builds and tests stay unblocked.
 */
export async function sendContactLetter(
  letter: ContactLetter
): Promise<SendContactResult> {
  const apiKey = env("RESEND_API_KEY")
  const to = env("CONTACT_TO") ?? DEFAULT_TO
  const from = env("CONTACT_FROM") ?? DEFAULT_FROM
  const { text, html } = buildBodies(letter)
  const subject = contactSubject(letter)

  if (!apiKey) {
    console.info("[contact-mail] mock delivery (RESEND_API_KEY unset)", {
      to,
      from,
      subject,
      replyTo: letter.email,
    })
    return { ok: true, mode: "mock" }
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        reply_to: letter.email,
        subject,
        text,
        html,
      }),
    })

    const payload = (await response.json().catch(() => null)) as
      | { id?: string; message?: string; name?: string }
      | null

    if (!response.ok) {
      const detail =
        payload?.message ||
        payload?.name ||
        `Resend responded with ${response.status}`
      console.error("[contact-mail] Resend error", detail)
      return { ok: false, error: detail }
    }

    return { ok: true, mode: "resend", id: payload?.id }
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : "Mail delivery failed"
    console.error("[contact-mail] request failed", detail)
    return { ok: false, error: detail }
  }
}
