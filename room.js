// room.js - 「みんなの部屋」（一覧画面で1回だけ作る部屋）
//
// 前は、ゲームごとに部屋を作り直していた。
// この部屋は一覧画面で作って、ゲームを変えてもずっとつながったまま。
//   ・親機がゲームを選ぶと、子機のスマホも自動で同じゲームが開く
//   ・親機が一覧にもどると、子機も一覧にもどる
//
// ゲームのファイルからは、online.js とほとんど同じ形で使える:
//   Online.host(handlers)       → Room.hostLink(handlers)
//   Online.join(code, name, h)  → Room.clientLink(handlers)
// だからゲームの中身はほとんど変えなくてよい。
//
// 部屋の中でやりとりする手紙（メッセージ）の種類:
//   親機 → 子機  { type: "room", code, names }   今の部屋のメンバー
//               { type: "open", id, sub }        このゲームを開いてね（id が null なら一覧）
//               { type: "g", msg }               ゲームの中の手紙
//   子機 → 親機  { type: "g", msg }               ゲームの中の手紙

const Room = (function () {
  const room = {
    role: null, // null（部屋なし）/ "host"（親機）/ "client"（子機）
    code: "",
    name: "",
    names: [], // 部屋にいる人の名前（親機もふくむ）
    error: "",
  };
  let link = null; // online.js の通信
  let members = []; // 親機だけ: [{ id, name }]
  let game = null; // 今つないでいるゲームの handlers
  let opened = { id: null, sub: null }; // 親機が今開いているゲーム
  const hooks = { change: function () {}, open: function () {} };

  function changed() {
    hooks.change();
  }

  function rosterNames() {
    return [room.name + "（親機）"].concat(members.map((m) => m.name));
  }

  function sendRoster() {
    room.names = rosterNames();
    members.forEach((m) => link.sendTo(m.id, { type: "room", code: room.code, names: room.names }));
  }

  // ---------- 部屋を作る・入る・出る ----------

  function create(name) {
    leave();
    room.role = "host";
    room.name = name;
    room.code = "";
    room.error = "";
    members = [];
    link = Online.host({
      onReady: function (code) {
        room.code = code;
        room.names = rosterNames();
        changed();
      },
      onJoin: function (id, who) {
        members.push({ id: id, name: who });
        sendRoster();
        // 途中から入った人も、今のゲームを開く
        link.sendTo(id, { type: "open", id: opened.id, sub: opened.sub });
        changed();
      },
      onMessage: function (id, data) {
        if (!data || data.type !== "g" || !game) return;
        const m = members.find((x) => x.id === id);
        if (data.msg && data.msg.type === "hello") game.onJoin(id, m ? m.name : "だれか");
        else game.onMessage(id, data.msg);
      },
      onLeave: function (id) {
        members = members.filter((m) => m.id !== id);
        sendRoster();
        if (game && game.onLeave) game.onLeave(id);
        changed();
      },
      onError: function (text) {
        room.error = text;
        changed();
      },
    });
    changed();
  }

  function join(code, name) {
    leave();
    room.role = "client";
    room.name = name;
    room.code = code.toUpperCase().trim();
    room.error = "";
    room.names = [];
    link = Online.join(code, name, {
      onOpen: function () {
        changed();
      },
      onMessage: function (data) {
        if (!data) return;
        if (data.type === "room") {
          room.names = data.names;
          changed();
        } else if (data.type === "open") {
          hooks.open(data.id, data.sub);
        } else if (data.type === "g" && game) {
          game.onMessage(data.msg);
        }
      },
      onClose: function () {
        room.role = null;
        room.error = "親機との通信が切れたよ（部屋がとじられたかも）";
        if (game && game.onClose) game.onClose();
        changed();
      },
      onError: function (text) {
        room.role = null;
        room.error = text;
        changed();
      },
    });
    changed();
  }

  function leave() {
    if (link) link.close();
    link = null;
    members = [];
    game = null;
    room.role = null;
    room.code = "";
    room.names = [];
    changed();
  }

  // 親機: みんなにこのゲームを開いてもらう（id が null なら一覧にもどる）
  function openGame(id, sub) {
    opened = { id: id || null, sub: sub || null };
    if (room.role !== "host") return;
    members.forEach((m) => link.sendTo(m.id, { type: "open", id: opened.id, sub: opened.sub }));
  }

  // ---------- ゲームのファイルから使う ----------

  // 親機のゲーム用（Online.host と同じ形）
  function hostLink(handlers) {
    game = handlers;
    setTimeout(function () {
      if (game === handlers) handlers.onReady(room.code);
    }, 0);
    return {
      sendTo: function (id, msg) {
        if (link) link.sendTo(id, { type: "g", msg: msg });
      },
      close: function () {
        if (game === handlers) game = null;
      },
    };
  }

  // 子機のゲーム用（Online.join と同じ形）。親機に「このゲームに来たよ」と知らせる
  function clientLink(handlers) {
    game = handlers;
    if (link) link.send({ type: "g", msg: { type: "hello", name: room.name } });
    setTimeout(function () {
      if (game === handlers && handlers.onOpen) handlers.onOpen();
    }, 0);
    return {
      send: function (msg) {
        if (link) link.send({ type: "g", msg: msg });
      },
      close: function () {
        if (game === handlers) game = null;
      },
    };
  }

  room.create = create;
  room.join = join;
  room.leave = leave;
  room.openGame = openGame;
  room.hostLink = hostLink;
  room.clientLink = clientLink;
  room.onChange = function (fn) {
    hooks.change = fn;
  };
  room.onOpen = function (fn) {
    hooks.open = fn;
  };
  return room;
})();
