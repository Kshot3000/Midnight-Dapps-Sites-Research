// Runs before the page is drawn. Every visitor gets the full opening. A graphics chip draws it live.
// Without one, the same scenes are shown as pictures (./scene/<name>-tall.webp and -wide.webp) that change while scrolling.
// The names come from data-pictures on the scene's canvas. Source: sites/world/check-3d.js, copied to each app.
{
  const root = document.documentElement;
  let chip = false;
  try {
    const forced = location.search.includes("world=on");
    const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: !forced });
    const name = gl?.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) ?? "";
    chip = Boolean(gl && (forced || !/swiftshader|llvmpipe|software|basic render/i.test(name)));
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {}
  root.classList.add("has-3d");
  if (!chip) root.classList.add("pictures");

  const picture = (canvas, name) => {
    const box = document.createElement("picture"), wide = document.createElement("source"), image = document.createElement("img");
    wide.media = "(min-aspect-ratio: 1/1)"; wide.srcset = `./scene/${name}-wide.webp`;
    image.src = `./scene/${name}-tall.webp`; image.alt = "";
    image.style.cssText = "position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover;pointer-events:none;transition:opacity .6s";
    box.append(wide, image);
    canvas.before(box);
    return image;
  };
  const start = () => {
    const hero = document.getElementById("hero"), canvas = hero?.querySelector("canvas"), names = canvas?.dataset.pictures?.split(" ");
    if (!names || !root.classList.contains("has-3d")) return;
    const first = picture(canvas, names[0]);
    let playing = false;
    const play = () => {
      if (playing) return;
      playing = true;
      root.classList.add("pictures");
      canvas.style.display = "none";
      const button = hero.querySelector(".motion");
      if (button) button.hidden = true;
      if (!first.isConnected) canvas.before(first.parentNode);
      const images = [first, ...names.slice(1).map((name) => picture(canvas, name))], calm = matchMedia("(prefers-reduced-motion: reduce)");
      hero.style.height = `${100 + 75 * (names.length - 1)}svh`;
      const follow = () => {
        const far = Math.min(.999, Math.max(0, -hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - innerHeight))) * names.length, now = Math.floor(far);
        hero.dataset.part = names[now];
        images.forEach((image, i) => { image.style.opacity = i === now ? 1 : 0; image.style.transform = calm.matches ? "" : `scale(${1 + .07 * Math.min(1, Math.max(0, far - i))})`; });
      };
      follow();
      addEventListener("scroll", follow, { passive: true });
      hero.classList.add("ready");
    };
    if (root.classList.contains("pictures")) return play();
    // The live scene fades in over the first picture. If it can't start or the chip gives up, the pictures take over.
    addEventListener("no-3d", play);
    new MutationObserver((_, watcher) => { if (hero.classList.contains("ready")) { watcher.disconnect(); if (!playing) setTimeout(() => playing || first.parentNode.remove(), 1000); } }).observe(hero, { attributeFilter: ["class"] });
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", start); else start();
}
