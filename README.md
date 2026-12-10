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

Use **WASD** or the arrow keys to wander, **Shift** to jog, and press **E** to
sit for a while; **Space** is a small hop. Drag to look around, and use the
mouse wheel or camera buttons to zoom. Click the land or a place in the field
atlas to mark a gentle route if you want one; it is only a guide, and walking
away clears it. On touch screens, hold the direction buttons to walk, hold
**Jog** to move faster, tap **Rest here** to pause, drag the world to look
around, and pinch to zoom.

The field atlas is an orientation aid: it shows the winding paths, river,
places, and your position. Expand it, zoom, center it on yourself, or mark a
route across the valley. Places you have spent time near become personal notes,
and resting leaves a tiny persistent flower in the landscape. Your position,
atlas notes, and these small traces are saved in this browser's local storage,
so the valley meets you where you left off. Use **Sound off** in the top bar
to opt in to generated ambient audio; sound is never started automatically.

The landscape is generated from Three.js geometry at runtime. Follow warm
trail lanterns beside the winding river and timber bridge, linger in Mossbell
village or the overgrown Elderhush ruins, or leave the paths for groves,
clearings, and distant hills. The third-person camera eases with your movement
and checks terrain and obstacles. The sky, lighting, and fog shift through a
full day and night, while clear weather, soft mist, and rain arrive on a gentle
timer. Choose a weather state from the atmosphere control to hold it, or return
to Auto. The world uses original procedural geometry rather than external art
assets.

Rendering quality adapts to device capability, display refresh rate, and
sustained frame time. It adjusts pixel ratio, shadow resolution, foliage and
weather detail; quality returns to a higher tier after performance recovers.
The LOW toggle forces the economical preset, while hidden tabs and offscreen
canvases pause rendering and idle exploration settles to 30 FPS.
