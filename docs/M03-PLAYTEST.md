# Hải Vân Pass playtest

Milestone 03 covers 19.84 km from the Đà Nẵng side of the pass to Lăng Cô. Allow about 25–35 minutes for a full one-way drive with a few stops. A shorter session can cover the first 3 km and the lookout.

## Start the drive

Use a recent browser with WebGL 2 and hardware acceleration enabled. Install Node.js 22 LTS, then get the [Milestone 03 branch](https://github.com/haibt163/vietnam-coastal-drive/tree/feature/m03-full-hai-van-pass).

```sh
git clone --branch feature/m03-full-hai-van-pass https://github.com/haibt163/vietnam-coastal-drive.git
cd vietnam-coastal-drive
```

On Windows, open `Start-Drive.cmd`. From a terminal on macOS or Linux, run `npm ci` and `npm run dev`. Open the address Vite prints, usually [the local drive](http://127.0.0.1:5173/), select **Start drive**, and keep the server running while you play. The [route viewer](http://127.0.0.1:5173/screenshots/m03/) has reference views and short clips.

| Keys | Action |
| --- | --- |
| W / ↑, S / ↓ | Accelerate. Brake, hold to reverse. |
| A / D or ← / → | Steer. |
| Space, R | Handbrake, recover on the road. |
| C, V | Cycle chase, hood and driver cameras. Toggle cruise while moving forward. |
| H, M, F, Esc | Toggle HUD, sound or fullscreen. Pause or resume. |

Start on Low. Try the other presets on the same stretch and note any changes in detail or smoothness. **Settings → Performance statistics** displays FPS, draw calls and triangle count. At the Lăng Cô turnout, try turning around and driving part of the descent in the opposite direction.

## Feedback checklist

- **Environmental realism.** How convincing were the forest, rock faces, coast, lagoon, lighting and road surfaces? Where did you notice repetition, seams, floating objects or scenery popping into view?
- **Geographical authenticity.** Did the terrain, signs, Hải Vân Quan and Lăng Cô feel specific to this place? If you know the pass, identify the section or landmark that felt inaccurate.
- **Driving and steering.** How did the car respond to steering, braking and throttle on switchbacks, climbs and descents? Try cruise, a reverse manoeuvre and recovery. Note where keyboard control felt difficult.
- **Cameras.** Which view felt most useful, and why? Report blocked views, clipping or movement that made it difficult to read the road.
- **Immersion and enjoyment.** Which sections made you want to stop or keep exploring? Where did the landscape or sound feel repetitive?
- **Graphics and performance.** Record the presets tested, resolution, smoothness and any FPS you observed while moving. Note whether hitches repeated at the same location.
- **Hardware.** Include operating system, browser and version, CPU, RAM, GPU, and laptop or desktop. If the computer has two GPUs, include the renderer the browser reports when available.
- **Bugs and visual defects.** Include the station shown in the HUD, direction, camera and preset. Describe the steps, expected result, actual result and whether it recurred. Attach a screenshot or short clip if you can.
