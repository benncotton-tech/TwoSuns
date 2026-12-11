"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  contactLimits,
  validateContactFields,
  type ContactFieldErrors,
} from "@/lib/contact"
import { inquiryLanes, site } from "@/lib/site"
import { cn } from "@/lib/utils"

type Status = "idle" | "submitting" | "success" | "error"

const fieldClass =
  "h-11 rounded-none border-cream/20 bg-transparent text-base text-cream md:text-sm aria-invalid:!border-gold aria-invalid:!ring-3 aria-invalid:!ring-gold/35"

export function ContactForm() {
  const formId = useId()
  const honeypotId = `${formId}-website`
  const statusId = `${formId}-status`
  const successHeadingRef = useRef<HTMLHeadingElement>(null)
  const errorBannerRef = useRef<HTMLDivElement>(null)

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [company, setCompany] = useState("")
  const [inquiry, setInquiry] = useState("")
  const [message, setMessage] = useState("")
  const [website, setWebsite] = useState("")
  const [openedAt, setOpenedAt] = useState(() => Date.now())
  const [status, setStatus] = useState<Status>("idle")
  const [errors, setErrors] = useState<ContactFieldErrors>({})
  const [serverMessage, setServerMessage] = useState("")

  useEffect(() => {
    const lane = new URLSearchParams(window.location.search).get("inquiry")
    if (lane && inquiryLanes.some((item) => item.value === lane)) {
      // Prefill from ?inquiry= when arriving from Merch Enquire.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time URL bootstrap
      setInquiry(lane)
    }
  }, [])

  useEffect(() => {
    if (status === "success") {
      successHeadingRef.current?.focus()
    }
  }, [status])

  function clearFieldError(key: keyof ContactFieldErrors) {
    setErrors((current) => {
      if (!current[key]) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  function focusFirstError(next: ContactFieldErrors) {
    const order = ["name", "email", "company", "inquiry", "message"] as const
    for (const key of order) {
      if (next[key]) {
        document.getElementById(key)?.focus()
        break
      }
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.stopPropagation()
    const fieldErrors = validateContactFields({
      name,
      email,
      inquiry,
      message,
      company,
    })
    setErrors(fieldErrors)
    setServerMessage("")
    if (Object.keys(fieldErrors).length > 0) {
      setStatus("idle")
      focusFirstError(fieldErrors)
      return
    }

    setStatus("submitting")
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          company: company.trim(),
          inquiry,
          message: message.trim(),
          website,
          openedAt,
        }),
      })
      const data = (await response.json().catch(() => null)) as
        | { error?: string }
        | null
      if (!response.ok) {
        setStatus("error")
        setServerMessage(data?.error ?? "We could not take this letter.")
        queueMicrotask(() => errorBannerRef.current?.focus())
        return
      }
      setStatus("success")
      setName("")
      setEmail("")
      setCompany("")
      setInquiry("")
      setMessage("")
      setWebsite("")
      setOpenedAt(Date.now())
      setErrors({})
    } catch {
      setStatus("error")
      setServerMessage("The line dropped. Try again in a moment.")
      queueMicrotask(() => errorBannerRef.current?.focus())
    }
  }

  if (status === "success") {
    return (
      <div
        className="pt-1"
        role="status"
        aria-live="polite"
        aria-labelledby={`${formId}-success-title`}
      >
        <p className="text-[0.65rem] uppercase tracking-[0.28em] text-gold">
          Received
        </p>
        <h2
          id={`${formId}-success-title`}
          ref={successHeadingRef}
          tabIndex={-1}
          className="mt-3 font-heading text-3xl text-cream outline-none"
        >
          We have the letter.
        </h2>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-silver">
          Billy or Benjamin will write back from Stockholm. If it cannot wait,
          use{" "}
          <a
            href={`mailto:${site.email}`}
            className="text-cream underline decoration-cream/30 underline-offset-4 hover:text-gold"
          >
            {site.email}
          </a>
          .
        </p>
        <button
          type="button"
          className="mt-8 inline-flex h-11 min-h-11 w-full items-center justify-center border border-cream/30 px-6 text-[0.7rem] uppercase tracking-[0.28em] text-cream whitespace-nowrap sm:w-auto"
          onClick={() => {
            setStatus("idle")
            setOpenedAt(Date.now())
          }}
        >
          Send another
        </button>
      </div>
    )
  }

  const hasFieldErrors = Object.keys(errors).length > 0
  const submitting = status === "submitting"
  const messageHintId = `${formId}-message-hint`
  const messageCount = message.trim().length

  return (
    <form
      method="post"
      action="/#contact"
      onSubmit={onSubmit}
      className="space-y-6"
      noValidate
      aria-busy={submitting}
      aria-describedby={statusId}
    >
      <div id={statusId} className="sr-only" aria-live="polite">
        {submitting
          ? "Sending the letter."
          : status === "error"
            ? serverMessage || "Something went wrong on the way in."
            : hasFieldErrors
              ? "The letter is incomplete. Check the notes under the fields."
              : "Letter form ready."}
      </div>

      {status === "error" ? (
        <div
          ref={errorBannerRef}
          tabIndex={-1}
          className="border border-destructive/80 bg-destructive/15 px-4 py-3 text-sm text-cream outline-none"
          role="alert"
        >
          <p>{serverMessage || "Something went wrong on the way in."}</p>
          <p className="mt-2 text-xs text-silver">
            Your words are still here. Try again, or write{" "}
            <a
              href={`mailto:${site.email}`}
              className="text-cream underline decoration-cream/30 underline-offset-4 hover:text-gold"
            >
              {site.email}
            </a>
            .
          </p>
        </div>
      ) : null}

      {hasFieldErrors ? (
        <div
          className="border border-gold/50 bg-gold/10 px-4 py-3 text-sm text-cream"
          role="alert"
        >
          The letter is incomplete. Check the notes under the fields.
        </div>
      ) : null}

      {/* Honeypot — leave empty. Hidden from people, not from naive bots. */}
      <div
        className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden"
        aria-hidden="true"
      >
        <label htmlFor={honeypotId}>Website</label>
        <input
          id={honeypotId}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field id="name" label="Name" error={errors.name}>
          <Input
            id="name"
            name="name"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              clearFieldError("name")
            }}
            autoComplete="name"
            maxLength={contactLimits.name}
            disabled={submitting}
            aria-required="true"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "name-error" : undefined}
            className={fieldClass}
            placeholder="Your name"
          />
        </Field>
        <Field id="email" label="Email" error={errors.email}>
          <Input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value)
              clearFieldError("email")
            }}
            autoComplete="email"
            maxLength={contactLimits.email}
            disabled={submitting}
            aria-required="true"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "email-error" : undefined}
            className={fieldClass}
            placeholder="you@studio.com"
          />
        </Field>
      </div>

      <Field
        id="company"
        label="Company or project"
        hint="Optional"
        error={errors.company}
      >
        <Input
          id="company"
          name="company"
          value={company}
          onChange={(event) => {
            setCompany(event.target.value)
            clearFieldError("company")
          }}
          autoComplete="organization"
          maxLength={contactLimits.company}
          disabled={submitting}
          aria-invalid={Boolean(errors.company)}
          aria-describedby={errors.company ? "company-error" : undefined}
          className={fieldClass}
          placeholder="If it already has a name"
        />
      </Field>

      <Field id="inquiry" label="Lane" error={errors.inquiry}>
        <select
          id="inquiry"
          name="inquiry"
          value={inquiry}
          onChange={(event) => {
            setInquiry(event.target.value)
            clearFieldError("inquiry")
          }}
          disabled={submitting}
          aria-required="true"
          aria-invalid={Boolean(errors.inquiry)}
          aria-describedby={errors.inquiry ? "inquiry-error" : undefined}
          className={cn(
            "h-11 w-full rounded-none border border-cream/20 bg-ink px-2.5 text-base text-cream outline-none md:text-sm",
            "focus-visible:border-gold focus-visible:ring-3 focus-visible:ring-gold/40",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "aria-invalid:!border-gold aria-invalid:!ring-3 aria-invalid:!ring-gold/35"
          )}
        >
          <option value="">What is this about?</option>
          {inquiryLanes.map((lane) => (
            <option key={lane.value} value={lane.value}>
              {lane.label}
            </option>
          ))}
        </select>
      </Field>

      <Field
        id="message"
        label="Letter"
        error={errors.message}
        hint={
          messageCount === 0
            ? "Empty for now"
            : `${messageCount} / ${contactLimits.message}`
        }
        describedBy={messageHintId}
      >
        <Textarea
          id="message"
          name="message"
          value={message}
          onChange={(event) => {
            setMessage(event.target.value)
            clearFieldError("message")
          }}
          maxLength={contactLimits.message}
          disabled={submitting}
          aria-required="true"
          aria-invalid={Boolean(errors.message)}
          aria-describedby={
            errors.message
              ? `message-error ${messageHintId}`
              : messageHintId
          }
          className="min-h-40 rounded-none border-cream/20 bg-transparent text-base text-cream md:text-sm aria-invalid:!border-gold aria-invalid:!ring-3 aria-invalid:!ring-gold/35"
          placeholder="What are you making, and why TwoSuns?"
        />
        <p id={messageHintId} className="sr-only">
          At least {contactLimits.messageMin} characters. A person in Stockholm
          reads this — no mailing list.
        </p>
      </Field>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-silver">
          No mailing list. A person in Stockholm reads this.
        </p>
        <button
          type="submit"
          disabled={submitting}
          aria-disabled={submitting}
          className="inline-flex h-12 min-h-12 w-full shrink-0 items-center justify-center bg-gold px-8 text-[0.7rem] uppercase tracking-[0.22em] text-ink whitespace-nowrap hover:bg-gold/85 disabled:cursor-wait disabled:opacity-50 sm:w-auto sm:min-w-[13.5rem]"
        >
          {submitting ? "Sending the letter…" : "Send the letter"}
        </button>
      </div>
    </form>
  )
}

function Field({
  id,
  label,
  error,
  hint,
  describedBy,
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  describedBy?: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <Label
          htmlFor={id}
          className="text-[0.7rem] uppercase tracking-[0.22em] text-silver"
        >
          {label}
        </Label>
        {hint ? (
          <span
            className="text-[0.65rem] uppercase tracking-[0.18em] text-silver/60"
            aria-hidden={Boolean(describedBy)}
          >
            {hint}
          </span>
        ) : null}
      </div>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-gold" role="status">
          {error}
        </p>
      ) : null}
    </div>
  )
}
