import { suggest, opposite } from './shift'
import { ShiftPanel } from './ShiftPanel'
import { Dimension, GapGauge } from './GapGauge'
import { gaps } from './gaps'
import { OpeningTools, OpeningEdit, Clearance, openingLabel } from './Openings'
import { Swap } from './Swap'
import { PlanBoard } from './PlanBoard'

// Keep the working plan, selection and undo stack in App across navigation.
const tools = {
  suggest,
  opposite,
  ShiftPanel,
  Dimension,
  GapGauge,
  gaps,
  OpeningTools,
  OpeningEdit,
  Clearance,
  openingLabel,
  Swap,
  PlanBoard,
}
export type StudioTools = typeof tools
export function StudioKit({ render }: { render: (kit: StudioTools) => React.ReactElement }) {
  return render(tools)
}
