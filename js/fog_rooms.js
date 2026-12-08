// js/fog_rooms.js — 3.1 Svela Stanze in 1 Clic (Opzione C — Solo DM)
// - Tracciamento stanze Rettangolo (1 drag) e Poligono (clic vertici, chiusura con clic sul 1° punto / doppio clic / Invio / tasto destro / bottone ✔ Chiudi Stanza)
// - Badge porta 🚪 / 👁️ sempre cliccabile anche in ↖️ Muovi (e trascinabile sulla soglia della porta)
// - Collegamento opzionale ai Gruppi di Incontro (2.7): svelando la stanza schiera automaticamente il gruppo rispettando 👁️/👻
// - Eliminazione stanza: di default ricopre la sua area con la Nebbia di Guerra (compatibile con Ctrl+Z)
// - Rinomina inline cliccando sul nome della stanza nella finestra di regia
// - Finestra spostabile/ridimensionabile/collassabile da bottone 🚪 nel dock di destra
// - Solo DM: 0 byte in STATE_SYNC, 0% CPU a riposo, 0 file protetti toccati.

(function () {
    'use strict';
    // Modulo esclusivamente lato Master
    if (!document.getElementById('dm-floating-tools')) return;

    let rooms = []; // { id, name, pts: [[x,y],...], door: {x,y}, revealed: bool, encounterId: string }
    let showOutlines = true;
    let drawMode = null; // null | 'rect' | 'poly'
    let dragRect = null; // { x1, y1, x2, y2 } in coordinate mondo
    let polyPts = [];    // [[worldX, worldY], ...]
    let mouseWorld = null;
    let windowCollapsed = false;
    let savedWinHeight = null;

    let svgOverlay = null;
    let doorsLayer = null;
    let drawOverlay = null;
    let drawHintBar = null;

    const SVG_NS = 'http://www.w3.org/2000/svg';

    function tr(key) {
        return (typeof window.t === 'function') ? window.t(key) : key;
    }

    function toast(msg, ms) {
        if (typeof window.showToast === 'function') window.showToast(msg, ms || 2400);
    }

    function markDirty() {
        if (typeof window.markMapDirty === 'function') window.markMapDirty();
    }

    function getEngine() {
        return (typeof window.engine !== 'undefined' && window.engine) ? window.engine : null;
    }

    function clonePts(pts) {
        if (!Array.isArray(pts)) return [];
        return pts
            .filter(p => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])))
            .map(p => [Math.round(Number(p[0]) * 10) / 10, Math.round(Number(p[1]) * 10) / 10]);
    }

    function computeCentroid(pts) {
        if (!pts || pts.length === 0) return { x: 0, y: 0 };
        let sx = 0, sy = 0;
        for (let i = 0; i < pts.length; i++) {
            sx += pts[i][0];
            sy += pts[i][1];
        }
        return { x: Math.round((sx / pts.length) * 10) / 10, y: Math.round((sy / pts.length) * 10) / 10 };
    }

    function worldToScreen(wx, wy) {
        const eng = getEngine();
        if (!eng) return { x: wx, y: wy };
        return {
            x: wx * eng.scale + eng.offsetX,
            y: wy * eng.scale + eng.offsetY
        };
    }

    function clientToWorld(clientX, clientY) {
        const eng = getEngine();
        const cont = document.getElementById('main-canvas-container');
        if (!eng || !cont) return { x: 0, y: 0 };
        const rect = cont.getBoundingClientRect();
        const sx = clientX - rect.left;
        const sy = clientY - rect.top;
        return eng.screenToWorld(sx, sy);
    }

    // ==================== STILI CSS ====================
    function injectStyles() {
        if (document.getElementById('vtt-fog-rooms-styles')) return;
        const style = document.createElement('style');
        style.id = 'vtt-fog-rooms-styles';
        style.textContent = `
            #dm-fog-rooms-svg {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                z-index: 9;
                pointer-events: none;
                overflow: visible;
            }
            #dm-fog-rooms-doors-layer {
                position: absolute;
                inset: 0;
                z-index: 10;
                pointer-events: none;
                overflow: hidden;
            }
            #dm-fog-rooms-draw-overlay {
                position: absolute;
                inset: 0;
                z-index: 11;
                display: none;
                cursor: crosshair;
                background: transparent;
            }
            #dm-fog-rooms-draw-hint {
                position: absolute;
                top: 12px;
                left: 50%;
                transform: translateX(-50%);
                z-index: 1040;
                display: none;
                align-items: center;
                gap: 8px;
                background: rgba(14, 18, 28, 0.95);
                border: 1.5px solid #38bdf8;
                color: #e0f2fe;
                padding: 6px 12px;
                border-radius: 99px;
                font-size: 11.5px;
                font-weight: bold;
                font-family: sans-serif;
                box-shadow: 0 6px 18px rgba(0,0,0,0.65);
                white-space: nowrap;
            }
            #dm-fog-rooms-draw-hint button {
                padding: 3px 9px;
                border-radius: 99px;
                font-size: 11px;
                font-weight: bold;
                cursor: pointer;
                border: 1px solid transparent;
                margin: 0;
            }
            .fog-room-door-badge {
                position: absolute;
                transform: translate(-50%, -50%);
                width: 30px;
                height: 30px;
                border-radius: 50%;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-size: 14px;
                padding: 0;
                margin: 0;
                cursor: pointer;
                pointer-events: auto;
                user-select: none;
                touch-action: none;
                box-shadow: 0 3px 10px rgba(0,0,0,0.65);
                transition: transform 0.12s ease, box-shadow 0.12s ease;
            }
            .fog-room-door-badge:hover {
                transform: translate(-50%, -50%) scale(1.12);
                box-shadow: 0 0 12px rgba(56, 189, 248, 0.6);
            }
            .fog-room-door-badge.covered {
                background: rgba(3, 105, 161, 0.94);
                border: 2px solid #7dd3fc;
                color: #fff;
            }
            .fog-room-door-badge.revealed {
                background: rgba(22, 101, 52, 0.92);
                border: 2px solid #86efac;
                color: #fff;
            }
            .fog-room-card {
                background: #141824;
                border: 1px solid #2e384e;
                border-radius: 6px;
                padding: 7px 8px;
                display: flex;
                flex-direction: column;
                gap: 5px;
            }
            .fog-room-card.revealed {
                border-color: #16a34a;
                background: #102019;
            }
            .fog-room-name-span {
                font-size: 12px;
                font-weight: bold;
                color: #f1f5f9;
                cursor: text;
                padding: 1px 4px;
                border-radius: 4px;
                border: 1px dashed transparent;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                flex: 1;
                min-width: 0;
            }
            .fog-room-name-span:hover {
                border-color: #64748b;
                background: rgba(255,255,255,0.06);
            }
            .fog-room-name-input {
                flex: 1;
                min-width: 0;
                font-size: 12px;
                font-weight: bold;
                background: #0b0e16;
                color: #fff;
                border: 1px solid #38bdf8;
                border-radius: 4px;
                padding: 1px 5px;
                outline: none;
                margin: 0;
            }
            .fog-room-draw-btn.active {
                background: #0284c7 !important;
                border-color: #7dd3fc !important;
                color: #fff !important;
                box-shadow: 0 0 8px rgba(56, 189, 248, 0.4);
            }
        `;
        document.head.appendChild(style);
    }

    // ==================== OVERLAY MAPPA SOLO DM ====================
    function ensureMapOverlays() {
        const cont = document.getElementById('main-canvas-container');
        if (!cont) return false;

        if (!svgOverlay || !svgOverlay.isConnected) {
            svgOverlay = document.createElementNS(SVG_NS, 'svg');
            svgOverlay.id = 'dm-fog-rooms-svg';
            cont.appendChild(svgOverlay);
        }
        if (!doorsLayer || !doorsLayer.isConnected) {
            doorsLayer = document.createElement('div');
            doorsLayer.id = 'dm-fog-rooms-doors-layer';
            cont.appendChild(doorsLayer);
        }
        if (!drawOverlay || !drawOverlay.isConnected) {
            drawOverlay = document.createElement('div');
            drawOverlay.id = 'dm-fog-rooms-draw-overlay';
            cont.appendChild(drawOverlay);
            bindDrawOverlayEvents();
        }
        if (!drawHintBar || !drawHintBar.isConnected) {
            drawHintBar = document.createElement('div');
            drawHintBar.id = 'dm-fog-rooms-draw-hint';
            cont.appendChild(drawHintBar);
        }
        return true;
    }

    function updateDrawHintBar() {
        ensureMapOverlays();
        if (!drawHintBar) return;
        if (!drawMode) {
            drawHintBar.style.display = 'none';
            if (drawOverlay) drawOverlay.style.display = 'none';
            return;
        }
        if (drawOverlay) drawOverlay.style.display = 'block';
        drawHintBar.style.display = 'flex';
        drawHintBar.innerHTML = '';

        const msg = document.createElement('span');
        if (drawMode === 'rect') {
            msg.textContent = tr('▭ Trascina sulla mappa per tracciare la stanza');
            drawHintBar.appendChild(msg);
        } else {
            msg.textContent = polyPts.length >= 3
                ? `${tr('⬡ Vertici')}: ${polyPts.length} — ${tr('clicca il 1° punto verde, doppio clic o premi Invio')}`
                : `${tr('⬡ Clicca sulla mappa per aggiungere vertici')} (${polyPts.length}/3)`;
            drawHintBar.appendChild(msg);

            if (polyPts.length >= 3) {
                const btnFinish = document.createElement('button');
                btnFinish.id = 'btn-fog-room-finish-poly';
                btnFinish.type = 'button';
                btnFinish.style.background = '#16a34a';
                btnFinish.style.borderColor = '#4ade80';
                btnFinish.style.color = '#fff';
                btnFinish.textContent = tr('✔ Chiudi Stanza');
                btnFinish.addEventListener('click', (e) => { e.stopPropagation(); finishPolygonRoom(); });
                drawHintBar.appendChild(btnFinish);
            }
            if (polyPts.length > 0) {
                const btnUndoPt = document.createElement('button');
                btnUndoPt.type = 'button';
                btnUndoPt.style.background = '#334155';
                btnUndoPt.style.borderColor = '#64748b';
                btnUndoPt.style.color = '#e2e8f0';
                btnUndoPt.textContent = '↶';
                btnUndoPt.title = tr('Rimuovi ultimo vertice (Backspace)');
                btnUndoPt.addEventListener('click', (e) => {
                    e.stopPropagation();
                    polyPts.pop();
                    updateDrawHintBar();
                    renderMapOverlay();
                });
                drawHintBar.appendChild(btnUndoPt);
            }
        }

        const btnCancel = document.createElement('button');
        btnCancel.type = 'button';
        btnCancel.style.background = '#7f1d1d';
        btnCancel.style.borderColor = '#ef4444';
        btnCancel.style.color = '#fecaca';
        btnCancel.textContent = tr('✕ Annulla');
        btnCancel.addEventListener('click', (e) => { e.stopPropagation(); setDrawMode(null); });
        drawHintBar.appendChild(btnCancel);
    }

    function setDrawMode(mode) {
        drawMode = (mode === 'rect' || mode === 'poly') ? mode : null;
        dragRect = null;
        polyPts = [];
        mouseWorld = null;
        document.querySelectorAll('.fog-room-draw-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.fogRoomMode === drawMode);
        });
        updateDrawHintBar();
        renderMapOverlay();
    }

    function createRoomFromPoints(rawPts) {
        const pts = clonePts(rawPts);
        if (pts.length < 3) return null;
        const c = computeCentroid(pts);
        const room = {
            id: 'froom_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            name: `${tr('Stanza')} ${rooms.length + 1}`,
            pts,
            door: { x: c.x, y: c.y },
            revealed: false,
            encounterId: ''
        };
        rooms.push(room);
        markDirty();
        renderWindowList();
        renderMapOverlay();
        updateBadges();
        toast(`🚪 «${room.name}» ${tr('aggiunta! Clicca la porta per svelarla.')}`);
        return room;
    }

    function finishPolygonRoom() {
        if (polyPts.length < 3) {
            toast(tr('⚠️ Servono almeno 3 vertici per chiudere una stanza poligonale.'));
            return null;
        }
        const pts = polyPts.slice();
        setDrawMode(null);
        return createRoomFromPoints(pts);
    }

    function isNearFirstPolyPoint(clientX, clientY) {
        if (polyPts.length < 3) return false;
        const cont = document.getElementById('main-canvas-container');
        if (!cont) return false;
        const rect = cont.getBoundingClientRect();
        const sx = clientX - rect.left;
        const sy = clientY - rect.top;
        const p0 = worldToScreen(polyPts[0][0], polyPts[0][1]);
        return Math.hypot(sx - p0.x, sy - p0.y) <= 16;
    }

    function bindDrawOverlayEvents() {
        if (!drawOverlay || drawOverlay._bound) return;
        drawOverlay._bound = true;

        drawOverlay.addEventListener('pointerdown', (e) => {
            if (!drawMode) return;
            if (e.button === 2) return; // gestito da contextmenu
            e.preventDefault();
            e.stopPropagation();

            const eng = getEngine();
            if (!eng || !eng.mapImage) {
                toast(tr('⚠️ Carica prima una mappa per tracciare le stanze.'));
                setDrawMode(null);
                return;
            }

            const wPos = clientToWorld(e.clientX, e.clientY);
            if (drawMode === 'rect') {
                dragRect = { x1: wPos.x, y1: wPos.y, x2: wPos.x, y2: wPos.y };
                try { drawOverlay.setPointerCapture(e.pointerId); } catch (err) {}
                renderMapOverlay();
            } else if (drawMode === 'poly') {
                // Clic vicino al 1° vertice con almeno 3 punti -> chiude subito la stanza!
                if (isNearFirstPolyPoint(e.clientX, e.clientY)) {
                    finishPolygonRoom();
                    return;
                }
                // Evita duplicati ravvicinati (es. doppio clic rapido sullo stesso pixel)
                const last = polyPts[polyPts.length - 1];
                if (last) {
                    const lastScr = worldToScreen(last[0], last[1]);
                    const curScr = worldToScreen(wPos.x, wPos.y);
                    if (Math.hypot(curScr.x - lastScr.x, curScr.y - lastScr.y) < 5) {
                        if (polyPts.length >= 3) finishPolygonRoom();
                        return;
                    }
                }
                polyPts.push([Math.round(wPos.x * 10) / 10, Math.round(wPos.y * 10) / 10]);
                updateDrawHintBar();
                renderMapOverlay();
            }
        });

        drawOverlay.addEventListener('pointermove', (e) => {
            if (!drawMode) return;
            const wPos = clientToWorld(e.clientX, e.clientY);
            mouseWorld = wPos;
            if (drawMode === 'rect' && dragRect) {
                dragRect.x2 = wPos.x;
                dragRect.y2 = wPos.y;
                renderMapOverlay();
            } else if (drawMode === 'poly' && polyPts.length > 0) {
                renderMapOverlay();
            }
        });

        drawOverlay.addEventListener('pointerup', (e) => {
            if (drawMode !== 'rect' || !dragRect) return;
            e.preventDefault();
            e.stopPropagation();
            const { x1, y1, x2, y2 } = dragRect;
            dragRect = null;
            const lx = Math.min(x1, x2), rx = Math.max(x1, x2);
            const ty = Math.min(y1, y2), by = Math.max(y1, y2);
            if ((rx - lx) >= 15 && (by - ty) >= 15) {
                setDrawMode(null);
                createRoomFromPoints([[lx, ty], [rx, ty], [rx, by], [lx, by]]);
            } else {
                renderMapOverlay();
            }
        });

        drawOverlay.addEventListener('dblclick', (e) => {
            if (drawMode !== 'poly') return;
            e.preventDefault();
            e.stopPropagation();
            if (polyPts.length >= 3) {
                finishPolygonRoom();
            }
        });

        drawOverlay.addEventListener('contextmenu', (e) => {
            if (!drawMode) return;
            e.preventDefault();
            e.stopPropagation();
            if (drawMode === 'poly' && polyPts.length >= 3) {
                finishPolygonRoom();
            } else {
                setDrawMode(null);
            }
        });
    }

    // ==================== NEBBIA DI GUERRA + UNDO + INCONTRI ====================
    function applyPolygonToFog(pts, reveal, label) {
        const eng = getEngine();
        if (!eng || !eng.layers || !eng.layers.fog || !eng.ctx || !eng.ctx.fog || !pts || pts.length < 3) return false;

        const ptsObj = pts.map(p => ({ x: p[0], y: p[1] }));
        if (window.vttUndo && typeof window.vttUndo.beginFog === 'function') {
            window.vttUndo.beginFog(label || (reveal ? 'Svela Stanza' : 'Copri Stanza'));
            if (typeof window.vttUndo.trackFog === 'function') window.vttUndo.trackFog(ptsObj, 12);
        }

        const ctx = eng.ctx.fog;
        ctx.save();
        ctx.globalCompositeOperation = reveal ? 'destination-out' : 'source-over';
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
            ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        eng._fogStateAll = 'mixed';
        eng._fogHitData = null;

        if (window.vttUndo && typeof window.vttUndo.endFog === 'function') {
            window.vttUndo.endFog(label || (reveal ? 'Svela Stanza' : 'Copri Stanza'));
        }
        if (typeof window.syncFog === 'function') window.syncFog();
        markDirty();
        return true;
    }

    function setRoomRevealed(roomId, reveal) {
        const room = rooms.find(r => r.id === roomId);
        if (!room) return false;
        const target = !!reveal;
        room.revealed = target;
        applyPolygonToFog(room.pts, target, `${target ? tr('Svela Stanza') : tr('Copri Stanza')}: ${room.name}`);

        let deployedCount = 0;
        if (target && room.encounterId && window.vttEncounterGroups && typeof window.vttEncounterGroups.deployGroup === 'function') {
            const res = window.vttEncounterGroups.deployGroup(room.encounterId);
            if (Array.isArray(res)) deployedCount = res.length;
        }

        renderWindowList();
        renderMapOverlay();
        updateBadges();

        if (target && deployedCount > 0) {
            toast(`🚪 «${room.name}» ${tr('svelata')} + ⚔️ ${deployedCount} ${tr('token schierati!')}`);
        } else {
            toast(target ? `☀️ «${room.name}» ${tr('svelata!')}` : `☁️ «${room.name}» ${tr('coperta di nebbia')}`);
        }
        return true;
    }

    function toggleRoom(roomId) {
        const room = rooms.find(r => r.id === roomId);
        if (!room) return false;
        return setRoomRevealed(roomId, !room.revealed);
    }

    // Eliminazione stanza: di default ricopre la sua area con la Nebbia di Guerra!
    function deleteRoom(roomId, keepCurrentFog) {
        const idx = rooms.findIndex(r => r.id === roomId);
        if (idx < 0) return false;
        const room = rooms[idx];
        if (!keepCurrentFog) {
            applyPolygonToFog(room.pts, false, `${tr('Elimina Stanza')}: ${room.name}`);
        }
        rooms.splice(idx, 1);
        markDirty();
        renderWindowList();
        renderMapOverlay();
        updateBadges();
        toast(`🗑️ «${room.name}» ${tr('eliminata (nebbia ripristinata)')}`);
        return true;
    }

    function renameRoom(roomId, newName) {
        const room = rooms.find(r => r.id === roomId);
        if (!room) return false;
        const clean = String(newName || '').trim().slice(0, 50);
        if (!clean) return false;
        room.name = clean;
        markDirty();
        renderWindowList();
        renderMapOverlay();
        return true;
    }

    function setRoomEncounter(roomId, encounterId) {
        const room = rooms.find(r => r.id === roomId);
        if (!room) return false;
        room.encounterId = String(encounterId || '');
        markDirty();
        renderMapOverlay();
        return true;
    }

    function coverAllRooms() {
        if (rooms.length === 0) return;
        const eng = getEngine();
        if (!eng || !eng.layers || !eng.layers.fog) return;
        const run = () => {
            const ctx = eng.ctx.fog;
            ctx.save();
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = '#000000';
            rooms.forEach(r => {
                r.revealed = false;
                if (!r.pts || r.pts.length < 3) return;
                ctx.beginPath();
                ctx.moveTo(r.pts[0][0], r.pts[0][1]);
                for (let i = 1; i < r.pts.length; i++) ctx.lineTo(r.pts[i][0], r.pts[i][1]);
                ctx.closePath();
                ctx.fill();
            });
            ctx.restore();
            eng._fogStateAll = 'mixed';
            eng._fogHitData = null;
        };
        if (window.vttUndo && typeof window.vttUndo.withFullFog === 'function') {
            window.vttUndo.withFullFog(tr('Copri tutte le stanze'), run);
        } else {
            run();
        }
        if (typeof window.syncFog === 'function') window.syncFog();
        markDirty();
        renderWindowList();
        renderMapOverlay();
        updateBadges();
        toast(tr('☁️ Tutte le stanze ricoperte di nebbia'));
    }

    function revealAllRooms() {
        if (rooms.length === 0) return;
        const eng = getEngine();
        if (!eng || !eng.layers || !eng.layers.fog) return;
        let deployedTotal = 0;
        const run = () => {
            const ctx = eng.ctx.fog;
            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            ctx.fillStyle = '#000000';
            rooms.forEach(r => {
                r.revealed = true;
                if (!r.pts || r.pts.length < 3) return;
                ctx.beginPath();
                ctx.moveTo(r.pts[0][0], r.pts[0][1]);
                for (let i = 1; i < r.pts.length; i++) ctx.lineTo(r.pts[i][0], r.pts[i][1]);
                ctx.closePath();
                ctx.fill();
            });
            ctx.restore();
            eng._fogStateAll = 'mixed';
            eng._fogHitData = null;
        };
        if (window.vttUndo && typeof window.vttUndo.withFullFog === 'function') {
            window.vttUndo.withFullFog(tr('Svela tutte le stanze'), run);
        } else {
            run();
        }
        rooms.forEach(r => {
            if (r.encounterId && window.vttEncounterGroups && typeof window.vttEncounterGroups.deployGroup === 'function') {
                const res = window.vttEncounterGroups.deployGroup(r.encounterId);
                if (Array.isArray(res)) deployedTotal += res.length;
            }
        });
        if (typeof window.syncFog === 'function') window.syncFog();
        markDirty();
        renderWindowList();
        renderMapOverlay();
        updateBadges();
        toast(deployedTotal > 0
            ? `☀️ ${tr('Tutte le stanze svelate')} + ⚔️ ${deployedTotal} ${tr('token schierati!')}`
            : tr('☀️ Tutte le stanze svelate!'));
    }

    // ==================== RENDER OVERLAY SVG + PORTE ====================
    function renderMapOverlay() {
        if (!ensureMapOverlays()) return;
        const eng = getEngine();
        const hasMap = !!(eng && eng.mapImage);

        // Pulisci SVG e porte
        while (svgOverlay.firstChild) svgOverlay.removeChild(svgOverlay.firstChild);
        doorsLayer.innerHTML = '';

        if (!hasMap) return;

        // 1. Disegna stanze salvate (se showOutlines attivo o durante disegno)
        const visibleRooms = showOutlines || !!drawMode;
        if (visibleRooms) {
            rooms.forEach(r => {
                if (!r.pts || r.pts.length < 3) return;
                const screenPts = r.pts.map(p => worldToScreen(p[0], p[1]));
                const poly = document.createElementNS(SVG_NS, 'polygon');
                poly.setAttribute('points', screenPts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
                poly.setAttribute('fill', r.revealed ? 'rgba(74, 222, 128, 0.06)' : 'rgba(56, 189, 248, 0.11)');
                poly.setAttribute('stroke', r.revealed ? '#4ade80' : '#38bdf8');
                poly.setAttribute('stroke-width', '2');
                poly.setAttribute('stroke-dasharray', '7 4');
                svgOverlay.appendChild(poly);

                // Etichetta nome stanza al centroide
                const c = computeCentroid(r.pts);
                const cs = worldToScreen(c.x, c.y);
                const labelTxt = r.name + (r.encounterId ? ' ⚔️' : '');
                const txt = document.createElementNS(SVG_NS, 'text');
                txt.setAttribute('x', cs.x.toFixed(1));
                txt.setAttribute('y', (cs.y - 20).toFixed(1));
                txt.setAttribute('text-anchor', 'middle');
                txt.setAttribute('fill', r.revealed ? '#bbf7d0' : '#bae6fd');
                txt.setAttribute('font-size', '11');
                txt.setAttribute('font-weight', 'bold');
                txt.setAttribute('font-family', 'sans-serif');
                txt.setAttribute('paint-order', 'stroke');
                txt.setAttribute('stroke', 'rgba(10,14,22,0.92)');
                txt.setAttribute('stroke-width', '4');
                txt.textContent = labelTxt;
                svgOverlay.appendChild(txt);
            });
        }

        // 2. Badge porta 🚪 / 👁️ cliccabili (e trascinabili) sempre attivi anche in ↖️ Muovi!
        if (showOutlines && !drawMode) {
            rooms.forEach(r => {
                const d = r.door || computeCentroid(r.pts);
                const ds = worldToScreen(d.x, d.y);
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'fog-room-door-badge ' + (r.revealed ? 'revealed' : 'covered');
                btn.dataset.fogRoomDoor = r.id;
                btn.style.left = `${ds.x.toFixed(1)}px`;
                btn.style.top = `${ds.y.toFixed(1)}px`;
                btn.textContent = r.revealed ? '👁️' : '🚪';
                btn.title = `${r.name} — ${r.revealed ? tr('Clicca per coprire di nebbia') : tr('Clicca per svelare la stanza')} (${tr('Trascina per spostare la porta')})`;
                bindDoorBadgeInteraction(btn, r);
                doorsLayer.appendChild(btn);
            });
        }

        // 3. Anteprima Rettangolo durante drag
        if (drawMode === 'rect' && dragRect) {
            const p1 = worldToScreen(Math.min(dragRect.x1, dragRect.x2), Math.min(dragRect.y1, dragRect.y2));
            const p2 = worldToScreen(Math.max(dragRect.x1, dragRect.x2), Math.max(dragRect.y1, dragRect.y2));
            const rectEl = document.createElementNS(SVG_NS, 'rect');
            rectEl.setAttribute('x', p1.x.toFixed(1));
            rectEl.setAttribute('y', p1.y.toFixed(1));
            rectEl.setAttribute('width', Math.max(1, p2.x - p1.x).toFixed(1));
            rectEl.setAttribute('height', Math.max(1, p2.y - p1.y).toFixed(1));
            rectEl.setAttribute('fill', 'rgba(251, 191, 36, 0.18)');
            rectEl.setAttribute('stroke', '#fbbf24');
            rectEl.setAttribute('stroke-width', '2');
            rectEl.setAttribute('stroke-dasharray', '6 4');
            svgOverlay.appendChild(rectEl);
        }

        // 4. Anteprima Poligono durante disegno
        if (drawMode === 'poly' && polyPts.length > 0) {
            const sPts = polyPts.map(p => worldToScreen(p[0], p[1]));
            const linePts = sPts.slice();
            if (mouseWorld) linePts.push(worldToScreen(mouseWorld.x, mouseWorld.y));

            const pl = document.createElementNS(SVG_NS, 'polyline');
            pl.setAttribute('points', linePts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '));
            pl.setAttribute('fill', polyPts.length >= 3 ? 'rgba(251, 191, 36, 0.12)' : 'none');
            pl.setAttribute('stroke', '#fbbf24');
            pl.setAttribute('stroke-width', '2');
            svgOverlay.appendChild(pl);

            sPts.forEach((pt, idx) => {
                const isFirstCloseable = (idx === 0 && polyPts.length >= 3);
                const c = document.createElementNS(SVG_NS, 'circle');
                c.setAttribute('cx', pt.x.toFixed(1));
                c.setAttribute('cy', pt.y.toFixed(1));
                c.setAttribute('r', isFirstCloseable ? '8' : '4.5');
                c.setAttribute('fill', isFirstCloseable ? '#22c55e' : '#fbbf24');
                c.setAttribute('stroke', '#fff');
                c.setAttribute('stroke-width', isFirstCloseable ? '2' : '1.2');
                svgOverlay.appendChild(c);
            });
        }
    }

    function bindDoorBadgeInteraction(btn, room) {
        let startX = 0, startY = 0, moved = false, dragging = false;

        btn.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            dragging = true;
            moved = false;
            startX = e.clientX;
            startY = e.clientY;
            try { btn.setPointerCapture(e.pointerId); } catch (err) {}
        });

        btn.addEventListener('pointermove', (e) => {
            if (!dragging) return;
            if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) >= 6) {
                moved = true;
            }
            if (!moved) return;
            const wPos = clientToWorld(e.clientX, e.clientY);
            room.door = { x: Math.round(wPos.x * 10) / 10, y: Math.round(wPos.y * 10) / 10 };
            const ds = worldToScreen(room.door.x, room.door.y);
            btn.style.left = `${ds.x.toFixed(1)}px`;
            btn.style.top = `${ds.y.toFixed(1)}px`;
        });

        btn.addEventListener('pointerup', (e) => {
            if (!dragging) return;
            e.preventDefault();
            e.stopPropagation();
            dragging = false;
            if (moved) {
                markDirty();
            } else {
                toggleRoom(room.id);
            }
        });

        btn.addEventListener('pointercancel', () => { dragging = false; });
    }

    // ==================== FINESTRA DI REGIA STANZE (DOCK DESTRO) ====================
    function updateBadges() {
        const dockBadge = document.getElementById('fog-rooms-dock-badge');
        const headBadge = document.getElementById('fog-rooms-header-count');
        const total = rooms.length;
        const rev = rooms.filter(r => r.revealed).length;
        if (dockBadge) {
            dockBadge.textContent = String(total);
            dockBadge.style.display = total > 0 ? 'inline-flex' : 'none';
        }
        if (headBadge) {
            headBadge.textContent = `${rev}/${total}`;
        }
    }

    function startInlineRename(spanEl, room) {
        if (!spanEl || !spanEl.parentElement) return;
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'fog-room-name-input';
        input.maxLength = 50;
        input.value = room.name;

        let committed = false;
        const finish = (save) => {
            if (committed) return;
            committed = true;
            if (save) {
                const v = input.value.trim();
                if (v && v !== room.name) {
                    renameRoom(room.id, v);
                    return;
                }
            }
            renderWindowList();
        };

        input.addEventListener('keydown', (e) => {
            e.stopPropagation();
            if (e.key === 'Enter') { e.preventDefault(); finish(true); }
            else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
        });
        input.addEventListener('blur', () => finish(true));

        spanEl.replaceWith(input);
        input.focus();
        input.select();
    }

    function renderWindowList() {
        const listEl = document.getElementById('dm-fog-rooms-list');
        if (!listEl) return;
        listEl.innerHTML = '';

        const encGroups = (window.vttEncounterGroups && typeof window.vttEncounterGroups.getGroups === 'function')
            ? (window.vttEncounterGroups.getGroups() || [])
            : [];

        if (rooms.length === 0) {
            const empty = document.createElement('div');
            empty.style.cssText = 'text-align:center; color:#8892a8; font-size:11px; padding:18px 8px; line-height:1.45;';
            empty.textContent = tr('Nessuna stanza su questa mappa. Usa «▭ Rettangolo» o «⬡ Poligono» per tracciare una stanza da svelare in 1 clic.');
            listEl.appendChild(empty);
            return;
        }

        rooms.forEach(r => {
            const card = document.createElement('div');
            card.className = 'fog-room-card' + (r.revealed ? ' revealed' : '');
            card.dataset.fogRoomId = r.id;

            const top = document.createElement('div');
            top.style.cssText = 'display:flex; align-items:center; justify-content:space-between; gap:5px;';

            const icon = document.createElement('span');
            icon.style.fontSize = '13px';
            icon.textContent = r.revealed ? '👁️' : '🚪';

            const nameSpan = document.createElement('span');
            nameSpan.className = 'fog-room-name-span';
            nameSpan.textContent = r.name;
            nameSpan.title = tr('Clicca sul nome per rinominare la stanza');
            nameSpan.addEventListener('click', () => startInlineRename(nameSpan, r));

            const btnToggle = document.createElement('button');
            btnToggle.type = 'button';
            btnToggle.dataset.fogRoomAction = 'toggle';
            btnToggle.style.cssText = `padding:3px 7px; border-radius:4px; font-size:10.5px; font-weight:bold; cursor:pointer; border:1px solid ${r.revealed ? '#64748b' : '#38bdf8'}; background:${r.revealed ? '#334155' : '#0284c7'}; color:#fff; white-space:nowrap; margin:0;`;
            btnToggle.textContent = r.revealed ? tr('☁️ Copri') : tr('☀️ Svela');
            btnToggle.addEventListener('click', () => toggleRoom(r.id));

            const btnDel = document.createElement('button');
            btnDel.type = 'button';
            btnDel.dataset.fogRoomAction = 'delete';
            btnDel.style.cssText = 'padding:3px 6px; border-radius:4px; font-size:10.5px; cursor:pointer; border:1px solid #7f1d1d; background:#3b1818; color:#fca5a5; margin:0;';
            btnDel.textContent = '🗑️';
            btnDel.title = tr('Elimina stanza (ricopre la zona di nebbia)');
            btnDel.addEventListener('click', () => deleteRoom(r.id, false));

            top.appendChild(icon);
            top.appendChild(nameSpan);
            top.appendChild(btnToggle);
            top.appendChild(btnDel);
            card.appendChild(top);

            // Collegamento opzionale Gruppo di Incontro (2.7)
            const encRow = document.createElement('div');
            encRow.style.cssText = 'display:flex; align-items:center; gap:5px; border-top:1px dashed #2e384e; padding-top:4px; font-size:10.5px; color:#d8b4fe;';
            const encLbl = document.createElement('span');
            encLbl.textContent = '⚔️';
            encLbl.title = tr('Gruppo di Incontro da schierare automaticamente allo svelamento');

            const sel = document.createElement('select');
            sel.dataset.fogRoomEnc = r.id;
            sel.style.cssText = 'flex:1; min-width:0; margin:0; padding:2px 4px; background:#0d1018; color:#e9d5ff; border:1px solid #4c2d6e; border-radius:4px; font-size:10.5px; cursor:pointer;';
            const optNone = document.createElement('option');
            optNone.value = '';
            optNone.textContent = `-- ${tr('Nessun gruppo collegato')} --`;
            sel.appendChild(optNone);

            encGroups.forEach(g => {
                const o = document.createElement('option');
                o.value = g.id;
                const parked = (g.members || []).filter(m => m && m.tokenData).length;
                o.textContent = `${g.name} (${parked})`;
                sel.appendChild(o);
            });
            sel.value = encGroups.some(g => g.id === r.encounterId) ? r.encounterId : '';
            sel.addEventListener('change', () => setRoomEncounter(r.id, sel.value));

            encRow.appendChild(encLbl);
            encRow.appendChild(sel);
            card.appendChild(encRow);

            listEl.appendChild(card);
        });
    }

    function openWindow(forceState) {
        const win = document.getElementById('dm-fog-rooms-window');
        if (!win) return;
        const shouldOpen = (typeof forceState === 'boolean') ? forceState : (win.style.display === 'none' || !win.style.display);
        win.style.display = shouldOpen ? 'flex' : 'none';
        if (shouldOpen) {
            renderWindowList();
            updateBadges();
        } else if (drawMode) {
            setDrawMode(null);
        }
    }

    function setupWindowDragAndControls() {
        const btnToggle = document.getElementById('btn-toggle-fog-rooms');
        const win = document.getElementById('dm-fog-rooms-window');
        const header = document.getElementById('dm-fog-rooms-header');
        const body = document.getElementById('dm-fog-rooms-body');
        const btnClose = document.getElementById('btn-close-fog-rooms');
        const btnCollapse = document.getElementById('btn-collapse-fog-rooms');

        if (btnToggle) btnToggle.addEventListener('click', () => openWindow());
        if (btnClose) btnClose.addEventListener('click', () => openWindow(false));

        if (btnCollapse && win && body) {
            btnCollapse.addEventListener('click', (e) => {
                e.stopPropagation();
                windowCollapsed = !windowCollapsed;
                if (windowCollapsed) {
                    savedWinHeight = win.style.height || `${win.offsetHeight}px`;
                    body.style.display = 'none';
                    win.style.height = 'auto';
                    win.style.resize = 'none';
                    btnCollapse.textContent = '▾';
                } else {
                    body.style.display = 'flex';
                    win.style.height = savedWinHeight || '440px';
                    win.style.resize = 'both';
                    btnCollapse.textContent = '▴';
                }
            });
        }

        // Drag finestra ancorata a top/left (nessun resize invertito!)
        if (header && win) {
            let dragging = false, offX = 0, offY = 0;
            header.addEventListener('pointerdown', (e) => {
                if (e.target && e.target.closest('button')) return;
                dragging = true;
                const r = win.getBoundingClientRect();
                win.style.left = `${r.left}px`;
                win.style.top = `${r.top}px`;
                win.style.right = 'auto';
                win.style.bottom = 'auto';
                offX = e.clientX - r.left;
                offY = e.clientY - r.top;
                try { header.setPointerCapture(e.pointerId); } catch (err) {}
            });
            header.addEventListener('pointermove', (e) => {
                if (!dragging) return;
                const nx = Math.max(4, Math.min(window.innerWidth - 80, e.clientX - offX));
                const ny = Math.max(4, Math.min(window.innerHeight - 40, e.clientY - offY));
                win.style.left = `${nx}px`;
                win.style.top = `${ny}px`;
            });
            header.addEventListener('pointerup', () => { dragging = false; });
            header.addEventListener('pointercancel', () => { dragging = false; });
        }

        // Pulsanti disegno Rettangolo / Poligono
        document.querySelectorAll('.fog-room-draw-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const m = btn.dataset.fogRoomMode;
                setDrawMode(drawMode === m ? null : m);
            });
        });

        const chkOutlines = document.getElementById('fog-rooms-show-outlines');
        if (chkOutlines) {
            chkOutlines.checked = showOutlines;
            chkOutlines.addEventListener('change', (e) => {
                showOutlines = !!e.target.checked;
                renderMapOverlay();
            });
        }

        const btnCoverAll = document.getElementById('btn-fog-rooms-cover-all');
        const btnRevealAll = document.getElementById('btn-fog-rooms-reveal-all');
        if (btnCoverAll) btnCoverAll.addEventListener('click', coverAllRooms);
        if (btnRevealAll) btnRevealAll.addEventListener('click', revealAllRooms);

        // Scorciatoie tastiera durante disegno Poligono / Rettangolo
        window.addEventListener('keydown', (e) => {
            if (!drawMode) return;
            const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
            if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
            if (e.key === 'Escape') {
                e.preventDefault();
                setDrawMode(null);
            } else if (e.key === 'Enter' && drawMode === 'poly' && polyPts.length >= 3) {
                e.preventDefault();
                finishPolygonRoom();
            } else if (e.key === 'Backspace' && drawMode === 'poly' && polyPts.length > 0) {
                e.preventDefault();
                polyPts.pop();
                updateDrawHintBar();
                renderMapOverlay();
            }
        });
    }

    function hookDmEngine() {
        const eng = getEngine();
        if (!eng || eng._vttFogRoomsHooked) return;
        eng._vttFogRoomsHooked = true;

        const origTransform = eng.updateWorkspaceTransform.bind(eng);
        eng.updateWorkspaceTransform = function () {
            const res = origTransform.apply(this, arguments);
            renderMapOverlay();
            return res;
        };

        const origRenderAll = eng.renderAll.bind(eng);
        eng.renderAll = function () {
            const res = origRenderAll.apply(this, arguments);
            renderMapOverlay();
            return res;
        };

        window.addEventListener('resize', () => renderMapOverlay());
    }

    // ==================== SERIALIZZAZIONE PER MAPPA ====================
    function serializeForMap() {
        return rooms.map(r => ({
            id: r.id,
            name: r.name,
            pts: clonePts(r.pts),
            door: r.door ? { x: Number(r.door.x) || 0, y: Number(r.door.y) || 0 } : computeCentroid(r.pts),
            revealed: !!r.revealed,
            encounterId: String(r.encounterId || '')
        }));
    }

    function loadFromMap(saved) {
        setDrawMode(null);
        rooms = [];
        if (Array.isArray(saved)) {
            saved.forEach((raw, idx) => {
                if (!raw || !Array.isArray(raw.pts) || raw.pts.length < 3) return;
                const pts = clonePts(raw.pts);
                if (pts.length < 3) return;
                const c = computeCentroid(pts);
                rooms.push({
                    id: String(raw.id || ('froom_' + idx + '_' + Date.now())),
                    name: String(raw.name || `${tr('Stanza')} ${idx + 1}`).slice(0, 50),
                    pts,
                    door: (raw.door && Number.isFinite(Number(raw.door.x)) && Number.isFinite(Number(raw.door.y)))
                        ? { x: Number(raw.door.x), y: Number(raw.door.y) }
                        : c,
                    revealed: !!raw.revealed,
                    encounterId: String(raw.encounterId || '')
                });
            });
        }
        renderWindowList();
        renderMapOverlay();
        updateBadges();
    }

    function resetForMap() {
        loadFromMap([]);
    }

    function init() {
        injectStyles();
        ensureMapOverlays();
        hookDmEngine();
        setupWindowDragAndControls();
        renderWindowList();
        updateBadges();
    }

    window.vttFogRooms = {
        getRooms: () => rooms.map(r => Object.assign({}, r, { pts: clonePts(r.pts), door: Object.assign({}, r.door) })),
        createRoomFromPoints,
        toggleRoom,
        setRoomRevealed,
        deleteRoom,
        renameRoom,
        setRoomEncounter,
        coverAllRooms,
        revealAllRooms,
        setDrawMode,
        finishPolygonRoom,
        openWindow,
        serializeForMap,
        loadFromMap,
        resetForMap,
        refresh: () => { renderWindowList(); renderMapOverlay(); updateBadges(); }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
