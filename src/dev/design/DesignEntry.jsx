import React from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { SCREENS } from './screens.js'

// /__design/:screen -> the real route for that screen (fixture data comes from the fake client).
export default function DesignEntry() {
  const { screen } = useParams()
  const s = SCREENS[screen]
  if (!s) return <div style={{ padding: 24 }}>Unknown design screen: {screen}</div>
  globalThis.__designScreen = screen   // step117b: some fixture rows are only served for one screen (fakeSupabase.js)
  return <Navigate to={s.path} replace />
}
