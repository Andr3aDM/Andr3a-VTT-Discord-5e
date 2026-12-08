// js/roll_toast.js
// Core (DM + Player): Toast eleganti a scomparsa automatica per tutti i tiri di dado 5e
// - Lo storico completo resta SEMPRE nella finestra Chat (#chat-log)
// - Se la Chat è CHIUSA: mostra il Toast a scomparsa (5,5s) senza aprire la Chat
// - Se la Chat è già APERTA: scrive normalmente in Chat senza mostrare toast ridondanti
// - 3 stili grafici selezionabili per singolo dispositivo (dalla barra in cima alla Chat):
//     1) Stendardo & Sigilli (default DM/Giocatori)
//     2) Emblema Epico (leggibile a colpo d'occhio)
//     3) Pillola Tattica Minimal (ultra-compatta)
// - Effetti dedicati: ✨ Critico Naturale 20 (oro + shimmer), 💀 Fallimento Critico 1 (cremisi + shake).
// - ZERO modifiche ai file protetti, 0 byte in STATE_SYNC, 0% CPU a riposo.
(function () {
    'use strict';

    const AUTO_DISMISS_MS = 5500;
    const MAX_STACK = 3;

    const shownIds = new Set();
    let styleInjected = false;
    let stackEl = null;
    let hooksInstalled = false;
    let suppressCloseToken = 0;
    let pendingSuppressClose = false;

    function tr(key) {
        return (typeof window.t === 'function') ? window.t(key) : key;
    }

    function esc(s) {
        return String(s || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    function isDmPage() {
        return !!document.getElementById('dm-tool-rail') || !!document.getElementById('btn-toggle-secret-area');
    }

    function isTvMode() {
        return false;
    }

    function getRoleKey() {
        return isDmPage() ? 'dm' : 'player';
    }

    function storageKeyStyle(role) {
        return 'vtt_roll_toast_style_' + role;
    }
    function storageKeyPos(role) {
        return 'vtt_roll_toast_pos_' + role;
    }

    function getDefaultStyle(role) {
        return role === 'tv' ? '2' : '1';
    }

    function getStyle(explicitRole) {
        const role = explicitRole || getRoleKey();
        try {
            const saved = localStorage.getItem(storageKeyStyle(role));
            if (saved && ['1', '2', '3', 'off', 'silent'].includes(saved)) return saved;
        } catch (e) {}
        return getDefaultStyle(role);
    }

    function setStyle(val, explicitRole) {
        const role = explicitRole || getRoleKey();
        const clean = ['1', '2', '3', 'off', 'silent'].includes(String(val)) ? String(val) : getDefaultStyle(role);
        try { localStorage.setItem(storageKeyStyle(role), clean); } catch (e) {}
        syncControlsUI();
        return clean;
    }

    function getPosition(explicitRole) {
        const role = explicitRole || getRoleKey();
        try {
            const saved = localStorage.getItem(storageKeyPos(role));
            if (saved && ['bottom-center', 'top-center', 'bottom-right'].includes(saved)) return saved;
        } catch (e) {}
        return 'bottom-center';
    }

    function setPosition(pos, explicitRole) {
        const role = explicitRole || getRoleKey();
        const clean = ['bottom-center', 'top-center', 'bottom-right'].includes(String(pos)) ? String(pos) : 'bottom-center';
        try { localStorage.setItem(storageKeyPos(role), clean); } catch (e) {}
        updateStackPositionClass();
        syncControlsUI();
        return clean;
    }

    function isChatPanelOpen() {
        if (pendingSuppressClose) return false;
        const cp = document.getElementById('chat-panel');
        if (!cp) return false;
        const d = cp.style.display;
        if (d === 'none' || !d) return false;
        return getComputedStyle(cp).display !== 'none';
    }

    function shouldSuppressChatOpen() {
        if (isTvMode()) return true; // Sulla TV la chat NON si apre mai da sola!
        const st = getStyle();
        if (st === 'off') return false;
        return !isChatPanelOpen();
    }

    function markShown(id) {
        if (!id) return true;
        if (shownIds.has(id)) return false;
        shownIds.add(id);
        if (shownIds.size > 200) {
            const first = shownIds.values().next().value;
            shownIds.delete(first);
        }
        return true;
    }

    // --- Parsing universale dei payload DICE_ROLL (5e, Scheda PG, Scheda Mostro, azioni custom) ---
    function parseRollPayload(raw) {
        if (!raw || typeof raw !== 'object') return null;

        const rawPlayer = String(raw.player || '').replace(/\s*\(🔒\s*Segreto DM\)\s*/gi, '').trim();
        let playerActor = rawPlayer;
        let reason = String(raw.reason || raw.label || raw.rollLabel || '').trim();
        const bracketMatch = rawPlayer.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
        if (bracketMatch) {
            playerActor = bracketMatch[1].trim();
            if (!reason) reason = bracketMatch[2].trim();
        } else if (!reason && !raw.charName && !raw.creatureName && rawPlayer && raw.sender && rawPlayer !== String(raw.sender).trim() && !raw.tokenId) {
            // Caso Statblock Mostro non assegnato: player contiene l'etichetta tiro (es. "Morso - TxC") e sender contiene "DM"
            playerActor = '';
            reason = rawPlayer;
        }
        const sender = String(raw.charName || raw.creatureName || playerActor || raw.sender || tr('Giocatore')).trim();
        const isSecret = !!raw.isSecret;

        // 1) Azioni speciali / customHtml
        if (raw.customHtml) {
            return {
                id: raw.id || null,
                kind: 'custom',
                sender,
                reason,
                isSecret,
                formula: String(raw.formula || ''),
                total: String(raw.result || '★'),
                unit: 'INFO',
                details: String(raw.details || '').slice(0, 110),
                badge: '📜 ' + tr('AZIONE')
            };
        }

        // 2) Tiro dadi 5e standard (Pannello Dadi, Scheda PG, Scheda Mostro)
        const expr = String(raw.expression || raw.formula || '');
        const bonus = Number(raw.bonus) || 0;
        const bSign = bonus > 0 ? `+${bonus}` : (bonus < 0 ? `${bonus}` : '');
        const rolls = Array.isArray(raw.rolls) ? raw.rolls : [];

        let isNat20 = false;
        let isNat1 = false;
        let detailsStr = '';
        let totalDisplay = (raw.result !== undefined && raw.result !== null) ? String(raw.result) : '';

        if (raw.mode === 'each' && rolls.length > 0) {
            const isAdvDis = rolls.length === 2 && /vantaggio|svantaggio|adv|dis/i.test(expr);
            const isDis = isAdvDis && /svantaggio|dis/i.test(expr);
            if (isAdvDis) {
                const chosenRaw = isDis ? Math.min(rolls[0].raw, rolls[1].raw) : Math.max(rolls[0].raw, rolls[1].raw);
                const chosenDie = rolls[0].dice;
                if (chosenDie === 20 && chosenRaw === 20) isNat20 = true;
                if (chosenDie === 20 && chosenRaw === 1) isNat1 = true;
                detailsStr = `${tr('Dadi')}: [${rolls.map(r => r.raw).join(', ')}]${bSign ? ' ' + bSign : ''}`;
                if (!totalDisplay) totalDisplay = String(chosenRaw + bonus);
            } else {
                const d20s = rolls.filter(r => r.dice === 20);
                if (d20s.length === 1) {
                    if (d20s[0].raw === 20) isNat20 = true;
                    if (d20s[0].raw === 1) isNat1 = true;
                }
                detailsStr = rolls.map(r => `d${r.dice}: ${r.total}${bSign ? ` (${r.raw}${bSign})` : ''}`).join(' · ');
                if (!totalDisplay) totalDisplay = String(rolls[0].total);
            }
        } else {
            const isSingleD20 = rolls.length === 1 && rolls[0].dice === 20;
            if (isSingleD20) {
                if (rolls[0].raw === 20) isNat20 = true;
                if (rolls[0].raw === 1) isNat1 = true;
            }
            if (rolls.length > 0) {
                detailsStr = `${tr('Dadi')}: [${rolls.map(r => r.raw).join(' + ')}]${bSign ? ' ' + bSign : ''}`;
            } else if (raw.details) {
                detailsStr = String(raw.details);
            }
        }

        const kind = isNat20 ? '5e_crit' : (isNat1 ? '5e_fumble' : '5e_normal');
        const badge = isNat20
            ? '✨ ' + tr('CRITICO NATURALE!')
            : (isNat1 ? '💀 ' + tr('FALLIMENTO CRITICO!') : (isSecret ? '🔒 ' + tr('SEGRETO') : null));
        const unit = isNat20 ? 'NAT 20!' : (isNat1 ? 'NAT 1!' : tr('TOTALE'));
        const formulaLine = expr + (bSign && !expr.includes(bSign) ? ` ${bSign}` : '');

        return {
            id: raw.id || null,
            kind,
            sender,
            reason,
            isSecret,
            formula: formulaLine || tr('Tiro dadi'),
            total: totalDisplay || '0',
            unit,
            details: detailsStr,
            badge
        };
    }

    // --- CSS dei 3 Stili (puro GPU transform/opacity, 0% CPU a riposo) ---
    function injectStyles() {
        if (styleInjected) return;
        styleInjected = true;
        const st = document.createElement('style');
        st.id = 'vtt-roll-toast-styles';
        st.textContent = `
#vtt-roll-toast-stack {
    position: fixed;
    z-index: 9600;
    display: flex;
    flex-direction: column;
    gap: 9px;
    pointer-events: none;
    max-width: calc(100vw - 24px);
    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
}
#vtt-roll-toast-stack.pos-bottom-center { bottom: 22px; left: 50%; transform: translateX(-50%); align-items: center; }
#vtt-roll-toast-stack.pos-top-center { top: 20px; left: 50%; transform: translateX(-50%); align-items: center; }
#vtt-roll-toast-stack.pos-bottom-right { bottom: 22px; right: 86px; align-items: flex-end; }

@keyframes vttRtIn {
    0% { opacity: 0; transform: translateY(16px) scale(0.92); }
    100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes vttRtOut {
    0% { opacity: 1; transform: translateY(0) scale(1); }
    100% { opacity: 0; transform: translateY(-10px) scale(0.95); }
}
@keyframes vttRtShake {
    0%, 100% { transform: translateX(0); }
    18% { transform: translateX(-7px) rotate(-0.8deg); }
    36% { transform: translateX(7px) rotate(0.8deg); }
    54% { transform: translateX(-5px) rotate(-0.5deg); }
    72% { transform: translateX(4px) rotate(0.4deg); }
}
@keyframes vttRtShimmer {
    0% { transform: translateX(-140%) skewX(-22deg); }
    100% { transform: translateX(260%) skewX(-22deg); }
}
@keyframes vttRtRaisePop {
    0% { opacity: 0; transform: scale(0.2) translateY(8px) rotate(-25deg); }
    65% { opacity: 1; transform: scale(1.22) translateY(-2px) rotate(6deg); }
    100% { opacity: 1; transform: scale(1) translateY(0) rotate(0deg); }
}
@keyframes vttRtCompass {
    0% { transform: rotate(-28deg) scale(0.85); opacity: 0.3; }
    100% { transform: rotate(0deg) scale(1); opacity: 1; }
}
@keyframes vttRtTimer {
    0% { transform: scaleX(1); }
    100% { transform: scaleX(0); }
}

.vtt-rt-card {
    pointer-events: auto;
    position: relative;
    overflow: hidden;
    color: #f1f5f9;
    cursor: pointer;
    user-select: none;
    box-sizing: border-box;
    animation: vttRtIn 0.26s cubic-bezier(0.2, 0.9, 0.3, 1.05) forwards;
}
.vtt-rt-card.leaving { animation: vttRtOut 0.3s ease-in forwards; }
.vtt-rt-card.fumble-anim { animation: vttRtIn 0.2s ease-out forwards, vttRtShake 0.46s ease-in-out 0.15s; }
.vtt-rt-card:hover .vtt-rt-timer-fill { animation-play-state: paused !important; }
.vtt-rt-shimmer {
    position: absolute; inset: 0; width: 45%;
    background: linear-gradient(90deg, transparent, rgba(254, 240, 138, 0.30), transparent);
    pointer-events: none;
    animation: vttRtShimmer 1.35s ease-in-out 0.18s 2;
}
.vtt-rt-timer { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgba(255,255,255,0.08); }
.vtt-rt-timer-fill { height: 100%; transform-origin: left center; animation: vttRtTimer 5.5s linear forwards; }

/* ---- STILE 1: STENDARDO & SIGILLI ---- */
.vtt-rt-s1 {
    display: flex; align-items: center; gap: 12px;
    min-width: 300px; max-width: 460px;
    padding: 10px 15px 12px 12px;
    border-radius: 12px;
    background: linear-gradient(135deg, rgba(18, 22, 34, 0.95), rgba(11, 14, 24, 0.97));
    border: 1.5px solid #3b4663; border-left: 5px solid #38bdf8;
    box-shadow: 0 12px 28px rgba(0,0,0,0.74);
    backdrop-filter: blur(7px);
}
.vtt-rt-s1.tone-crit { background: linear-gradient(135deg, rgba(46,34,8,0.96), rgba(20,17,10,0.97)); border-color: #facc15; border-left-color: #fde047; box-shadow: 0 0 28px rgba(250,204,21,0.42), 0 12px 28px rgba(0,0,0,0.78); }
.vtt-rt-s1.tone-fumble { background: linear-gradient(135deg, rgba(52,12,16,0.96), rgba(24,9,12,0.97)); border-color: #ef4444; border-left-color: #f87171; box-shadow: 0 0 26px rgba(239,68,68,0.42), 0 12px 28px rgba(0,0,0,0.78); }
.vtt-rt-s1.tone-s7 { background: linear-gradient(135deg, rgba(15,29,58,0.96), rgba(13,18,34,0.97)); border-color: rgba(251,191,36,0.78); border-left-color: #fbbf24; box-shadow: 0 0 22px rgba(245,158,11,0.28), 0 12px 28px rgba(0,0,0,0.78); }
.vtt-rt-s1.tone-s7-wow { background: linear-gradient(135deg, rgba(58,36,8,0.96), rgba(18,28,56,0.97)); border-color: #fde047; border-left-color: #fde047; box-shadow: 0 0 34px rgba(250,204,21,0.50), 0 12px 28px rgba(0,0,0,0.82); }
.vtt-rt-s1.tone-alt { background: linear-gradient(135deg, rgba(38,18,62,0.96), rgba(17,13,32,0.97)); border-color: #a855f7; border-left-color: #c084fc; box-shadow: 0 0 22px rgba(168,85,247,0.34), 0 12px 28px rgba(0,0,0,0.78); }
.vtt-rt-s1.tone-secret { border-color: #ab47bc; border-left-color: #ce93d8; }

.vtt-rt-seal {
    width: 56px; height: 56px; border-radius: 50%; flex-shrink: 0;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    background: radial-gradient(circle at 35% 30%, #26314a, #101522);
    border: 2px solid #38bdf8; box-shadow: inset 0 0 10px rgba(0,0,0,0.6);
}
.tone-crit .vtt-rt-seal { background: radial-gradient(circle at 35% 30%, #facc15, #854d0e); border-color: #fef08a; color: #1c1402; }
.tone-fumble .vtt-rt-seal { background: radial-gradient(circle at 35% 30%, #dc2626, #450a0a); border-color: #fca5a5; }
.tone-s7 .vtt-rt-seal, .tone-s7-wow .vtt-rt-seal { background: radial-gradient(circle at 35% 30%, #d97706, #451a03); border-color: #fde047; }
.tone-alt .vtt-rt-seal { background: radial-gradient(circle at 35% 30%, #7e22ce, #2e1065); border-color: #d8b4fe; }
.vtt-rt-num { font-size: 24px; font-weight: 900; line-height: 1; }
.vtt-rt-unit { font-size: 8px; font-weight: 800; letter-spacing: 0.5px; text-transform: uppercase; opacity: 0.92; margin-top: 2px; }

.vtt-rt-body { flex: 1; min-width: 0; }
.vtt-rt-top { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.vtt-rt-sender { font-size: 13px; font-weight: 800; color: #fff; }
.vtt-rt-reason { color: #7dd3fc; font-weight: 700; }
.tone-crit .vtt-rt-reason { color: #fde68a; }
.tone-fumble .vtt-rt-reason { color: #fca5a5; }
.tone-secret .vtt-rt-reason { color: #e9d5ff; }
.vtt-rt-pill { font-size: 9.5px; font-weight: 800; padding: 2px 7px; border-radius: 10px; text-transform: uppercase; letter-spacing: 0.4px; }
.vtt-rt-pill.p-crit { background: #facc15; color: #1a1200; }
.vtt-rt-pill.p-fumble { background: #ef4444; color: #fff; }
.vtt-rt-pill.p-s7 { background: rgba(251,191,36,0.2); border: 1px solid #fbbf24; color: #fde68a; }
.vtt-rt-pill.p-s7-wow { background: #fde047; color: #1c1300; }
.vtt-rt-pill.p-alt { background: rgba(192,132,252,0.22); border: 1px solid #c084fc; color: #f3e8ff; }
.vtt-rt-pill.p-sec { background: rgba(171,71,188,0.3); border: 1px solid #ce93d8; color: #f3e5f5; }
.vtt-rt-formula { font-size: 11px; color: #94a3b8; margin-top: 2px; }
.vtt-rt-details { font-size: 10.5px; color: #cbd5e1; margin-top: 4px; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }

.vtt-rt-raises { display: flex; align-items: center; gap: 5px; margin-top: 4px; flex-wrap: wrap; }
.vtt-rt-star {
    display: inline-flex; align-items: center; justify-content: center;
    width: 22px; height: 22px; border-radius: 50%;
    background: radial-gradient(circle at 35% 30%, #fde047, #b45309);
    border: 1.5px solid #fef9c3; color: #261400; font-size: 11px; font-weight: 900;
    box-shadow: 0 0 10px rgba(251,191,36,0.65);
    opacity: 0; animation: vttRtRaisePop 0.34s cubic-bezier(0.2, 1.3, 0.4, 1) forwards;
}
.vtt-rt-chip {
    background: rgba(255,255,255,0.08); border: 1px solid rgba(251,191,36,0.32);
    color: #fef3c7; font-size: 10px; font-weight: 700; padding: 1px 5px; border-radius: 4px;
}

/* ---- STILE 2: EMBLEMA EPICO TV ---- */
.vtt-rt-s2 {
    min-width: 360px; max-width: 520px; padding: 13px 22px 15px;
    border-radius: 16px; text-align: center;
    background: radial-gradient(circle at 50% 0%, rgba(30,41,66,0.96), rgba(10,13,22,0.98));
    border: 2px solid #475569; box-shadow: 0 16px 40px rgba(0,0,0,0.82);
}
.vtt-rt-s2.tone-crit { background: radial-gradient(circle at 50% 10%, rgba(120,82,8,0.96), rgba(18,15,8,0.98)); border-color: #fde047; box-shadow: 0 0 42px rgba(250,204,21,0.55), 0 16px 40px rgba(0,0,0,0.85); }
.vtt-rt-s2.tone-fumble { background: radial-gradient(circle at 50% 10%, rgba(120,18,22,0.96), rgba(20,8,10,0.98)); border-color: #f87171; box-shadow: 0 0 40px rgba(239,68,68,0.55), 0 16px 40px rgba(0,0,0,0.85); }
.vtt-rt-s2.tone-s7 { background: radial-gradient(circle at 50% 10%, rgba(28,52,98,0.96), rgba(10,15,28,0.98)); border-color: #fbbf24; box-shadow: 0 0 36px rgba(245,158,11,0.42), 0 16px 40px rgba(0,0,0,0.85); }
.vtt-rt-s2.tone-s7-wow { background: radial-gradient(circle at 50% 10%, rgba(112,68,8,0.96), rgba(15,24,52,0.98)); border-color: #fde047; box-shadow: 0 0 46px rgba(250,204,21,0.58), 0 16px 40px rgba(0,0,0,0.88); }
.vtt-rt-s2.tone-alt { background: radial-gradient(circle at 50% 10%, rgba(76,29,149,0.96), rgba(16,12,30,0.98)); border-color: #c084fc; }
.vtt-rt-s2-head { font-size: 11.5px; font-weight: 800; letter-spacing: 0.6px; text-transform: uppercase; color: #cbd5e1; margin-bottom: 4px; }
.vtt-rt-s2-big { font-size: 38px; font-weight: 900; line-height: 1.05; text-shadow: 0 4px 16px rgba(0,0,0,0.65); display: flex; align-items: center; justify-content: center; gap: 10px; }
.vtt-rt-compass { display: inline-block; animation: vttRtCompass 0.42s ease-out forwards; }
.vtt-rt-s2-sub { font-size: 11.5px; color: #cbd5e1; margin-top: 5px; display: flex; justify-content: center; flex-wrap: wrap; gap: 4px; }

/* ---- STILE 3: PILLOLA TATTICA MINIMAL ---- */
.vtt-rt-s3 {
    display: flex; align-items: center; gap: 10px;
    min-width: 260px; max-width: 420px;
    padding: 7px 14px 9px 9px; border-radius: 999px;
    background: rgba(15, 20, 32, 0.94); border: 1.5px solid #3b4764;
    box-shadow: 0 8px 22px rgba(0,0,0,0.7);
}
.vtt-rt-s3.tone-crit { border-color: #facc15; box-shadow: 0 0 20px rgba(250,204,21,0.4); }
.vtt-rt-s3.tone-fumble { border-color: #ef4444; box-shadow: 0 0 20px rgba(239,68,68,0.4); }
.vtt-rt-s3.tone-s7, .vtt-rt-s3.tone-s7-wow { border-color: #fbbf24; box-shadow: 0 0 20px rgba(245,158,11,0.35); }
.vtt-rt-s3.tone-alt { border-color: #c084fc; }
.vtt-rt-s3-badge {
    min-width: 42px; height: 42px; border-radius: 50%; flex-shrink: 0;
    display: flex; align-items: center; justify-content: center;
    font-size: 18px; font-weight: 900; background: #1e293b; border: 2px solid #38bdf8; color: #fff;
}
.tone-crit .vtt-rt-s3-badge { background: #facc15; border-color: #fef08a; color: #1c1200; }
.tone-fumble .vtt-rt-s3-badge { background: #dc2626; border-color: #fca5a5; color: #fff; }
.tone-s7 .vtt-rt-s3-badge, .tone-s7-wow .vtt-rt-s3-badge { background: #b45309; border-color: #fde047; color: #fef9c3; }
.tone-alt .vtt-rt-s3-badge { background: #6b21a8; border-color: #d8b4fe; color: #fff; }
`;
        document.head.appendChild(st);
    }

    function ensureStack() {
        injectStyles();
        if (stackEl && document.body.contains(stackEl)) return stackEl;
        const el = document.createElement('div');
        el.id = 'vtt-roll-toast-stack';
        el.className = 'pos-' + getPosition();
        document.body.appendChild(el);
        stackEl = el;
        return el;
    }

    function updateStackPositionClass() {
        if (!stackEl) return;
        stackEl.className = 'pos-' + getPosition();
    }

    function buildStarsHtml(n) {
        if (!n || n <= 0) return '';
        let h = '<div class="vtt-rt-raises">';
        const max = Math.min(n, 8);
        for (let i = 0; i < max; i++) {
            h += `<span class="vtt-rt-star" style="animation-delay:${i * 90}ms;">★</span>`;
        }
        if (n > 8) h += `<span style="font-size:11px; color:#fde047; font-weight:800;">+${n - 8}</span>`;
        h += '</div>';
        return h;
    }

    function showToast(payload, opts) {
        const parsed = parseRollPayload(payload);
        if (!parsed) return false;
        const forceShow = !!(opts && opts.force);
        const isPreview = !!(opts && opts.isPreview);
        const styleId = (opts && opts.style) || getStyle();
        if (!forceShow && (styleId === 'off' || styleId === 'silent')) return false;
        if (!forceShow && parsed.id && !markShown(parsed.id)) return false;

        const stack = ensureStack();
        updateStackPositionClass();
        if (isPreview) {
            stack.querySelectorAll('.vtt-rt-preview').forEach(el => el.remove());
        }
        while (stack.children.length >= MAX_STACK) {
            stack.removeChild(stack.firstChild);
        }

        const isS7 = parsed.kind === 's7' || parsed.kind === 's7_wow' || parsed.kind === 's7_zero';
        const isFumble = parsed.kind === '5e_fumble' || parsed.kind === 's7_zero';
        const isShiny = parsed.kind === '5e_crit' || parsed.kind === 's7_wow';
        const tone = parsed.kind === '5e_crit' ? 'tone-crit'
            : (isFumble ? 'tone-fumble'
            : (parsed.kind === 's7_wow' ? 'tone-s7-wow'
            : (parsed.kind === 's7' ? 'tone-s7'
            : (parsed.kind === 'alt' ? 'tone-alt'
            : (parsed.isSecret ? 'tone-secret' : 'tone-norm')))));
        const pillCls = parsed.kind === '5e_crit' ? 'p-crit'
            : (isFumble ? 'p-fumble'
            : (parsed.kind === 's7_wow' ? 'p-s7-wow'
            : (parsed.kind === 's7' ? 'p-s7'
            : (parsed.kind === 'alt' ? 'p-alt' : 'p-sec'))));
        const timerCol = (parsed.kind === '5e_crit' || parsed.kind === 's7_wow') ? '#fde047'
            : (isFumble ? '#f87171' : (parsed.kind === 's7' ? '#fbbf24' : (parsed.kind === 'alt' ? '#c084fc' : '#38bdf8')));

        const setsHtml = (parsed.sets && parsed.sets.length)
            ? parsed.sets.map(x => `<span class="vtt-rt-chip">[${esc(x)}]</span>`).join('') + (parsed.leftover ? `<span style="font-size:10px; color:#94a3b8;">${esc(parsed.leftover)}</span>` : '')
            : esc(parsed.details || '');

        const card = document.createElement('div');
        const stNum = ['1', '2', '3'].includes(styleId) ? styleId : '1';
        card.className = `vtt-rt-card vtt-rt-s${stNum} ${tone}` + (isFumble ? ' fumble-anim' : '');
        card.dataset.toastKind = parsed.kind;
        card.dataset.toastStyle = stNum;
        card.title = tr('Clicca per chiudere subito');

        const reasonHtml = parsed.reason ? ` <span class="vtt-rt-reason">· ${esc(parsed.reason)}</span>` : '';

        if (stNum === '1') {
            const bigVal = isS7 ? String(parsed.raises) : parsed.total;
            const unit = isS7 ? tr('INCR.') : parsed.unit;
            card.innerHTML = `
                ${isShiny ? '<div class="vtt-rt-shimmer"></div>' : ''}
                <div class="vtt-rt-seal">
                    <div class="vtt-rt-num">${esc(bigVal)}</div>
                    <div class="vtt-rt-unit">${esc(unit)}</div>
                </div>
                <div class="vtt-rt-body">
                    <div class="vtt-rt-top">
                        <span class="vtt-rt-sender">${esc(parsed.sender)}${reasonHtml}</span>
                        ${parsed.badge ? `<span class="vtt-rt-pill ${pillCls}">${esc(parsed.badge)}</span>` : ''}
                    </div>
                    <div class="vtt-rt-formula">${esc(parsed.formula)}</div>
                    ${isS7 ? buildStarsHtml(parsed.raises) : ''}
                    ${setsHtml ? `<div class="vtt-rt-details">${setsHtml}</div>` : ''}
                </div>
                <div class="vtt-rt-timer"><div class="vtt-rt-timer-fill" style="background:${timerCol};"></div></div>
            `;
        } else if (stNum === '2') {
            const bigHtml = isS7
                ? `<span class="vtt-rt-compass">${parsed.raises > 0 ? '🧭' : '🌑'}</span><span style="color:${parsed.raises > 0 ? '#fde047' : '#f87171'};">${parsed.raises} ${esc(parsed.raises === 1 ? tr('INCREMENTO') : tr('INCREMENTI'))}</span>`
                : `<span style="color:${parsed.kind === '5e_crit' ? '#fde047' : (isFumble ? '#f87171' : '#fff')};">${parsed.kind === '5e_crit' ? '✨ ' : ''}${isFumble ? '💀 ' : ''}${esc(parsed.total)}</span>`;
            card.innerHTML = `
                ${isShiny ? '<div class="vtt-rt-shimmer"></div>' : ''}
                <div class="vtt-rt-s2-head">${esc(parsed.sender)}${reasonHtml}${parsed.formula ? ' · ' + esc(parsed.formula) : ''}</div>
                <div class="vtt-rt-s2-big">${bigHtml}</div>
                ${parsed.badge ? `<div style="margin-top:4px;"><span class="vtt-rt-pill ${pillCls}">${esc(parsed.badge)}</span></div>` : ''}
                ${isS7 && parsed.raises > 0 ? `<div style="display:flex; justify-content:center;">${buildStarsHtml(parsed.raises)}</div>` : ''}
                ${setsHtml ? `<div class="vtt-rt-s2-sub">${setsHtml}</div>` : ''}
                <div class="vtt-rt-timer"><div class="vtt-rt-timer-fill" style="background:${timerCol};"></div></div>
            `;
        } else {
            const badgeVal = isS7 ? `×${parsed.raises}` : parsed.total;
            const subLine = isS7
                ? (parsed.sets && parsed.sets.length ? parsed.sets.map(s => `[${s}]`).join(' ') : parsed.details)
                : parsed.details;
            card.innerHTML = `
                ${isShiny ? '<div class="vtt-rt-shimmer"></div>' : ''}
                <div class="vtt-rt-s3-badge">${esc(badgeVal)}</div>
                <div class="vtt-rt-body">
                    <div class="vtt-rt-top">
                        <span class="vtt-rt-sender" style="font-size:12px;">${esc(parsed.sender)}${reasonHtml}</span>
                        ${parsed.badge ? `<span class="vtt-rt-pill ${pillCls}">${esc(parsed.badge)}</span>` : ''}
                    </div>
                    <div class="vtt-rt-formula" style="font-size:10.5px;">${esc(parsed.formula)}${subLine ? ' · ' + esc(subLine) : ''}</div>
                </div>
                <div class="vtt-rt-timer"><div class="vtt-rt-timer-fill" style="background:${timerCol};"></div></div>
            `;
        }

        const dismissMs = (opts && Number(opts.durationMs) > 0) ? Number(opts.durationMs) : AUTO_DISMISS_MS;
        if (isPreview) {
            card.classList.add('vtt-rt-preview');
            const tf = card.querySelector('.vtt-rt-timer-fill');
            if (tf) tf.style.animationDuration = (dismissMs / 1000).toFixed(2) + 's';
        }

        let timerId = null;
        const dismiss = () => {
            clearTimeout(timerId);
            if (card.classList.contains('leaving')) return;
            card.classList.add('leaving');
            setTimeout(() => { if (card.parentNode) card.parentNode.removeChild(card); }, 300);
        };
        card.addEventListener('click', dismiss);
        card.addEventListener('mouseenter', () => clearTimeout(timerId));
        card.addEventListener('mouseleave', () => { timerId = setTimeout(dismiss, 2200); });
        timerId = setTimeout(dismiss, dismissMs);

        stack.appendChild(card);
        return true;
    }

    // --- Hook non invasivi su TUTTI i tiri (0 file protetti toccati!) ---
    function installRollHooks() {
        if (hooksInstalled) return;
        hooksInstalled = true;

        // Traccia apertura manuale della Chat (così aprire la chat volontariamente non viene mai annullato)
        ['btn-toggle-chat', 'pbtn-chat'].forEach(id => {
            const btn = document.getElementById(id);
            if (btn && !btn._vttRtManualBound) {
                btn._vttRtManualBound = true;
                btn.addEventListener('click', () => {
                    suppressCloseToken++;
                    pendingSuppressClose = false;
                }, true);
            }
        });

        // Wrapper su window.appendRollToChat (copre Pannello Dadi, Scheda PG 5e, Scheda Mostro e tutti i DICE_ROLL remoti!)
        if (typeof window.appendRollToChat === 'function' && !window.appendRollToChat._vttRtWrapped) {
            const origAppend = window.appendRollToChat;
            const wrappedAppend = function (playerOrData) {
                const wasOpen = isChatPanelOpen();
                const alreadyLogged = !!(playerOrData && typeof playerOrData === 'object' && playerOrData.id && window._appendedRollIds && window._appendedRollIds.has(playerOrData.id));
                const res = origAppend.apply(this, arguments);

                if (!alreadyLogged && playerOrData && typeof playerOrData === 'object') {
                    const styleActive = getStyle() !== 'off' && getStyle() !== 'silent';
                    if (styleActive) {
                        showToast(playerOrData);
                        // Se la Chat era CHIUSA, mantienila chiusa senza aprirla (se era già aperta resta aperta!)
                        if (!wasOpen) {
                            pendingSuppressClose = true;
                            const tok = suppressCloseToken;
                            Promise.resolve().then(() => {
                                pendingSuppressClose = false;
                                if (tok !== suppressCloseToken) return;
                                const cp = document.getElementById('chat-panel');
                                if (cp && !wasOpen) cp.style.display = 'none';
                            });
                        }
                    }
                }
                return res;
            };
            wrappedAppend._vttRtWrapped = true;
            window.appendRollToChat = wrappedAppend;
        }
    }

    // --- Controlli UI nella Chat (#chat-panel) ---
    function syncControlsUI() {
        const selStyle = document.getElementById('chat-toast-style-select');
        if (selStyle) selStyle.value = getStyle();
        const selPos = document.getElementById('chat-toast-pos-select');
        if (selPos) {
            selPos.value = getPosition();
            selPos.disabled = (getStyle() === 'off');
            selPos.style.opacity = selPos.disabled ? '0.45' : '1';
        }
    }

    function showStylePreview(stVal) {
        if (!['1', '2', '3'].includes(stVal)) {
            if (stackEl) stackEl.innerHTML = '';
            return;
        }
        showToast({
            charName: tr('Anteprima'),
            player: `${tr('Anteprima')} [${tr('TS Forza')}]`,
            expression: '1d20',
            bonus: 5,
            mode: 'total',
            rolls: [{ dice: 20, raw: 14, total: 19 }],
            result: 19
        }, { force: true, style: stVal, isPreview: true, durationMs: 2800 });
    }

    function bindControlsUI() {
        const selStyle = document.getElementById('chat-toast-style-select');
        if (selStyle && !selStyle._vttRtBound) {
            selStyle._vttRtBound = true;
            selStyle.addEventListener('change', () => {
                const chosen = setStyle(selStyle.value);
                showStylePreview(chosen);
            });
        }
        const selPos = document.getElementById('chat-toast-pos-select');
        if (selPos && !selPos._vttRtBound) {
            selPos._vttRtBound = true;
            selPos.addEventListener('change', () => {
                setPosition(selPos.value);
                showStylePreview(getStyle());
            });
        }

        window.addEventListener('storage', (e) => {
            if (!e || !e.key) return;
            if (e.key === storageKeyPos(getRoleKey())) updateStackPositionClass();
            if (e.key === storageKeyStyle(getRoleKey()) || e.key === storageKeyPos(getRoleKey())) syncControlsUI();
        });

        syncControlsUI();
    }

    window.vttRollToast = {
        show: showToast,
        getStyle,
        setStyle,
        getPosition,
        setPosition,
        isTvMode,
        isChatPanelOpen,
        shouldSuppressChatOpen,
        clearAll: () => { if (stackEl) stackEl.innerHTML = ''; },
        _parseRollPayload: parseRollPayload
    };

    function autoInit() {
        injectStyles();
        installRollHooks();
        bindControlsUI();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', autoInit);
    } else {
        autoInit();
    }
})();
