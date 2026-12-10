'use client'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/use-toast'
import { useActiveUser } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import { trpc } from '@/trpc/client'
import { Check, MessageSquare, RotateCcw, Trash2 } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'

type Kind = 'NOTE' | 'CORRECTION' | 'DUPLICATE' | 'REMOVE' | 'NOT_RECEIVED'

const EXPENSE_KINDS: Kind[] = ['CORRECTION', 'DUPLICATE', 'REMOVE']
const SETTLEMENT_KINDS: Kind[] = ['NOT_RECEIVED', 'CORRECTION', 'DUPLICATE']

/**
 * Comments under an expense or a settlement. Members who did not add it
 * can't change it, so this is where they ask for a fix; the person who added
 * it marks each comment done.
 */
export function ExpenseComments({
  groupId,
  expenseId,
  isSettlement,
  participants,
}: {
  groupId: string
  expenseId: string
  isSettlement: boolean
  participants: { id: string; name: string }[]
}) {
  const t = useTranslations('ExpenseComments')
  const format = useFormatter()
  const { toast } = useToast()
  const activeUserId = useActiveUser(groupId)
  const utils = trpc.useUtils()
  const { data } = trpc.groups.expenses.comments.list.useQuery({
    groupId,
    expenseId,
  })
  const refresh = () =>
    Promise.all([
      utils.groups.expenses.comments.list.invalidate({ groupId, expenseId }),
      utils.groups.expenses.list.invalidate(),
    ])
  const onError = (error: { message: string }) =>
    toast({
      title: t('failed'),
      description: error.message,
      variant: 'destructive',
    })
  const create = trpc.groups.expenses.comments.create.useMutation({ onError })
  const resolve = trpc.groups.expenses.comments.resolve.useMutation({ onError })
  const remove = trpc.groups.expenses.comments.delete.useMutation({ onError })

  const [kind, setKind] = useState<Kind>('NOTE')
  const [text, setText] = useState('')
  const kinds = isSettlement ? SETTLEMENT_KINDS : EXPENSE_KINDS
  const canPost = kind !== 'NOTE' || text.trim().length > 0

  const nameOf = (participantId: string | null) =>
    participants.find((p) => p.id === participantId)?.name ?? t('someone')

  const post = async () => {
    if (!canPost) return
    await create.mutateAsync({
      groupId,
      expenseId,
      kind,
      text: text.trim(),
      participantId:
        activeUserId && activeUserId !== 'None' ? activeUserId : undefined,
    })
    setKind('NOTE')
    setText('')
    await refresh()
  }

  const comments = data?.comments ?? []

  return (
    <Card className="mt-4" data-testid="expense-comments">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5" />
          {t('title')}
        </CardTitle>
        <CardDescription>
          {t(isSettlement ? 'descriptionSettlement' : 'description')}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {comments.length > 0 && (
          <ul className="flex flex-col gap-3">
            {comments.map((comment) => (
              <li
                key={comment.id}
                data-testid="expense-comment"
                className={cn(
                  'rounded-xl border p-3 text-sm',
                  comment.resolvedAt && 'opacity-60',
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{nameOf(comment.participantId)}</strong>
                  {comment.kind !== 'NOTE' && (
                    <Badge
                      variant={
                        comment.kind === 'REMOVE' ||
                        comment.kind === 'NOT_RECEIVED'
                          ? 'destructive'
                          : 'secondary'
                      }
                    >
                      {t(`kinds.${comment.kind}`)}
                    </Badge>
                  )}
                  {comment.resolvedAt && (
                    <Badge variant="outline">
                      <Check className="w-3 h-3 mr-1" />
                      {t('done')}
                    </Badge>
                  )}
                  <span className="text-xs text-muted-foreground">
                    {format.relativeTime(new Date(comment.createdAt))}
                  </span>
                </div>
                {comment.text && (
                  <p className="mt-1 whitespace-pre-wrap break-words">
                    {comment.text}
                  </p>
                )}
                {(data?.canResolve || comment.isMine) && (
                  <div className="mt-2 flex gap-1">
                    {data?.canResolve && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={resolve.isPending}
                        onClick={async () => {
                          await resolve.mutateAsync({
                            groupId,
                            expenseId,
                            commentId: comment.id,
                            resolved: !comment.resolvedAt,
                          })
                          await refresh()
                        }}
                      >
                        {comment.resolvedAt ? (
                          <>
                            <RotateCcw className="w-4 h-4 mr-1" />
                            {t('reopen')}
                          </>
                        ) : (
                          <>
                            <Check className="w-4 h-4 mr-1" />
                            {t('markDone')}
                          </>
                        )}
                      </Button>
                    )}
                    {comment.isMine && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        disabled={remove.isPending}
                        onClick={async () => {
                          await remove.mutateAsync({
                            groupId,
                            expenseId,
                            commentId: comment.id,
                          })
                          await refresh()
                        }}
                      >
                        <Trash2 className="w-4 h-4 mr-1" />
                        {t('delete')}
                      </Button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-col gap-2">
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label={t('kindLabel')}
          >
            {kinds.map((k) => (
              <Button
                key={k}
                type="button"
                size="sm"
                variant={kind === k ? 'default' : 'outline'}
                aria-pressed={kind === k}
                onClick={() => setKind(kind === k ? 'NOTE' : k)}
              >
                {t(`kinds.${k}`)}
              </Button>
            ))}
          </div>
          <Textarea
            value={text}
            maxLength={1000}
            onChange={(e) => setText(e.target.value)}
            placeholder={t(
              kind === 'CORRECTION' ? 'placeholderCorrection' : 'placeholder',
            )}
            aria-label={t('placeholder')}
          />
          <div>
            <Button
              type="button"
              onClick={post}
              disabled={!canPost || create.isPending}
            >
              {create.isPending ? t('posting') : t('post')}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
