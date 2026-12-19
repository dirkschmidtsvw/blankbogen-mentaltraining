const EXERCISES = {
  breathing: {
    title: 'Atemübung',
    desc: 'Box-Atmung zur Beruhigung vor und während des Schießens.',
    steps: [
      { text: 'Einatmen durch die Nase', seconds: 4, phase: 'in' },
      { text: 'Atem halten', seconds: 4, phase: 'hold' },
      { text: 'Langsam ausatmen', seconds: 4, phase: 'out' },
      { text: 'Leer bleiben, ruhig bleiben', seconds: 4, phase: 'hold' },
    ],
    repeat: 4,
  },
  visualization: {
    title: 'Visualisierung',
    desc: 'Stell dir einen perfekten Schuss so lebendig wie möglich vor.',
    steps: [
      { text: 'Augen schließen, Schießplatz vor dem inneren Auge aufbauen', seconds: 20 },
      { text: 'Du stehst sicher, Füße fest, Körper aufrecht', seconds: 20 },
      { text: 'Du spürst den Bogen, die Sehne und den Auszug', seconds: 20 },
      { text: 'Du siehst das Gold, der Pfeil fliegt ruhig und sauber', seconds: 20 },
      { text: 'Du spürst das Gefühl eines perfekten Schusses', seconds: 20 },
      { text: 'Langsam zurückkommen, Augen öffnen', seconds: 10 },
    ],
  },
  routine: {
    title: 'Schussablauf',
    desc: 'Gehe deinen Schussablauf Schritt für Schritt durch.',
    steps: [
      { text: 'Stand einnehmen und Atem beruhigen', seconds: 5 },
      { text: 'Pfeil einlegen, Griff entspannt halten', seconds: 5 },
      { text: 'Auszug beginnen, Schulterblatt nach hinten', seconds: 5 },
      { text: 'Ankern: Hand zum Mundwinkel oder Kinn', seconds: 5 },
      { text: 'Ziel fokussieren, nicht den Pfeil', seconds: 5 },
      { text: 'Lösen, Bewegung fortsetzen', seconds: 5 },
      { text: 'Nachhalten und Ergebnis ruhig wahrnehmen', seconds: 5 },
    ],
    repeat: 3,
  },
};

const menu = document.getElementById('menu');
const exerciseView = document.getElementById('exercise');
const titleEl = document.getElementById('exercise-title');
const descEl = document.getElementById('exercise-desc');
const stepText = document.getElementById('step-text');
const stepBox = document.getElementById('step-box');
const timerEl = document.getElementById('timer');
const progressEl = document.getElementById('step-progress');
const startBtn = document.getElementById('start');
const pauseBtn = document.getElementById('pause');

let steps = [];
let index = 0;
let remaining = 0;
let intervalId = null;

function format(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function buildSteps(exercise) {
  const list = [];
  for (let r = 0; r < (exercise.repeat || 1); r++) list.push(...exercise.steps);
  return list;
}

function showStep() {
  const step = steps[index];
  remaining = step.seconds;
  stepText.textContent = step.text;
  timerEl.textContent = format(remaining);
  progressEl.textContent = `Schritt ${index + 1} von ${steps.length}`;
  stepBox.className = '';
  if (step.phase === 'in') stepBox.classList.add('breathe-in');
  if (step.phase === 'out') stepBox.classList.add('breathe-out');
}

function tick() {
  remaining--;
  if (remaining <= 0) {
    index++;
    if (index >= steps.length) {
      finish();
      return;
    }
    showStep();
  } else {
    timerEl.textContent = format(remaining);
  }
}

function pause() {
  clearInterval(intervalId);
  intervalId = null;
  startBtn.disabled = false;
  pauseBtn.disabled = true;
  startBtn.textContent = 'Weiter';
}

function start() {
  if (intervalId) return;
  intervalId = setInterval(tick, 1000);
  startBtn.disabled = true;
  pauseBtn.disabled = false;
}

function reset() {
  pause();
  index = 0;
  showStep();
  startBtn.textContent = 'Start';
}

function finish() {
  pause();
  startBtn.disabled = true;
  stepText.textContent = 'Übung abgeschlossen. Gut gemacht!';
  timerEl.textContent = '00:00';
  progressEl.textContent = '';
  stepBox.className = '';
}

function openExercise(key) {
  const exercise = EXERCISES[key];
  steps = buildSteps(exercise);
  titleEl.textContent = exercise.title;
  descEl.textContent = exercise.desc;
  menu.classList.add('hidden');
  exerciseView.classList.remove('hidden');
  reset();
}

function closeExercise() {
  pause();
  exerciseView.classList.add('hidden');
  menu.classList.remove('hidden');
}

document.querySelectorAll('[data-exercise]').forEach((btn) => {
  btn.addEventListener('click', () => openExercise(btn.dataset.exercise));
});

startBtn.addEventListener('click', start);
pauseBtn.addEventListener('click', pause);
document.getElementById('reset').addEventListener('click', reset);
document.getElementById('back').addEventListener('click', closeExercise);

const diaryView = document.getElementById('diary');
const diaryDate = document.getElementById('diary-date');
const diaryRating = document.getElementById('diary-rating');
const diaryNotes = document.getElementById('diary-notes');
const diaryForm = document.getElementById('diary-form');
const diaryList = document.getElementById('diary-list');
const diaryMsg = document.getElementById('diary-msg');

const authView = document.getElementById('auth');
const API_HEADERS = { 'X-Requested-With': 'fetch' };

function showOnly(view) {
  [menu, exerciseView, diaryView, authView].forEach((v) => v.classList.toggle('hidden', v !== view));
}

function setDiaryMsg(text) {
  diaryMsg.textContent = text;
}

function renderEntries(entries) {
  diaryList.replaceChildren();
  if (entries.length === 0) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'Noch keine Einträge.';
    diaryList.appendChild(li);
    return;
  }
  entries.forEach((entry) => {
    const li = document.createElement('li');
    const head = document.createElement('strong');
    head.textContent = entry.entry_date + (entry.rating ? ` · Bewertung ${entry.rating}/5` : '');
    const text = document.createElement('p');
    text.textContent = entry.notes;
    const del = document.createElement('button');
    del.className = 'secondary';
    del.textContent = 'Löschen';
    del.addEventListener('click', () => deleteEntry(entry.id));
    li.append(head, text, del);
    diaryList.appendChild(li);
  });
}

async function loadDiary() {
  try {
    const res = await fetch('api.php?action=diary');
    if (res.status === 401) {
      openAuth();
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    renderEntries(await res.json());
  } catch (err) {
    setDiaryMsg('Einträge konnten nicht geladen werden.');
  }
}

async function deleteEntry(id) {
  if (!confirm('Eintrag wirklich löschen?')) return;
  try {
    await fetch(`api.php?action=diary&id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: API_HEADERS,
    });
    loadDiary();
  } catch (err) {
    setDiaryMsg('Löschen fehlgeschlagen.');
  }
}

async function saveEntry(event) {
  event.preventDefault();
  const body = {
    entry_date: diaryDate.value,
    rating: diaryRating.value,
    notes: diaryNotes.value.trim(),
  };
  try {
    const res = await fetch('api.php?action=diary', {
      method: 'POST',
      headers: { ...API_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.status === 401) {
      openAuth();
      return;
    }
    if (!res.ok) {
      setDiaryMsg('Speichern fehlgeschlagen. Bitte Eingaben prüfen.');
      return;
    }
    diaryNotes.value = '';
    diaryRating.value = '';
    setDiaryMsg('Gespeichert.');
    loadDiary();
  } catch (err) {
    setDiaryMsg('Keine Verbindung zum Server.');
  }
}

function openDiary() {
  diaryDate.value = new Date().toISOString().slice(0, 10);
  setDiaryMsg('');
  showOnly(diaryView);
  loadDiary();
}

const authForm = document.getElementById('auth-form');
const authUsername = document.getElementById('auth-username');
const authPassword = document.getElementById('auth-password');
const authMsg = document.getElementById('auth-msg');
const authTitle = document.getElementById('auth-title');
const authSubmit = document.getElementById('auth-submit');
const authToggle = document.getElementById('auth-toggle');
const logoutBtn = document.getElementById('logout');
let authMode = 'login';

function setAuthMode(mode) {
  authMode = mode;
  const register = mode === 'register';
  authTitle.textContent = register ? 'Registrieren' : 'Anmelden';
  authSubmit.textContent = register ? 'Konto erstellen' : 'Anmelden';
  authToggle.textContent = register ? 'Schon ein Konto? Anmelden' : 'Noch kein Konto? Registrieren';
  authPassword.autocomplete = register ? 'new-password' : 'current-password';
  authMsg.textContent = '';
}

function openAuth() {
  setAuthMode('login');
  showOnly(authView);
}

async function getUser() {
  try {
    const res = await fetch('api.php?action=me');
    const data = await res.json();
    return data.user;
  } catch (err) {
    return null;
  }
}

async function refreshLogout() {
  logoutBtn.classList.toggle('hidden', !(await getUser()));
}

async function openDiaryOrLogin() {
  if (await getUser()) {
    openDiary();
  } else {
    openAuth();
  }
}

async function submitAuth(event) {
  event.preventDefault();
  const action = authMode === 'register' ? 'register' : 'login';
  try {
    const res = await fetch(`api.php?action=${action}`, {
      method: 'POST',
      headers: { ...API_HEADERS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: authUsername.value.trim(), password: authPassword.value }),
    });
    const data = await res.json();
    if (!res.ok) {
      authMsg.textContent = data.error || 'Fehler beim Anmelden.';
      return;
    }
    authPassword.value = '';
    refreshLogout();
    openDiary();
  } catch (err) {
    authMsg.textContent = 'Keine Verbindung zum Server.';
  }
}

async function logout() {
  try {
    await fetch('api.php?action=logout', { method: 'POST', headers: API_HEADERS });
  } finally {
    refreshLogout();
    showOnly(menu);
  }
}

document.getElementById('open-diary').addEventListener('click', openDiaryOrLogin);
document.getElementById('diary-back').addEventListener('click', () => showOnly(menu));
document.getElementById('auth-back').addEventListener('click', () => showOnly(menu));
authToggle.addEventListener('click', () => setAuthMode(authMode === 'login' ? 'register' : 'login'));
authForm.addEventListener('submit', submitAuth);
logoutBtn.addEventListener('click', logout);
diaryForm.addEventListener('submit', saveEntry);
refreshLogout();
