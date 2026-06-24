const app = document.querySelector("#app");
const homeButton = document.querySelector("#homeButton");
const themeButton = document.querySelector("#themeButton");

const state = {
  activePaperId: null,
  question: 1,
  timerHandle: null,
  pageIndex: 0,
};

const STORAGE_PREFIX = "muet-reading-v1";
const TIMER_SECONDS = 75 * 60;

function storageKey(paperId) {
  return `${STORAGE_PREFIX}:${paperId}`;
}

function loadAttempt(paperId) {
  const fallback = {
    answers: {},
    remaining: TIMER_SECONDS,
    running: false,
    updatedAt: Date.now(),
  };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(paperId)));
    if (!saved) return fallback;
    if (saved.running && saved.updatedAt) {
      const elapsed = Math.floor((Date.now() - saved.updatedAt) / 1000);
      if (elapsed > 0) {
        saved.remaining = Math.max(0, saved.remaining - elapsed);
        saved.updatedAt += elapsed * 1000;
        if (saved.remaining === 0) saved.running = false;
        localStorage.setItem(storageKey(paperId), JSON.stringify(saved));
      }
    }
    return { ...fallback, ...saved };
  } catch {
    return fallback;
  }
}

function saveAttempt(paperId, attempt) {
  attempt.updatedAt = Date.now();
  localStorage.setItem(storageKey(paperId), JSON.stringify(attempt));
}

function getPaper(paperId) {
  return window.MUET_PAPERS.find((paper) => paper.id === paperId);
}

function getSection(paper, question) {
  return paper.sections.find(
    (section) => question >= section.from && question <= section.to,
  );
}

function optionLetters(question) {
  if (question <= 20) return ["A", "B", "C"];
  if (question <= 26) return ["A", "B", "C", "D", "E", "F", "G"];
  return ["A", "B", "C", "D"];
}

function pagePath(paperId, page) {
  return `assets/papers/${paperId}/page-${String(page).padStart(2, "0")}.jpg`;
}

function answeredCount(attempt) {
  return Object.keys(attempt.answers).length;
}

function correctCount(paperId, attempt) {
  return Object.entries(attempt.answers).filter(
    ([question, answer]) =>
      window.MUET_ANSWERS[paperId][Number(question) - 1] === answer,
  ).length;
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function stopTimer() {
  if (state.timerHandle) {
    clearInterval(state.timerHandle);
    state.timerHandle = null;
  }
}

function startTimerLoop(paperId) {
  stopTimer();
  state.timerHandle = setInterval(() => {
    const attempt = loadAttempt(paperId);
    if (!attempt.running || attempt.remaining <= 0) {
      stopTimer();
      if (attempt.remaining <= 0) {
        attempt.running = false;
        saveAttempt(paperId, attempt);
        renderQuiz(paperId);
      }
      return;
    }
    const timer = document.querySelector("#timerValue");
    if (timer) timer.textContent = formatTime(attempt.remaining);
  }, 500);
}

function setRoute(route) {
  window.location.hash = route;
}

function route() {
  const match = window.location.hash.match(/^#paper\/([^/]+)\/q\/(\d+)$/);
  if (match) {
    const paper = getPaper(match[1]);
    if (paper) {
      const isOpeningPaper = state.activePaperId !== paper.id;
      if (isOpeningPaper) {
        const attempt = loadAttempt(paper.id);
        if (attempt.remaining > 0 && !attempt.running) {
          attempt.running = true;
          saveAttempt(paper.id, attempt);
        }
      }
      state.activePaperId = paper.id;
      state.question = Math.min(40, Math.max(1, Number(match[2])));
      state.pageIndex = 0;
      renderQuiz(paper.id);
      return;
    }
  }
  state.activePaperId = null;
  stopTimer();
  renderHome();
}

function renderHome() {
  document.title = "MUET Reading Practice Vault";
  app.innerHTML = `
    <section class="hero">
      <div>
        <p class="eyebrow">8 complete papers · 320 questions</p>
        <h1>Your MUET reading room.</h1>
        <p class="hero-copy">
          Work through each paper separately, mark answers instantly, and keep your
          progress saved on this device.
        </p>
      </div>
      <aside class="hero-note">
        <span class="pulse-dot"></span>
        <div>
          <strong>Independent practice key</strong>
          <p>Answers were generated from the supplied papers without using external answer keys.</p>
        </div>
      </aside>
    </section>

    <section class="paper-section">
      <div class="section-heading">
        <div>
          <p class="eyebrow">Choose a paper</p>
          <h2>Past sessions</h2>
        </div>
        <button class="text-button" id="clearAllButton" type="button">Clear all progress</button>
      </div>
      <div class="paper-grid">
        ${window.MUET_PAPERS.map(renderPaperCard).join("")}
      </div>
    </section>
  `;

  document.querySelectorAll("[data-paper]").forEach((button) => {
    button.addEventListener("click", () => {
      const paperId = button.dataset.paper;
      const attempt = loadAttempt(paperId);
      const nextQuestion =
        [...Array(40)].findIndex((_, index) => !attempt.answers[index + 1]) + 1 || 1;
      setRoute(`#paper/${paperId}/q/${nextQuestion}`);
    });
  });

  document.querySelector("#clearAllButton").addEventListener("click", () => {
    if (!window.confirm("Clear saved answers and timers for all eight papers?")) return;
    window.MUET_PAPERS.forEach((paper) =>
      localStorage.removeItem(storageKey(paper.id)),
    );
    renderHome();
  });
}

function renderPaperCard(paper) {
  const attempt = loadAttempt(paper.id);
  const answered = answeredCount(attempt);
  const correct = correctCount(paper.id, attempt);
  const progress = (answered / 40) * 100;
  const status = answered === 0 ? "Not started" : answered === 40 ? "Completed" : "In progress";

  return `
    <article class="paper-card" style="--paper-accent:${paper.accent}">
      <div class="paper-cover">
        <img src="${pagePath(paper.id, 1)}" alt="${paper.title} cover" loading="lazy" />
        <span class="paper-status">${status}</span>
      </div>
      <div class="paper-card-body">
        <div class="paper-meta">
          <span>Paper 3 · Reading</span>
          <span>75 min</span>
        </div>
        <h3>${paper.title}</h3>
        <div class="progress-track" aria-label="${answered} of 40 answered">
          <span style="width:${progress}%"></span>
        </div>
        <div class="paper-stats">
          <span><strong>${answered}</strong>/40 answered</span>
          <span><strong>${correct}</strong> correct</span>
        </div>
        <button class="primary-button" type="button" data-paper="${paper.id}">
          ${answered ? "Continue paper" : "Start paper"}
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </article>
  `;
}

function renderQuiz(paperId) {
  const paper = getPaper(paperId);
  const attempt = loadAttempt(paperId);
  const question = state.question;
  const section = getSection(paper, question);
  const selected = attempt.answers[question];
  const correct = window.MUET_ANSWERS[paperId][question - 1];
  const pages = section.pages;
  const showPageSpread = pages.length === 2;
  state.pageIndex = Math.min(state.pageIndex, pages.length - 1);
  const currentPage = pages[state.pageIndex];
  const answered = answeredCount(attempt);
  const score = correctCount(paperId, attempt);

  document.title = `${paper.shortTitle} · Question ${question}`;
  document.documentElement.style.setProperty("--active-accent", paper.accent);

  app.innerHTML = `
    <section class="quiz-header">
      <div class="quiz-title">
        <button class="back-button" id="backToPapers" type="button" aria-label="Back to papers">←</button>
        <div>
          <p>Paper 3 · Reading</p>
          <h1>${paper.title}</h1>
        </div>
      </div>
      <div class="quiz-metrics">
        <div class="metric">
          <span>Score</span>
          <strong>${score}/${answered || 0}</strong>
        </div>
        <div class="metric timer ${attempt.remaining <= 300 ? "timer-danger" : ""}">
          <span>Time left</span>
          <strong id="timerValue">${formatTime(attempt.remaining)}</strong>
        </div>
        <button class="timer-button" id="timerButton" type="button">
          ${attempt.running ? "Pause" : attempt.remaining === TIMER_SECONDS ? "Start timer" : "Resume"}
        </button>
      </div>
    </section>

    <div class="quiz-progress" aria-label="${answered} of 40 answered">
      <span style="width:${(answered / 40) * 100}%"></span>
    </div>

    <section class="quiz-layout">
      <aside class="question-nav">
        <div class="question-nav-heading">
          <span>Questions</span>
          <strong>${answered}/40</strong>
        </div>
        <div class="question-grid">
          ${Array.from({ length: 40 }, (_, index) =>
            renderQuestionNavButton(paperId, attempt, index + 1, question),
          ).join("")}
        </div>
        <div class="nav-legend">
          <span><i class="legend-current"></i>Current</span>
          <span><i class="legend-correct"></i>Correct</span>
          <span><i class="legend-wrong"></i>Review</span>
        </div>
        <button class="outline-button" id="resetPaper" type="button">Reset this paper</button>
      </aside>

      <section class="paper-viewer">
        <div class="viewer-toolbar">
          <div>
            <span class="part-pill">Part ${section.part}</span>
            <span>${
              showPageSpread
                ? `Paper pages ${pages[0]}–${pages[1]} of ${paper.pageCount}`
                : `Paper page ${currentPage} of ${paper.pageCount}`
            }</span>
          </div>
          ${
            showPageSpread
              ? `<span class="spread-label">Side-by-side view</span>`
              : `<div class="page-controls">
                  <button type="button" id="previousPage" ${state.pageIndex === 0 ? "disabled" : ""}>←</button>
                  <span>${state.pageIndex + 1}/${pages.length}</span>
                  <button type="button" id="nextPage" ${state.pageIndex === pages.length - 1 ? "disabled" : ""}>→</button>
                </div>`
          }
        </div>
        <div class="page-stage ${showPageSpread ? "page-spread" : ""}">
          ${
            showPageSpread
              ? pages
                  .map(
                    (page) => `
                      <figure class="spread-page">
                        <figcaption>Page ${page}</figcaption>
                        <img
                          src="${pagePath(paperId, page)}"
                          alt="${paper.title}, page ${page}"
                        />
                      </figure>
                    `,
                  )
                  .join("")
              : `<img
                  src="${pagePath(paperId, currentPage)}"
                  alt="${paper.title}, page ${currentPage}"
                />`
          }
        </div>
      </section>

      <aside class="answer-panel">
        <div class="answer-card">
          <p class="eyebrow">Part ${section.part}</p>
          <h2>Question ${question}</h2>
          <p class="answer-instruction">Read the paper page, then choose your answer.</p>
          <div class="answer-options">
            ${optionLetters(question)
              .map((letter) =>
                renderOption(letter, selected, correct),
              )
              .join("")}
          </div>
          ${renderFeedback(selected, correct)}
          <div class="question-actions">
            <button class="outline-button" id="previousQuestion" type="button" ${question === 1 ? "disabled" : ""}>Previous</button>
            <button class="primary-button compact" id="nextQuestion" type="button" ${question === 40 ? "disabled" : ""}>Next →</button>
          </div>
        </div>
      </aside>
    </section>
  `;

  bindQuizEvents(paper, attempt);
  if (attempt.running && attempt.remaining > 0) startTimerLoop(paperId);
}

function renderQuestionNavButton(paperId, attempt, number, current) {
  const selected = attempt.answers[number];
  const correct = window.MUET_ANSWERS[paperId][number - 1];
  const classes = ["question-number"];
  if (number === current) classes.push("is-current");
  if (selected) classes.push(selected === correct ? "is-correct" : "is-wrong");
  return `<button class="${classes.join(" ")}" type="button" data-question="${number}">${number}</button>`;
}

function renderOption(letter, selected, correct) {
  const classes = ["answer-option"];
  if (selected) {
    if (letter === correct) classes.push("correct-answer");
    if (letter === selected && selected !== correct) classes.push("wrong-answer");
  }
  return `
    <button class="${classes.join(" ")}" type="button" data-answer="${letter}">
      <span>${letter}</span>
      <small>${selected && letter === correct ? "Correct answer" : "Select"}</small>
    </button>
  `;
}

function renderFeedback(selected, correct) {
  if (!selected) {
    return `<div class="feedback neutral">Your result will appear immediately.</div>`;
  }
  if (selected === correct) {
    return `<div class="feedback success"><strong>Correct.</strong> Nicely read.</div>`;
  }
  return `<div class="feedback error"><strong>Not quite.</strong> The answer is <b>${correct}</b>.</div>`;
}

function bindQuizEvents(paper, attempt) {
  document.querySelector("#backToPapers").addEventListener("click", () => setRoute("#"));

  document.querySelectorAll("[data-question]").forEach((button) => {
    button.addEventListener("click", () => {
      state.pageIndex = 0;
      setRoute(`#paper/${paper.id}/q/${button.dataset.question}`);
    });
  });

  document.querySelectorAll("[data-answer]").forEach((button) => {
    button.addEventListener("click", () => {
      const currentAttempt = loadAttempt(paper.id);
      currentAttempt.answers[state.question] = button.dataset.answer;
      saveAttempt(paper.id, currentAttempt);
      renderQuiz(paper.id);
    });
  });

  document.querySelector("#previousQuestion").addEventListener("click", () => {
    if (state.question <= 1) return;
    state.pageIndex = 0;
    setRoute(`#paper/${paper.id}/q/${state.question - 1}`);
  });

  document.querySelector("#nextQuestion").addEventListener("click", () => {
    if (state.question >= 40) return;
    state.pageIndex = 0;
    setRoute(`#paper/${paper.id}/q/${state.question + 1}`);
  });

  const previousPageButton = document.querySelector("#previousPage");
  if (previousPageButton) {
    previousPageButton.addEventListener("click", () => {
      if (state.pageIndex > 0) {
        state.pageIndex -= 1;
        renderQuiz(paper.id);
      }
    });
  }

  const nextPageButton = document.querySelector("#nextPage");
  if (nextPageButton) {
    nextPageButton.addEventListener("click", () => {
      const pages = getSection(paper, state.question).pages;
      if (state.pageIndex < pages.length - 1) {
        state.pageIndex += 1;
        renderQuiz(paper.id);
      }
    });
  }

  document.querySelector("#timerButton").addEventListener("click", () => {
    const currentAttempt = loadAttempt(paper.id);
    currentAttempt.running = !currentAttempt.running;
    if (currentAttempt.remaining <= 0) currentAttempt.remaining = TIMER_SECONDS;
    saveAttempt(paper.id, currentAttempt);
    renderQuiz(paper.id);
  });

  document.querySelector("#resetPaper").addEventListener("click", () => {
    if (!window.confirm(`Reset all answers and the timer for ${paper.title}?`)) return;
    localStorage.removeItem(storageKey(paper.id));
    const resetAttempt = loadAttempt(paper.id);
    resetAttempt.running = true;
    saveAttempt(paper.id, resetAttempt);
    state.question = 1;
    state.pageIndex = 0;
    setRoute(`#paper/${paper.id}/q/1`);
    renderQuiz(paper.id);
  });
}

function initialiseTheme() {
  const saved = localStorage.getItem(`${STORAGE_PREFIX}:theme`);
  const dark = saved === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  themeButton.textContent = dark ? "Light mode" : "Dark mode";
}

themeButton.addEventListener("click", () => {
  const dark = document.documentElement.dataset.theme !== "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  themeButton.textContent = dark ? "Light mode" : "Dark mode";
  localStorage.setItem(`${STORAGE_PREFIX}:theme`, dark ? "dark" : "light");
});

homeButton.addEventListener("click", () => setRoute("#"));
window.addEventListener("hashchange", route);
window.addEventListener("beforeunload", stopTimer);

initialiseTheme();
route();
