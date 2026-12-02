// The DOM heads-up display: lap, position, race time, best lap, speed and
// boost state, plus the big centre messages (countdown, lap calls, pause)
// and the menu / results screens. Canvas draws the world; the DOM draws text
// because it stays crisp when the screenshots shrink.

import { formatTime, positionWord, speedKmh } from './car.js';
import { TOTAL_LAPS } from './track.js';

export function makeHud() {
  const $ = (id) => document.getElementById(id);
  const lapText = $('lapText');
  const posText = $('posText');
  const timeText = $('timeText');
  const bestText = $('bestText');
  const speedText = $('speedText');
  const boostText = $('boostText');
  const msg = $('msg');
  const submsg = $('submsg');
  const menu = $('menu');
  const results = $('results');
  const status = $('status');

  let lastLapShown = 1;

  return {
    showMenu() {
      menu.style.display = 'flex';
      results.style.display = 'none';
      msg.textContent = '';
      submsg.textContent = '';
    },
    hideMenu() {
      menu.style.display = 'none';
    },
    showResults(place, carCount, totalTime, bestLap, topSpeed) {
      $('finishTitle').textContent = place === 1 ? 'YOU WIN!' : 'RACE COMPLETE!';
      $('resPos').textContent = `${positionWord(place)} / ${carCount}`;
      $('resTime').textContent = formatTime(totalTime);
      $('resBest').textContent = formatTime(bestLap);
      $('resTop').textContent = `${speedKmh(topSpeed)} km/h`;
      results.style.display = 'flex';
    },
    hideResults() {
      results.style.display = 'none';
    },
    setMessage(text, sub = '') {
      msg.textContent = text;
      submsg.textContent = sub;
    },
    clearMessage() {
      msg.textContent = '';
      submsg.textContent = '';
    },
    // Called every frame: cheap text updates only when the value changed.
    update(car, position, raceTime, racing) {
      const lap = Math.min(car.lap, TOTAL_LAPS);
      const lapLabel = `${lap} / ${TOTAL_LAPS}`;
      if (lapText.textContent !== lapLabel) lapText.textContent = lapLabel;
      const posLabel = positionWord(position);
      if (posText.textContent !== posLabel) posText.textContent = posLabel;
      const timeLabel = formatTime(raceTime);
      if (timeText.textContent !== timeLabel) timeText.textContent = timeLabel;
      const bestLabel = `BEST LAP ${formatTime(car.bestLap)}`;
      if (bestText.textContent !== bestLabel) bestText.textContent = bestLabel;
      const speedLabel = String(speedKmh(car.speed));
      if (speedText.textContent !== speedLabel) speedText.textContent = speedLabel;
      const boostLabel = car.boosting > 0 ? 'BOOSTING!' : car.boostCooldown > 0 ? 'BOOST…' : 'BOOST READY';
      if (boostText.textContent !== boostLabel) boostText.textContent = boostLabel;
      if (racing && car.lap !== lastLapShown) {
        lastLapShown = car.lap;
        status.textContent = `Lap ${Math.min(car.lap, TOTAL_LAPS)} of ${TOTAL_LAPS}`;
      }
    },
    reset() {
      lastLapShown = 1;
      lapText.textContent = `1 / ${TOTAL_LAPS}`;
      posText.textContent = '4th';
      timeText.textContent = '0:00.00';
      bestText.textContent = 'BEST LAP —';
      speedText.textContent = '0';
    },
    setMuteLabel(muted) {
      $('muteBtn').textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
    },
  };
}
