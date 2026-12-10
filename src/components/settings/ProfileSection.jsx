// ─── ProfileSection ───────────────────────────────────────────────────────────
// step118: design-reference/settings-profile.html. Photo (Upload photo / Remove photo, JPG PNG WebP up to 5 MB; the crop dialog is
// AvatarDialog), then Full name, Email (read-only), Phone, Role (read-only), Department, Job title, Bio. One save bar.
// Language, time zone and date format are NOT here any more: nothing in the app used them (listed in handover 55).
import React, { useState, useEffect } from 'react'
import { useProfileSettings, useUpdateProfile, useSaveAvatar } from '../../hooks/useSettings.js'
import { useAuthStore } from '../../stores/authStore.js'
import { useConfirm } from '../../hooks/useConfirm.js'
import { toast } from '../../stores/toastStore.js'
import { Avatar } from '../ui/Avatar.jsx'
import { Skeleton } from '../ui/Skeleton.jsx'
import { ErrorCard } from '../ui/StateCards.jsx'
import { SettingCard, Field, FieldGrid, SaveBar } from './SettingsShared.jsx'
import { AvatarDialog } from './AvatarDialog.jsx'

export function ProfileSection() {
  const { data: profile, isLoading, isError, refetch } = useProfileSettings()
  const updateMutation = useUpdateProfile()
  const removePhoto = useSaveAvatar()
  const { updateUser } = useAuthStore()
  const ask = useConfirm()
  const [form, setForm] = useState(null)
  const [dirty, setDirty] = useState(false)
  const [photoOpen, setPhotoOpen] = useState(false)

  useEffect(() => { if (profile && !form) setForm({ ...profile }) }, [profile]) // eslint-disable-line react-hooks/exhaustive-deps

  if (isError && !form) return <ErrorCard title="We could not load your profile" onRetry={() => refetch()} />
  if (isLoading || !form) return <ProfileSkeleton />

  const set = (field) => (e) => { setForm((f) => ({ ...f, [field]: e.target.value })); setDirty(true) }
  const handleSave = async () => {
    await updateMutation.mutateAsync(form)
    updateUser({ name: form.name, department: form.department })
    setDirty(false)
  }
  const handleCancel = () => { setForm({ ...profile }); setDirty(false) }
  const photo = profile.avatarUrl

  const remove = async () => {
    const ok = await ask({ title: 'Remove your photo?', body: 'Your initials will show instead.', confirmLabel: 'Remove photo', tone: 'warn' })
    if (!ok) return
    try { await removePhoto.mutateAsync({ blob: null }); toast.success('Photo removed') } catch (err) { toast.error(err?.message || 'Could not remove the photo. Try again.') }
  }

  return (
    <>
      <SettingCard title="Profile">
        <div className="flex gap-4 items-center flex-wrap">
          <Avatar src={photo} name={form.name} size="2xl" photo={false} className="!w-16 !h-16" />
          <div className="flex flex-col gap-1.5">
            <div className="font-bold">Profile photo</div>
            <span className="text-ds-12.5 text-gray-500 max-w-[380px]">JPG, PNG or WebP, up to 5 MB. It shows next to your name in the top bar, Members, comments, meetings and History.</span>
            <div className="flex gap-2.5 flex-wrap">
              <button type="button" className="btn-secondary" onClick={() => setPhotoOpen(true)}>{photo ? 'Change photo' : 'Upload photo'}</button>
              {photo && <button type="button" className="btn-secondary" onClick={remove} disabled={removePhoto.isPending}>Remove</button>}
            </div>
          </div>
        </div>

        <FieldGrid cols={2}>
          <Field label="Full name"><input className="input-base" value={form.name} onChange={set('name')} placeholder="Your name" /></Field>
          <Field label="Email" hint="Sign-in email. Ask an Admin to change it."><input type="email" className="input-base bg-gray-50 text-gray-600" value={form.email} readOnly /></Field>
        </FieldGrid>
        <FieldGrid cols={2}>
          <Field label="Phone"><input type="tel" className="input-base" value={form.phone} onChange={set('phone')} placeholder="+880 1XXX XXXXXX" /></Field>
          <Field label="Role" hint="Set by an Admin."><input className="input-base bg-gray-50 text-gray-600" value={form.title} readOnly /></Field>
        </FieldGrid>
        <FieldGrid cols={2}>
          <Field label="Department"><input className="input-base" value={form.department} onChange={set('department')} placeholder="Sales, Engineering..." /></Field>
          <Field label="Job title"><input className="input-base" maxLength={100} value={form.jobTitle} onChange={set('jobTitle')} placeholder="e.g. Product Manager" /></Field>
        </FieldGrid>
        <Field label="Bio (optional)" hint="Up to 500 characters.">
          <textarea className="input-base resize-none min-h-[90px]" rows={3} maxLength={500} value={form.bio} onChange={set('bio')} placeholder="Tell us a little about yourself..." />
        </Field>
      </SettingCard>

      <SaveBar onSave={handleSave} onCancel={handleCancel} isPending={updateMutation.isPending} isDirty={dirty} />
      {photoOpen && <AvatarDialog onClose={() => setPhotoOpen(false)} />}
    </>
  )
}

function ProfileSkeleton() {
  return (
    <div className="bg-white border border-gray-200 rounded-3xl p-[22px] flex flex-col gap-4" aria-busy="true" aria-label="Loading profile">
      <div className="flex items-center gap-4"><Skeleton className="w-16 h-16 rounded-full flex-shrink-0" /><div className="space-y-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-24" /></div></div>
      <div className="grid grid-cols-2 gap-4">{Array.from({ length: 4 }).map((_, i) => (<div key={i} className="space-y-1.5"><Skeleton className="h-3 w-20" /><Skeleton className="h-11 w-full rounded-xl" /></div>))}</div>
    </div>
  )
}
