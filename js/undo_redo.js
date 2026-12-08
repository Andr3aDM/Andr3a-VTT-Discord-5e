// js/undo_redo.js - Annulla / Ripristina del Master (Ctrl+Z / Ctrl+Y) su Nebbia di Guerra e Disegni
// Solo console del Master (index.html). Nessun file protetto toccato: usa la tela della nebbia esposta dal motore
// (engine.layers.fog / engine.ctx.fog) e gli elenchi dei tratti (engine.publicStrokes / engine.privateStrokes).
// - Nebbia: all'inizio di un tratto copia la nebbia in una tela d'appoggio (copia tela→tela, nessuna rilettura dei pixel);
//   alla fine conserva solo il RETTANGOLO toccato, prima e dopo. Tetto: 15 azioni e ~64 MB in tutto.
// - Disegni: conserva il riferimento al tratto (o all'elenco svuotato da "Pulisci").
// - Rete: dopo annulla/ripristina usa gli stessi invii di sempre (syncFog / syncState): 0 byte in più in STATE_SYNC.
// - Cambio mappa (engine.setMap) azzera lo storico. Non annulla i disegni dei giocatori.
(function () {
    'use strict';
    if (window.vttUndo) return;

    const MAX_STEPS = 15;
    const MAX_BYTES = 64 * 1024 * 1024;

    let undoStack = [];
    let redoStack = [];
    let fogPending = null;      // { minX, minY, maxX, maxY, label }
    let beforeCanvas = null;    // copia della nebbia all'inizio del tratto (riutilizzata)
    let beforeCtx = null;
    const listeners = [];

    const eng = () => (typeof engine !== 'undefined' ? engine : null);
    const tr = (k) => (typeof window.t === 'function' ? window.t(k) : k);
    function toast(msg) { if (typeof window.showToast === 'function') window.showToast(msg, 2200); }
    function fogReady() {
        const e = eng();
        return !!(e && e.layers && e.layers.fog && e.ctx && e.ctx.fog && e.layers.fog.width > 1 && e.layers.fog.height > 1);
    }
    function bytesOf(step) { return step.bytes || 0; }
    function totalBytes() { return undoStack.reduce((n, s) => n + bytesOf(s), 0) + redoStack.reduce((n, s) => n + bytesOf(s), 0); }
    function notify() { listeners.forEach(fn => { try { fn(); } catch (e) {} }); }

    function push(step) {
        undoStack.push(step);
        redoStack = [];               // un'azione nuova cancella i "ripristina"
        while (undoStack.length > MAX_STEPS) undoStack.shift();
        while (undoStack.length > 1 && totalBytes() > MAX_BYTES) undoStack.shift();
        notify();
    }

    function cropFrom(src, x, y, w, h) {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(src, x, y, w, h, 0, 0, w, h);
        return c;
    }

    // ---------- Nebbia ----------
    function beginFog(label) {
        if (!fogReady()) { fogPending = null; return; }
        const fog = eng().layers.fog;
        if (!beforeCanvas) { beforeCanvas = document.createElement('canvas'); beforeCtx = beforeCanvas.getContext('2d'); }
        if (beforeCanvas.width !== fog.width || beforeCanvas.height !== fog.height) {
            beforeCanvas.width = fog.width; beforeCanvas.height = fog.height;
        } else {
            beforeCtx.clearRect(0, 0, beforeCanvas.width, beforeCanvas.height);
        }
        beforeCtx.drawImage(fog, 0, 0);
        fogPending = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity, label: label || 'Nebbia' };
    }

    function trackFog(points, size) {
        if (!fogPending || !Array.isArray(points)) return;
        const r = (Number(size) || 150) / 2 + 4;   // metà pennello + margine per i bordi sfumati
        points.forEach(p => {
            if (!p) return;
            if (p.x - r < fogPending.minX) fogPending.minX = p.x - r;
            if (p.y - r < fogPending.minY) fogPending.minY = p.y - r;
            if (p.x + r > fogPending.maxX) fogPending.maxX = p.x + r;
            if (p.y + r > fogPending.maxY) fogPending.maxY = p.y + r;
        });
    }

    function endFog(label, full) {
        const pend = fogPending;
        fogPending = null;
        if (!pend || !fogReady() || !beforeCanvas) return;
        const fog = eng().layers.fog;
        let x, y, w, h;
        if (full) { x = 0; y = 0; w = fog.width; h = fog.height; }
        else {
            if (!isFinite(pend.minX)) return;
            x = Math.max(0, Math.floor(pend.minX));
            y = Math.max(0, Math.floor(pend.minY));
            w = Math.min(fog.width, Math.ceil(pend.maxX)) - x;
            h = Math.min(fog.height, Math.ceil(pend.maxY)) - y;
            if (w <= 0 || h <= 0) return;
        }
        push({
            type: 'fog', label: label || pend.label, x, y, w, h,
            before: cropFrom(beforeCanvas, x, y, w, h),
            after: cropFrom(fog, x, y, w, h),
            bytes: w * h * 4 * 2
        });
    }

    function recordFullFog(label, fn) {
        beginFog(label);
        try { fn(); } finally { endFog(label, true); }
    }

    function paintFog(step, img) {
        const e = eng();
        if (!fogReady()) return false;
        const ctx = e.ctx.fog;
        ctx.save();
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(step.x, step.y, step.w, step.h);
        ctx.drawImage(img, step.x, step.y);
        ctx.restore();
        e._fogStateAll = 'mixed';
        e._fogHitData = null;
        if (typeof window.syncFog === 'function') window.syncFog();
        if (typeof window.markMapDirty === 'function') window.markMapDirty(true);
        if (typeof e.renderUI === 'function') e.renderUI();
        return true;
    }

    // ---------- Disegni ----------
    function listFor(layer) { const e = eng(); return layer === 'public' ? e.publicStrokes : e.privateStrokes; }
    function setList(layer, arr) { const e = eng(); if (layer === 'public') e.publicStrokes = arr; else e.privateStrokes = arr; }

    function recordStroke(layer, stroke) {
        if (!stroke) return;
        push({ type: 'stroke', layer, stroke, label: layer === 'public' ? 'Disegno (Tutti)' : 'Disegno (Solo DM)', bytes: ((stroke.points || []).length * 16) });
    }
    function recordClear(layer, oldStrokes) {
        if (!Array.isArray(oldStrokes) || oldStrokes.length === 0) return;
        push({ type: 'clear', layer, strokes: oldStrokes.slice(), label: layer === 'public' ? 'Pulisci Disegni (Tutti)' : 'Pulisci Disegni (DM)', bytes: oldStrokes.length * 64 });
    }

    function afterStrokes(layer) {
        const e = eng();
        if (typeof e.renderAll === 'function') e.renderAll();
        if (layer === 'public' && typeof window.syncState === 'function') window.syncState(true);
        if (typeof window.markMapDirty === 'function') window.markMapDirty(true);
    }

    function applyStep(step, direction) {
        // direction: 'undo' | 'redo'
        if (step.type === 'fog') return paintFog(step, direction === 'undo' ? step.before : step.after);
        const list = listFor(step.layer) || [];
        if (step.type === 'stroke') {
            if (direction === 'undo') {
                const i = list.indexOf(step.stroke);
                if (i >= 0) list.splice(i, 1);
            } else if (list.indexOf(step.stroke) < 0) {
                list.push(step.stroke);
            }
        } else if (step.type === 'clear') {
            if (direction === 'undo') {
                // rimette i tratti cancellati prima di quelli aggiunti dopo (es. dai giocatori)
                setList(step.layer, step.strokes.concat(list.filter(s => step.strokes.indexOf(s) < 0)));
            } else {
                const set = new Set(step.strokes);
                setList(step.layer, list.filter(s => !set.has(s)));
            }
        }
        afterStrokes(step.layer);
        return true;
    }

    function isBusy() {
        try { return (typeof isDragging !== 'undefined' && isDragging) || !!fogPending; } catch (e) { return !!fogPending; }
    }

    function undo() {
        if (isBusy() || undoStack.length === 0) return false;
        const step = undoStack.pop();
        applyStep(step, 'undo');
        redoStack.push(step);
        notify();
        toast(`↶ ${tr('Annullato:')} ${tr(step.label)}`);
        return true;
    }
    function redo() {
        if (isBusy() || redoStack.length === 0) return false;
        const step = redoStack.pop();
        applyStep(step, 'redo');
        undoStack.push(step);
        notify();
        toast(`↷ ${tr('Ripristinato:')} ${tr(step.label)}`);
        return true;
    }
    function clear() {
        undoStack = []; redoStack = []; fogPending = null;
        if (beforeCanvas) { beforeCanvas.width = 1; beforeCanvas.height = 1; } // libera la memoria della copia
        notify();
    }

    // ---------- Tastiera e pulsanti ----------
    function isTypingTarget(el) {
        if (!el) return false;
        const tag = (el.tagName || '').toLowerCase();
        return tag === 'input' || tag === 'textarea' || tag === 'select' || !!el.isContentEditable;
    }
    window.addEventListener('keydown', (e) => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
        if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return; // nei campi di testo resta l'annulla del browser
        const k = (e.key || '').toLowerCase();
        const isZ = k === 'z' || e.code === 'KeyZ';
        const isY = k === 'y' || e.code === 'KeyY';
        if (isZ && !e.shiftKey) { e.preventDefault(); undo(); }
        else if (isY || (isZ && e.shiftKey)) { e.preventDefault(); redo(); }
    });

    function refreshButtons() {
        const u = document.getElementById('btn-undo');
        const r = document.getElementById('btn-redo');
        const last = undoStack[undoStack.length - 1];
        const next = redoStack[redoStack.length - 1];
        if (u) { u.disabled = undoStack.length === 0; u.style.opacity = u.disabled ? '0.4' : '1'; u.title = `${tr('Annulla azione')} (Ctrl+Z)` + (last ? `: ${tr(last.label)}` : ''); }
        if (r) { r.disabled = redoStack.length === 0; r.style.opacity = r.disabled ? '0.4' : '1'; r.title = `${tr('Ripristina')} (Ctrl+Y)` + (next ? `: ${tr(next.label)}` : ''); }
    }
    listeners.push(refreshButtons);

    function init() {
        const u = document.getElementById('btn-undo');
        const r = document.getElementById('btn-redo');
        if (u) u.addEventListener('click', () => undo());
        if (r) r.addEventListener('click', () => redo());
        // cambio mappa: storico azzerato (il motore resta intatto: si avvolge solo il metodo dell'istanza)
        const e = eng();
        if (e && typeof e.setMap === 'function' && !e._vttUndoWrapped) {
            const orig = e.setMap;
            e.setMap = function () { clear(); return orig.apply(this, arguments); };
            e._vttUndoWrapped = true;
        }
        refreshButtons();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else setTimeout(init, 0);

    window.vttUndo = {
        beginFog, trackFog, endFog, recordFullFog, recordStroke, recordClear,
        undo, redo, clear,
        canUndo: () => undoStack.length > 0,
        canRedo: () => redoStack.length > 0,
        onChange: (fn) => { if (typeof fn === 'function') listeners.push(fn); },
        // per i test
        _state: () => ({ undo: undoStack.map(s => s.type + ':' + s.label), redo: redoStack.map(s => s.type + ':' + s.label), bytes: totalBytes(), pending: !!fogPending }),
        MAX_STEPS
    };
})();
