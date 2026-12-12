// table.js - 「何人かで、手札をかくして遊ぶゲーム」を動かす共通の部品
//
// トランプの遊びや、手札・役割をかくすゲームは、どれも同じ流れで動く:
//   人数と名前を決める → だれから始めるか決める → 交代で遊ぶ → 結果 → もう1回
// その流れをここで1回だけ書いておき、ゲームのファイルには「ルール」だけを書く。
// 同じルールのまま、
//   ・この端末で交代（手札は「〇〇さんの番」画面でかくす）
//   ・オンライン（online.js を使う。手札は自分のスマホにだけ出る）
//   ・CPU（コンピュータ）を入れる
// の3つができる。
//
// ゲームのファイルが用意するもの（def）:
//   name, min, max            名前・最少人数・最多人数
//   hidden                    true なら手札をかくす（交代のとき「〇〇さんの番」画面を出す）
//   cpu                       true なら CPU を入れられる
//   rules                     遊び方（HTML）
//   options                   選べる設定 [{ key, label, choices: [{ label, value }] }]（なくてもよい）
//   setup(names, first, opts) 最初の状態（state）を作って返す。state.names に名前を入れておく
//   apply(state, action, seat) 席 seat の人が action をした。だめなら理由の文字列を返す。よければ state を変えて null
//   view(state, seat)         席 seat の人に見せてよい形を返す（seat = -1 はテーブル全体に見せる分だけ）
//   actors(state)             今、何かしないといけない席の番号の配列
//   isOver(state)             終わったら true
//   render(view, ctx)         ctx.box に画面を描く。ctx = { box, seat, act, local, humans, ui }
//                               act(action) を呼ぶと、その人の操作として送られる
//                               ui はゲームが自由に使える入れ物（選んだカードなど）
//   cpuMove(state, seat, level) CPU の手を返す（level は "easy" / "normal" / "hard"）
//   cpuLevels                 true なら、はじめる前に「CPU の強さ」を選べる
//   cpuDelay                  CPU が考える時間（ミリ秒）。関数にもできて、null を返すと人が進めるまで待つ
//   publicPhase(state)        true の間は、交代画面を出さずにテーブルの画面をみんなで見る（なくてもよい）
//
// Python でいうと、「ルールのクラス」を受け取って、ゲームを進める「進行役」の関数。

const Table = (function () {
  const CPU_NAMES = ["CPUうさぎ", "CPUくま", "CPUねこ", "CPUいぬ", "CPUたぬき", "CPUきつね"];

  function el(tag, cls, text) {
    return makeElement(tag, cls, text);
  }

  function button(cls, text, onClick) {
    const b = el("button", cls, text);
    b.addEventListener("click", onClick);
    return b;
  }

  function savedName() {
    try {
      return localStorage.getItem("bg-name") || "";
    } catch (e) {
      return "";
    }
  }

  function saveName(name) {
    try {
      localStorage.setItem("bg-name", name);
    } catch (e) {
      /* 保存できなくても遊べる */
    }
  }

  // CPU の強さ（やさしい / ふつう / つよい）。ブラウザに覚えておいて、どのゲームでも同じにする
  const LEVELS = [
    { key: "easy", label: "やさしい" },
    { key: "normal", label: "ふつう" },
    { key: "hard", label: "つよい" },
  ];
  function loadLevel() {
    try {
      return localStorage.getItem("bg-cpu-level") || "normal";
    } catch (e) {
      return "normal";
    }
  }
  function saveLevel(level) {
    try {
      localStorage.setItem("bg-cpu-level", level);
    } catch (e) {
      /* 保存できなくても遊べる */
    }
  }

  // box: 描く場所、def: ゲームのルール、isAlive(): まだこの画面か（一覧にもどったら false）
  function start(box, def, isAlive) {
    let screen = "setup"; // setup / picking / play / host-lobby / join / client-wait
    let state = null; // ゲームの状態（この端末か親機だけが持つ）
    let seats = []; // [{ name, cpu, id }]  id はオンラインの子機の番号
    const opts = {};
    (def.options || []).forEach(function (o) {
      opts[o.key] = o.choices[0].value;
    });
    let ui = {};
    let error = "";
    let shown = -1; // この端末で交代するとき、今だれの手札を出しているか
    let cpuTimer = null;
    let net = { role: "local" };
    let fresh = false; // 状態が変わったばかり（次に描くとき、カードや文字を動かす）
    let level = loadLevel(); // CPU の強さ
    let cheered = false; // 終わったときのお祝いをもう出したか

    // この端末で遊ぶときの人数と CPU の設定
    const local = {
      count: Math.max(def.min, Math.min(def.max, def.min === 1 ? 1 : 2)),
      names: [],
      cpu: [],
    };
    for (let i = 0; i < def.max; i++) {
      local.names.push(i === 0 && savedName() ? savedName() : "プレイヤー" + (i + 1));
      // 手札をかくすゲームは、この端末では「自分1人＋CPU」だけ（人どうしはオンラインで）
      local.cpu.push(Boolean(def.hidden && def.cpu && i > 0));
    }
    // 手札をかくすゲームで、この端末で遊べる形があるか（CPU がいるか、1人で遊べるか）
    const soloOnly = Boolean(def.hidden);
    const canLocal = !soloOnly || def.cpu || def.min === 1;
    if (soloOnly && !def.cpu) local.count = 1;

    function alive() {
      if (isAlive()) return true;
      stopAll();
      return false;
    }

    function stopAll() {
      clearTimeout(cpuTimer);
      cpuTimer = null;
      if (net.link) net.link.close();
      net = { role: "local" };
    }

    function humans() {
      const list = [];
      seats.forEach(function (s, i) {
        if (!s.cpu) list.push(i);
      });
      return list;
    }

    // ---------- 始める ----------

    function pickFirst() {
      screen = "picking";
      askFirstPlayer(
        box,
        seats.map(function (s) {
          return s.name;
        }),
        begin
      );
    }

    function begin(first) {
      if (!alive()) return;
      state = def.setup(
        seats.map(function (s) {
          return s.name;
        }),
        first,
        opts
      );
      screen = "play";
      ui = {};
      error = "";
      shown = -1;
      cheered = false;
      changed();
    }

    // 状態が変わったら: 親機ならみんなに送る → 描き直す → CPU の番なら少し待って動かす
    function changed() {
      if (!alive()) return;
      if (net.role === "host") broadcast();
      fresh = true;
      Sound.play("card");
      render();
      cheerIfOver(state && def.isOver(state));
      scheduleCpu();
    }

    // 終わった瞬間に1回だけ、画面の「〇〇の勝ち！」の文字で紙ふぶきを出す
    function cheerIfOver(over) {
      if (!over) {
        cheered = false;
        return;
      }
      if (cheered) return;
      cheered = true;
      const status = box.querySelector(".tb-play .status");
      if (status) celebrate(status.textContent);
    }

    function scheduleCpu() {
      if (cpuTimer || !state || def.isOver(state)) return;
      const waiting = def.actors(state).filter(function (i) {
        return seats[i] && seats[i].cpu;
      });
      if (waiting.length === 0) return;
      // cpuDelay は数字か関数。関数が null を返したら CPU は待つ（人がボタンで進める）
      let delay = typeof def.cpuDelay === "function" ? def.cpuDelay(state) : def.cpuDelay || 900;
      if (delay === null) {
        if (humans().length > 0) return;
        delay = 2500;
      }
      cpuTimer = setTimeout(function () {
        cpuTimer = null;
        if (!alive() || !state || def.isOver(state)) return;
        const now = def.actors(state).filter(function (i) {
          return seats[i] && seats[i].cpu;
        });
        if (now.length === 0) return;
        // 強さは3つめの引数でわたす（強さを分けていないゲームは、受け取らずにいつもの手を返す）
        const action = def.cpuMove(state, now[0], def.cpuLevels ? level : "normal");
        const err = action ? def.apply(state, action, now[0]) : "CPU の手がない";
        if (err) console.warn("CPU:", err, action);
        changed();
      }, delay);
    }

    // 「CPU の強さ」のボタンの行（CPU が強さを分けているゲームで、CPU がいるときだけ）
    function levelRow() {
      const row = el("div", "buttons tb-level");
      row.appendChild(el("span", "tb-label", "CPU の強さ"));
      LEVELS.forEach(function (l) {
        row.appendChild(
          button("small-button" + (level === l.key ? " current" : ""), l.label, function () {
            level = l.key;
            saveLevel(level);
            render();
          })
        );
      });
      return row;
    }

    // 人が何かをした（この端末か親機）
    function actAs(seat, action) {
      if (!state || seat < 0) return;
      const err = def.apply(state, action, seat);
      error = err || "";
      if (err) render();
      else changed();
    }

    // ---------- オンライン（親機） ----------

    function broadcast() {
      seats.forEach(function (s, i) {
        if (s.id) {
          net.link.sendTo(s.id, {
            type: "state",
            view: def.view(state, i),
            seat: i,
            over: def.isOver(state),
          });
        }
      });
    }

    function lobbyNames() {
      const list = net.hostPlays ? [net.hostName || "親機"] : [];
      net.members.forEach(function (m) {
        list.push(m.name);
      });
      return list;
    }

    function sendLobby() {
      const names = lobbyNames();
      net.members.forEach(function (m) {
        net.link.sendTo(m.id, { type: "lobby", names: names });
      });
    }

    function startHost() {
      error = "";
      net = { role: "host", members: [], hostPlays: true, hostName: savedName() || "親機", cpuCount: 0, code: "" };
      screen = "host-lobby";
      // 一覧画面で作った「みんなの部屋」があれば、それを使う（部屋を作り直さない）
      const inRoom = typeof Room !== "undefined" && Room.role === "host";
      if (inRoom) net.hostName = Room.name;
      net.inRoom = inRoom;
      net.link = (inRoom ? Room.hostLink : Online.host)({
        onReady: function (code) {
          net.code = code;
          render();
        },
        onJoin: function (id, name) {
          if (screen === "play" || screen === "picking") {
            // ゲーム中: 同じ名前の人がもどってきたら、その席に入れなおす
            const seat = seats.findIndex(function (s) {
              return !s.cpu && s.id !== null && s.name === name;
            });
            if (seat >= 0 && screen === "play") {
              seats[seat].id = id;
              broadcast();
            } else {
              net.link.sendTo(id, { type: "error", text: "もうゲームが始まっとるよ。終わるまで待ってね" });
            }
            return;
          }
          net.members.push({ id: id, name: name });
          sendLobby();
          render();
        },
        onMessage: function (id, data) {
          if (!data || data.type !== "act" || !state) return;
          const seat = seats.findIndex(function (s) {
            return s.id === id;
          });
          if (seat < 0) return;
          const err = def.apply(state, data.action, seat);
          if (err) net.link.sendTo(id, { type: "error", text: err });
          else changed();
        },
        onLeave: function (id) {
          if (screen === "host-lobby") {
            net.members = net.members.filter(function (m) {
              return m.id !== id;
            });
            sendLobby();
            render();
          }
        },
        onError: function (text) {
          error = text;
          render();
        },
      });
      render();
    }

    function hostStart() {
      seats = [];
      if (net.hostPlays) seats.push({ name: net.hostName || "親機", cpu: false, id: null });
      net.members.forEach(function (m) {
        seats.push({ name: m.name, cpu: false, id: m.id });
      });
      for (let i = 0; i < net.cpuCount; i++) seats.push({ name: CPU_NAMES[i], cpu: true, id: null });
      net.seat = net.hostPlays ? 0 : -1;
      pickFirst();
    }

    // ---------- オンライン（子機） ----------

    function joinRoom(code, name) {
      error = "";
      saveName(name);
      const inRoom = typeof Room !== "undefined" && Room.role === "client";
      net = { role: "client", view: null, seat: -1, over: false, lobby: [], inRoom: inRoom };
      const handlers = {
        onOpen: function () {
          screen = "client-wait";
          render();
        },
        onMessage: function (data) {
          if (!data) return;
          if (data.type === "lobby") {
            net.lobby = data.names;
          } else if (data.type === "state") {
            if (screen !== "play") ui = {};
            net.view = data.view;
            net.seat = data.seat;
            net.over = data.over;
            error = "";
            screen = "play";
            fresh = true;
            Sound.play("card");
          } else if (data.type === "error") {
            error = data.text;
          }
          render();
          if (data.type === "state") cheerIfOver(data.over);
        },
        onClose: function () {
          error = "親機との通信が切れたよ";
          render();
        },
        onError: function (text) {
          error = text;
          render();
        },
      };
      net.link = inRoom ? Room.clientLink(handlers) : Online.join(code, name, handlers);
      render();
    }

    function leaveOnline() {
      stopAll();
      screen = "setup";
      error = "";
      render();
    }

    // ---------- 画面 ----------

    function render() {
      if (!alive() || screen === "picking") return;
      box.innerHTML = "";
      if (screen === "setup") renderSetup();
      else if (screen === "host-lobby") renderHostLobby();
      else if (screen === "join") renderJoin();
      else if (screen === "client-wait") renderClientWait();
      else renderPlay();
    }

    function rulesBox() {
      const d = el("details", "how-to-play");
      d.appendChild(el("summary", "", "遊び方"));
      const body = el("div");
      body.innerHTML = def.rules || "";
      d.appendChild(body);
      return d;
    }

    function optionButtons() {
      const wrap = el("div");
      (def.options || []).forEach(function (o) {
        wrap.appendChild(el("p", "mode-note", o.label));
        const row = el("div", "buttons");
        o.choices.forEach(function (c) {
          const b = button("small-button" + (opts[o.key] === c.value ? " current" : ""), c.label, function () {
            opts[o.key] = c.value;
            render();
          });
          row.appendChild(b);
        });
        wrap.appendChild(row);
      });
      return wrap;
    }

    function errorLine() {
      return el("p", "tb-error", error);
    }

    function renderSetup() {
      box.appendChild(rulesBox());
      box.appendChild(optionButtons());

      if (!canLocal) {
        box.appendChild(el("h3", "tb-head", "オンライン専用"));
        box.appendChild(el("p", "mode-note", "かくしたカードを見せたらいけんゲームじゃけえ、みんなのスマホをつないで遊んでね"));
      } else renderLocalSetup();
      renderOnlineSetup();
    }

    function renderLocalSetup() {
      box.appendChild(el("h3", "tb-head", !soloOnly ? "この端末で交代して遊ぶ" : def.cpu ? "この端末で CPU と遊ぶ" : "この端末で1人で遊ぶ"));
      if (soloOnly) {
        box.appendChild(
          el("p", "mode-note", def.cpu ? "手札をかくすゲームじゃけえ、この端末は「自分1人＋CPU」。人どうしはオンラインで遊んでね" : "この端末では1人で遊べるよ。人どうしはオンラインで遊んでね")
        );
      }
      if (def.max > def.min && !(soloOnly && !def.cpu)) {
        const row = el("div", "buttons");
        for (let n = def.min; n <= def.max; n++) {
          row.appendChild(
            button("small-button" + (local.count === n ? " current" : ""), n + "人", function () {
              local.count = n;
              render();
            })
          );
        }
        box.appendChild(row);
      }
      const list = el("div", "tb-seats");
      for (let i = 0; i < local.count; i++) {
        const line = el("div", "tb-seat");
        const input = el("input");
        input.value = local.cpu[i] ? CPU_NAMES[i] : local.names[i];
        input.disabled = local.cpu[i];
        input.maxLength = 10;
        input.addEventListener("input", function () {
          local.names[i] = input.value;
        });
        line.appendChild(input);
        if (def.cpu && soloOnly) {
          // 自分の席は人、ほかは CPU にきまり
          line.appendChild(el("span", "small-button current", i === 0 ? "🙂 人" : "🤖 CPU"));
        } else if (def.cpu) {
          line.appendChild(
            button("small-button" + (local.cpu[i] ? " current" : ""), local.cpu[i] ? "🤖 CPU" : "🙂 人", function () {
              local.cpu[i] = !local.cpu[i];
              render();
            })
          );
        }
        list.appendChild(line);
      }
      box.appendChild(list);
      if (def.cpuLevels && local.cpu.slice(0, local.count).some(Boolean)) box.appendChild(levelRow());
      box.appendChild(errorLine());
      box.appendChild(
        el("div", "mode-select")
      ).appendChild(
        button("big-button", "はじめる", function () {
          seats = [];
          for (let i = 0; i < local.count; i++) {
            const name = local.cpu[i] ? CPU_NAMES[i] : (local.names[i] || "").trim() || "プレイヤー" + (i + 1);
            seats.push({ name: name, cpu: local.cpu[i], id: null });
          }
          if (humans().length === 0) {
            error = "人が1人はいないと始められんよ";
            render();
            return;
          }
          if (!local.cpu[0]) saveName(seats[0].name);
          net = { role: "local" };
          error = "";
          pickFirst();
        })
      );

    }

    function renderOnlineSetup() {
      if (def.min <= def.max && def.max >= 2) {
        box.appendChild(el("h3", "tb-head", "オンライン（スマホをつないで遊ぶ）"));
        if (def.hidden) box.appendChild(el("p", "mode-note", "手札は自分のスマホにだけ出るよ"));
        if (typeof Online !== "undefined" && Online.available()) {
          const row = el("div", "mode-select");
          row.appendChild(button("big-button", "部屋を作る（親機）", startHost));
          row.appendChild(
            button("small-button", "部屋に入る（子機）", function () {
              screen = "join";
              error = "";
              render();
            })
          );
          box.appendChild(row);
        } else {
          box.appendChild(el("p", "mode-note", "インターネットにつながっとるときだけ使えるよ"));
        }
      }
    }

    function renderHostLobby() {
      if (net.inRoom) {
        box.appendChild(el("p", "status", "部屋 " + net.code + " のみんなで遊ぶよ"));
        box.appendChild(el("p", "mode-note", "みんなのスマホにもこのゲームが開いたよ。名前が出そろったら始めてね"));
      } else {
        box.appendChild(el("p", "status", net.code ? "部屋コード" : "部屋を作りよるよ…"));
        if (net.code) box.appendChild(el("p", "tb-code", net.code));
        box.appendChild(el("p", "mode-note", "ほかのスマホで「部屋に入る」を押して、このコードを入れてね"));
      }

      const me = el("div", "tb-seat");
      const check = el("input");
      check.type = "checkbox";
      check.checked = net.hostPlays;
      check.addEventListener("change", function () {
        net.hostPlays = check.checked;
        sendLobby();
        render();
      });
      const label = el("label", "", " この端末の人も遊ぶ ");
      label.prepend(check);
      me.appendChild(label);
      if (net.hostPlays) {
        const input = el("input");
        input.value = net.hostName;
        input.maxLength = 10;
        input.addEventListener("change", function () {
          net.hostName = input.value.trim() || "親機";
          saveName(net.hostName);
          sendLobby();
        });
        me.appendChild(input);
      }
      box.appendChild(me);

      if (def.cpu) {
        const row = el("div", "buttons");
        row.appendChild(el("span", "", "CPU " + net.cpuCount + "人 "));
        row.appendChild(
          button("small-button", "−", function () {
            net.cpuCount = Math.max(0, net.cpuCount - 1);
            render();
          })
        );
        row.appendChild(
          button("small-button", "＋", function () {
            net.cpuCount = Math.min(CPU_NAMES.length, net.cpuCount + 1);
            render();
          })
        );
        box.appendChild(row);
        if (def.cpuLevels && net.cpuCount > 0) box.appendChild(levelRow());
      }
      box.appendChild(optionButtons());

      const names = lobbyNames();
      for (let i = 0; i < net.cpuCount; i++) names.push(CPU_NAMES[i]);
      box.appendChild(el("p", "tb-lobby", "参加: " + (names.length ? names.join("、") : "まだだれもおらんよ")));
      box.appendChild(errorLine());

      const n = names.length;
      const row = el("div", "mode-select");
      const startButton = button("big-button", "この " + n + " 人で始める", hostStart);
      startButton.disabled = n < def.min || n > def.max;
      row.appendChild(startButton);
      if (n < def.min || n > def.max) row.appendChild(el("p", "mode-note", def.min + "〜" + def.max + "人で遊べるよ"));
      if (!net.inRoom) row.appendChild(button("small-button", "部屋をとじる", leaveOnline));
      box.appendChild(row);
    }

    function renderJoin() {
      const form = el("div", "tb-join");
      const code = el("input");
      code.placeholder = "部屋コード（4文字）";
      code.maxLength = 4;
      code.autocapitalize = "characters";
      const name = el("input");
      name.placeholder = "なまえ";
      name.maxLength = 10;
      name.value = savedName();
      form.appendChild(code);
      form.appendChild(name);
      form.appendChild(
        button("big-button", "入る", function () {
          if (code.value.trim().length !== 4 || !name.value.trim()) {
            error = "部屋コード4文字と、なまえを入れてね";
            render();
            return;
          }
          joinRoom(code.value.trim(), name.value.trim());
        })
      );
      form.appendChild(
        button("small-button", "もどる", function () {
          screen = "setup";
          error = "";
          render();
        })
      );
      box.appendChild(form);
      box.appendChild(errorLine());
    }

    function renderClientWait() {
      box.appendChild(el("p", "status", "部屋に入ったよ！"));
      box.appendChild(el("p", "mode-note", "親機の人が「始める」を押すのを待ってね"));
      if (net.lobby.length) box.appendChild(el("p", "tb-lobby", "参加: " + net.lobby.join("、")));
      box.appendChild(errorLine());
      if (!net.inRoom) box.appendChild(el("div", "mode-select")).appendChild(button("small-button", "部屋を出る", leaveOnline));
    }

    function renderPlay() {
      const holder = el("div", "tb-play");
      box.appendChild(holder);
      if (fresh) {
        // 変わったばかりのときだけ、カードが配られる動きをつける（少したったら外す）
        holder.classList.add("anim");
        fresh = false;
        setTimeout(function () {
          holder.classList.remove("anim");
        }, 700);
      }

      // 子機: 届いた画面を描くだけ
      if (net.role === "client") {
        if (!net.view) return;
        def.render(net.view, {
          box: holder,
          seat: net.seat,
          local: false,
          humans: [],
          ui: ui,
          act: function (action) {
            net.link.send({ type: "act", action: action });
          },
        });
        box.appendChild(errorLine());
        if (net.over) box.appendChild(el("p", "mode-note", "親機の人が「もう1回」を押すと次が始まるよ"));
        if (!net.inRoom) box.appendChild(el("div", "mode-select")).appendChild(button("small-button", "部屋を出る", leaveOnline));
        return;
      }

      // この端末 / 親機
      const over = def.isOver(state);
      let seat;
      if (net.role === "host") {
        seat = net.seat;
      } else {
        const people = humans();
        const waiting = def.actors(state).filter(function (i) {
          return !seats[i].cpu;
        });
        if (over || (def.publicPhase && def.publicPhase(state))) {
          seat = def.hidden && people.length > 1 ? -1 : people[0];
        } else if (waiting.length > 0) {
          const target = waiting[0];
          if (def.hidden && people.length > 1 && target !== shown) {
            renderPass(holder, target);
            return;
          }
          seat = target;
        } else {
          seat = !def.hidden || people.length === 1 ? (shown >= 0 ? shown : people[0]) : -1;
        }
        shown = seat;
      }

      def.render(def.view(state, seat), {
        box: holder,
        seat: seat,
        local: net.role === "local",
        humans: humans(),
        ui: ui,
        act: function (action) {
          if (net.role === "local" && action && action.as !== undefined) actAs(action.as, action);
          else actAs(seat, action);
        },
      });
      box.appendChild(errorLine());

      const row = el("div", "mode-select");
      if (over) {
        row.appendChild(button("big-button", "もう1回", pickFirst));
        if (net.role === "local") {
          row.appendChild(
            button("small-button", "人数・名前を変える", function () {
              screen = "setup";
              render();
            })
          );
        }
      }
      if (net.role === "host" && !net.inRoom) row.appendChild(button("small-button", "部屋をとじる", leaveOnline));
      box.appendChild(row);
    }

    // 手札をかくすゲームで、次の人に交代するときの画面
    function renderPass(holder, target) {
      const card = el("div", "tb-pass");
      card.appendChild(el("p", "tb-pass-name", seats[target].name + " さんの番"));
      card.appendChild(el("p", "mode-note", "ほかの人は画面を見んようにしてね"));
      card.appendChild(
        button("big-button", seats[target].name + " です。見る", function () {
          shown = target;
          render();
        })
      );
      holder.appendChild(card);
      if (state.log && state.log.length) {
        holder.appendChild(el("p", "tb-log-last", "さっき: " + state.log[state.log.length - 1]));
      }
    }

    // みんなの部屋に入っていたら、設定画面をとばして、すぐ部屋の画面へ
    if (typeof Room !== "undefined" && Room.role === "host") startHost();
    else if (typeof Room !== "undefined" && Room.role === "client") joinRoom("", Room.name);
    else render();
    return { stop: stopAll };
  }

  // ゲームのファイルで使える小さな部品: できごとの記録を出す
  function logBox(lines, count) {
    const box = el("div", "tb-log");
    (lines || []).slice(-(count || 4)).forEach(function (line) {
      box.appendChild(el("p", "", line));
    });
    return box;
  }

  return { start: start, logBox: logBox };
})();
