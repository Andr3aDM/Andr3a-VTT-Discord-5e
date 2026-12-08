// js/discord_transport.js — Adattatore di rete WebSocket per Discord Activity (SOLO quando ?vtt_transport=discord)
// - Sul Web normale (senza ?vtt_transport=discord) esce IMMEDIATAMENTE alla riga 7: 0 ms, 0 modifiche, 100% invisibile.
// - Non modifica il file protetto js/network.js: applica il trasporto WebSocket a NetworkManager.prototype solo in sessione Discord.
// - Supporta mappe grandi (chunking automatico 48 KB), sussurri/handout mirati per peerId, lista PG (queryRoomCharacters),
//   kickPlayer, heartbeat e riconnessione automatica.

(function () {
    'use strict';

    if (typeof window === 'undefined' || !window.location || !window.location.search.includes('vtt_transport=discord')) {
        return;
    }
    if (typeof NetworkManager === 'undefined' || !NetworkManager.prototype) {
        console.error('[DiscordTransport] NetworkManager non trovato.');
        return;
    }

    const params = new URLSearchParams(window.location.search);
    const DISCORD_ROOM = (params.get('room') || 'DISCORDROOM').toUpperCase().replace(/[^A-Z0-9-]/g, '');
    const DISCORD_NAME = (params.get('name') || '').trim();
    const DISCORD_UID = (params.get('uid') || '').trim();
    const DISCORD_ROLE = (params.get('role') || 'player').trim().toLowerCase();
    const IS_SPECTATOR = (DISCORD_ROLE === 'spectator');
    const DISCORD_WS_BASE = (params.get('ws') || '').trim();
    const DISCORD_CH_NAME = (params.get('chname') || DISCORD_ROOM).trim();

    window.VTT_DISCORD_MODE = {
        active: true,
        room: DISCORD_ROOM,
        name: DISCORD_NAME,
        userId: DISCORD_UID,
        role: DISCORD_ROLE,
        isSpectator: IS_SPECTATOR,
        wsBase: DISCORD_WS_BASE,
        channelName: DISCORD_CH_NAME
    };
    window.VTT_DISCORD_SPECTATOR = IS_SPECTATOR;

    const CHUNK_SIZE = 48000;
    const proto = NetworkManager.prototype;

    function buildWsUrl(roomKey, role, name, peerId) {
        let base = DISCORD_WS_BASE;
        if (!base) {
            const p = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            base = `${p}//${window.location.host}/discord-api/ws`;
        }
        const sep = base.includes('?') ? '&' : '?';
        return `${base}${sep}room=${encodeURIComponent(roomKey)}&role=${encodeURIComponent(role)}&name=${encodeURIComponent(name || '')}&uid=${encodeURIComponent(DISCORD_UID || '')}&peerId=${encodeURIComponent(peerId || '')}`;
    }

    function sendWsEnvelope(ws, envelope) {
        if (!ws || ws.readyState !== WebSocket.OPEN) return false;
        try {
            ws.send(JSON.stringify(envelope));
            return true;
        } catch (e) {
            console.warn('[DiscordTransport] Errore ws.send:', e);
            return false;
        }
    }

    function sendPayloadViaRelay(nm, ws, data, targetPeerId) {
        if (!ws || ws.readyState !== WebSocket.OPEN) return false;
        let jsonStr = '';
        try {
            jsonStr = JSON.stringify(data);
        } catch (e) {
            return false;
        }
        if (jsonStr.length > CHUNK_SIZE) {
            const cid = `dc_${Date.now()}_${++nm._chunkSeq}`;
            const total = Math.ceil(jsonStr.length / CHUNK_SIZE);
            for (let i = 0; i < total; i++) {
                const chunkPayload = {
                    __chunked: true,
                    id: cid,
                    idx: i,
                    total,
                    chunk: jsonStr.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)
                };
                sendWsEnvelope(ws, {
                    t: 'MSG',
                    to: targetPeerId || null,
                    d: chunkPayload
                });
            }
            return true;
        }
        return sendWsEnvelope(ws, {
            t: 'MSG',
            to: targetPeerId || null,
            d: data
        });
    }

    // ==================== DM HOST OVER WEBSOCKET RELAY ====================
    proto.hostRoom = async function (code = null, opts = {}) {
        const roomDisplay = (typeof vttRoomCode !== 'undefined')
            ? vttRoomCode.display(DISCORD_ROOM || code || 'DISCORDROOM')
            : (DISCORD_ROOM || 'DISCORDROOM');
        const roomKey = (typeof vttRoomCode !== 'undefined') ? vttRoomCode.key(roomDisplay) : roomDisplay;

        this.roomId = roomDisplay;
        this.roomLabel = (opts && opts.label) ? String(opts.label).slice(0, 60) : DISCORD_CH_NAME;
        this.mode = 'host';
        this.connections = {};
        this._noRetry = false;
        this._dcEndHandled = false;

        if (this._dcWs) {
            try { this._dcWs.close(); } catch (e) {}
            this._dcWs = null;
        }
        if (this._heartbeatTimer) {
            clearInterval(this._heartbeatTimer);
            this._heartbeatTimer = null;
        }

        const wsUrl = buildWsUrl(roomKey, 'dm', DISCORD_NAME || 'Master', 'dm');

        return new Promise((resolve, reject) => {
            let settled = false;
            const ws = new WebSocket(wsUrl);
            this._dcWs = ws;

            const timeout = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    try { ws.close(); } catch (e) {}
                    reject(new Error('Timeout connessione al relay WebSocket Discord.'));
                }
            }, 12000);

            ws.onopen = () => {
                // Attende HOST_WELCOME o ERROR (es. HOST_LOCKED) dal Worker prima di risolvere la Promise!
                if (this._heartbeatTimer) clearInterval(this._heartbeatTimer);
                this._heartbeatTimer = setInterval(() => {
                    if (this._dcWs && this._dcWs.readyState === WebSocket.OPEN) {
                        sendWsEnvelope(this._dcWs, { t: 'PING' });
                    }
                }, 15000);
            };

            ws.onerror = () => {
                if (!settled) {
                    clearTimeout(timeout);
                    settled = true;
                    this.mode = 'offline';
                    reject(new Error('Impossibile connettersi al relay WebSocket Discord.'));
                }
            };

            ws.onmessage = (ev) => {
                let msg;
                try { msg = JSON.parse(ev.data); } catch (e) { return; }
                if (!msg || !msg.t) return;

                if (msg.t === 'HOST_WELCOME') {
                    if (!settled) {
                        clearTimeout(timeout);
                        settled = true;
                        resolve(roomDisplay);
                    }
                    return;
                }
                if (msg.t === 'ERROR') {
                    if (!settled) {
                        clearTimeout(timeout);
                        settled = true;
                        this.mode = 'offline';
                        if (this._dcWs === ws) this._dcWs = null;
                        try { ws.close(); } catch (e) {}
                        const err = new Error(msg.message || 'Impossibile avviare la stanza in questo canale.');
                        err.code = msg.code || 'ERROR';
                        reject(err);
                    }
                    return;
                }

                if (msg.t === 'PEER_JOIN') {
                    const pid = msg.peerId;
                    const pname = String(msg.name || (msg.isSpectator ? 'Spettatore' : 'Giocatore')).trim();
                    const isReconnect = !!this.connections[pid];
                    this.connections[pid] = {
                        conn: {
                            open: true,
                            peer: pid,
                            send: (payload) => sendPayloadViaRelay(this, ws, payload, pid),
                            close: () => sendWsEnvelope(ws, { t: 'KICK', to: pid })
                        },
                        name: pname,
                        isSpectator: !!msg.isSpectator,
                        chunkQueue: [],
                        pumping: false
                    };
                    if (this.onConnectCallback) this.onConnectCallback(pname, pid, isReconnect);
                } else if (msg.t === 'PEER_LEAVE') {
                    const pid = msg.peerId;
                    const entry = this.connections[pid];
                    if (entry) {
                        const leftName = entry.name;
                        delete this.connections[pid];
                        if (this.onDisconnectCallback) this.onDisconnectCallback(leftName, pid);
                    }
                } else if (msg.t === 'QUERY_CHARS') {
                    const qid = msg.qid;
                    const list = (typeof this.onGetCharactersCallback === 'function')
                        ? (this.onGetCharactersCallback() || [])
                        : [];
                    sendWsEnvelope(ws, {
                        t: 'QUERY_CHARS_RESULT',
                        qid,
                        to: msg.from,
                        chars: list,
                        roomLabel: this.roomLabel || DISCORD_CH_NAME
                    });
                } else if (msg.t === 'MSG') {
                    this._handleRawData(msg.d, msg.from || 'player');
                }
            };

            ws.onclose = () => {
                if (this._heartbeatTimer) {
                    clearInterval(this._heartbeatTimer);
                    this._heartbeatTimer = null;
                }
                if (this._dcWs === ws) this._dcWs = null;
                if (!settled) {
                    clearTimeout(timeout);
                    settled = true;
                    this.mode = 'offline';
                    reject(new Error('Connessione Host chiusa dal relay Discord.'));
                }
            };
        });
    };

    // ==================== PLAYER CLIENT OVER WEBSOCKET RELAY ====================
    proto.joinRoom = async function (roomId, playerName, opts = {}) {
        const roomDisplay = (typeof vttRoomCode !== 'undefined')
            ? vttRoomCode.display(roomId || DISCORD_ROOM)
            : (roomId || DISCORD_ROOM);
        const roomKey = (typeof vttRoomCode !== 'undefined') ? vttRoomCode.key(roomDisplay) : roomDisplay;

        this.roomId = roomDisplay;
        this.playerName = String(playerName || DISCORD_NAME || 'Giocatore').trim();
        this.playerId = this.playerId || ('dc_p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7));
        this.mode = 'client';
        this._noRetry = false;
        this._dcEndHandled = false;

        if (this._dcWs) {
            try { this._dcWs.close(); } catch (e) {}
            this._dcWs = null;
        }
        if (this._heartbeatTimer) {
            clearInterval(this._heartbeatTimer);
            this._heartbeatTimer = null;
        }

        const clientRole = (IS_SPECTATOR || (opts && opts.spectator)) ? 'spectator' : 'player';
        const wsUrl = buildWsUrl(roomKey, clientRole, this.playerName, this.playerId);

        return new Promise((resolve, reject) => {
            let settled = false;
            const ws = new WebSocket(wsUrl);
            this._dcWs = ws;

            const timeout = setTimeout(() => {
                if (!settled) {
                    settled = true;
                    try { ws.close(); } catch (e) {}
                    reject(new Error('Timeout connessione al Master su Discord.'));
                }
            }, 12000);

            ws.onopen = () => {
                this.hostConn = {
                    open: true,
                    send: (payload) => sendPayloadViaRelay(this, ws, payload, 'dm'),
                    close: () => { try { ws.close(); } catch (e) {} }
                };
            };

            ws.onerror = () => {
                if (!settled) {
                    clearTimeout(timeout);
                    settled = true;
                    reject(new Error('Impossibile raggiungere il relay WebSocket Discord.'));
                }
            };

            ws.onmessage = (ev) => {
                let msg;
                try { msg = JSON.parse(ev.data); } catch (e) { return; }
                if (!msg || !msg.t) return;

                if (msg.t === 'WELCOME') {
                    if (!settled) {
                        clearTimeout(timeout);
                        settled = true;
                        if (this._heartbeatTimer) clearInterval(this._heartbeatTimer);
                        this._heartbeatTimer = setInterval(() => {
                            if (this._dcWs && this._dcWs.readyState === WebSocket.OPEN) {
                                sendWsEnvelope(this._dcWs, { t: 'PING' });
                            }
                        }, 15000);
                        if (this.onConnectCallback) this.onConnectCallback(this.playerName, this.playerId, false);
                        resolve(true);
                    }
                } else if (msg.t === 'ERROR') {
                    if (!settled) {
                        clearTimeout(timeout);
                        settled = true;
                        try { ws.close(); } catch (e) {}
                        reject(new Error(msg.message || 'Il Master non ha ancora avviato la stanza in questo canale Discord.'));
                    }
                } else if (msg.t === 'KICKED') {
                    this._noRetry = true;
                    this._dcEndHandled = true;
                    if (this.hostConn) this.hostConn.open = false;
                    this._handleRawData({
                        type: 'KICKED',
                        payload: { reason: msg.reason || 'Sei stato espulso dalla stanza dal Master.' }
                    }, 'host');
                    this._emitReconnectState({ state: 'closed', reason: 'kicked' });
                    try { ws.close(); } catch (e) {}
                } else if (msg.t === 'HOST_CLOSED') {
                    this._noRetry = true;
                    this._dcEndHandled = true;
                    if (this.hostConn) this.hostConn.open = false;
                    this._handleRawData({
                        type: 'ROOM_CLOSED',
                        payload: { reason: msg.reason || 'Il Master ha terminato la sessione.' }
                    }, 'host');
                    this._emitReconnectState({ state: 'closed', reason: 'host-closed' });
                    try { ws.close(); } catch (e) {}
                } else if (msg.t === 'HOST_PAUSED') {
                    this._emitReconnectState({ state: 'lost', reason: 'host-paused' });
                } else if (msg.t === 'HOST_RESUMED') {
                    this._emitReconnectState({ state: 'reconnected', reason: 'host-resumed' });
                } else if (msg.t === 'MSG') {
                    this._handleRawData(msg.d, 'host');
                }
            };

            ws.onclose = (ev) => {
                if (this._heartbeatTimer) {
                    clearInterval(this._heartbeatTimer);
                    this._heartbeatTimer = null;
                }
                if (this.hostConn) this.hostConn.open = false;
                if (!settled) {
                    clearTimeout(timeout);
                    settled = true;
                    reject(new Error('Connessione chiusa dal relay Discord.'));
                } else if (!this._dcEndHandled && ev && typeof ev.reason === 'string') {
                    if (/Kicked/i.test(ev.reason)) {
                        this._noRetry = true;
                        this._dcEndHandled = true;
                        this._handleRawData({ type: 'KICKED', payload: { reason: 'Sei stato espulso dalla stanza dal Master.' } }, 'host');
                        this._emitReconnectState({ state: 'closed', reason: 'kicked' });
                        return;
                    }
                    if (/Host closed|Host disconnected/i.test(ev.reason)) {
                        this._noRetry = true;
                        this._dcEndHandled = true;
                        this._handleRawData({ type: 'ROOM_CLOSED', payload: { reason: 'Il Master ha terminato la sessione.' } }, 'host');
                        this._emitReconnectState({ state: 'closed', reason: 'host-closed' });
                        return;
                    }
                }
                if (settled && !this._noRetry && this.mode === 'client') {
                    this._emitReconnectState({ state: 'lost', reason: 'ws-closed' });
                }
            };
        });
    };

    // ==================== QUERY PERSONAGGI DISPONIBILI ====================
    proto.queryRoomCharacters = async function (roomId) {
        const roomDisplay = (typeof vttRoomCode !== 'undefined')
            ? vttRoomCode.display(roomId || DISCORD_ROOM)
            : (roomId || DISCORD_ROOM);
        const roomKey = (typeof vttRoomCode !== 'undefined') ? vttRoomCode.key(roomDisplay) : roomDisplay;
        const qid = 'q_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        const wsUrl = buildWsUrl(roomKey, 'query', '', qid);

        return new Promise((resolve) => {
            let done = false;
            const ws = new WebSocket(wsUrl);
            const finish = (val) => {
                if (done) return;
                done = true;
                clearTimeout(timer);
                try { ws.close(); } catch (e) {}
                resolve(Array.isArray(val) ? val : []);
            };
            const timer = setTimeout(() => finish([]), 5000);

            ws.onopen = () => {
                sendWsEnvelope(ws, { t: 'QUERY_CHARS', qid });
            };
            ws.onmessage = (ev) => {
                try {
                    const msg = JSON.parse(ev.data);
                    if (msg && msg.t === 'QUERY_CHARS_RESULT') {
                        finish(Array.isArray(msg.chars) ? msg.chars : []);
                    } else if (msg && msg.t === 'ERROR') {
                        finish([]);
                    }
                } catch (e) {}
            };
            ws.onerror = () => finish([]);
        });
    };

    // ==================== INVIO / BROADCAST / CHIUSURA / KICK ====================
    proto.send = function (data, targetPeerId = null) {
        if (!data) return;
        if (this.mode === 'host') {
            if (!this._dcWs || this._dcWs.readyState !== WebSocket.OPEN) return;
            if (targetPeerId && targetPeerId !== 'local') {
                if (!this.connections[targetPeerId] || !this.connections[targetPeerId].conn || !this.connections[targetPeerId].conn.open) {
                    return;
                }
                sendPayloadViaRelay(this, this._dcWs, data, targetPeerId);
                return;
            }
            if (targetPeerId === 'local') return;
            sendPayloadViaRelay(this, this._dcWs, data, null);
        } else if (this.mode === 'client') {
            if (!this._dcWs || this._dcWs.readyState !== WebSocket.OPEN) return;
            sendPayloadViaRelay(this, this._dcWs, data, 'dm');
        }
    };

    proto.broadcast = function (data, targetPeerId = null) {
        return this.send(data, targetPeerId);
    };

    proto.closeRoom = function () {
        this._noRetry = true;
        if (this._heartbeatTimer) {
            clearInterval(this._heartbeatTimer);
            this._heartbeatTimer = null;
        }
        if (this._dcWs) {
            const wsToClose = this._dcWs;
            this._dcWs = null;
            if (this.mode === 'host') {
                sendWsEnvelope(wsToClose, { t: 'HOST_CLOSE' });
                setTimeout(() => { try { wsToClose.close(); } catch (e) {} }, 80);
            } else {
                try { wsToClose.close(); } catch (e) {}
            }
        }
        this.connections = {};
        if (this.hostConn) this.hostConn.open = false;
        this.mode = 'offline';
    };

    proto.kickPlayer = function (identifier) {
        if (this.mode !== 'host' || !this._dcWs) return false;
        let pid = this.connections[identifier] ? identifier : null;
        if (!pid) {
            const low = String(identifier || '').trim().toLowerCase();
            for (const k of Object.keys(this.connections)) {
                if (String(this.connections[k].name || '').trim().toLowerCase() === low) {
                    pid = k;
                    break;
                }
            }
        }
        if (!pid) return false;
        sendWsEnvelope(this._dcWs, { t: 'KICK', to: pid });
        const leftName = this.connections[pid].name;
        delete this.connections[pid];
        if (this.onDisconnectCallback) this.onDisconnectCallback(leftName, pid);
        return true;
    };

    proto.retryNow = function () {
        if (this.mode === 'client' && this.roomId && this.playerName) {
            return this.joinRoom(this.roomId, this.playerName).catch(() => {});
        }
    };

    // ==================== ADATTAMENTO UX LEGGERO DENTRO DISCORD ====================
    document.addEventListener('DOMContentLoaded', () => {
        const isDmPage = !!document.getElementById('dm-floating-tools');

        if (isDmPage) {
            // Precompila e blocca visivamente il codice stanza sul canale Discord corrente
            const codeInp = document.getElementById('campaign-room-code');
            if (codeInp) {
                codeInp.value = DISCORD_ROOM;
                codeInp.title = `Canale Discord: ${DISCORD_CH_NAME}`;
            }

            const statusEl = document.getElementById('online-status');
            if (statusEl) {
                statusEl.innerHTML = `<span style="color:#a5b4fc; font-weight:bold;">🟣 Discord: ${DISCORD_CH_NAME}</span><br><span style="font-size:11px; color:#aaa;">Seleziona una campagna e premi «Avvia Stanza»</span>`;
            }
        } else {
            // Lato Giocatore o Spettatore dentro Discord
            const roomInp = document.getElementById('login-room');
            const nameInp = document.getElementById('login-name');

            if (roomInp) {
                roomInp.value = DISCORD_ROOM;
                roomInp.readOnly = true;
                roomInp.style.borderColor = '#5865f2';
                roomInp.style.color = '#c7d2fe';
                roomInp.title = `Canale Vocale Discord: ${DISCORD_CH_NAME}`;
            }
            if (nameInp && DISCORD_NAME) {
                nameInp.value = DISCORD_NAME;
            }

            if (IS_SPECTATOR) {
                // Spettatore: salta la tendina PG e si connette subito in sola lettura pura!
                const overlay = document.getElementById('login-overlay');
                if (overlay) overlay.style.display = 'none';
                setTimeout(async () => {
                    const net = (typeof window.network !== 'undefined' && window.network) || (typeof network !== 'undefined' ? network : null);
                    if (!net) return;
                    try {
                        const specName = DISCORD_NAME || 'Spettatore';
                        await net.joinRoom(DISCORD_ROOM, specName, { spectator: true });
                        if (window.engine) window.engine.localPlayerName = specName;
                        if (typeof window.updatePlayerRoleAndUI === 'function') window.updatePlayerRoleAndUI();
                        net.send({ type: 'PLAYER_READY', name: specName, isSpectator: true });
                    } catch (err) {
                        if (overlay) overlay.style.display = 'flex';
                        const st = document.getElementById('login-status');
                        if (st) st.textContent = (err && err.message) ? err.message : 'Impossibile collegarsi come Spettatore.';
                    }
                }, 120);
            } else {
                // Avvia la ricerca automatica dei PG della campagna dopo il setup di player.js
                setTimeout(() => {
                    if (roomInp) {
                        roomInp.dispatchEvent(new Event('input', { bubbles: true }));
                    }
                }, 350);
            }
        }
    });
})();
