/** True if this browser can run the 3D mode (checked without loading three.js). */
export function webglOk() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch { return false }
}
