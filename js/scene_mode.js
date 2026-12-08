// js/scene_mode.js
// Core Andr3a VTT — Modalità «Scena / Teatro della Mente» (Scaletta Fascia 2 #2.5)
// Modulo 100% isolato, 0 file protetti toccati, 0 WebGL, 0% CPU a riposo, 0 byte in STATE_SYNC.
//
// Scelte concordate con l'utente (29/11/2026):
//  - Stile A (Palco Cinematografico + Finestra Scheda reale galleggiante sopra la Scena).
//  - Sistema attivo: 5ª Edizione (5e SRD 5.2.1).
//  - Primo Piano (Spotlight) multiplo: 1, 2 o più PG/PNG contemporaneamente.
//  - Cassetto rapido «Area Segreta» dentro la Scena: schiera PNG/Mostri in 1 clic e rimandali in Area Segreta.
//  - Schede reali sempre accessibili in 1 clic sia sul Master (PG/PNG/Mostri/Malvagi) sia sul Giocatore (PC/Tablet).
//  - Vista TV (?mode=tv) pulita e priva di pulsanti.

(function () {
    'use strict';

    const isDmPage = () => !!document.getElementById('dm-tool-rail') || !!document.getElementById('sidebar');
    const isTvPage = () => {
        try {
            return new URLSearchParams(window.location.search).get('mode') === 'tv';
        } catch (e) {
            return false;
        }
    };

    const tr = (key) => (typeof window.t === 'function' ? window.t(key) : key);

    const GRID_COLS = [10, 30, 50, 70, 90];
    const GRID_ROWS = [19, 50, 81];

    const state = {
        active: false,
        title: '',
        subtitle: '',
        bgFit: 'cover',     // 'cover' | 'contain'
        spotlightIds: [],   // array di token.id in Primo Piano (anche più PG/PNG!)
        positions: {}       // { [tokenId]: { x: 10..90, y: 16..84 } } coordinate % sulla griglia invisibile
    };

    let stageEl = null;
    let secretDrawerOpen = false;
    let refreshRaf = null;
    let styleInjected = false;
    let activeCardDrag = null; // stato trascinamento carta sul Master (null a riposo)

    function getEng() {
        if (typeof engine !== 'undefined' && engine) return engine;
        if (window.engine) return window.engine;
        return null;
    }

    function getSysId() {
        try {
            if (window.systemManager && typeof window.systemManager.getActiveSystemId === 'function') {
                return window.systemManager.getActiveSystemId() || 'dnd5e';
            }
        } catch (e) {}
        return 'dnd5e';
    }

    const NON_PG_CATS = new Set(['png', 'mostri', 'vari', 'evocazioni']);

    function isPcToken(tok) {
        if (!tok || tok.isEvocation || tok.statblock) return false;
        if (tok.category && NON_PG_CATS.has(String(tok.category).toLowerCase())) return false;
        if (typeof window.isPlayableCharacterToken === 'function') {
            try { return !!window.isPlayableCharacterToken(tok); } catch (e) {}
        }
        if (tok.category === 'personaggi') return true;
        if (tok.pcSheet || tok.hasPcSheet) return true;
        if (Array.isArray(tok.owners) && tok.owners.length > 0) return true;
        return false;
    }

    function isOwnedByLocalPlayer(tok) {
        if (!tok) return false;
        if (typeof isTokenOwnedByLocalPlayer === 'function') {
            try { return !!isTokenOwnedByLocalPlayer(tok); } catch (e) {}
        }
        try {
            const pname = (typeof network !== 'undefined' && network && network.playerName)
                ? String(network.playerName).trim().toLowerCase()
                : '';
            if (!pname) return false;
            if (tok.owner && String(tok.owner).trim().toLowerCase() === pname) return true;
            if (Array.isArray(tok.owners)) {
                return tok.owners.some(o => String(o).trim().toLowerCase() === pname);
            }
        } catch (e) {}
        return false;
    }

    function getTokenImgSrc(tok) {
        if (!tok) return '';
        if (tok.imageObj && tok.imageObj.src) return tok.imageObj.src;
        if (typeof tok.src === 'string' && tok.src) return tok.src;
        return '';
    }

    function getBgSrc() {
        const eng = getEng();
        if (eng && eng.mapImage && eng.mapImage.src) return eng.mapImage.src;
        if (typeof currentMapBase64 !== 'undefined' && currentMapBase64) return currentMapBase64;
        return '';
    }

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function initialsOf(name) {
        const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
        if (parts.length === 0) return '?';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[1][0]).toUpperCase();
    }

    function colorHash(str) {
        const palette = ['#1d4ed8', '#065f46', '#6d28d9', '#9a3412', '#0f766e', '#991b1b', '#3730a3', '#854d0e'];
        let h = 0;
        const s = String(str || '');
        for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
        return palette[Math.abs(h) % palette.length];
    }

    function injectStylesOnce() {
        if (styleInjected) return;
        styleInjected = true;
        const css = document.createElement('style');
        css.id = 'vtt-scene-mode-styles';
        css.textContent = `
#vtt-scene-stage {
    position: absolute;
    inset: 0;
    z-index: 60;
    display: none;
    flex-direction: column;
    justify-content: space-between;
    overflow: hidden;
    background: radial-gradient(ellipse at 50% 40%, #1e293b 0%, #0b1019 65%, #05080f 100%);
    color: #f8fafc;
    font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    user-select: none;
    -webkit-user-select: none;
}
#vtt-scene-stage.active { display: flex; }
#vtt-scene-bg {
    position: absolute;
    inset: 0;
    background-position: center;
    background-repeat: no-repeat;
    background-size: cover;
    transition: background-image 0.3s ease;
    pointer-events: none;
}
#vtt-scene-stage.bg-contain #vtt-scene-bg {
    background-size: contain;
    background-color: #05080f;
}
#vtt-scene-vignette {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: radial-gradient(ellipse at center, rgba(4, 7, 14, 0.08) 28%, rgba(4, 7, 14, 0.84) 100%);
}
#vtt-scene-inner {
    position: relative;
    z-index: 2;
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 14px 18px 18px;
    gap: 10px;
    overflow: hidden;
    box-sizing: border-box;
}
#vtt-scene-stage.is-player #vtt-scene-inner {
    padding-bottom: 94px;
}
#vtt-scene-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
}
#vtt-scene-title-box {
    background: rgba(10, 15, 28, 0.8);
    backdrop-filter: blur(6px);
    border: 1px solid rgba(251, 191, 36, 0.38);
    border-radius: 10px;
    padding: 8px 13px;
    max-width: 480px;
    min-width: 180px;
}
#vtt-scene-title-box.empty-ro { display: none; }
#vtt-scene-title-display {
    margin: 0;
    font-size: 17px;
    font-weight: 800;
    color: #fef3c7;
    text-shadow: 0 2px 6px rgba(0, 0, 0, 0.85);
    line-height: 1.2;
}
#vtt-scene-subtitle-display {
    margin: 3px 0 0;
    font-size: 12px;
    color: #cbd5e1;
    line-height: 1.3;
}
.vsm-inline-input {
    width: 100%;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 5px;
    color: #fef3c7;
    font-weight: 800;
    font-size: 15px;
    padding: 2px 5px;
    margin: 0;
    outline: none;
    box-sizing: border-box;
}
.vsm-inline-input:hover, .vsm-inline-input:focus {
    background: rgba(15, 23, 42, 0.75);
    border-color: rgba(56, 189, 248, 0.55);
}
.vsm-inline-sub {
    color: #cbd5e1;
    font-weight: 500;
    font-size: 12px;
    margin-top: 2px;
}
#vtt-scene-dm-bar {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    background: rgba(15, 23, 42, 0.9);
    backdrop-filter: blur(6px);
    border: 1px solid rgba(148, 163, 184, 0.35);
    border-radius: 10px;
    padding: 6px 8px;
}
.vsm-bar-btn {
    background: #1e293b;
    color: #f8fafc;
    border: 1px solid #475569;
    border-radius: 7px;
    padding: 5px 9px;
    font-size: 11.5px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
    line-height: 1.1;
}
.vsm-bar-btn:hover { border-color: #38bdf8; background: #293852; }
.vsm-bar-btn.purple { background: rgba(124, 58, 237, 0.42); border-color: #a855f7; color: #f3e8ff; }
.vsm-bar-btn.purple:hover { background: rgba(124, 58, 237, 0.72); }
.vsm-bar-btn.exit { background: rgba(14, 116, 144, 0.42); border-color: #38bdf8; color: #e0f2fe; }
.vsm-bar-btn.exit:hover { background: rgba(14, 116, 144, 0.72); }
.vsm-sys-pill {
    font-size: 10.5px;
    font-weight: 800;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(56, 189, 248, 0.16);
    border: 1px solid rgba(56, 189, 248, 0.4);
    color: #7dd3fc;
    white-space: nowrap;
}

/* Cassetto rapido Area Segreta */
#vtt-scene-secret-drawer {
    display: none;
    position: absolute;
    top: 64px;
    right: 18px;
    z-index: 15;
    width: 300px;
    max-width: calc(100% - 36px);
    max-height: 60%;
    background: rgba(15, 23, 42, 0.96);
    border: 1px solid #a855f7;
    border-radius: 12px;
    box-shadow: 0 12px 30px rgba(0, 0, 0, 0.75);
    flex-direction: column;
    overflow: hidden;
}
#vtt-scene-secret-drawer.open { display: flex; }
.vsm-drawer-hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 11px;
    background: rgba(124, 58, 237, 0.25);
    border-bottom: 1px solid rgba(168, 85, 247, 0.35);
    font-size: 12px;
    font-weight: 800;
    color: #f3e8ff;
}
#vtt-scene-secret-list {
    overflow-y: auto;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
}
.vsm-secret-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    background: rgba(30, 41, 59, 0.88);
    border: 1px solid #334155;
    border-radius: 8px;
}
.vsm-secret-thumb {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    overflow: hidden;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 800;
    border: 2px solid rgba(255, 255, 255, 0.2);
}
.vsm-secret-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.vsm-secret-meta { flex: 1; min-width: 0; }
.vsm-secret-name { font-size: 12px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vsm-secret-scope { font-size: 10px; color: #94a3b8; }

/* Palco libero con griglia magnetica invisibile 9x5 (coordinate %) */
#vtt-scene-board {
    position: relative;
    flex: 1;
    width: 100%;
    min-height: 260px;
    overflow: visible;
    touch-action: none;
}
#vtt-scene-lasso {
    position: absolute;
    display: none;
    pointer-events: none;
    z-index: 30;
    border: 2px dashed #38bdf8;
    background: rgba(56, 189, 248, 0.16);
    border-radius: 6px;
    box-shadow: 0 0 12px rgba(56, 189, 248, 0.25);
    box-sizing: border-box;
}
#vtt-scene-snap-guide {
    position: absolute;
    inset: 0;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.14s ease;
    z-index: 1;
}
#vtt-scene-snap-guide.visible { opacity: 1; }
.vsm-grid-dot {
    position: absolute;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: rgba(148, 163, 184, 0.42);
    transform: translate(-50%, -50%);
}
#vtt-scene-snap-target {
    position: absolute;
    width: 158px;
    height: 176px;
    border: 2px dashed rgba(56, 189, 248, 0.72);
    background: rgba(56, 189, 248, 0.1);
    border-radius: 14px;
    transform: translate(-50%, -50%);
    transition: left 0.08s ease, top 0.08s ease;
    display: none;
}

/* Carte Personaggi & PNG (Stile A — posizionamento assoluto % sulla griglia invisibile) */
.vsm-card {
    position: absolute;
    transform: translate(-50%, -50%);
    width: 156px;
    background: rgba(15, 23, 42, 0.88);
    backdrop-filter: blur(6px);
    border: 2px solid rgba(148, 163, 184, 0.38);
    border-radius: 14px;
    padding: 10px 9px 9px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    cursor: pointer;
    box-shadow: 0 10px 24px rgba(0, 0, 0, 0.58);
    transition: left 0.18s ease, top 0.18s ease, transform 0.18s ease, border-color 0.18s ease, box-shadow 0.18s ease;
    box-sizing: border-box;
    z-index: 3;
}
.vsm-card.is-draggable { cursor: grab; touch-action: none; }
.vsm-card.is-dragging {
    cursor: grabbing !important;
    transition: none !important;
    z-index: 25 !important;
    border-color: #38bdf8 !important;
    box-shadow: 0 18px 38px rgba(0, 0, 0, 0.85), 0 0 0 2px rgba(56, 189, 248, 0.55) !important;
}
.vsm-card:hover { transform: translate(-50%, -50%) translateY(-3px); border-color: #38bdf8; }
.vsm-card.is-dragging:hover { transform: translate(-50%, -50%) scale(1.03); }
.vsm-card.is-pc { width: 146px; padding: 8px; border-color: rgba(56, 189, 248, 0.55); }
.vsm-card.is-pc.is-mine { border-color: #fbbf24; box-shadow: 0 0 0 2px rgba(251, 191, 36, 0.35), 0 10px 24px rgba(0, 0, 0, 0.58); }
.vsm-card.is-npc { border-color: rgba(248, 113, 113, 0.55); }
.vsm-card.is-hidden { opacity: 0.48; border-style: dashed; border-color: #94a3b8; }
.vsm-card.is-spotlight {
    width: 188px;
    border-color: #fbbf24;
    box-shadow: 0 0 26px rgba(251, 191, 36, 0.45), 0 14px 30px rgba(0, 0, 0, 0.78);
    transform: translate(-50%, -50%);
    z-index: 6;
}
.vsm-card.is-selected {
    border-color: #38bdf8 !important;
    box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.5), 0 12px 26px rgba(0, 0, 0, 0.7);
}
.vsm-card.is-spotlight.is-selected {
    border-color: #fbbf24 !important;
    box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.65), 0 0 26px rgba(251, 191, 36, 0.45), 0 14px 30px rgba(0, 0, 0, 0.78);
}
.vsm-card.is-spotlight:hover { transform: translate(-50%, -50%) translateY(-3px); }
.vsm-empty-hint {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    background: rgba(15, 23, 42, 0.72);
    border: 1px dashed rgba(148, 163, 184, 0.4);
    border-radius: 12px;
    padding: 14px 18px;
    color: #cbd5e1;
    font-size: 12.5px;
    text-align: center;
    max-width: 400px;
}
.vsm-spot-badge {
    position: absolute;
    top: -11px;
    left: 50%;
    transform: translateX(-50%);
    background: linear-gradient(90deg, #f59e0b, #fbbf24);
    color: #111827;
    font-size: 9.5px;
    font-weight: 900;
    padding: 2px 8px;
    border-radius: 999px;
    white-space: nowrap;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.55);
}
.vsm-portrait {
    width: 72px;
    height: 72px;
    border-radius: 50%;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 24px;
    font-weight: 900;
    color: #fff;
    border: 3px solid rgba(255, 255, 255, 0.24);
    box-shadow: inset 0 0 12px rgba(0, 0, 0, 0.45);
    flex-shrink: 0;
}
.vsm-card.is-pc .vsm-portrait { width: 58px; height: 58px; font-size: 20px; }
.vsm-card.is-spotlight .vsm-portrait { width: 84px; height: 84px; font-size: 28px; border-color: #fbbf24; }
.vsm-portrait img { width: 100%; height: 100%; object-fit: cover; display: block; }
.vsm-name {
    font-weight: 800;
    font-size: 12.5px;
    text-align: center;
    line-height: 1.15;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vsm-sub {
    font-size: 10px;
    color: #94a3b8;
    text-align: center;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vsm-hp-wrap {
    width: 100%;
    height: 14px;
    background: #1e293b;
    border: 1px solid #334155;
    border-radius: 7px;
    overflow: hidden;
    position: relative;
}
.vsm-hp-fill { height: 100%; transition: width 0.2s; }
.vsm-hp-txt {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 9.5px;
    font-weight: 800;
    text-shadow: 0 1px 2px #000;
}
/* Barra a progressione secondaria */
.vsm-s7-bar {
    width: 100%;
    height: 18px;
    background: rgba(12, 14, 20, 0.94);
    border: 1.5px solid #d4af37;
    border-radius: 5px;
    display: flex;
    align-items: stretch;
    overflow: hidden;
    position: relative;
    padding: 1.5px;
    gap: 2px;
    box-sizing: border-box;
}
.vsm-s7-prefix {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 17px;
    flex-shrink: 0;
    font-size: 10px;
    border-radius: 3px;
    margin-right: 1px;
}
.vsm-s7-seg {
    flex: 1;
    position: relative;
    background: rgba(255, 255, 255, 0.08);
    border-radius: 2px;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
}
.vsm-s7-seg-fill {
    position: absolute;
    left: 0;
    top: 0;
    bottom: 0;
    transition: width 0.2s;
}
.vsm-s7-seg-lbl {
    position: relative;
    z-index: 2;
    font-size: 9.5px;
    font-weight: 800;
    line-height: 1;
    text-shadow: 0 1px 2px #000, 0 0 3px #000;
}
.vsm-s7-overlay-txt {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 10px;
    font-weight: 800;
    color: #fff;
    text-shadow: 0 1px 2px #000, 0 0 4px #000;
    pointer-events: none;
}
.vsm-conds {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 3px;
    width: 100%;
}
.vsm-cond-pill {
    font-size: 9px;
    font-weight: 700;
    padding: 1px 5px;
    border-radius: 999px;
    background: rgba(239, 68, 68, 0.24);
    border: 1px solid rgba(248, 113, 113, 0.5);
    color: #fecaca;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.vsm-actions {
    display: flex;
    gap: 4px;
    width: 100%;
    margin-top: 2px;
}
.vsm-act-btn {
    flex: 1;
    min-width: 0;
    background: #1e293b;
    color: #e2e8f0;
    border: 1px solid #475569;
    border-radius: 6px;
    padding: 4px 4px;
    font-size: 10.5px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;
    line-height: 1.1;
}
.vsm-act-btn:hover { background: #334155; border-color: #38bdf8; color: #fff; }
.vsm-act-btn.sheet { background: rgba(124, 58, 237, 0.38); border-color: #a855f7; color: #f3e8ff; flex: 1.6; }
.vsm-act-btn.sheet:hover { background: rgba(124, 58, 237, 0.7); }
.vsm-act-btn.spot-on { background: rgba(245, 158, 11, 0.32); border-color: #fbbf24; color: #fef3c7; }

#vtt-scene-player-sheet-fab {
    position: absolute;
    bottom: 76px;
    right: 18px;
    z-index: 12;
    background: linear-gradient(135deg, #7c3aed, #4f46e5);
    color: #fff;
    border: 1px solid #c4b5fd;
    border-radius: 999px;
    padding: 9px 15px;
    font-size: 13px;
    font-weight: 800;
    cursor: pointer;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.6);
    display: none;
}
#vtt-scene-player-sheet-fab:hover { filter: brightness(1.12); }
`;
        document.head.appendChild(css);
    }

    function ensureStage() {
        if (stageEl) return stageEl;
        injectStylesOnce();

        const host = document.getElementById('main-canvas-container') || document.body;
        const el = document.createElement('div');
        el.id = 'vtt-scene-stage';
        if (!isDmPage()) el.classList.add('is-player');
        if (isTvPage()) el.classList.add('is-tv');

        const dm = isDmPage();
        const tv = isTvPage();

        el.innerHTML = `
            <div id="vtt-scene-bg"></div>
            <div id="vtt-scene-vignette"></div>
            <div id="vtt-scene-inner">
                <div id="vtt-scene-header">
                    <div id="vtt-scene-title-box">
                        ${dm ? `
                            <input id="vtt-scene-title-input" class="vsm-inline-input" type="text" maxlength="90" placeholder="">
                            <input id="vtt-scene-subtitle-input" class="vsm-inline-input vsm-inline-sub" type="text" maxlength="160" placeholder="">
                        ` : `
                            <h2 id="vtt-scene-title-display"></h2>
                            <div id="vtt-scene-subtitle-display"></div>
                        `}
                    </div>
                    ${dm ? `
                        <div id="vtt-scene-dm-bar">
                            <span id="vtt-scene-sys-badge" class="vsm-sys-pill"></span>
                            <button id="vsm-btn-secret" type="button" class="vsm-bar-btn purple"></button>
                            <button id="vsm-btn-fit" type="button" class="vsm-bar-btn"></button>
                            <button id="vsm-btn-reset-pos" type="button" class="vsm-bar-btn"></button>
                            <button id="vsm-btn-clear-spot" type="button" class="vsm-bar-btn"></button>
                            <button id="vsm-btn-exit" type="button" class="vsm-bar-btn exit"></button>
                        </div>
                    ` : ''}
                </div>
                <div id="vtt-scene-board">
                    ${dm ? `<div id="vtt-scene-snap-guide"><div id="vtt-scene-snap-target"></div></div><div id="vtt-scene-lasso"></div>` : ''}
                </div>
            </div>
            ${dm ? `
                <div id="vtt-scene-secret-drawer">
                    <div class="vsm-drawer-hdr">
                        <span id="vsm-drawer-title"></span>
                        <button id="vsm-btn-close-secret" type="button" class="vsm-bar-btn" style="padding:2px 7px;">✕</button>
                    </div>
                    <div id="vtt-scene-secret-list"></div>
                </div>
            ` : ''}
            ${(!dm && !tv) ? `<button id="vtt-scene-player-sheet-fab" type="button"></button>` : ''}
        `;

        host.appendChild(el);
        stageEl = el;

        if (dm) {
            const titleIn = document.getElementById('vtt-scene-title-input');
            const subIn = document.getElementById('vtt-scene-subtitle-input');
            const commitMeta = () => {
                const nt = titleIn ? titleIn.value.trim() : '';
                const ns = subIn ? subIn.value.trim() : '';
                if (nt !== state.title || ns !== state.subtitle) {
                    state.title = nt;
                    state.subtitle = ns;
                    broadcastState();
                    markDirtySafe();
                }
            };
            [titleIn, subIn].forEach(inp => {
                if (!inp) return;
                inp.addEventListener('change', commitMeta);
                inp.addEventListener('blur', commitMeta);
                inp.addEventListener('keydown', (e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') inp.blur();
                });
            });

            document.getElementById('vsm-btn-secret')?.addEventListener('click', (e) => {
                e.stopPropagation();
                secretDrawerOpen = !secretDrawerOpen;
                renderSecretDrawer();
            });
            document.getElementById('vsm-btn-close-secret')?.addEventListener('click', (e) => {
                e.stopPropagation();
                secretDrawerOpen = false;
                renderSecretDrawer();
            });
            document.getElementById('vsm-btn-fit')?.addEventListener('click', (e) => {
                e.stopPropagation();
                state.bgFit = (state.bgFit === 'cover') ? 'contain' : 'cover';
                render();
                broadcastState();
                markDirtySafe();
            });
            document.getElementById('vsm-btn-reset-pos')?.addEventListener('click', (e) => {
                e.stopPropagation();
                resetPositions();
            });
            document.getElementById('vsm-btn-clear-spot')?.addEventListener('click', (e) => {
                e.stopPropagation();
                if (state.spotlightIds.length === 0) return;
                state.spotlightIds = [];
                render();
                broadcastState();
                markDirtySafe();
            });
            document.getElementById('vsm-btn-exit')?.addEventListener('click', (e) => {
                e.stopPropagation();
                setActive(false);
            });

            // Costruisce una sola volta i 15 puntini discreti della griglia magnetica invisibile 5x3
            const guide = document.getElementById('vtt-scene-snap-guide');
            if (guide) {
                for (let r = 0; r < GRID_ROWS.length; r++) {
                    for (let c = 0; c < GRID_COLS.length; c++) {
                        const dot = document.createElement('div');
                        dot.className = 'vsm-grid-dot';
                        dot.style.left = GRID_COLS[c] + '%';
                        dot.style.top = GRID_ROWS[r] + '%';
                        guide.appendChild(dot);
                    }
                }
            }

            // Sfondo vuoto della Scena: clic breve deseleziona, trascinamento disegna il Lazo (selezione multipla)
            const boardEl = document.getElementById('vtt-scene-board');
            if (boardEl) {
                boardEl.addEventListener('pointerdown', (e) => {
                    if (e.target !== boardEl) return;
                    if (e.button !== 0 && e.pointerType === 'mouse') return;
                    const rect = boardEl.getBoundingClientRect();
                    const lassoEl = document.getElementById('vtt-scene-lasso');
                    const startX = e.clientX;
                    const startY = e.clientY;
                    const additive = !!e.shiftKey;
                    const eng = getEng();
                    const baseIds = (additive && eng && eng.selectedTokens) ? new Set(eng.selectedTokens) : new Set();
                    let draggingLasso = false;
                    let currentIds = new Set(baseIds);

                    e.preventDefault();
                    if (boardEl.setPointerCapture) {
                        try { boardEl.setPointerCapture(e.pointerId); } catch (err) {}
                    }

                    const computeHits = (x1, y1, x2, y2) => {
                        const left = Math.min(x1, x2), right = Math.max(x1, x2);
                        const top = Math.min(y1, y2), bottom = Math.max(y1, y2);
                        const hits = new Set(baseIds);
                        const cards = boardEl.querySelectorAll('.vsm-card');
                        for (let i = 0; i < cards.length; i++) {
                            const cr = cards[i].getBoundingClientRect();
                            const hit = !(cr.right < left || cr.left > right || cr.bottom < top || cr.top > bottom);
                            const id = cards[i].dataset.tokenId;
                            if (hit && id) hits.add(id);
                            cards[i].classList.toggle('is-selected', !!(id && hits.has(id)));
                        }
                        return hits;
                    };

                    const onMove = (me) => {
                        const dx = me.clientX - startX;
                        const dy = me.clientY - startY;
                        if (!draggingLasso && Math.hypot(dx, dy) > 6) {
                            draggingLasso = true;
                            activeCardDrag = { lasso: true };
                        }
                        if (!draggingLasso) return;
                        const lx1 = Math.max(0, Math.min(rect.width, startX - rect.left));
                        const ly1 = Math.max(0, Math.min(rect.height, startY - rect.top));
                        const lx2 = Math.max(0, Math.min(rect.width, me.clientX - rect.left));
                        const ly2 = Math.max(0, Math.min(rect.height, me.clientY - rect.top));
                        if (lassoEl) {
                            lassoEl.style.display = 'block';
                            lassoEl.style.left = Math.min(lx1, lx2) + 'px';
                            lassoEl.style.top = Math.min(ly1, ly2) + 'px';
                            lassoEl.style.width = Math.abs(lx2 - lx1) + 'px';
                            lassoEl.style.height = Math.abs(ly2 - ly1) + 'px';
                        }
                        currentIds = computeHits(startX, startY, me.clientX, me.clientY);
                    };

                    const finish = (cancelled) => {
                        window.removeEventListener('pointermove', onMove);
                        window.removeEventListener('pointerup', onUp);
                        window.removeEventListener('pointercancel', onCancel);
                        if (lassoEl) lassoEl.style.display = 'none';
                        activeCardDrag = null;

                        if (cancelled) {
                            syncSelectedCardClasses();
                            return;
                        }
                        if (!draggingLasso) {
                            if (!additive) clearDmSelection();
                            return;
                        }
                        if (eng) {
                            if (eng.selectedTokens) {
                                eng.selectedTokens.clear();
                                currentIds.forEach(id => eng.selectedTokens.add(id));
                            }
                            const arr = Array.from(currentIds);
                            eng.selectedTokenId = arr.length > 0 ? arr[arr.length - 1] : null;
                            if (eng.selectedTokenId) {
                                const prim = (Array.isArray(eng.tokens) && eng.tokens.find(t => t && t.id === eng.selectedTokenId)) || null;
                                if (prim && typeof window.updateSelectedTokenControls === 'function') {
                                    window.updateSelectedTokenControls(prim);
                                }
                            } else if (typeof updateTokenControlsVisibility === 'function') {
                                updateTokenControlsVisibility(false);
                            }
                        }
                        syncSelectedCardClasses();
                    };

                    const onUp = () => finish(false);
                    const onCancel = () => finish(true);
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', onUp);
                    window.addEventListener('pointercancel', onCancel);
                });
            }
        } else if (!tv) {
            document.getElementById('vtt-scene-player-sheet-fab')?.addEventListener('click', (e) => {
                e.stopPropagation();
                if (typeof openLocalPlayerPcSheet === 'function') {
                    openLocalPlayerPcSheet();
                } else {
                    document.getElementById('pbtn-toolbar-pcsheet')?.click();
                }
            });
        }

        return stageEl;
    }

    function markDirtySafe() {
        try {
            if (isDmPage() && typeof markMapDirty === 'function' && typeof currentMapBase64 !== 'undefined' && currentMapBase64) {
                markMapDirty(true);
            }
        } catch (e) {}
    }

    function getSecretAreaData() {
        if (window._vttSecretAreaApi && typeof window._vttSecretAreaApi.getTokens === 'function') {
            return window._vttSecretAreaApi.getTokens();
        }
        return { map: [], campaign: [], encounters: [] };
    }

    function renderSecretDrawer() {
        const drawer = document.getElementById('vtt-scene-secret-drawer');
        if (!drawer) return;
        drawer.classList.toggle('open', secretDrawerOpen && state.active);
        const titleEl = document.getElementById('vsm-drawer-title');
        if (titleEl) titleEl.textContent = tr('🎩 Area Segreta → In Scena');

        const btn = document.getElementById('vsm-btn-secret');
        const data = getSecretAreaData();
        const mapList = Array.isArray(data.map) ? data.map : [];
        const encList = Array.isArray(data.encounters) ? data.encounters : [];
        const campList = Array.isArray(data.campaign) ? data.campaign : [];
        const total = mapList.length + encList.length + campList.length;
        if (btn) btn.textContent = `${tr('🎩 Area Segreta')} (${total})`;

        if (!secretDrawerOpen) return;
        const listEl = document.getElementById('vtt-scene-secret-list');
        if (!listEl) return;

        if (total === 0) {
            listEl.innerHTML = `<div style="padding:12px; text-align:center; color:#94a3b8; font-size:11.5px;">${escapeHtml(tr('Nessun token nell’Area Segreta. Parcheggia PNG o mostri nell’Area Segreta per schierarli qui in 1 clic!'))}</div>`;
            return;
        }

        const combined = []
            .concat(mapList.map(t => ({ scope: 'map', groupId: null, scopeLbl: tr('Mappa'), tok: t })))
            .concat(encList.map(e => ({ scope: 'encounter', groupId: e.groupId, groupName: e.groupName, groupColor: e.groupColor, scopeLbl: `⚔️ ${e.groupName}`, tok: e.tok })))
            .concat(campList.map(t => ({ scope: 'campaign', groupId: null, scopeLbl: tr('Campagna'), tok: t })));

        listEl.innerHTML = '';

        // Se ci sono Gruppi d'Incontro con token nascosti, mostra pulsanti rapidi "⚔️ Schiera Gruppo" in cima
        if (encList.length > 0 && window._vttSecretAreaApi && typeof window._vttSecretAreaApi.deployGroup === 'function') {
            const byGroup = new Map();
            encList.forEach(e => {
                if (!byGroup.has(e.groupId)) byGroup.set(e.groupId, { id: e.groupId, name: e.groupName, color: e.groupColor, count: 0 });
                byGroup.get(e.groupId).count++;
            });
            const grpBar = document.createElement('div');
            grpBar.style.cssText = 'display:flex; flex-wrap:wrap; gap:5px; padding-bottom:6px; margin-bottom:4px; border-bottom:1px dashed rgba(171,71,188,0.35);';
            byGroup.forEach(g => {
                const gb = document.createElement('button');
                gb.type = 'button';
                gb.className = 'vsm-bar-btn purple';
                gb.style.cssText = `padding:4px 8px; font-size:11px; border-left:3px solid ${g.color || '#ab47bc'};`;
                gb.textContent = `⚔️ ${g.name} (${g.count})`;
                gb.title = tr('Schiera tutto il gruppo in Scena e sulla Mappa');
                gb.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    window._vttSecretAreaApi.deployGroup(g.id);
                    render();
                });
                grpBar.appendChild(gb);
            });
            listEl.appendChild(grpBar);
        }

        combined.forEach(({ scope, groupId, scopeLbl, tok }) => {
            const row = document.createElement('div');
            row.className = 'vsm-secret-item';
            const src = getTokenImgSrc(tok);
            const name = tok.name || tr('Token');
            const bg = colorHash(name);

            const thumb = document.createElement('div');
            thumb.className = 'vsm-secret-thumb';
            thumb.style.background = bg;
            if (src) {
                const img = document.createElement('img');
                img.src = src;
                img.alt = name;
                thumb.appendChild(img);
            } else {
                thumb.textContent = initialsOf(name);
            }

            const meta = document.createElement('div');
            meta.className = 'vsm-secret-meta';
            meta.innerHTML = `<div class="vsm-secret-name">${escapeHtml(name)}</div><div class="vsm-secret-scope">${escapeHtml(scopeLbl)}</div>`;

            const addVis = document.createElement('button');
            addVis.type = 'button';
            addVis.className = 'vsm-bar-btn purple';
            addVis.style.padding = '4px 8px';
            addVis.textContent = tr('+ In Scena');
            addVis.title = tr('Porta subito in Scena (visibile ai giocatori)');
            addVis.addEventListener('click', (e) => {
                e.stopPropagation();
                deployFromSecret(scope, tok.id, true, groupId);
            });

            const addHid = document.createElement('button');
            addHid.type = 'button';
            addHid.className = 'vsm-bar-btn';
            addHid.style.padding = '4px 7px';
            addHid.textContent = '🙈';
            addHid.title = tr('Porta in Scena nascosto (Solo DM)');
            addHid.addEventListener('click', (e) => {
                e.stopPropagation();
                deployFromSecret(scope, tok.id, false, groupId);
            });

            row.appendChild(thumb);
            row.appendChild(meta);
            row.appendChild(addVis);
            row.appendChild(addHid);
            listEl.appendChild(row);
        });
    }

    function deployFromSecret(scope, tokenId, makeVisible, groupId) {
        if (!window._vttSecretAreaApi || typeof window._vttSecretAreaApi.deploy !== 'function') return null;
        const deployed = window._vttSecretAreaApi.deploy(scope, tokenId, groupId, makeVisible);
        if (deployed) {
            if (makeVisible && deployed.visible === false) {
                deployed.visible = true;
                const eng = getEng();
                if (eng) eng.renderTokensLayer();
                if (typeof syncState === 'function') syncState(true);
            } else if (!makeVisible && deployed.visible !== false) {
                deployed.visible = false;
                const eng = getEng();
                if (eng) eng.renderTokensLayer();
                if (typeof syncState === 'function') syncState(true);
            }
            render();
        }
        return deployed;
    }

    function syncSelectedCardClasses() {
        const eng = getEng();
        if (!stageEl || !eng) return;
        const cards = stageEl.querySelectorAll('#vtt-scene-board .vsm-card');
        for (let i = 0; i < cards.length; i++) {
            const id = cards[i].dataset.tokenId;
            const sel = !!(id && (eng.selectedTokenId === id || (eng.selectedTokens && eng.selectedTokens.has(id))));
            cards[i].classList.toggle('is-selected', sel);
        }
    }

    function selectTokenInDmSidebar(tok, shiftKey = false) {
        if (!isDmPage() || !tok) return;
        const eng = getEng();
        if (!eng) return;
        if (eng.selectedTokens) {
            if (shiftKey) {
                if (eng.selectedTokens.has(tok.id)) eng.selectedTokens.delete(tok.id);
                else eng.selectedTokens.add(tok.id);
            } else {
                eng.selectedTokens.clear();
                eng.selectedTokens.add(tok.id);
            }
        }
        eng.selectedTokenId = (eng.selectedTokens && eng.selectedTokens.size > 0)
            ? (eng.selectedTokens.has(tok.id) ? tok.id : Array.from(eng.selectedTokens).pop())
            : null;

        if (eng.selectedTokenId) {
            const prim = (Array.isArray(eng.tokens) && eng.tokens.find(t => t && t.id === eng.selectedTokenId)) || tok;
            if (typeof window.updateSelectedTokenControls === 'function') {
                window.updateSelectedTokenControls(prim);
            }
        } else if (typeof updateTokenControlsVisibility === 'function') {
            updateTokenControlsVisibility(false);
        }
        syncSelectedCardClasses();
    }

    function clearDmSelection() {
        if (!isDmPage()) return;
        const eng = getEng();
        if (eng) {
            eng.selectedTokenId = null;
            if (eng.selectedTokens) eng.selectedTokens.clear();
        }
        if (typeof updateTokenControlsVisibility === 'function') {
            updateTokenControlsVisibility(false);
        }
        syncSelectedCardClasses();
    }

    function openSheetForToken(tok) {
        if (!tok) return;
        const eng = getEng();
        if (eng) eng.selectedTokenId = tok.id;

        if (isDmPage()) {
            selectTokenInDmSidebar(tok, false);
            if (typeof openTokenStatblock === 'function') {
                openTokenStatblock(tok);
            }
            return;
        }
        if (isTvPage()) return;

        // Lato Giocatore: solo token posseduti dal giocatore locale!
        if (!isOwnedByLocalPlayer(tok)) return;
        window.editingPlayerToken = tok;
        if (tok.isEvocation && window.compendium) {
            if (!tok.statblock && (tok.hasStatblock || tok.statblockName) && typeof network !== 'undefined') {
                network.send({ type: 'REQUEST_TOKEN_STATBLOCK', tokenId: tok.id });
            }
            window.compendium.open(tok.statblock || null);
            return;
        }
        if (window.pcSheetManager && typeof window.pcSheetManager.open === 'function') {
            window.pcSheetManager.open(tok);
        } else if (typeof openLocalPlayerPcSheet === 'function') {
            openLocalPlayerPcSheet();
        }
    }

    function systemLabel() {
        return '⚔️ 5e SRD';
    }

    function classifySeventhSeaRole(tok) {
        if (window.seventhSeaTokenBar && typeof window.seventhSeaTokenBar.classifySeventhSeaToken === 'function') {
            try { return window.seventhSeaTokenBar.classifySeventhSeaToken(tok); } catch (e) {}
        }
        if (!tok) return 'hero';
        const sm = tok.sysMeta;
        if (sm && sm.s7Role) {
            if (sm.s7Role === 'b') return 'brute';
            if (sm.s7Role === 'v') return 'villain';
            if (sm.s7Role === 'm') return 'monster';
            if (sm.s7Role === 'h') return 'hero';
        }
        if (isPcToken(tok)) return 'hero';
        const hpMax = parseInt(tok.hpMax, 10) || 0;
        if (hpMax > 0 && hpMax !== 20 && hpMax !== 25 && hpMax <= 16) return 'brute';
        return 'monster';
    }

    function hasSeventhSeaDuro(tok, hpMax) {
        if (hpMax >= 25) return true;
        const ps = tok && tok.pcSheet;
        if (!ps || !Array.isArray(ps.advantages)) return false;
        return ps.advantages.some(a => {
            const name = typeof a === 'object' ? (a && a.name) : a;
            return name && String(name).toLowerCase().includes('duro da uccidere');
        });
    }

    function buildSeventhSeaHealthBar(tok) {
        const role = classifySeventhSeaRole(tok);
        const hpMax = Math.max(1, parseInt(tok.hpMax, 10) || (role === 'brute' ? 6 : 20));
        const hpCurr = Math.max(0, Math.min(hpMax, parseInt(tok.hpCurrent, 10) || 0));
        const wounds = Math.max(0, Math.min(hpMax, hpMax - hpCurr));

        const wrap = document.createElement('div');
        wrap.className = 'vsm-s7-bar';
        wrap.dataset.s7Role = role;

        if (role === 'brute') {
            // Modello 4A: Squadra di Sgherri — tasselli discreti in bronzo/ambra + "⚔️ X/Y"
            const pct = hpCurr / hpMax;
            const activeCol = pct <= 0 ? '#6b7280' : (pct <= 0.25 ? '#ef4444' : (pct <= 0.5 ? '#f97316' : '#f59e0b'));
            wrap.style.borderColor = hpCurr <= 0 ? '#6b7280' : '#d97706';
            if (hpMax <= 12) {
                wrap.style.gap = hpMax >= 9 ? '1px' : '1.5px';
                for (let i = 0; i < hpMax; i++) {
                    const seg = document.createElement('div');
                    seg.className = 'vsm-s7-seg';
                    if (i < hpCurr) {
                        const fill = document.createElement('div');
                        fill.className = 'vsm-s7-seg-fill';
                        fill.style.width = '100%';
                        fill.style.background = activeCol;
                        seg.appendChild(fill);
                    }
                    wrap.appendChild(seg);
                }
            } else {
                const seg = document.createElement('div');
                seg.className = 'vsm-s7-seg';
                const fill = document.createElement('div');
                fill.className = 'vsm-s7-seg-fill';
                fill.style.width = Math.round(pct * 100) + '%';
                fill.style.background = activeCol;
                seg.appendChild(fill);
                wrap.appendChild(seg);
            }
            const ov = document.createElement('div');
            ov.className = 'vsm-s7-overlay-txt';
            ov.textContent = hpCurr <= 0 ? `💀 0/${hpMax}` : `⚔️ ${hpCurr}/${hpMax}`;
            wrap.appendChild(ov);
            return wrap;
        }

        // Mostro con HP non multiplo di 5 -> accumulo cremisi con 🐙 X/Y
        if (role === 'monster' && !(hpMax >= 10 && hpMax <= 30 && hpMax % 5 === 0)) {
            const pct = Math.round((wounds / hpMax) * 100);
            wrap.style.borderColor = wounds >= hpMax ? '#ef4444' : '#be123c';
            const seg = document.createElement('div');
            seg.className = 'vsm-s7-seg';
            if (pct > 0) {
                const fill = document.createElement('div');
                fill.className = 'vsm-s7-seg-fill';
                fill.style.width = pct + '%';
                fill.style.background = wounds >= hpMax ? '#991b1b' : '#e11d48';
                seg.appendChild(fill);
            }
            wrap.appendChild(seg);
            const ov = document.createElement('div');
            ov.className = 'vsm-s7-overlay-txt';
            ov.textContent = wounds >= hpMax ? `💀 ${wounds}/${hpMax}` : `🐙 ${wounds}/${hpMax}`;
            wrap.appendChild(ov);
            return wrap;
        }

        // Eroe (Modello 1), Malvagio (Modello 4B) o Mostro multiplo di 5 (Modello 4C): segmenti FD da sinistra a destra
        const palettes = {
            hero: ['#f59e0b', '#f97316', '#e11d48', '#b91c1c', '#991b1b'],
            villain: ['#9333ea', '#c026d3', '#e11d48', '#991b1b', '#7f1d1d'],
            monster: ['#e11d48', '#dc2626', '#b91c1c', '#991b1b', '#7f1d1d']
        };
        const palette = palettes[role] || palettes.hero;
        let numSegs = 4;
        if (role === 'hero') numSegs = hasSeventhSeaDuro(tok, hpMax) ? 5 : 4;
        else if (role === 'villain') numSegs = (hpMax >= 25 && hpMax % 5 === 0) ? Math.min(5, Math.round(hpMax / 5)) : 4;
        else numSegs = Math.max(2, Math.min(5, Math.round(hpMax / 5)));

        const perSeg = Math.max(1, hpMax / numSegs);
        const isHelpless = wounds >= hpMax;
        wrap.style.borderColor = isHelpless ? '#ef4444' : (role === 'villain' ? '#a855f7' : (role === 'monster' ? '#e11d48' : '#d4af37'));

        if (role === 'villain' || role === 'monster') {
            const pfx = document.createElement('div');
            pfx.className = 'vsm-s7-prefix';
            pfx.style.background = role === 'villain' ? 'rgba(88, 28, 135, 0.85)' : 'rgba(136, 19, 55, 0.85)';
            pfx.textContent = role === 'villain' ? '👑' : '🐙';
            wrap.appendChild(pfx);
        }

        for (let i = 0; i < numSegs; i++) {
            const segWounds = Math.max(0, Math.min(perSeg, wounds - i * perSeg));
            const segPct = Math.round((segWounds / perSeg) * 100);
            const isFull = segWounds >= perSeg;
            const isPartial = segWounds > 0 && !isFull;
            const isLast = (i === numSegs - 1);

            const seg = document.createElement('div');
            seg.className = 'vsm-s7-seg';
            if (segPct > 0) {
                const fill = document.createElement('div');
                fill.className = 'vsm-s7-seg-fill';
                fill.style.width = Math.max(8, segPct) + '%';
                fill.style.background = palette[Math.min(i, palette.length - 1)];
                seg.appendChild(fill);
            }
            const lbl = document.createElement('span');
            lbl.className = 'vsm-s7-seg-lbl';
            if (isFull) {
                lbl.textContent = isLast ? '💀' : String(i + 1);
                lbl.style.color = '#ffffff';
            } else if (isPartial) {
                lbl.textContent = `${Math.round(segWounds)}/${Math.round(perSeg)}`;
                lbl.style.color = '#fef08a';
            } else {
                lbl.textContent = isLast ? '💀' : String(i + 1);
                lbl.style.color = 'rgba(255, 255, 255, 0.36)';
            }
            seg.appendChild(lbl);
            wrap.appendChild(seg);
        }
        return wrap;
    }

    function buildRoleSubtitle(tok, sysId, dm) {
        if (tok.visible === false && dm) return tr('Nascosto (Solo DM)');
        if (false) {
            const role = classifySeventhSeaRole(tok);
            const hpMax = Math.max(1, parseInt(tok.hpMax, 10) || 20);
            const hpCurr = Math.max(0, Math.min(hpMax, parseInt(tok.hpCurrent, 10) || 0));
            const wounds = Math.max(0, hpMax - hpCurr);
            const dw = (tok.pcSheet && Number(tok.pcSheet.dramaticWounds)) || (role !== 'brute' ? Math.floor(wounds / 5) : 0);
            const hp = (tok.pcSheet && tok.pcSheet.heroPoints !== undefined) ? Number(tok.pcSheet.heroPoints) : null;
            const parts = [];
            if (role === 'brute') parts.push(tr('Sgherri'));
            else if (role === 'villain') parts.push(tr('Malvagio'));
            else if (role === 'monster') parts.push(tr('Mostro'));
            else if (hp !== null && (dm || isOwnedByLocalPlayer(tok))) parts.push(`PE ${hp}`);
            if (dw > 0 && role !== 'brute') parts.push(`${tr('Fer. Dr.')} ${dw}`);
            if (parts.length > 0) return parts.join(' · ');
            return isPcToken(tok) ? tr('Eroe') : 'PNG';
        }
        if (false) {
            return isPcToken(tok) ? tr('Personaggio') : 'PNG';
        }
        // 5e SRD
        const ac = tok.ac || (tok.pcSheet && tok.pcSheet.ac) || (tok.statblock && tok.statblock.ac);
        const parts = [];
        if (ac && (dm || isPcToken(tok))) parts.push(`${tr('CA')} ${ac}`);
        if (Number(tok.elevation) > 0) parts.push(`🪽 +${tok.elevation}${tok.elevationUnit || 'ft'}`);
        if (parts.length > 0) return parts.join(' · ');
        return isPcToken(tok) ? tr('PG') : (tok.category === 'mostri' ? tr('Creatura') : 'PNG');
    }

    function shouldShowHpBar(tok, dm) {
        const max = Number(tok.hpMax) || 0;
        if (max <= 0) return false;
        if (dm) return true;
        if (isPcToken(tok)) return tok.hpVisibleToPlayers !== false;
        return tok.hpVisibleToPlayers === true;
    }

    function buildActorCard(tok, sysId, dm, tv) {
        const pc = isPcToken(tok);
        const mine = !dm && !tv && isOwnedByLocalPlayer(tok);
        const isSpot = state.spotlightIds.includes(tok.id);
        const isHidden = tok.visible === false;

        const eng = getEng();
        const isSel = !!(dm && eng && (eng.selectedTokenId === tok.id || (eng.selectedTokens && eng.selectedTokens.has(tok.id))));

        const card = document.createElement('div');
        card.className = 'vsm-card'
            + (pc ? ' is-pc' : ' is-npc')
            + (mine ? ' is-mine' : '')
            + (isHidden ? ' is-hidden' : '')
            + (isSpot ? ' is-spotlight' : '')
            + (isSel ? ' is-selected' : '');
        card.dataset.tokenId = tok.id;

        if (isSpot) {
            const b = document.createElement('div');
            b.className = 'vsm-spot-badge';
            b.textContent = tr('⭐ IN SCENA');
            card.appendChild(b);
        }

        const portrait = document.createElement('div');
        portrait.className = 'vsm-portrait';
        portrait.style.background = colorHash(tok.name || tok.id);
        const src = getTokenImgSrc(tok);
        if (src) {
            const img = document.createElement('img');
            img.src = src;
            img.alt = tok.name || '';
            portrait.appendChild(img);
        } else {
            portrait.textContent = initialsOf(tok.name);
        }
        card.appendChild(portrait);

        const nm = document.createElement('div');
        nm.className = 'vsm-name';
        nm.textContent = (tok.nameVisibility === 'none' && !dm && !pc) ? '???' : (tok.name || tr('Token'));
        card.appendChild(nm);

        const sub = document.createElement('div');
        sub.className = 'vsm-sub';
        sub.textContent = buildRoleSubtitle(tok, sysId, dm);
        card.appendChild(sub);

        if (shouldShowHpBar(tok, dm)) {
            if (false) {
                card.appendChild(buildSeventhSeaHealthBar(tok));
            } else {
                const cur = Math.max(0, Number(tok.hpCurrent) || 0);
                const max = Math.max(1, Number(tok.hpMax) || 1);
                const pct = Math.max(0, Math.min(100, Math.round((cur / max) * 100)));
                const col = pct > 50 ? '#22c55e' : (pct > 25 ? '#f59e0b' : '#ef4444');
                const bar = document.createElement('div');
                bar.className = 'vsm-hp-wrap';
                bar.innerHTML = `<div class="vsm-hp-fill" style="width:${pct}%;background:${col};"></div><div class="vsm-hp-txt">${cur}/${max}</div>`;
                card.appendChild(bar);
            }
        }

        if (Array.isArray(tok.conditions) && tok.conditions.length > 0 && (dm || !isHidden)) {
            const cwrap = document.createElement('div');
            cwrap.className = 'vsm-conds';
            tok.conditions.slice(0, 3).forEach(c => {
                const pill = document.createElement('span');
                pill.className = 'vsm-cond-pill';
                pill.textContent = (typeof c === 'string') ? c : (c.name || c.label || '');
                if (pill.textContent) cwrap.appendChild(pill);
            });
            if (cwrap.childElementCount > 0) card.appendChild(cwrap);
        }

        // Pulsanti azione sulla carta (mai mostrati su TV)
        if (!tv) {
            if (dm) {
                const acts = document.createElement('div');
                acts.className = 'vsm-actions';

                const bSheet = document.createElement('button');
                bSheet.type = 'button';
                bSheet.className = 'vsm-act-btn sheet';
                bSheet.textContent = tr('📜 Scheda');
                bSheet.title = tr('Apri scheda completa');
                bSheet.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openSheetForToken(tok);
                });

                const bSpot = document.createElement('button');
                bSpot.type = 'button';
                bSpot.className = 'vsm-act-btn' + (isSpot ? ' spot-on' : '');
                bSpot.textContent = isSpot ? '★' : '☆';
                bSpot.title = tr('Metti / togli dal Primo Piano (anche più personaggi)');
                bSpot.addEventListener('click', (e) => {
                    e.stopPropagation();
                    toggleSpotlight(tok.id);
                });

                if (pc) {
                    acts.appendChild(bSheet);
                    acts.appendChild(bSpot);
                    card.appendChild(acts);
                } else {
                    // PNG/Mostri: riga 1 = Scheda a larghezza intera, riga 2 = Primo Piano / Visibilità / Area Segreta
                    acts.appendChild(bSheet);
                    card.appendChild(acts);

                    const acts2 = document.createElement('div');
                    acts2.className = 'vsm-actions';
                    acts2.appendChild(bSpot);

                    const bVis = document.createElement('button');
                    bVis.type = 'button';
                    bVis.className = 'vsm-act-btn';
                    bVis.textContent = isHidden ? '🙈' : '👁️';
                    bVis.title = isHidden ? tr('Rivela ai giocatori') : tr('Nascondi ai giocatori (Solo DM)');
                    bVis.addEventListener('click', (e) => {
                        e.stopPropagation();
                        tok.visible = !tok.visible;
                        const eng = getEng();
                        if (eng) eng.renderTokensLayer();
                        if (typeof syncState === 'function') syncState(true);
                        render();
                    });
                    acts2.appendChild(bVis);

                    const bStash = document.createElement('button');
                    bStash.type = 'button';
                    bStash.className = 'vsm-act-btn';
                    bStash.textContent = '🎩';
                    bStash.title = tr('Rimanda nell’Area Segreta');
                    bStash.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (window._vttSecretAreaApi && typeof window._vttSecretAreaApi.stash === 'function') {
                            // Rimuovi eventuale spotlight e posizione personalizzata prima di spostarlo in Area Segreta
                            state.spotlightIds = state.spotlightIds.filter(id => id !== tok.id);
                            delete state.positions[tok.id];
                            window._vttSecretAreaApi.stash(tok);
                            broadcastState();
                            render();
                        }
                    });
                    acts2.appendChild(bStash);
                    card.appendChild(acts2);
                }
            } else if (mine) {
                const acts = document.createElement('div');
                acts.className = 'vsm-actions';
                const bSheet = document.createElement('button');
                bSheet.type = 'button';
                bSheet.className = 'vsm-act-btn sheet';
                bSheet.textContent = tr('📜 Apri Scheda');
                bSheet.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openSheetForToken(tok);
                });
                acts.appendChild(bSheet);
                card.appendChild(acts);
            }
        }

        if (dm) {
            card.classList.add('is-draggable');
            attachCardDrag(card, tok);
        } else if (!tv && mine) {
            card.addEventListener('click', () => openSheetForToken(tok));
        }

        return card;
    }

    function clampPct(val, min, max) {
        return Math.max(min, Math.min(max, val));
    }

    function snapToInvisibleGrid(rawX, rawY, freeShift) {
        const cx = clampPct(rawX, 8, 92);
        const cy = clampPct(rawY, 14, 86);
        if (freeShift) {
            return { x: Math.round(cx * 10) / 10, y: Math.round(cy * 10) / 10 };
        }
        let bestX = GRID_COLS[0], minDx = Infinity;
        for (let i = 0; i < GRID_COLS.length; i++) {
            const d = Math.abs(cx - GRID_COLS[i]);
            if (d < minDx) { minDx = d; bestX = GRID_COLS[i]; }
        }
        let bestY = GRID_ROWS[0], minDy = Infinity;
        for (let i = 0; i < GRID_ROWS.length; i++) {
            const d = Math.abs(cy - GRID_ROWS[i]);
            if (d < minDy) { minDy = d; bestY = GRID_ROWS[i]; }
        }
        return { x: bestX, y: bestY };
    }

    function setGuideVisible(show, targetPos) {
        const guide = document.getElementById('vtt-scene-snap-guide');
        const tgt = document.getElementById('vtt-scene-snap-target');
        if (guide) guide.classList.toggle('visible', !!show);
        if (tgt) {
            if (show && targetPos) {
                tgt.style.display = 'block';
                tgt.style.left = targetPos.x + '%';
                tgt.style.top = targetPos.y + '%';
            } else {
                tgt.style.display = 'none';
            }
        }
    }

    function attachCardDrag(card, tok) {
        card.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            if (e.target && e.target.closest && e.target.closest('button, input, select')) return;
            const board = document.getElementById('vtt-scene-board');
            if (!board) return;
            const rect = board.getBoundingClientRect();
            if (rect.width < 20 || rect.height < 20) return;

            e.preventDefault();
            e.stopPropagation();
            if (card.setPointerCapture) {
                try { card.setPointerCapture(e.pointerId); } catch (err) {}
            }

            const initX = parseFloat(card.style.left) || 50;
            const initY = parseFloat(card.style.top) || 50;
            const startClientX = e.clientX;
            const startClientY = e.clientY;
            let moved = false;
            let curPctX = initX;
            let curPctY = initY;

            let groupPeers = [];

            const onMove = (me) => {
                const dx = me.clientX - startClientX;
                const dy = me.clientY - startClientY;
                if (!moved && Math.hypot(dx, dy) > 6) {
                    moved = true;
                    activeCardDrag = { tokenId: tok.id };
                    card.classList.add('is-dragging');
                    const eng = getEng();
                    const inMulti = !!(eng && eng.selectedTokens && eng.selectedTokens.size > 1 && eng.selectedTokens.has(tok.id));
                    if (inMulti) {
                        const allCards = board.querySelectorAll('.vsm-card');
                        for (let i = 0; i < allCards.length; i++) {
                            const cid = allCards[i].dataset.tokenId;
                            if (cid && cid !== tok.id && eng.selectedTokens.has(cid)) {
                                allCards[i].classList.add('is-dragging');
                                groupPeers.push({
                                    id: cid,
                                    el: allCards[i],
                                    initX: parseFloat(allCards[i].style.left) || 50,
                                    initY: parseFloat(allCards[i].style.top) || 50
                                });
                            }
                        }
                    } else {
                        selectTokenInDmSidebar(tok, false);
                    }
                }
                if (!moved) return;
                const dPctX = (dx / rect.width) * 100;
                const dPctY = (dy / rect.height) * 100;
                curPctX = clampPct(initX + dPctX, 8, 92);
                curPctY = clampPct(initY + dPctY, 14, 86);
                card.style.left = curPctX + '%';
                card.style.top = curPctY + '%';
                for (let i = 0; i < groupPeers.length; i++) {
                    const gp = groupPeers[i];
                    gp.el.style.left = clampPct(gp.initX + dPctX, 8, 92) + '%';
                    gp.el.style.top = clampPct(gp.initY + dPctY, 14, 86) + '%';
                }
                const snapped = snapToInvisibleGrid(curPctX, curPctY, !!me.shiftKey);
                setGuideVisible(true, snapped);
            };

            const finish = (ue, cancelled) => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', onCancel);
                card.classList.remove('is-dragging');
                for (let i = 0; i < groupPeers.length; i++) groupPeers[i].el.classList.remove('is-dragging');
                setGuideVisible(false, null);
                activeCardDrag = null;

                if (cancelled) {
                    card.style.left = initX + '%';
                    card.style.top = initY + '%';
                    for (let i = 0; i < groupPeers.length; i++) {
                        groupPeers[i].el.style.left = groupPeers[i].initX + '%';
                        groupPeers[i].el.style.top = groupPeers[i].initY + '%';
                    }
                    return;
                }
                if (!moved) {
                    // 1 clic sul Master: seleziona il token e apre il menu a sinistra (#selected-token-controls)
                    selectTokenInDmSidebar(tok, !!(ue && ue.shiftKey));
                    return;
                }
                const freeShift = !!(ue && ue.shiftKey);
                const finalPos = snapToInvisibleGrid(curPctX, curPctY, freeShift);
                state.positions[tok.id] = finalPos;
                if (groupPeers.length > 0) {
                    const shiftX = finalPos.x - initX;
                    const shiftY = finalPos.y - initY;
                    for (let i = 0; i < groupPeers.length; i++) {
                        const gp = groupPeers[i];
                        state.positions[gp.id] = snapToInvisibleGrid(gp.initX + shiftX, gp.initY + shiftY, freeShift);
                    }
                }
                broadcastState();
                markDirtySafe();
                render();
            };

            const onUp = (ue) => finish(ue, false);
            const onCancel = (ce) => finish(ce, true);

            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', onUp);
            window.addEventListener('pointercancel', onCancel);
        });

        // Doppio clic sulla carta = apre direttamente la scheda completa (come sulla Mappa Tattica)
        card.addEventListener('dblclick', (e) => {
            if (e.target && e.target.closest && e.target.closest('button, input, select')) return;
            e.preventDefault();
            e.stopPropagation();
            openSheetForToken(tok);
        });
    }

    function computeRowX(index, count, maxRightPct) {
        const rightLim = maxRightPct || 88;
        const leftLim = 11;
        if (count <= 1) return Math.round(((leftLim + rightLim) / 2) * 10) / 10;
        if (count === 2) return index === 0 ? Math.round((leftLim + (rightLim - leftLim) * 0.24) * 10) / 10 : Math.round((leftLim + (rightLim - leftLim) * 0.76) * 10) / 10;
        if (count === 3) {
            const p = [0.08, 0.5, 0.92][index];
            return Math.round((leftLim + (rightLim - leftLim) * p) * 10) / 10;
        }
        return Math.round((leftLim + ((rightLim - leftLim) * index) / (count - 1)) * 10) / 10;
    }

    // Risolutore anti-sovrapposizione deterministico in pixel reali:
    // garantisce che le carte (anche ingrandite in ⭐ Primo Piano o trascinate vicine) non si sovrappongano MAI!
    function resolveCardOverlaps(items, boardW, boardH, dm) {
        if (!items || items.length < 2) return;
        const W = Math.max(480, boardW || 1000);
        const H = Math.max(360, boardH || 680);
        const padLeft = 10;
        const padRight = dm ? 76 : 12; // lascia libera la colonna di bottoni tondi flottanti sul bordo destro DM
        const padTop = 10;
        const padBottom = 10;

        // Converti % -> px
        const nodes = items.map((it, idx) => ({
            it,
            idx,
            px: (it.x / 100) * W,
            py: (it.y / 100) * H,
            w: it.w,
            h: it.h
        }));

        const clampNode = (n) => {
            const minX = padLeft + n.w / 2;
            const maxX = Math.max(minX, W - padRight - n.w / 2);
            const minY = padTop + n.h / 2;
            const maxY = Math.max(minY, H - padBottom - n.h / 2);
            n.px = Math.max(minX, Math.min(maxX, n.px));
            n.py = Math.max(minY, Math.min(maxY, n.py));
        };

        nodes.forEach(clampNode);

        for (let iter = 0; iter < 14; iter++) {
            let anyOverlap = false;
            for (let i = 0; i < nodes.length; i++) {
                for (let j = i + 1; j < nodes.length; j++) {
                    const a = nodes[i];
                    const b = nodes[j];
                    let dx = b.px - a.px;
                    let dy = b.py - a.py;
                    const minDx = (a.w + b.w) / 2;
                    const minDy = (a.h + b.h) / 2;
                    const ox = minDx - Math.abs(dx);
                    const oy = minDy - Math.abs(dy);
                    if (ox > 0.5 && oy > 0.5) {
                        anyOverlap = true;
                        if (ox <= oy) {
                            const dir = dx >= 0 ? 1 : -1;
                            const shift = (ox / 2) + 0.5;
                            a.px -= dir * shift;
                            b.px += dir * shift;
                        } else {
                            const dir = dy >= 0 ? 1 : -1;
                            const shift = (oy / 2) + 0.5;
                            a.py -= dir * shift;
                            b.py += dir * shift;
                        }
                        clampNode(a);
                        clampNode(b);
                    }
                }
            }
            if (!anyOverlap) break;
        }

        nodes.forEach(n => {
            n.it.x = Math.round((n.px / W) * 1000) / 10;
            n.it.y = Math.round((n.py / H) * 1000) / 10;
        });
    }

    function syncResetPosButton() {
        const rstBtn = document.getElementById('vsm-btn-reset-pos');
        if (!rstBtn) return;
        rstBtn.textContent = tr('↺ Riordina');
        rstBtn.title = tr('Riporta tutte le carte nelle file automatiche');
        rstBtn.style.display = Object.keys(state.positions).length > 0 ? '' : 'none';
    }

    function resetPositions() {
        if (!isDmPage()) return;
        if (Object.keys(state.positions).length === 0) return;
        state.positions = {};
        render();
        broadcastState();
        markDirtySafe();
    }

    function setCardPosition(tokenId, x, y, freeShift = false) {
        if (!tokenId) return null;
        const pos = snapToInvisibleGrid(Number(x), Number(y), !!freeShift);
        state.positions[tokenId] = pos;
        render();
        if (isDmPage()) {
            broadcastState();
            markDirtySafe();
        }
        return pos;
    }

    function syncRailButton() {
        const btn = document.getElementById('btn-dm-scene-mode');
        if (!btn) return;
        btn.dataset.active = state.active ? '1' : '0';
        btn.style.background = state.active ? 'rgba(168, 85, 247, 0.28)' : '';
        btn.style.borderColor = state.active ? '#a855f7' : '';
        btn.style.boxShadow = state.active ? '0 0 0 1px rgba(168, 85, 247, 0.5) inset' : '';
        btn.style.opacity = state.active ? '1' : '0.82';
    }

    function render() {
        syncRailButton();
        if (!state.active) {
            if (stageEl) stageEl.classList.remove('active');
            secretDrawerOpen = false;
            return;
        }
        if (activeCardDrag) return; // non ricostruire il DOM mentre il DM sta trascinando una carta!

        const el = ensureStage();
        el.classList.add('active');
        el.classList.toggle('bg-contain', state.bgFit === 'contain');

        const dm = isDmPage();
        const tv = isTvPage();
        const sysId = getSysId();
        const eng = getEng();

        // Sfondo dalla mappa corrente (zero rete extra!)
        const bgEl = document.getElementById('vtt-scene-bg');
        const bgSrc = getBgSrc();
        if (bgEl) {
            const nextBg = bgSrc ? `url("${bgSrc.replace(/"/g, '\\"')}")` : 'none';
            if (bgEl.dataset.lastSrc !== bgSrc) {
                bgEl.style.backgroundImage = nextBg;
                bgEl.dataset.lastSrc = bgSrc;
            }
        }

        // Titolo & sottotitolo
        if (dm) {
            const titleIn = document.getElementById('vtt-scene-title-input');
            const subIn = document.getElementById('vtt-scene-subtitle-input');
            if (titleIn) {
                titleIn.placeholder = tr('Titolo della scena (opzionale)...');
                if (document.activeElement !== titleIn) titleIn.value = state.title || '';
            }
            if (subIn) {
                subIn.placeholder = tr('Sottotitolo / atmosfera (opzionale)...');
                if (document.activeElement !== subIn) subIn.value = state.subtitle || '';
            }
            const sysPill = document.getElementById('vtt-scene-sys-badge');
            if (sysPill) sysPill.textContent = systemLabel(sysId);
            const fitBtn = document.getElementById('vsm-btn-fit');
            if (fitBtn) fitBtn.textContent = (state.bgFit === 'cover') ? tr('🖼️ Adatta') : tr('🖼️ Riempi');
            syncResetPosButton();
            const clrBtn = document.getElementById('vsm-btn-clear-spot');
            if (clrBtn) {
                clrBtn.textContent = tr('✨ Azzera Primo Piano');
                clrBtn.style.display = state.spotlightIds.length > 0 ? '' : 'none';
            }
            const exitBtn = document.getElementById('vsm-btn-exit');
            if (exitBtn) exitBtn.textContent = tr('🗺️ Torna alla Mappa');
            renderSecretDrawer();
        } else {
            const tbox = document.getElementById('vtt-scene-title-box');
            const td = document.getElementById('vtt-scene-title-display');
            const sd = document.getElementById('vtt-scene-subtitle-display');
            if (td) td.textContent = state.title || '';
            if (sd) sd.textContent = state.subtitle || '';
            if (tbox) tbox.classList.toggle('empty-ro', !state.title && !state.subtitle);
        }

        // Pulisci spotlightIds e positions di token non più presenti
        const tokens = (eng && Array.isArray(eng.tokens)) ? eng.tokens : [];
        const liveIds = new Set(tokens.map(t => t && t.id).filter(Boolean));
        state.spotlightIds = state.spotlightIds.filter(id => liveIds.has(id));
        Object.keys(state.positions).forEach(id => {
            if (!liveIds.has(id)) delete state.positions[id];
        });
        if (dm) syncResetPosButton();

        const visibleTokens = tokens.filter(t => t && (dm || t.visible !== false));
        const board = document.getElementById('vtt-scene-board');
        if (!board) return;

        // Rimuovi solo le vecchie carte e l'hint, preservando #vtt-scene-snap-guide e #vtt-scene-lasso
        Array.from(board.children).forEach(ch => {
            if (ch.id !== 'vtt-scene-snap-guide' && ch.id !== 'vtt-scene-lasso') board.removeChild(ch);
        });

        if (visibleTokens.length === 0) {
            if (dm) {
                const hint = document.createElement('div');
                hint.className = 'vsm-empty-hint';
                hint.textContent = tr('Nessun personaggio in scena. Usa «🎩 Area Segreta» qui sopra o aggiungi token dalla Libreria Token!');
                board.appendChild(hint);
            }
        } else {
            // Dividi chi non ha una posizione manuale nelle 2 file automatiche (PNG/Spotlight in alto, Party in basso)
            const autoTop = [];
            const autoBottom = [];
            const placedManual = [];

            visibleTokens.forEach(tok => {
                const manual = state.positions[tok.id];
                if (manual && Number.isFinite(manual.x) && Number.isFinite(manual.y)) {
                    placedManual.push(tok);
                } else {
                    const pc = isPcToken(tok);
                    const isSpot = state.spotlightIds.includes(tok.id);
                    if (!pc || isSpot) autoTop.push(tok);
                    else autoBottom.push(tok);
                }
            });

            autoTop.sort((a, b) => {
                const sa = state.spotlightIds.includes(a.id) ? 0 : 1;
                const sb = state.spotlightIds.includes(b.id) ? 0 : 1;
                return sa - sb;
            });

            // Calcola coordinate % per ciascun token (manuali o automatiche ben distribuite su tutta la mappa)
            const boardRect = board.getBoundingClientRect();
            const boardW = boardRect.width || 1020;
            const boardH = boardRect.height || 680;
            const maxRightPct = dm ? Math.max(76, Math.round(((boardW - 76 - 84) / boardW) * 100)) : 88;
            const coordsById = new Map();
            placedManual.forEach(t => coordsById.set(t.id, { x: state.positions[t.id].x, y: state.positions[t.id].y }));

            if (autoTop.length <= 5) {
                autoTop.forEach((t, i) => coordsById.set(t.id, { x: computeRowX(i, autoTop.length, maxRightPct), y: 26 }));
            } else {
                const half = Math.ceil(autoTop.length / 2);
                autoTop.slice(0, half).forEach((t, i) => coordsById.set(t.id, { x: computeRowX(i, half, maxRightPct), y: 18 }));
                const rest = autoTop.slice(half);
                rest.forEach((t, i) => coordsById.set(t.id, { x: computeRowX(i, rest.length, maxRightPct), y: 50 }));
            }
            autoBottom.forEach((t, i) => coordsById.set(t.id, { x: computeRowX(i, autoBottom.length, maxRightPct), y: 81 }));

            // Costruisci le carte e passa il risolutore anti-sovrapposizione in pixel reali
            const layoutItems = visibleTokens.map(t => {
                const card = buildActorCard(t, sysId, dm, tv);
                const pos = coordsById.get(t.id) || { x: 50, y: 50 };
                const isSpot = state.spotlightIds.includes(t.id);
                const pc = isPcToken(t);
                const estW = (isSpot ? 188 : (pc ? 146 : 156)) + 16;
                const estH = (isSpot ? 236 : (pc ? 178 : (dm ? 208 : 178))) + 18;
                return { tok: t, card, x: pos.x, y: pos.y, w: estW, h: estH };
            });

            resolveCardOverlaps(layoutItems, boardW, boardH, dm);

            layoutItems.forEach(it => {
                it.card.style.left = it.x + '%';
                it.card.style.top = it.y + '%';
                board.appendChild(it.card);
            });
        }

        // Pulsante rapido «📜 La mia Scheda» sul Giocatore (non su TV)
        if (!dm && !tv) {
            const fab = document.getElementById('vtt-scene-player-sheet-fab');
            if (fab) {
                const hasOwned = visibleTokens.some(t => isOwnedByLocalPlayer(t));
                fab.textContent = tr('📜 La mia Scheda');
                fab.style.display = hasOwned ? 'block' : 'none';
            }
        }
    }

    function scheduleRefresh() {
        if (!state.active) return;
        if (refreshRaf) return;
        // Microtask: non viene mai rallentato da Chrome nelle finestre/schede secondarie (TV) e raggruppa le raffiche del tick
        refreshRaf = true;
        Promise.resolve().then(() => {
            refreshRaf = false;
            if (state.active) render();
        });
    }

    function sanitizePositions(raw) {
        const out = {};
        if (!raw || typeof raw !== 'object') return out;
        Object.keys(raw).forEach(id => {
            const p = raw[id];
            if (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))) {
                out[id] = {
                    x: Math.round(clampPct(Number(p.x), 8, 92) * 10) / 10,
                    y: Math.round(clampPct(Number(p.y), 14, 86) * 10) / 10
                };
            }
        });
        return out;
    }

    function getSyncPayload() {
        return {
            active: !!state.active,
            title: state.title || '',
            subtitle: state.subtitle || '',
            bgFit: state.bgFit === 'contain' ? 'contain' : 'cover',
            spotlightIds: Array.isArray(state.spotlightIds) ? state.spotlightIds.slice(0, 12) : [],
            positions: sanitizePositions(state.positions)
        };
    }

    function broadcastState(targetPeerId = null) {
        if (!isDmPage()) return;
        if (typeof network === 'undefined' || !network || typeof network.send !== 'function') return;
        const msg = { type: 'SCENE_MODE_SYNC', payload: getSyncPayload() };
        if (targetPeerId && targetPeerId !== 'local') {
            // Verifica connessione aperta prima di inviare a un peer WebRTC specifico
            if (network.connections && network.connections[targetPeerId] && network.connections[targetPeerId].conn && network.connections[targetPeerId].conn.open) {
                network.send(msg, targetPeerId);
            }
        } else {
            network.send(msg);
        }
    }

    function setActive(val, silent = false) {
        const next = !!val;
        if (state.active === next) {
            syncRailButton();
            return;
        }
        state.active = next;
        if (!next) secretDrawerOpen = false;
        render();
        if (isDmPage() && !silent) {
            broadcastState();
            markDirtySafe();
            if (typeof showToast === 'function') {
                showToast(tr(state.active ? '🎭 Modalità Scena: ATTIVA' : '🗺️ Mappa Tattica ripristinata'));
            }
        }
    }

    function toggleSpotlight(tokenId) {
        if (!isDmPage() || !tokenId) return;
        const idx = state.spotlightIds.indexOf(tokenId);
        if (idx >= 0) state.spotlightIds.splice(idx, 1);
        else state.spotlightIds.push(tokenId);
        render();
        broadcastState();
        markDirtySafe();
    }

    function applyRemoteState(payload) {
        if (isDmPage()) return;
        const p = payload || {};
        state.active = !!p.active;
        state.title = typeof p.title === 'string' ? p.title : '';
        state.subtitle = typeof p.subtitle === 'string' ? p.subtitle : '';
        state.bgFit = (p.bgFit === 'contain') ? 'contain' : 'cover';
        state.spotlightIds = Array.isArray(p.spotlightIds) ? p.spotlightIds.filter(Boolean) : [];
        state.positions = sanitizePositions(p.positions);
        render();
    }

    function serializeForMap() {
        // 0 byte sulle mappe tattiche normali che non usano la Scena!
        if (!state.active && !state.title && !state.subtitle && state.spotlightIds.length === 0 && Object.keys(state.positions).length === 0) {
            return null;
        }
        return getSyncPayload();
    }

    function loadFromMap(saved) {
        if (!saved || typeof saved !== 'object') {
            const wasActive = state.active;
            state.active = false;
            state.title = '';
            state.subtitle = '';
            state.bgFit = 'cover';
            state.spotlightIds = [];
            state.positions = {};
            secretDrawerOpen = false;
            render();
            if (wasActive && isDmPage()) broadcastState();
            return;
        }
        state.active = !!saved.active;
        state.title = typeof saved.title === 'string' ? saved.title : '';
        state.subtitle = typeof saved.subtitle === 'string' ? saved.subtitle : '';
        state.bgFit = (saved.bgFit === 'contain') ? 'contain' : 'cover';
        state.spotlightIds = Array.isArray(saved.spotlightIds) ? saved.spotlightIds.filter(Boolean) : [];
        state.positions = sanitizePositions(saved.positions);
        secretDrawerOpen = false;
        render();
        if (isDmPage()) broadcastState();
    }

    function bindDmControls() {
        const railBtn = document.getElementById('btn-dm-scene-mode');
        if (railBtn && !railBtn._vsmBound) {
            railBtn._vsmBound = true;
            railBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                setActive(!state.active);
            });
        }
        syncRailButton();
    }

    function hookLanguageAndSystemChanges() {
        // Se cambia lingua o sistema campagna mentre la Scena è attiva, aggiorna le etichette
        document.getElementById('lang-toggle')?.addEventListener('click', () => {
            if (state.active) setTimeout(render, 20);
        });
        window.addEventListener('vtt:system-changed', () => {
            if (state.active) render();
        });
        let resizeTimer = null;
        window.addEventListener('resize', () => {
            if (!state.active) return;
            if (resizeTimer) clearTimeout(resizeTimer);
            resizeTimer = setTimeout(() => { resizeTimer = null; if (state.active) render(); }, 120);
        });
    }

    window.vttSceneMode = {
        isActive: () => !!state.active,
        setActive,
        toggle: () => setActive(!state.active),
        setTitle: (t, s) => {
            state.title = String(t || '');
            if (s !== undefined) state.subtitle = String(s || '');
            render();
            broadcastState();
            markDirtySafe();
        },
        setBgFit: (fit) => {
            state.bgFit = (fit === 'contain') ? 'contain' : 'cover';
            render();
            broadcastState();
            markDirtySafe();
        },
        toggleSpotlight,
        setCardPosition,
        resetPositions,
        clearSpotlight: () => {
            state.spotlightIds = [];
            render();
            broadcastState();
            markDirtySafe();
        },
        deployFromSecret,
        refresh: scheduleRefresh,
        renderNow: render,
        syncToPeer: (peerId) => {
            // Invia sempre lo stato se attivo, oppure se peerId è passato e la scena è stata spenta di recente
            if (state.active) broadcastState(peerId);
        },
        applyRemoteState,
        serializeForMap,
        loadFromMap,
        _getState: () => Object.assign({}, getSyncPayload(), {
            sysId: getSysId(),
            secretDrawerOpen,
            isTv: isTvPage(),
            cardsCount: stageEl ? stageEl.querySelectorAll('.vsm-card').length : 0
        })
    };

    function autoInit() {
        bindDmControls();
        hookLanguageAndSystemChanges();
    }

    autoInit();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', autoInit);
    } else {
        setTimeout(autoInit, 0);
    }
})();
