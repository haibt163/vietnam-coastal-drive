import type { Quality } from './quality'

export function routeSectionName(distance: number) {
  if (distance < 500) return 'ĐÀ NẴNG BAY'
  if (distance < 2670) return 'SOUTHERN ASCENT'
  if (distance < 3250) return 'BAY LOOKOUT'
  if (distance < 7600) return 'HẢI VÂN FOREST'
  if (distance < 9500) return 'COASTAL SWITCHBACKS'
  if (distance < 10550) return 'HẢI VÂN QUAN'
  if (distance < 17100) return 'NORTHERN DESCENT'
  if (distance < 19200) return 'LĂNG CÔ BAY'
  return 'ĐẦM LẬP AN'
}

export function mountUI(app: HTMLElement) {
  app.innerHTML = `
    <div id="view"></div>
    <div id="loading" class="loading"><span class="loading-spinner"></span><span>Waking the mountains…</span></div>
    <section id="menu" class="menu" aria-label="Main menu">
      <div class="menu-inner">
        <div class="overline"><span class="small-line"></span> CENTRAL VIETNAM · 16° N</div>
        <h1>HẢI VÂN</h1>
        <p class="edition">Vietnam Coastal Drive</p>
        <p class="intro">Climb from Đà Nẵng Bay through tropical forest to Hải Vân Quan, then follow the mountain road down to Lăng Cô.</p>
        <button id="start" class="primary">Start drive <span>→</span></button>
        <div class="menu-options">
          <button id="open-settings">Settings</button>
          <button id="open-controls">Controls</button>
        </div>
        <div class="menu-foot"><span>19.84 KM</span><span class="dot"></span><span>ĐÀ NẴNG TO LĂNG CÔ</span></div>
        <a class="map-attribution" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
      </div>
      <div class="scene-caption">ĐÀ NẴNG <span>↗</span> LĂNG CÔ</div>
    </section>
    <div id="hud" class="hud" hidden>
      <div class="route-info">
        <div class="route-name">HẢI VÂN <span>·</span> <strong id="route-section">ĐÀ NẴNG BAY</strong></div>
        <div class="route-details"><span id="distance">0.00 km</span><span id="remaining">19.84 km remaining</span></div>
        <div class="progress"><div id="progress-fill"></div></div>
      </div>
      <div class="hud-right"><button id="pause-button" aria-label="Pause">Ⅱ</button><button id="mute-button" aria-label="Toggle audio">♪</button></div>
      <div class="speedometer">
        <div class="speed-inner"><span id="gear">D</span><span id="cruise" hidden>CRUISE</span></div>
        <div class="speed"><span id="speed">0</span><span>km/h</span></div>
        <div id="camera-name" class="camera-name">CHASE VIEW</div>
      </div>
      <div id="finish-notice" class="finish-notice" hidden><span id="finish-heading">YOU'VE REACHED LĂNG CÔ</span><p id="finish-detail">Take a moment by the lagoon.</p></div>
      <div class="hud-hint">C <span>Camera</span> &nbsp; H <span>Hide HUD</span> &nbsp; Esc <span>Pause</span></div>
      <div id="stats" class="stats" hidden></div>
    </div>
    <section id="pause" class="overlay" hidden aria-label="Paused">
      <div class="panel pause-panel">
        <p class="overline">HẢI VÂN PASS</p><h2>Take a breather.</h2>
        <p>Your coastal drive is paused.</p>
        <button id="resume" class="primary">Resume drive <span>→</span></button>
        <button id="pause-settings" class="secondary">Settings</button>
        <button id="pause-controls" class="secondary">Controls</button>
        <button id="restart" class="secondary">Return to the start</button>
      </div>
    </section>
    <section id="settings" class="overlay" hidden aria-label="Settings">
      <div class="panel">
        <p class="overline">CUSTOMISE YOUR DRIVE</p><h2>Settings</h2>
        <label class="setting-label" for="quality">Graphics quality</label>
        <div class="quality-options" id="quality">
          <button data-quality="low">Low<small>720p · lighter scenery</small></button>
          <button data-quality="medium">Medium<small>Balanced detail</small></button>
          <button data-quality="high">High<small>Full scenery &amp; shadows</small></button>
        </div>
        <label class="check"><span>Audio</span><input id="audio-option" type="checkbox" checked></label>
        <label class="check"><span>Performance statistics</span><input id="stats-option" type="checkbox"></label>
        <button id="close-settings" class="primary">Done <span>↗</span></button>
      </div>
    </section>
    <section id="controls" class="overlay" hidden aria-label="Controls">
      <div class="panel">
        <p class="overline">THE OPEN ROAD</p><h2>Controls</h2>
        <div class="key-list">
          <span>Accelerate</span><span><kbd>W</kbd> <kbd>↑</kbd></span>
          <span>Brake / reverse</span><span><kbd>S</kbd> <kbd>↓</kbd></span>
          <span>Steer</span><span><kbd>A</kbd> <kbd>D</kbd> <kbd>←</kbd> <kbd>→</kbd></span>
          <span>Handbrake</span><kbd>SPACE</kbd>
          <span>Camera</span><kbd>C</kbd>
          <span>Cruise control</span><kbd>V</kbd>
          <span>Recover vehicle</span><kbd>R</kbd>
          <span>Hide HUD</span><kbd>H</kbd>
          <span>Audio</span><kbd>M</kbd>
          <span>Fullscreen</span><kbd>F</kbd>
          <span>Pause</span><kbd>ESC</kbd>
        </div>
        <button id="close-controls" class="primary">Done <span>↗</span></button>
      </div>
    </section>
    <div id="error" class="overlay" hidden><div class="panel"><h2>Unable to start the drive</h2><p id="error-detail"></p><button class="primary" onclick="location.reload()">Try again</button></div></div>
  `
}

export function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T
}

export function show(id: string, visible: boolean) {
  element(id).hidden = !visible
}

export function showQuality(quality: Quality) {
  document.querySelectorAll<HTMLButtonElement>('[data-quality]').forEach(button => {
    const selected = button.dataset.quality === quality
    button.classList.toggle('selected', selected)
    button.setAttribute('aria-pressed', String(selected))
  })
}
