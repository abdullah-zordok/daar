import { useEffect, useRef, useState } from 'react'
import { RotateCw, RotateCcw, ZoomIn, ZoomOut, Scan } from 'lucide-react'
import type { Item, Plan } from './domain'
import { arrowMove } from './PlanBoard'
import { createStage, type Stage } from './roomScene'

const sources = ['/room3d/walnut.webp', '/room3d/concrete.webp', '/room3d/planks.webp']
let images: Promise<Record<string, TexImageSource>> | undefined
/** Fetched next to the 3D code. A missing texture leaves a plain colour instead of an empty room. */
function loadImages() {
  return (images ??= Promise.all(
    sources.map(async (src): Promise<[string, TexImageSource]> => {
      const image = new Image()
      image.src = src
      try {
        await image.decode()
        return [src, image]
      } catch {
        images = undefined
        const plain = document.createElement('canvas')
        plain.width = plain.height = 1
        const ink = plain.getContext('2d')!
        ink.fillStyle = '#dedede'
        ink.fillRect(0, 0, 1, 1)
        return [src, plain]
      }
    }),
  ).then(Object.fromEntries))
}
loadImages()

type Props = {
  plan: Plan
  db: Item[]
  index: number
  pick: (i: number) => void
  drop: (plan: Plan, i: number) => void
  nudge: (dx: number, dz: number) => void
  en: boolean
  fallback: () => void
}
export default function Preview(props: Props) {
  const { plan, db, index, nudge, en } = props
  const canvas = useRef<HTMLCanvasElement>(null),
    labels = useRef<HTMLDivElement>(null),
    stage = useRef<Stage | null>(null),
    latest = useRef(props)
  latest.current = props
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let gone = false
    loadImages().then((loaded) => {
      if (gone) return
      try {
        stage.current = createStage({
          canvas: canvas.current!,
          labels: labels.current!,
          images: loaded,
          pick: (i) => latest.current.pick(i),
          drop: (next, i) => latest.current.drop(next, i),
          measure: (cm) =>
            latest.current.en ? cm.toLocaleString('en-US') + ' cm' : cm.toLocaleString('ar-SA') + ' سم',
          fail: () => latest.current.fallback(),
        })
        setReady(true)
      } catch {
        latest.current.fallback()
      }
    })
    return () => {
      gone = true
      stage.current?.dispose()
      stage.current = null
    }
  }, [])
  useEffect(() => stage.current?.update(plan, db), [plan, db, ready])
  useEffect(() => stage.current?.select(index), [index, plan, ready])
  useEffect(() => stage.current?.refresh(), [en])
  return (
    <div className={'viewport' + (ready ? ' ready' : '')} dir="ltr">
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label={
          en
            ? '3D room. Drag a piece to move it or the floor to orbit. Arrow keys move the selected piece.'
            : 'الغرفة ثلاثية الأبعاد. اسحب القطعة لتحريكها أو الأرضية لتدوير المشهد. الأسهم تحرّك القطعة المحددة.'
        }
        onKeyDown={(e) => arrowMove(e, nudge)}
      />
      <div ref={labels} className="roomLabels" aria-hidden="true" />
      <div className="camera">
        {(
          [
            ['ccw', 'تدوير المشهد لليسار', 'Orbit left', RotateCcw],
            ['cw', 'تدوير المشهد لليمين', 'Orbit right', RotateCw],
            ['out', 'تصغير', 'Zoom out', ZoomOut],
            ['in', 'تقريب', 'Zoom in', ZoomIn],
            ['reset', 'إعادة ضبط الكاميرا', 'Reset camera', Scan],
          ] as const
        ).map(([key, ar, label, Icon]) => (
          <button
            type="button"
            key={key}
            aria-label={en ? label : ar}
            title={en ? label : ar}
            onClick={() => stage.current?.act(key)}
          >
            <Icon />
          </button>
        ))}
      </div>
    </div>
  )
}
