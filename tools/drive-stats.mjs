import { readFile } from 'node:fs/promises'

// Measure complete rolling windows ending at each animation frame. Use
// fractional elapsed time for the complete run and count arrivals in (t-w, t].
function windows(frames, ms) {
  let t = 0, first = 0, worst = Infinity, end, below = 0, samples = 0
  const arrivals = [0]
  for (const [dt, , , distance] of frames) {
    t += dt
    arrivals.push(t)
    if (t < ms) continue
    while (arrivals[first] <= t - ms) first++
    const fps = (arrivals.length - first) * 1000 / ms
    samples++
    if (fps < 30) below++
    if (fps < worst) {
      worst = fps
      end = distance
    }
  }
  return { worst, end, below, samples }
}

for (const path of process.argv.slice(2)) {
  const { first, final, summary, frames } = JSON.parse(await readFile(path, 'utf8'))
  console.log(path, first.renderer, {
    from: first.distance, to: Number(final.distance.toFixed(2)), collisions: final.collisions,
    ...Object.fromEntries(Object.entries(summary).map(([k, v]) => [k, +v.toFixed(2)])),
    worstMs: Math.max(...frames.map(f => f[0])),
    second: windows(frames, 1000), fiveSeconds: windows(frames, 5000)
  })
}
