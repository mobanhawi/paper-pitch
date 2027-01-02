/* Cairo Print Arcade — Reusable WebSocket Room Client */
(function () {
  const PING_INTERVAL_MS = 25000;
  const BASE_BACKOFF_MS = 800;
  const MAX_BACKOFF_MS = 12000;

  function storageKey(gameId, code) {
    return `cairo_room_token:${String(gameId || "game")}:${String(code || "global").toUpperCase()}`;
  }

  function randomToken() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }

  function getOrCreateToken(gameId, code) {
    const key = storageKey(gameId, code);
    try {
      const existing = sessionStorage.getItem(key);
      if (existing && existing.length >= 8) return existing;
      const fresh = randomToken();
      sessionStorage.setItem(key, fresh);
      return fresh;
    } catch {
      return randomToken();
    }
  }

  function persistToken(gameId, code, token) {
    if (!token) return;
    try {
      sessionStorage.setItem(storageKey(gameId, code), String(token));
    } catch {
      // Ignore storage errors
    }
  }

  async function createRoom(gameId, payload = {}) {
    const resp = await fetch(`/api/games/${encodeURIComponent(gameId)}/rooms`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {}),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.error || data.message || `Failed to create room (${resp.status})`);
    }
    return data;
  }

  async function getRoomInfo(gameId, code) {
    const cleanCode = String(code || "").trim().toUpperCase();
    const resp = await fetch(`/api/games/${encodeURIComponent(gameId)}/rooms/${encodeURIComponent(cleanCode)}`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(data.error || data.message || `Room not found (${resp.status})`);
    }
    return data;
  }

  function createConnection() {
    let ws = null;
    let pingTimer = null;
    let reconnectTimer = null;
    let manualClose = false;
    let attempt = 0;
    let currentOpts = null;

    function clearTimers() {
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    }

    function emitStatus(status, detail) {
      try {
        currentOpts?.onStatus?.(status, detail);
      } catch {
        // Never break socket lifecycle from listener errors
      }
    }

    function startPing() {
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          send({ type: "ping" });
        }
      }, PING_INTERVAL_MS);
    }

    function buildWsUrl(opts) {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const cleanCode = encodeURIComponent(String(opts.code || "").trim().toUpperCase());
      const params = new URLSearchParams();
      if (opts.token) params.set("token", opts.token);
      if (opts.name) params.set("name", opts.name);
      if (opts.lang) params.set("lang", opts.lang);
      return `${proto}//${window.location.host}/api/games/${encodeURIComponent(opts.gameId)}/rooms/${cleanCode}/ws?${params.toString()}`;
    }

    function openSocket() {
      if (!currentOpts || manualClose) return;
      clearTimers();

      if (ws) {
        try {
          ws.onopen = null;
          ws.onmessage = null;
          ws.onerror = null;
          ws.onclose = null;
          ws.close();
        } catch {
          // Ignore close errors
        }
        ws = null;
      }

      emitStatus(attempt === 0 ? "connecting" : "reconnecting", { attempt });

      let socket;
      try {
        socket = new WebSocket(buildWsUrl(currentOpts));
      } catch (err) {
        scheduleReconnect(err);
        return;
      }
      ws = socket;

      socket.onopen = () => {
        if (ws !== socket) return;
        attempt = 0;
        startPing();
        emitStatus("open");
      };

      socket.onmessage = (evt) => {
        if (ws !== socket) return;
        let msg = null;
        try {
          msg = JSON.parse(evt.data);
        } catch {
          return;
        }
        if (msg && msg.type === "pong") return;
        try {
          currentOpts?.onMessage?.(msg);
        } catch {
          // Isolate handler errors
        }
      };

      socket.onerror = () => {
        // onclose handles reconnect
      };

      socket.onclose = (evt) => {
        if (ws !== socket) return;
        clearTimers();
        ws = null;
        if (manualClose) {
          emitStatus("closed", { code: evt?.code, manual: true });
          return;
        }
        if (evt && (evt.code === 4004 || evt.code === 4003)) {
          emitStatus("fatal", { code: evt.code, reason: evt.reason || "" });
          return;
        }
        scheduleReconnect({ code: evt?.code, reason: evt?.reason || "" });
      };
    }

    function scheduleReconnect(detail) {
      if (manualClose || !currentOpts) return;
      attempt += 1;
      const delay = Math.min(MAX_BACKOFF_MS, Math.round(BASE_BACKOFF_MS * Math.pow(1.65, attempt - 1)));
      emitStatus("reconnecting", { attempt, delayMs: delay, ...(detail || {}) });
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        openSocket();
      }, delay);
    }

    function connect(opts) {
      const code = String(opts?.code || "").trim().toUpperCase();
      if (!opts?.gameId || !code) {
        throw new Error("gameId and code are required to connect");
      }
      const token = opts.token || getOrCreateToken(opts.gameId, code);
      persistToken(opts.gameId, code, token);
      manualClose = false;
      attempt = 0;
      currentOpts = { ...opts, code, token };
      openSocket();
      return { token, code };
    }

    function send(obj) {
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      try {
        ws.send(JSON.stringify(obj));
        return true;
      } catch {
        return false;
      }
    }

    function updateMeta(patch = {}) {
      if (!currentOpts) return;
      currentOpts = { ...currentOpts, ...patch };
    }

    function disconnect() {
      manualClose = true;
      clearTimers();
      if (ws) {
        try {
          ws.onopen = null;
          ws.onmessage = null;
          ws.onerror = null;
          ws.onclose = null;
          ws.close(1000, "client_leave");
        } catch {
          // Ignore
        }
        ws = null;
      }
      emitStatus("closed", { manual: true });
    }

    function isOpen() {
      return Boolean(ws && ws.readyState === WebSocket.OPEN);
    }

    return { connect, send, updateMeta, disconnect, isOpen };
  }

  // Expose singleton-style helpers plus factory for multiple concurrent sockets
  const defaultConn = createConnection();

  window.CairoGamesRoomClient = {
    createRoom,
    getRoomInfo,
    getOrCreateToken,
    persistToken,
    createConnection,
    connect: defaultConn.connect,
    send: defaultConn.send,
    updateMeta: defaultConn.updateMeta,
    disconnect: defaultConn.disconnect,
    isOpen: defaultConn.isOpen,
  };
})();
