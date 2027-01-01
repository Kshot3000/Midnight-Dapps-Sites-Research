# The night scene behind the hub

The 3D world at the top of [midnight.kshot.tech](https://midnight.kshot.tech/). Each app is an object standing in dark water, and only the part that the public ledger learns is lit. Everything is built in code: there are no model or texture files.

- `src/objects.mjs` has one function per app. `src/sky.mjs` has the sky, moon, hills and water. `src/world.mjs` has the camera and where it stops. `src/kit.mjs` has the renderer, quality steps and glow. `loop.mjs` is for other pages to reuse: it runs a canvas only while it is on screen, lowers the sharpness on slow devices, and shows still pictures when someone prefers no motion.
- `npm ci && npm run build` writes `../hub/assets/world.js`. Commit that file too: a test checks that it matches the sources. Raise `world.js?v=` in `hub.js` when it changes.
- To add an app to the walk, add its function to `objects`, and its camera position to `views`.
- It runs only when the browser can draw WebGL 2 on a graphics chip. Everyone else gets the same page as a list over a still picture (`world.webp`, `world-tall.webp`). Add `?world=on` to the address to draw it in software.
- With reduced motion on, or after pressing pause, it shows still pictures and cuts between them.

It uses [three.js](https://threejs.org/) (MIT).

---

Cardano (ADA): `addr1q8hnl6vl5a6k3rw3n5g3jtte696zcl76kfatzv7gpswa9r0dj7fma6klq55y4ffm7tf0em09udnyhuk4ah92pl5x9jpqjae44v`

Midnight (shielded): `mn_shield-addr1k5vrk8kh4cj9l6cetlumrjy3w0l9p5tt9mux4mnn2pxn6ck70hlrxasc88v202l8w0c4ne5r03du7s4pxawd6r54a2sw0rgnq253lgsdksa2q`

Independent builder — not affiliated with the Midnight Foundation or IOG. — @kshot9000

## Openings in the apps

- `opening.mjs` ties an app's scene to the scroll. `check-3d.js` decides if a phone or computer draws it live or shows pictures of it. Every app has its own copy of `check-3d.js`; a test keeps them the same.
- After changing a scene, take its pictures again and rebuild the app: `node shoot-scenes.mjs ../../apps/<app>/dist ../../apps/<app>/public/scene ../../apps/<app>/index.html`. Pages with no build step use their own folder for the first two.
- The hub's posters in `sites/hub/assets/worlds` are the first tall picture of each app, 640 pixels wide.
