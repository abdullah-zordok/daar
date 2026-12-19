import { createContext, useEffect, useRef, useState, type ComponentProps } from 'react'
import type { Stages as PlanDialog } from './StagePlanner'

export const RefreshBag = createContext<() => void>(() => {})

// Leave the underlying library/comparison mounted while fetching the modal.
// A page-level Suspense boundary would hide the caller and lose its focus.
let ready: typeof PlanDialog | undefined
export function Stages(props: ComponentProps<typeof PlanDialog>) {
  const [Page, setPage] = useState(() => ready)
  const [failed, setFailed] = useState(false)
  const panel = useRef<HTMLDialogElement>(null)
  const { T, close } = props
  useEffect(() => {
    if (Page) return
    let open = true
    const dialog = panel.current!
    dialog.showModal()
    import('./StagePlanner').then(
      ({ Stages }) => {
        ready = Stages
        if (open) setPage(() => Stages)
      },
      () => {
        if (open) setFailed(true)
      },
    )
    return () => {
      open = false
      dialog.close()
    }
  }, [Page])
  if (Page) return <Page {...props} />
  return (
    <dialog ref={panel} onCancel={close} aria-label={T('خطة التأثيث', 'Furnishing plan')}>
      <div className="pad">
        <p role={failed ? 'alert' : 'status'}>
          {failed
            ? T(
                'تعذّر فتح الخطة. احفظ عملك ثم أعد تحميل الصفحة.',
                'Cannot open plan. Save your work and reload.',
              )
            : T('جارٍ فتح الخطة…', 'Opening plan…')}
        </p>
        <button onClick={close}>{T('إغلاق', 'Close')}</button>
      </div>
    </dialog>
  )
}
