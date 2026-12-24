/* FocusFlight · timer di studio a forma di volo
 * Tutto gira nel browser: nessuna chiave, nessun segreto, nessuna rete.
 * Il registro dei voli è salvato in localStorage, solo su questo dispositivo.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'focusflight.voli.v1';
  var MIN_MINUTES = 5;
  var MAX_MINUTES = 180;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var PLANE_PATH = 'M32 12 C32 10.5 30.5 10 29 10 L20 10 L11 2.5 C10.4 2 9 2.2 9 3.2 L12 10 L5 10 L2.5 7.5 C2.1 7.2 1.4 7.4 1.4 8 L2.6 12 L1.4 16 C1.4 16.6 2.1 16.8 2.5 16.5 L5 14 L12 14 L9 20.8 C9 21.8 10.4 22 11 21.5 L20 14 L29 14 C30.5 14 32 13.5 32 12 Z';

  var CITIES = [
    { id: 'trento', name: 'Trento', code: 'TRT', lat: 46.0748, lon: 11.1217 },
    { id: 'berlino', name: 'Berlino', code: 'BER', lat: 52.5200, lon: 13.4050 },
    { id: 'roma', name: 'Roma', code: 'ROM', lat: 41.9028, lon: 12.4964 },
    { id: 'milano', name: 'Milano', code: 'MIL', lat: 45.4642, lon: 9.1900 },
    { id: 'torino', name: 'Torino', code: 'TRN', lat: 45.0703, lon: 7.6869 },
    { id: 'venezia', name: 'Venezia', code: 'VCE', lat: 45.4408, lon: 12.3155 },
    { id: 'firenze', name: 'Firenze', code: 'FIR', lat: 43.7696, lon: 11.2558 },
    { id: 'napoli', name: 'Napoli', code: 'NAP', lat: 40.8518, lon: 14.2681 },
    { id: 'bologna', name: 'Bologna', code: 'BLQ', lat: 44.4949, lon: 11.3426 },
    { id: 'trieste', name: 'Trieste', code: 'TRS', lat: 45.6495, lon: 13.7768 },
    { id: 'parigi', name: 'Parigi', code: 'PAR', lat: 48.8566, lon: 2.3522 },
    { id: 'londra', name: 'Londra', code: 'LON', lat: 51.5074, lon: -0.1278 },
    { id: 'madrid', name: 'Madrid', code: 'MAD', lat: 40.4168, lon: -3.7038 },
    { id: 'barcellona', name: 'Barcellona', code: 'BCN', lat: 41.3874, lon: 2.1686 },
    { id: 'vienna', name: 'Vienna', code: 'VIE', lat: 48.2082, lon: 16.3738 },
    { id: 'monaco', name: 'Monaco di Baviera', code: 'MUC', lat: 48.1351, lon: 11.5820 },
    { id: 'zurigo', name: 'Zurigo', code: 'ZRH', lat: 47.3769, lon: 8.5417 },
    { id: 'bruxelles', name: 'Bruxelles', code: 'BRU', lat: 50.8503, lon: 4.3517 },
    { id: 'amsterdam', name: 'Amsterdam', code: 'AMS', lat: 52.3676, lon: 4.9041 },
    { id: 'praga', name: 'Praga', code: 'PRG', lat: 50.0755, lon: 14.4378 }
  ];

  function $(id) { return document.getElementById(id); }

  /* ---------- Elementi ---------- */
  var fromSel = $('from');
  var toSel = $('to');
  var swapBtn = $('swap');
  var durationInput = $('duration');
  var chipButtons = Array.prototype.slice.call(document.querySelectorAll('.chip'));
  var routeHint = $('route-hint');
  var statusEl = $('status');
  var mapBadge = $('map-badge');
  var mapFromLabel = $('map-from-label');
  var mapToLabel = $('map-to-label');
  var timeLeftEl = $('time-left');
  var distDoneEl = $('dist-done');
  var distLeftEl = $('dist-left');
  var linearFill = $('linear-fill');
  var btnTakeoff = $('btn-takeoff');
  var btnPause = $('btn-pause');
  var btnResume = $('btn-resume');
  var btnCancel = $('btn-cancel');
  var flightNote = $('flight-note');
  var logList = $('log-list');
  var logEmpty = $('log-empty');
  var btnClearLog = $('btn-clear-log');
  var statFlights = $('stat-flights');
  var statMinutes = $('stat-minutes');
  var statKm = $('stat-km');
  var landingModal = $('landing-modal');
  var landingRoute = $('landing-route');
  var landingMinutes = $('landing-minutes');
  var landingKm = $('landing-km');
  var landingSaved = $('landing-saved');
  var btnNewFlight = $('btn-new-flight');

  /* ---------- Mappa ---------- */
  var routePath = $('route-base');
  var progressPath = $('route-progress');
  var plane = $('plane');
  var pathLen = 0;

  /* ---------- Stato ---------- */
  var state = {
    status: 'idle', // idle | running | paused | landed
    from: null,
    to: null,
    durationMin: 0,
    totalMs: 0,
    elapsedMs: 0,
    startedAt: 0,
    km: 0
  };
  var rafId = null;
  var tickId = null;

  /* ---------- Audio (Web Audio API, nessun file esterno) ---------- */
  var audioCtx = null;

  function ensureAudio() {
    try {
      if (!audioCtx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      return audioCtx;
    } catch (e) {
      return null;
    }
  }

  function playTone(ctx, freq, start, dur, type, vol) {
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(vol, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  function playLandingSound() {
    var ctx = ensureAudio();
    if (!ctx) return;
    var t0 = ctx.currentTime + 0.06;

    // Segnale "allacciare le cinture": due note morbide.
    playTone(ctx, 987.77, t0, 0.55, 'sine', 0.22);
    playTone(ctx, 783.99, t0 + 0.38, 0.8, 'sine', 0.22);

    // Accordo di atterraggio: arpeggio caldo e leggero.
    var chord = [523.25, 659.25, 783.99, 1046.50];
    for (var i = 0; i < chord.length; i++) {
      playTone(ctx, chord[i], t0 + 1.15 + i * 0.14, 1.8, 'triangle', 0.16);
    }
    playTone(ctx, 261.63, t0 + 1.15, 2.2, 'sine', 0.12);
    playTone(ctx, 1046.50, t0 + 2.0, 1.6, 'sine', 0.1);
  }

  /* ---------- Utilità ---------- */
  function getCity(id) {
    for (var i = 0; i < CITIES.length; i++) {
      if (CITIES[i].id === id) return CITIES[i];
    }
    return null;
  }

  function haversineKm(a, b) {
    var R = 6371;
    var toRad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * toRad;
    var dLon = (b.lon - a.lon) * toRad;
    var la1 = a.lat * toRad;
    var la2 = b.lat * toRad;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function fmtTime(ms) {
    var totalSec = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(totalSec / 60);
    var s = totalSec % 60;
    return pad2(m) + ':' + pad2(s);
  }

  function fmtKm(km) {
    var n = Math.round(km);
    try {
      return n.toLocaleString('it-IT') + ' km';
    } catch (e) {
      return n + ' km';
    }
  }

  function fmtTotalMinutes(mins) {
    if (mins < 60) return mins + ' min';
    var h = Math.floor(mins / 60);
    var m = mins % 60;
    return m === 0 ? h + ' h' : h + ' h ' + m + ' min';
  }

  function fmtDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('it-IT', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      }).format(d);
    } catch (e) {
      return d.toLocaleString();
    }
  }

  function clamp01(n) { return Math.max(0, Math.min(1, n)); }

  /* ---------- Mappa: disegno ---------- */
  function renderProgress(progress) {
    if (!pathLen) return;
    var p = clamp01(progress);

    progressPath.style.strokeDasharray = String(pathLen);
    progressPath.style.strokeDashoffset = String(pathLen * (1 - p));

    var dist = pathLen * p;
    var p0 = Math.max(0, Math.min(pathLen - 0.01, dist));
    var p1 = Math.min(pathLen, p0 + 1.5);
    if (p1 - p0 < 0.01) {
      p0 = Math.max(0, pathLen - 1.5);
      p1 = pathLen;
    }
    var pt = routePath.getPointAtLength(dist);
    var ahead = routePath.getPointAtLength(p1);
    var dx = ahead.x - pt.x;
    var dy = ahead.y - pt.y;
    var ang = (dx === 0 && dy === 0) ? -45 : Math.atan2(dy, dx) * 180 / Math.PI;
    plane.setAttribute('transform', 'translate(' + pt.x.toFixed(2) + ' ' + pt.y.toFixed(2) + ') rotate(' + ang.toFixed(2) + ')');
  }

  /* ---------- Pianificazione ---------- */
  function fillSelects() {
    for (var i = 0; i < CITIES.length; i++) {
      var c = CITIES[i];
      var o1 = document.createElement('option');
      o1.value = c.id;
      o1.textContent = c.name;
      fromSel.appendChild(o1);
      var o2 = document.createElement('option');
      o2.value = c.id;
      o2.textContent = c.name;
      toSel.appendChild(o2);
    }
    fromSel.value = 'trento';
    toSel.value = 'berlino';
  }

  function readDuration() {
    var raw = String(durationInput.value).trim();
    if (raw === '') return null;
    var val = Number(raw);
    if (!isFinite(val) || Math.floor(val) !== val) return null;
    if (val < MIN_MINUTES || val > MAX_MINUTES) return null;
    return val;
  }

  function setPlannerDisabled(disabled) {
    fromSel.disabled = disabled;
    toSel.disabled = disabled;
    swapBtn.disabled = disabled;
    durationInput.disabled = disabled;
    for (var i = 0; i < chipButtons.length; i++) chipButtons[i].disabled = disabled;
  }

  function updatePlannerPreview() {
    if (state.status !== 'idle') return;

    var from = getCity(fromSel.value);
    var to = getCity(toSel.value);
    var dur = readDuration();

    for (var i = 0; i < chipButtons.length; i++) {
      var chip = chipButtons[i];
      var active = dur !== null && Number(chip.getAttribute('data-min')) === dur;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    }

    mapFromLabel.textContent = from ? from.code + ' · ' + from.name : '';
    mapToLabel.textContent = to ? to.code + ' · ' + to.name : '';

    renderProgress(0);
    distDoneEl.textContent = fmtKm(0);

    if (!from || !to) {
      btnTakeoff.disabled = true;
      routeHint.textContent = 'Scegli partenza e arrivo.';
      timeLeftEl.textContent = '--:--';
      distLeftEl.textContent = '0 km';
      linearFill.style.width = '0%';
      mapBadge.textContent = 'Scegli la rotta';
      return;
    }

    if (from.id === to.id) {
      btnTakeoff.disabled = true;
      routeHint.textContent = 'Partenza e arrivo devono essere diversi. Tocca ⇄ per invertire la rotta.';
      timeLeftEl.textContent = dur !== null ? fmtTime(dur * 60000) : '--:--';
      distLeftEl.textContent = '0 km';
      linearFill.style.width = '0%';
      mapBadge.textContent = 'Scegli la rotta';
      return;
    }

    var km = haversineKm(from, to);

    if (dur === null) {
      btnTakeoff.disabled = true;
      routeHint.textContent = 'La durata deve essere un numero intero tra ' + MIN_MINUTES + ' e ' + MAX_MINUTES + ' minuti.';
      timeLeftEl.textContent = '--:--';
      distLeftEl.textContent = fmtKm(km);
      linearFill.style.width = '0%';
      mapBadge.textContent = 'Controlla la durata';
      return;
    }

    btnTakeoff.disabled = false;
    routeHint.textContent = from.name + ' → ' + to.name + ' · ' + fmtKm(km) + ' · ' + dur + ' minuti di studio';
    timeLeftEl.textContent = fmtTime(dur * 60000);
    distLeftEl.textContent = fmtKm(km);
    linearFill.style.width = '0%';
    mapBadge.textContent = 'Pronto al decollo';
  }

  /* ---------- Volo ---------- */
  function setNote(text) { flightNote.textContent = text; }

  function syncControls() {
    var s = state.status;
    btnTakeoff.classList.toggle('hidden', !(s === 'idle'));
    btnPause.classList.toggle('hidden', s !== 'running');
    btnResume.classList.toggle('hidden', s !== 'paused');
    btnCancel.classList.toggle('hidden', !(s === 'running' || s === 'paused'));

    var labels = { idle: 'In attesa', running: 'In volo', paused: 'In pausa', landed: 'Atterrato' };
    statusEl.textContent = labels[s] || 'In attesa';
    statusEl.setAttribute('data-status', s);
  }

  function getElapsed() {
    if (state.status === 'running') {
      return state.elapsedMs + (Date.now() - state.startedAt);
    }
    return state.elapsedMs;
  }

  function stopLoops() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (tickId !== null) {
      clearInterval(tickId);
      tickId = null;
    }
  }

  function startLoops() {
    stopLoops();
    function frame() {
      if (state.status !== 'running') return;
      updateFlight();
      if (state.status === 'running') {
        rafId = requestAnimationFrame(frame);
      }
    }
    rafId = requestAnimationFrame(frame);
    // Intervallo di riserva: utile quando la scheda va in background.
    tickId = setInterval(function () {
      if (state.status === 'running') updateFlight();
    }, 250);
  }

  function updateFlight() {
    var total = state.totalMs || 1;
    var elapsed = getElapsed();
    var progress = clamp01(elapsed / total);
    var remaining = Math.max(0, total - elapsed);

    renderProgress(progress);
    timeLeftEl.textContent = fmtTime(remaining);
    distDoneEl.textContent = fmtKm(state.km * progress);
    distLeftEl.textContent = fmtKm(state.km * (1 - progress));
    linearFill.style.width = (progress * 100).toFixed(2) + '%';

    if (state.status === 'landed') {
      mapBadge.textContent = 'Atterrato · 100%';
    } else if (state.status === 'paused') {
      mapBadge.textContent = 'In pausa · ' + Math.round(progress * 100) + '%';
    } else {
      mapBadge.textContent = Math.round(progress * 100) + '% del volo';
    }

    if (state.status === 'running' && remaining <= 0) {
      land();
    }
  }

  function takeoff() {
    if (state.status !== 'idle') return;

    var from = getCity(fromSel.value);
    var to = getCity(toSel.value);
    var dur = readDuration();

    if (!from || !to) {
      setNote('Scegli una città di partenza e una di arrivo.');
      return;
    }
    if (from.id === to.id) {
      setNote('Scegli due città diverse per decollare.');
      return;
    }
    if (dur === null) {
      setNote('Inserisci una durata tra ' + MIN_MINUTES + ' e ' + MAX_MINUTES + ' minuti.');
      return;
    }

    ensureAudio(); // sblocca l'audio dentro il gesto dell'utente

    state.status = 'running';
    state.from = { id: from.id, name: from.name, code: from.code };
    state.to = { id: to.id, name: to.name, code: to.code };
    state.durationMin = dur;
    state.totalMs = dur * 60000;
    state.elapsedMs = 0;
    state.startedAt = Date.now();
    state.km = haversineKm(from, to);

    setPlannerDisabled(true);
    syncControls();
    setNote('Decollo! Il volo è iniziato: studia fino all\'atterraggio.');
    startLoops();
    updateFlight();
  }

  function pauseFlight() {
    if (state.status !== 'running') return;
    state.elapsedMs = getElapsed();
    state.status = 'paused';
    stopLoops();
    syncControls();
    updateFlight();
    setNote('Volo in pausa. Il tempo e l\'aereo sono fermi: premi Riprendi per continuare.');
  }

  function resumeFlight() {
    if (state.status !== 'paused') return;
    ensureAudio();
    state.startedAt = Date.now();
    state.status = 'running';
    syncControls();
    startLoops();
    updateFlight();
    setNote('Si riparte! Buono studio.');
  }

  function cancelFlight() {
    if (state.status !== 'running' && state.status !== 'paused') return;
    var ok = window.confirm('Vuoi annullare il volo in corso? Non sarà salvato nel registro.');
    if (!ok) return;
    stopLoops();
    resetToIdle('Volo annullato. Nessun volo è stato salvato.');
  }

  function land() {
    if (state.status !== 'running') return;
    state.elapsedMs = state.totalMs;
    state.status = 'landed';
    stopLoops();
    syncControls();
    updateFlight();
    setNote('Atterrato! Ottimo lavoro: il volo è stato salvato nel registro.');
    playLandingSound();
    var saved = saveFlight();
    showLandingModal(saved);
  }

  function resetToIdle(noteText) {
    stopLoops();
    state.status = 'idle';
    state.elapsedMs = 0;
    state.startedAt = 0;
    state.totalMs = 0;
    setPlannerDisabled(false);
    syncControls();
    updatePlannerPreview();
    setNote(noteText || 'Pronto per il prossimo decollo.');
  }

  /* ---------- Registro (localStorage) ---------- */
  function loadFlights() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var data = JSON.parse(raw);
      if (!Array.isArray(data)) return [];
      return data.filter(function (r) {
        return r && typeof r === 'object' && typeof r.from === 'string' && typeof r.to === 'string';
      });
    } catch (e) {
      return [];
    }
  }

  function saveFlight() {
    var record = {
      id: state.startedAt + '-' + Math.round(Math.random() * 1000000),
      from: state.from.name,
      fromCode: state.from.code,
      to: state.to.name,
      toCode: state.to.code,
      km: Math.round(state.km),
      minutes: state.durationMin,
      date: new Date().toISOString()
    };
    try {
      var list = loadFlights();
      list.unshift(record);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      renderLog();
      return true;
    } catch (e) {
      renderLog();
      return false;
    }
  }

  function renderLog() {
    var list = loadFlights().slice().sort(function (a, b) {
      return new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime();
    });

    var minutes = 0;
    var km = 0;
    for (var i = 0; i < list.length; i++) {
      minutes += Number(list[i].minutes) || 0;
      km += Number(list[i].km) || 0;
    }

    statFlights.textContent = String(list.length);
    statMinutes.textContent = fmtTotalMinutes(minutes);
    statKm.textContent = fmtKm(km);
    btnClearLog.disabled = list.length === 0;

    logList.textContent = '';
    for (var j = 0; j < list.length; j++) {
      var r = list[j];
      var li = document.createElement('li');
      li.className = 'log-item';

      var badge = document.createElement('span');
      badge.className = 'log-badge';
      badge.setAttribute('aria-hidden', 'true');
      var badgeSvg = document.createElementNS(SVG_NS, 'svg');
      badgeSvg.setAttribute('viewBox', '0 0 32 24');
      badgeSvg.setAttribute('width', '20');
      badgeSvg.setAttribute('height', '15');
      badgeSvg.setAttribute('aria-hidden', 'true');
      badgeSvg.setAttribute('focusable', 'false');
      var badgePath = document.createElementNS(SVG_NS, 'path');
      badgePath.setAttribute('d', PLANE_PATH);
      badgePath.setAttribute('fill', '#4cc3ff');
      badgeSvg.appendChild(badgePath);
      badge.appendChild(badgeSvg);

      var info = document.createElement('div');
      info.className = 'log-info';

      var route = document.createElement('strong');
      route.textContent = r.from + ' → ' + r.to;

      var meta = document.createElement('span');
      meta.className = 'log-meta';
      meta.textContent = fmtDate(r.date);

      info.appendChild(route);
      info.appendChild(meta);

      var right = document.createElement('div');
      right.className = 'log-right';

      var mins = document.createElement('strong');
      mins.textContent = (Number(r.minutes) || 0) + ' min';

      var dist = document.createElement('span');
      dist.className = 'log-km';
      dist.textContent = fmtKm(Number(r.km) || 0);

      right.appendChild(mins);
      right.appendChild(dist);

      li.appendChild(badge);
      li.appendChild(info);
      li.appendChild(right);
      logList.appendChild(li);
    }

    logList.classList.toggle('hidden', list.length === 0);
    logEmpty.classList.toggle('hidden', list.length > 0);
  }

  /* ---------- Modale di atterraggio ---------- */
  function showLandingModal(saved) {
    landingRoute.textContent = state.from.name + ' → ' + state.to.name;
    landingMinutes.textContent = state.durationMin + ' min';
    landingKm.textContent = fmtKm(state.km);
    landingSaved.textContent = saved
      ? 'Volo salvato nel registro, su questo dispositivo.'
      : 'Attenzione: non è stato possibile salvare il volo nel registro.';
    landingSaved.classList.toggle('warn', !saved);
    landingModal.classList.remove('hidden');
    document.body.classList.add('modal-open');
    btnNewFlight.focus();
  }

  function closeLandingModal() {
    if (landingModal.classList.contains('hidden')) return;
    landingModal.classList.add('hidden');
    document.body.classList.remove('modal-open');
    if (state.status === 'landed') {
      resetToIdle('Pronto per il prossimo decollo.');
    }
  }

  /* ---------- Eventi ---------- */
  function bindEvents() {
    fromSel.addEventListener('change', updatePlannerPreview);
    toSel.addEventListener('change', updatePlannerPreview);
    durationInput.addEventListener('input', updatePlannerPreview);

    swapBtn.addEventListener('click', function () {
      if (state.status !== 'idle') return;
      var tmp = fromSel.value;
      fromSel.value = toSel.value;
      toSel.value = tmp;
      updatePlannerPreview();
    });

    for (var i = 0; i < chipButtons.length; i++) {
      chipButtons[i].addEventListener('click', function () {
        if (state.status !== 'idle') return;
        durationInput.value = this.getAttribute('data-min');
        updatePlannerPreview();
      });
    }

    btnTakeoff.addEventListener('click', takeoff);
    btnPause.addEventListener('click', pauseFlight);
    btnResume.addEventListener('click', resumeFlight);
    btnCancel.addEventListener('click', cancelFlight);
    btnNewFlight.addEventListener('click', closeLandingModal);

    landingModal.addEventListener('click', function (ev) {
      if (ev.target === landingModal) closeLandingModal();
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') closeLandingModal();
    });

    btnClearLog.addEventListener('click', function () {
      if (loadFlights().length === 0) return;
      var ok = window.confirm('Vuoi cancellare tutti i voli dal registro? L\'operazione non si può annullare.');
      if (!ok) return;
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch (e) { /* ignora */ }
      renderLog();
    });

    // Se la scheda torna visibile, riallinea subito il timer.
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && state.status === 'running') updateFlight();
    });
  }

  /* ---------- Avvio ---------- */
  function init() {
    try {
      pathLen = routePath.getTotalLength();
    } catch (e) {
      pathLen = 0;
    }
    fillSelects();
    bindEvents();
    syncControls();
    updatePlannerPreview();
    renderProgress(0);
    renderLog();
  }

  init();
})();
