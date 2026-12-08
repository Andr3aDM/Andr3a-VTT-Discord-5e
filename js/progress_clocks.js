// js/progress_clocks.js
// Core (DM + Player + TV): Orologi di Progresso & Conto alla Rovescia (Scaletta Fascia 2 #2.2 — Proposta C)
// - Medaglioni vettoriali SVG tematici (4 / 6 / 8 / 12 spicchi), trascinabili liberamente su Mappa E Modalità Scena
// - Doppia modalità per singolo orologio: 📈 Progresso (0 -> N) oppure ⏳ Conto alla Rovescia (N -> 0)
// - Visibilità 🔒 Solo DM / 👥 Tutti (gli orologi Solo DM non vengono MAI inviati in rete)
// - Pulsante ↺ (reset) + − / + / 👁️-🔒 / 🔁 direttamente sul medaglione DM; vista Giocatore/TV 100% pulita in sola lettura
// - Aggancio opzionale all'Iniziativa (🔁): scatta al termine del PROSSIMO turno del partecipante attivo al momento dell'aggancio
//   (stessa logica skipFirstTick di auree/effetti a tempo in initiative.js, ZERO modifiche ai file protetti!)
// - Persistenza per singola Mappa (getEngineMapState().progressClocks) o per Campagna (IndexedDB)
// - Messaggio dedicato CLOCKS_SYNC (0 byte in STATE_SYNC, 0% CPU quando non ci sono orologi).
(function () {
    'use strict';

    const MAX_CLOCKS = 8;
    const COLORS = [
        { hex: '#ef4444', label: 'Rosso (Minaccia)' },
        { hex: '#f59e0b', label: 'Ambra (Tempo)' },
        { hex: '#a855f7', label: 'Viola (Rituale)' },
        { hex: '#38bdf8', label: 'Blu (Indagine)' },
        { hex: '#22c55e', label: 'Verde (Salvezza)' }
    ];

    let mapClocks = [];      // Orologi salvati sulla singola mappa
    let campaignClocks = []; // Orologi salvati nella campagna (attraversano le mappe)
    let remoteClocks = [];   // Solo lato Player/TV (ricevuti via CLOCKS_SYNC)
    const localPlayerPosOverrides = new Map(); // Posizioni spostate localmente dal singolo Giocatore (non sovrascrivono DM/altri)
    let clocksCollapsed = false;
    let clocksExpandedHeight = '480px';
    let styleInjected = false;
    let stageEl = null;
    let initHookInstalled = false;
    let lastObservedS7Round = null;

    function isDmPage() {
        return !!document.getElementById('dm-clocks-window') || !!document.getElementById('btn-toggle-clocks');
    }

    function tr(key) {
        return (typeof window.t === 'function') ? window.t(key) : key;
    }

    function getEng() {
        if (typeof engine !== 'undefined' && engine) return engine;
        return window.engine || null;
    }

    function getNet() {
        if (typeof network !== 'undefined' && network) return network;
        return window.network || null;
    }

    function toast(msg) {
        if (typeof showToast === 'function') showToast(msg);
    }

    function esc(s) {
        return String(s || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    function genId() {
        return 'clk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    }

    function getAllClocks() {
        if (!isDmPage()) return remoteClocks;
        return mapClocks.concat(campaignClocks);
    }

    function findClockEntry(id) {
        let idx = mapClocks.findIndex(c => c && c.id === id);
        if (idx >= 0) return { list: mapClocks, scope: 'map', idx, clock: mapClocks[idx] };
        idx = campaignClocks.findIndex(c => c && c.id === id);
        if (idx >= 0) return { list: campaignClocks, scope: 'campaign', idx, clock: campaignClocks[idx] };
        return null;
    }

    function clampPos(x, y) {
        return {
            x: Math.min(0.93, Math.max(0.07, Number.isFinite(x) ? x : 0.5)),
            y: Math.min(0.89, Math.max(0.11, Number.isFinite(y) ? y : 0.14))
        };
    }

    function pickInitialSlot() {
        const all = getAllClocks();
        // Posizioni predefinite nella fascia alta, ben distanziate
        const presets = [
            { x: 0.24, y: 0.14 },
            { x: 0.42, y: 0.14 },
            { x: 0.60, y: 0.14 },
            { x: 0.78, y: 0.14 },
            { x: 0.24, y: 0.34 },
            { x: 0.42, y: 0.34 },
            { x: 0.60, y: 0.34 },
            { x: 0.78, y: 0.34 }
        ];
        for (let i = 0; i < presets.length; i++) {
            const p = presets[i];
            const busy = all.some(c => Math.abs((c.posX || 0.5) - p.x) < 0.10 && Math.abs((c.posY || 0.14) - p.y) < 0.12);
            if (!busy) return p;
        }
        return clampPos(0.24 + (all.length % 4) * 0.18, 0.14 + Math.floor(all.length / 4) * 0.2);
    }

    function sanitizeClock(raw, fallbackScope) {
        if (!raw || typeof raw !== 'object') return null;
        const segs = [4, 6, 8, 12].includes(Number(raw.segments)) ? Number(raw.segments) : 6;
        const mode = raw.mode === 'countdown' ? 'countdown' : 'progress';
        const val = Math.max(0, Math.min(segs, Number.isFinite(Number(raw.value)) ? Number(raw.value) : (mode === 'countdown' ? segs : 0)));
        const pos = clampPos(Number(raw.posX), Number(raw.posY));
        return {
            id: String(raw.id || genId()),
            title: String(raw.title || tr('Orologio')).slice(0, 60),
            segments: segs,
            value: val,
            color: String(raw.color || '#f59e0b'),
            isPublic: raw.isPublic !== false,
            mode,
            scope: (raw.scope === 'campaign' || fallbackScope === 'campaign') ? 'campaign' : 'map',
            posX: pos.x,
            posY: pos.y,
            autoRound: !!raw.autoRound,
            anchorTokenId: raw.anchorTokenId ? String(raw.anchorTokenId) : null,
            anchorParticipantId: raw.anchorParticipantId ? String(raw.anchorParticipantId) : null,
            anchorName: raw.anchorName ? String(raw.anchorName) : '',
            skipFirstTick: !!raw.skipFirstTick,
            lastTickedRound: (raw.lastTickedRound !== undefined && raw.lastTickedRound !== null) ? Number(raw.lastTickedRound) : null,
            s7SeenRound: (raw.s7SeenRound !== undefined && raw.s7SeenRound !== null) ? Number(raw.s7SeenRound) : null
        };
    }

    function markDirtyForScope(scope) {
        if (scope === 'campaign') {
            saveCampaignClocksToDB();
        } else if (typeof currentMapBase64 !== 'undefined' && currentMapBase64 && typeof markMapDirty === 'function') {
            markMapDirty(true);
        }
    }

    function saveCampaignClocksToDB() {
        if (typeof currentCampaignId === 'undefined' || !currentCampaignId) return;
        if (typeof vttDB === 'undefined' || !vttDB || typeof vttDB.updateCampaignField !== 'function') return;
        const payload = campaignClocks.map(c => sanitizeClock(c, 'campaign')).filter(Boolean);
        vttDB.updateCampaignField(currentCampaignId, 'progressClocks', payload).catch(err => {
            console.warn('[Orologi] Errore salvataggio orologi campagna:', err);
        });
    }

    // --- Sincronizzazione dedicata CLOCKS_SYNC (SOLO pubblici, 0 byte in STATE_SYNC) ---
    function getPublicSyncPayload() {
        return getAllClocks()
            .filter(c => c && c.isPublic !== false)
            .map(c => ({
                id: c.id,
                title: c.title,
                segments: c.segments,
                value: c.value,
                color: c.color,
                mode: c.mode,
                posX: c.posX,
                posY: c.posY
            }));
    }

    function broadcastClocks(targetPeerId) {
        if (!isDmPage()) return;
        const net = getNet();
        if (!net || typeof net.send !== 'function') return;
        const msg = { type: 'CLOCKS_SYNC', payload: { clocks: getPublicSyncPayload() } };
        if (targetPeerId) {
            // Verifica connessione aperta prima di inviare mirato (regola network.js)
            if (net.connections && net.connections[targetPeerId] && net.connections[targetPeerId].conn && net.connections[targetPeerId].conn.open) {
                net.send(msg, targetPeerId);
            } else if (targetPeerId === 'local' || !net.connections || !net.connections[targetPeerId]) {
                // Local BroadcastChannel (TV/Player locale) o peer singolo
                net.send(msg, targetPeerId);
            }
        } else {
            net.send(msg);
        }
    }

    function syncToPeer(peerId) {
        broadcastClocks(peerId);
    }

    function applyRemoteState(payload) {
        if (isDmPage()) return;
        const list = (payload && Array.isArray(payload.clocks)) ? payload.clocks : [];
        const aliveIds = new Set();
        remoteClocks = list.map(c => {
            const clean = sanitizeClock(Object.assign({}, c, { isPublic: true }), 'map');
            if (!clean) return null;
            aliveIds.add(clean.id);
            const ov = localPlayerPosOverrides.get(clean.id);
            if (ov) {
                clean.posX = ov.x;
                clean.posY = ov.y;
            }
            return clean;
        }).filter(Boolean);
        localPlayerPosOverrides.forEach((_, id) => {
            if (!aliveIds.has(id)) localPlayerPosOverrides.delete(id);
        });
        renderStage();
    }

    // --- SVG Tematico Proposta C ---
    function buildClockSVG(segments, filledCount, color, size, isCountdown) {
        const cx = size / 2;
        const cy = size / 2;
        const r = size / 2 - 3;
        let paths = '';
        for (let i = 0; i < segments; i++) {
            const a0 = (-90 + (i * 360) / segments) * Math.PI / 180;
            const a1 = (-90 + ((i + 1) * 360) / segments) * Math.PI / 180;
            const x1 = cx + r * Math.cos(a0);
            const y1 = cy + r * Math.sin(a0);
            const x2 = cx + r * Math.cos(a1);
            const y2 = cy + r * Math.sin(a1);
            const largeArc = (360 / segments) > 180 ? 1 : 0;
            const isFilled = i < filledCount;
            const fill = isFilled ? color : 'rgba(15, 23, 42, 0.82)';
            paths += `<path d="M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${fill}" fill-opacity="${isFilled ? '0.93' : '1'}" stroke="#0b0e16" stroke-width="1.8"/>`;
        }
        const outerStroke = (isCountdown && filledCount <= 1) ? '#f87171' : 'rgba(255,255,255,0.48)';
        return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="display:block; flex-shrink:0; pointer-events:none;">
            ${paths}
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${outerStroke}" stroke-width="2"/>
            <circle cx="${cx}" cy="${cy}" r="3" fill="#0f172a" stroke="rgba(255,255,255,0.55)" stroke-width="1"/>
        </svg>`;
    }

    function isClockAlert(c) {
        if (!c) return false;
        return (c.mode === 'countdown') ? (c.value <= 1) : (c.value >= c.segments);
    }

    // --- Logica Aggancio Iniziativa (stessa logica skipFirstDecrement di initiative.js) ---
    function isCustomTrackerActive() {
        return false;
    }

    function armClockToCurrentInitiative(c) {
        const eng = getEng();
        c.autoRound = true;
        c.lastTickedRound = null;
        if (eng && eng.initiative && eng.initiative.active) {
            if (isCustomTrackerActive()) {
                const s7r = (eng.initiative.s7 && eng.initiative.s7.round) || eng.initiative.round || 1;
                c.anchorTokenId = null;
                c.anchorParticipantId = null;
                c.anchorName = 'Round';
                c.s7SeenRound = s7r;
                c.skipFirstTick = true;
                return { anchoredTo: `Round ${s7r}` };
            }
            const parts = Array.isArray(eng.initiative.participants) ? eng.initiative.participants : [];
            const curIdx = (typeof eng.initiative.currentTurnIndex === 'number') ? eng.initiative.currentTurnIndex : 0;
            const curP = parts[curIdx] || null;
            if (curP) {
                c.anchorTokenId = curP.tokenId ? String(curP.tokenId) : null;
                c.anchorParticipantId = curP.id ? String(curP.id) : null;
                c.anchorName = curP.name ? String(curP.name) : '';
                c.skipFirstTick = true; // Salta la fine del turno CORRENTE -> scatta alla fine del PROSSIMO turno di questo personaggio!
                c.s7SeenRound = null;
                return { anchoredTo: c.anchorName || tr('turno corrente') };
            }
        }
        // Combattimento non ancora avviato: scatterà a fine di ogni round
        c.anchorTokenId = null;
        c.anchorParticipantId = null;
        c.anchorName = '';
        c.skipFirstTick = false;
        c.s7SeenRound = null;
        return { anchoredTo: null };
    }

    function disarmClockFromInitiative(c) {
        c.autoRound = false;
        c.anchorTokenId = null;
        c.anchorParticipantId = null;
        c.anchorName = '';
        c.skipFirstTick = false;
        c.lastTickedRound = null;
        c.s7SeenRound = null;
    }

    function doesParticipantMatchAnchor(p, c) {
        if (!p || !c) return false;
        const pTok = p.tokenId ? String(p.tokenId).replace(/^tok_/, '') : null;
        const cTok = c.anchorTokenId ? String(c.anchorTokenId).replace(/^tok_/, '') : null;
        if (pTok && cTok && pTok === cTok) return true;
        if (p.id && c.anchorParticipantId && String(p.id) === String(c.anchorParticipantId)) return true;
        if (p.name && c.anchorName && p.name.trim().toLowerCase() === c.anchorName.trim().toLowerCase()) return true;
        return false;
    }

    function applyAutoTickOnClock(c) {
        const isCd = c.mode === 'countdown';
        const prev = c.value;
        if (isCd) {
            if (c.value > 0) c.value--;
        } else {
            if (c.value < c.segments) c.value++;
        }
        if (c.value !== prev) {
            if (isCd && c.value === 0) {
                toast(`⏰ ${tr('Orologio scaduto')}: "${c.title}" (0/${c.segments})!`);
            } else if (!isCd && c.value === c.segments) {
                toast(`🔔 ${tr('Orologio completato')}: "${c.title}" (${c.segments}/${c.segments})!`);
            }
            return true;
        }
        return false;
    }

    function onTurnFinished5e(finishingParticipant, isEndOfRound, currentRound, participantsSnapshot) {
        const all = getAllClocks();
        let changedMap = false;
        let changedCamp = false;
        all.forEach(c => {
            if (!c || !c.autoRound) return;
            const hasAnchor = !!(c.anchorTokenId || c.anchorParticipantId || c.anchorName);
            let shouldFire = false;

            if (hasAnchor) {
                const anchorStillInTracker = Array.isArray(participantsSnapshot) && participantsSnapshot.some(p => doesParticipantMatchAnchor(p, c));
                if (anchorStillInTracker) {
                    shouldFire = doesParticipantMatchAnchor(finishingParticipant, c);
                } else {
                    // Se il personaggio ancorato è uscito dal Tracker, fallback a fine round (come le auree)
                    shouldFire = !!isEndOfRound;
                }
            } else {
                shouldFire = !!isEndOfRound;
            }

            if (!shouldFire) return;
            if (c.skipFirstTick) {
                c.skipFirstTick = false;
                if (c.scope === 'campaign') changedCamp = true;
                else changedMap = true;
                return;
            }
            if (c.lastTickedRound === currentRound) return;
            c.lastTickedRound = currentRound;
            applyAutoTickOnClock(c);
            if (c.scope === 'campaign') changedCamp = true;
            else changedMap = true;
        });

        if (changedMap) markDirtyForScope('map');
        if (changedCamp) markDirtyForScope('campaign');
        if (changedMap || changedCamp) {
            broadcastClocks();
            renderAll();
        }
    }

    function onCustomRoundAdvanced(finishedRound) {
        const all = getAllClocks();
        let changedMap = false;
        let changedCamp = false;
        all.forEach(c => {
            if (!c || !c.autoRound) return;
            if (c.skipFirstTick || (c.s7SeenRound !== null && c.s7SeenRound === finishedRound)) {
                c.skipFirstTick = false;
                c.s7SeenRound = null;
                c.lastTickedRound = finishedRound;
                if (c.scope === 'campaign') changedCamp = true;
                else changedMap = true;
                return;
            }
            if (c.lastTickedRound === finishedRound) return;
            c.lastTickedRound = finishedRound;
            applyAutoTickOnClock(c);
            if (c.scope === 'campaign') changedCamp = true;
            else changedMap = true;
        });
        if (changedMap) markDirtyForScope('map');
        if (changedCamp) markDirtyForScope('campaign');
        if (changedMap || changedCamp) {
            broadcastClocks();
            renderAll();
        }
    }

    function onCombatReset() {
        let changedMap = false;
        let changedCamp = false;
        getAllClocks().forEach(c => {
            if (!c || !c.autoRound) return;
            disarmClockFromInitiative(c);
            if (c.scope === 'campaign') changedCamp = true;
            else changedMap = true;
        });
        if (changedMap) markDirtyForScope('map');
        if (changedCamp) markDirtyForScope('campaign');
        if (changedMap || changedCamp) renderAll();
    }

    function installInitiativeHooks() {
        if (!isDmPage() || initHookInstalled) return;
        initHookInstalled = true;

        // 1) Hook non invasivo su window.nextInitiativeTurn + #btn-next-turn (5e e moduli a turni)
        if (typeof window.nextInitiativeTurn === 'function' && !window.nextInitiativeTurn._vttClocksWrapped) {
            const origNext = window.nextInitiativeTurn;
            const wrappedNext = function () {
                const eng = getEng();
                let snap = null;
                if (eng && eng.initiative && eng.initiative.active && !isCustomTrackerActive() && Array.isArray(eng.initiative.participants) && eng.initiative.participants.length > 0) {
                    const curIdx = eng.initiative.currentTurnIndex || 0;
                    snap = {
                        finishing: eng.initiative.participants[curIdx] || null,
                        isEndOfRound: curIdx === eng.initiative.participants.length - 1,
                        currentRound: eng.initiative.round || 1,
                        participants: eng.initiative.participants.slice()
                    };
                }
                const res = origNext.apply(this, arguments);
                if (snap) {
                    onTurnFinished5e(snap.finishing, snap.isEndOfRound, snap.currentRound, snap.participants);
                }
                return res;
            };
            wrappedNext._vttClocksWrapped = true;
            window.nextInitiativeTurn = wrappedNext;
            const btnNext = document.getElementById('btn-next-turn');
            if (btnNext) btnNext.onclick = wrappedNext;
        }

        // 2) Hook non invasivo su Reset Combattimento (#btn-tracker-reset)
        const btnReset = document.getElementById('btn-tracker-reset');
        if (btnReset && !btnReset._vttClocksResetBound) {
            btnReset._vttClocksResetBound = true;
            btnReset.addEventListener('click', () => {
                setTimeout(() => {
                    const eng = getEng();
                    if (!eng || !eng.initiative || !eng.initiative.active) {
                        onCombatReset();
                    }
                }, 0);
            });
        }

        // 3) Hook compatibile per tracker personalizzati (#dm-tracker)
        const trackerEl = document.getElementById('dm-tracker');
        if (trackerEl && !trackerEl._vttClocksS7Bound) {
            trackerEl._vttClocksS7Bound = true;
            trackerEl.addEventListener('click', (e) => {
                const btn = e.target && e.target.closest ? e.target.closest('[data-s7-cmd]') : null;
                if (!btn) return;
                const cmd = btn.getAttribute('data-s7-cmd');
                const eng = getEng();
                if (cmd === 'newround' && eng && eng.initiative && eng.initiative.s7) {
                    const beforeR = eng.initiative.s7.round || 1;
                    setTimeout(() => {
                        const afterR = (eng.initiative && eng.initiative.s7) ? eng.initiative.s7.round : beforeR;
                        if (afterR > beforeR) {
                            onCustomRoundAdvanced(beforeR);
                        }
                    }, 0);
                } else if (cmd === 'end') {
                    setTimeout(() => {
                        if (!eng || !eng.initiative || !eng.initiative.active) {
                            onCombatReset();
                        }
                    }, 0);
                }
            });
        }

        // Supporto anche per chiamate dirette a window.seventhSeaInitiative._newRound (es. test)
        if (window.seventhSeaInitiative && typeof window.seventhSeaInitiative._newRound === 'function' && !window.seventhSeaInitiative._newRound._vttClocksWrapped) {
            const origS7New = window.seventhSeaInitiative._newRound;
            const wrappedS7New = function () {
                const eng = getEng();
                const beforeR = (eng && eng.initiative && eng.initiative.s7) ? (eng.initiative.s7.round || 1) : null;
                const res = origS7New.apply(this, arguments);
                const afterR = (eng && eng.initiative && eng.initiative.s7) ? (eng.initiative.s7.round || 1) : null;
                if (beforeR !== null && afterR !== null && afterR > beforeR) {
                    onCustomRoundAdvanced(beforeR);
                }
                return res;
            };
            wrappedS7New._vttClocksWrapped = true;
            window.seventhSeaInitiative._newRound = wrappedS7New;
        }
    }

    // --- Operazioni CRUD sugli Orologi ---
    function createClock(opts) {
        if (!isDmPage()) return null;
        if (getAllClocks().length >= MAX_CLOCKS) {
            toast(`⚠️ ${tr('Limite massimo raggiunto')} (${MAX_CLOCKS} ${tr('orologi')})`);
            return null;
        }
        const o = opts || {};
        const slot = pickInitialSlot();
        const scope = (o.scope === 'campaign') ? 'campaign' : 'map';
        const segs = [4, 6, 8, 12].includes(Number(o.segments)) ? Number(o.segments) : 6;
        const mode = o.mode === 'countdown' ? 'countdown' : 'progress';
        const c = sanitizeClock({
            id: genId(),
            title: String(o.title || '').trim() || (tr('Orologio') + ' ' + (getAllClocks().length + 1)),
            segments: segs,
            value: mode === 'countdown' ? segs : 0,
            color: o.color || '#f59e0b',
            isPublic: o.isPublic !== false,
            mode,
            scope,
            posX: Number.isFinite(o.posX) ? o.posX : slot.x,
            posY: Number.isFinite(o.posY) ? o.posY : slot.y,
            autoRound: false
        }, scope);

        if (o.autoRound) {
            armClockToCurrentInitiative(c);
        }

        if (scope === 'campaign') campaignClocks.push(c);
        else mapClocks.push(c);

        markDirtyForScope(scope);
        broadcastClocks();
        renderAll();

        let note = '';
        if (c.autoRound) {
            note = c.anchorName
                ? ` · 🔁 ${c.anchorName}`
                : ` · 🔁 ${tr('Fine Round')}`;
        }
        toast(`⏱️ "${c.title}" (${c.segments} ${tr('spicchi')}${note})`);
        return c;
    }

    function stepClock(id, direction) {
        const found = findClockEntry(id);
        if (!found) return null;
        const c = found.clock;
        const effDelta = (c.mode === 'countdown') ? -direction : direction;
        const prev = c.value;
        c.value = Math.max(0, Math.min(c.segments, c.value + effDelta));
        if (c.value !== prev) {
            if (c.mode === 'countdown' && c.value === 0) {
                toast(`⏰ "${c.title}" ${tr('scaduto')} (0/${c.segments})!`);
            } else if (c.mode !== 'countdown' && c.value === c.segments) {
                toast(`🔔 "${c.title}" ${tr('completato')} (${c.segments}/${c.segments})!`);
            }
            markDirtyForScope(found.scope);
            broadcastClocks();
            renderAll();
        }
        return c.value;
    }

    function resetClock(id) {
        const found = findClockEntry(id);
        if (!found) return false;
        const c = found.clock;
        c.value = (c.mode === 'countdown') ? c.segments : 0;
        markDirtyForScope(found.scope);
        broadcastClocks();
        renderAll();
        return true;
    }

    function toggleVisibility(id) {
        const found = findClockEntry(id);
        if (!found) return null;
        const c = found.clock;
        c.isPublic = !c.isPublic;
        markDirtyForScope(found.scope);
        broadcastClocks();
        renderAll();
        toast(c.isPublic ? `👥 "${c.title}" ${tr('visibile a Giocatori e TV')}` : `🔒 "${c.title}" ${tr('nascosto (Solo DM)')}`);
        return c.isPublic;
    }

    function toggleAutoRound(id) {
        const found = findClockEntry(id);
        if (!found) return null;
        const c = found.clock;
        if (c.autoRound) {
            disarmClockFromInitiative(c);
            toast(`⏸️ "${c.title}": ${tr('aggancio Iniziativa disattivato')}`);
        } else {
            const info = armClockToCurrentInitiative(c);
            if (info && info.anchoredTo) {
                toast(`🔁 "${c.title}" ${tr('agganciato al turno di')} ${info.anchoredTo}`);
            } else {
                toast(`🔁 "${c.title}": ${tr('avanza in automatico a fine Round')}`);
            }
        }
        markDirtyForScope(found.scope);
        renderAll();
        return c.autoRound;
    }

    function deleteClock(id) {
        const found = findClockEntry(id);
        if (!found) return false;
        found.list.splice(found.idx, 1);
        markDirtyForScope(found.scope);
        broadcastClocks();
        renderAll();
        return true;
    }

    function moveClock(id, posX, posY) {
        const found = findClockEntry(id);
        if (!found) return false;
        const p = clampPos(posX, posY);
        found.clock.posX = p.x;
        found.clock.posY = p.y;
        markDirtyForScope(found.scope);
        broadcastClocks();
        renderStage();
        return true;
    }

    // --- Persistenza Mappa e Campagna ---
    function serializeForMap() {
        return mapClocks.map(c => sanitizeClock(c, 'map')).filter(Boolean);
    }

    function loadFromMap(savedList) {
        const eng = getEng();
        const activeCombat = !!(eng && eng.initiative && eng.initiative.active);
        mapClocks = Array.isArray(savedList)
            ? savedList.map(raw => {
                const c = sanitizeClock(raw, 'map');
                if (c && !activeCombat && c.autoRound) {
                    c.anchorTokenId = null; c.anchorParticipantId = null; c.anchorName = '';
                    c.skipFirstTick = false; c.lastTickedRound = null; c.s7SeenRound = null;
                }
                return c;
            }).filter(Boolean)
            : [];
        broadcastClocks();
        renderAll();
    }

    function loadFromCampaign(savedList) {
        const eng = getEng();
        const activeCombat = !!(eng && eng.initiative && eng.initiative.active);
        campaignClocks = Array.isArray(savedList)
            ? savedList.map(raw => {
                const c = sanitizeClock(raw, 'campaign');
                if (c && !activeCombat && c.autoRound) {
                    c.anchorTokenId = null; c.anchorParticipantId = null; c.anchorName = '';
                    c.skipFirstTick = false; c.lastTickedRound = null; c.s7SeenRound = null;
                }
                return c;
            }).filter(Boolean)
            : [];
        broadcastClocks();
        renderAll();
    }

    function resetState(clearCampaignToo) {
        mapClocks = [];
        if (clearCampaignToo) campaignClocks = [];
        broadcastClocks();
        renderAll();
    }

    // --- Stili CSS dedicati ai Medaglioni (Proposta C) ---
    function injectStyles() {
        if (styleInjected) return;
        styleInjected = true;
        const style = document.createElement('style');
        style.id = 'vtt-progress-clocks-styles';
        style.textContent = `
#vtt-clocks-stage {
    position: absolute;
    inset: 0;
    z-index: 95;
    pointer-events: none;
    overflow: hidden;
    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
}
.vtt-clock-medallion {
    position: absolute;
    transform: translate(-50%, -50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    padding: 7px 9px 6px;
    border-radius: 13px;
    background: radial-gradient(circle at 50% 28%, rgba(28, 33, 50, 0.92), rgba(13, 16, 25, 0.94));
    border: 1.5px solid rgba(251, 191, 36, 0.48);
    box-shadow: 0 8px 22px rgba(0, 0, 0, 0.65), inset 0 0 12px rgba(251, 191, 36, 0.08);
    min-width: 112px;
    max-width: 146px;
    user-select: none;
    -webkit-user-select: none;
    touch-action: none;
    box-sizing: border-box;
    transition: box-shadow 0.16s, border-color 0.16s;
}
.vtt-clock-medallion.is-dm,
.vtt-clock-medallion.is-readonly {
    pointer-events: auto;
    cursor: grab;
}
.vtt-clock-medallion.is-dm:active,
.vtt-clock-medallion.is-readonly:active { cursor: grabbing; }
.vtt-clock-medallion.is-dm:hover,
.vtt-clock-medallion.is-readonly:hover { border-color: #fbbf24; }
.vtt-clock-medallion.dm-only {
    border-style: dashed;
    border-color: rgba(192, 132, 252, 0.82);
    background: radial-gradient(circle at 50% 28%, rgba(49, 24, 72, 0.92), rgba(20, 14, 30, 0.95));
}
.vtt-clock-medallion.alert-pulse {
    border-color: #f87171;
    animation: vttClockPulse 1.6s ease-in-out infinite;
}
@keyframes vttClockPulse {
    0%, 100% { box-shadow: 0 0 10px rgba(239, 68, 68, 0.45), 0 6px 18px rgba(0,0,0,0.65); }
    50% { box-shadow: 0 0 22px rgba(239, 68, 68, 0.85), 0 6px 18px rgba(0,0,0,0.65); }
}
.vtt-clock-ring {
    padding: 3px;
    border-radius: 50%;
    background: conic-gradient(from 0deg, rgba(251, 191, 36, 0.55), rgba(251, 191, 36, 0.14), rgba(251, 191, 36, 0.55));
}
.vtt-clock-title {
    font-size: 11px;
    font-weight: 700;
    color: #fef3c7;
    text-align: center;
    max-width: 128px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.vtt-clock-meta {
    font-size: 10px;
    color: #cbd5e1;
    display: flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
}
.vtt-clock-anchor {
    font-size: 9px;
    color: #fde68a;
    max-width: 126px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}
.vtt-clock-top-tags {
    position: absolute;
    top: -8px;
    right: 6px;
    display: flex;
    gap: 3px;
}
.vtt-clock-tag {
    font-size: 9px;
    font-weight: 800;
    padding: 1px 5px;
    border-radius: 8px;
    background: #1e293b;
    border: 1px solid #475569;
    color: #e2e8f0;
    line-height: 1.2;
}
.vtt-clock-tag.auto-on {
    background: #78350f;
    border-color: #fbbf24;
    color: #fef3c7;
    cursor: pointer;
}
.vtt-clock-btns {
    display: flex;
    gap: 3px;
    margin-top: 2px;
}
.vtt-clock-btn {
    width: 22px;
    height: 20px;
    padding: 0;
    border-radius: 4px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(15, 23, 42, 0.88);
    color: #e2e8f0;
    font-size: 11px;
    font-weight: 700;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    line-height: 1;
}
.vtt-clock-btn:hover { background: #334155; color: #fff; }
.vtt-clock-btn.auto-active { background: #78350f; border-color: #fbbf24; color: #fef3c7; }
`;
        document.head.appendChild(style);
    }

    function ensureStage() {
        if (stageEl && document.body.contains(stageEl)) return stageEl;
        injectStyles();
        const host = document.getElementById('main-canvas-container') || document.body;
        const el = document.createElement('div');
        el.id = 'vtt-clocks-stage';
        host.appendChild(el);
        stageEl = el;
        return el;
    }

    // --- Trascinamento fluido dei singoli medaglioni (Mouse + Touch, su Mappa E Modalità Scena — sia DM sia Giocatori!) ---
    function attachMedallionDrag(el, clock, isDm) {
        const startDrag = (clientX, clientY, isTouch) => {
            const container = ensureStage();
            const rect = container.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            const startClientX = clientX;
            const startClientY = clientY;
            const origX = clock.posX;
            const origY = clock.posY;
            let moved = false;

            const onMove = (ev) => {
                const pt = isTouch ? (ev.touches && ev.touches[0]) : ev;
                if (!pt) return;
                const dx = pt.clientX - startClientX;
                const dy = pt.clientY - startClientY;
                if (!moved && Math.hypot(dx, dy) > 5) moved = true;
                if (!moved) return;
                if (ev.cancelable) ev.preventDefault();
                const next = clampPos(origX + dx / rect.width, origY + dy / rect.height);
                clock.posX = next.x;
                clock.posY = next.y;
                el.style.left = (next.x * 100).toFixed(2) + '%';
                el.style.top = (next.y * 100).toFixed(2) + '%';
            };

            const onEnd = () => {
                if (isTouch) {
                    window.removeEventListener('touchmove', onMove);
                    window.removeEventListener('touchend', onEnd);
                    window.removeEventListener('touchcancel', onEnd);
                } else {
                    window.removeEventListener('mousemove', onMove);
                    window.removeEventListener('mouseup', onEnd);
                }
                if (moved) {
                    if (isDm) {
                        const found = findClockEntry(clock.id);
                        if (found) markDirtyForScope(found.scope);
                        broadcastClocks();
                    } else {
                        // Lato Giocatore/TV: memorizza la posizione personalizzata locale senza toccare DM o altri dispositivi
                        localPlayerPosOverrides.set(clock.id, { x: clock.posX, y: clock.posY });
                    }
                } else if (isDm) {
                    // Clic pulito sul medaglione (Solo DM) -> avanza (+1 progresso / -1 countdown)
                    stepClock(clock.id, +1);
                }
            };

            if (isTouch) {
                window.addEventListener('touchmove', onMove, { passive: false });
                window.addEventListener('touchend', onEnd);
                window.addEventListener('touchcancel', onEnd);
            } else {
                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onEnd);
            }
        };

        el.addEventListener('mousedown', (e) => {
            if (e.button !== 0) return;
            if (e.target && e.target.closest && e.target.closest('button')) return;
            e.stopPropagation();
            e.preventDefault();
            startDrag(e.clientX, e.clientY, false);
        });
        el.addEventListener('touchstart', (e) => {
            if (e.target && e.target.closest && e.target.closest('button')) return;
            if (!e.touches || e.touches.length !== 1) return;
            e.stopPropagation();
            startDrag(e.touches[0].clientX, e.touches[0].clientY, true);
        }, { passive: true });
        if (isDm) {
            el.addEventListener('contextmenu', (e) => {
                e.preventDefault();
                e.stopPropagation();
                stepClock(clock.id, -1);
            });
        }
    }

    // --- Render Medaglioni sullo Stage (DM, Giocatore, TV — sopra Mappa E sopra Modalità Scena) ---
    function renderStage() {
        const list = getAllClocks();
        if (list.length === 0) {
            if (stageEl) {
                stageEl.innerHTML = '';
                stageEl.style.display = 'none';
            }
            return;
        }
        const stage = ensureStage();
        stage.style.display = 'block';
        stage.innerHTML = '';
        const dm = isDmPage();

        list.forEach(c => {
            const isCd = c.mode === 'countdown';
            const med = document.createElement('div');
            med.className = 'vtt-clock-medallion ' + (dm ? 'is-dm' : 'is-readonly') +
                (dm && !c.isPublic ? ' dm-only' : '') +
                (isClockAlert(c) ? ' alert-pulse' : '');
            med.dataset.clockId = c.id;
            med.style.left = ((c.posX || 0.5) * 100).toFixed(2) + '%';
            med.style.top = ((c.posY || 0.14) * 100).toFixed(2) + '%';

            if (dm) {
                med.title = `${c.title} (${c.value}/${c.segments}) — ${tr('Trascina per spostare · Clic sinistro avanza · Clic destro indietro')}`;

                const tags = document.createElement('div');
                tags.className = 'vtt-clock-top-tags';
                const visTag = document.createElement('span');
                visTag.className = 'vtt-clock-tag';
                visTag.textContent = c.isPublic ? '👥' : '🔒 DM';
                tags.appendChild(visTag);
                if (c.autoRound) {
                    const autoTag = document.createElement('span');
                    autoTag.className = 'vtt-clock-tag auto-on';
                    autoTag.textContent = '🔁';
                    autoTag.title = c.anchorName
                        ? `${tr('Agganciato al turno di')} ${c.anchorName}`
                        : tr('Avanza in automatico a fine Round');
                    tags.appendChild(autoTag);
                }
                med.appendChild(tags);
            }

            const ring = document.createElement('div');
            ring.className = 'vtt-clock-ring';
            ring.innerHTML = buildClockSVG(c.segments, c.value, c.color, dm ? 52 : 44, isCd);
            med.appendChild(ring);

            const titleEl = document.createElement('div');
            titleEl.className = 'vtt-clock-title';
            titleEl.textContent = c.title;
            med.appendChild(titleEl);

            const meta = document.createElement('div');
            meta.className = 'vtt-clock-meta';
            meta.innerHTML = `<span>${isCd ? '⏳' : '📈'} <strong>${c.value}/${c.segments}</strong></span>`;
            med.appendChild(meta);

            if (dm && c.autoRound && c.anchorName) {
                const anc = document.createElement('div');
                anc.className = 'vtt-clock-anchor';
                anc.textContent = `🔁 ${c.anchorName}`;
                med.appendChild(anc);
            }

            if (dm) {
                const btns = document.createElement('div');
                btns.className = 'vtt-clock-btns';

                const mk = (txt, title, onClick, extraCls, dataAct) => {
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'vtt-clock-btn' + (extraCls ? ' ' + extraCls : '');
                    b.textContent = txt;
                    b.title = title;
                    if (dataAct) b.setAttribute('data-clock-act', dataAct);
                    b.addEventListener('click', (ev) => { ev.stopPropagation(); onClick(); });
                    return b;
                };

                btns.appendChild(mk('−', tr('Indietro'), () => stepClock(c.id, -1), '', 'minus'));
                btns.appendChild(mk(isCd ? '⏳' : '+', isCd ? tr('Scala −1') : tr('Avanza +1'), () => stepClock(c.id, +1), '', 'plus'));
                btns.appendChild(mk('↺', tr('Ripristina orologio'), () => resetClock(c.id), '', 'reset'));
                btns.appendChild(mk(c.isPublic ? '👁️' : '🔒', c.isPublic ? tr('Visibile a tutti — clicca per Solo DM') : tr('Solo DM — clicca per mostrare a tutti'), () => toggleVisibility(c.id), '', 'vis'));
                btns.appendChild(mk('🔁', c.autoRound ? tr('Scollega dal turno di Iniziativa') : tr('Aggancia al turno corrente di Iniziativa'), () => toggleAutoRound(c.id), c.autoRound ? 'auto-active' : '', 'auto'));

                med.appendChild(btns);
            } else {
                med.title = `${c.title} (${c.value}/${c.segments}) — ${tr('Trascina per spostare')}`;
            }
            attachMedallionDrag(med, c, dm);

            stage.appendChild(med);
        });
    }

    // --- Render Finestra Gestione DM (#dm-clocks-window) + Badge Dock ---
    function renderManagerWindow() {
        if (!isDmPage()) return;
        const all = getAllClocks();

        const dockBadge = document.getElementById('clocks-dock-badge');
        if (dockBadge) {
            dockBadge.textContent = String(all.length);
            dockBadge.style.display = all.length > 0 ? 'inline-flex' : 'none';
        }
        const hdrCount = document.getElementById('clocks-header-count');
        if (hdrCount) hdrCount.textContent = `${all.length}/${MAX_CLOCKS}`;

        const listEl = document.getElementById('dm-clocks-list');
        if (!listEl) return;
        listEl.innerHTML = '';

        if (all.length === 0) {
            const empty = document.createElement('div');
            empty.style.cssText = 'text-align: center; color: #94a3b8; font-size: 11px; font-style: italic; padding: 18px 8px; line-height: 1.4;';
            empty.textContent = tr('Nessun orologio attivo. Creane uno qui sopra: apparirà sulla mappa e in Modalità Scena come medaglione spostabile.');
            listEl.appendChild(empty);
            return;
        }

        all.forEach(c => {
            const isCd = c.mode === 'countdown';
            const row = document.createElement('div');
            row.dataset.clockRowId = c.id;
            row.style.cssText = `display: flex; align-items: center; justify-content: space-between; gap: 6px; background: #1e2232; border: 1px solid ${c.isPublic ? '#3c4560' : '#7b1fa2'}; border-left: 3px solid ${c.color}; border-radius: 6px; padding: 5px 7px; box-sizing: border-box;`;

            const left = document.createElement('div');
            left.style.cssText = 'display: flex; align-items: center; gap: 6px; min-width: 0; flex: 1;';
            left.innerHTML = `
                ${buildClockSVG(c.segments, c.value, c.color, 28, isCd)}
                <div style="min-width: 0; flex: 1;">
                    <div style="font-size: 11.5px; font-weight: bold; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${esc(c.title)}">${esc(c.title)}</div>
                    <div style="font-size: 9.5px; color: #9ca6c2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                        ${isCd ? '⏳' : '📈'} ${c.value}/${c.segments} · ${c.scope === 'campaign' ? '🌍' : '🗺️'} · ${c.isPublic ? '👥' : '🔒 DM'}${c.autoRound ? (' · 🔁 ' + esc(c.anchorName || tr('Round'))) : ''}
                    </div>
                </div>
            `;

            const right = document.createElement('div');
            right.style.cssText = 'display: flex; gap: 3px; flex-shrink: 0;';

            const mk = (txt, bg, col, title, fn) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = txt;
                b.title = title;
                b.style.cssText = `width: 22px; height: 22px; padding: 0; border-radius: 4px; border: 1px solid rgba(255,255,255,0.16); background: ${bg}; color: ${col}; font-size: 10.5px; font-weight: bold; cursor: pointer; display: inline-flex; align-items: center; justify-content: center;`;
                b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
                return b;
            };

            right.appendChild(mk('−', '#262d3f', '#e2e8f0', tr('Indietro'), () => stepClock(c.id, -1)));
            right.appendChild(mk(isCd ? '⏳' : '+', '#262d3f', '#fde68a', isCd ? tr('Scala −1') : tr('Avanza +1'), () => stepClock(c.id, +1)));
            right.appendChild(mk('↺', '#262d3f', '#bae6fd', tr('Ripristina orologio'), () => resetClock(c.id)));
            right.appendChild(mk('🔁', c.autoRound ? '#78350f' : '#262d3f', c.autoRound ? '#fde68a' : '#94a3b8', c.autoRound ? tr('Scollega dal turno di Iniziativa') : tr('Aggancia al turno corrente di Iniziativa'), () => toggleAutoRound(c.id)));
            right.appendChild(mk(c.isPublic ? '👁️' : '🔒', c.isPublic ? '#163b47' : '#3b1757', '#fff', c.isPublic ? tr('Visibile a tutti — clicca per Solo DM') : tr('Solo DM — clicca per mostrare a tutti'), () => toggleVisibility(c.id)));
            right.appendChild(mk('✕', '#4a1c1c', '#fca5a5', tr('Elimina orologio'), () => deleteClock(c.id)));

            row.appendChild(left);
            row.appendChild(right);
            listEl.appendChild(row);
        });
    }

    function renderAll() {
        renderStage();
        renderManagerWindow();
    }

    // --- Inizializzazione UI DM ---
    function initDmUI() {
        if (!isDmPage()) return;
        const win = document.getElementById('dm-clocks-window');
        const hdr = document.getElementById('dm-clocks-header');
        const body = document.getElementById('dm-clocks-body');
        const btnToggle = document.getElementById('btn-toggle-clocks');
        const btnCollapse = document.getElementById('btn-collapse-clocks');
        const btnClose = document.getElementById('btn-close-clocks');
        const btnCreate = document.getElementById('btn-create-clock');
        const titleInp = document.getElementById('clock-new-title');

        if (win && hdr && window.makeDraggable && !win._vttClocksDrag) {
            win._vttClocksDrag = true;
            window.makeDraggable(win, hdr);
        }

        if (btnToggle && win && !btnToggle._vttClocksBound) {
            btnToggle._vttClocksBound = true;
            btnToggle.addEventListener('click', () => {
                const isHidden = win.style.display === 'none' || !win.style.display;
                win.style.display = isHidden ? 'flex' : 'none';
                if (isHidden) renderManagerWindow();
            });
        }

        if (btnClose && win && !btnClose._vttClocksBound) {
            btnClose._vttClocksBound = true;
            btnClose.addEventListener('click', () => { win.style.display = 'none'; });
        }

        if (btnCollapse && win && body && !btnCollapse._vttClocksBound) {
            btnCollapse._vttClocksBound = true;
            btnCollapse.addEventListener('click', (e) => {
                e.stopPropagation();
                clocksCollapsed = !clocksCollapsed;
                if (clocksCollapsed) {
                    if (win.style.height && win.style.height !== 'auto') clocksExpandedHeight = win.style.height;
                    body.style.display = 'none';
                    win.style.height = 'auto';
                    win.style.resize = 'none';
                    btnCollapse.textContent = '▾';
                } else {
                    body.style.display = 'flex';
                    win.style.height = clocksExpandedHeight || '480px';
                    win.style.resize = 'both';
                    btnCollapse.textContent = '▴';
                }
            });
        }

        const handleCreate = () => {
            const title = titleInp ? titleInp.value : '';
            const segments = parseInt((document.getElementById('clock-new-segments') || {}).value, 10) || 6;
            const color = (document.getElementById('clock-new-color') || {}).value || '#f59e0b';
            const mode = (document.getElementById('clock-new-mode') || {}).value || 'progress';
            const isPublic = ((document.getElementById('clock-new-vis') || {}).value || 'public') === 'public';
            const scope = (document.getElementById('clock-new-scope') || {}).value || 'map';
            const autoRound = !!(document.getElementById('clock-new-autoround') || {}).checked;
            createClock({ title, segments, color, mode, isPublic, scope, autoRound });
            if (titleInp) titleInp.value = '';
        };

        if (btnCreate && !btnCreate._vttClocksBound) {
            btnCreate._vttClocksBound = true;
            btnCreate.addEventListener('click', handleCreate);
        }
        if (titleInp && !titleInp._vttClocksBound) {
            titleInp._vttClocksBound = true;
            titleInp.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') { e.preventDefault(); handleCreate(); }
            });
        }

        installInitiativeHooks();
        renderAll();
    }

    // --- API Pubblica ---
    window.vttProgressClocks = {
        getClocks: getAllClocks,
        getMapClocks: () => mapClocks,
        getCampaignClocks: () => campaignClocks,
        createClock,
        stepClock,
        resetClock,
        toggleVisibility,
        toggleAutoRound,
        deleteClock,
        moveClock,
        serializeForMap,
        loadFromMap,
        loadFromCampaign,
        resetState,
        syncToPeer,
        broadcastClocks,
        applyRemoteState,
        render: renderAll,
        _installInitiativeHooks: installInitiativeHooks
    };

    function autoInit() {
        injectStyles();
        if (isDmPage()) initDmUI();
        else renderStage();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', autoInit);
    } else {
        autoInit();
    }
})();
