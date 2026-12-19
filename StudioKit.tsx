import { suggest, opposite } from './shift'
import { ShiftPanel } from './ShiftPanel'
import { Dimension, GapGauge } from './GapGauge'
import { gaps } from './gaps'
import { OpeningLayer, OpeningTools, OpeningEdit, Clearance, openingLabel } from './Openings'
import { Swap } from './Swap'

// Keep the working plan, selection and undo stack in App across navigation.
const tools = {
  suggest,
  opposite,
  ShiftPanel,
  Dimension,
  GapGauge,
  gaps,
  OpeningLayer,
  OpeningTools,
  OpeningEdit,
  Clearance,
  openingLabel,
  Swap,
}
export type StudioTools = typeof tools
export function StudioKit({ render }: { render: (kit: StudioTools) => React.ReactElement }) {
  return render(tools)
}
