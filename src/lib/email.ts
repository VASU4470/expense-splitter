import { appendFile } from 'fs/promises'
import { env } from '@/lib/env'

/**
 * Send the sign-in link. Uses Resend's HTTP API when RESEND_API_KEY is set.
 * Otherwise the link is printed to the server log (development), and, when
 * EMAIL_CAPTURE_FILE is set, appended to that file as a JSON line, so that
 * end-to-end tests can read the "email".
 */
export async function sendSignInEmail(to: string, link: string) {
  const subject = 'Your sign-in link'
  const text = `Tap this link to sign in. It works once, for 15 minutes:\n\n${link}\n\nIf you didn't ask for it, ignore this email.`
  const html = `<p>Tap the button to sign in. It works once, for 15 minutes.</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:#047857;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:600">Sign in</a></p>
<p style="color:#555">If you didn't ask for it, ignore this email.</p>`

  if (process.env.EMAIL_CAPTURE_FILE) {
    await appendFile(
      process.env.EMAIL_CAPTURE_FILE,
      JSON.stringify({ to, subject, text, link }) + '\n',
    )
  }

  if (!env.RESEND_API_KEY) {
    console.info(`[sign-in] No RESEND_API_KEY: link for ${to}: ${link}`)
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
      `Sending the sign-in email failed: ${response.status} ${await response.text()}`,
    )
  }
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}
