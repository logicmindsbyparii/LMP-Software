let ok;

/**
 * True when a real graphics card can draw the 3D scenes. Software renderers count as "no":
 * they would freeze the page, so those machines get the pre-rendered and drawn versions.
 * Support switch: localStorage.lm_3d = 'on' | 'off' overrides the check.
 */
export function canRender3D() {
  if (ok !== undefined) return ok;
  try {
    const forced = localStorage.getItem('lm_3d');
    if (forced) return (ok = forced === 'on');
    const options = { failIfMajorPerformanceCaveat: true };
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', options) || c.getContext('webgl', options);
    if (!gl) return (ok = false);
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    ok = !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    ok = false;
  }
  return ok;
}
