// Runs before the page is drawn. Turns the 3D opening on only where a graphics chip can draw it.
try {
  const forced = location.search.includes("world=on");
  if (forced || !navigator.connection?.saveData) {
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: !forced });
    const chip = gl?.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) ?? "";
    if (gl && (forced || !/swiftshader|llvmpipe|software|basic render/i.test(chip))) document.documentElement.classList.add("has-3d");
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
} catch {}
