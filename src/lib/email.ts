import { appendFile } from 'fs/promises'
import { env } from '@/lib/env'

type Email = { to: string; subject: string; text: string; html: string }

/**
 * Send an email with Resend's HTTP API when RESEND_API_KEY is set. Otherwise
 * it is printed to the server log (development), and, when EMAIL_CAPTURE_FILE
 * is set, appended to that file as a JSON line, so that end-to-end tests can
 * read it. `extra` is only written to that file.
 */
async function sendEmail(
  { to, subject, text, html }: Email,
  extra: Record<string, string> = {},
) {
  if (process.env.EMAIL_CAPTURE_FILE) {
    await appendFile(
      process.env.EMAIL_CAPTURE_FILE,
      JSON.stringify({ to, subject, text, ...extra }) + '\n',
    )
  }

  if (!env.RESEND_API_KEY) {
    console.info(`[email] No RESEND_API_KEY: "${subject}" for ${to}:\n${text}`)
    return
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM ?? 'onboarding@resend.dev',
      to: [to],
      subject,
      text,
      html,
    }),
  })
  if (!response.ok) {
    throw new Error(
      `Sending the email failed: ${response.status} ${await response.text()}`,
    )
  }
}

/** Send the sign-in link. */
export async function sendSignInEmail(to: string, link: string) {
  await sendEmail(
    {
      to,
      subject: 'Your sign-in link',
      text: `Tap this link to sign in. It works once, for 15 minutes:\n\n${link}\n\nIf you didn't ask for it, ignore this email.`,
      html: `<p>Tap the button to sign in. It works once, for 15 minutes.</p>
<p>${button(link, 'Sign in')}</p>
<p style="color:#555">If you didn't ask for it, ignore this email.</p>`,
    },
    { link },
  )
}

/** Remind someone who signed in that they owe money in a group. */
export async function sendReminderEmail({
  to,
  groupName,
  message,
  link,
}: {
  to: string
  groupName: string
  /** The same text that is shared on WhatsApp. */
  message: string
  link: string
}) {
  await sendEmail(
    {
      to,
      subject: `Reminder: settle up in ${groupName}`,
      text: message,
      html: `${message
        .split('\n')
        .filter((line) => !line.startsWith('See the details'))
        .map((line) => `<p>${escapeHtml(line)}</p>`)
        .join('\n')}
<p>${button(link, 'Settle up')}</p>`,
    },
    { link },
  )
}

function button(link: string, label: string) {
  return `<a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:#047857;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(label)}</a>`
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}
