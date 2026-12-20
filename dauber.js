
const meter = document.querySelector('output');
meter.hidden = location.hash !== '#pressure';
document.addEventListener('keydown', e => {
  if (e.key.toLowerCase() === 'p' && !e.metaKey && !e.ctrlKey && !e.repeat) {
    meter.hidden = !meter.hidden;
  }
});
const board = document.querySelector('.board');
const picker = document.querySelector('[type=color]');
picker.addEventListener('input', () => {
  board.style.backgroundColor = picker.value;
  const [r, g, b] = picker.value.match(/\w\w/g).map(hex => parseInt(hex, 16));
  board.querySelector('#bingo').style.color =
    0.299 * r + 0.587 * g + 0.114 * b > 155 ? '#23262a' : 'white';
});

const grid = document.querySelector('.grid');
const ink = board.querySelector('canvas');
const layer = ink.getContext('2d');
const stampSize = 460;

// Interpolate random samples to get soft patches of uneven ink coverage.
function texture(scale) {
  const stride = Math.ceil(stampSize / scale) + 1;
  const samples = Float32Array.from({ length: stride ** 2 }, () => Math.random() - .5);
  return (x, y) => {
    const u = x / scale, v = y / scale;
    const i = Math.floor(u) + Math.floor(v) * stride;
    const dx = u % 1, dy = v % 1;
    const top = samples[i] * (1 - dx) + samples[i + 1] * dx;
    const bottom = samples[i + stride] * (1 - dx) + samples[i + stride + 1] * dx;
    return top * (1 - dy) + bottom * dy;
  };
}

function makeStamp() {
  const mark = document.createElement('canvas');
  mark.width = mark.height = stampSize;
  const tip = mark.getContext('2d');
  const print = tip.createImageData(stampSize, stampSize);
  const [wash, sponge, pores] = [80, 23, 5].map(texture);
  const wet = document.createElement('canvas');
  wet.width = wet.height = stampSize;
  const gloss = wet.getContext('2d');
  const reflection = gloss.createImageData(stampSize, stampSize);
  const radius = 155 + Math.random() * 7;
  const tilt = Math.random() * .09;
  const angle = Math.random() * Math.PI * 2;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const center = stampSize / 2;

  for (let j = 0; j < stampSize; j++) {
    for (let i = 0; i < stampSize; i++) {
      // A tilted felt tip leaves an oval with more ink on one side.
      const u = (i - center) * cos + (j - center) * sin;
      const v = (j - center) * cos - (i - center) * sin;
      const distance = Math.sqrt((u * (1 - tilt)) ** 2 + v ** 2);
      if (distance > radius + 28) continue;
      const patch = wash(i, j), fleck = sponge(i, j), pore = pores(i, j);
      const depth = radius - distance + 20 * patch + 6 * fleck + 2 * pore;
      if (depth <= -1) continue;

      const edge = Math.min(1, (depth + 1) / 2);
      const core = Math.min(1, depth / 75);
      const density = .70 + .23 * core + .08 * u / radius
        + .15 * patch + .09 * fleck + .09 * pore + .08 * (Math.random() - .5);
      const offset = (j * stampSize + i) * 4;
      print.data[offset] = 255;
      print.data[offset + 1] = 126 - 50 * core - 20 * patch;
      print.data[offset + 2] = 9;
      print.data[offset + 3] = 255 * edge * density;

      // Broken highlights across the damp center, lit from the upper left.
      const band = (j + .38 * i - center * 1.2) / 38 + patch;
      const shine = Math.exp(-band * band) * (.58 + fleck + .65 * pore);
      reflection.data[offset] = 255;
      reflection.data[offset + 1] = 243;
      reflection.data[offset + 2] = 209;
      reflection.data[offset + 3] = 255 * Math.max(0, core) * shine;
    }
  }
  tip.putImageData(print, 0, 0);

  gloss.putImageData(reflection, 0, 0);
  return { mark, wet };
}

// Keep the expensive pixel work off the pointer-down path.
const stamps = [];
let sheet = 0;
function prepareStamp() {
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 30));
  idle(() => {
    if (stamps.length < 3) stamps.push(makeStamp());
    if (stamps.length < 3) prepareStamp();
  });
}
prepareStamp();

function clearInk() {
  sheet++;
  layer.clearRect(0, 0, ink.width, ink.height);
  board.querySelectorAll('canvas:not(:first-of-type)').forEach(el => el.remove());
}

// Let the board handle a force click instead of opening macOS Look Up.
grid.addEventListener('webkitmouseforcewillbegin', event => event.preventDefault());
grid.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  const id = event.pointerId;
  grid.setPointerCapture(id);
  const bounds = board.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width;
  const y = (event.clientY - bounds.top) / bounds.height;
  const start = event.timeStamp;
  const { mark, wet } = stamps.pop() || makeStamp();
  prepareStamp();
  const originalSheet = sheet;
  for (const canvas of [mark, wet]) {
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.inset = 'auto';
    canvas.style.left = x * 100 + '%';
    canvas.style.top = y * 100 + '%';
    canvas.style.transform = 'translate(-50%, -50%)';
    canvas.style.height = 'auto';
    board.append(canvas);
  }
  wet.style.mixBlendMode = 'screen';

  let peak = null, trackpadPeak = null, frame, size, opacity, moisture;
  function readTrackpad(e) {
    const normal = MouseEvent.WEBKIT_FORCE_AT_MOUSE_DOWN ?? 1;
    const firm = MouseEvent.WEBKIT_FORCE_AT_FORCE_MOUSE_DOWN ?? 2;
    if (e.type === 'webkitmouseforcedown') {
      trackpadPeak = 1;
      return;
    }
    if (!Number.isFinite(e.webkitForce) || e.webkitForce <= 0) return;
    const force = (e.webkitForce - normal) / (firm - normal);
    trackpadPeak = Math.max(trackpadPeak ?? 0, Math.min(1, force));
  }
  function readPressure(e) {
    // Devices without a pressure sensor report a constant 0.5.
    if (e.pointerId === id && e.pressure > 0 && e.pressure !== .5) {
      peak = Math.max(peak ?? 0, e.pressure);
    }
  }
  if (event.pointerType === 'mouse') {
    window.addEventListener('webkitmouseforcechanged', readTrackpad, true);
    window.addEventListener('webkitmouseforcedown', readTrackpad, true);
  }
  readPressure(event);

  function update(now) {
    const elapsed = Math.max(0, now - start);
    const hold = 1 - Math.exp(-elapsed / 230);
    const pressure = trackpadPeak ?? peak;
    const weight = pressure ?? hold;
    moisture = pressure ?? (1 - Math.exp(-elapsed / 550));
    size = stampSize * (.93 + .055 * weight + .015 * moisture);
    // Give small changes above a normal click more of the ink range.
    opacity = .32 + .68 * (1 - (1 - weight) ** 2);
    if (!meter.hidden) {
      const source = trackpadPeak !== null ? 'Force Touch' : peak !== null ? 'Pointer pressure' : 'Duration only';
      meter.textContent = source + ' ' + Math.round(weight * 100) + '% · Ink ' + Math.round(opacity * 100) + '% · P to hide';
    }
    mark.style.width = wet.style.width = size / ink.width * 100 + '%';
    mark.style.opacity = opacity;
    wet.style.opacity = .35 * moisture;
  }
  function preview(now) {
    update(now);
    frame = requestAnimationFrame(preview);
  }
  preview(performance.now());

  function finish(e) {
    if (e.pointerId !== id) return;
    cancelAnimationFrame(frame);
    window.removeEventListener('webkitmouseforcechanged', readTrackpad, true);
    window.removeEventListener('webkitmouseforcedown', readTrackpad, true);
    grid.removeEventListener('pointermove', readPressure);
    grid.removeEventListener('pointerup', finish);
    grid.removeEventListener('lostpointercapture', finish);
    update(e.timeStamp);
    layer.globalAlpha = opacity;
    if (originalSheet === sheet) layer.drawImage(mark, x * ink.width - size / 2, y * ink.height - size / 2, size, size);
    mark.remove();
    wet.animate([{ opacity: .35 * moisture }, { opacity: 0 }], {
      duration: 350 + 2200 * moisture, easing: 'ease-out'
    }).finished.then(() => wet.remove());
  }
  grid.addEventListener('pointermove', readPressure);
  grid.addEventListener('pointerup', finish);
  grid.addEventListener('lostpointercapture', finish);
});
