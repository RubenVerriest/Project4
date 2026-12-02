/* Kennisronde
   Vragen en levels staan alleen in data/levels.json.
   Een nieuw level toevoegen = een object in "levels". Dit bestand niet wijzigen
   voor nieuwe inhoud. Het contract staat in data/levels.schema.json.
   Het juiste antwoord is het id van een keuze, nooit een positie of letter. */

(function () {
  var DATA_URL = "data/levels.json";
  var ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
  var LEVEL_KEYS = ["id", "title", "order", "intro", "passScore", "questions"];
  var QUESTION_KEYS = ["id", "prompt", "choices", "answer", "explanation"];
  var CHOICE_KEYS = ["id", "text"];

  var state = {
    screen: "loading",
    pack: null,
    level: null,
    index: 0,
    score: 0,
    locked: false,
    pickedId: null,
    roundChoices: []
  };

  var app = document.querySelector("#app");

  document.addEventListener("keydown", onKeyDown);
  boot();

  function boot() {
    fetch(DATA_URL)
      .then(function (response) {
        if (!response.ok) {
          throw new Error(
            "Kon " + DATA_URL + " niet laden (" + response.status + "). " + serverHint()
          );
        }
        return response.json();
      })
      .then(function (data) {
        var errors = validatePack(data);
        if (errors.length) {
          renderErrors(errors);
          return;
        }
        state.pack = data;
        renderHome();
      })
      .catch(function (error) {
        var message = error && error.message ? error.message : "Onbekende fout bij het laden.";
        if (window.location.protocol === "file:") {
          message = "De browser blokkeert het laden van JSON vanaf een bestand. " + serverHint();
        }
        renderErrors([message]);
      });
  }

  function serverHint() {
    return "Start vanuit de projectmap een lokale server, bijvoorbeeld: python -m http.server 8080 en open daarna http://localhost:8080.";
  }

  function validatePack(data) {
    var errors = [];
    if (!isObject(data)) {
      return ["De wortel van levels.json moet een object zijn."];
    }
    unknownKeys(data, ["version", "levels"], "pakket", errors);
    if (data.version !== 1) {
      errors.push("version moet 1 zijn. Verhoog die alleen samen met een wijziging van js/game.js.");
    }
    if (!Array.isArray(data.levels) || data.levels.length === 0) {
      errors.push("levels moet een lijst met minstens één level zijn.");
      return errors;
    }

    var seenLevelIds = {};
    var seenOrders = {};
    data.levels.forEach(function (level, levelIndex) {
      var where = "levels[" + levelIndex + "]";
      if (!isObject(level)) {
        errors.push(where + " moet een object zijn.");
        return;
      }
      unknownKeys(level, LEVEL_KEYS, where, errors);
      requireId(level.id, where + ".id", errors);
      requireText(level.title, where + ".title", errors);
      requireText(level.intro, where + ".intro", errors);
      if (!Number.isInteger(level.order) || level.order < 1) {
        errors.push(where + ".order moet een geheel getal van 1 of hoger zijn.");
      } else if (seenOrders[level.order]) {
        errors.push(where + ".order " + level.order + " is al gebruikt.");
      } else {
        seenOrders[level.order] = true;
      }
      if (typeof level.id === "string") {
        if (seenLevelIds[level.id]) {
          errors.push(where + ".id '" + level.id + "' komt vaker voor.");
        }
        seenLevelIds[level.id] = true;
      }
      if (!Array.isArray(level.questions) || level.questions.length === 0) {
        errors.push(where + ".questions moet minstens één vraag bevatten.");
        return;
      }
      if (!Number.isInteger(level.passScore) || level.passScore < 1 || level.passScore > level.questions.length) {
        errors.push(where + ".passScore moet tussen 1 en het aantal vragen liggen.");
      }

      var seenQuestionIds = {};
      level.questions.forEach(function (question, questionIndex) {
        var questionWhere = where + ".questions[" + questionIndex + "]";
        if (!isObject(question)) {
          errors.push(questionWhere + " moet een object zijn.");
          return;
        }
        unknownKeys(question, QUESTION_KEYS, questionWhere, errors);
        requireId(question.id, questionWhere + ".id", errors);
        requireText(question.prompt, questionWhere + ".prompt", errors);
        if (typeof question.id === "string") {
          if (seenQuestionIds[question.id]) {
            errors.push(questionWhere + ".id '" + question.id + "' komt vaker voor in dit level.");
          }
          seenQuestionIds[question.id] = true;
        }
        if (question.explanation !== undefined) {
          requireText(question.explanation, questionWhere + ".explanation", errors);
        }
        if (!Array.isArray(question.choices) || question.choices.length < 2 || question.choices.length > 6) {
          errors.push(questionWhere + ".choices moet 2 tot 6 keuzes bevatten.");
          return;
        }

        var seenChoiceIds = {};
        question.choices.forEach(function (choice, choiceIndex) {
          var choiceWhere = questionWhere + ".choices[" + choiceIndex + "]";
          if (!isObject(choice)) {
            errors.push(choiceWhere + " moet een object zijn.");
            return;
          }
          unknownKeys(choice, CHOICE_KEYS, choiceWhere, errors);
          requireId(choice.id, choiceWhere + ".id", errors);
          requireText(choice.text, choiceWhere + ".text", errors);
          if (typeof choice.id === "string") {
            if (seenChoiceIds[choice.id]) {
              errors.push(choiceWhere + " herhaalt id '" + choice.id + "'.");
            }
            seenChoiceIds[choice.id] = true;
          }
        });

        if (typeof question.answer !== "string" || !seenChoiceIds[question.answer]) {
          errors.push(questionWhere + ".answer moet exact het id van één keuze zijn.");
        }
      });
    });
    return errors;
  }

  function isObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function unknownKeys(value, allowed, where, errors) {
    Object.keys(value).forEach(function (key) {
      if (allowed.indexOf(key) === -1) {
        errors.push(where + " heeft een onbekend veld '" + key + "'. Toegestaan: " + allowed.join(", ") + ".");
      }
    });
  }

  function requireId(value, where, errors) {
    if (typeof value !== "string" || !ID_PATTERN.test(value)) {
      errors.push(where + " moet een id zijn van kleine letters, cijfers en streepjes, zoals wereld-en-weetjes.");
    }
  }

  function requireText(value, where, errors) {
    if (typeof value !== "string" || value.trim() === "") {
      errors.push(where + " moet een niet-lege tekst zijn.");
    }
  }

  function sortedLevels() {
    return state.pack.levels.slice().sort(function (a, b) {
      return a.order - b.order;
    });
  }

  function renderHome() {
    state.screen = "home";
    state.level = null;
    clear(app);

    var kicker = el("p", "kicker", "Kennisronde");
    var title = el("h1", null, "Algemene kennis");
    var lead = el("p", "lead", "Kies een level. Elk level is één ronde meerkeuzevragen.");
    app.appendChild(kicker);
    app.appendChild(title);
    app.appendChild(lead);

    var list = el("div", "level-list");
    sortedLevels().forEach(function (level) {
      var card = el("article", "level-card");
      card.appendChild(el("h2", null, level.title));
      card.appendChild(el("p", "meta", level.questions.length + " vragen · geslaagd vanaf " + level.passScore + " goed"));
      card.appendChild(el("p", "intro", level.intro));
      var actions = el("div", "actions");
      var start = el("button", "button", "Start");
      start.type = "button";
      start.addEventListener("click", function () {
        startLevel(level);
      });
      actions.appendChild(start);
      card.appendChild(actions);
      list.appendChild(card);
    });
    app.appendChild(list);
  }

  function startLevel(level) {
    state.level = level;
    state.index = 0;
    state.score = 0;
    state.locked = false;
    state.pickedId = null;
    prepareQuestion();
    renderQuestion();
  }

  function prepareQuestion() {
    var question = currentQuestion();
    state.roundChoices = question.choices.slice();
    shuffle(state.roundChoices);
    state.locked = false;
    state.pickedId = null;
  }

  function renderQuestion() {
    var question = currentQuestion();
    var total = state.level.questions.length;
    state.screen = "question";
    clear(app);

    app.appendChild(el("p", "kicker", state.level.title));
    app.appendChild(el("h1", "prompt", question.prompt));

    var hud = el("div", "hud");
    hud.appendChild(el("span", null, "Vraag " + (state.index + 1) + " van " + total));
    hud.appendChild(el("span", null, "Score " + state.score));
    app.appendChild(hud);

    var track = el("div", "track");
    var fill = document.createElement("span");
    fill.style.width = ((state.index + (state.locked ? 1 : 0)) / total) * 100 + "%";
    track.appendChild(fill);
    app.appendChild(track);

    var list = el("div", "choices");
    list.setAttribute("role", "list");
    state.roundChoices.forEach(function (choice, choiceIndex) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "choice";
      button.disabled = state.locked;
      if (state.locked && choice.id === question.answer) button.classList.add("is-correct");
      if (state.locked && choice.id === state.pickedId && choice.id !== question.answer) {
        button.classList.add("is-wrong");
      }
      var mark = el("span", "mark", String(choiceIndex + 1));
      var label = el("span", null, choice.text);
      button.appendChild(mark);
      button.appendChild(label);
      button.addEventListener("click", function () {
        pick(choice.id);
      });
      list.appendChild(button);
    });
    app.appendChild(list);

    if (state.locked) {
      var box = el("section", "explanation panel");
      var correct = question.choices.filter(function (choice) {
        return choice.id === question.answer;
      })[0];
      var heading = state.pickedId === question.answer ? "Goed" : "Helaas";
      box.appendChild(el("h3", null, heading));
      var detail = state.pickedId === question.answer
        ? "Dat klopt."
        : "Het juiste antwoord is " + correct.text + ".";
      if (question.explanation) detail += " " + question.explanation;
      box.appendChild(el("p", null, detail));
      var actions = el("div", "actions");
      var next = el("button", "button", state.index + 1 === total ? "Bekijk resultaat" : "Volgende vraag");
      next.type = "button";
      next.addEventListener("click", advance);
      actions.appendChild(next);
      box.appendChild(actions);
      app.appendChild(box);
    }
  }

  function pick(choiceId) {
    if (state.screen !== "question" || state.locked) return;
    var question = currentQuestion();
    state.locked = true;
    state.pickedId = choiceId;
    if (choiceId === question.answer) state.score += 1;
    renderQuestion();
  }

  function advance() {
    if (state.screen !== "question" || !state.locked) return;
    if (state.index + 1 >= state.level.questions.length) {
      renderResult();
      return;
    }
    state.index += 1;
    prepareQuestion();
    renderQuestion();
  }

  function renderResult() {
    state.screen = "result";
    var total = state.level.questions.length;
    var passed = state.score >= state.level.passScore;
    clear(app);
    app.appendChild(el("p", "kicker", state.level.title));

    var box = el("section", "result panel");
    box.appendChild(el("h2", null, passed ? "Geslaagd" : "Nog niet gehaald"));
    box.appendChild(el("p", null, "Je had " + state.score + " van " + total + " goed. Je hebt er " + state.level.passScore + " nodig."));
    var actions = el("div", "actions");
    var again = el("button", "button", "Opnieuw");
    again.type = "button";
    again.addEventListener("click", function () {
      startLevel(state.level);
    });
    var home = el("button", "button secondary", "Alle levels");
    home.type = "button";
    home.addEventListener("click", renderHome);
    actions.appendChild(again);
    actions.appendChild(home);
    box.appendChild(actions);
    app.appendChild(box);
  }

  function renderErrors(messages) {
    state.screen = "error";
    clear(app);
    var box = el("section", "errors");
    box.appendChild(el("h1", null, "De vragen konden niet geladen worden"));
    var list = document.createElement("ul");
    messages.forEach(function (message) {
      var item = document.createElement("li");
      item.textContent = message;
      list.appendChild(item);
    });
    box.appendChild(list);
    app.appendChild(box);
  }

  function currentQuestion() {
    return state.level.questions[state.index];
  }

  function onKeyDown(event) {
    if (state.screen !== "question") return;
    if (event.key === "Enter" && state.locked) {
      event.preventDefault();
      advance();
      return;
    }
    if (state.locked) return;
    var number = Number(event.key);
    if (number >= 1 && number <= state.roundChoices.length) {
      event.preventDefault();
      pick(state.roundChoices[number - 1].id);
    }
  }

  function shuffle(list) {
    for (var index = list.length - 1; index > 0; index -= 1) {
      var swap = Math.floor(Math.random() * (index + 1));
      var current = list[index];
      list[index] = list[swap];
      list[swap] = current;
    }
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
})();
