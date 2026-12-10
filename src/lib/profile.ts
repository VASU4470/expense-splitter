import { z } from 'zod'

/** A UPI ID such as ravi@okhdfcbank or 9876543210@ybl. */
export const UPI_ID = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/

export const PROFILE_PHOTO_MAX = 80_000

export const profileSchema = z.object({
  name: z.string().trim().max(60),
  upiId: z
    .string()
    .trim()
    .max(320)
    .refine((v) => v === '' || UPI_ID.test(v), 'invalidUpi'),
  photo: z
    .string()
    .max(PROFILE_PHOTO_MAX)
    .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/)
    .nullable(),
})

export type ProfileValues = z.infer<typeof profileSchema>

/**
 * A UPI payment link: opens the person's UPI app with the payee and amount
 * filled in. `amount` is in rupees.
 */
export function upiPayLink({
  upiId,
  name,
  amount,
  note,
}: {
  upiId: string
  name: string
  amount: number
  note: string
}) {
  const params = new URLSearchParams({
    pa: upiId,
    pn: name,
    am: amount.toFixed(2),
    cu: 'INR',
    tn: note.slice(0, 50),
  })
  return `upi://pay?${params.toString()}`
}
