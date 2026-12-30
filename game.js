(() => {
  const el = id => document.getElementById(id);
  const mode = el('mode'), sound = el('sound'), text = el('textCalls');
  const speed = el('speed'), start = el('start');
  const status = el('status'), feedback = el('feedback');
  const speech = window.speechSynthesis;
  const cells = [...grid.children];
  const called = new Set();
  let feedbackSeen = false;
  let running = false, timer, messageTimer, current = '', deck = [], utterance;
  const rules = {
    line: 'Complete any row, column or diagonal.',
    corners: 'Cover all four corner numbers.',
    full: 'Cover every number on your card.'
  };

  function shuffle(count, first = 1) {
    const values = Array.from({length: count}, (_, i) => first + i);
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [values[i], values[j]] = [values[j], values[i]];
    }
    return values;
  }

  function newBoard() {
    const columns = Array.from({length: 5}, (_, i) => shuffle(15, 15 * i + 1));
    cells.forEach((cell, index) => {
      if (index === 12) cell.querySelector('small').textContent = Math.floor(10000 + Math.random() * 90000);
      else cell.textContent = columns[index % 5].pop();
    });
    clearInk();
    clearFeedback();
    clearWin();
    closePanels();
    showCall();
  }

  // Claims are judged on the called numbers. The ink is purely visual.
  function patterns() {
    if (mode.value === 'corners') return [[0, 4, 20, 24]];
    if (mode.value === 'full') return [cells.map((_, i) => i)];
    const indexes = [0, 1, 2, 3, 4];
    return [
      ...indexes.map(i => indexes.map(j => i * 5 + j)),
      ...indexes.map(i => indexes.map(j => i + j * 5)),
      indexes.map(i => i * 6),
      indexes.map(i => 4 + i * 4)
    ];
  }

  function winningSquares() {
    const hit = i => i === 12 || called.has(Number(cells[i].textContent));
    return [...new Set(patterns().filter(squares => squares.every(hit)).flat())];
  }

  function clearFeedback() {
    clearTimeout(messageTimer);
    feedbackSeen = false;
    feedback.textContent = '';
  }
  function clearWin() {
    stopConfetti();
    hideRejection();
    cells.forEach(cell => cell.classList.remove('winning'));
  }

  function showCall() {
    status.textContent = running && text.checked ? current : '';
    if (running && !deck.length) status.textContent += '  All called. Press BINGO!';
  }

  function silence() {
    utterance = null;
    speech?.cancel();
  }

  function speak(letter, number) {
    silence();
    const voice = new SpeechSynthesisUtterance(letter + ', ' + number);
    voice.lang = 'en-US';
    utterance = voice;
    voice.onerror = () => {
      if (utterance !== voice) return;
      sound.checked = false;
      syncAudio();
    };
    speech.speak(voice);
  }

  function schedule() {
    clearTimeout(timer);
    if (running && deck.length) timer = setTimeout(callNext, Number(speed.value) * 1000);
  }

  function callNext() {
    if (feedbackSeen) clearFeedback();
    const number = deck.pop();
    const letter = 'BINGO'[Math.floor((number - 1) / 15)];
    called.add(number);
    current = letter + ' ' + number;
    showCall();
    if (sound.checked) speak(letter, number);
    schedule();
  }

  function setRunning(active, message = '') {
    running = active;
    clearTimeout(timer);
    clearFeedback();
    clearWin();
    silence();
    mode.disabled = running;
    el('newBoard').disabled = running;
    el('newBoard').title = running ? 'Stop the game to change boards' : '';
    start.classList.toggle('running', running);
    start.textContent = running ? '[stop game]' : '[start game]';
    status.textContent = message;
    if (running) {
      clearInk();
      deck = shuffle(75);
      called.clear();
      callNext();
    }
  }
  start.onclick = () => {
    closePanels();
    setRunning(!running);
  };
  el('bingo').onclick = () => {
    closePanels();
    if (!running && status.textContent) return;
    clearFeedback();
    if (running) {
      const winning = winningSquares();
      if (winning.length) {
        setRunning(false, 'BINGO! You won in ' + called.size + ' calls.');
        winning.forEach(i => cells[i].classList.add('winning'));
        celebrate(winning.map(i => cells[i]));
        return;
      }
      feedback.textContent = 'Wrong! You don’t have bingo.';
      rejectClaim();
    } else feedback.textContent = 'Start a game before calling BINGO.';
    // Show the message for at least 3.2 seconds, then let the next call clear it.
    messageTimer = setTimeout(() => {
      if (running && deck.length) feedbackSeen = true;
      else clearFeedback();
    }, 3200);
  };

  function syncAudio() {
    text.disabled = !sound.checked;
    if (text.disabled) {
      silence();
      text.checked = true;
    }
    showCall();
  }
  sound.disabled = !speech || !window.SpeechSynthesisUtterance;
  if (sound.disabled) sound.checked = false;
  sound.onchange = text.onchange = syncAudio;
  speed.oninput = () => {
    el('seconds').textContent = speed.value + ' seconds';
    schedule();
  };
  mode.onchange = () => { el('rule').textContent = rules[mode.value]; };
  el('newBoard').onclick = newBoard;
  el('clear').onclick = () => { clearInk(); closePanels(); };
  mode.onchange();
  speed.oninput();
  syncAudio();

  const guide = el('guide'), panel = el('panel'), outline = el('outline');
  let highlighted;
  function highlight(target) {
    highlighted = target;
    outline.hidden = !target;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    Object.assign(outline.style, {
      top: rect.top - 3 + 'px', left: rect.left - 3 + 'px',
      width: rect.width + 6 + 'px', height: rect.height + 6 + 'px'
    });
  }
  for (const step of guide.querySelectorAll('[data-target]')) {
    const point = () => highlight(el(step.dataset.target));
    step.onmouseenter = step.onfocus = step.onclick = point;
    step.onmouseleave = step.onblur = () => highlight(null);
  }
  window.addEventListener('resize', () => highlight(highlighted));
  window.addEventListener('scroll', () => highlight(highlighted));

  function closePanels() {
    highlight(null);
    guide.hidden = panel.hidden = true;
    el('settings').setAttribute('aria-expanded', 'false');
    el('help').setAttribute('aria-expanded', 'false');
  }
  for (const [trigger, popup] of [[el('settings'), panel], [el('help'), guide]]) {
    trigger.onclick = () => {
      const opening = popup.hidden;
      closePanels();
      if (opening) {
        popup.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        popup.querySelector('button').focus({preventScroll: true});
      }
    };
    popup.querySelector('h2 button').onclick = () => { closePanels(); trigger.focus(); };
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (!guide.hidden || !panel.hidden)) {
      el(guide.hidden ? 'settings' : 'help').focus();
      closePanels();
    }
  });
  document.addEventListener('click', e => {
    if (!e.target.closest('aside, #help, #settings')) closePanels();
  });
})();
