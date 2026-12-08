import {
  QUICK_ENTRY_FIELDS,
  type QuickEntryField,
  type QuickEntryResult,
} from '@/lib/quick-entry'

/**
 * A free, rule-based reader for sentences like "paid 1240 for dinner with Ravi
 * and Anu" or "maine 500 diye chai ke liye sab ke saath". It handles the
 * common shapes; when it isn't sure, `confident` is false and the caller can
 * ask Claude instead (or show the guesses for the user to fix).
 */
export type LocalSentenceResult = QuickEntryResult & { confident: boolean }

const FIRST_PERSON =
  /(?:^|[^\p{L}])(i|me|my|mine|myself|maine|mainne|mujhe|mera|meri|hum|humne|we|us)(?=$|[^\p{L}])/u
const EVERYONE =
  /(?:^|[^\p{L}])(everyone|everybody|all of us|all|sab|sabke|sabhi|sab ke|whole group|the group)(?=$|[^\p{L}])/u
// Words that start a sentence about money the speaker paid or spent.
const SPEAKER_PAID_START =
  /^\s*(paid|spent|gave|bought|pay|paying|i paid|i spent|i gave|maine|mainne)\b/
const PAYMENT_VERBS = '(?:paid|pays|has paid|spent|gave|bought|ne)'
// Words that end a list of names or a description.
const STOP_WORDS = new Set(
  `a an the for with and & on at to in of by from split between among
  paid pay pays spent gave bought each per total rs inr rupees rupee bucks
  ke liye saath sath ka ki ko ne diye diya diyaa kiye kiya kharch kharcha
  i me my mine we us maine mainne mujhe hum mai main mera meri
  everyone everybody all sab sabke sabhi group whole just only today yesterday`
    .split(/\s+/)
    .filter(Boolean),
)

const AMOUNT =
  /(?:₹|rs\.?|inr|\$|€|£)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?\s*(k|thousand|hazaar|hazar)?(?=$|[^\p{L}\d])/giu

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function wordRegExp(word: string) {
  return new RegExp(`(?:^|[^\\p{L}])${escapeRegExp(word)}(?=$|[^\\p{L}])`, 'u')
}

function capitalise(value: string) {
  return value.charAt(0).toLocaleUpperCase() + value.slice(1)
}

export function parseSentenceLocally(
  sentence: string,
  participants: { id: string; name: string }[],
  speakerId: string | null,
): LocalSentenceResult {
  const text = sentence.toLocaleLowerCase().replace(/\s+/g, ' ').trim()
  const guessed = new Set<QuickEntryField>()
  const unknownNames = new Set<string>()
  const speaker = participants.find((p) => p.id === speakerId) ?? null

  // Amount: one number is clear; several may be an uneven split, which is
  // left to Claude.
  const amounts = Array.from(text.matchAll(AMOUNT)).map((m) => {
    const whole = Number(m[1].replace(/,/g, ''))
    const value = whole + (m[2] ? Number(`0.${m[2]}`) : 0)
    return m[3] ? value * 1000 : value
  })
  const amount = amounts.length ? Math.max(...amounts) : null
  if (amount === null || amount <= 0) guessed.add('amount')
  const amountClear = amounts.length === 1 && amount !== null && amount > 0

  // Names: a participant is mentioned by their full name or first name.
  const mentioned = participants.filter((p) => {
    const full = p.name.toLocaleLowerCase().trim()
    const first = full.split(/\s+/)[0]
    return (
      wordRegExp(full).test(text) || (first && wordRegExp(first).test(text))
    )
  })
  const nameOf = (p: { name: string }) => p.name.toLocaleLowerCase().trim()
  const isMemberWord = (word: string) =>
    participants.some(
      (p) => nameOf(p) === word || nameOf(p).split(/\s+/)[0] === word,
    )
  const firstPerson = FIRST_PERSON.test(text)
  const everyone = EVERYONE.test(text)

  // Payer.
  let paidBy: string | null = null
  let payerStated = false
  for (const p of mentioned) {
    const name = escapeRegExp(nameOf(p).split(/\s+/)[0])
    if (
      new RegExp(`(?:^|[^\\p{L}])${name}\\S*\\s+${PAYMENT_VERBS}\\b`, 'u').test(
        text,
      ) ||
      new RegExp(`paid by\\s+${name}`, 'u').test(text)
    ) {
      paidBy = p.id
      payerStated = true
      break
    }
  }
  if (
    !paidBy &&
    speaker &&
    (SPEAKER_PAID_START.test(text) ||
      /\b(i|maine|mainne|we|humne)\b/.test(text))
  ) {
    paidBy = speaker.id
    payerStated = true
  }
  if (!paidBy && speaker) paidBy = speaker.id
  if (!payerStated) guessed.add('payer')

  // Names after "with", "between", "for", "and" that match nobody.
  for (const match of text.matchAll(
    /\b(?:with|between|among|saath|sath)\s+([^.;:!?\d]+)/g,
  )) {
    for (const chunk of match[1].split(/,|&|\band\b|\baur\b/)) {
      const words = chunk.trim().split(/\s+/).filter(Boolean)
      if (!words.length) continue
      const word = words[0]
      if (STOP_WORDS.has(word) || isMemberWord(word)) continue
      if (words.some((w) => STOP_WORDS.has(w))) {
        // "with ravi for dinner": stop at the first stop word.
        const name = words.slice(
          0,
          words.findIndex((w) => STOP_WORDS.has(w)),
        )
        if (name.length && !isMemberWord(name[0]))
          unknownNames.add(capitalise(name.join(' ')))
        continue
      }
      if (words.length <= 2) unknownNames.add(capitalise(words.join(' ')))
    }
  }

  // Who shares it.
  let shared: string[]
  let participantsClear = true
  if (everyone) {
    shared = participants.map((p) => p.id)
  } else if (mentioned.length) {
    const ids = new Set(mentioned.map((p) => p.id))
    if (paidBy) ids.add(paidBy)
    if (speaker && firstPerson) ids.add(speaker.id)
    // "Ravi paid for Anu" may mean only Anu: let Claude or the user decide.
    if (
      paidBy &&
      mentioned.some((p) =>
        new RegExp(
          `\\bfor\\s+${escapeRegExp(nameOf(p).split(/\s+/)[0])}\\b`,
        ).test(text),
      )
    ) {
      participantsClear = false
      guessed.add('participants')
    }
    shared = participants.filter((p) => ids.has(p.id)).map((p) => p.id)
  } else {
    shared = participants.map((p) => p.id)
    participantsClear = false
    guessed.add('participants')
  }

  // What it was for: "for dinner", "on groceries", "chai ke liye".
  const title = findTitle(text, isMemberWord)
  if (!title) guessed.add('title')

  const confident =
    amountClear &&
    payerStated &&
    !!title &&
    participantsClear &&
    unknownNames.size === 0 &&
    !/\b(each|per head|per person|owes|owe|only|alone|except|minus)\b/.test(
      text,
    )

  return {
    title: title ? capitalise(title) : '',
    amount: amount !== null && amount > 0 ? amount : null,
    paidBy,
    splitMode: 'EVENLY',
    paidFor: shared.map((participantId) => ({ participantId, amount: null })),
    unknownNames: Array.from(unknownNames),
    guessed: QUICK_ENTRY_FIELDS.filter((field) => guessed.has(field)),
    confident,
  }
}

function findTitle(text: string, isMemberWord: (word: string) => boolean) {
  const clean = (words: string[]) => {
    const kept: string[] = []
    for (const word of words) {
      if (STOP_WORDS.has(word) || isMemberWord(word) || /\d/.test(word)) break
      kept.push(word)
    }
    return kept.slice(0, 4).join(' ')
  }
  // "chai ke liye", "petrol ka", Hindi order: the words before "ke liye".
  const hindi = /([\p{L}\s]+?)\s+(?:ke liye|ki liye|ka bill|ke)\b/u.exec(text)
  if (hindi) {
    const words = hindi[1].trim().split(/\s+/).reverse()
    const kept: string[] = []
    for (const word of words) {
      if (STOP_WORDS.has(word) || isMemberWord(word)) break
      kept.unshift(word)
    }
    if (kept.length && kept.length <= 3) return kept.join(' ')
  }
  for (const keyword of ['for', 'on', 'at']) {
    const match = new RegExp(
      `\\b${keyword}\\s+(?:the\\s+|a\\s+|an\\s+)?(.+)`,
    ).exec(text)
    if (match) {
      const words = match[1].split(/[\s,.;]+/).filter(Boolean)
      const title = clean(words)
      if (title) return title
    }
  }
  // "groceries 1000": a few words next to the amount and nothing else.
  const rest = text
    .split(/[\s,.;]+/)
    .filter(
      (w) =>
        w &&
        !STOP_WORDS.has(w) &&
        !isMemberWord(w) &&
        !/\d/.test(w) &&
        !/^(₹|rs\.?|inr)$/.test(w),
    )
  return rest.length >= 1 && rest.length <= 2 ? rest.join(' ') : ''
}
