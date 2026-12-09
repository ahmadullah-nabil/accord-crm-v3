// ─── ProspectComments ─────────────────────────────────────────────────────────
// step089. The prospect page's comment history: a single always-visible box at the
// top (Post, or Ctrl/Cmd+Enter), then the comments newest first, 20 at a time with
// "Show more". Nothing else — no tabs, no activity types.
//
//   add      optimistic (the comment shows at once, with a faint "sending" look); the saved
//            row then takes its place and stays; if the save fails it is taken back, the text
//            returns to the box with the real error and a Retry (step101).
//   edit     author only (the database enforces it too) — in place, Save / Cancel
//   delete   author, or an Admin for any comment — always asks first
//   time     relative ("3h ago"); the exact date and time on hover
//   body     plain text, line breaks kept, links / emails clickable
import React, { useRef, useState } from 'react'
import { useConfirm } from '../../hooks/useConfirm.js'
import { Avatar } from '../ui/Avatar.jsx'
import { LinkedText } from '../ui/LinkedText.jsx'
import { FormError } from '../ui/FormKit.jsx'
import { useAuthStore } from '../../stores/authStore.js'
import { isAdmin } from '../../lib/permissions.js'
import { relativeTimeLong, exactDateTime } from '../../lib/relativeTime.js'
import { COMMENT_MAX } from '../../services/prospectsService.js'
import { visibleRows, createSubmitGate, restoreDraft } from '../../lib/commentCache.js'
import {
  useProspectComments, useAddComment, useUpdateComment, useDeleteComment,
} from '../../hooks/useProspects.js'

// design-reference/prospect-detail.html: min-height 80, padding 10/14, 1px #CBD2D9, 8px radius, 14px text.
const field = 'w-full min-h-[80px] px-[14px] py-[10px] border border-gray-300 rounded-xl bg-white text-sm text-gray-900 placeholder:text-gray-500 resize-none focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20'
const linkBtn = 'text-[13px] text-gray-500 hover:text-teal-700 hover:underline disabled:opacity-60'

function Composer({ prospectId }) {
  const add = useAddComment(prospectId)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const ref = useRef(null)
  const empty = text.trim() === ''

  // The text is only cleared when the comment is really saved: the box empties at once (the
  // optimistic row shows above), and a real failure puts the text back with the real reason
  // and a Retry. Nothing a person typed is ever lost.
  // step106: `sending` blocks a second submit in the same tick (key repeat, double click) before
  // React has re-rendered; the button shows "Saving…" until the server has answered. The draft is
  // kept for a failed save (put back in the box with the reason).
  const gate = useRef(createSubmitGate())
  const send = (body) => {
    if (!gate.current.begin()) return
    setError(''); setText('')
    add.mutate(body, {
      onError: (e) => { setText((t) => restoreDraft(t, body)); setError(e?.message || 'Could not post the comment.'); ref.current?.focus() },
      onSettled: () => { gate.current.end() },
    })
  }
  const post = () => { if (!empty && !add.isPending) send(text) }
  const retry = () => { if (!add.isPending && text.trim()) send(text) }

  return (
    <>
      <label htmlFor="prospect-comment-box" className="sr-only">Add a comment</label>
      <textarea
        id="prospect-comment-box" ref={ref} rows={3} maxLength={COMMENT_MAX}
        className={field} placeholder="Add a comment..." value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); post() } }}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-ds-12.5 text-gray-500">Ctrl+Enter to post</span>
        {text.length > COMMENT_MAX - 200 && (
          <span className="text-xs text-gray-400 tnum ml-auto">{text.length}/{COMMENT_MAX}</span>
        )}
        <button type="button" onClick={post} disabled={empty || add.isPending}
                className="btn-primary">
          {add.isPending ? 'Saving…' : 'Post'}
        </button>
      </div>
      {error && (
        <div className="flex items-start gap-2">
          <div className="flex-1"><FormError>{error}</FormError></div>
          <button type="button" onClick={retry} disabled={empty || add.isPending}
                  className="text-sm text-teal-700 hover:underline whitespace-nowrap disabled:opacity-60">Retry</button>
        </div>
      )}
    </>
  )
}

function CommentItem({ c, prospectId, me, admin }) {
  const update = useUpdateComment(prospectId)
  const remove = useDeleteComment(prospectId)
  const ask = useConfirm()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(c.body)
  const [error, setError] = useState('')

  const mine = Boolean(me) && c.createdBy === me
  const canEdit = mine && !c.pending
  const canDelete = (mine || admin) && !c.pending
  const edited = !c.pending && new Date(c.updatedAt) - new Date(c.createdAt) > 1500
  const name = c.authorName || 'Former member'

  const save = () => {
    if (!draft.trim()) { setError('A comment cannot be empty.'); return }
    setError('')
    update.mutate({ id: c.id, body: draft }, {
      onSuccess: () => setEditing(false),
      onError: (e) => setError(e?.message || 'Could not save.'),
    })
  }
  const del = async () => {
    if (!(await ask({ title: 'Delete this comment?', body: 'The comment is removed from this prospect.', confirmLabel: 'Delete comment', cancelLabel: 'Keep comment' }))) return
    setError('')
    remove.mutate(c.id, { onError: (e) => setError(e?.message || 'Could not delete.') })
  }

  return (
    <li className={`flex gap-3 py-3.5 border-t border-gray-200 ${c.pending || remove.isPending ? 'opacity-60' : ''}`}>
      <Avatar src={c.authorAvatar} name={name} size="row" className="flex-shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2 flex-wrap">
          <b>{name}</b>
          <time dateTime={c.createdAt} title={exactDateTime(c.createdAt)} className="text-ds-12.5 text-gray-500">
            {c.pending ? 'sending…' : relativeTimeLong(c.createdAt)}
          </time>
          {edited && <span className="text-xs text-gray-400" title={`Edited ${exactDateTime(c.updatedAt)}`}>edited</span>}
        </div>

        {editing ? (
          <div className="mt-1">
            <textarea rows={3} maxLength={COMMENT_MAX} className={field} value={draft} autoFocus
                      aria-label="Edit comment text" onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save() }
                        if (e.key === 'Escape') { e.stopPropagation(); setEditing(false) }
                      }} />
            <div className="flex gap-2 mt-1.5">
              <button type="button" onClick={save} disabled={update.isPending} className="btn-primary">
                {update.isPending ? 'Saving…' : 'Save'}
              </button>
              <button type="button" onClick={() => setEditing(false)} disabled={update.isPending} className="btn-secondary">Cancel</button>
            </div>
          </div>
        ) : (
          <p className="mt-0.5 whitespace-pre-wrap break-words"><LinkedText text={c.body} /></p>
        )}
        {error && <div className="mt-1.5"><FormError>{error}</FormError></div>}
      </div>
      {(canEdit || canDelete) && !editing && (
        <span className="text-[13px] text-gray-500 whitespace-nowrap">
          {canEdit && (
            <button type="button" onClick={() => { setDraft(c.body); setError(''); setEditing(true) }}
                    aria-label="Edit comment" className={linkBtn}>Edit</button>
          )}
          {canEdit && canDelete && ' · '}
          {canDelete && (
            <button type="button" onClick={del} disabled={remove.isPending} aria-label="Delete comment" className={linkBtn}>Delete</button>
          )}
        </span>
      )}
    </li>
  )
}

export function ProspectComments({ prospectId }) {
  const user = useAuthStore((s) => s.user)
  const admin = isAdmin(user)
  const q = useProspectComments(prospectId)
  const comments = visibleRows(q.data)

  return (
    <section aria-label="Comments" className="bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col gap-4">
      <div className="text-base font-bold">Comments</div>
      <Composer prospectId={prospectId} />

      <div>
        {q.isLoading ? (
          <div className="space-y-3" aria-busy="true">
            {[0, 1].map((i) => (
              <div key={i} className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-gray-100 animate-pulse flex-shrink-0" />
                <div className="flex-1 space-y-1.5 pt-1">
                  <div className="h-3 bg-gray-100 rounded animate-pulse w-1/4" />
                  <div className="h-3 bg-gray-100 rounded animate-pulse w-3/4" />
                </div>
              </div>
            ))}
          </div>
        ) : q.isError ? (
          <div className="text-sm text-gray-500">
            Could not load comments. <button type="button" onClick={() => q.refetch()} className="text-teal-700 hover:underline">Try again</button>
          </div>
        ) : comments.length === 0 ? (
          <p className="text-sm text-gray-500 py-4 border-t border-gray-200">No comments yet.</p>
        ) : (
          <>
            <ul className="flex flex-col gap-4">
              {comments.map((c) => <CommentItem key={c.id} c={c} prospectId={prospectId} me={user?.id} admin={admin} />)}
            </ul>
            {q.hasNextPage && (
              <button type="button" onClick={() => q.fetchNextPage()} disabled={q.isFetchingNextPage}
                      className="mt-4 text-sm text-teal-700 hover:underline disabled:opacity-60">
                {q.isFetchingNextPage ? 'Loading…' : 'Show more'}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}

export default ProspectComments
