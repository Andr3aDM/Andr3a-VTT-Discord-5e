// js/theme_skins.js — Selettore & Gestore Modulare Skin Grafiche per Andr3a VTT
// 100% non invasivo: zero modifiche ai file core, stato salvato in localStorage ('vtt_ui_skin'),
// sincronizzazione automatica fra Lobby Discord e iframe DM/Giocatore tramite evento 'storage'.
(function () {
    'use strict';

    const STORAGE_KEY = 'vtt_ui_skin';
    const DEFAULT_SKIN = 'discord-pro';

    const SKINS = [
        { id: 'discord-pro',    it: '🟣 Discord Pro',      en: '🟣 Discord Pro' },
        { id: 'default',        it: '⚙️ Standard',         en: '⚙️ Standard' },
        { id: 'obsidian-gold',  it: '🌑 Ossidiana & Oro',  en: '🌑 Obsidian Gold' },
        { id: 'mimic-grimoire', it: '📜 Grimorio Mimic',   en: '📜 Mimic Grimoire' },
        { id: 'astral-aether',  it: '🔮 Arcano Astrale',   en: '🔮 Astral Aether' },
        { id: 'emerald-warden', it: '🌲 Smeraldo Silvano', en: '🌲 Emerald Warden' },
        { id: 'slate-tactical', it: '⚡ Minimal Tattico',  en: '⚡ Tactical Slate' }
    ];

    const VALID_IDS = new Set(SKINS.map(s => s.id));

    function isEnglish() {
        try { return localStorage.getItem('vtt_lang') === 'en'; } catch (e) { return false; }
    }

    function getSkin() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved && VALID_IDS.has(saved)) return saved;
        } catch (e) {}
        return DEFAULT_SKIN;
    }

    function applySkin(skinId) {
        const id = VALID_IDS.has(skinId) ? skinId : DEFAULT_SKIN;
        document.documentElement.setAttribute('data-vtt-skin', id);
        if (document.body) {
            document.body.setAttribute('data-vtt-skin', id);
        }
        document.querySelectorAll('.vtt-skin-select').forEach(sel => {
            if (sel.value !== id) sel.value = id;
        });
        return id;
    }

    function setSkin(skinId) {
        const id = applySkin(skinId);
        try { localStorage.setItem(STORAGE_KEY, id); } catch (e) {}
        return id;
    }

    function buildSelectElement(idAttr) {
        const sel = document.createElement('select');
        if (idAttr) sel.id = idAttr;
        sel.className = 'vtt-skin-select';
        const en = isEnglish();
        sel.title = en ? 'Interface visual skin' : 'Tema grafico interfaccia';
        sel.setAttribute('aria-label', sel.title);
        const cur = getSkin();
        SKINS.forEach(sk => {
            const opt = document.createElement('option');
            opt.value = sk.id;
            opt.textContent = en ? sk.en : sk.it;
            if (sk.id === cur) opt.selected = true;
            sel.appendChild(opt);
        });
        sel.addEventListener('change', () => setSkin(sel.value));
        return sel;
    }

    function mountSelectors() {
        // 1. DM Console (index.html): micro-riga pulita subito sotto #dm-header-bar
        //    (lascia 100% intatti Andr3a VTT, ◀ Riduci e 🇮🇹 IT senza overflow!)
        const dmHeader = document.getElementById('dm-header-bar');
        if (dmHeader && dmHeader.parentNode && !document.getElementById('vtt-skin-dm-row')) {
            const row = document.createElement('div');
            row.id = 'vtt-skin-dm-row';
            row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:6px; font-size:11px;';
            const lbl = document.createElement('span');
            lbl.textContent = isEnglish() ? '🎨 Theme:' : '🎨 Tema:';
            lbl.style.cssText = 'font-weight:700; opacity:0.85; white-space:nowrap;';
            const sel = buildSelectElement('vtt-skin-select');
            sel.style.flex = '1';
            sel.style.maxWidth = 'none';
            row.appendChild(lbl);
            row.appendChild(sel);
            dmHeader.parentNode.insertBefore(row, dmHeader.nextSibling);
        }

        // 2. Player Toolbar (player.html): prima del pulsante chiudi toolbar (#pbtn-close-toolbar)
        const playerToolbar = document.getElementById('player-toolbar');
        if (playerToolbar && !document.getElementById('vtt-skin-select-player')) {
            const sel = buildSelectElement('vtt-skin-select-player');
            sel.style.height = '26px';
            sel.style.marginLeft = '4px';
            const closeBtn = document.getElementById('pbtn-close-toolbar');
            if (closeBtn && closeBtn.parentNode === playerToolbar) {
                playerToolbar.insertBefore(sel, closeBtn);
            } else {
                playerToolbar.appendChild(sel);
            }
        }

        // 3. Lobby Discord (discord.html): riga compatta sopra i link legali
        const lobbyScreen = document.getElementById('lobby-screen');
        if (lobbyScreen) {
            document.body.classList.add('vtt-lobby-page');
            const card = lobbyScreen.querySelector('.lobby-card');
            if (card && !document.getElementById('vtt-skin-select-lobby')) {
                const row = document.createElement('div');
                row.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:8px; font-size:11.5px; opacity:0.92;';
                const lbl = document.createElement('span');
                lbl.textContent = isEnglish() ? '🎨 Interface theme:' : '🎨 Tema grafico:';
                lbl.style.fontWeight = '600';
                const sel = buildSelectElement('vtt-skin-select-lobby');
                sel.style.maxWidth = '170px';
                sel.style.height = '26px';
                row.appendChild(lbl);
                row.appendChild(sel);
                const legal = card.querySelector('.legal-links');
                if (legal) card.insertBefore(row, legal);
                else card.appendChild(row);
            }
        }
    }

    // Applicazione immediata (zero flash visivo al caricamento!)
    applySkin(getSkin());

    // Sincronizza in tempo reale tra Lobby, DM e Player
    window.addEventListener('storage', (e) => {
        if (e && e.key === STORAGE_KEY) applySkin(getSkin());
    });

    function init() {
        applySkin(getSkin());
        mountSelectors();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    window.vttSkins = {
        DEFAULT_SKIN,
        STORAGE_KEY,
        list: () => SKINS.map(s => ({ ...s })),
        get: getSkin,
        set: setSkin,
        apply: applySkin
    };
})();
