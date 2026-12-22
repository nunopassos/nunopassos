# Hi, I'm Nuno Passos 👋

Product explorer.

## GitHub stats

![Nuno's GitHub stats](https://github-readme-stats.vercel.app/api?username=nunopassos&show_icons=true&hide_title=true)

## Make a first contribution

Browse [my repositories](https://github.com/nunopassos?tab=repositories). Found something useful? Open an issue or submit a pull request in that repository.

## Wanderlight

This repository also contains **Wanderlight**, a small 3D pixel-art world to wander.

```sh
npm install
npm run dev
```

Create a production build with `npm run build`. The Vite configuration uses
relative asset paths, so the static app can be deployed from a GitHub Pages
project subpath. The Pages workflow builds and deploys changes pushed to `main`.

Wander with **WASD** or the arrow keys; hold **Shift** to walk faster. Near
a quiet spot, press **E** to leave a trace, **T** to greet its neighbor, or
**R** to add or remove a flower bed, bridge bunting or orchard bench. The
on-screen action buttons also work by touch. At the market square, garden
plots or quiet grove, **E** opens the local action. The grove is a
non-denominational place for reflection, with no required practice.

Open the field map (or press **M**) to inspect village places, their actual
state, and set or clear a waypoint. Map interactions require you to visit the
place; the waypoint gives a straight-line compass direction, not a route or
teleport. A forest road and clearing lie west of the square, where the path
climbs through foothill pines to the snowy overlook and headwaters. A sandy path
leads east from the orchard to the beach. The river begins in the mountains,
passes the village and reaches the sea; cross it at the village bridge. The
water and the world's visible edges cannot be crossed. Open **BAG** (or press **B**) to see
your supplies, and close the map or bag with its button or **Escape**.
The map names five districts from west to east: Alpine Catchment, Pinewood
Foothills, Working Village, Quiet Quarter & Orchard, and Dunes & Sunshore.
The primary street crosses the bridge; narrower district lanes and doorstep
paths connect the square, supply lane, homes, orchard and grove. You may also
walk on open grass.

Visit the **warehouse** beside the garden and ask Mara at the well for its
four-digit clue. Once unlocked, you can store and withdraw seeds, turnips and
coins, one at a time. The unlock and supplies are saved in this browser. The
passcode is a game puzzle implemented on the client, **not security or privacy
protection**; don't use a real password. The **gallery** by the east-bank green
opens a panel of three original illustrated village scenes. Both buildings
open panels from their doorsteps; they do not have walkable interiors.

Start with **3 seeds, 2 turnips and 6 village coins**. In the garden, plant
one seed per plot; after 30 seconds of real time (including time away),
harvest one turnip. At the market, buy a seed for 2 coins, buy a turnip for
4 coins, sell a turnip for 3 coins, or barter one turnip for two seeds.
Nothing is required to explore, and village coins have no real-money value.
The economy, position, traces, improvements and waypoint are saved locally in
this browser. Use **+ / −** to zoom and **DETAIL** to lower the
render resolution on a busy device. There are no objectives or checklists.

This is a deliberately small, handcrafted 3D slice, not the entire former 2D
valley: Fernwake Meadow, Bluebell Hollow, High Fern Lookout, Elderhush Ruins,
Hearthlight Orchard, Reedwhisper Pool and Foxglove Ridge are not included.
The village, bridge and small orchard are reimagined, not the original areas.
Three neighbors stay at their spots and each has a short
greeting; the market seller is a stationary visual character, and the market
offers fixed terms rather than a simulated economy. The orchard trees are
scenery; only the turnip plots can be harvested. Garden growth uses the device
clock and is not synchronized across devices. The three fixed improvements
are decorative and reversible (the bench cannot be sat on).

The snowy mountain and beach are new handcrafted areas, not recreations of
the former valley regions. Their weather is static, the sea is not swimmable,
and their scenic pause interactions do not create or change resources.

The former valley's moving villagers and wildlife, changing weather and
daylight, animated water, optional ambient sound, name/color/mood editor,
trace undo, and keyboard zoom shortcuts, pinch and scroll zoom are not in this
slice. Use the on-screen zoom buttons instead. The slice keeps its own position and up to
30 flower or light traces at three spots, rather than the former valley's
other trace types. The old valley save remains untouched; only its coat color is
imported when valid, not its position, visited places, traces, name or mood.
If a previous village position is now obstructed, the player is placed nearby
and notified; other village progress is preserved.
All artwork is original generated geometry. WebGL is required. Run
`npm test` for focused world and save checks.

On touch devices, use the directional pad to move and the star to interact.
The compact nearby card has an **ABOUT** button for the full field notes.
The graphics stay still when idle; **DETAIL** lowers resolution when needed.
