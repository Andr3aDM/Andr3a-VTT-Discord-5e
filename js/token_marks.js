// js/token_marks.js
// Core Andr3a VTT — Quota / Volo e Direzione (Facing) opzionali sui token (Scaletta Fascia 1 #3)
// Modulo isolato che avvolge VTTEngine dall'esterno (renderTokens + drawTokenOverlays):
//  - Se elevation == 0/assente e facing == ''/assente -> non disegna nulla (0 impatto).
//  - Quota/Volo: integrata nelle pillole condizioni (unico bottone sopra la barra PV in modalità Anelli/Spicchi;
//    fusa nativamente nella riga delle pillole in modalità Pillole / Evocazioni) + leggera ombra staccata da terra
//    (elevation > 0) o bordo tratteggiato terra (elevation < 0) su tokens-layer (z=4).
//  - Spaziatura barra PV adattiva a tutti i moduli (5e 16/10 px).
//  - Direzione (Facing): puntatore chevron auto-adattivo (a filo bordo se libero, oltre l'anello più esterno se presenti
//    anelli condizioni concentrici/spicchi), sempre sotto fog-layer (z=7).

(function () {
    'use strict';

    const DIRS = {
        N: -90,
        NE: -45,
        E: 0,
        SE: 45,
        S: 90,
        SW: 135,
        W: 180,
        NW: -135
    };
    const DIR_ORDER = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

    function normalizeElevation(val) {
        if (val === '' || val === null || val === undefined) return 0;
        const n = parseFloat(val);
        if (!Number.isFinite(n) || n === 0) return 0;
        const clamped = Math.max(-9999, Math.min(9999, n));
        return Math.round(clamped * 10) / 10;
    }

    function normalizeUnit(u) {
        return String(u || '').toLowerCase() === 'm' ? 'm' : 'ft';
    }

    function normalizeFacing(dir) {
        if (!dir) return '';
        const up = String(dir).trim().toUpperCase();
        return Object.prototype.hasOwnProperty.call(DIRS, up) ? up : '';
    }

    function formatElevation(token) {
        if (!token) return null;
        const v = normalizeElevation(token.elevation);
        if (!v) return null;
        const u = normalizeUnit(token.elevUnit);
        // Senza spazio tra valore e unità così formatTitleCase di engine.js lascia "↑30ft" / "↓10ft" / "↑9m" puliti e compatti
        return (v > 0 ? '↑' : '↓') + Math.abs(v) + u;
    }

    function applyMarksToToken(token, marks) {
        if (!token || !marks) return;
        if (marks.elevation !== undefined) {
            const v = normalizeElevation(marks.elevation);
            if (v !== 0) {
                token.elevation = v;
                const u = normalizeUnit(marks.elevUnit !== undefined ? marks.elevUnit : token.elevUnit);
                if (u === 'm') token.elevUnit = 'm';
                else delete token.elevUnit;
            } else {
                delete token.elevation;
                delete token.elevUnit;
            }
        } else if (marks.elevUnit !== undefined && normalizeElevation(token.elevation) !== 0) {
            const u = normalizeUnit(marks.elevUnit);
            if (u === 'm') token.elevUnit = 'm';
            else delete token.elevUnit;
        }

        if (marks.facing !== undefined) {
            const f = normalizeFacing(marks.facing);
            if (f) token.facing = f;
            else delete token.facing;
        }
    }

    function stepFacing(currentFacing, delta) {
        const cur = normalizeFacing(currentFacing);
        if (!cur) return 'N';
        const idx = DIR_ORDER.indexOf(cur);
        const step = delta >= 0 ? 1 : -1;
        return DIR_ORDER[(idx + step + DIR_ORDER.length) % DIR_ORDER.length];
    }

    // Restituisce i soli campi valorizzati per STATE_SYNC (0 byte sui token senza quota né direzione)
    function readNetworkFields(token) {
        const out = {};
        if (!token) return out;
        const elev = normalizeElevation(token.elevation);
        if (elev !== 0) {
            out.elevation = elev;
            if (normalizeUnit(token.elevUnit) === 'm') {
                out.elevUnit = 'm';
            }
        }
        const f = normalizeFacing(token.facing);
        if (f) {
            out.facing = f;
        }
        return out;
    }

    function drawFlightShadow(ctx, token) {
        const elev = normalizeElevation(token.elevation);
        if (elev === 0) return;
        const cx = token.x + token.width / 2;
        const cy = token.y + token.height / 2;
        const r = token.width / 2;

        ctx.save();
        if (elev > 0) {
            const shift = Math.min(14, 5 + Math.round(Math.sqrt(elev) * 0.9));
            ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
            ctx.beginPath();
            ctx.ellipse(cx + shift * 0.75, cy + shift + r * 0.12, r * 0.86, r * 0.68, 0, 0, Math.PI * 2);
            ctx.fill();
        } else {
            ctx.strokeStyle = 'rgba(188, 170, 164, 0.65)';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.arc(cx, cy, r + 3, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.restore();
    }

    // Singola pillola compatta per Quota quando le condizioni usano Anelli/Spicchi.
    // Si adatta dinamicamente all'altezza reale della barra PV del modulo attivo (5e SRD 5.2.1).
    function drawStandaloneElevPill(ctx, eng, token, measuredCustomBarH) {
        const txt = formatElevation(token);
        if (!txt) return;
        const neg = normalizeElevation(token.elevation) < 0;
        const px = token.x;
        const py = token.y;
        const sizePx = token.width;

        const isControlledByMe = !eng.isDM && typeof eng.isTokenControlledByLocalPlayer === 'function'
            ? eng.isTokenControlledByLocalPlayer(token)
            : false;
        const showDetailedHp = eng.isDM || isControlledByMe;
        const hpStyle = eng.hpDisplayStyle || 'bar';
        const showBar = isControlledByMe || hpStyle === 'bar' || hpStyle === 'both';
        const hasHpBar = showBar && token.hpMax && token.hpMax > 0 &&
                         (showDetailedHp || token.hpVisibleToPlayers !== false);

        const barHeight = (measuredCustomBarH !== null && measuredCustomBarH !== undefined)
            ? measuredCustomBarH
            : (showDetailedHp ? 16 : 10);
        const barTopY = hasHpBar ? (py + sizePx - barHeight - 3) : (py + sizePx - 2);

        const pillH = Math.max(16, Math.min(22, Math.round(sizePx * 0.20)));
        const fontSize = Math.max(9, Math.min(12, Math.round(pillH * 0.58)));

        ctx.save();
        ctx.font = `bold ${fontSize}px Arial, sans-serif`;
        const padX = Math.max(6, Math.round(pillH * 0.35));
        const pillW = Math.round(ctx.measureText(txt).width + padX * 2);
        const pillX = Math.round(px + (sizePx - pillW) / 2);
        const pillY = barTopY - pillH - 4; // Stesso margine pulito (2px aria netta) delle pillole condizioni
        const pillR = Math.round(pillH / 2);

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 1;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(pillX, pillY, pillW, pillH, pillR);
        else ctx.rect(pillX, pillY, pillW, pillH);
        ctx.fillStyle = neg ? '#1e1614' : '#0f1b24';
        ctx.fill();
        ctx.restore();

        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(pillX, pillY, pillW, pillH, pillR);
        else ctx.rect(pillX, pillY, pillW, pillH);
        ctx.strokeStyle = neg ? '#bcaaa4' : '#38bdf8';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.fillStyle = neg ? '#efebe9' : '#e0f2fe';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
        ctx.restore();
    }

    // Puntatore chevron auto-adattivo (Opzione 5): aderente al bordo se il token è libero,
    // si sposta appena oltre l'anello più esterno se ci sono condizioni concentriche/a spicchi.
    function drawFacingChevron(ctx, eng, token) {
        const f = normalizeFacing(token.facing);
        if (!f) return;
        const rad = (DIRS[f] * Math.PI) / 180;
        const cx = token.x + token.width / 2;
        const cy = token.y + token.height / 2;
        const baseR = token.width / 2;

        const effectiveStyle = (token.isEvocation || token.category === 'evocazioni')
            ? 'pills'
            : (eng.conditionDisplayStyle || 'concentric');

        let ringCondCount = 0;
        if (Array.isArray(token.conditions) && token.conditions.length > 0) {
            ringCondCount = token.conditions.filter(c => c && !c.isAuraTimer).length;
        } else if (token.condition && token.condition.active && !token.condition.isAuraTimer) {
            ringCondCount = 1;
        }

        let r = baseR + 2;
        if (ringCondCount > 0 && effectiveStyle === 'concentric') {
            r = baseR + 10 + ((ringCondCount - 1) * 20) + 10;
        } else if (ringCondCount > 0 && effectiveStyle === 'segmented') {
            r = baseR + 20;
        }

        const s = Math.max(7, Math.min(11, token.width * 0.095));
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rad);
        ctx.beginPath();
        ctx.moveTo(r + 1, -s * 0.85);
        ctx.lineTo(r + s * 1.15, 0);
        ctx.lineTo(r + 1, s * 0.85);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
        ctx.lineWidth = 5.5;
        ctx.stroke();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
    }

    function ensureSystemBarSpy() {
        const sm = window.systemManager;
        if (!sm || typeof sm.drawTokenHpBar !== 'function' || sm._tokenMarksBarSpied) return;
        const origDrawHp = sm.drawTokenHpBar.bind(sm);
        sm.drawTokenHpBar = function (ctx, token, opts) {
            const res = origDrawHp(ctx, token, opts);
            if (token && res && res.handled) {
                token._tmLastCustomBarH = res.barHeight || (opts && opts.showDetailedHp ? 20 : 12);
            }
            return res;
        };
        sm._tokenMarksBarSpied = true;
    }

    function installOnEngine(eng) {
        if (!eng || eng._tokenMarksInstalled) return false;
        eng._tokenMarksInstalled = true;

        const origRenderTokens = eng.renderTokens.bind(eng);
        eng.renderTokens = function () {
            const ctx = this.ctx && this.ctx.tokens;
            if (ctx && Array.isArray(this.tokens)) {
                for (let i = 0; i < this.tokens.length; i++) {
                    const t = this.tokens[i];
                    if (!t || (!this.isDM && !t.visible)) continue;
                    const elev = normalizeElevation(t.elevation);
                    if (elev !== 0) {
                        const pad = 24;
                        this._dirtyTokenRects.push({
                            x: Math.floor(t.x - pad),
                            y: Math.floor(t.y - pad),
                            w: Math.ceil(t.width + pad * 2),
                            h: Math.ceil(t.height + pad * 2)
                        });
                        drawFlightShadow(ctx, t);
                    }
                }
            }
            origRenderTokens();
        };

        const origDrawOverlays = eng.drawTokenOverlays.bind(eng);
        eng.drawTokenOverlays = function (ctx, token) {
            if (!token || (!this.isDM && !token.visible)) {
                return origDrawOverlays(ctx, token);
            }
            ensureSystemBarSpy();
            token._tmLastCustomBarH = null;

            const elevTxt = formatElevation(token);
            const effectiveStyle = (token.isEvocation || token.category === 'evocazioni')
                ? 'pills'
                : (this.conditionDisplayStyle || 'concentric');

            if (elevTxt && effectiveStyle === 'pills') {
                const neg = normalizeElevation(token.elevation) < 0;
                const elevCond = { text: elevTxt, color: neg ? '#bcaaa4' : '#38bdf8' };
                const prevConds = token.conditions;
                const prevSingle = token.condition;
                const baseList = Array.isArray(prevConds) && prevConds.length > 0
                    ? prevConds
                    : (prevSingle && prevSingle.active ? [prevSingle] : []);
                token.conditions = [elevCond].concat(baseList);
                try {
                    origDrawOverlays(ctx, token);
                } finally {
                    token.conditions = prevConds;
                }
            } else {
                origDrawOverlays(ctx, token);
                if (elevTxt) {
                    drawStandaloneElevPill(ctx, this, token, token._tmLastCustomBarH);
                }
            }

            if (normalizeFacing(token.facing)) {
                drawFacingChevron(ctx, this, token);
            }
        };

        return true;
    }

    window.vttTokenMarks = {
        DIRS,
        DIR_ORDER,
        normalizeElevation,
        normalizeUnit,
        normalizeFacing,
        formatElevation,
        applyMarksToToken,
        stepFacing,
        readNetworkFields,
        installOnEngine
    };

    function tryAutoInstall() {
        if (typeof engine !== 'undefined' && engine) {
            installOnEngine(engine);
        } else if (window.engine) {
            installOnEngine(window.engine);
        }
    }

    tryAutoInstall();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', tryAutoInstall);
    } else {
        setTimeout(tryAutoInstall, 0);
    }
})();
