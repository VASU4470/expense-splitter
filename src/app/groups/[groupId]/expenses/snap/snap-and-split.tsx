'use client'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/use-toast'
import {
  PersonShare,
  splitBillByItems,
  splitBillEqually,
} from '@/lib/item-split'
import { readReceiptOnDevice } from '@/lib/ocr'
import { randomId } from '@/lib/random'
import {
  BillInstructionsResult,
  BillPhotoResult,
  INSTRUCTIONS_LIMIT,
  MAX_ITEMS,
} from '@/lib/snap-split'
import {
  amountAsMinorUnits,
  cn,
  formatAmountAsDecimal,
  formatCurrency,
  getCurrencyFromGroup,
} from '@/lib/utils'
import { trpc } from '@/trpc/client'
import {
  ArrowLeft,
  Camera,
  Check,
  ImageIcon,
  Loader2,
  Mic,
  Plus,
  Trash2,
} from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { usePresignedUpload } from 'next-s3-upload'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { ReactNode, useEffect, useRef, useState } from 'react'
import { useCurrentGroup } from '../../current-group-context'
import { readBillInstructions, readBillPhoto } from './actions'
import { shrinkPhoto } from './shrink-photo'

type Step = 'camera' | 'details' | 'items' | 'review'
type Tab = 'voice' | 'type' | 'form'
type Item = {
  id: string
  name: string
  /** As typed, in the major unit. */
  price: string
  selected: boolean
  sharedBy: string[]
}
type Photo = { file: File; dataUrl: string; width: number; height: number }

export function SnapAndSplit({
  enableExpenseDocuments,
}: {
  enableExpenseDocuments: boolean
}) {
  const { group, groupId } = useCurrentGroup()
  if (!group) return <Loader2 className="w-6 h-6 animate-spin m-8" />
  return (
    <SnapAndSplitFlow
      group={group}
      groupId={groupId}
      enableExpenseDocuments={enableExpenseDocuments}
    />
  )
}

function SnapAndSplitFlow({
  group,
  groupId,
  enableExpenseDocuments,
}: {
  group: NonNullable<ReturnType<typeof useCurrentGroup>['group']>
  groupId: string
  enableExpenseDocuments: boolean
}) {
  const t = useTranslations('SnapSplit')
  const locale = useLocale()
  const router = useRouter()
  const { toast } = useToast()
  const utils = trpc.useUtils()
  const { mutateAsync: createExpense } =
    trpc.groups.expenses.create.useMutation()
  const { uploadToS3 } = usePresignedUpload()
  const currency = getCurrencyFromGroup(group)
  const participants = group.participants

  const [step, setStep] = useState<Step>('camera')
  const [tab, setTab] = useState<Tab>('voice')

  // Step 1: the photo, read in the background while the user goes on.
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [photoState, setPhotoState] = useState<
    'none' | 'reading' | 'read' | 'error'
  >('none')
  const [photoUnsure, setPhotoUnsure] = useState(false)
  const [merchant, setMerchant] = useState('')
  const [date, setDate] = useState<string | null>(null)

  // Steps 2 and 3.
  const [words, setWords] = useState('')
  const [understoodWords, setUnderstoodWords] = useState('')
  const [understood, setUnderstood] = useState<BillInstructionsResult | null>(
    null,
  )
  const [understanding, setUnderstanding] = useState(false)
  const [title, setTitle] = useState('')
  const [paidBy, setPaidBy] = useState<string | null>(null)
  const [people, setPeople] = useState<string[]>(participants.map((p) => p.id))
  const [mode, setMode] = useState<'item' | 'whole'>('item')
  const [items, setItems] = useState<Item[]>([])
  const [billTotal, setBillTotal] = useState('')
  const [saving, setSaving] = useState(false)

  const [activeUserId, setActiveUserId] = useState<string | null>(null)
  useEffect(() => {
    const stored = localStorage.getItem(`${groupId}-activeUser`)
    if (stored && participants.some((p) => p.id === stored)) {
      setActiveUserId(stored)
      setPaidBy((current) => current ?? stored)
    }
  }, [groupId, participants])

  const nameOf = (id: string) =>
    participants.find((p) => p.id === id)?.name ?? '?'
  const money = (minor: number) => formatCurrency(currency, minor, locale)
  const toMinor = (value: string) => {
    const number = Number(value.replace(/,/g, ''))
    return Number.isFinite(number) && number > 0
      ? amountAsMinorUnits(number, currency)
      : 0
  }

  const onPhoto = async (file: File | undefined) => {
    if (!file) return
    setStep('details')
    setPhotoState('reading')
    setPhotoUnsure(false)
    try {
      const shrunk = await shrinkPhoto(file)
      setPhoto({ file, ...shrunk })
      // Free first: read the photo on this device. Only when the numbers
      // don't add up, ask Claude; if Claude isn't available either, keep
      // what the device read for the user to check.
      // The full photo, not the shrunk copy: small text needs the pixels.
      const local = await readReceiptOnDevice(file)
      let result: BillPhotoResult | null = local?.confident ? local : null
      if (!result) {
        const fromClaude = await readBillPhoto({ photo: shrunk.dataUrl }).catch(
          () => null,
        )
        if (fromClaude && (fromClaude.items.length || fromClaude.total)) {
          result = fromClaude
        } else if (local && (local.items.length || local.total)) {
          result = local
          setPhotoUnsure(true)
        }
      }
      if (!result) throw new Error('Nothing read from the photo.')
      setMerchant(result.merchant)
      setDate(result.date)
      setItems(
        result.items.map((item) => ({
          id: randomId(),
          name: item.name,
          price: String(item.price),
          selected: true,
          sharedBy: people,
        })),
      )
      if (result.total !== null) setBillTotal(String(result.total))
      setTitle((current) => current || result.merchant)
      setPhotoState('read')
    } catch {
      setPhotoState('error')
    }
  }

  /**
   * Read the words, then go to Who and what. The button that calls this is
   * disabled while the photo is being read, so `items` holds its items.
   */
  const toItems = async () => {
    const text = words.trim()
    if (text && text !== understoodWords) {
      setUnderstanding(true)
      try {
        const current = items
        const result = await readBillInstructions({
          groupId,
          text,
          items: current.map((item) => ({
            name: item.name,
            price: Number(item.price) || 0,
          })),
          merchant,
          activeUserId,
        })
        setUnderstood(result)
        setUnderstoodWords(text)
        if (result.title) setTitle(result.title)
        if (result.paidBy) setPaidBy(result.paidBy)
        setPeople(result.people)
        setItems(
          current.map((item, i) => ({
            ...item,
            selected: result.items[i]?.selected ?? true,
            sharedBy: result.items[i]?.sharedBy ?? result.people,
          })),
        )
        if (result.unknownNames.length) {
          toast({
            title: t('unknownNames', { names: result.unknownNames.join(', ') }),
          })
        }
      } catch {
        toast({ title: t('notUnderstood'), variant: 'destructive' })
      } finally {
        setUnderstanding(false)
      }
    }
    setStep('items')
  }

  // The split, recomputed on every change.
  const itemsTotal = items.reduce((sum, item) => sum + toMinor(item.price), 0)
  const total = toMinor(billTotal) || itemsTotal
  const payer = paidBy ?? people[0] ?? participants[0]?.id
  const shares: PersonShare[] =
    mode === 'whole' || items.length === 0
      ? splitBillEqually(total, people)
      : splitBillByItems({
          items: items.map((item) => ({
            id: item.id,
            name: item.name,
            price: toMinor(item.price),
            selected: item.selected,
            sharedBy: item.sharedBy.filter((id) => people.includes(id)),
          })),
          billTotal: total,
          payerId: payer,
          people,
        })
  const excluded = mode === 'item' ? items.filter((i) => !i.selected) : []
  const extra = total - itemsTotal

  const canReview =
    total > 0 && !!paidBy && people.length > 0 && title.trim().length >= 2

  const updateItem = (id: string, change: Partial<Item>) =>
    setItems((list) =>
      list.map((item) => (item.id === id ? { ...item, ...change } : item)),
    )

  const togglePerson = (id: string) => {
    const on = !people.includes(id)
    const next = participants
      .map((p) => p.id)
      .filter((pid) => (pid === id ? on : people.includes(pid)))
    setPeople(next)
    if (on) {
      // Someone joining shares every item by default.
      setItems((list) =>
        list.map((item) => ({
          ...item,
          sharedBy: [...item.sharedBy, id],
        })),
      )
    }
  }

  const save = async () => {
    if (!paidBy) return
    setSaving(true)
    try {
      const paidFor = shares
        .filter((share) => share.total > 0)
        .map((share) => ({
          participant: share.participantId,
          shares: share.total,
        }))
      let documents: {
        id: string
        url: string
        width: number
        height: number
      }[] = []
      if (photo && enableExpenseDocuments) {
        const { url } = await uploadToS3(photo.file)
        documents = [
          { id: randomId(), url, width: photo.width, height: photo.height },
        ]
      }
      const itemLines = items
        .map(
          (item) =>
            `${item.selected ? '' : '(not split) '}${item.name}: ${money(toMinor(item.price))}`,
        )
        .join('\n')
      await createExpense({
        groupId,
        participantId: activeUserId ?? undefined,
        expenseFormValues: {
          title: title.trim(),
          expenseDate: date ?? todayForDateInput(),
          category: 0,
          amount: total,
          paidBy,
          paidFor,
          splitMode: 'BY_AMOUNT',
          saveDefaultSplittingOptions: false,
          isReimbursement: false,
          documents,
          notes: itemLines ? itemLines.substring(0, 5000) : undefined,
          recurrenceRule: 'NONE',
          originalCurrency: group.currencyCode,
        },
      })
      utils.groups.expenses.invalidate()
      utils.groups.stats.invalidate()
      router.push(`/groups/${groupId}/expenses`)
    } catch {
      toast({ title: t('saveError'), variant: 'destructive' })
      setSaving(false)
    }
  }

  // ---------------------------------------------------------------------
  // Step 1: camera

  if (step === 'camera') {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-6 p-6 pt-8">
          <h1 className="text-xl font-semibold">{t('title')}</h1>
          <p className="text-muted-foreground text-center">{t('snapHint')}</p>
          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-md">
            <PhotoButton capture onFile={onPhoto} className="flex-1">
              <Camera className="w-4 h-4 mr-2" />
              {t('takePhoto')}
            </PhotoButton>
            <PhotoButton onFile={onPhoto} className="flex-1" variant="outline">
              <ImageIcon className="w-4 h-4 mr-2" />
              {t('pickPhoto')}
            </PhotoButton>
          </div>
          <Button variant="ghost" onClick={() => setStep('details')}>
            {t('skip')}
          </Button>
        </CardContent>
      </Card>
    )
  }

  // ---------------------------------------------------------------------
  // Step 2: tell us about it

  if (step === 'details') {
    return (
      <Card>
        <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
          <StepHeader onBack={() => setStep('camera')}>
            {t('detailsTitle')}
          </StepHeader>

          {photoState !== 'none' && (
            <div className="flex gap-3 items-center rounded-lg border p-3">
              {photo ? (
                <Image
                  src={photo.dataUrl}
                  width={52}
                  height={68}
                  alt={t('photoAlt')}
                  className="w-[52px] h-[68px] object-cover rounded"
                  unoptimized
                />
              ) : (
                <div className="w-[52px] h-[68px] rounded bg-muted" />
              )}
              <div className="text-sm">
                {photoState === 'reading' && (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t('readingPhoto')}
                  </span>
                )}
                {photoState === 'read' && (
                  <>
                    {merchant && <div className="font-medium">{merchant}</div>}
                    <div className="text-muted-foreground">
                      {t('readFromPhoto', {
                        count: items.length,
                        total: money(total),
                      })}
                    </div>
                    {photoUnsure && (
                      <div className="text-amber-700 dark:text-amber-400">
                        {t('checkItems')}
                      </div>
                    )}
                  </>
                )}
                {photoState === 'error' && (
                  <span className="text-destructive">{t('photoError')}</span>
                )}
              </div>
            </div>
          )}

          <div
            role="tablist"
            aria-label={t('howToAdd')}
            className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
          >
            {(['voice', 'type', 'form'] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={cn(
                  'h-10 rounded-md text-sm',
                  tab === id ? 'bg-background font-semibold shadow-sm' : '',
                )}
              >
                {t(`tabs.${id}`)}
              </button>
            ))}
          </div>

          {tab === 'voice' && (
            <VoiceInput
              value={words}
              onChange={setWords}
              lang={locale.startsWith('en') ? 'en-IN' : locale}
            />
          )}
          {tab === 'type' && (
            <div className="flex flex-col gap-2">
              <label htmlFor="snap-words" className="text-sm font-medium">
                {t('typeLabel')}
              </label>
              <Textarea
                id="snap-words"
                rows={3}
                className="text-base"
                maxLength={INSTRUCTIONS_LIMIT}
                placeholder={t('typePlaceholder')}
                value={words}
                onChange={(e) => setWords(e.target.value)}
              />
            </div>
          )}
          {tab === 'form' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label htmlFor="snap-title" className="text-sm font-medium">
                  {t('description')}
                </label>
                <Input
                  id="snap-title"
                  className="text-base"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-sm font-medium">{t('paidBy')}</div>
                <Chips
                  options={participants}
                  isOn={(id) => paidBy === id}
                  onToggle={(id) => setPaidBy(id)}
                />
              </div>
            </div>
          )}

          {understood && words.trim() === understoodWords && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 dark:bg-blue-950 dark:border-blue-900 p-3 text-sm">
              <div className="font-semibold">{t('understood')}</div>
              <div>
                {understood.paidBy
                  ? t('understoodPaidBy', { name: nameOf(understood.paidBy) })
                  : t('understoodNoPayer')}
                {' · '}
                {understood.people.map(nameOf).join(', ')}
              </div>
            </div>
          )}

          <Button
            className="h-12"
            onClick={toItems}
            disabled={understanding || photoState === 'reading'}
          >
            {understanding || photoState === 'reading' ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : null}
            {t('nextWhoWhat')}
          </Button>
        </CardContent>
      </Card>
    )
  }

  // ---------------------------------------------------------------------
  // Step 3: who and what

  const footer = (
    <div className="grid grid-cols-3 gap-2 border-t pt-3">
      {shares.map((share) => (
        <div key={share.participantId} className="text-sm">
          <div className="text-muted-foreground">
            {nameOf(share.participantId)}
          </div>
          <div className="font-semibold">{money(share.total)}</div>
        </div>
      ))}
    </div>
  )

  if (step === 'items') {
    const allOn = items.every((item) => item.selected)
    return (
      <Card>
        <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
          <StepHeader onBack={() => setStep('details')}>
            {t('itemsTitle')}
          </StepHeader>

          <div className="flex flex-col gap-2">
            <div className="text-sm font-medium">{t('paidBy')}</div>
            <Chips
              options={participants}
              isOn={(id) => paidBy === id}
              onToggle={(id) => setPaidBy(id)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <div className="text-sm font-medium">{t('splitWith')}</div>
            <Chips
              options={participants}
              isOn={(id) => people.includes(id)}
              onToggle={togglePerson}
            />
          </div>

          <div
            role="tablist"
            aria-label={t('splitMethod')}
            className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
          >
            {(['item', 'whole'] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={mode === id}
                onClick={() => setMode(id)}
                className={cn(
                  'h-10 rounded-md text-sm',
                  mode === id ? 'bg-background font-semibold shadow-sm' : '',
                )}
              >
                {t(`modes.${id}`)}
              </button>
            ))}
          </div>

          {mode === 'item' && (
            <>
              <div className="flex justify-between items-center">
                <div className="text-sm text-muted-foreground">
                  {t('itemsSelected', {
                    on: items.filter((i) => i.selected).length,
                    count: items.length,
                  })}
                </div>
                {items.length > 0 && (
                  <Button
                    variant="link"
                    size="sm"
                    onClick={() =>
                      setItems((list) =>
                        list.map((item) => ({ ...item, selected: !allOn })),
                      )
                    }
                  >
                    {allOn ? t('clearAll') : t('selectAll')}
                  </Button>
                )}
              </div>
              <div className="flex flex-col rounded-lg border divide-y">
                {items.map((item) => {
                  const sharers = item.sharedBy.filter((id) =>
                    people.includes(id),
                  )
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'flex flex-col gap-2 p-3',
                        !item.selected && 'opacity-60',
                      )}
                      data-testid="snap-item"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          className="w-5 h-5 shrink-0"
                          aria-label={t('splitItem', { name: item.name })}
                          checked={item.selected}
                          onChange={() =>
                            updateItem(item.id, { selected: !item.selected })
                          }
                        />
                        <Input
                          aria-label={t('itemName')}
                          className="flex-1"
                          value={item.name}
                          onChange={(e) =>
                            updateItem(item.id, { name: e.target.value })
                          }
                        />
                        <Input
                          aria-label={t('itemPrice')}
                          className="w-24 text-right"
                          inputMode="decimal"
                          value={item.price}
                          onChange={(e) =>
                            updateItem(item.id, { price: e.target.value })
                          }
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('removeItem', { name: item.name })}
                          onClick={() =>
                            setItems((list) =>
                              list.filter((i) => i.id !== item.id),
                            )
                          }
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                      {item.selected ? (
                        <div className="flex flex-wrap gap-1 pl-7 items-center">
                          {people.map((id) => (
                            <Chip
                              key={id}
                              small
                              on={item.sharedBy.includes(id)}
                              onClick={() =>
                                updateItem(item.id, {
                                  sharedBy: item.sharedBy.includes(id)
                                    ? item.sharedBy.filter((x) => x !== id)
                                    : [...item.sharedBy, id],
                                })
                              }
                            >
                              {nameOf(id)}
                            </Chip>
                          ))}
                          <span className="text-xs text-muted-foreground">
                            {sharers.length
                              ? t('each', {
                                  amount: money(
                                    Math.round(
                                      toMinor(item.price) / sharers.length,
                                    ),
                                  ),
                                })
                              : t('pickWho')}
                          </span>
                        </div>
                      ) : (
                        <div className="pl-7 text-xs text-muted-foreground">
                          {t('notSplit')}
                        </div>
                      )}
                    </div>
                  )
                })}
                <div className="p-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={items.length >= MAX_ITEMS}
                    onClick={() =>
                      setItems((list) => [
                        ...list,
                        {
                          id: randomId(),
                          name: '',
                          price: '',
                          selected: true,
                          sharedBy: people,
                        },
                      ])
                    }
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    {t('addItem')}
                  </Button>
                </div>
              </div>
            </>
          )}

          <div className="flex flex-col gap-2">
            <label htmlFor="snap-total" className="text-sm font-medium">
              {t('billTotal')}
            </label>
            <Input
              id="snap-total"
              inputMode="decimal"
              className="text-base"
              placeholder={
                itemsTotal ? formatAmountAsDecimal(itemsTotal, currency) : ''
              }
              value={billTotal}
              onChange={(e) => setBillTotal(e.target.value)}
            />
            {mode === 'item' && items.length > 0 && extra !== 0 && (
              <p className="text-xs text-muted-foreground">
                {t(extra > 0 ? 'extraShared' : 'discountShared', {
                  amount: money(Math.abs(extra)),
                })}
              </p>
            )}
          </div>

          {footer}
          <Button
            className="h-12"
            disabled={!canReview}
            onClick={() => setStep('review')}
          >
            {t('review')}
          </Button>
          {!canReview && (
            <p className="text-xs text-muted-foreground text-center">
              {t('reviewNeeds')}
            </p>
          )}
        </CardContent>
      </Card>
    )
  }

  // ---------------------------------------------------------------------
  // Step 4: check and save

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
        <StepHeader onBack={() => setStep('items')}>
          {t('reviewTitle')}
        </StepHeader>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border p-4 text-sm">
          <dt className="text-muted-foreground">{t('description')}</dt>
          <dd className="font-medium text-right">{title}</dd>
          <dt className="text-muted-foreground">{t('total')}</dt>
          <dd className="font-medium text-right">{money(total)}</dd>
          <dt className="text-muted-foreground">{t('paidBy')}</dt>
          <dd className="font-medium text-right">
            {paidBy ? nameOf(paidBy) : ''}
          </dd>
        </dl>
        <div className="flex flex-col rounded-lg border divide-y">
          {shares.map((share) => (
            <div
              key={share.participantId}
              className="flex justify-between gap-3 p-3"
              data-testid="snap-share"
            >
              <div className="min-w-0">
                <div className="font-medium">{nameOf(share.participantId)}</div>
                <div className="text-xs text-muted-foreground">
                  {share.items.length
                    ? share.items
                        .map(
                          (line) =>
                            `${items.find((i) => i.id === line.itemId)?.name ?? ''} ${money(line.amount)}`,
                        )
                        .join(', ') +
                      (share.adjustment
                        ? ` · ${t('taxPart', { amount: money(share.adjustment) })}`
                        : '')
                    : share.total
                      ? t('equalShare')
                      : t('notInThisOne')}
                </div>
              </div>
              <div className="font-semibold">{money(share.total)}</div>
            </div>
          ))}
        </div>
        {excluded.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {t('notSplitList', {
              names: excluded.map((i) => i.name).join(', '),
              name: paidBy ? nameOf(paidBy) : '',
            })}
          </p>
        )}
        {photo && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <ImageIcon className="w-4 h-4" />
            {enableExpenseDocuments ? t('photoAttached') : t('photoNotKept')}
          </p>
        )}
        <Button className="h-12" onClick={save} disabled={saving}>
          {saving ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Check className="w-4 h-4 mr-2" />
          )}
          {t('save', { group: group.name })}
        </Button>
      </CardContent>
    </Card>
  )
}

function StepHeader({
  onBack,
  children,
}: {
  onBack: () => void
  children: ReactNode
}) {
  const t = useTranslations('SnapSplit')
  return (
    <div className="flex items-center gap-2">
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('back')}
        onClick={onBack}
      >
        <ArrowLeft className="w-5 h-5" />
      </Button>
      <h1 className="text-xl font-semibold">{children}</h1>
    </div>
  )
}

function Chip({
  on,
  small,
  onClick,
  children,
}: {
  on: boolean
  small?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'rounded-full border font-semibold',
        small ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm',
        on
          ? 'border-primary bg-accent text-foreground'
          : 'border-input bg-background text-muted-foreground',
      )}
    >
      {children}
    </button>
  )
}

function Chips({
  options,
  isOn,
  onToggle,
}: {
  options: { id: string; name: string }[]
  isOn: (id: string) => boolean
  onToggle: (id: string) => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <Chip
          key={option.id}
          on={isOn(option.id)}
          onClick={() => onToggle(option.id)}
        >
          {option.name}
        </Chip>
      ))}
    </div>
  )
}

function PhotoButton({
  capture,
  onFile,
  className,
  variant,
  children,
}: {
  capture?: boolean
  onFile: (file: File | undefined) => void
  className?: string
  variant?: 'outline'
  children: ReactNode
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        // Opens the camera on phones; desktops show a file picker.
        capture={capture ? 'environment' : undefined}
        className="hidden"
        data-testid={capture ? 'snap-camera-input' : 'snap-gallery-input'}
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      <Button
        className={cn('h-12', className)}
        variant={variant}
        onClick={() => input.current?.click()}
      >
        {children}
      </Button>
    </>
  )
}

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: (event: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>
  }) => void
  onend: () => void
  onerror: () => void
  start: () => void
  stop: () => void
}

/**
 * The browser's own speech-to-text (free, no server). The transcript lands in
 * a textarea the user can correct before it is used.
 */
function VoiceInput({
  value,
  onChange,
  lang,
}: {
  value: string
  onChange: (value: string) => void
  lang: string
}) {
  const t = useTranslations('SnapSplit')
  const [listening, setListening] = useState(false)
  const [supported, setSupported] = useState(true)
  const recognition = useRef<SpeechRecognitionLike | null>(null)

  useEffect(() => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike
      webkitSpeechRecognition?: new () => SpeechRecognitionLike
    }
    const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!Recognition) {
      setSupported(false)
      return
    }
    const r = new Recognition()
    r.lang = lang
    r.continuous = true
    r.interimResults = true
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    recognition.current = r
    return () => r.stop()
  }, [lang])

  const toggle = () => {
    const r = recognition.current
    if (!r) return
    if (listening) {
      r.stop()
      return
    }
    const before = value ? value.trimEnd() + ' ' : ''
    r.onresult = (event) => {
      const heard = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join('')
      onChange((before + heard).substring(0, INSTRUCTIONS_LIMIT))
    }
    r.start()
    setListening(true)
  }

  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border p-4">
      {supported ? (
        <>
          <button
            type="button"
            onClick={toggle}
            aria-label={listening ? t('micStop') : t('micStart')}
            className={cn(
              'w-20 h-20 rounded-full flex items-center justify-center text-white',
              listening ? 'bg-red-700' : 'bg-primary',
            )}
          >
            <Mic className="w-8 h-8" />
          </button>
          <div className="text-sm font-medium">
            {listening ? t('micStop') : t('micStart')}
          </div>
        </>
      ) : (
        <p className="text-sm text-muted-foreground text-center">
          {t('voiceUnsupported')}
        </p>
      )}
      <Textarea
        aria-label={t('transcript')}
        rows={3}
        className="text-base w-full"
        maxLength={INSTRUCTIONS_LIMIT}
        placeholder={t('voiceHint')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

/** Today as yyyy-mm-dd, which the expense schema coerces to a date. */
function todayForDateInput() {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
