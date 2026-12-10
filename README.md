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

Use **WASD** or the arrow keys to walk, **Shift** to jog, drag to look around,
and click the ground or a place in the atlas to wander there. On touch screens,
hold the on-screen direction buttons to walk, hold **Jog** to move faster, and
drag the world to look around.

Landmarks are revealed as you approach them. The atlas uncovers as you explore,
and discovered places and your position are saved in this browser's local
storage. Use **Sound off** in the top bar to opt in to generated ambient audio;
sound is never started automatically.

The landscape is generated from Three.js geometry at runtime; wander a winding
river and timber bridge, visit the lantern-lit Mossbell village and overgrown
Elderhush ruins, or lose the path in denser groves and clearings. The sky,
lighting, and fog shift through a full day and night, while clear weather, soft
mist, and rain arrive on a gentle timer. Choose a weather state from the small
atmosphere control to hold it, or return to Auto. The world uses original
procedural geometry rather than external art assets.

Rendering quality adapts to device capability, display refresh rate, and
sustained frame time. It adjusts pixel ratio, shadow resolution, foliage and
weather detail; quality returns to a higher tier after performance recovers.
The LOW toggle forces the economical preset, while hidden tabs and offscreen
canvases pause rendering and idle exploration settles to 30 FPS.
