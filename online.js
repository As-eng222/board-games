// online.js - オンライン対戦の部品（どのゲームでも使える）
//
// しくみ:
//   ・「親機」が部屋を作る。部屋コード（4文字）が出る
//   ・「子機」は部屋コードを入れて親機につながる
//   ・ゲームを進めるのは親機だけ。子機は「押したこと」を親機に送り、親機から届いた画面の状態を描くだけ
// 端末どうしは WebRTC（ブラウザどうしで直接話す仕組み）でつながる。
// つなぐときの「待ち合わせ」には PeerJS という無料の公開サービスを使う（index.html で読み込んでいる）。
// Python でいうと、ソケット通信のサーバー（親機）とクライアント（子機）に近い。

const Online = (function () {
  const PREFIX = "bg-family-app-"; // 部屋の名前の頭につける（ほかのアプリとぶつからないように）
  const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // まちがえやすい I・O・0・1 は使わない

  function makeCode() {
    let code = "";
    for (let i = 0; i < 4; i++) code += LETTERS[Math.floor(Math.random() * LETTERS.length)];
    return code;
  }

  function available() {
    return typeof Peer !== "undefined";
  }

  // 親機になる。
  //   handlers.onReady(code)              部屋ができた
  //   handlers.onJoin(id, name)           子機が入ってきた
  //   handlers.onMessage(id, message)     子機から届いた
  //   handlers.onLeave(id)                子機が切れた
  //   handlers.onError(text)
  // 返すもの: { sendTo(id, message), close() }
  function host(handlers) {
    const code = makeCode();
    const peer = new Peer(PREFIX + code);
    const conns = {};
    peer.on("open", function () {
      handlers.onReady(code);
    });
    peer.on("connection", function (conn) {
      conn.on("data", function (data) {
        if (data && data.type === "hello") {
          conns[conn.peer] = conn;
          handlers.onJoin(conn.peer, String(data.name || "").slice(0, 10) || "だれか");
        } else if (conns[conn.peer]) {
          handlers.onMessage(conn.peer, data);
        }
      });
      conn.on("close", function () {
        delete conns[conn.peer];
        handlers.onLeave(conn.peer);
      });
    });
    peer.on("error", function (err) {
      handlers.onError("通信エラー: " + err.type);
    });
    return {
      sendTo: function (id, message) {
        if (conns[id] && conns[id].open) conns[id].send(message);
      },
      close: function () {
        peer.destroy();
      },
    };
  }

  // 子機として部屋に入る。
  //   handlers.onOpen()            つながった
  //   handlers.onMessage(message)  親機から届いた
  //   handlers.onClose()           切れた
  //   handlers.onError(text)
  // 返すもの: { send(message), close() }
  function join(code, name, handlers) {
    const peer = new Peer();
    let conn = null;
    peer.on("open", function () {
      conn = peer.connect(PREFIX + code.toUpperCase().trim(), { reliable: true });
      conn.on("open", function () {
        conn.send({ type: "hello", name: name });
        handlers.onOpen();
      });
      conn.on("data", function (data) {
        handlers.onMessage(data);
      });
      conn.on("close", function () {
        handlers.onClose();
      });
    });
    peer.on("error", function (err) {
      if (err.type === "peer-unavailable") handlers.onError("その部屋コードの部屋が見つからんかった");
      else handlers.onError("通信エラー: " + err.type);
    });
    return {
      send: function (message) {
        if (conn && conn.open) conn.send(message);
      },
      close: function () {
        peer.destroy();
      },
    };
  }

  return { available: available, host: host, join: join };
})();
