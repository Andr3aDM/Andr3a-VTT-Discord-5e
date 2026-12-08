// js/drag_ruler.js
// Core Andr3a VTT — Righello automatico al trascinamento (Drag Ruler nativo, Scaletta Fascia 2 #2.1)
// Modulo 100% isolato, zero librerie esterne, 0 byte aggiunti in STATE_SYNC, 0% CPU a riposo.
// Avvolge dall'esterno engine.renderUI() (zero modifiche a js/engine.js protetto).
//
// Caratteristiche scelte dall'utente:
//  - Stile A (Linea Tattica Pulita): ancora di partenza, linea a segmenti colorati con contorno scuro,
//    pallini tappa intermedi (Spazio / Clic Destro, Backspace rimuove, Esc annulla drag) e capsula compatta.
//  - 5e (modalità Velocità): legge automaticamente la velocità dalla scheda PG (pcSheet.speed) o Mostro
//    (statblock.speed, inclusa velocità di volo se elevation > 0) -> 3 fasce:
//      * Verde (#22c55e) <= 1x velocità
//      * Ambra (#f59e0b) <= 2x velocità (Scatto)
//      * Rosso (#ef4444) >  2x velocità
//  - Movimento Libero (Shift premuto, modalità "Libero", oppure movimento libero):
//    linea azzurra neutra (#38bdf8) con distanza senza soglie di velocità.
//  - Al rilascio del token sparisce subito (pulizia immediata ui-layer, zero timer).
//  - Abilitabile / disabilitabile per dispositivo (localStorage isolato DM vs Player).

(function () {
    'use strict';

    const isDmPage = () => !!document.getElementById('dm-tool-rail') || !!document.getElementById('sidebar');

    function slugPlayerName() {
        try {
            const n = (typeof network !== 'undefined' && network && network.playerName)
                ? String(network.playerName).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')
                : '';
            return n ? ('_' + n) : '';
        } catch (e) {
            return '';
        }
    }

    function storageKey(suffix) {
        if (isDmPage()) return 'vtt_drag_ruler_dm_' + suffix;
        return 'vtt_drag_ruler_pl' + slugPlayerName() + '_' + suffix;
    }

    function readPref(suffix, fallback) {
        try {
            const v = localStorage.getItem(storageKey(suffix));
            if (v !== null) return v;
            // Fallback su chiave generica player se il nome non è ancora impostato
            if (!isDmPage()) {
                const base = localStorage.getItem('vtt_drag_ruler_pl_' + suffix);
                if (base !== null) return base;
            }
        } catch (e) {}
        return fallback;
    }

    function writePref(suffix, val) {
        try {
            localStorage.setItem(storageKey(suffix), String(val));
            if (!isDmPage()) {
                localStorage.setItem('vtt_drag_ruler_pl_' + suffix, String(val));
            }
        } catch (e) {}
    }

    // Stato preferenze per finestra/scheda (isolato in RAM come dice3d.js)
    // Default SPENTO ('0'): se non serve, tutto resta 100% invariato (Shift attiva comunque al volo in Libero!)
    const prefs = {
        enabled: readPref('enabled', '0') === '1',
        mode: readPref('mode', 'speed'), // 'speed' | 'free'
        diag: readPref('diag', '5e')     // '5e' | 'alt' | 'euclid'
    };

    let drag = null;        // stato del trascinamento corrente (null a riposo)
    let hadOverlay = false; // forza un ultimo clearRect su ui-layer al rilascio
    let cancelHandler = null;
    let hudEl = null;       // mini-barra touch multi-dito (visibile SOLO durante drag attivo)
    let hudVisible = false;
    let lastHudTouchTs = 0;

    function getActiveEngine() {
        if (typeof engine !== 'undefined' && engine) return engine;
        if (window.engine) return window.engine;
        return null;
    }

    function getActiveSystemId() {
        try {
            if (window.systemManager && typeof window.systemManager.getActiveSystemId === 'function') {
                return window.systemManager.getActiveSystemId() || 'dnd5e';
            }
        } catch (e) {}
        return 'dnd5e';
    }

    function parseSpeedNumberFromText(text) {
        if (!text) return null;
        const s = String(text).toLowerCase();
        // Priorità a "(30ft)" o "30 ft" espliciti (es. pcsheet.js produce "9m (30ft)")
        const ftMatch = s.match(/(\d+(?:[.,]\d+)?)\s*(?:ft\.?|piedi|feet)\b/);
        if (ftMatch) {
            const v = parseFloat(ftMatch[1].replace(',', '.'));
            if (Number.isFinite(v) && v > 0) return Math.round(v);
        }
        // Altrimenti metri espliciti (es. "9m", "7,5 m", "12 m") -> converti in ft (1.5m = 5ft)
        const mMatch = s.match(/(\d+(?:[.,]\d+)?)\s*(?:m\.?|metri)\b/);
        if (mMatch) {
            const m = parseFloat(mMatch[1].replace(',', '.'));
            if (Number.isFinite(m) && m > 0) return Math.round((m / 1.5) * 5);
        }
        // Solo numero puro
        const numMatch = s.match(/\b(\d+)\b/);
        if (numMatch) {
            const v = parseInt(numMatch[1], 10);
            if (Number.isFinite(v) && v > 0) return v;
        }
        return null;
    }

    function extractTypedSpeedFt(rawSpeed, kind) {
        if (!rawSpeed) return null;
        if (typeof rawSpeed === 'object') {
            const val = rawSpeed[kind];
            if (typeof val === 'number' && val > 0) return Math.round(val);
            if (val && typeof val === 'object' && typeof val.number === 'number' && val.number > 0) return Math.round(val.number);
            if (typeof val === 'string') return parseSpeedNumberFromText(val);
            return null;
        }
        const s = String(rawSpeed).toLowerCase();
        const patterns = {
            fly: /(?:fly|volare|volo)\s*[:=]?\s*(\d+(?:[.,]\d+)?\s*(?:ft\.?|m\.?|piedi|metri)?)/i,
            swim: /(?:swim|nuotare|nuoto)\s*[:=]?\s*(\d+(?:[.,]\d+)?\s*(?:ft\.?|m\.?|piedi|metri)?)/i,
            burrow: /(?:burrow|scavare|scavo)\s*[:=]?\s*(\d+(?:[.,]\d+)?\s*(?:ft\.?|m\.?|piedi|metri)?)/i
        };
        const re = patterns[kind];
        if (!re) return null;
        const m = s.match(re);
        return m ? parseSpeedNumberFromText(m[1]) : null;
    }

    // Legge la velocità in piedi (ft) del token da pcSheet.speed o statblock.speed (chiamata 1 volta sola a inizio drag!)
    function parseTokenSpeedFt(token) {
        if (!token) return 30;
        const raw = (token.pcSheet && token.pcSheet.speed !== undefined && token.pcSheet.speed !== '')
            ? token.pcSheet.speed
            : ((token.statblock && token.statblock.speed !== undefined && token.statblock.speed !== '')
                ? token.statblock.speed
                : token.speed);
        if (!raw) return 30;

        const elev = Number(token.elevation) || 0;
        if (elev > 0) {
            const fly = extractTypedSpeedFt(raw, 'fly');
            if (fly) return fly;
        } else if (elev < 0) {
            const sub = extractTypedSpeedFt(raw, 'swim') || extractTypedSpeedFt(raw, 'burrow');
            if (sub) return sub;
        }

        if (typeof raw === 'object') {
            const w = raw.walk;
            if (typeof w === 'number' && w > 0) return Math.round(w);
            if (w && typeof w === 'object' && typeof w.number === 'number' && w.number > 0) return Math.round(w.number);
            if (typeof w === 'string') {
                const pw = parseSpeedNumberFromText(w);
                if (pw) return pw;
            }
            return 30;
        }

        // Prendi la prima clausola prima della virgola (velocità base di camminata)
        const basePart = String(raw).split(',')[0];
        return parseSpeedNumberFromText(basePart) || parseSpeedNumberFromText(raw) || 30;
    }

    function segmentSquares(dxPx, dyPx, gridSize, diagMode, diagCarry) {
        const g = gridSize > 0 ? gridSize : 50;
        const gx = Math.abs(dxPx) / g;
        const gy = Math.abs(dyPx) / g;
        if (diagMode === 'euclid') {
            return { sq: Math.sqrt(gx * gx + gy * gy), nextCarry: diagCarry };
        }
        if (diagMode === 'alt') {
            const minG = Math.min(gx, gy);
            const maxG = Math.max(gx, gy);
            const fullDiags = Math.floor(minG + 0.0001);
            const fracDiag = minG - fullDiags;
            const straight = maxG - minG;
            let diagCost = 0;
            let carry = diagCarry;
            for (let i = 0; i < fullDiags; i++) {
                carry++;
                diagCost += (carry % 2 === 0) ? 2 : 1;
            }
            diagCost += fracDiag * ((carry + 1) % 2 === 0 ? 2 : 1);
            return { sq: straight + diagCost, nextCarry: carry };
        }
        // Default: 5e standard (Chebyshev 5-5-5: 1 diagonale = 1 quadretto)
        return { sq: Math.max(gx, gy), nextCarry: diagCarry };
    }

    function isFreeMoveOn(ds) {
        return !!(ds && (ds.shiftFreeMove || ds.touchFreeMove));
    }

    function isRulerVisibleNow() {
        return !!(drag && drag.moved && (prefs.enabled || isFreeMoveOn(drag)));
    }

    function isNeutralMode(ds) {
        if (!ds) return true;
        if (isFreeMoveOn(ds)) return true;
        if (prefs.mode === 'free') return true;
        const sys = getActiveSystemId();
        if (sys !== 'dnd5e') return true;
        return false;
    }

    function colorForFt(cumFt, speedFt, neutral) {
        if (neutral) return '#38bdf8';
        if (cumFt <= speedFt + 0.01) return '#22c55e';
        if (cumFt <= speedFt * 2 + 0.01) return '#f59e0b';
        return '#ef4444';
    }

    function translateLabel(key) {
        return (typeof window.t === 'function') ? window.t(key) : key;
    }

    function formatDistanceLabel(totalSq, speedFt, neutral) {
        const ft = Math.round(totalSq * 5);
        const mRaw = totalSq * 1.5;
        const mStr = (Math.abs(mRaw - Math.round(mRaw)) < 0.05)
            ? String(Math.round(mRaw))
            : mRaw.toFixed(1).replace('.', ',');
        const sqStr = (Math.abs(totalSq - Math.round(totalSq)) < 0.05)
            ? String(Math.round(totalSq))
            : totalSq.toFixed(1);
        let text = `${ft} ft · ${mStr} m (${sqStr} q)`;
        if (!neutral) {
            if (ft > speedFt * 2) text += ' · ' + translateLabel('Oltre!');
            else if (ft > speedFt) text += ' · ' + translateLabel('Scatto');
        }
        return { text, ft };
    }

    function drawColoredSegment(ctx, p0, p1, startFt, segFt, speedFt, neutral, scale, ox, oy) {
        const thresholds = neutral ? [] : [speedFt, speedFt * 2];
        const cuts = [0];
        if (segFt > 0.01) {
            for (let i = 0; i < thresholds.length; i++) {
                const th = thresholds[i];
                if (th > startFt && th < startFt + segFt) {
                    cuts.push((th - startFt) / segFt);
                }
            }
        }
        cuts.push(1);
        cuts.sort((a, b) => a - b);

        for (let i = 0; i < cuts.length - 1; i++) {
            const t0 = cuts[i];
            const t1 = cuts[i + 1];
            const midFt = startFt + segFt * ((t0 + t1) / 2);
            const col = colorForFt(midFt, speedFt, neutral);
            const sx0 = (p0.x + (p1.x - p0.x) * t0) * scale + ox;
            const sy0 = (p0.y + (p1.y - p0.y) * t0) * scale + oy;
            const sx1 = (p0.x + (p1.x - p0.x) * t1) * scale + ox;
            const sy1 = (p0.y + (p1.y - p0.y) * t1) * scale + oy;

            ctx.save();
            ctx.lineCap = 'round';
            // Contorno nero nitido per contrasto su qualsiasi mappa
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.moveTo(sx0, sy0);
            ctx.lineTo(sx1, sy1);
            ctx.stroke();

            ctx.strokeStyle = col;
            ctx.lineWidth = 3.8;
            ctx.beginPath();
            ctx.moveTo(sx0, sy0);
            ctx.lineTo(sx1, sy1);
            ctx.stroke();
            ctx.restore();
        }
    }

    function drawDragRuler(ctx, eng, ds) {
        if (ds.speedFt === null || ds.speedFt === undefined) {
            ds.speedFt = parseTokenSpeedFt(ds.token);
        }
        const gridSize = (eng.grid && eng.grid.size > 0) ? eng.grid.size : 50;
        const s = eng.scale || 1;
        const ox = eng.offsetX || 0;
        const oy = eng.offsetY || 0;
        const neutral = isNeutralMode(ds);

        const points = [{ x: ds.startX, y: ds.startY }]
            .concat(ds.waypoints)
            .concat([{ x: ds.curX, y: ds.curY }]);

        let totalSq = 0;
        let carry = 0;
        const segs = [];
        for (let i = 0; i < points.length - 1; i++) {
            const p0 = points[i];
            const p1 = points[i + 1];
            const res = segmentSquares(p1.x - p0.x, p1.y - p0.y, gridSize, prefs.diag, carry);
            carry = res.nextCarry;
            const startSq = totalSq;
            totalSq += res.sq;
            segs.push({ p0, p1, startSq, segSq: res.sq, endSq: totalSq });
        }

        ctx.save();

        // 1. Ancora di partenza
        const pStart = points[0];
        ctx.beginPath();
        ctx.arc(pStart.x * s + ox, pStart.y * s + oy, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = colorForFt(0, ds.speedFt, neutral);
        ctx.stroke();

        // 2. Segmenti colorati (Stile A)
        for (let i = 0; i < segs.length; i++) {
            const sg = segs[i];
            drawColoredSegment(ctx, sg.p0, sg.p1, sg.startSq * 5, sg.segSq * 5, ds.speedFt, neutral, s, ox, oy);
        }

        // 3. Waypoint intermedi + parziale compatto
        for (let i = 1; i < points.length - 1; i++) {
            const wp = points[i];
            const wx = wp.x * s + ox;
            const wy = wp.y * s + oy;
            const cumFt = Math.round(segs[i - 1].endSq * 5);
            const col = colorForFt(cumFt, ds.speedFt, neutral);

            ctx.beginPath();
            ctx.arc(wx, wy, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = '#0f172a';
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = col;
            ctx.stroke();

            const sub = `${cumFt}ft`;
            ctx.font = 'bold 10.5px Arial, sans-serif';
            const tw = Math.ceil(ctx.measureText(sub).width) + 8;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(wx - tw / 2, wy - 22, tw, 15, 7);
            else ctx.rect(wx - tw / 2, wy - 22, tw, 15);
            ctx.fill();
            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(sub, wx, wy - 14.5);
        }

        // 4. Pallino finale + capsula etichetta ad alto contrasto
        const pEnd = points[points.length - 1];
        const ex = pEnd.x * s + ox;
        const ey = pEnd.y * s + oy;
        const lbl = formatDistanceLabel(totalSq, ds.speedFt, neutral);
        const endCol = colorForFt(lbl.ft, ds.speedFt, neutral);

        ctx.beginPath();
        ctx.arc(ex, ey, 5, 0, Math.PI * 2);
        ctx.fillStyle = endCol;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#000';
        ctx.stroke();

        ctx.font = 'bold 12.5px Arial, sans-serif';
        const textW = Math.ceil(ctx.measureText(lbl.text).width);
        const boxW = textW + 18;
        const boxH = 24;
        let bx = Math.round(ex + 16);
        let by = Math.round(ey - 34);
        const uiW = eng.layers && eng.layers.ui ? eng.layers.ui.width : 1200;
        if (bx + boxW > uiW - 8) bx = Math.round(ex - boxW - 16);
        if (by < 8) by = Math.round(ey + 18);

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
        ctx.shadowBlur = 5;
        ctx.shadowOffsetY = 2;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx, by, boxW, boxH, 12);
        else ctx.rect(bx, by, boxW, boxH);
        ctx.fillStyle = 'rgba(15, 20, 30, 0.94)';
        ctx.fill();
        ctx.restore();

        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(bx, by, boxW, boxH, 12);
        else ctx.rect(bx, by, boxW, boxH);
        ctx.strokeStyle = endCol;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl.text, bx + boxW / 2, by + boxH / 2 + 0.5);

        ctx.restore();

        // Salva l'ultimo stato calcolato per ispezione/test
        ds._lastResult = {
            totalSq,
            ft: lbl.ft,
            color: endCol,
            neutral,
            speedFt: ds.speedFt,
            label: lbl.text,
            waypoints: ds.waypoints.length
        };
    }

    // --- Mini-barra flottante multi-touch (visibile SOLO durante il trascinamento col righello attivo) ---
    function ensureHud() {
        if (hudEl) return hudEl;
        const bar = document.createElement('div');
        bar.id = 'vtt-drag-ruler-hud';
        bar.style.cssText = [
            'display:none',
            'position:fixed',
            'top:64px',
            'left:50%',
            'transform:translateX(-50%)',
            'z-index:9500',
            'align-items:center',
            'gap:6px',
            'padding:5px 8px',
            'background:rgba(15,23,42,0.95)',
            'border:1px solid rgba(56,189,248,0.55)',
            'border-radius:999px',
            'box-shadow:0 6px 20px rgba(0,0,0,0.6)',
            'font-family:sans-serif',
            'touch-action:none',
            'user-select:none',
            '-webkit-user-select:none',
            'max-width:96vw',
            'flex-wrap:nowrap'
        ].join(';');

        const mkBtn = (id, labelKey, hintKey, bg, border, onTrigger) => {
            const b = document.createElement('button');
            b.id = id;
            b.type = 'button';
            b.style.cssText = [
                'display:inline-flex',
                'align-items:center',
                'gap:5px',
                'min-height:36px',
                'padding:6px 11px',
                'border-radius:999px',
                `background:${bg}`,
                `border:1px solid ${border}`,
                'color:#f8fafc',
                'font-size:12px',
                'font-weight:700',
                'cursor:pointer',
                'white-space:nowrap',
                'touch-action:none',
                'line-height:1'
            ].join(';');
            const lbl = document.createElement('span');
            lbl.className = 'dr-hud-lbl';
            lbl.dataset.key = labelKey;
            b.appendChild(lbl);
            if (hintKey) {
                const hint = document.createElement('span');
                hint.className = 'dr-hud-hint';
                hint.dataset.key = hintKey;
                hint.style.cssText = 'font-size:10px;font-weight:600;color:#94a3b8;background:rgba(255,255,255,0.08);padding:2px 5px;border-radius:4px;';
                b.appendChild(hint);
            }
            const fire = (e, isTouch) => {
                e.preventDefault();
                e.stopPropagation();
                if (isTouch) {
                    lastHudTouchTs = Date.now();
                } else if (Date.now() - lastHudTouchTs < 450) {
                    return;
                }
                onTrigger();
            };
            b.addEventListener('touchstart', (e) => fire(e, true), { passive: false });
            b.addEventListener('mousedown', (e) => fire(e, false));
            return b;
        };

        bar.appendChild(mkBtn('dr-hud-wp', '📍 Tappa', 'Spazio', 'rgba(30,41,59,0.95)', '#475569', () => addWaypoint()));
        bar.appendChild(mkBtn('dr-hud-undo', '↩ Indietro', '⌫', 'rgba(30,41,59,0.95)', '#475569', () => popWaypoint()));
        bar.appendChild(mkBtn('dr-hud-free', '🔓 Libero', 'Shift', 'rgba(30,41,59,0.95)', '#475569', () => toggleTouchFreeMove()));
        bar.appendChild(mkBtn('dr-hud-cancel', '✕ Annulla', 'Esc', 'rgba(127,29,29,0.9)', '#ef4444', () => cancel()));

        // Isola completamente tutti gli eventi del 2° dito sull'HUD dal canvas/window sottostante
        // (evita pinch-to-zoom e impedisce al touchend del 2° dito di interrompere il drag del 1° dito!)
        ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mouseup', 'click'].forEach((evName) => {
            bar.addEventListener(evName, (e) => {
                e.preventDefault();
                e.stopPropagation();
            }, { passive: false });
        });

        document.body.appendChild(bar);
        hudEl = bar;
        return bar;
    }

    function syncHud() {
        const visible = isRulerVisibleNow();
        if (!visible) {
            hideHud();
            return;
        }
        const bar = ensureHud();
        if (!hudVisible) {
            bar.style.display = 'flex';
            hudVisible = true;
        }
        const lbls = bar.querySelectorAll('.dr-hud-lbl');
        for (let i = 0; i < lbls.length; i++) {
            const k = lbls[i].dataset.key;
            const txt = translateLabel(k);
            if (lbls[i].textContent !== txt) lbls[i].textContent = txt;
        }
        const hints = bar.querySelectorAll('.dr-hud-hint');
        for (let i = 0; i < hints.length; i++) {
            const k = hints[i].dataset.key;
            const txt = (k === '⌫' || k === 'Shift' || k === 'Esc') ? k : translateLabel(k);
            if (hints[i].textContent !== txt) hints[i].textContent = txt;
        }
        const undoBtn = document.getElementById('dr-hud-undo');
        if (undoBtn) {
            const hasWp = !!(drag && drag.waypoints.length > 0);
            undoBtn.style.opacity = hasWp ? '1' : '0.4';
            undoBtn.disabled = !hasWp;
        }
        const freeBtn = document.getElementById('dr-hud-free');
        if (freeBtn) {
            const freeOn = isFreeMoveOn(drag);
            freeBtn.style.background = freeOn ? 'rgba(14,116,144,0.92)' : 'rgba(30,41,59,0.95)';
            freeBtn.style.borderColor = freeOn ? '#38bdf8' : '#475569';
            freeBtn.dataset.active = freeOn ? '1' : '0';
        }
    }

    function hideHud() {
        if (hudEl && hudVisible) {
            hudEl.style.display = 'none';
            hudVisible = false;
        }
    }

    function installOnEngine(eng) {
        if (!eng || eng._dragRulerInstalled) return false;
        eng._dragRulerInstalled = true;

        const origRenderUI = eng.renderUI.bind(eng);
        eng.renderUI = function (fromAnimLoop) {
            const ctx = this.ctx && this.ctx.ui;
            const activeNow = isRulerVisibleNow();
            // engine.js salta clearRect quando non ha laser/ping/lazo/ruler nativi:
            // puliamo ui-layer PRIMA di origRenderUI solo se attivo o appena spento (0% CPU a riposo).
            if (ctx && (activeNow || hadOverlay)) {
                ctx.clearRect(0, 0, this.layers.ui.width, this.layers.ui.height);
            }
            origRenderUI(fromAnimLoop);
            if (!ctx) return;
            if (activeNow) {
                hadOverlay = true;
                drawDragRuler(ctx, this, drag);
                syncHud();
            } else {
                hadOverlay = false;
                hideHud();
            }
        };
        return true;
    }

    function start(token, opts) {
        if (!token) {
            drag = null;
            hideHud();
            return;
        }
        const options = opts || {};
        const cx = token.x + (token.width || 0) / 2;
        const cy = token.y + (token.height || 0) / 2;
        const groupOrig = [];
        if (Array.isArray(options.groupTokens)) {
            for (let i = 0; i < options.groupTokens.length; i++) {
                const gt = options.groupTokens[i];
                if (gt) groupOrig.push({ token: gt, origX: gt.x, origY: gt.y });
            }
        }
        drag = {
            token,
            origX: token.x,
            origY: token.y,
            groupOrig,
            startX: cx,
            startY: cy,
            curX: cx,
            curY: cy,
            waypoints: [],
            speedFt: null, // letto in modo pigro solo se il righello viene davvero disegnato
            shiftFreeMove: !!options.freeMove,
            touchFreeMove: false,
            moved: false,
            _lastResult: null
        };
    }

    function update(token, opts) {
        if (!drag || !token || drag.token !== token) return;
        const options = opts || {};
        drag.curX = token.x + (token.width || 0) / 2;
        drag.curY = token.y + (token.height || 0) / 2;
        if (options.freeMove !== undefined) {
            drag.shiftFreeMove = !!options.freeMove;
        }
        if (!drag.moved) {
            if (Math.hypot(drag.curX - drag.startX, drag.curY - drag.startY) > 6 || drag.waypoints.length > 0) {
                drag.moved = true;
            }
        }
        if (isRulerVisibleNow() || hadOverlay) {
            const eng = getActiveEngine();
            if (eng) eng.renderUI();
        }
    }

    function addWaypoint() {
        if (!isRulerVisibleNow()) return false;
        const last = drag.waypoints.length > 0
            ? drag.waypoints[drag.waypoints.length - 1]
            : { x: drag.startX, y: drag.startY };
        if (Math.hypot(drag.curX - last.x, drag.curY - last.y) < 10) return false;
        drag.waypoints.push({ x: drag.curX, y: drag.curY });
        const eng = getActiveEngine();
        if (eng) eng.renderUI();
        return true;
    }

    function popWaypoint() {
        if (!isRulerVisibleNow() || drag.waypoints.length === 0) return false;
        drag.waypoints.pop();
        const eng = getActiveEngine();
        if (eng) eng.renderUI();
        return true;
    }

    function toggleTouchFreeMove() {
        if (!drag || !drag.moved) return false;
        drag.touchFreeMove = !drag.touchFreeMove;
        const eng = getActiveEngine();
        if (eng) eng.renderUI();
        return drag.touchFreeMove;
    }

    function end() {
        const wasFreeMove = isFreeMoveOn(drag);
        const wasDrawn = hadOverlay || isRulerVisibleNow();
        drag = null;
        hideHud();
        if (wasDrawn) {
            const eng = getActiveEngine();
            if (eng) eng.renderUI(); // pulizia immediata ui-layer (sparizione istantanea!)
        }
        return { wasFreeMove };
    }

    function cancel() {
        if (!drag || (!prefs.enabled && !isFreeMoveOn(drag))) return false;
        const ds = drag;
        drag = null;
        hideHud();
        // Ripristina le coordinate iniziali del token (e dell'eventuale gruppo)
        if (ds.token) {
            ds.token.x = ds.origX;
            ds.token.y = ds.origY;
        }
        if (Array.isArray(ds.groupOrig)) {
            for (let i = 0; i < ds.groupOrig.length; i++) {
                const it = ds.groupOrig[i];
                if (it && it.token) {
                    it.token.x = it.origX;
                    it.token.y = it.origY;
                }
            }
        }
        if (typeof cancelHandler === 'function') {
            try { cancelHandler(ds); } catch (e) { console.warn('dragRuler cancelHandler:', e); }
        }
        const eng = getActiveEngine();
        if (eng) {
            eng.renderTokensLayer();
            eng.renderUI();
        }
        return true;
    }

    function isActive() {
        return !!(drag && (prefs.enabled || isFreeMoveOn(drag)));
    }

    function setEnabled(val) {
        prefs.enabled = !!val;
        writePref('enabled', prefs.enabled ? '1' : '0');
        if (!prefs.enabled && (!drag || !isFreeMoveOn(drag))) {
            hideHud();
            if (hadOverlay) {
                const eng = getActiveEngine();
                if (eng) eng.renderUI();
            }
        }
        syncControlsUI();
    }

    function setMode(mode) {
        prefs.mode = (mode === 'free') ? 'free' : 'speed';
        writePref('mode', prefs.mode);
        const eng = getActiveEngine();
        if (eng && isRulerVisibleNow()) eng.renderUI();
        syncControlsUI();
    }

    function setDiag(diag) {
        prefs.diag = (diag === 'alt' || diag === 'euclid') ? diag : '5e';
        writePref('diag', prefs.diag);
        const eng = getActiveEngine();
        if (eng && isRulerVisibleNow()) eng.renderUI();
        syncControlsUI();
    }

    function reloadPlayerPrefs() {
        if (isDmPage()) return;
        prefs.enabled = readPref('enabled', '0') === '1';
        prefs.mode = readPref('mode', 'speed');
        prefs.diag = readPref('diag', '5e');
        syncControlsUI();
    }

    function syncControlsUI() {
        // Master UI: pulsante rapido barra strumenti sinistra + box in #token-panel
        const dmRailBtn = document.getElementById('btn-dm-drag-ruler');
        if (dmRailBtn) {
            dmRailBtn.dataset.active = prefs.enabled ? '1' : '0';
            dmRailBtn.style.background = prefs.enabled ? 'rgba(56, 189, 248, 0.24)' : '';
            dmRailBtn.style.borderColor = prefs.enabled ? '#38bdf8' : '';
            dmRailBtn.style.boxShadow = prefs.enabled ? '0 0 0 1px rgba(56, 189, 248, 0.45) inset' : '';
            dmRailBtn.style.opacity = prefs.enabled ? '1' : '0.78';
        }
        const dmChk = document.getElementById('dm-drag-ruler-enabled');
        if (dmChk) dmChk.checked = prefs.enabled;
        const dmMode = document.getElementById('dm-drag-ruler-mode');
        if (dmMode) {
            dmMode.value = prefs.mode;
            dmMode.disabled = !prefs.enabled;
            dmMode.style.opacity = prefs.enabled ? '1' : '0.45';
        }
        const dmDiag = document.getElementById('dm-drag-ruler-diag');
        if (dmDiag) {
            dmDiag.value = prefs.diag;
            dmDiag.disabled = !prefs.enabled;
            dmDiag.style.opacity = prefs.enabled ? '1' : '0.45';
        }

        // Player UI (toolbar button + token panel checkbox)
        const plBtn = document.getElementById('pbtn-drag-ruler-toggle');
        if (plBtn) {
            plBtn.style.opacity = prefs.enabled ? '1' : '0.4';
            plBtn.style.borderBottom = prefs.enabled ? '2px solid #38bdf8' : '2px solid transparent';
            plBtn.dataset.active = prefs.enabled ? '1' : '0';
        }
        const plChk = document.getElementById('ptoken-drag-ruler-toggle');
        if (plChk) plChk.checked = prefs.enabled;
    }

    function bindControlsUI() {
        const dmRailBtn = document.getElementById('btn-dm-drag-ruler');
        if (dmRailBtn && !dmRailBtn._drBound) {
            dmRailBtn._drBound = true;
            dmRailBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                setEnabled(!prefs.enabled);
                if (typeof showToast === 'function') {
                    showToast(translateLabel(prefs.enabled ? '📏 Righello al trascinamento: ATTIVO' : '📏 Righello al trascinamento: SPENTO'));
                }
            });
        }
        const dmChk = document.getElementById('dm-drag-ruler-enabled');
        if (dmChk && !dmChk._drBound) {
            dmChk._drBound = true;
            dmChk.addEventListener('change', () => setEnabled(dmChk.checked));
        }
        const dmMode = document.getElementById('dm-drag-ruler-mode');
        if (dmMode && !dmMode._drBound) {
            dmMode._drBound = true;
            dmMode.addEventListener('change', () => setMode(dmMode.value));
        }
        const dmDiag = document.getElementById('dm-drag-ruler-diag');
        if (dmDiag && !dmDiag._drBound) {
            dmDiag._drBound = true;
            dmDiag.addEventListener('change', () => setDiag(dmDiag.value));
        }

        const plBtn = document.getElementById('pbtn-drag-ruler-toggle');
        if (plBtn && !plBtn._drBound) {
            plBtn._drBound = true;
            plBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                setEnabled(!prefs.enabled);
                if (typeof showToast === 'function') {
                    showToast(translateLabel(prefs.enabled ? '📏 Righello al trascinamento: ATTIVO' : '📏 Righello al trascinamento: SPENTO'));
                }
            });
        }
        const plChk = document.getElementById('ptoken-drag-ruler-toggle');
        if (plChk && !plChk._drBound) {
            plChk._drBound = true;
            plChk.addEventListener('change', () => setEnabled(plChk.checked));
        }
        syncControlsUI();
    }

    // Scorciatoie durante il trascinamento attivo:
    // - Shift: attiva al volo in modalità Libero (anche se il Drag Ruler è SPENTO!)
    // - Spazio = curva, Backspace = togli curva, Esc = annulla drag
    window.addEventListener('keydown', (e) => {
        if (!drag) return;
        const tag = document.activeElement && document.activeElement.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (e.key === 'Shift') {
            drag.shiftFreeMove = true;
            if (drag.moved) {
                const eng = getActiveEngine();
                if (eng) eng.renderUI();
            }
            return;
        }
        if (!isActive()) return;

        if (e.code === 'Space' && isRulerVisibleNow()) {
            e.preventDefault();
            e.stopPropagation();
            addWaypoint();
        } else if (e.code === 'Backspace' && isRulerVisibleNow() && drag.waypoints.length > 0) {
            e.preventDefault();
            e.stopPropagation();
            popWaypoint();
        } else if (e.code === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            cancel();
        }
    }, true);

    window.addEventListener('keyup', (e) => {
        if (!drag) return;
        if (e.key === 'Shift') {
            drag.shiftFreeMove = false;
            if (hadOverlay || isRulerVisibleNow()) {
                const eng = getActiveEngine();
                if (eng) eng.renderUI();
            }
        }
    });

    // Clic destro durante il trascinamento = aggiungi curva (waypoint)
    window.addEventListener('mousedown', (e) => {
        if (e.button === 2 && isRulerVisibleNow()) {
            e.preventDefault();
            e.stopPropagation();
            addWaypoint();
        }
    }, true);

    window.addEventListener('contextmenu', (e) => {
        if (isRulerVisibleNow()) {
            e.preventDefault();
        }
    }, true);

    window.vttDragRuler = {
        installOnEngine,
        parseTokenSpeedFt,
        start,
        update,
        addWaypoint,
        popWaypoint,
        toggleTouchFreeMove,
        end,
        cancel,
        isActive,
        isFreeMoveActive: () => isFreeMoveOn(drag),
        isEnabled: () => prefs.enabled,
        getMode: () => prefs.mode,
        getDiag: () => prefs.diag,
        setEnabled,
        setMode,
        setDiag,
        reloadPlayerPrefs,
        setCancelHandler: (fn) => { cancelHandler = fn; },
        _getState: () => drag ? Object.assign({}, drag._lastResult, {
            moved: drag.moved,
            visible: isRulerVisibleNow(),
            hudVisible,
            freeMove: isFreeMoveOn(drag),
            touchFreeMove: drag.touchFreeMove,
            speedFt: drag.speedFt !== null ? drag.speedFt : parseTokenSpeedFt(drag.token),
            waypoints: drag.waypoints.length
        }) : null
    };

    function autoInit() {
        const eng = getActiveEngine();
        if (eng) installOnEngine(eng);
        bindControlsUI();
    }

    autoInit();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', autoInit);
    } else {
        setTimeout(autoInit, 0);
    }
})();
