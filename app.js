(() => {
  "use strict";

  const STORE_NAMES = ["workouts", "weights", "shakes", "photos", "settings"];
  const DB_NAME = "iron-journal";
  const DB_VERSION = 1;
  const PROGRAMS = {
    A: {
      name: "Progressive Calisthenics",
      days: [1, 3, 5],
      dayNames: ["Lunedì", "Mercoledì", "Venerdì"],
      weeks: {
        1: [
          ["Flessioni larghe", "3 × 15"], ["Flessioni strette", "3 × 12"],
          ["Flessioni diamond", "3 × 10"], ["Plank", "3 × 30 sec"]
        ],
        2: [
          ["Flessioni larghe", "3 × 15"], ["Flessioni strette", "3 × 12"],
          ["Flessioni diamond", "3 × 10"], ["Plank", "3 × 30 sec"]
        ],
        3: [
          ["Flessioni larghe", "3 × 15"], ["Flessioni strette", "3 × 12"],
          ["Flessioni diamond", "3 × 10"], ["Plank", "3 × 40 sec"],
          ["Australian Rows", "3 × 8"]
        ],
        4: [
          ["Flessioni larghe", "3 × 15"], ["Flessioni strette", "3 × 12"],
          ["Flessioni diamond", "3 × 10"], ["Plank", "3 × 40 sec"],
          ["Australian Rows", "3 × 8"], ["Tiraggio alla porta con asciugamano", "3 × 8"]
        ],
        5: [
          ["Flessioni larghe", "3 × 15"], ["Flessioni strette", "3 × 12"],
          ["Flessioni diamond", "3 × 10"], ["Plank", "3 × 50 sec"],
          ["Australian Rows", "3 × 8"], ["Tiraggio alla porta con asciugamano", "3 × 8"],
          ["Pike Push-Up", "3 × 6–8"]
        ]
      }
    },
    B: {
      name: "Iron Force Beginner",
      days: [1, 3, 5],
      dayNames: ["Lunedì", "Mercoledì", "Venerdì"],
      sessions: [
        {
          title: "Forza Upper Body",
          exercises: [
            ["Corda (riscaldamento)", "3 × 2 min"], ["Flessioni", "4 × 8–12"],
            ["Australian Rows", "4 × 8–12"], ["Pike Push-Up", "3 × 6–8"],
            ["Plank", "3 × 30–45 sec"]
          ]
        },
        {
          title: "Conditioning Fighter",
          exercises: [
            ["Corda", "5 × 2 min"], ["Shadow boxing", "4 × 2 min"],
            ["Mountain climber", "3 × 30 sec"], ["Burpees", "3 × 8"],
            ["Addominali", "3 × 15"]
          ]
        },
        {
          title: "Misto Estetica / Forza",
          exercises: [
            ["Squat", "4 × 15"], ["Affondi", "3 × 10 per gamba"],
            ["Flessioni", "3 × 10–15"], ["Australian Rows", "3 × 8–12"],
            ["Burpees", "3 × 8"], ["Addominali", "3 × 15"]
          ]
        }
      ]
    }
  };
  const PAGE_TITLES = {
    dashboard: "Dashboard", programs: "Programmi", workouts: "Allenamenti",
    weight: "Peso corporeo", shakes: "Shaker post-workout", progress: "Progressi fisici",
    calendar: "Calendario", stats: "Statistiche", settings: "Impostazioni"
  };
  let db;
  let profile = null;
  let activePage = "dashboard";
  let activeProgramTab = "A";
  let selectedWeek = 1;
  let calendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  let toastTimer;

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const nowLocal = () => {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  const todayLocal = () => nowLocal().slice(0, 10);
  const dateValue = value => String(value || "").slice(0, 10);
  const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const uid = () => crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const formatDate = (value, options = { day: "numeric", month: "short", year: "numeric" }) => {
    if (!value) return "Data non disponibile";
    const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
    return Number.isNaN(date.getTime()) ? "Data non disponibile" : new Intl.DateTimeFormat("it-IT", options).format(date);
  };
  const formatDateTime = value => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : `${formatDate(value)} · ${date.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`;
  };
  const parseDate = value => new Date(`${value}T12:00:00`);
  const showError = error => {
    console.error(error);
    toast(error?.message || "Si è verificato un errore. Riprova.", true);
  };

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!("indexedDB" in window)) {
        reject(new Error("IndexedDB non è disponibile in questo browser."));
        return;
      }
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        STORE_NAMES.forEach(name => {
          if (!database.objectStoreNames.contains(name)) database.createObjectStore(name, { keyPath: "id" });
        });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Impossibile aprire l'archivio locale."));
      request.onblocked = () => reject(new Error("Chiudi le altre schede di LUIGI e riprova."));
    });
  }

  function storeRequest(storeName, action, value) {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, "readwrite");
      const store = transaction.objectStore(storeName);
      const request = action === "all" ? store.getAll() : store[action](value);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Lettura o scrittura non riuscita."));
      transaction.onerror = () => reject(transaction.error || new Error("Errore nell'archivio locale."));
    });
  }
  const getAll = store => storeRequest(store, "all");
  const getById = (store, id) => storeRequest(store, "get", id);
  const put = (store, value) => storeRequest(store, "put", value);
  const remove = (store, id) => storeRequest(store, "delete", id);
  const getSetting = async key => getById("settings", key);

  async function getData() {
    const [workouts, weights, shakes, photos] = await Promise.all([
      getAll("workouts"), getAll("weights"), getAll("shakes"), getAll("photos")
    ]);
    return { workouts, weights, shakes, photos };
  }

  function toast(message, error = false) {
    const node = $("#toast");
    node.textContent = message;
    node.classList.toggle("error", error);
    node.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => node.classList.remove("show"), 2800);
  }

  function setPage(page) {
    if (!PAGE_TITLES[page]) return;
    activePage = page;
    $("#pageTitle").textContent = PAGE_TITLES[page];
    $$(".nav-link,[data-page]", document).forEach(button => button.classList.toggle("active", button.dataset.page === page));
    history.replaceState(null, "", `#${page}`);
    render();
  }

  function updateClock() {
    const date = new Date();
    const dateText = new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long" }).format(date);
    const timeText = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit" }).format(date);
    $("#todayLabel").textContent = `${dateText} · ${timeText}`;
  }

  async function render() {
    if (!db) return;
    updateClock();
    try {
      const data = await getData();
      const root = $("#app");
      const savedProfile = await getSetting("profile");
      profile = savedProfile?.value || null;
      if (!profile) {
        document.body.classList.add("onboarding");
        $("#pageTitle").textContent = "Il tuo profilo";
        root.innerHTML = renderProfileSetup();
        return;
      }
      document.body.classList.remove("onboarding");
      const renderers = {
        dashboard: renderDashboard, programs: renderPrograms, workouts: renderWorkouts,
        weight: renderWeight, shakes: renderShakes, progress: renderProgress,
        calendar: renderCalendar, stats: renderStats, settings: renderSettings
      };
      root.innerHTML = renderers[activePage](data);
      if (activePage === "weight") renderWeightChart(data.weights);
      if (activePage === "stats") renderStatsChart(data.weights);
      if (activePage === "calendar") renderCalendarDetails(data);
    } catch (error) {
      showError(error);
    }
  }

  const emptyState = (icon, message, action = "") => `<div class="empty"><div class="empty-icon">${icon}</div><p>${message}</p>${action}</div>`;
  const sortedNewest = items => [...items].sort((a, b) => String(b.date || b.datetime || "").localeCompare(String(a.date || a.datetime || "")));
  const workoutExerciseSummary = workout => (workout.exercises || []).map(exercise =>
    `<span class="exercise-chip">${escapeHtml(exercise.name)} · ${escapeHtml(exercise.completed || exercise.prescribed || "—")}</span>`
  ).join("");

  const profileFields = saved => `<div class="form-grid">
    ${field("Nome", "firstName", "text", saved?.firstName || "", { required: true })}
    ${field("Cognome", "lastName", "text", saved?.lastName || "", { required: true })}
    ${field("Altezza (cm)", "height", "number", saved?.height || "", { required: true, min: 80, max: 250, step: "0.1" })}
    ${field("Peso corporeo iniziale (kg)", "startingWeight", "number", saved?.startingWeight || "", { required: true, min: 20, max: 400, step: "0.1" })}
  </div>`;

  function renderProfileSetup() {
    return `<section class="profile-setup">
      <div class="profile-setup-mark" aria-hidden="true">✦</div>
      <p class="eyebrow">CINQUEXIA · DIARIO PERSONALE</p>
      <h2>Un percorso tutto tuo.</h2>
      <p class="profile-intro">Crea il tuo profilo per iniziare a custodire allenamenti, progressi e ogni traguardo.</p>
      <form id="profileSetupForm" class="profile-form" novalidate>
        ${profileFields(null)}
        <div class="form-error" id="profileError" role="alert"></div>
        <button class="button-primary" type="submit">Salva il mio profilo</button>
      </form>
      <p class="profile-privacy">I tuoi dati restano privati su questo dispositivo.</p>
    </section>`;
  }

  async function saveProfile(form) {
    const firstName = String(form.get("firstName") || "").trim();
    const lastName = String(form.get("lastName") || "").trim();
    const height = Number(form.get("height"));
    const startingWeight = Number(form.get("startingWeight"));
    if (!firstName || !lastName) throw new Error("Inserisci nome e cognome.");
    if (!Number.isFinite(height) || height < 80 || height > 250) throw new Error("Inserisci un'altezza valida tra 80 e 250 cm.");
    if (!Number.isFinite(startingWeight) || startingWeight < 20 || startingWeight > 400) throw new Error("Inserisci un peso valido tra 20 e 400 kg.");
    profile = { firstName, lastName, height, startingWeight };
    await put("settings", { id: "profile", value: profile });
  }

  function openProfileModal() {
    openModal("Profilo personale", profileFields(profile), saveProfile, "Salva il mio profilo");
  }

  function renderDashboard({ workouts, weights, shakes, photos }) {
    const sortedWeights = sortedNewest(weights);
    const latestWeight = sortedWeights[0];
    const latestWorkout = sortedNewest(workouts)[0];
    const currentProgram = "AB".includes(activeProgramTab) ? activeProgramTab : "A";
    const today = new Date();
    const daysUntil = day => (day - (today.getDay() || 7) + 7) % 7;
    const nextDay = PROGRAMS[currentProgram].days.map(day => ({ day, delta: daysUntil(day) }))
      .sort((a, b) => a.delta - b.delta)[0];
    const nextDate = new Date(today);
    nextDate.setDate(today.getDate() + (nextDay.delta === 0 && today.getHours() >= 20 ? 7 : nextDay.delta));
    const bSession = PROGRAMS.B.sessions[PROGRAMS.B.days.indexOf(nextDay.day)];
    const exerciseNames = currentProgram === "A"
      ? PROGRAMS.A.weeks[selectedWeek].map(exercise => exercise[0])
      : bSession.exercises.map(exercise => exercise[0]);
    const monthStart = dateKey(new Date(today.getFullYear(), today.getMonth(), 1));
    const monthCount = workouts.filter(item => item.date >= monthStart).length;
    const delta = sortedWeights.length > 1 ? Number(latestWeight?.weight) - Number(sortedWeights.at(-1)?.weight) : null;
    const activityItems = [
      ...workouts.map(item => ({ date: item.date, icon: "↗", title: item.title || "Allenamento completato", type: "workout" })),
      ...weights.map(item => ({ date: item.date, icon: "◉", title: `Peso registrato · ${item.weight} kg`, type: "weight" })),
      ...shakes.map(item => ({ date: item.datetime, icon: "◒", title: "Shaker post-workout", type: "shake" })),
      ...photos.map(item => ({ date: item.datetime, icon: "▧", title: "Foto progressi", type: "photo" }))
    ].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5);
    return `
      <div class="welcome"><div><h2 id="greeting">Ciao ${escapeHtml(profile.firstName)}!</h2><p>Ogni ripetizione conta. Tieni traccia del tuo percorso.</p></div><div class="date-chip">${escapeHtml(formatDate(todayLocal(), { weekday: "long", day: "numeric", month: "long" }))}</div></div>
      <div class="grid stats-grid">
        <article class="card metric-card"><div class="metric-label">Peso attuale</div><div class="metric-value">${latestWeight ? `${escapeHtml(latestWeight.weight)} <small>kg</small>` : "—"}</div><div class="metric-sub">${latestWeight ? `Registrato il ${escapeHtml(formatDate(latestWeight.date))}` : "Aggiungi la tua prima pesata"}</div></article>
        <article class="card metric-card"><div class="metric-label">Allenamenti totali</div><div class="metric-value">${workouts.length}</div><div class="metric-sub">${monthCount} completati questo mese</div></article>
        <article class="card metric-card"><div class="metric-label">Shaker registrati</div><div class="metric-value">${shakes.length}</div><div class="metric-sub">Dopo il tuo allenamento</div></article>
        <article class="card metric-card"><div class="metric-label">Foto progressi</div><div class="metric-value">${photos.length}</div><div class="metric-sub">La costanza si vede</div></article>
      </div>
      <div class="grid dash-grid">
        <article class="card training-next">
          <div class="section-head"><div><h2>Prossimo allenamento</h2><p>Il tuo prossimo appuntamento con il progresso.</p></div><span class="program-tag">${currentProgram === "A" ? "PROGRAMMA A" : "PROGRAMMA B"}</span></div>
          <div class="next-title">${escapeHtml(currentProgram === "B" ? bSession.title : PROGRAMS.A.name)}</div>
          <div class="next-meta">${escapeHtml(formatDate(dateKey(nextDate), { weekday: "long", day: "numeric", month: "long" }))} · Settimana ${selectedWeek}</div>
          <div class="exercise-preview">${exerciseNames.slice(0, 5).map(name => `<span class="exercise-chip">${escapeHtml(name)}</span>`).join("")}${exerciseNames.length > 5 ? `<span class="exercise-chip">+${exerciseNames.length - 5}</span>` : ""}</div>
          <div class="card-actions"><button class="button-primary" data-action="log-next">＋ Registra sessione</button><button class="button-secondary" data-page="programs">Vedi programma</button></div>
        </article>
        <article class="card">
          <div class="section-head"><div><h2>Attività recente</h2><p>Il tuo percorso, giorno dopo giorno.</p></div><button class="text-button" data-page="workouts">Vedi tutto</button></div>
          ${activityItems.length ? `<div class="activity-list">${activityItems.map(item => `<div class="activity-row"><div class="activity-icon">${item.icon}</div><div class="activity-copy"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(formatDate(item.date))}</small></div></div>`).join("")}</div>` : emptyState("↗", "Le tue attività compariranno qui.")}
        </article>
      </div>
      <article class="card progress-card"><div class="section-head"><div><h2>Il tuo percorso</h2><p>Un riepilogo dei progressi registrati.</p></div><button class="text-button" data-page="stats">Apri statistiche →</button></div>
        <div class="progress-stats"><div><div class="progress-number">${latestWeight ? `${escapeHtml(latestWeight.weight)} kg` : "—"}</div><div class="progress-label">Peso più recente</div></div><span class="muted">·</span><div><div class="progress-number">${workouts.length}</div><div class="progress-label">Sessioni completate</div></div>${delta !== null ? `<span class="delta">${delta > 0 ? "+" : ""}${delta.toFixed(1)} kg dal primo rilevamento</span>` : ""}</div>
      </article>`;
  }

  function renderPrograms() {
    const program = PROGRAMS[activeProgramTab];
    const weekExercises = activeProgramTab === "A" ? PROGRAMS.A.weeks[selectedWeek] : null;
    const bSessions = PROGRAMS.B.sessions;
    return `<div class="toolbar"><div><h2>Scegli il tuo percorso</h2><p>I programmi restano separati. La selezione non modifica lo storico.</p></div><span class="tag">${activeProgramTab === "A" ? "PROGRAMMA SELEZIONATO" : "PROGRAMMA SELEZIONATO"} · ${activeProgramTab}</span></div>
      <div class="program-tabs"><button class="program-tab ${activeProgramTab === "A" ? "active" : ""}" data-program="A">A · Progressive Calisthenics</button><button class="program-tab ${activeProgramTab === "B" ? "active" : ""}" data-program="B">B · Iron Force Beginner</button></div>
      <article class="card"><div class="section-head"><div><h2>${escapeHtml(program.name)}</h2><p>${activeProgramTab === "A" ? "Progressione di 5 settimane · lunedì, mercoledì e venerdì." : "Tre giornate distinte · lunedì, mercoledì e venerdì."}</p></div><button class="button-primary" data-action="log-program">Registra sessione</button></div>
        ${activeProgramTab === "A" ? `<label class="field" style="max-width:230px"><span class="muted" style="font-size:11px">Settimana attuale</span><select id="weekSelect" class="filter-select">${[1, 2, 3, 4, 5].map(week => `<option value="${week}" ${selectedWeek === week ? "selected" : ""}>Settimana ${week}</option>`).join("")}</select></label>
          <div class="exercise-list">${weekExercises.map(([name, prescribed]) => `<div class="exercise-row"><span>${escapeHtml(name)}</span><span>${escapeHtml(prescribed)}</span></div>`).join("")}</div>
          <div class="week-grid">${[1, 2, 3, 4, 5].map(week => `<div class="week-card ${selectedWeek === week ? "selected" : ""}"><h3>Settimana ${week}</h3><span class="tag">${PROGRAMS.A.weeks[week].length} esercizi</span>${PROGRAMS.A.weeks[week].map(([name, prescribed]) => `<p>${escapeHtml(name)} · ${escapeHtml(prescribed)}</p>`).join("")}</div>`).join("")}</div>`
          : `<div class="grid">${bSessions.map((session, index) => `<article class="card" style="padding:15px;margin-top:8px"><div class="section-head"><div><span class="tag">${PROGRAMS.B.dayNames[index]}</span><h2 style="margin-top:9px">${escapeHtml(session.title)}</h2></div><button class="button-secondary" data-action="log-session" data-session="${index}">Registra</button></div><div class="exercise-list">${session.exercises.map(([name, prescribed]) => `<div class="exercise-row"><span>${escapeHtml(name)}</span><span>${escapeHtml(prescribed)}</span></div>`).join("")}</div></article>`).join("")}</div>`}
      </article>`;
  }

  function renderWorkouts({ workouts }) {
    const items = sortedNewest(workouts);
    return `<div class="toolbar"><div><h2>Diario allenamenti</h2><p>${workouts.length} session${workouts.length === 1 ? "e" : "i"} registrat${workouts.length === 1 ? "a" : "i"}.</p></div><button class="button-primary" data-action="new-workout">＋ Nuovo allenamento</button></div>
      ${items.length ? items.map(item => `<article class="card record-card"><div class="record-top"><div><h3>${escapeHtml(item.title || "Allenamento")}</h3><div class="record-meta">${escapeHtml(formatDate(item.date))} · ${escapeHtml(item.programName || "Sessione libera")} ${item.restSeconds ? `· Recupero ${escapeHtml(item.restSeconds)} sec` : ""}</div></div><span class="tag">${escapeHtml(item.difficulty || "Completato")}</span></div><div class="record-exercises">${workoutExerciseSummary(item)}</div>${item.notes ? `<p class="record-note">${escapeHtml(item.notes)}</p>` : ""}<div class="record-actions"><button class="button-secondary small-button" data-action="edit-workout" data-id="${escapeHtml(item.id)}">Modifica</button><button class="button-danger small-button" data-action="delete" data-store="workouts" data-id="${escapeHtml(item.id)}">Elimina</button></div></article>`).join("") : emptyState("↗", "Il tuo diario è pronto. Registra il primo allenamento.", '<button class="button-primary" data-action="new-workout">＋ Registra allenamento</button>')}`;
  }

  function renderWeight({ weights }) {
    const items = sortedNewest(weights);
    const initial = items.at(-1);
    const current = items[0];
    const change = initial && current ? Number(current.weight) - Number(initial.weight) : 0;
    return `<div class="toolbar"><div><h2>Andamento del peso</h2><p>Le tue pesate salvate sul dispositivo.</p></div><button class="button-primary" data-action="new-weight">＋ Registra peso</button></div>
      <div class="grid stats-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))"><article class="card metric-card"><div class="metric-label">Peso iniziale</div><div class="metric-value">${initial ? `${escapeHtml(initial.weight)} <small>kg</small>` : "—"}</div><div class="metric-sub">${initial ? escapeHtml(formatDate(initial.date)) : "Aggiungi una pesata"}</div></article><article class="card metric-card"><div class="metric-label">Peso attuale</div><div class="metric-value">${current ? `${escapeHtml(current.weight)} <small>kg</small>` : "—"}</div><div class="metric-sub">${items.length > 1 ? `${change > 0 ? "+" : ""}${change.toFixed(1)} kg dal primo rilevamento` : "Ancora nessun confronto"}</div></article></div>
      <article class="card" style="margin-bottom:14px"><div class="section-head"><div><h2>Grafico del peso</h2><p>Misurazioni in chilogrammi nel tempo.</p></div><span class="tag">${items.length} PESATE</span></div><div id="weightChart" class="chart-wrap"></div></article>
      <article class="card"><div class="section-head"><div><h2>Storico pesate</h2><p>Modifica data o valore in qualsiasi momento.</p></div></div>${items.length ? `<div style="overflow:auto"><table class="table"><thead><tr><th>Data</th><th>Peso</th><th>Note</th><th></th></tr></thead><tbody>${items.map(item => `<tr><td>${escapeHtml(formatDate(item.date))}</td><td><strong>${escapeHtml(item.weight)} kg</strong></td><td>${escapeHtml(item.notes || "—")}</td><td><div class="table-actions"><button class="button-secondary small-button" data-action="edit-weight" data-id="${escapeHtml(item.id)}">Modifica</button><button class="button-danger small-button" data-action="delete" data-store="weights" data-id="${escapeHtml(item.id)}">×</button></div></td></tr>`).join("")}</tbody></table></div>` : emptyState("◉", "Registra il peso per iniziare a vedere il tuo andamento.")}</article>`;
  }

  function renderShakes({ shakes }) {
    const items = sortedNewest(shakes);
    return `<div class="toolbar"><div><h2>Shaker post-workout</h2><p>Registra ingredienti e momento della tua ricarica.</p></div><button class="button-primary" data-action="new-shake">＋ Registra shaker</button></div>
      ${items.length ? items.map(item => `<article class="card record-card"><div class="record-top"><div><h3>${escapeHtml(formatDateTime(item.datetime))}</h3><div class="record-meta">${escapeHtml(item.milk)} ml latte <span class="accent">·</span> ${escapeHtml(item.whey)} g whey</div></div><button class="button-danger small-button" data-action="delete" data-store="shakes" data-id="${escapeHtml(item.id)}">Elimina</button></div>${item.notes ? `<p class="record-note">${escapeHtml(item.notes)}</p>` : ""}</article>`).join("") : emptyState("◒", "Nessuno shaker registrato. Aggiungine uno dopo il prossimo workout.", '<button class="button-primary" data-action="new-shake">＋ Registra shaker</button>')}`;
  }

  function renderProgress({ photos }) {
    const items = sortedNewest(photos);
    return `<div class="toolbar"><div><h2>Galleria dei progressi</h2><p>Foto conservate privatamente in IndexedDB su questo dispositivo.</p></div><button class="button-primary" data-action="new-photo">＋ Aggiungi foto</button></div>
      ${items.length > 1 ? `<article class="card" style="margin-bottom:14px"><div class="section-head"><div><h2>Confronta periodi</h2><p>Seleziona due scatti per osservarne i cambiamenti.</p></div><button class="button-secondary" data-action="compare">Confronta foto</button></div></article>` : ""}
      ${items.length ? `<div class="photo-grid">${items.map(item => `<article class="card photo-card"><img class="photo-thumb" loading="lazy" src="${escapeHtml(item.dataUrl || "")}" alt="Foto progressi del ${escapeHtml(formatDate(item.datetime))}"><div class="photo-info"><div class="photo-actions"><strong>${escapeHtml(formatDate(item.datetime))}</strong><button class="button-danger small-button" data-action="delete" data-store="photos" data-id="${escapeHtml(item.id)}">Elimina</button></div>${item.notes ? `<p>${escapeHtml(item.notes)}</p>` : ""}</div></article>`).join("")}</div>` : emptyState("▧", "Il tuo percorso è personale. Scatta o carica la prima foto.", '<button class="button-primary" data-action="new-photo">＋ Aggiungi foto</button>')}`;
  }

  function renderCalendar({ workouts, weights, shakes, photos }) {
    const year = calendarCursor.getFullYear();
    const month = calendarCursor.getMonth();
    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(year, month, 1 - offset);
    const loggedDays = new Set(workouts.map(item => dateValue(item.date)));
    const eventTypes = new Map();
    const addEvent = (date, type) => {
      const day = dateValue(date);
      if (!eventTypes.has(day)) eventTypes.set(day, new Set());
      eventTypes.get(day).add(type);
    };
    workouts.forEach(item => addEvent(item.date, "workout"));
    weights.forEach(item => addEvent(item.date, "weight"));
    shakes.forEach(item => addEvent(item.datetime, "shake"));
    photos.forEach(item => addEvent(item.datetime, "photo"));
    const cells = Array.from({ length: 42 }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      const key = dateKey(day);
      const types = eventTypes.get(key) || new Set();
      const scheduled = [1, 3, 5].includes(day.getDay());
      return `<button class="calendar-day ${day.getMonth() !== month ? "outside" : ""} ${key === todayLocal() ? "today" : ""}" data-calendar-date="${key}" aria-label="${escapeHtml(formatDate(key, { day: "numeric", month: "long", year: "numeric" }))}"><span class="day-number">${day.getDate()}</span><div class="day-dots">${scheduled ? '<i class="day-dot" title="Giorno previsto"></i>' : ""}${types.has("workout") ? '<i class="day-dot" title="Allenamento completato"></i>' : ""}${types.has("weight") ? '<i class="day-dot weight" title="Pesata"></i>' : ""}${types.has("shake") ? '<i class="day-dot shake" title="Shaker"></i>' : ""}${types.has("photo") ? '<i class="day-dot photo" title="Foto"></i>' : ""}</div></button>`;
    }).join("");
    return `<article class="card"><div class="calendar-head"><button class="button-secondary" data-action="month-prev" aria-label="Mese precedente">←</button><h2>${escapeHtml(new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric" }).format(calendarCursor))}</h2><button class="button-secondary" data-action="month-next" aria-label="Mese successivo">→</button></div><div class="calendar-grid">${["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"].map(day => `<div class="calendar-weekday">${day}</div>`).join("")}${cells}</div><div class="calendar-legend"><span><i class="legend-dot" style="background:var(--orange)"></i>Allenamento previsto/completato</span><span><i class="legend-dot" style="background:#62baff"></i>Peso</span><span><i class="legend-dot" style="background:#b18cff"></i>Shaker</span><span><i class="legend-dot" style="background:#79d6a3"></i>Foto</span></div></article><article class="card" style="margin-top:14px"><div class="section-head"><div><h2 id="calendarDetailTitle">Attività del giorno</h2><p id="calendarDetailSubtitle">Seleziona un giorno per vedere le registrazioni.</p></div></div><div id="calendarDetails">${emptyState("▦", "Seleziona un giorno sul calendario.")}</div></article>`;
  }

  function renderCalendarDetails(data, selectedDate) {
    const chosen = selectedDate || todayLocal();
    const events = [
      ...data.workouts.filter(item => item.date === chosen).map(item => ({ icon: "↗", title: item.title || "Allenamento", page: "workouts" })),
      ...data.weights.filter(item => item.date === chosen).map(item => ({ icon: "◉", title: `Peso · ${item.weight} kg`, page: "weight" })),
      ...data.shakes.filter(item => dateValue(item.datetime) === chosen).map(item => ({ icon: "◒", title: `Shaker · ${item.milk} ml latte, ${item.whey} g whey`, page: "shakes" })),
      ...data.photos.filter(item => dateValue(item.datetime) === chosen).map(item => ({ icon: "▧", title: "Foto progressi", page: "progress" }))
    ];
    const detail = $("#calendarDetails");
    if (!detail) return;
    $("#calendarDetailTitle").textContent = `Attività · ${formatDate(chosen, { day: "numeric", month: "long" })}`;
    $("#calendarDetailSubtitle").textContent = `${events.length} ${events.length === 1 ? "registrazione" : "registrazioni"}`;
    detail.innerHTML = events.length ? `<div class="activity-list">${events.map(event => `<div class="activity-row"><div class="activity-icon">${event.icon}</div><div class="activity-copy"><strong>${escapeHtml(event.title)}</strong><small>${escapeHtml(formatDate(chosen))}</small></div><button class="text-button" data-page="${event.page}">Apri</button></div>`).join("")}</div>` : emptyState("▦", "Nessuna registrazione in questo giorno.");
  }

  function renderStats({ workouts, weights, shakes, photos }) {
    const today = new Date();
    const monthStart = dateKey(new Date(today.getFullYear(), today.getMonth(), 1));
    const monthWorkouts = workouts.filter(item => item.date >= monthStart).length;
    const monthName = new Intl.DateTimeFormat("it-IT", { month: "long" }).format(today);
    const firstWeight = [...weights].sort((a, b) => a.date.localeCompare(b.date))[0];
    const latestWeight = [...weights].sort((a, b) => b.date.localeCompare(a.date))[0];
    const dates = new Set(workouts.map(item => item.date));
    const last30 = [...dates].filter(date => date >= new Date(today.getTime() - 30 * 86400000).toISOString().slice(0, 10)).length;
    const timeline = [
      ...workouts.map(item => ({ date: item.date, title: item.title || "Allenamento completato", icon: "↗" })),
      ...weights.map(item => ({ date: item.date, title: `Peso registrato · ${item.weight} kg`, icon: "◉" })),
      ...shakes.map(item => ({ date: item.datetime, title: `Shaker · ${item.milk} ml latte, ${item.whey} g whey`, icon: "◒" })),
      ...photos.map(item => ({ date: item.datetime, title: "Foto progressi", icon: "▧" }))
    ].sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 10);
    return `<div class="toolbar"><div><h2>Statistiche e progressi</h2><p>Una panoramica aggiornata dai tuoi dati.</p></div></div>
      <div class="grid stat-grid">
        <article class="card metric-card"><div class="metric-label">Allenamenti totali</div><div class="metric-value">${workouts.length}</div><div class="metric-sub">Dal tuo primo allenamento</div></article>
        <article class="card metric-card"><div class="metric-label">Allenamenti a ${escapeHtml(monthName)}</div><div class="metric-value">${monthWorkouts}</div><div class="metric-sub">Completati questo mese</div></article>
        <article class="card metric-card"><div class="metric-label">Frequenza (30 giorni)</div><div class="metric-value">${last30}<small style="font-size:13px"> giorni</small></div><div class="metric-sub">Giorni con allenamento</div></article>
        <article class="card metric-card"><div class="metric-label">Peso iniziale</div><div class="metric-value">${firstWeight ? `${escapeHtml(firstWeight.weight)} <small>kg</small>` : "—"}</div><div class="metric-sub">${firstWeight ? escapeHtml(formatDate(firstWeight.date)) : "Nessun dato"}</div></article>
        <article class="card metric-card"><div class="metric-label">Peso attuale</div><div class="metric-value">${latestWeight ? `${escapeHtml(latestWeight.weight)} <small>kg</small>` : "—"}</div><div class="metric-sub">${latestWeight ? escapeHtml(formatDate(latestWeight.date)) : "Nessun dato"}</div></article>
        <article class="card metric-card"><div class="metric-label">Altre registrazioni</div><div class="metric-value">${shakes.length + photos.length}</div><div class="metric-sub">${shakes.length} shaker · ${photos.length} foto</div></article>
      </div>
      <article class="card" style="margin:16px 0"><div class="section-head"><div><h2>Andamento del peso</h2><p>Storico delle pesate registrate.</p></div></div><div id="statsChart" class="chart-wrap"></div></article>
      <article class="card"><div class="section-head"><div><h2>Storico attività</h2><p>Le tue registrazioni più recenti.</p></div></div>${timeline.length ? `<div class="activity-list">${timeline.map(item => `<div class="activity-row"><div class="activity-icon">${item.icon}</div><div class="activity-copy"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(formatDate(item.date))}</small></div></div>`).join("")}</div>` : emptyState("▥", "Le tue statistiche appariranno qui quando inizierai a registrare.")}</article>`;
  }

  function renderSettings() {
    return `<div class="toolbar"><div><h2>I tuoi dati, sotto il tuo controllo</h2><p>Esporta una copia di sicurezza o ripristina i dati da un file JSON.</p></div></div>
      <div class="grid settings-grid">
        <article class="card"><div class="section-head"><div><h2>Profilo personale</h2><p>${escapeHtml(profile.firstName)} ${escapeHtml(profile.lastName)}</p></div><span class="tag">ATLETA</span></div><p class="muted" style="font-size:12px;line-height:1.6">Altezza ${escapeHtml(profile.height)} cm · Peso iniziale ${escapeHtml(profile.startingWeight)} kg</p><button class="button-secondary" data-action="edit-profile">Modifica profilo</button></article>
        <article class="card"><div class="section-head"><div><h2>Esporta backup</h2><p>Include registrazioni, note e foto.</p></div><span class="tag">JSON</span></div><p class="muted" style="font-size:12px;line-height:1.6">Scarica una copia completa dei tuoi dati. Le foto sono incluse nel file: conservalo in un luogo privato e sicuro.</p><button class="button-primary" data-action="export">Scarica backup</button></article>
        <article class="card"><div class="section-head"><div><h2>Importa backup</h2><p>Ripristina una copia precedente.</p></div><span class="tag">RIPRISTINO</span></div><p class="muted" style="font-size:12px;line-height:1.6">L'importazione sostituisce i dati presenti sul dispositivo. Prima verrà chiesta conferma.</p><button class="button-secondary" data-action="import">Scegli file JSON</button><input id="backupFile" class="file-input" type="file" accept=".json,application/json"></article>
        <article class="card span-2"><div class="section-head"><div><h2>Programma attivo</h2><p>Seleziona la scheda per dashboard e registrazioni rapide. Entrambi gli storici restano sempre disponibili.</p></div></div><div class="program-tabs"><button class="program-tab ${activeProgramTab === "A" ? "active" : ""}" data-program="A">A · Progressive Calisthenics</button><button class="program-tab ${activeProgramTab === "B" ? "active" : ""}" data-program="B">B · Iron Force Beginner</button></div></article>
        <article class="card span-2"><div class="notice">I tuoi dati restano nel database IndexedDB di questo browser e non vengono inviati a server. Cancella i dati del browser o disinstalla il browser solo dopo aver esportato un backup. Per installare su iPhone, apri il sito in Safari e scegli <strong>Condividi → Aggiungi alla schermata Home</strong>.</div></article>
      </div>`;
  }

  function renderLineChart(containerId, weights) {
    const container = $(`#${containerId}`);
    if (!container) return;
    const points = [...weights].sort((a, b) => a.date.localeCompare(b.date));
    if (!points.length) {
      container.innerHTML = emptyState("◉", "Aggiungi almeno una pesata per visualizzare il grafico.");
      return;
    }
    const width = 720, height = 220, left = 44, right = 18, top = 18, bottom = 38;
    const values = points.map(item => Number(item.weight));
    const min = Math.min(...values), max = Math.max(...values);
    const padding = max === min ? Math.max(1, max * .02) : (max - min) * .15;
    const low = min - padding, high = max + padding;
    const x = index => points.length === 1 ? (width - left - right) / 2 + left : left + index * (width - left - right) / (points.length - 1);
    const y = value => top + (high - value) * (height - top - bottom) / (high - low);
    const line = points.map((point, index) => `${index ? "L" : "M"}${x(index)},${y(Number(point.weight))}`).join(" ");
    const guideValues = [low, (low + high) / 2, high];
    container.innerHTML = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Grafico dell'andamento del peso">${guideValues.map(value => `<line class="chart-grid" x1="${left}" y1="${y(value)}" x2="${width - right}" y2="${y(value)}"></line><text class="chart-label" x="0" y="${y(value) + 3}">${value.toFixed(1)}</text>`).join("")}<path class="chart-line" d="${line}"></path>${points.map((point, index) => `<circle class="chart-dot" cx="${x(index)}" cy="${y(Number(point.weight))}" r="5"><title>${escapeHtml(formatDate(point.date))}: ${escapeHtml(point.weight)} kg</title></circle>`).join("")}<text class="chart-label" x="${left}" y="${height - 7}">${escapeHtml(formatDate(points[0].date, { month: "short", year: "2-digit" }))}</text><text class="chart-label" text-anchor="end" x="${width - right}" y="${height - 7}">${escapeHtml(formatDate(points.at(-1).date, { month: "short", year: "2-digit" }))}</text></svg>`;
  }
  const renderWeightChart = weights => renderLineChart("weightChart", weights);
  const renderStatsChart = weights => renderLineChart("statsChart", weights);

  function exerciseRows(exercises = []) {
    const entries = exercises.length ? exercises : [{ name: "", prescribed: "", completed: "" }];
    return entries.map(item => `<div class="exercise-entry"><div><label class="field" style="margin:0"><span class="hidden">Esercizio</span><input name="exerciseName" aria-label="Nome esercizio" placeholder="Esercizio" value="${escapeHtml(item.name)}" required></label></div><div><label class="field" style="margin:0"><span class="hidden">Previsto</span><input name="exercisePrescribed" aria-label="Previsto" placeholder="Previsto" value="${escapeHtml(item.prescribed || "")}"></label></div><div><label class="field" style="margin:0"><span class="hidden">Eseguito</span><input name="exerciseCompleted" aria-label="Eseguito" placeholder="Eseguito" value="${escapeHtml(item.completed || "")}"></label></div><button type="button" class="remove-exercise" aria-label="Rimuovi esercizio">×</button></div>`).join("");
  }

  function openModal(title, body, onSubmit, submitLabel = "Salva") {
    const root = $("#modalRoot");
    root.innerHTML = `<div class="modal-backdrop" data-modal-backdrop><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div class="modal-head"><h2 id="modalTitle">${escapeHtml(title)}</h2><button type="button" class="modal-close" data-modal-close aria-label="Chiudi">×</button></div><form id="modalForm" novalidate>${body}<div class="form-error" id="formError"></div><div class="modal-actions"><button type="button" class="button-secondary" data-modal-close>Annulla</button><button type="submit" class="button-primary">${escapeHtml(submitLabel)}</button></div></form></section></div>`;
    const form = $("#modalForm");
    form.addEventListener("submit", async event => {
      event.preventDefault();
      $("#formError").textContent = "";
      try {
        await onSubmit(new FormData(form), form);
        root.innerHTML = "";
        await render();
      } catch (error) {
        $("#formError").textContent = error.message || "Controlla i dati inseriti.";
      }
    });
    form.querySelectorAll("[data-modal-close]").forEach(button => button.addEventListener("click", closeModal));
    $(".modal-backdrop", root).addEventListener("click", event => {
      if (event.target === event.currentTarget) closeModal();
    });
    form.querySelector("input,select,textarea,button")?.focus();
  }
  function closeModal() { $("#modalRoot").innerHTML = ""; }
  const field = (label, name, type, value = "", options = {}) => `<div class="field ${options.span ? "span-2" : ""}"><label for="${name}">${escapeHtml(label)}</label><input id="${name}" name="${name}" type="${type}" value="${escapeHtml(value)}" ${options.required ? "required" : ""} ${options.min !== undefined ? `min="${options.min}"` : ""} ${options.max !== undefined ? `max="${options.max}"` : ""} ${options.step ? `step="${options.step}"` : ""} ${options.accept ? `accept="${options.accept}"` : ""} ${options.capture ? `capture="${options.capture}"` : ""}></div>`;
  const textArea = (label, name, value = "", span = true) => `<div class="field ${span ? "span-2" : ""}"><label for="${name}">${escapeHtml(label)}</label><textarea id="${name}" name="${name}" placeholder="Aggiungi dettagli...">${escapeHtml(value)}</textarea></div>`;

  async function openWorkoutModal(existing = null, defaults = {}) {
    const data = await getData();
    const active = activeProgramTab;
    const programName = defaults.programName || existing?.programName || PROGRAMS[active].name;
    const suggestedTitle = defaults.title || existing?.title || (active === "B"
      ? PROGRAMS.B.sessions[defaults.session ?? 0]?.title || "Allenamento Iron Force"
      : `Progressive Calisthenics · Settimana ${selectedWeek}`);
    let exercises = existing?.exercises || defaults.exercises || [];
    if (!exercises.length && defaults.useProgram !== false) {
      exercises = active === "A"
        ? PROGRAMS.A.weeks[selectedWeek].map(([name, prescribed]) => ({ name, prescribed, completed: "" }))
        : PROGRAMS.B.sessions[defaults.session ?? 0].exercises.map(([name, prescribed]) => ({ name, prescribed, completed: "" }));
    }
    const body = `<div class="form-grid">${field("Titolo sessione", "title", "text", suggestedTitle, { required: true, span: true })}<div class="field"><label for="workoutDate">Data</label><input id="workoutDate" name="date" type="date" value="${escapeHtml(existing?.date || defaults.date || todayLocal())}" required></div><div class="field"><label for="programName">Programma</label><select id="programName" name="programName"><option value="${escapeHtml(PROGRAMS.A.name)}" ${programName === PROGRAMS.A.name ? "selected" : ""}>A · Progressive Calisthenics</option><option value="${escapeHtml(PROGRAMS.B.name)}" ${programName === PROGRAMS.B.name ? "selected" : ""}>B · Iron Force Beginner</option><option value="Sessione libera" ${programName === "Sessione libera" ? "selected" : ""}>Sessione libera</option></select></div>
      <div class="field span-2"><label>Esercizi · prescritto / completato</label><div id="exerciseRows">${exerciseRows(exercises)}</div><button type="button" class="button-secondary small-button" id="addExercise">＋ Aggiungi esercizio</button></div>
      <div class="field"><label for="difficulty">Difficoltà / sensazioni</label><select id="difficulty" name="difficulty"><option value="">Seleziona</option>${["Facile", "Moderata", "Impegnativa", "Molto impegnativa"].map(value => `<option ${existing?.difficulty === value ? "selected" : ""}>${value}</option>`).join("")}</select></div>
      <div class="field"><label for="restSeconds">Recupero medio (secondi)</label><input id="restSeconds" name="restSeconds" type="number" min="0" max="3600" value="${escapeHtml(existing?.restSeconds || "")}" placeholder="es. 90"></div>
      ${textArea("Note personali", "notes", existing?.notes || "")}</div>`;
    openModal(existing ? "Modifica allenamento" : "Registra allenamento", body, async (formData, form) => {
      const names = formData.getAll("exerciseName");
      const prescribed = formData.getAll("exercisePrescribed");
      const completed = formData.getAll("exerciseCompleted");
      const recordedExercises = names.map((name, index) => ({
        name: String(name).trim(), prescribed: String(prescribed[index] || "").trim(),
        completed: String(completed[index] || "").trim()
      })).filter(exercise => exercise.name);
      if (!recordedExercises.length) throw new Error("Inserisci almeno un esercizio.");
      if (!formData.get("date")) throw new Error("Seleziona la data dell'allenamento.");
      const record = {
        ...(existing || {}), id: existing?.id || uid(), date: String(formData.get("date")),
        title: String(formData.get("title")).trim(), programName: String(formData.get("programName")),
        exercises: recordedExercises, difficulty: String(formData.get("difficulty") || ""),
        restSeconds: String(formData.get("restSeconds") || ""), notes: String(formData.get("notes") || "").trim(),
        updatedAt: new Date().toISOString()
      };
      if (!record.title) throw new Error("Inserisci il titolo dell'allenamento.");
      await put("workouts", record);
      toast(existing ? "Allenamento aggiornato." : "Allenamento registrato.");
    });
    $("#addExercise").addEventListener("click", () => $("#exerciseRows").insertAdjacentHTML("beforeend", exerciseRows()));
    $("#exerciseRows").addEventListener("click", event => {
      const button = event.target.closest(".remove-exercise");
      if (button && $$(".exercise-entry", $("#exerciseRows")).length > 1) button.closest(".exercise-entry").remove();
    });
  }

  async function openWeightModal(existing = null) {
    openModal(existing ? "Modifica pesata" : "Registra peso", `<div class="form-grid">${field("Peso corporeo (kg)", "weight", "number", existing?.weight || "", { required: true, min: 20, max: 400, step: "0.1" })}<div class="field"><label for="weightDate">Data della pesata</label><input id="weightDate" name="date" type="date" value="${escapeHtml(existing?.date || todayLocal())}" required></div>${textArea("Note (facoltative)", "notes", existing?.notes || "")}</div>`, async form => {
      const weight = Number(form.get("weight"));
      if (!Number.isFinite(weight) || weight < 20 || weight > 400) throw new Error("Inserisci un peso valido tra 20 e 400 kg.");
      const date = String(form.get("date"));
      if (!date) throw new Error("Seleziona la data della pesata.");
      await put("weights", { ...(existing || {}), id: existing?.id || uid(), date, weight: weight.toFixed(1), notes: String(form.get("notes") || "").trim(), updatedAt: new Date().toISOString() });
      toast(existing ? "Pesata aggiornata." : "Peso registrato.");
    });
  }

  async function openShakeModal() {
    openModal("Registra shaker", `<div class="form-grid">${field("Latte (ml)", "milk", "number", "", { required: true, min: 0, max: 5000, step: "1" })}${field("Whey protein (g)", "whey", "number", "", { required: true, min: 0, max: 500, step: "0.1" })}<div class="field span-2"><label for="shakeDate">Data e ora</label><input id="shakeDate" name="datetime" type="datetime-local" value="${escapeHtml(nowLocal())}" required></div>${textArea("Note (facoltative)", "notes")}</div>`, async form => {
      const milk = Number(form.get("milk")), whey = Number(form.get("whey"));
      if (!Number.isFinite(milk) || milk < 0 || milk > 5000) throw new Error("Inserisci una quantità di latte valida.");
      if (!Number.isFinite(whey) || whey < 0 || whey > 500) throw new Error("Inserisci una quantità di whey valida.");
      const datetime = String(form.get("datetime"));
      if (!datetime || Number.isNaN(new Date(datetime).getTime())) throw new Error("Inserisci una data e ora valide.");
      await put("shakes", { id: uid(), datetime, milk, whey: whey.toFixed(1), notes: String(form.get("notes") || "").trim() });
      toast("Shaker registrato.");
    });
  }

  async function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("Impossibile leggere la foto selezionata."));
      reader.readAsDataURL(file);
    });
  }
  async function openPhotoModal() {
    openModal("Aggiungi foto progressi", `<div class="form-grid"><div class="field span-2"><label for="photoFile">Scatta o scegli una foto</label><input id="photoFile" name="photo" type="file" accept="image/*" capture="environment" required></div><div class="field span-2"><label for="photoDate">Data e ora dello scatto</label><input id="photoDate" name="datetime" type="datetime-local" value="${escapeHtml(nowLocal())}" required></div>${textArea("Note (facoltative)", "notes")}</div><p class="muted" style="font-size:10px">Le immagini rimangono nel database locale di questo browser.</p>`, async form => {
      const file = form.get("photo");
      if (!(file instanceof File) || !file.size) throw new Error("Seleziona o scatta una foto.");
      if (!file.type.startsWith("image/")) throw new Error("Il file deve essere un'immagine.");
      if (file.size > 15 * 1024 * 1024) throw new Error("La foto è troppo grande. Scegline una sotto i 15 MB.");
      const datetime = String(form.get("datetime"));
      if (!datetime || Number.isNaN(new Date(datetime).getTime())) throw new Error("Inserisci data e ora valide.");
      const dataUrl = await fileToDataUrl(file);
      await put("photos", { id: uid(), datetime, name: file.name, type: file.type, dataUrl, notes: String(form.get("notes") || "").trim() });
      toast("Foto aggiunta alla galleria.");
    });
  }

  async function openCompareModal() {
    const items = sortedNewest(await getAll("photos"));
    if (items.length < 2) { toast("Aggiungi almeno due foto per confrontarle.", true); return; }
    const options = items.map(item => `<option value="${escapeHtml(item.id)}">${escapeHtml(formatDate(item.datetime))}${item.notes ? ` · ${escapeHtml(item.notes.slice(0, 35))}` : ""}</option>`).join("");
    openModal("Confronta i progressi", `<div class="photo-compare"><div class="field"><label for="compareLeft">Foto precedente</label><select id="compareLeft">${options}</select><div class="compare-slot" id="compareLeftImage"></div></div><div class="field"><label for="compareRight">Foto successiva</label><select id="compareRight">${options}</select><div class="compare-slot" id="compareRightImage"></div></div></div>`, async () => {});
    const left = $("#compareLeft"), right = $("#compareRight");
    if (items.length > 1) right.selectedIndex = Math.min(1, items.length - 1);
    const update = () => {
      for (const [select, target] of [[left, $("#compareLeftImage")], [right, $("#compareRightImage")]]) {
        const image = items.find(item => item.id === select.value);
        target.innerHTML = image ? `<img src="${escapeHtml(image.dataUrl)}" alt="Foto del ${escapeHtml(formatDate(image.datetime))}">` : "";
      }
    };
    left.addEventListener("change", update);
    right.addEventListener("change", update);
    update();
    $(".modal-actions .button-primary").textContent = "Fatto";
  }

  async function confirmDelete(store, id) {
    const label = { workouts: "allenamento", weights: "pesata", shakes: "shaker", photos: "foto" }[store] || "registrazione";
    if (!confirm(`Eliminare questa ${label}? L'operazione non può essere annullata.`)) return;
    await remove(store, id);
    toast(`${label[0].toUpperCase()}${label.slice(1)} eliminat${label === "foto" ? "a" : "o"}.`);
    await render();
  }

  async function exportBackup() {
    const data = await getData();
    const settings = await getAll("settings");
    const backup = { format: "luigi-diario-personale-backup", version: 1, exportedAt: new Date().toISOString(), data: { ...data, settings } };
    const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `luigi-diario-personale-backup-${todayLocal()}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Backup esportato.");
  }

  async function importBackup(file) {
    if (!file) return;
    let backup;
    try {
      backup = JSON.parse(await file.text());
    } catch {
      throw new Error("Il file non contiene JSON valido.");
    }
    if (!["luigi-diario-personale-backup", "iron-journal-backup"].includes(backup?.format) || backup?.version !== 1 || !backup.data) {
      throw new Error("Il file non è un backup LUIGI compatibile.");
    }
    const data = backup.data;
    for (const name of ["workouts", "weights", "shakes", "photos", "settings"]) {
      if (!Array.isArray(data[name])) throw new Error(`Il backup è incompleto: manca ${name}.`);
      if (data[name].some(record => !record || typeof record.id !== "string")) throw new Error(`Il backup contiene record non validi (${name}).`);
    }
    if (data.photos.some(photo => typeof photo.dataUrl !== "string" || !photo.dataUrl.startsWith("data:image/"))) {
      throw new Error("Il backup contiene una foto non valida.");
    }
    if (!confirm("Il ripristino sostituirà tutte le registrazioni presenti su questo dispositivo. Vuoi continuare?")) return;
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAMES, "readwrite");
      STORE_NAMES.forEach(name => {
        const store = transaction.objectStore(name);
        store.clear();
        data[name].forEach(record => store.put(record));
      });
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error("Ripristino del backup non riuscito."));
      transaction.onabort = () => reject(transaction.error || new Error("Ripristino del backup annullato."));
    });
    const setting = await getSetting("activeProgram");
    activeProgramTab = setting?.value === "B" ? "B" : "A";
    toast("Backup ripristinato.");
    await render();
  }

  function getProgramExercises(program, sessionIndex = 0) {
    if (program === "B") {
      const session = PROGRAMS.B.sessions[sessionIndex];
      return session.exercises.map(([name, prescribed]) => ({ name, prescribed, completed: "" }));
    }
    return PROGRAMS.A.weeks[selectedWeek].map(([name, prescribed]) => ({ name, prescribed, completed: "" }));
  }

  document.addEventListener("submit", async event => {
    if (event.target.id !== "profileSetupForm") return;
    event.preventDefault();
    const errorNode = $("#profileError");
    errorNode.textContent = "";
    try {
      await saveProfile(new FormData(event.target));
      document.body.classList.remove("onboarding");
      activePage = "dashboard";
      $("#pageTitle").textContent = PAGE_TITLES.dashboard;
      await render();
      toast("Profilo salvato. Benvenuto nel tuo diario.");
    } catch (error) {
      errorNode.textContent = error.message || "Impossibile salvare il profilo.";
    }
  });

  document.addEventListener("click", async event => {
    const calendarDay = event.target.closest("[data-calendar-date]");
    if (calendarDay) {
      try {
        const data = await getData();
        renderCalendarDetails(data, calendarDay.dataset.calendarDate);
        $$(".calendar-day").forEach(day => day.classList.toggle("selected", day === calendarDay));
      } catch (error) {
        showError(error);
      }
      return;
    }
    const pageButton = event.target.closest("[data-page]");
    if (pageButton) {
      $("#mobileMoreMenu")?.classList.add("hidden");
      $('[data-action="mobile-more"]')?.setAttribute("aria-expanded", "false");
      setPage(pageButton.dataset.page);
      return;
    }
    const programButton = event.target.closest("[data-program]");
    if (programButton) {
      activeProgramTab = programButton.dataset.program === "B" ? "B" : "A";
      await put("settings", { id: "activeProgram", value: activeProgramTab });
      render();
      return;
    }
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    try {
      const { action, id, store } = actionButton.dataset;
      if (action === "mobile-more") {
        const menu = $("#mobileMoreMenu");
        const open = menu.classList.toggle("hidden") === false;
        actionButton.setAttribute("aria-expanded", String(open));
        return;
      }
      if (action === "new-workout") await openWorkoutModal(null, { useProgram: false, programName: "Sessione libera", title: "Allenamento" });
      if (action === "log-next" || action === "log-program") {
        const sessionIndex = actionButton.dataset.session ? Number(actionButton.dataset.session) : 0;
        const title = activeProgramTab === "B" ? PROGRAMS.B.sessions[sessionIndex].title : `Progressive Calisthenics · Settimana ${selectedWeek}`;
        await openWorkoutModal(null, { title, session: sessionIndex, programName: PROGRAMS[activeProgramTab].name, exercises: getProgramExercises(activeProgramTab, sessionIndex) });
      }
      if (action === "log-session") {
        const session = Number(actionButton.dataset.session);
        await openWorkoutModal(null, { title: PROGRAMS.B.sessions[session].title, session, programName: PROGRAMS.B.name, exercises: getProgramExercises("B", session) });
      }
      if (action === "edit-workout") await openWorkoutModal(await getById("workouts", id));
      if (action === "new-weight") await openWeightModal();
      if (action === "edit-weight") await openWeightModal(await getById("weights", id));
      if (action === "new-shake") await openShakeModal();
      if (action === "new-photo") await openPhotoModal();
      if (action === "compare") await openCompareModal();
      if (action === "edit-profile") openProfileModal();
      if (action === "delete") await confirmDelete(store, id);
      if (action === "export") await exportBackup();
      if (action === "import") $("#backupFile").click();
      if (action === "month-prev") { calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1); render(); }
      if (action === "month-next") { calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1); render(); }
    } catch (error) {
      showError(error);
    }
  });

  document.addEventListener("change", event => {
    if (event.target.id === "weekSelect") {
      selectedWeek = Math.min(5, Math.max(1, Number(event.target.value) || 1));
      render();
    }
    if (event.target.matches("[data-calendar-date]")) {
      getData().then(data => renderCalendarDetails(data, event.target.dataset.calendarDate)).catch(showError);
    }
    if (event.target.id === "backupFile" && event.target.files?.[0]) {
      importBackup(event.target.files[0]).catch(showError).finally(() => { event.target.value = ""; });
    }
  });

  document.addEventListener("click", event => {
    if (event.target.closest("[data-modal-close]")) closeModal();
  });

  window.addEventListener("keydown", event => {
    if (event.key === "Escape") closeModal();
  });
  window.addEventListener("hashchange", () => {
    const page = location.hash.slice(1);
    if (PAGE_TITLES[page] && page !== activePage) setPage(page);
  });

  async function init() {
    try {
      db = await openDatabase();
      const setting = await getSetting("activeProgram");
      activeProgramTab = setting?.value === "B" ? "B" : "A";
      const hashPage = location.hash.slice(1);
      if (PAGE_TITLES[hashPage]) activePage = hashPage;
      setPage(activePage);
      updateClock();
      setInterval(updateClock, 60_000);
      if ("serviceWorker" in navigator && location.protocol !== "file:") {
        navigator.serviceWorker.register("./sw.js").catch(error => console.warn("Service worker non disponibile:", error));
      }
    } catch (error) {
      $("#app").innerHTML = `<div class="card"><h2>Archivio non disponibile</h2><p class="muted">${escapeHtml(error.message || "Impossibile aprire il database locale.")}</p><p class="muted">Apri l'app da un sito HTTPS aggiornato in Safari o in un browser compatibile.</p></div>`;
      showError(error);
    }
  }
  init();
})();
