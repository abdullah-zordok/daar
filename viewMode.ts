const key = 'daar-studio-view'
let capable: boolean | undefined

/** 3D opens by itself only on hardware WebGL and a normal connection. Everyone else starts on the plan. */
function fast() {
  if (capable !== undefined) return capable
  capable = false
  const link = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  if (link?.saveData || /2g|3g/.test(link?.effectiveType ?? '')) return capable
  try {
    // Browsers refuse this context when they would have to draw in software.
    const gl = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    const name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''
    capable = !!gl && !/swiftshader|llvmpipe|software|basic render/i.test(name)
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    capable = false
  }
  return capable
}
export function startsIn3d() {
  try {
    const chosen = sessionStorage.getItem(key)
    if (chosen) return chosen === '3d'
  } catch {
    // Storage may be blocked. The device check still applies.
  }
  return fast()
}
export function rememberView(three: boolean) {
  try {
    sessionStorage.setItem(key, three ? '3d' : '2d')
  } catch {
    // The choice still holds until the page reloads.
  }
}
