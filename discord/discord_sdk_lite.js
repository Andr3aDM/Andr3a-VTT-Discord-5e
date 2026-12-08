// discord/discord_sdk_lite.js — Client leggero per Discord Embedded App SDK (zero dipendenze, zero bundler)
// Implementa l'handshake RPC ufficiale postMessage di Discord Activity (frame_id, instance_id, AUTHORIZE, AUTHENTICATE, GET_CHANNEL)
// e rileva automaticamente se la pagina è aperta fuori da Discord (Modalità Test Locale).

(function () {
    'use strict';

    const OPCODES = {
        HANDSHAKE: 0,
        FRAME: 1,
        CLOSE: 2,
        HELLO: 3
    };

    function genNonce() {
        if (window.crypto && typeof window.crypto.randomUUID === 'function') {
            return window.crypto.randomUUID();
        }
        return 'n_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
    }

    function isRunningInsideDiscord() {
        try {
            const sp = new URLSearchParams(window.location.search);
            return !!(sp.get('frame_id') && sp.get('instance_id') && window.parent && window.parent !== window);
        } catch (e) {
            return false;
        }
    }

    class DiscordSdkLite {
        constructor(clientId) {
            this.clientId = String(clientId || '').trim();
            const sp = new URLSearchParams(window.location.search);
            this.frameId = sp.get('frame_id') || '';
            this.instanceId = sp.get('instance_id') || '';
            this.channelId = sp.get('channel_id') || '';
            this.guildId = sp.get('guild_id') || '';
            this.platform = sp.get('platform') || 'desktop';
            this._pending = new Map();
            this._readyResolve = null;
            this._readyPromise = new Promise(res => { this._readyResolve = res; });
            this._boundHandler = (ev) => this._onMessage(ev);
        }

        _send(opcode, data) {
            window.parent.postMessage([opcode, data], '*');
        }

        _onMessage(ev) {
            if (!Array.isArray(ev.data) || ev.data.length < 2) return;
            const [opcode, payload] = ev.data;
            if (opcode === OPCODES.CLOSE) {
                console.warn('[DiscordSDK] Connessione RPC chiusa:', payload);
                return;
            }
            if (opcode !== OPCODES.FRAME || !payload) return;

            if (payload.cmd === 'DISPATCH' && payload.evt === 'READY') {
                if (this._readyResolve) {
                    this._readyResolve(payload.data || {});
                    this._readyResolve = null;
                }
                return;
            }

            if (payload.nonce && this._pending.has(payload.nonce)) {
                const { resolve, reject, timer } = this._pending.get(payload.nonce);
                this._pending.delete(payload.nonce);
                clearTimeout(timer);
                if (payload.evt === 'ERROR') {
                    reject(new Error((payload.data && payload.data.message) || 'Discord RPC error'));
                } else {
                    resolve(payload.data);
                }
            }
        }

        async ready(timeoutMs = 12000) {
            window.addEventListener('message', this._boundHandler);
            this._send(OPCODES.HANDSHAKE, {
                v: 1,
                encoding: 'json',
                client_id: this.clientId,
                frame_id: this.frameId
            });
            return Promise.race([
                this._readyPromise,
                new Promise((_, rej) => setTimeout(() => rej(new Error('Timeout handshake Discord Activity')), timeoutMs))
            ]);
        }

        command(cmd, args, timeoutMs = 15000) {
            return new Promise((resolve, reject) => {
                const nonce = genNonce();
                const timer = setTimeout(() => {
                    this._pending.delete(nonce);
                    reject(new Error(`Timeout comando Discord: ${cmd}`));
                }, timeoutMs);
                this._pending.set(nonce, { resolve, reject, timer });
                this._send(OPCODES.FRAME, { cmd, args: args || {}, nonce });
            });
        }

        async authorizeAndAuthenticate(apiBase) {
            const authRes = await this.command('AUTHORIZE', {
                client_id: this.clientId,
                response_type: 'code',
                state: '',
                prompt: 'none',
                scope: ['identify']
            }, 25000);

            const code = authRes && authRes.code;
            if (!code) throw new Error('Codice OAuth2 Discord mancante');

            const tokenUrl = String(apiBase || '/discord-api').replace(/\/+$/, '') + '/token';
            const resp = await fetch(tokenUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code })
            });
            if (!resp.ok) {
                const errTxt = await resp.text().catch(() => '');
                throw new Error(`Scambio token OAuth2 fallito (${resp.status}): ${errTxt}`);
            }
            const tokData = await resp.json();
            if (!tokData || !tokData.access_token) {
                throw new Error('access_token non ricevuto dal micro-server');
            }

            const auth = await this.command('AUTHENTICATE', {
                access_token: tokData.access_token
            });

            let channelName = '';
            if (this.channelId) {
                try {
                    const ch = await this.command('GET_CHANNEL', { channel_id: this.channelId }, 5000);
                    if (ch && ch.name) channelName = ch.name;
                } catch (e) {}
            }

            const user = (auth && auth.user) || {};
            const displayName = user.global_name || user.username || 'Giocatore';
            const avatarUrl = (user.id && user.avatar)
                ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128`
                : '';

            return {
                userId: user.id || '',
                displayName,
                username: user.username || displayName,
                avatarUrl,
                channelId: this.channelId || this.instanceId || 'DISCORD-ROOM',
                channelName: channelName || 'Canale Vocale Discord',
                guildId: this.guildId || ''
            };
        }
    }

    window.VTTDiscordSdk = {
        isRunningInsideDiscord,
        DiscordSdkLite
    };
})();
