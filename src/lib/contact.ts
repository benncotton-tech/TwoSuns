import { inquiryLanes } from "@/lib/site"

export const contactLimits = {
  name: 120,
  email: 254,
  company: 160,
  message: 5000,
  messageMin: 20,
  /** Reject submissions that arrive faster than a person can write. */
  minFillMs: 1800,
  /** Ignore stale tabs that sat open for a day. */
  maxFillMs: 1000 * 60 * 60 * 24,
} as const

export const allowedInquiry = new Set<string>(
  inquiryLanes.map((lane) => lane.value)
)

export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export type ContactFieldErrors = {
  name?: string
  email?: string
  company?: string
  inquiry?: string
  message?: string
}

export type ContactPayload = {
  name: string
  email: string
  company: string
  inquiry: string
  message: string
  /** Honeypot — must stay empty. */
  website?: string
  /** Epoch ms when the form first mounted. */
  openedAt?: number
}

export function validateContactFields(input: {
  name: string
  email: string
  inquiry: string
  message: string
  company?: string
}): ContactFieldErrors {
  const next: ContactFieldErrors = {}
  const name = input.name.trim()
  const email = input.email.trim()
  const message = input.message.trim()
  const company = input.company?.trim() ?? ""

  if (!name) next.name = "Tell us who is writing."
  else if (name.length > contactLimits.name)
    next.name = "Keep the name a little shorter."

  if (!email) next.email = "We need an email so we can write back."
  else if (!emailPattern.test(email) || email.length > contactLimits.email)
    next.email = "That email does not look usable."

  if (!input.inquiry) next.inquiry = "Choose a lane so we know how to read it."
  else if (!allowedInquiry.has(input.inquiry))
    next.inquiry = "That lane is not on the board."

  if (company.length > contactLimits.company)
    next.company = "Keep the company or project name shorter."

  if (!message) next.message = "The letter is empty."
  else if (message.length < contactLimits.messageMin)
    next.message = "Give us a little more — twenty characters at least."
  else if (message.length > contactLimits.message)
    next.message = "That letter is too long for this inbox. Trim it a little."

  return next
}

export function isHoneypotTripped(website: unknown): boolean {
  return typeof website === "string" && website.trim().length > 0
}

export function isTimingSuspicious(openedAt: unknown, now = Date.now()): boolean {
  if (typeof openedAt !== "number" || !Number.isFinite(openedAt)) return true
  const elapsed = now - openedAt
  if (elapsed < contactLimits.minFillMs) return true
  if (elapsed > contactLimits.maxFillMs) return true
  return false
}
