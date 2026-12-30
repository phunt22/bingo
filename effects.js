const stillMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let confetti, confettiFrame;

function stopConfetti() {
  cancelAnimationFrame(confettiFrame);
  confetti?.remove();
  confetti = null;
}

// Throw ink dots and paper scraps up from both sides of the card.
function throwConfetti() {
  stopConfetti();
  confetti = document.createElement('canvas');
  confetti.id = 'confetti';
  confetti.setAttribute('aria-hidden', 'true');
  const width = innerWidth, height = innerHeight;
  const ratio = Math.min(2, devicePixelRatio || 1);
  confetti.width = width * ratio;
  confetti.height = height * ratio;
  document.body.append(confetti);
  const paint = confetti.getContext('2d');
  const bounds = board.getBoundingClientRect();
  const colors = ['#ff7e09', '#ffe14d', '#353534', picker.value];
  const gravity = height * 1.1;
  const pieces = Array.from({ length: 170 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    return {
      x: side < 0 ? bounds.left : bounds.right,
      y: bounds.bottom,
      vx: -side * (Math.random() * 1.2 - .35) * bounds.width,
      vy: -height * (.75 + Math.random() * .75),
      size: 5 + Math.random() * 8,
      spin: Math.random() * 12 - 6,
      delay: Math.random() * .5,
      round: Math.random() < .5,
      color: colors[Math.floor(Math.random() * colors.length)]
    };
  });
  const start = performance.now();
  function draw(now) {
    const elapsed = Math.max(0, now - start) / 1000;
    let falling = false;
    paint.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint.clearRect(0, 0, width, height);
    for (const piece of pieces) {
      const t = elapsed - piece.delay;
      const y = piece.y + piece.vy * t + gravity * t * t / 2;
      if (t < 0 || y < height + 20) falling = true;
      if (t < 0) continue;
      paint.save();
      paint.translate(piece.x + piece.vx * t, y);
      paint.rotate(piece.spin * t);
      paint.fillStyle = piece.color;
      if (piece.round) {
        paint.beginPath();
        paint.arc(0, 0, piece.size / 2, 0, Math.PI * 2);
        paint.fill();
      } else {
        paint.scale(1, Math.cos(piece.spin * t * 1.5));
        paint.fillRect(-piece.size / 2, -piece.size / 3, piece.size, piece.size / 1.5);
      }
      paint.restore();
    }
    if (falling) confettiFrame = requestAnimationFrame(draw);
    else stopConfetti();
  }
  confettiFrame = requestAnimationFrame(draw);
}

function celebrate(squares) {
  if (stillMotion.matches) return;
  throwConfetti();
  board.querySelectorAll('#bingo path').forEach((letter, i) => letter.animate([
    { transform: 'none' }, { transform: 'translateY(-11px)' }, { transform: 'none' }
  ], { duration: 420, delay: i * 90, iterations: 4, easing: 'ease-in-out' }));
  squares.forEach((square, i) => square.animate([
    { backgroundColor: '#fcfaf4' }, { backgroundColor: '#ffb800' }, { backgroundColor: '#ffe14d' }
  ], { duration: 450, delay: i * 70, iterations: 3, fill: 'backwards' }));
}

const rejection = document.getElementById('reject');
let rejectionTimer;
function hideRejection() {
  clearTimeout(rejectionTimer);
  rejection.getAnimations().forEach(animation => animation.cancel());
  rejection.hidden = true;
}

function rejectClaim() {
  hideRejection();
  rejection.hidden = false;
  rejectionTimer = setTimeout(hideRejection, 1500);
  if (stillMotion.matches) return;
  const tilt = 'rotate(-14deg)';
  rejection.animate([
    { transform: tilt + ' scale(2.4)', opacity: 0, easing: 'ease-in' },
    { transform: tilt + ' scale(.94)', opacity: 1, offset: .1 },
    { transform: tilt, opacity: 1, offset: .16 },
    { transform: tilt, opacity: 1, offset: .82 },
    { transform: tilt, opacity: 0 }
  ], { duration: 1500 });
  // The card takes the hit when the stamp lands.
  board.animate([0, -10, 9, -7, 5, -2, 0].map(x => ({ transform: `translateX(${x}px)` })),
    { duration: 420, delay: 150 });
}
