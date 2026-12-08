// js/encounter_groups.js
// Core (Solo DM): Gruppi di Incontro Pre-Salvati sulla singola Mappa (Scaletta Fascia 2 #2.7)
// - Integrato nell'Area Segreta (#dm-secret-area-window) tramite 3° tab "⚔️ Incontri"
// - Salvato per singola mappa (getEngineMapState().encounterGroups) — 0 byte in STATE_SYNC, 100% invisibile ai Giocatori
// - Memorizza la posizione esatta (savedX, savedY) di ogni token prima del nascondimento (anche in caso di drag sull'Area Segreta)
// - Permette di impostare individualmente Visibile (👁️) o Invisibile Solo-DM (👻) per OGNI singolo componente PRIMA di schierarlo (oltre al comando rapido di gruppo)
// - Permette di schierare/nascondere un singolo token oppure l'intero gruppo in 1 clic
// - Anteprima fantasmi Solo-DM sul canvas ui-layer (0% CPU a riposo, zero modifiche a engine.js)
// - Valido su tutti i sistemi di gioco (5e SRD 5.2.1) e compatibile con Modalità Scena e Iniziativa intelligente.
(function () {
    'use strict';

    const GROUP_COLORS = [
        { hex: '#ab47bc', label: 'Viola' },
        { hex: '#ef5350', label: 'Rosso' },
        { hex: '#ff9800', label: 'Ambra' },
        { hex: '#26a69a', label: 'Verde' },
        { hex: '#42a5f5', label: 'Blu' }
    ];

    let groups = [];
    let ghostPreviewMembers = []; // [{ id, name, x, y, w, h, deployVisible, color }]
    let hadGhostOverlay = false;
    let draggingEncounterRef = null; // { groupId, memberId }

    function tr(key) {
        return (typeof window.t === 'function') ? window.t(key) : key;
    }

    function getEng() {
        if (typeof engine !== 'undefined' && engine) return engine;
        return window.engine || null;
    }

    function serializeToken(tok) {
        if (!tok) return null;
        if (typeof serializeSecretToken === 'function') return serializeSecretToken(tok);
        const copy = {};
        Object.keys(tok).forEach(k => {
            if (k === 'imageObj' || k === '_condRingCacheCanvas' || k === '_groupDragOffsets' || k === '_dragStartX' || k === '_dragStartY') return;
            copy[k] = tok[k];
        });
        try {
            return JSON.parse(JSON.stringify(copy));
        } catch (e) {
            return Object.assign({}, copy, { imageObj: null });
        }
    }

    function getLiveToken(tokenId) {
        const eng = getEng();
        if (!eng || !Array.isArray(eng.tokens)) return null;
        return eng.tokens.find(t => t && t.id === tokenId) || null;
    }

    function isPcToken(tok) {
        return (typeof isPlayableCharacterToken === 'function') ? !!isPlayableCharacterToken(tok) : false;
    }

    function markDirty() {
        if (typeof currentMapBase64 !== 'undefined' && currentMapBase64 && typeof markMapDirty === 'function') {
            markMapDirty(true);
        }
    }

    function toast(msg) {
        if (typeof showToast === 'function') showToast(msg);
    }

    function genId(prefix) {
        return prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    }

    function pruneDeadMembers() {
        let changed = false;
        groups.forEach(g => {
            if (!Array.isArray(g.members)) { g.members = []; return; }
            const before = g.members.length;
            g.members = g.members.filter(m => {
                if (!m || !m.id) return false;
                if (m.tokenData) return true; // parcheggiato
                return !!getLiveToken(m.id);  // vivo in mappa
            });
            if (g.members.length !== before) changed = true;
        });
        return changed;
    }

    function detachMemberFromAllGroups(tokenId) {
        groups.forEach(g => {
            if (!Array.isArray(g.members)) return;
            g.members = g.members.filter(m => m && m.id !== tokenId);
        });
    }

    function findGroup(groupId) {
        return groups.find(g => g && g.id === groupId) || null;
    }

    function getTotalParkedCount() {
        pruneDeadMembers();
        let n = 0;
        groups.forEach(g => {
            (g.members || []).forEach(m => {
                if (m && m.tokenData && !getLiveToken(m.id)) n++;
            });
        });
        return n;
    }

    function getGridCoordsLabel(x, y) {
        const eng = getEng();
        const gSize = (eng && eng.grid && eng.grid.size > 0) ? eng.grid.size : 50;
        const ox = (eng && eng.grid && eng.grid.offsetX) ? (eng.grid.offsetX % gSize) : 0;
        const oy = (eng && eng.grid && eng.grid.offsetY) ? (eng.grid.offsetY % gSize) : 0;
        const colIdx = Math.max(0, Math.round((x - ox) / gSize));
        const rowIdx = Math.max(0, Math.round((y - oy) / gSize)) + 1;
        let colStr = '';
        let n = colIdx;
        do {
            colStr = String.fromCharCode(65 + (n % 26)) + colStr;
            n = Math.floor(n / 26) - 1;
        } while (n >= 0);
        return colStr + rowIdx;
    }

    // --- Hook non invasivo su engine.renderUI per i Fantasmi Solo-DM ---
    function drawGhostPreviews(ctx, eng, list) {
        if (!ctx || !eng || !Array.isArray(list) || list.length === 0) return;
        const s = eng.scale || 1;
        const ox = eng.offsetX || 0;
        const oy = eng.offsetY || 0;
        const gSize = (eng.grid && eng.grid.size > 0) ? eng.grid.size : 50;

        ctx.save();
        list.forEach(item => {
            const w = (Number(item.w) > 0 ? Number(item.w) : gSize) * s;
            const h = (Number(item.h) > 0 ? Number(item.h) : gSize) * s;
            const cx = (item.x * s + ox) + w / 2;
            const cy = (item.y * s + oy) + h / 2;
            const r = Math.max(12, Math.min(w, h) / 2);
            const isInvis = item.deployVisible === false;
            const strokeCol = isInvis ? '#fbbf24' : (item.color || '#ce93d8');
            const fillCol = isInvis ? 'rgba(245, 158, 11, 0.22)' : 'rgba(171, 71, 188, 0.26)';

            // Cerchio fantasma tratteggiato
            ctx.beginPath();
            ctx.setLineDash([6, 4]);
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fillStyle = fillCol;
            ctx.fill();
            ctx.lineWidth = 2.5;
            ctx.strokeStyle = strokeCol;
            ctx.stroke();
            ctx.setLineDash([]);

            // Badge centro (👁️ o 👻)
            ctx.font = `bold ${Math.max(11, Math.min(18, Math.round(r * 0.65)))}px "Segoe UI Emoji", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(isInvis ? '👻' : '📍', cx, cy);

            // Etichetta nome sotto il fantasma
            const label = (item.name || 'Token') + (isInvis ? ' (Inv.)' : '');
            ctx.font = 'bold 11px "Segoe UI", sans-serif';
            const tw = ctx.measureText(label).width;
            const bw = tw + 12;
            const bh = 18;
            const bx = cx - bw / 2;
            const by = cy + r + 4;
            ctx.fillStyle = isInvis ? 'rgba(69, 26, 3, 0.92)' : 'rgba(45, 20, 68, 0.92)';
            ctx.strokeStyle = strokeCol;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, bw, bh, 4);
            else ctx.rect(bx, by, bw, bh);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#f8fafc';
            ctx.fillText(label, cx, by + bh / 2 + 0.5);
        });
        ctx.restore();
    }

    function installGhostHook(eng) {
        if (!eng || eng._encounterGhostInstalled || typeof eng.renderUI !== 'function') return;
        eng._encounterGhostInstalled = true;
        const origRenderUI = eng.renderUI.bind(eng);
        eng.renderUI = function (fromAnimLoop) {
            const ctx = this.ctx && this.ctx.ui;
            const hasGhosts = ghostPreviewMembers.length > 0;
            if (ctx && (hasGhosts || hadGhostOverlay)) {
                ctx.clearRect(0, 0, this.layers.ui.width, this.layers.ui.height);
            }
            origRenderUI(fromAnimLoop);
            if (!ctx) return;
            if (hasGhosts) {
                hadGhostOverlay = true;
                drawGhostPreviews(ctx, this, ghostPreviewMembers);
            } else {
                hadGhostOverlay = false;
            }
        };
    }

    function setGhostPreview(membersList) {
        ghostPreviewMembers = Array.isArray(membersList) ? membersList : [];
        const eng = getEng();
        if (eng) {
            installGhostHook(eng);
            if (typeof eng.renderUI === 'function') eng.renderUI();
        }
    }

    function clearGhostPreview() {
        if (ghostPreviewMembers.length === 0 && !hadGhostOverlay) return;
        setGhostPreview([]);
    }

    // --- Operazioni CRUD sui Gruppi ---
    function createGroup(name, color) {
        const cleanName = String(name || '').trim() || (tr('Incontro') + ' ' + (groups.length + 1));
        const col = color || GROUP_COLORS[groups.length % GROUP_COLORS.length].hex;
        const grp = {
            id: genId('enc'),
            name: cleanName,
            color: col,
            expanded: true,
            members: []
        };
        groups.push(grp);
        markDirty();
        syncExternalUI();
        return grp;
    }

    async function renameGroup(groupId, explicitNewName) {
        const grp = findGroup(groupId);
        if (!grp) return false;
        let nextName = explicitNewName;
        if (nextName === undefined) {
            if (typeof vttPrompt !== 'function') return false;
            nextName = await vttPrompt(tr('Nuovo nome del Gruppo d\'Incontro:'), grp.name);
        }
        if (nextName === null || nextName === undefined) return false;
        const trimmed = String(nextName).trim();
        if (!trimmed) return false;
        grp.name = trimmed;
        markDirty();
        syncExternalUI();
        return true;
    }

    async function deleteGroup(groupId, skipConfirm) {
        const idx = groups.findIndex(g => g && g.id === groupId);
        if (idx < 0) return false;
        const grp = groups[idx];
        const parked = (grp.members || []).filter(m => m && m.tokenData && !getLiveToken(m.id));
        if (!skipConfirm && parked.length > 0 && typeof vttConfirm === 'function') {
            const ok = await vttConfirm(
                tr('Eliminare il gruppo') + ` "${grp.name}"?\n` +
                tr('I token nascosti verranno spostati al sicuro nel tab "Questa Mappa" dell\'Area Segreta.')
            );
            if (!ok) return false;
        }
        // Salva eventuali token ancora parcheggiati spostandoli in mapSecretTokens (zero perdita dati!)
        if (parked.length > 0 && window.dmSecretArea && typeof window.dmSecretArea.getMapTokens === 'function') {
            const mapList = window.dmSecretArea.getMapTokens();
            parked.forEach(m => {
                const copy = serializeToken(m.tokenData);
                if (!copy) return;
                const ex = mapList.findIndex(t => t && t.id === copy.id);
                if (ex >= 0) mapList[ex] = copy;
                else mapList.push(copy);
            });
        }
        groups.splice(idx, 1);
        clearGhostPreview();
        markDirty();
        syncExternalUI();
        toast(`🗑️ ${tr('Gruppo eliminato')}: "${grp.name}"`);
        return true;
    }

    // --- Helper interno: rimuove token da mappa preservando Iniziativa intelligente ---
    function stashTokenObject(liveTok, combatSid) {
        const eng = getEng();
        const stashed = serializeToken(liveTok);
        if (!stashed) return { stashed: null, initTouched: false };
        let initTouched = false;

        if (combatSid && eng && eng.initiative && Array.isArray(eng.initiative.participants)) {
            const pIdx = eng.initiative.participants.findIndex(p => String(p.tokenId) === String(liveTok.id));
            if (pIdx >= 0) {
                const partCopy = JSON.parse(JSON.stringify(eng.initiative.participants[pIdx]));
                stashed._stashedInit = {
                    combatSessionId: combatSid,
                    system: (window.systemManager ? window.systemManager.getActiveSystemId() : 'dnd5e'),
                    participant: partCopy,
                    originalIndex: pIdx
                };
                if (typeof eng.initiative.currentTurnIndex === 'number' && pIdx < eng.initiative.currentTurnIndex) {
                    eng.initiative.currentTurnIndex = Math.max(0, eng.initiative.currentTurnIndex - 1);
                }
                eng.initiative.participants.splice(pIdx, 1);
                if (typeof eng.initiative.currentTurnIndex === 'number' && eng.initiative.currentTurnIndex >= eng.initiative.participants.length) {
                    eng.initiative.currentTurnIndex = Math.max(0, eng.initiative.participants.length - 1);
                }
                initTouched = true;
            }
        } else if (stashed._stashedInit) {
            delete stashed._stashedInit;
        }
        return { stashed, initTouched };
    }

    function finalizeMapRemoval(idsToRemove, initTouched) {
        const eng = getEng();
        if (!eng || idsToRemove.size === 0) return;

        eng.tokens = eng.tokens.filter(t => !idsToRemove.has(t.id));
        if (eng.selectedTokens) {
            idsToRemove.forEach(id => eng.selectedTokens.delete(id));
        }
        if (eng.selectedTokenId && idsToRemove.has(eng.selectedTokenId)) {
            eng.selectedTokenId = (eng.selectedTokens && eng.selectedTokens.size > 0)
                ? Array.from(eng.selectedTokens).pop()
                : null;
        }
        if (eng.selectedTokenId) {
            const prim = eng.tokens.find(t => t.id === eng.selectedTokenId);
            if (prim && typeof window.updateSelectedTokenControls === 'function') window.updateSelectedTokenControls(prim);
        } else if (typeof updateTokenControlsVisibility === 'function') {
            updateTokenControlsVisibility(false);
        }

        markDirty();
        if (typeof eng.updateTokensInShapes === 'function') eng.updateTokensInShapes();
        if (typeof eng.renderAll === 'function') eng.renderAll();
        if (initTouched && typeof renderTrackerList === 'function') renderTrackerList({ skipRenderAndSync: true });
        if (typeof updateMapTokensGallery === 'function') updateMapTokensGallery();
        if (typeof syncState === 'function') syncState(true, false);
        syncExternalUI();
    }

    // --- Aggiungi (e opzionalmente nascondi subito) token dalla mappa in un Gruppo ---
    function addTokensToGroup(groupId, tokensList, opts) {
        const options = opts || {};
        const hideNow = options.hideNow !== false; // default: nasconde subito memorizzando posizione
        const grp = findGroup(groupId);
        const eng = getEng();
        if (!grp || !eng || !Array.isArray(tokensList) || tokensList.length === 0) return 0;

        const pgTokens = [];
        const validTokens = [];
        tokensList.forEach(t => {
            if (!t) return;
            const live = getLiveToken(t.id) || t;
            if (isPcToken(live)) pgTokens.push(live);
            else validTokens.push(live);
        });

        if (pgTokens.length > 0) {
            const msg = pgTokens.length === 1
                ? `⚠️ I Personaggi Giocatori non possono essere nascosti nei Gruppi d'Incontro (${pgTokens[0].name || 'PG'}).`
                : `⚠️ I Personaggi Giocatori non possono essere nascosti nei Gruppi d'Incontro (${pgTokens.length} PG esclusi).`;
            toast(tr(msg));
        }
        if (validTokens.length === 0) return 0;

        const combatSid = (eng.initiative && eng.initiative.active && typeof ensureCombatSessionId === 'function')
            ? ensureCombatSessionId()
            : ((eng.initiative && eng.initiative.active) ? (eng.initiative._combatSessionId || (eng.initiative._combatSessionId = genId('cbt'))) : null);

        const idsToRemove = new Set();
        let initTouched = false;
        let addedCount = 0;

        validTokens.forEach(tok => {
            if (!tok || !tok.id) return;
            // Se il token era in mapSecretTokens o in un altro gruppo, sgancialo per evitare duplicati
            detachMemberFromAllGroups(tok.id);

            // Se arriva da un drag verso l'Area Segreta, conserva la posizione PRE-DRAG in mappa!
            const posX = (typeof tok._dragStartX === 'number' && Number.isFinite(tok._dragStartX)) ? tok._dragStartX : (Number(tok.x) || 0);
            const posY = (typeof tok._dragStartY === 'number' && Number.isFinite(tok._dragStartY)) ? tok._dragStartY : (Number(tok.y) || 0);
            const gSize = (eng.grid && eng.grid.size > 0) ? eng.grid.size : 50;
            const sizeMult = Number(tok.sizeMultiplier) || 1;
            const savedW = (Number(tok.width) > 0) ? Number(tok.width) : (gSize * sizeMult);
            const savedH = (Number(tok.height) > 0) ? Number(tok.height) : (gSize * sizeMult);

            let tokenSnapshot = null;
            if (hideNow) {
                // Ripristina temporaneamente x/y pre-drag prima di serializzare
                const origX = tok.x, origY = tok.y;
                tok.x = posX;
                tok.y = posY;
                const res = stashTokenObject(tok, combatSid);
                tok.x = origX;
                tok.y = origY;
                tokenSnapshot = res.stashed;
                if (res.initTouched) initTouched = true;
                idsToRemove.add(tok.id);
            }

            const memberObj = {
                id: tok.id,
                name: tok.name || 'Token',
                src: tok.src || '',
                savedX: posX,
                savedY: posY,
                savedWidth: savedW,
                savedHeight: savedH,
                deployVisible: tok.visible !== false,
                tokenData: tokenSnapshot
            };
            grp.members.push(memberObj);
            addedCount++;
        });

        if (hideNow && idsToRemove.size > 0) {
            finalizeMapRemoval(idsToRemove, initTouched);
        } else {
            markDirty();
            syncExternalUI();
        }

        if (addedCount > 0) {
            const label = hideNow
                ? (addedCount === 1 ? `🙈 1 token riposto in "${grp.name}" (posizione salvata)` : `🙈 ${addedCount} token riposti in "${grp.name}" (posizioni salvate)`)
                : `🏷️ ${addedCount} token collegati a "${grp.name}"`;
            toast(label);
        }
        return addedCount;
    }

    // --- Nascondi singolo componente (da mappa -> parcheggiato nel gruppo, aggiorna posizione!) ---
    function hideMember(groupId, memberId) {
        const grp = findGroup(groupId);
        if (!grp) return false;
        const m = (grp.members || []).find(x => x && x.id === memberId);
        if (!m) return false;
        const liveTok = getLiveToken(memberId);
        if (!liveTok) return false;

        const eng = getEng();
        const combatSid = (eng && eng.initiative && eng.initiative.active && typeof ensureCombatSessionId === 'function')
            ? ensureCombatSessionId()
            : ((eng && eng.initiative && eng.initiative.active) ? (eng.initiative._combatSessionId || (eng.initiative._combatSessionId = genId('cbt'))) : null);

        m.savedX = Number(liveTok.x) || 0;
        m.savedY = Number(liveTok.y) || 0;
        m.savedWidth = Number(liveTok.width) || m.savedWidth || 50;
        m.savedHeight = Number(liveTok.height) || m.savedHeight || 50;
        m.name = liveTok.name || m.name;
        m.src = liveTok.src || m.src;
        m.deployVisible = (liveTok.visible !== false);

        const res = stashTokenObject(liveTok, combatSid);
        m.tokenData = res.stashed;
        finalizeMapRemoval(new Set([liveTok.id]), res.initTouched);
        toast(`🙈 "${m.name}" ${tr('nascosto in')} "${grp.name}" (${getGridCoordsLabel(m.savedX, m.savedY)})`);
        return true;
    }

    // --- Nascondi intero gruppo (tutti i componenti vivi in mappa -> parcheggiati con posizione aggiornata) ---
    function hideGroup(groupId) {
        const grp = findGroup(groupId);
        if (!grp) return 0;
        const eng = getEng();
        const combatSid = (eng && eng.initiative && eng.initiative.active && typeof ensureCombatSessionId === 'function')
            ? ensureCombatSessionId()
            : ((eng && eng.initiative && eng.initiative.active) ? (eng.initiative._combatSessionId || (eng.initiative._combatSessionId = genId('cbt'))) : null);

        const idsToRemove = new Set();
        let initTouched = false;

        (grp.members || []).forEach(m => {
            if (!m) return;
            const liveTok = getLiveToken(m.id);
            if (!liveTok) return;
            m.savedX = Number(liveTok.x) || 0;
            m.savedY = Number(liveTok.y) || 0;
            m.savedWidth = Number(liveTok.width) || m.savedWidth || 50;
            m.savedHeight = Number(liveTok.height) || m.savedHeight || 50;
            m.name = liveTok.name || m.name;
            m.src = liveTok.src || m.src;
            m.deployVisible = (liveTok.visible !== false);
            const res = stashTokenObject(liveTok, combatSid);
            m.tokenData = res.stashed;
            if (res.initTouched) initTouched = true;
            idsToRemove.add(liveTok.id);
        });

        if (idsToRemove.size === 0) return 0;
        finalizeMapRemoval(idsToRemove, initTouched);
        toast(`🙈 "${grp.name}": ${idsToRemove.size} ${tr('token nascosti (posizioni salvate)')}`);
        return idsToRemove.size;
    }

    // --- Helper interno: materializza un singolo membro parcheggiato sulla mappa ---
    function deployMemberInternal(m, overrideWorldX, overrideWorldY, overrideVisible) {
        const eng = getEng();
        if (!eng || !Array.isArray(eng.tokens) || !m || !m.tokenData) return null;
        if (typeof reconcileSecretAreaCombatSession === 'function') reconcileSecretAreaCombatSession();

        const tok = serializeToken(m.tokenData);
        if (!tok) return null;

        // Rimuovi eventuale doppione con lo stesso ID in mappa
        const dupIdx = eng.tokens.findIndex(t => t && t.id === tok.id);
        if (dupIdx >= 0) {
            eng.tokens.splice(dupIdx, 1);
            if (eng.selectedTokens) eng.selectedTokens.delete(tok.id);
        }

        const gSize = (eng.grid && eng.grid.size > 0) ? eng.grid.size : 50;
        const effOffsetX = ((eng.grid && eng.grid.offsetX) || 0) % gSize;
        const effOffsetY = ((eng.grid && eng.grid.offsetY) || 0) % gSize;
        const sizeMult = Number(tok.sizeMultiplier) || 1;
        tok.width = gSize * sizeMult;
        tok.height = gSize * sizeMult;

        // Posizione: usa le coordinate ESATTE salvate (savedX, savedY), oppure il drop manuale se trascinato
        if (typeof overrideWorldX === 'number' && typeof overrideWorldY === 'number' && Number.isFinite(overrideWorldX) && Number.isFinite(overrideWorldY)) {
            const tx = overrideWorldX - tok.width / 2;
            const ty = overrideWorldY - tok.height / 2;
            tok.x = (gSize > 0) ? (Math.round((tx - effOffsetX) / gSize) * gSize + effOffsetX) : tx;
            tok.y = (gSize > 0) ? (Math.round((ty - effOffsetY) / gSize) * gSize + effOffsetY) : ty;
            m.savedX = tok.x;
            m.savedY = tok.y;
        } else {
            tok.x = Number.isFinite(m.savedX) ? m.savedX : (Number(tok.x) || 0);
            tok.y = Number.isFinite(m.savedY) ? m.savedY : (Number(tok.y) || 0);
        }

        // Clamp di sicurezza solo se la mappa corrente ha dimensioni note e il punto fosse fuori
        const mapW = eng.mapImage ? (eng.mapImage.naturalWidth || eng.mapImage.width || 0) : 0;
        const mapH = eng.mapImage ? (eng.mapImage.naturalHeight || eng.mapImage.height || 0) : 0;
        if (mapW > 0 && mapH > 0) {
            const maxX = Math.max(0, mapW - tok.width);
            const maxY = Math.max(0, mapH - tok.height);
            tok.x = Math.min(maxX, Math.max(0, tok.x));
            tok.y = Math.min(maxY, Math.max(0, tok.y));
        }

        tok._baseMapX = tok.x;
        tok._baseMapY = tok.y;
        tok._lastGridResizeX = tok.x;
        tok._lastGridResizeY = tok.y;

        // Visibilità individuale scelta dal DM PRIMA di metterlo in mappa!
        const finalVis = (typeof overrideVisible === 'boolean') ? overrideVisible : (m.deployVisible !== false);
        tok.visible = finalVis;
        m.deployVisible = finalVis;

        // Ripristino Iniziativa intelligente (stesso combatSessionId)
        let restoredInit = false;
        const stashedInit = tok._stashedInit;
        delete tok._stashedInit;
        if (
            stashedInit &&
            eng.initiative &&
            eng.initiative.active &&
            eng.initiative._combatSessionId &&
            stashedInit.combatSessionId === eng.initiative._combatSessionId &&
            Array.isArray(eng.initiative.participants)
        ) {
            const curIdx = (typeof eng.initiative.currentTurnIndex === 'number') ? eng.initiative.currentTurnIndex : 0;
            const curActivePart = eng.initiative.participants[curIdx] || null;
            const curActiveKey = curActivePart ? String(curActivePart.tokenId || curActivePart.id || curActivePart.name) : null;

            const restoredPart = Object.assign({}, stashedInit.participant, {
                tokenId: tok.id,
                name: tok.name || stashedInit.participant.name,
                isHidden: tok.visible === false,
                hpCurrent: tok.hpCurrent,
                hpMax: tok.hpMax,
                ac: tok.ac || 0
            });
            if (!eng.initiative.participants.some(p => String(p.tokenId) === String(tok.id))) {
                eng.initiative.participants.push(restoredPart);
                if (typeof sortInitiativeParticipants === 'function') {
                    sortInitiativeParticipants();
                } else {
                    eng.initiative.participants.sort((a, b) => (parseFloat(b.init) || 0) - (parseFloat(a.init) || 0));
                }
                if (curActiveKey !== null) {
                    const newActiveIdx = eng.initiative.participants.findIndex(p => String(p.tokenId || p.id || p.name) === curActiveKey);
                    if (newActiveIdx >= 0) eng.initiative.currentTurnIndex = newActiveIdx;
                }
                restoredInit = true;
            }
        }

        // Ricrea imageObj
        tok.imageObj = null;
        if (tok.src) {
            const imgObj = new Image();
            imgObj.onload = () => {
                tok.imageObj = imgObj;
                if (typeof eng.renderAll === 'function') eng.renderAll();
            };
            imgObj.src = tok.src;
        }

        eng.tokens.push(tok);
        m.tokenData = null; // ora il token autorevole è in eng.tokens!
        if (typeof window.upsertTokenInCampaign === 'function') window.upsertTokenInCampaign(tok);
        return { tok, restoredInit };
    }

    function finalizeMapDeploy(deployedTokens, anyRestoredInit) {
        const eng = getEng();
        if (!eng || deployedTokens.length === 0) return;

        if (eng.selectedTokens) {
            eng.selectedTokens.clear();
            deployedTokens.forEach(t => eng.selectedTokens.add(t.id));
        }
        const lastTok = deployedTokens[deployedTokens.length - 1];
        eng.selectedTokenId = lastTok.id;
        if (typeof window.updateSelectedTokenControls === 'function') window.updateSelectedTokenControls(lastTok);

        clearGhostPreview();
        markDirty();
        if (typeof eng.updateTokensInShapes === 'function') eng.updateTokensInShapes();
        if (typeof eng.renderAll === 'function') eng.renderAll();
        if (anyRestoredInit && typeof renderTrackerList === 'function') renderTrackerList({ skipRenderAndSync: true });
        if (typeof updateMapTokensGallery === 'function') updateMapTokensGallery();
        if (typeof syncState === 'function') syncState(true, false);
        deployedTokens.forEach(t => {
            if (t.pcSheet && typeof window.broadcastPcSheetSync === 'function') window.broadcastPcSheetSync(t);
        });
        syncExternalUI();
    }

    // --- Schiera singolo componente nella sua posizione esatta (o su drop manuale) ---
    function deployMember(groupId, memberId, overrideWorldX, overrideWorldY, overrideVisible) {
        const grp = findGroup(groupId);
        if (!grp) return null;
        const m = (grp.members || []).find(x => x && x.id === memberId);
        if (!m || !m.tokenData) return null;
        const res = deployMemberInternal(m, overrideWorldX, overrideWorldY, overrideVisible);
        if (!res) return null;
        finalizeMapDeploy([res.tok], res.restoredInit);
        const visTxt = res.tok.visible === false ? ' (👻 ' + tr('invisibile') + ')' : '';
        toast(`📍 "${res.tok.name || 'Token'}" ${tr('schierato in')} ${getGridCoordsLabel(res.tok.x, res.tok.y)}${visTxt}`);
        return res.tok;
    }

    // --- Schiera intero gruppo (ogni componente rispetta la PROPRIA scelta Visibile/Invisibile!) ---
    function deployGroup(groupId, forceVisibleOverride) {
        const grp = findGroup(groupId);
        if (!grp) return [];
        const deployed = [];
        let anyInit = false;
        (grp.members || []).forEach(m => {
            if (!m || !m.tokenData) return;
            const res = deployMemberInternal(m, null, null, (typeof forceVisibleOverride === 'boolean') ? forceVisibleOverride : undefined);
            if (res) {
                deployed.push(res.tok);
                if (res.restoredInit) anyInit = true;
            }
        });
        if (deployed.length === 0) return [];
        finalizeMapDeploy(deployed, anyInit);
        const invCnt = deployed.filter(t => t.visible === false).length;
        const visCnt = deployed.length - invCnt;
        let detail = '';
        if (invCnt > 0 && visCnt > 0) detail = ` (${visCnt} 👁️, ${invCnt} 👻)`;
        else if (invCnt > 0) detail = ` (${invCnt} 👻 ${tr('invisibili')})`;
        toast(`⚔️ "${grp.name}": ${deployed.length} ${tr('token schierati nelle posizioni salvate')}${detail}!`);
        return deployed;
    }

    // --- Visibilità individuale (PRIMA dello schieramento E live in mappa!) ---
    function toggleMemberVisibility(groupId, memberId) {
        const grp = findGroup(groupId);
        if (!grp) return null;
        const m = (grp.members || []).find(x => x && x.id === memberId);
        if (!m) return null;

        const liveTok = getLiveToken(memberId);
        if (liveTok) {
            liveTok.visible = (liveTok.visible === false);
            m.deployVisible = (liveTok.visible !== false);
            const eng = getEng();
            markDirty();
            if (eng && typeof eng.renderAll === 'function') eng.renderAll();
            if (typeof syncState === 'function') syncState(true, false);
            if (eng && eng.selectedTokenId === liveTok.id && typeof window.updateSelectedTokenControls === 'function') {
                window.updateSelectedTokenControls(liveTok);
            }
            syncExternalUI();
            return liveTok.visible;
        } else if (m.tokenData) {
            m.deployVisible = (m.deployVisible === false);
            m.tokenData.visible = m.deployVisible;
            markDirty();
            syncExternalUI();
            return m.deployVisible;
        }
        return null;
    }

    // --- Imposta Visibile/Invisibile per TUTTI i componenti parcheggiati di un gruppo (1 clic) ---
    function setGroupParkedVisibility(groupId, visibleBool) {
        const grp = findGroup(groupId);
        if (!grp) return 0;
        let changed = 0;
        (grp.members || []).forEach(m => {
            if (!m || !m.tokenData || getLiveToken(m.id)) return;
            m.deployVisible = !!visibleBool;
            m.tokenData.visible = !!visibleBool;
            changed++;
        });
        if (changed > 0) {
            markDirty();
            syncExternalUI();
        }
        return changed;
    }

    // --- Rimuovi (sgancia) un componente dal gruppo ---
    function detachMember(groupId, memberId) {
        const grp = findGroup(groupId);
        if (!grp) return false;
        const idx = (grp.members || []).findIndex(x => x && x.id === memberId);
        if (idx < 0) return false;
        const [m] = grp.members.splice(idx, 1);
        // Se era parcheggiato, spostalo al sicuro in mapSecretTokens (non si perde!)
        if (m && m.tokenData && !getLiveToken(m.id) && window.dmSecretArea && typeof window.dmSecretArea.getMapTokens === 'function') {
            const copy = serializeToken(m.tokenData);
            if (copy) {
                const mapList = window.dmSecretArea.getMapTokens();
                const ex = mapList.findIndex(t => t && t.id === copy.id);
                if (ex >= 0) mapList[ex] = copy;
                else mapList.push(copy);
            }
        }
        clearGhostPreview();
        markDirty();
        syncExternalUI();
        return true;
    }

    // --- Pulizia iniziative stashed ---
    function clearStashedInitiatives(activeCombatSessionId) {
        let changed = false;
        groups.forEach(g => {
            (g.members || []).forEach(m => {
                if (m && m.tokenData && m.tokenData._stashedInit) {
                    if (!activeCombatSessionId || m.tokenData._stashedInit.combatSessionId !== activeCombatSessionId) {
                        delete m.tokenData._stashedInit;
                        changed = true;
                    }
                }
            });
        });
        if (changed) {
            markDirty();
            syncExternalUI();
        }
        return changed;
    }

    // --- Persistenza per singola Mappa ---
    function serializeForMap() {
        pruneDeadMembers();
        return groups.map(g => ({
            id: g.id,
            name: g.name,
            color: g.color || '#ab47bc',
            expanded: g.expanded !== false,
            members: (g.members || []).map(m => {
                const live = getLiveToken(m.id);
                if (live) {
                    return {
                        id: m.id,
                        name: live.name || m.name || 'Token',
                        src: live.src || m.src || '',
                        savedX: Number(live.x) || 0,
                        savedY: Number(live.y) || 0,
                        savedWidth: Number(live.width) || m.savedWidth || 50,
                        savedHeight: Number(live.height) || m.savedHeight || 50,
                        deployVisible: live.visible !== false,
                        tokenData: null
                    };
                }
                return {
                    id: m.id,
                    name: m.name || (m.tokenData && m.tokenData.name) || 'Token',
                    src: m.src || (m.tokenData && m.tokenData.src) || '',
                    savedX: Number(m.savedX) || 0,
                    savedY: Number(m.savedY) || 0,
                    savedWidth: Number(m.savedWidth) || 50,
                    savedHeight: Number(m.savedHeight) || 50,
                    deployVisible: m.deployVisible !== false,
                    tokenData: m.tokenData ? serializeToken(m.tokenData) : null
                };
            }).filter(m => m.tokenData || getLiveToken(m.id))
        }));
    }

    function loadFromMap(savedGroups) {
        clearGhostPreview();
        const eng = getEng();
        const combatActive = !!(eng && eng.initiative && eng.initiative.active);
        if (!Array.isArray(savedGroups)) {
            groups = [];
        } else {
            groups = savedGroups.filter(Boolean).map(g => ({
                id: g.id || genId('enc'),
                name: String(g.name || 'Incontro'),
                color: g.color || '#ab47bc',
                expanded: g.expanded !== false,
                members: Array.isArray(g.members) ? g.members.filter(Boolean).map(m => {
                    const td = m.tokenData ? serializeToken(m.tokenData) : null;
                    if (td && !combatActive && td._stashedInit) delete td._stashedInit;
                    return {
                        id: m.id,
                        name: m.name || (td && td.name) || 'Token',
                        src: m.src || (td && td.src) || '',
                        savedX: Number(m.savedX) || 0,
                        savedY: Number(m.savedY) || 0,
                        savedWidth: Number(m.savedWidth) || 50,
                        savedHeight: Number(m.savedHeight) || 50,
                        deployVisible: m.deployVisible !== false,
                        tokenData: td
                    };
                }) : []
            }));
        }
        pruneDeadMembers();
        syncExternalUI();
    }

    function resetForMap() {
        clearGhostPreview();
        groups = [];
        syncExternalUI();
    }

    // --- Sincronizzazione menu #stash-secret-scope (sidebar sinistra) ---
    function syncStashScopeSelect() {
        const sel = document.getElementById('stash-secret-scope');
        if (!sel) return;
        const prevVal = sel.value;
        let optgroup = sel.querySelector('optgroup[data-enc-groups="1"]');
        if (!optgroup) {
            optgroup = document.createElement('optgroup');
            optgroup.setAttribute('data-enc-groups', '1');
            sel.appendChild(optgroup);
        }
        optgroup.label = tr('⚔️ Gruppi d\'Incontro (Mappa)');
        optgroup.innerHTML = '';

        groups.forEach(g => {
            const opt = document.createElement('option');
            opt.value = 'enc:' + g.id;
            opt.textContent = '⚔️ ' + g.name;
            optgroup.appendChild(opt);
        });
        const newOpt = document.createElement('option');
        newOpt.value = 'enc:__new__';
        newOpt.textContent = tr('➕ Nuovo Gruppo…');
        optgroup.appendChild(newOpt);

        // Ripristina selezione se ancora valida
        if (prevVal && Array.from(sel.options).some(o => o.value === prevVal)) {
            sel.value = prevVal;
        }
    }

    function syncExternalUI() {
        syncStashScopeSelect();
        const cntEl = document.getElementById('secret-tab-encounters-count');
        if (cntEl) cntEl.textContent = `(${groups.length})`;
        if (window.dmSecretArea && typeof window.dmSecretArea.render === 'function') {
            window.dmSecretArea.render();
        }
    }

    // --- Drop da mappa direttamente sopra un Gruppo d'Incontro ---
    function getGroupIdAtClientPoint(clientX, clientY) {
        const els = document.querySelectorAll('#secret-area-grid [data-enc-group-id]');
        for (let i = 0; i < els.length; i++) {
            const r = els[i].getBoundingClientRect();
            if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
                return els[i].getAttribute('data-enc-group-id');
            }
        }
        // Se il tab Incontri è attivo ed esiste almeno un gruppo, fallback sul primo gruppo espanso (o il primo)
        const firstExp = groups.find(g => g.expanded !== false) || groups[0];
        return firstExp ? firstExp.id : null;
    }

    // --- Rendering completo del tab ⚔️ Incontri dentro #secret-area-grid ---
    function renderIntoContainer(container) {
        if (!container) return;
        pruneDeadMembers();
        syncStashScopeSelect();
        container.innerHTML = '';

        const wrap = document.createElement('div');
        wrap.style.cssText = 'grid-column: 1 / -1; display: flex; flex-direction: column; gap: 8px; width: 100%; box-sizing: border-box;';

        // 1. Barra creazione nuovo gruppo compatta (salvata sulla mappa)
        const createBar = document.createElement('div');
        createBar.style.cssText = 'display: flex; gap: 4px; align-items: center; background: #14111d; border: 1px solid #3c2654; border-radius: 6px; padding: 5px 6px;';

        const nameInp = document.createElement('input');
        nameInp.type = 'text';
        nameInp.id = 'enc-new-group-name';
        nameInp.placeholder = tr('Nuovo gruppo (es. Imboscata)...');
        nameInp.style.cssText = 'flex: 1; min-width: 0; margin: 0; padding: 4px 6px; height: 24px; background: #0e0c14; color: #f3e5f5; border: 1px solid #4a2d6b; border-radius: 4px; font-size: 11px; box-sizing: border-box;';

        const colorSel = document.createElement('select');
        colorSel.id = 'enc-new-group-color';
        colorSel.title = tr('Colore etichetta gruppo');
        colorSel.style.cssText = 'width: 34px; margin: 0; padding: 2px; height: 24px; background: #0e0c14; color: #fff; border: 1px solid #4a2d6b; border-radius: 4px; font-size: 11px; cursor: pointer; box-sizing: border-box;';
        const dots = ['🟣', '🔴', '🟠', '🟢', '🔵'];
        GROUP_COLORS.forEach((c, i) => {
            const opt = document.createElement('option');
            opt.value = c.hex;
            opt.textContent = dots[i] || '●';
            colorSel.appendChild(opt);
        });

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.id = 'btn-enc-create-group';
        addBtn.textContent = '+ ' + tr('Crea');
        addBtn.title = tr('Crea un Gruppo d\'Incontro su questa mappa (se hai token selezionati, li ripone subito dentro con la loro posizione)');
        addBtn.style.cssText = 'padding: 0 8px; height: 24px; font-size: 11px; font-weight: bold; background: #6a1b9a; color: #fff; border: 1px solid #ce93d8; border-radius: 4px; cursor: pointer; white-space: nowrap; flex-shrink: 0;';

        const doCreate = () => {
            const grp = createGroup(nameInp.value, colorSel.value);
            nameInp.value = '';
            // Se ci sono token selezionati sulla mappa (non PG), riponili subito dentro!
            const targets = (typeof getSelectedTargetTokens === 'function') ? getSelectedTargetTokens() : [];
            const nonPcs = (targets || []).filter(t => t && !isPcToken(t));
            if (nonPcs.length > 0) {
                addTokensToGroup(grp.id, nonPcs, { hideNow: true });
            } else {
                toast(`⚔️ ${tr('Gruppo creato')}: "${grp.name}"`);
            }
        };
        addBtn.addEventListener('click', doCreate);
        nameInp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); doCreate(); }
        });

        createBar.appendChild(nameInp);
        createBar.appendChild(colorSel);
        createBar.appendChild(addBtn);
        wrap.appendChild(createBar);

        // 2. Stato vuoto
        if (groups.length === 0) {
            const empty = document.createElement('div');
            empty.style.cssText = 'text-align: center; color: #8c7a9e; font-size: 11px; line-height: 1.45; padding: 20px 10px; font-style: italic;';
            empty.textContent = tr('Nessun Gruppo d\'Incontro su questa mappa. Seleziona uno o più mostri/PNG e premi "+ Crea" oppure scegli "Nuovo Gruppo" dal menu a sinistra: la loro posizione verrà memorizzata.');
            wrap.appendChild(empty);
            container.appendChild(wrap);
            return;
        }

        const eng = getEng();
        const activeCombatSid = (eng && eng.initiative && eng.initiative.active && eng.initiative._combatSessionId)
            ? eng.initiative._combatSessionId : null;

        // 3. Schede fisarmonica per ogni gruppo
        groups.forEach(grp => {
            const members = Array.isArray(grp.members) ? grp.members : [];
            const liveMembers = members.filter(m => m && !!getLiveToken(m.id));
            const parkedMembers = members.filter(m => m && m.tokenData && !getLiveToken(m.id));
            const liveCount = liveMembers.length;
            const parkedCount = parkedMembers.length;

            const card = document.createElement('div');
            card.dataset.encGroupId = grp.id;
            card.style.cssText = `background: #1b1726; border: 1px solid #3f2b59; border-left: 4px solid ${grp.color || '#ab47bc'}; border-radius: 6px; overflow: hidden; box-sizing: border-box;`;

            // Header gruppo
            const head = document.createElement('div');
            head.style.cssText = 'padding: 6px 7px; background: rgba(255,255,255,0.03); display: flex; flex-direction: column; gap: 5px;';

            const row1 = document.createElement('div');
            row1.style.cssText = 'display: flex; align-items: center; justify-content: space-between; gap: 5px; cursor: pointer; user-select: none;';
            row1.addEventListener('click', () => {
                grp.expanded = (grp.expanded === false);
                renderIntoContainer(container);
            });

            const titleLeft = document.createElement('div');
            titleLeft.style.cssText = 'display: flex; align-items: center; gap: 5px; min-width: 0; flex: 1; font-size: 11.5px; font-weight: bold; color: #f3e5f5;';
            titleLeft.innerHTML = `<span style="font-size:10px; color:#ce93d8;">${grp.expanded === false ? '▸' : '▾'}</span><span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">⚔️ ${escapeHtmlSimple(grp.name)}</span>`;

            const pill = document.createElement('span');
            let pillBg = 'rgba(171,71,188,0.25)', pillBorder = '#8e24aa', pillCol = '#e1bee7', pillTxt = `${parkedCount} ${tr('nascosti')}`;
            if (members.length === 0) {
                pillTxt = tr('Vuoto');
            } else if (parkedCount === 0) {
                pillBg = 'rgba(46,125,50,0.32)'; pillBorder = '#43a047'; pillCol = '#a5d6a7';
                pillTxt = `${liveCount} ${tr('in mappa')}`;
            } else if (liveCount > 0) {
                pillBg = 'rgba(245,158,11,0.25)'; pillBorder = '#f59e0b'; pillCol = '#fde68a';
                pillTxt = `${liveCount}/${members.length} ${tr('in mappa')}`;
            }
            pill.textContent = pillTxt;
            pill.style.cssText = `font-size: 9.5px; font-weight: bold; padding: 1px 6px; border-radius: 10px; background: ${pillBg}; border: 1px solid ${pillBorder}; color: ${pillCol}; white-space: nowrap; flex-shrink: 0;`;

            row1.appendChild(titleLeft);
            row1.appendChild(pill);
            head.appendChild(row1);

            // Riga azioni gruppo
            const actRow = document.createElement('div');
            actRow.style.cssText = 'display: flex; gap: 3px; flex-wrap: nowrap; align-items: center;';

            const mkBtn = (txt, bg, col, title, onClick, optsBtn) => {
                const o = optsBtn || {};
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = txt;
                b.title = title;
                if (o.disabled) b.disabled = true;
                if (o.attr) Object.keys(o.attr).forEach(k => b.setAttribute(k, o.attr[k]));
                b.style.cssText = `flex: ${o.flex || '0'}; display: inline-flex; align-items: center; justify-content: center; gap: 2px; padding: 2px 5px; height: 22px; font-size: 10px; font-weight: bold; background: ${bg}; color: ${col}; border: 1px solid rgba(255,255,255,0.16); border-radius: 4px; cursor: ${o.disabled ? 'not-allowed' : 'pointer'}; opacity: ${o.disabled ? '0.4' : '1'}; white-space: nowrap; line-height: 1;`;
                b.addEventListener('click', (ev) => { ev.stopPropagation(); if (!b.disabled) onClick(ev); });
                return b;
            };

            const btnShowAll = mkBtn(
                `⚔️ ${tr('Mostra')} (${parkedCount})`,
                '#1b5e20', '#e8f5e9',
                tr('Schiera tutti i token nascosti del gruppo nelle loro posizioni salvate (rispettando Visibile/Invisibile di ogni singolo componente)'),
                () => deployGroup(grp.id),
                { flex: '1', disabled: parkedCount === 0, attr: { 'data-enc-action': 'deploy-group', 'data-enc-group': grp.id } }
            );
            const btnHideAll = mkBtn(
                `🙈 (${liveCount})`,
                '#4a148c', '#f3e5f5',
                tr('Nasconde tutti i token del gruppo presenti in mappa, salvando la posizione attuale'),
                () => hideGroup(grp.id),
                { flex: '0.75', disabled: liveCount === 0, attr: { 'data-enc-action': 'hide-group', 'data-enc-group': grp.id } }
            );

            // Impostazione rapida Visibilità per tutti i nascosti del gruppo (poi personalizzabile per singolo token!)
            const allParkedInvis = parkedCount > 0 && parkedMembers.every(m => m.deployVisible === false);
            const btnBulkVis = mkBtn(
                allParkedInvis ? '👻' : '👁️',
                allParkedInvis ? '#4a320d' : '#163b47',
                allParkedInvis ? '#fde68a' : '#bae6fd',
                allParkedInvis
                    ? tr('Tutti i nascosti sono impostati su Invisibile (Solo DM) — clicca per impostare tutti su Visibile')
                    : tr('Imposta tutti i componenti nascosti di questo gruppo su Invisibile (Solo DM) prima dello schieramento'),
                () => setGroupParkedVisibility(grp.id, allParkedInvis),
                { disabled: parkedCount === 0, attr: { 'data-enc-action': 'bulk-vis', 'data-enc-group': grp.id } }
            );

            // Anteprima fantasmi Solo-DM al passaggio del mouse
            const btnGhost = mkBtn(
                '📍',
                '#1a2c47', '#90caf9',
                tr('Passa il mouse per vedere sulla mappa i fantasmi nelle posizioni salvate (Solo DM)'),
                () => {
                    // Su touch/clic mostra anteprima per 2.5s
                    const items = parkedMembers.map(m => ({
                        id: m.id, name: m.name, x: m.savedX, y: m.savedY, w: m.savedWidth, h: m.savedHeight,
                        deployVisible: m.deployVisible !== false, color: grp.color
                    }));
                    setGhostPreview(items);
                    clearTimeout(window._encGhostTimer);
                    window._encGhostTimer = setTimeout(() => clearGhostPreview(), 2500);
                },
                { disabled: parkedCount === 0, attr: { 'data-enc-action': 'ghost-group', 'data-enc-group': grp.id } }
            );
            btnGhost.addEventListener('mouseenter', () => {
                if (parkedCount === 0) return;
                setGhostPreview(parkedMembers.map(m => ({
                    id: m.id, name: m.name, x: m.savedX, y: m.savedY, w: m.savedWidth, h: m.savedHeight,
                    deployVisible: m.deployVisible !== false, color: grp.color
                })));
            });
            btnGhost.addEventListener('mouseleave', () => clearGhostPreview());

            const btnRename = mkBtn('✏️', '#262b38', '#cbd5e1', tr('Rinomina gruppo'), () => renameGroup(grp.id));
            const btnDel = mkBtn('✕', '#4a1c1c', '#ef9a9a', tr('Elimina gruppo'), () => deleteGroup(grp.id));

            actRow.appendChild(btnShowAll);
            actRow.appendChild(btnHideAll);
            actRow.appendChild(btnBulkVis);
            actRow.appendChild(btnGhost);
            actRow.appendChild(btnRename);
            actRow.appendChild(btnDel);
            head.appendChild(actRow);
            card.appendChild(head);

            // Lista componenti espandibile
            if (grp.expanded !== false) {
                const memList = document.createElement('div');
                memList.style.cssText = 'border-top: 1px solid #2e2440; padding: 5px; display: flex; flex-direction: column; gap: 4px; background: #14101d;';

                if (members.length === 0) {
                    const emptyM = document.createElement('div');
                    emptyM.style.cssText = 'font-size: 10px; color: #8c7a9e; text-align: center; padding: 6px 4px; font-style: italic;';
                    emptyM.textContent = tr('Trascina qui un token dalla mappa o selezionalo a sinistra.');
                    memList.appendChild(emptyM);
                } else {
                    members.forEach(m => {
                        const liveTok = getLiveToken(m.id);
                        const isLive = !!liveTok;
                        const isVis = isLive ? (liveTok.visible !== false) : (m.deployVisible !== false);
                        const curX = isLive ? (Number(liveTok.x) || 0) : m.savedX;
                        const curY = isLive ? (Number(liveTok.y) || 0) : m.savedY;
                        const dispName = (liveTok && liveTok.name) || m.name || 'Token';
                        const dispSrc = (liveTok && liveTok.src) || m.src || '';

                        const row = document.createElement('div');
                        row.dataset.encMemberId = m.id;
                        row.style.cssText = 'display: flex; align-items: center; justify-content: space-between; gap: 5px; background: #1e192b; border: 1px solid #352b4a; border-radius: 5px; padding: 4px 5px; box-sizing: border-box;';

                        if (!isLive) {
                            row.draggable = true;
                            row.style.cursor = 'grab';
                            row.addEventListener('dragstart', (ev) => {
                                draggingEncounterRef = { groupId: grp.id, memberId: m.id };
                                try {
                                    ev.dataTransfer.setData('text/plain', JSON.stringify({ encounterGroupId: grp.id, memberId: m.id }));
                                    ev.dataTransfer.effectAllowed = 'move';
                                } catch (e) {}
                                row.style.opacity = '0.55';
                            });
                            row.addEventListener('dragend', () => {
                                row.style.opacity = '1';
                                setTimeout(() => { draggingEncounterRef = null; }, 50);
                            });
                            row.addEventListener('mouseenter', () => {
                                setGhostPreview([{
                                    id: m.id, name: dispName, x: m.savedX, y: m.savedY,
                                    w: m.savedWidth, h: m.savedHeight,
                                    deployVisible: m.deployVisible !== false, color: grp.color
                                }]);
                            });
                            row.addEventListener('mouseleave', () => clearGhostPreview());
                        }

                        // Left: avatar + nome + stato/coordinate
                        const left = document.createElement('div');
                        left.style.cssText = 'display: flex; align-items: center; gap: 5px; min-width: 0; flex: 1;';

                        const img = document.createElement('img');
                        img.src = dispSrc;
                        img.alt = dispName;
                        img.draggable = false;
                        img.style.cssText = `width: 26px; height: 26px; border-radius: 50%; object-fit: cover; background: #111; flex-shrink: 0; border: 2px solid ${isLive ? (isVis ? '#4caf50' : '#fbbf24') : (isVis ? '#ce93d8' : '#f59e0b')}; opacity: ${isVis ? '1' : '0.68'};`;
                        left.appendChild(img);

                        const info = document.createElement('div');
                        info.style.cssText = 'min-width: 0; flex: 1;';

                        const nm = document.createElement('div');
                        nm.textContent = dispName;
                        nm.title = dispName;
                        nm.style.cssText = 'font-size: 11px; font-weight: bold; color: #f1f5f9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;';

                        const meta = document.createElement('div');
                        const statusTxt = isLive
                            ? (isVis ? `🟢 ${tr('In mappa')}` : `👻 ${tr('In mappa (Inv.)')}`)
                            : `🟣 ${tr('Nascosto')}`;
                        let extraInit = '';
                        if (!isLive && activeCombatSid && m.tokenData && m.tokenData._stashedInit && m.tokenData._stashedInit.combatSessionId === activeCombatSid) {
                            const iv = m.tokenData._stashedInit.participant ? m.tokenData._stashedInit.participant.init : '';
                            extraInit = ` · ⚔️${iv !== '' && iv !== undefined ? iv : 'Init'}`;
                        }
                        meta.textContent = `${statusTxt} · 📍${getGridCoordsLabel(curX, curY)}${extraInit}`;
                        meta.style.cssText = 'font-size: 9.5px; color: #b0a3c4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;';

                        info.appendChild(nm);
                        info.appendChild(meta);
                        left.appendChild(info);

                        // Right: Toggle Visibile/Invisibile INDIVIDUALE + Mostra/Nascondi singolo + Sgancia
                        const btns = document.createElement('div');
                        btns.style.cssText = 'display: flex; gap: 3px; flex-shrink: 0; align-items: center;';

                        const visBtn = mkBtn(
                            isVis ? '👁️' : '👻',
                            isVis ? '#163b47' : '#4a320d',
                            isVis ? '#bae6fd' : '#fde68a',
                            isLive
                                ? (isVis ? tr('Visibile in mappa — clicca per rendere Invisibile ai giocatori') : tr('Invisibile in mappa (Solo DM) — clicca per rivelare ai giocatori'))
                                : (isVis ? tr('Pronto Visibile — clicca per schierarlo Invisibile (Solo DM)') : tr('Pronto Invisibile (Solo DM) — clicca per schierarlo Visibile')),
                            () => toggleMemberVisibility(grp.id, m.id),
                            { attr: { 'data-enc-member-vis': m.id } }
                        );

                        const togglePosBtn = isLive
                            ? mkBtn('🙈', '#4a148c', '#f3e5f5', tr('Nascondi questo singolo token salvando la posizione corrente'), () => hideMember(grp.id, m.id), { attr: { 'data-enc-member-hide': m.id } })
                            : mkBtn('▶', '#1b5e20', '#e8f5e9', tr('Schiera questo singolo token nella sua posizione salvata'), () => deployMember(grp.id, m.id), { attr: { 'data-enc-member-deploy': m.id } });

                        const detachBtn = mkBtn('✕', '#3a1d24', '#fca5a5', tr('Rimuovi dal gruppo (se nascosto va in Questa Mappa)'), () => detachMember(grp.id, m.id), { attr: { 'data-enc-member-detach': m.id } });

                        btns.appendChild(visBtn);
                        btns.appendChild(togglePosBtn);
                        btns.appendChild(detachBtn);

                        row.appendChild(left);
                        row.appendChild(btns);
                        memList.appendChild(row);
                    });
                }
                card.appendChild(memList);
            }

            wrap.appendChild(card);
        });

        container.appendChild(wrap);
    }

    // --- Drop da un membro parcheggiato del Gruppo -> sulla Mappa (spostamento manuale) ---
    function bindCanvasDrop() {
        const viewportEl = document.getElementById('main-canvas-container') || document.body;
        if (!viewportEl || viewportEl._encDropBound) return;
        viewportEl._encDropBound = true;

        viewportEl.addEventListener('dragover', (e) => {
            if (!draggingEncounterRef) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        });
        viewportEl.addEventListener('drop', (e) => {
            let ref = draggingEncounterRef;
            if (!ref && e.dataTransfer) {
                try {
                    const parsed = JSON.parse(e.dataTransfer.getData('text/plain') || '');
                    if (parsed && parsed.encounterGroupId && parsed.memberId) {
                        ref = { groupId: parsed.encounterGroupId, memberId: parsed.memberId };
                    }
                } catch (err) {}
            }
            if (!ref || !ref.groupId || !ref.memberId) return;
            if (typeof isPointOverSecretArea === 'function' && isPointOverSecretArea(e.clientX, e.clientY)) {
                draggingEncounterRef = null;
                return;
            }
            e.preventDefault();
            const eng = getEng();
            let wx = null, wy = null;
            if (eng && eng.layers && eng.layers.ui && typeof eng.screenToWorld === 'function') {
                const rect = eng.layers.ui.getBoundingClientRect();
                const pt = eng.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
                wx = pt.x;
                wy = pt.y;
            }
            deployMember(ref.groupId, ref.memberId, wx, wy);
            draggingEncounterRef = null;
        });
    }

    // --- Helper escape HTML ---
    function escapeHtmlSimple(s) {
        return String(s || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    }

    // --- API Pubblica (Solo DM) ---
    window.vttEncounterGroups = {
        getGroups: () => groups,
        getTotalParkedCount,
        createGroup,
        renameGroup,
        deleteGroup,
        addTokensToGroup,
        hideMember,
        hideGroup,
        deployMember,
        deployGroup,
        toggleMemberVisibility,
        setGroupParkedVisibility,
        detachMember,
        clearStashedInitiatives,
        serializeForMap,
        loadFromMap,
        resetForMap,
        renderIntoContainer,
        syncStashScopeSelect,
        getGroupIdAtClientPoint,
        setGhostPreview,
        clearGhostPreview,
        installGhostHook,
        _getGhostPreviewCount: () => ghostPreviewMembers.length
    };

    function autoInit() {
        const eng = getEng();
        if (eng) installGhostHook(eng);
        bindCanvasDrop();
        syncStashScopeSelect();
    }

    autoInit();
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', autoInit);
    } else {
        setTimeout(autoInit, 0);
    }
})();
