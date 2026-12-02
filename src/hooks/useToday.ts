import { useEffect, useState } from 'react'
import { todayStr } from '../lib/dates'

/** Local "today" that rolls over at midnight and when the tab regains focus. */
export function useToday() {
  const [today, setToday] = useState(todayStr)
  useEffect(() => {
    const tick = () => setToday((t) => { const n = todayStr(); return n === t ? t : n })
    const id = setInterval(tick, 30_000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [])
  return today
}
