# Hi, I'm Nuno Passos 👋

Product explorer.

## GitHub stats

![Nuno's GitHub stats](https://github-readme-stats.vercel.app/api?username=nunopassos&show_icons=true&hide_title=true)

## Make a first contribution

Browse [my repositories](https://github.com/nunopassos?tab=repositories). Found something useful? Open an issue or submit a pull request in that repository.

## Wanderlight

This repository also contains **Wanderlight**, a small Three.js world to explore.

```sh
npm install
npm run dev
```

Create a production build with `npm run build`. The Vite configuration uses
relative asset paths, so the static app can be deployed from a GitHub Pages
project subpath. The Pages workflow builds and deploys changes pushed to `main`.

Use **WASD** or the arrow keys to walk, **Shift** to run, drag to look around,
and use the mouse wheel or the on-screen camera controls to zoom. Click the
ground or an explored area in the field atlas to set a waypoint; follow its
dotted route, clear it from the atlas, or cancel it by moving. Discovered
landmarks can also be selected from the guide. On touch screens, hold the
direction buttons to walk, hold **Jog** to run, drag the world to look around,
and pinch to zoom.

Landmarks are revealed as you approach them. Expand the field atlas to see the
whole region, zoom it, center it on your position, and set waypoints in places
you have explored. Discovered places, map exploration, and your position are
saved in this browser's local storage. Use **Sound off** in the top bar to opt
in to generated ambient audio; sound is never started automatically.

The landscape is generated from Three.js geometry at runtime; follow warm
trail lanterns beside a winding river and timber bridge, visit Mossbell village
and overgrown Elderhush ruins, or lose the path in denser groves and clearings.
The third-person camera eases with your movement and checks terrain and
obstacles, while locomotion accelerates and settles into a walk or run. The sky,
lighting, and fog shift through a full day and night, while clear weather, soft
mist, and rain arrive on a gentle timer. Choose a weather state from the small
atmosphere control to hold it, or return to Auto. The world uses original
procedural geometry rather than external art assets.

Rendering quality adapts to device capability, display refresh rate, and
sustained frame time. It adjusts pixel ratio, shadow resolution, foliage and
weather detail; quality returns to a higher tier after performance recovers.
The LOW toggle forces the economical preset, while hidden tabs and offscreen
canvases pause rendering and idle exploration settles to 30 FPS.
