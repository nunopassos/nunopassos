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
and click the ground or a place in the atlas to wander there.

Landmarks are revealed as you approach them. The atlas uncovers as you explore,
and discovered places and your position are saved in this browser's local
storage. Use **Sound off** in the top bar to opt in to generated ambient audio;
sound is never started automatically.
