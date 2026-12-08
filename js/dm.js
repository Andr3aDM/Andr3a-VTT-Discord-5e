function escapeHTML(str) {
    if (!str) return "";
    return String(str).replace(/[&<>'"]/g, tag => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        "'": '&#39;',
        '"': '&quot;'
    }[tag]));
}
const engine = new VTTEngine('main-canvas-container', true);
window.engine = engine;

// Modalità Offline di base
network.startOffline();

function setCampaignControlsLocked(locked) {
    const campSelect = document.getElementById('campaign-select');
    const btnNew = document.getElementById('btn-new-campaign');
    const btnDel = document.getElementById('btn-delete-campaign');
    const btnExp = document.getElementById('btn-export-campaign');
    const campBadge = document.getElementById('campaign-lock-badge');
    
    if (campSelect) campSelect.disabled = locked;
    if (btnNew) btnNew.disabled = locked;
    if (btnDel) btnDel.disabled = locked;
    if (btnExp) btnExp.disabled = locked;
    
    if (campBadge) {
        campBadge.style.display = locked ? 'inline-block' : 'none';
    }
}
window.setCampaignControlsLocked = setCampaignControlsLocked;

function updateHostOnlineButtonState() {
    const btn = document.getElementById('btn-host-online');
    const campSelect = document.getElementById('campaign-select');
    if (typeof refreshCampaignRoomCodeField === 'function') refreshCampaignRoomCodeField().catch(e => console.error(e));
    if (!btn) return;
    if (network && network.mode === 'host') {
        btn.style.display = 'none';
        return;
    }
    const hasCamp = !!(campSelect && campSelect.value);
    btn.style.display = 'block';
    if (!hasCamp) {
        btn.disabled = true;
        btn.style.opacity = '0.5';
        btn.style.cursor = 'not-allowed';
        btn.title = typeof window.t === 'function' ? window.t('Seleziona prima una Campagna per avviare la sessione online') : 'Seleziona prima una Campagna per avviare la sessione online';
    } else {
        btn.disabled = false;
        btn.style.opacity = '1';
        btn.style.cursor = 'pointer';
        btn.title = typeof window.t === 'function' ? window.t('Avvia Stanza Online per questa campagna') : 'Avvia Stanza Online per questa campagna';
    }
}
window.updateHostOnlineButtonState = updateHostOnlineButtonState;

function trDm(s) { return typeof window.t === 'function' ? window.t(s) : s; }

// ---- Codice Campagna fisso: scelto dal Master, salvato nella campagna, usato da "Avvia Stanza" ----
let roomCodeFieldCampaignId = null; // campagna di cui il campo mostra il codice
let lastSavedRoomCode = '';
function getActiveCampaignIdSafe() {
    try { return currentCampaignId || ''; } catch (e) { return ''; } // currentCampaignId è dichiarata più in basso
}

async function generateUniqueRoomCode(excludeCampaignId) {
    let others = [];
    try { others = (await vttDB.getCampaigns()) || []; } catch (e) {}
    const used = new Set(others.filter(c => c && c.id !== excludeCampaignId && c.roomCode).map(c => vttRoomCode.key(c.roomCode)));
    let code = NetworkManager.generateRoomCode();
    for (let i = 0; i < 20 && used.has(vttRoomCode.key(code)); i++) code = NetworkManager.generateRoomCode();
    return code;
}

// Codice salvato della campagna (creato alla prima volta). null se la campagna non è nell'archivio.
async function getOrCreateCampaignRoomCode(campaignId) {
    if (!campaignId) return null;
    let camp = null;
    try { camp = await vttDB.getCampaign(campaignId); } catch (e) {}
    if (!camp) return null;
    if (camp.roomCode && vttRoomCode.isValid(camp.roomCode)) return vttRoomCode.display(camp.roomCode);
    const code = await generateUniqueRoomCode(campaignId);
    try { await vttDB.updateCampaignRoomCode(campaignId, code); } catch (e) { console.error(e); }
    return code;
}

function applyRoomCodeFieldLock() {
    const inp = document.getElementById('campaign-room-code');
    const btn = document.getElementById('btn-room-code-random');
    const locked = !getActiveCampaignIdSafe() || (network && network.mode === 'host');
    if (inp) { inp.disabled = locked; inp.style.opacity = locked ? '0.65' : '1'; }
    if (btn) { btn.disabled = locked; btn.style.opacity = locked ? '0.5' : '1'; btn.style.cursor = locked ? 'not-allowed' : 'pointer'; }
}

async function refreshCampaignRoomCodeField(force = false) {
    const inp = document.getElementById('campaign-room-code');
    if (!inp) return;
    const campId = getActiveCampaignIdSafe();
    if (!force && campId === roomCodeFieldCampaignId) { applyRoomCodeFieldLock(); return; }
    roomCodeFieldCampaignId = campId;
    if (!campId) { inp.value = ''; lastSavedRoomCode = ''; applyRoomCodeFieldLock(); return; }
    const code = await getOrCreateCampaignRoomCode(campId);
    if (roomCodeFieldCampaignId !== campId) return; // nel frattempo è cambiata campagna
    lastSavedRoomCode = code || '';
    inp.value = lastSavedRoomCode;
    applyRoomCodeFieldLock();
}

async function saveCampaignRoomCodeFromInput(silent = false) {
    const inp = document.getElementById('campaign-room-code');
    const campId = getActiveCampaignIdSafe();
    if (!inp || !campId || roomCodeFieldCampaignId !== campId || (network && network.mode === 'host')) return lastSavedRoomCode;
    const disp = vttRoomCode.display(inp.value);
    if (disp === lastSavedRoomCode) { inp.value = lastSavedRoomCode; return lastSavedRoomCode; }
    if (!vttRoomCode.isValid(disp)) {
        if (!silent) showToast(trDm('⚠️ Il Codice Campagna deve avere da 6 a 24 lettere o cifre.'));
        inp.value = lastSavedRoomCode;
        return lastSavedRoomCode;
    }
    let others = [];
    try { others = (await vttDB.getCampaigns()) || []; } catch (e) {}
    if (others.some(c => c && c.id !== campId && c.roomCode && vttRoomCode.key(c.roomCode) === vttRoomCode.key(disp))) {
        if (!silent) showToast(trDm('⚠️ Questo codice è già usato da un\'altra tua campagna.'));
        inp.value = lastSavedRoomCode;
        return lastSavedRoomCode;
    }
    try { await vttDB.updateCampaignRoomCode(campId, disp); } catch (e) { console.error(e); return lastSavedRoomCode; }
    if (getActiveCampaignIdSafe() !== campId) return disp;
    lastSavedRoomCode = disp;
    inp.value = disp;
    if (!silent) showToast(trDm('🔑 Codice Campagna salvato:') + ' ' + disp);
    return disp;
}

(function setupRoomCodeField() {
    const inp = document.getElementById('campaign-room-code');
    const btn = document.getElementById('btn-room-code-random');
    if (inp) {
        inp.addEventListener('change', () => { saveCampaignRoomCodeFromInput(false); });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
    }
    if (btn && inp) {
        btn.addEventListener('click', async () => {
            const campId = getActiveCampaignIdSafe();
            if (!campId || (network && network.mode === 'host')) return;
            inp.value = await generateUniqueRoomCode(campId);
            await saveCampaignRoomCodeFromInput(false);
        });
    }
})();

// Setup online host button
document.getElementById('btn-host-online').addEventListener('click', async () => {
    const campSelect = document.getElementById('campaign-select');
    if (!campSelect || !campSelect.value) {
        showToast(trDm('⚠️ Seleziona prima una Campagna per avviare la sessione online!'));
        return;
    }
    const btn = document.getElementById('btn-host-online');
    const btnClose = document.getElementById('btn-close-room');
    const status = document.getElementById('online-status');
    if (btn.dataset.starting === '1') return;
    btn.dataset.starting = '1';
    btn.disabled = true;
    btn.innerText = "Creazione Stanza...";

    // Codice fisso della campagna (con l'eventuale modifica appena scritta); se la campagna non è nell'archivio, casuale
    if (roomCodeFieldCampaignId === campSelect.value) await saveCampaignRoomCodeFromInput(true);
    const code = await getOrCreateCampaignRoomCode(campSelect.value);

    const campLabel = (campSelect.selectedOptions && campSelect.selectedOptions[0]) ? campSelect.selectedOptions[0].textContent : '';
    network.hostRoom(code || null, {
        label: campLabel,
        onStatus: (s) => {
            if (s && s.state === 'busy') {
                status.innerHTML = `<span style="color:#ffcc00;">⏳ ${escapeHTML(trDm('Codice ancora occupato dalla sessione precedente, nuovo tentativo…'))}</span>`;
            }
        }
    }).then(id => {
        btn.dataset.starting = '';
        btn.style.display = 'none';
        if (btnClose) btnClose.style.display = 'block';
        status.innerHTML = `<span style="color:#4caf50; font-weight:bold;">Online!</span><br>${escapeHTML(trDm('Codice Campagna:'))} <b id="host-room-code-badge" style="color:#ffcc00; font-size:16px; user-select: all; cursor: pointer; letter-spacing: 1px;" title="Seleziona o clicca per copiare">${escapeHTML(id)}</b>`;
        setCampaignControlsLocked(true);
        applyRoomCodeFieldLock();
        // Se il Master ricarica la pagina, la stanza riparte da sola con lo stesso codice
        try { sessionStorage.setItem('vtt_dm_room_active', campSelect.value); } catch (e) {}
    }).catch(err => {
        btn.dataset.starting = '';
        btn.disabled = false;
        btn.innerText = "Riprova";
        let msg = trDm('Errore di connessione.');
        if (err && err.vttBusy) msg = trDm('Codice già in uso da un\'altra stanza: cambia il Codice Campagna e riprova.');
        else if (err && err.vttInvalid) msg = trDm('⚠️ Il Codice Campagna deve avere da 6 a 24 lettere o cifre.');
        status.innerHTML = `<span style="color:#f44336;">${escapeHTML(msg)}</span>`;
        applyRoomCodeFieldLock();
        console.error(err);
    });
});

const btnCloseRoom = document.getElementById('btn-close-room');
if (btnCloseRoom) {
    btnCloseRoom.addEventListener('click', async () => {
        const confirmMsg = typeof window.t === 'function' ? window.t('Terminare la sessione online e disconnettere tutti i giocatori?') : 'Terminare la sessione online e disconnettere tutti i giocatori?';
        if (await vttConfirm(confirmMsg, { danger: true, okLabel: 'Conferma' })) {
            network.closeRoom();
            try { sessionStorage.removeItem('vtt_dm_room_active'); } catch (e) {}
            const btn = document.getElementById('btn-host-online');
            const status = document.getElementById('online-status');
            const playersDiv = document.getElementById('online-players');
            btnCloseRoom.style.display = 'none';
            if (btn) {
                btn.style.display = 'block';
                btn.disabled = false;
                btn.innerText = typeof window.t === 'function' ? window.t('Avvia Stanza') : 'Avvia Stanza';
            }
            if (status) status.innerHTML = typeof window.t === 'function' ? window.t('Stato: Stanza non avviata') : 'Stato: Stanza non avviata';
            if (playersDiv) playersDiv.innerText = typeof window.t === 'function' ? window.t('Nessun giocatore connesso.') : 'Nessun giocatore connesso.';
            setCampaignControlsLocked(false);
            updateHostOnlineButtonState();
            if (typeof showToast === 'function') {
                showToast(typeof window.t === 'function' ? window.t('🔴 Sessione online terminata.') : '🔴 Sessione online terminata.');
            }
        }
    });
}

window.VTT_VERSION = 'Beta 1.5';

function updateTokenControlsVisibility(show) {
    const controls = document.getElementById('selected-token-controls');
    const noTok = document.getElementById('no-token-selected-msg');
    if (controls) controls.style.display = show ? 'block' : 'none';
    if (noTok) noTok.style.display = show ? 'none' : 'block';
}

function getTokenOwners(token) {
    if (!token) return [];
    const list = [];
    const seen = new Set();
    const addName = (n) => {
        if (!n || typeof n !== 'string') return;
        const trimmed = n.trim();
        if (!trimmed) return;
        const low = trimmed.toLowerCase();
        if (!seen.has(low)) {
            seen.add(low);
            list.push(trimmed);
        }
    };
    if (Array.isArray(token.owners)) {
        token.owners.forEach(addName);
    } else if (token.owner && typeof token.owner === 'string') {
        addName(token.owner);
    }
    return list;
}

function setTokenOwners(token, ownersArray) {
    if (!token) return;
    const clean = [];
    const seen = new Set();
    (ownersArray || []).forEach(n => {
        if (!n || typeof n !== 'string') return;
        const t = n.trim();
        if (!t) return;
        const low = t.toLowerCase();
        if (!seen.has(low)) {
            seen.add(low);
            clean.push(t);
        }
    });
    token.owners = clean;
    token.owner = clean.length > 0 ? clean[0] : '';
}

function isTokenOwnedBy(token, playerName) {
    if (!token || !playerName) return false;
    const cleanP = String(playerName).trim().toLowerCase();
    if (!cleanP) return false;
    return getTokenOwners(token).some(o => o.toLowerCase() === cleanP);
}

function getSelectedTargetTokens() {
    if (engine.selectedTokens && engine.selectedTokens.size > 0) {
        const list = engine.tokens.filter(t => engine.selectedTokens.has(t.id));
        if (list.length > 0) return list;
    }
    if (engine.selectedTokenId) {
        const single = engine.tokens.find(t => t.id === engine.selectedTokenId);
        if (single) return [single];
    }
    return [];
}
window.getSelectedTargetTokens = getSelectedTargetTokens;
window.getTokenOwners = getTokenOwners;
window.setTokenOwners = setTokenOwners;
window.isTokenOwnedBy = isTokenOwnedBy;

// Token messi esplicitamente fuori dai PG: non sono "personaggi giocabili" anche se hanno una scheda
// (es. PG creato per errore e spostato tra i PNG, o alleato con scheda comandato da un giocatore tramite i proprietari).
const NON_PG_CATEGORIES = new Set(['png', 'vari', 'evocazioni']);
function isPlayableCharacterToken(ct) {
    if (!ct || ct.isEvocation || ct.statblock) return false;
    if (ct.category && NON_PG_CATEGORIES.has(ct.category)) return false;
    const hasPcSheet = !!(ct.hasPcSheet || (ct.pcSheet && (ct.pcSheet.name || ct.pcSheet.characterName || ct.pcSheet.attributes)));
    return hasPcSheet || ct.category === 'personaggi';
}
window.isPlayableCharacterToken = isPlayableCharacterToken;

network.onGetCharacters(() => {
    // Unisci i token della libreria campagna e i token attualmente presenti sulla mappa
    const candidateTokens = [];
    if (Array.isArray(currentCampaignTokens)) {
        candidateTokens.push(...currentCampaignTokens);
    }
    if (typeof engine !== 'undefined' && Array.isArray(engine.tokens)) {
        candidateTokens.push(...engine.tokens);
    }
    if (candidateTokens.length === 0) return [];

    const activeNames = new Set(
        Object.values(network.connections || {})
            .map(c => (c && c.name ? c.name.trim().toLowerCase() : ''))
            .filter(Boolean)
    );

    // Filtra SOLO i veri personaggi (PG):
    // Non devono avere statblock da mostro, non devono essere evocazioni,
    // e devono avere una scheda PG (pcSheet/hasPcSheet) oppure essere categoria 'personaggi'.
    // Stesso token (id o immagine) messo tra PNG/Vari in una delle sue copie (libreria campagna o mappa): non è un PG
    const blockedKeys = new Set();
    candidateTokens.forEach(ct => {
        if (ct && ct.category && NON_PG_CATEGORIES.has(ct.category)) {
            if (ct.id) blockedKeys.add('id:' + ct.id);
            if (ct.src) blockedKeys.add('src:' + ct.src);
        }
    });
    const campaignPgs = candidateTokens.filter(ct => {
        if (!ct) return false;
        // Se ha un campaignId diverso da quello attivo, scarta
        if (ct.campaignId && currentCampaignId && ct.campaignId !== currentCampaignId) return false;
        if (!isPlayableCharacterToken(ct)) return false;
        if ((ct.id && blockedKeys.has('id:' + ct.id)) || (ct.src && blockedKeys.has('src:' + ct.src))) return false;
        return true;
    });

    const result = [];
    const seen = new Set();
    campaignPgs.forEach(cpg => {
        const cName = (cpg.name || '').trim();
        if (!cName) return;
        const low = cName.toLowerCase();
        if (seen.has(low)) return;
        seen.add(low);
        result.push({
            id: cpg.id,
            name: cName,
            src: cpg.src || '',
            isTaken: activeNames.has(low)
        });
    });
    return result;
});

// --- REGISTRO DIAGNOSTICO DEI GIOCATORI (js/diagnostica.js sul Giocatore) ---
// Spento per impostazione. Acceso dal Master: i giocatori tengono gli ultimi 10 minuti di eventi;
// il pulsante 🩺 accanto a ogni giocatore scarica il suo registro come file.
let diagPlayersOn = false;
try { diagPlayersOn = localStorage.getItem('vtt_diag_players_on') === '1'; } catch (e) {}
const diagPending = new Map(); // reqId -> { pid, name, parts, total, timer }

function sendDiagStateTo(peerId) {
    if (network.mode !== 'host' || !peerId || peerId === 'local') return;
    network.send({ type: 'DIAG_SET', payload: { on: diagPlayersOn } }, peerId);
}

function setDiagPlayersOn(on) {
    diagPlayersOn = !!on;
    try { localStorage.setItem('vtt_diag_players_on', diagPlayersOn ? '1' : '0'); } catch (e) {}
    const chk = document.getElementById('chk-diag-players');
    if (chk) chk.checked = diagPlayersOn;
    if (network.mode === 'host') {
        for (const pid in network.connections) sendDiagStateTo(pid);
    }
    renderOnlinePlayersList();
    if (typeof showToast === 'function') {
        const msg = diagPlayersOn ? '🩺 Registro diagnostico acceso per i giocatori (ultimi 10 minuti).' : '🩺 Registro diagnostico spento.';
        showToast(typeof window.t === 'function' ? window.t(msg) : msg);
    }
}

function initDiagPlayersToggle() {
    const list = document.getElementById('online-players');
    if (!list || document.getElementById('diag-players-row')) return;
    const row = document.createElement('label');
    row.id = 'diag-players-row';
    row.title = 'Registra gli ultimi 10 minuti di eventi sui dispositivi dei giocatori, per capire eventuali problemi. Spento non consuma risorse.';
    row.style.cssText = 'display:flex; align-items:center; gap:5px; margin-top:5px; font-size:11px; color:#bbb; cursor:pointer;';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.id = 'chk-diag-players';
    chk.checked = diagPlayersOn;
    chk.style.margin = '0';
    chk.addEventListener('change', () => setDiagPlayersOn(chk.checked));
    const txt = document.createElement('span');
    txt.textContent = '🩺 Registro diagnostico giocatori';
    row.appendChild(chk);
    row.appendChild(txt);
    list.parentNode.insertBefore(row, list.nextSibling);
}

function diagSafeFileName(name) {
    return String(name || 'giocatore').replace(/[^a-z0-9àèéìòù_-]+/gi, '_').slice(0, 40) || 'giocatore';
}

function requestPlayerDiag(pid, pName) {
    if (network.mode !== 'host' || !network.connections[pid]) return;
    const reqId = 'diag_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const entry = { pid, name: pName, parts: [], total: 0, timer: null };
    entry.timer = setTimeout(() => {
        diagPending.delete(reqId);
        if (typeof showToast === 'function') {
            const pfx = typeof window.t === 'function' ? window.t('🩺 Nessuna risposta alla diagnosi da:') : '🩺 Nessuna risposta alla diagnosi da:';
            showToast(`${pfx} ${pName}`);
        }
    }, 30000);
    diagPending.set(reqId, entry);
    network.send({ type: 'DIAG_REQUEST', payload: { reqId } }, pid);
    if (typeof showToast === 'function') {
        const pfx = typeof window.t === 'function' ? window.t('🩺 Richiesta diagnosi inviata a:') : '🩺 Richiesta diagnosi inviata a:';
        showToast(`${pfx} ${pName}`);
    }
}

function receiveDiagPart(payload, peerId) {
    const entry = payload ? diagPending.get(payload.reqId) : null;
    if (!entry || entry.pid !== peerId) return;
    const total = Math.max(1, Math.min(500, parseInt(payload.total, 10) || 1));
    const idx = parseInt(payload.idx, 10);
    if (!(idx >= 0 && idx < total) || typeof payload.chunk !== 'string') return;
    entry.total = total;
    entry.parts[idx] = payload.chunk;
    for (let i = 0; i < total; i++) if (entry.parts[i] === undefined) return;
    clearTimeout(entry.timer);
    diagPending.delete(payload.reqId);
    let report;
    try { report = JSON.parse(entry.parts.join('')); } catch (e) { report = { errore: 'registro non leggibile', testo: entry.parts.join('').slice(0, 2000) }; }
    // Vista del Master nello stesso momento: connessioni e token di questo giocatore
    const low = String(entry.name || '').trim().toLowerCase();
    report.master = {
        ora: new Date().toISOString(),
        connessioni: Object.keys(network.connections || {}).map(k => {
            const c = network.connections[k];
            return { peer: k, nome: c.name, aperta: !!(c.conn && c.conn.open), ultimoDatoMs: c.lastSeen ? Date.now() - c.lastSeen : null };
        }),
        tokenDelGiocatore: engine.tokens.filter(t => getTokenOwners(t).some(o => o.toLowerCase() === low)).map(t => ({
            id: t.id, nome: t.name, x: Math.round(t.x), y: Math.round(t.y), w: Math.round(t.width), h: Math.round(t.height),
            visibile: t.visible !== false, evocazione: !!t.isEvocation, proprietari: getTokenOwners(t)
        })),
        tokenInMappa: engine.tokens.length
    };
    try {
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const fname = `diagnosi_${diagSafeFileName(entry.name)}_${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
        window._lastDiagReport = report; // per i test
        if (window.vttExport && typeof window.vttExport.openSingleExport === 'function') {
            window.vttExport.openSingleExport({
                title: typeof window.t === 'function' ? window.t('Esporta Diagnosi (JSON)') : 'Esporta Diagnosi (JSON)',
                filename: fname,
                data: report,
                indent: 1
            });
        } else {
            const blob = new Blob([JSON.stringify(report, null, 1)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fname;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 5000);
        }
    } catch (e) { console.warn('Diagnosi: salvataggio non riuscito', e); }
    if (typeof showToast === 'function') {
        const pfx = typeof window.t === 'function' ? window.t('🩺 Diagnosi scaricata:') : '🩺 Diagnosi scaricata:';
        showToast(`${pfx} ${entry.name}`);
    }
}
window.requestPlayerDiag = requestPlayerDiag;
window.setDiagPlayersOn = setDiagPlayersOn;

function renderOnlinePlayersList() {
    const div = document.getElementById('online-players');
    if (!div) return;
    const uniquePlayers = [];
    const spectators = [];
    const seen = new Set();
    for (let k in network.connections) {
        const entry = network.connections[k];
        if (!entry) continue;
        const clean = String(entry.name || (entry.isSpectator ? 'Spettatore' : '')).trim();
        if (!clean) continue;
        if (entry.isSpectator) {
            spectators.push({ name: clean, peerId: k });
        } else {
            const low = clean.toLowerCase();
            if (!seen.has(low)) {
                seen.add(low);
                uniquePlayers.push({ name: clean, peerId: k });
            }
        }
    }
    if (uniquePlayers.length === 0 && spectators.length === 0) {
        div.innerText = typeof window.t === 'function' ? window.t("Nessun giocatore connesso.") : "Nessun giocatore connesso.";
    } else {
        const summaryHtml = `<div style="font-size:10.5px; color:#94a3b8; margin-bottom:4px;">⚔️ ${uniquePlayers.length} Giocatori${spectators.length > 0 ? ` · 👁️ ${spectators.length} Spettatori` : ''}</div>`;
        const playersHtml = uniquePlayers.map(p => `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px;">
                <span>🟢 ${escapeHTML(p.name)}</span>
                <span style="display:flex; gap:3px;">
                ${diagPlayersOn ? `<button class="btn-diag-player" data-pid="${escapeHTML(p.peerId)}" data-name="${escapeHTML(p.name)}" style="background:#00695c; color:white; border:none; border-radius:3px; padding:1px 5px; font-size:10px; cursor:pointer;" title="Scarica il registro diagnostico di questo giocatore">🩺</button>` : ''}
                <button class="btn-kick-player" data-pid="${escapeHTML(p.peerId)}" data-name="${escapeHTML(p.name)}" style="background:#b71c1c; color:white; border:none; border-radius:3px; padding:1px 5px; font-size:10px; cursor:pointer;" title="Espelli giocatore">🚫 Espelli</button>
                </span>
            </div>
        `).join('');
        const specsHtml = spectators.map(s => `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:2px; color:#94a3b8;">
                <span>👁️ ${escapeHTML(s.name)} <small>(Spett.)</small></span>
                <button class="btn-kick-player" data-pid="${escapeHTML(s.peerId)}" data-name="${escapeHTML(s.name)}" style="background:#7f1d1d; color:white; border:none; border-radius:3px; padding:1px 5px; font-size:10px; cursor:pointer;" title="Rimuovi spettatore">🚫</button>
            </div>
        `).join('');
        div.innerHTML = summaryHtml + playersHtml + specsHtml;

        div.querySelectorAll('.btn-diag-player').forEach(b => {
            b.addEventListener('click', (e) => {
                requestPlayerDiag(e.currentTarget.getAttribute('data-pid'), e.currentTarget.getAttribute('data-name'));
            });
        });
        div.querySelectorAll('.btn-kick-player').forEach(b => {
            b.addEventListener('click', async (e) => {
                const pid = e.currentTarget.getAttribute('data-pid');
                const pName = e.currentTarget.getAttribute('data-name');
                const confirmPrompt = typeof window.t === 'function' ? window.t(`Espellere ${pName} dalla stanza?`) : `Espellere ${pName} dalla stanza?`;
                if (await vttConfirm(confirmPrompt, { danger: true, okLabel: 'Conferma' })) {
                    network.kickPlayer(pid);
                }
            });
        });
    }
    if (typeof refreshChatAndHandoutTargets === 'function') refreshChatAndHandoutTargets();
}

initDiagPlayersToggle();

network.onConnect((playerName, pid, isReconnect) => {
    if (playerName) {
        const cleanJoin = playerName.trim();
        const lowJoin = cleanJoin.toLowerCase();

        // Riallinea il nome su tutti i token, AoE e disegni già assegnati a questo giocatore
        // così se esce e rientra con lo stesso nome conserva tutte le sue assegnazioni!
        engine.tokens.forEach(t => {
            const owners = getTokenOwners(t);
            if (owners.some(o => o.toLowerCase() === lowJoin)) {
                setTokenOwners(t, owners.map(o => o.toLowerCase() === lowJoin ? cleanJoin : o));
            }
        });
        if (engine.shapes) {
            engine.shapes.forEach(s => {
                if (s.owner && s.owner.trim().toLowerCase() === lowJoin) s.owner = cleanJoin;
            });
        }
        if (engine.publicStrokes) {
            engine.publicStrokes.forEach(st => {
                if (st.owner && st.owner.trim().toLowerCase() === lowJoin) st.owner = cleanJoin;
            });
        }

        // Se un giocatore si connette con il nome esatto di un PG in mappa,
        // assegna quel token direttamente a lui se non ha ancora proprietari!
        let tokenAssigned = false;
        engine.tokens.forEach(t => {
            if (t.name && t.name.trim().toLowerCase() === lowJoin) {
                const owners = getTokenOwners(t);
                if (!owners.some(o => o.toLowerCase() === lowJoin)) {
                    setTokenOwners(t, [cleanJoin]);
                    tokenAssigned = true;
                }
            }
        });
        if (tokenAssigned) {
            syncState(true);
        }

        renderOnlinePlayersList();
        const targets = getSelectedTargetTokens();
        if (targets.length > 0 && typeof window.updateSelectedTokenControls === 'function') {
            window.updateSelectedTokenControls(targets[targets.length - 1]);
        }
        if (typeof showToast === 'function') {
            const pfx = isReconnect
                ? (typeof window.t === 'function' ? window.t('🔄 Giocatore riconnesso:') : '🔄 Giocatore riconnesso:')
                : (typeof window.t === 'function' ? window.t('🟢 Giocatore connesso:') : '🟢 Giocatore connesso:');
            showToast(`${pfx} ${cleanJoin}`);
        }
        if (typeof network.send === 'function') {
            network.send({ type: 'PLAYER_CONNECTED_NOTICE', payload: { name: cleanJoin, isReconnect: !!isReconnect } });
        }
        // Nota: l'invio di mappa, stato e nebbia avviene in PLAYER_READY mirato solo al nuovo peerId
    }
});

if (typeof network.onDisconnect === 'function') {
    network.onDisconnect((leftName) => {
        renderOnlinePlayersList();
        const targets = getSelectedTargetTokens();
        if (targets.length > 0 && typeof window.updateSelectedTokenControls === 'function') {
            window.updateSelectedTokenControls(targets[targets.length - 1]);
        }
        if (leftName && typeof showToast === 'function') {
            const pfx = typeof window.t === 'function' ? window.t('🔴 Giocatore disconnesso:') : '🔴 Giocatore disconnesso:';
            showToast(`${pfx} ${leftName}`);
        }
        if (leftName && typeof network.send === 'function') {
            network.send({ type: 'PLAYER_DISCONNECTED_NOTICE', payload: { name: leftName } });
        }
    });
}

network.onMessage((data, peerId) => {
    if (data.type === 'PLAYER_READY') {
        if (peerId === 'local' && data.name) {
            dmLocalChatPlayers.add(String(data.name).trim());
        }
        if (typeof refreshChatAndHandoutTargets === 'function') refreshChatAndHandoutTargets();
        if (peerId === 'local' && typeof showToast === 'function') {
            showToast('🟢 Schermo Giocatore Locale connesso!');
        }
        // Nuovo ingresso (o ricarica pagina) di questo peer: deve ricevere di nuovo tutte le schede una volta
        forgetPcSheetSendsTo(peerId);
        sendDiagStateTo(peerId);
        // Invia SUBITO la mappa compressa per prima cosa assoluta (0ms black screen)
        const mapPayload = getNetworkMapPayload();
        if (mapPayload) {
            network.send({ type: 'MAP_UPDATE', payload: mapPayload }, peerId);
        }
        // Invia STATO leggero (<2KB) immediatamente senza bloccare il canale con pacchetti pesanti
        syncState(true, false, peerId);
        setTimeout(() => {
            syncFog(peerId);
        }, 60);
        // Invia le immagini dei token dopo 150ms per non intasare la trasmissione iniziale della mappa
        setTimeout(() => {
            syncState(true, true, peerId);
            if (window.vttSceneMode && typeof window.vttSceneMode.syncToPeer === 'function') {
                window.vttSceneMode.syncToPeer(peerId);
            }
            if (window.vttProgressClocks && typeof window.vttProgressClocks.syncToPeer === 'function') {
                window.vttProgressClocks.syncToPeer(peerId);
            }
        }, 150);
    } else if (data.type === 'DIAG_REPORT_PART') {
        receiveDiagPart(data.payload, peerId);
    } else if (data.type === 'REQUEST_TOKEN_IMAGE') {
        const reqKey = data.imgKey;
        if (reqKey) {
            const cachedSrc = compressedTokenSrcByKey.get(reqKey);
            if (cachedSrc) {
                network.send({ type: 'TOKEN_IMAGE_SYNC', payload: { imgKey: reqKey, src: cachedSrc } }, peerId);
            } else {
                const tok = engine.tokens.find(t => getTokenImgKey(t.src) === reqKey);
                if (tok && tok.src) {
                    const cSrc = getOrCompressTokenSrc(tok);
                    network.send({ type: 'TOKEN_IMAGE_SYNC', payload: { imgKey: reqKey, src: cSrc } }, peerId);
                }
            }
        }
    } else if (data.type === 'REQUEST_IMAGE') {
        if (engine.sharedImageId === data.imageId && engine.sharedImageData) {
            network.send({
                type: 'SHARED_IMAGE_DATA',
                imageId: engine.sharedImageId,
                data: engine.sharedImageData
            }, peerId);
        }
    } else if (data.type === 'PLAYER_MOVE_TOKEN') {
        const payload = data.payload;
        const token = engine.tokens.find(t => t.id === payload.id);
        const senderName = (peerId === 'local') ? (payload.player || null) : (network.connections[peerId] ? network.connections[peerId].name : null);
        if (token && isTokenOwnedBy(token, senderName)) {
            token.x = payload.x;
            token.y = payload.y;
            engine.requestTokenLayerRender();
            // Inoltra movimento in tempo reale SOLO agli altri giocatori, mai al mittente
            const moveMsg = {
                type: 'REMOTE_TOKEN_MOVE',
                ephemeral: true,
                payload: { id: token.id, x: token.x, y: token.y }
            };
            if (network.mode === 'host') {
                for (let k in network.connections) {
                    if (k !== peerId) network.send(moveMsg, k);
                }
                if (peerId !== 'local') network.send(moveMsg, 'local');
            }
        }
    } else if (data.type === 'PLAYER_END_TOKEN') {
        const payload = data.payload;
        const token = engine.tokens.find(t => t.id === payload.id);
        const senderName = (peerId === 'local') ? (payload.player || null) : (network.connections[peerId] ? network.connections[peerId].name : null);
        if (token && isTokenOwnedBy(token, senderName)) {
            token.x = payload.x;
            token.y = payload.y;
            engine.renderTokensLayer();
            const endMsg = {
                type: 'REMOTE_TOKEN_MOVE',
                final: true,
                payload: { id: token.id, x: token.x, y: token.y }
            };
            if (network.mode === 'host') {
                for (let k in network.connections) {
                    if (k !== peerId) network.send(endMsg, k);
                }
                if (peerId !== 'local') network.send(endMsg, 'local');
            } else {
                network.send(endMsg);
            }
        }
    
    } else if (data.type === 'DICE_ROLL') {
        if (window.appendRollToChat) {
            if (window.lastRollId === data.payload?.id) return;
            window.lastRollId = data.payload?.id;
            const suppressChat = !!(window.vttRollToast && window.vttRollToast.shouldSuppressChatOpen());
            window.appendRollToChat(data.payload);
            const cp = document.getElementById('chat-panel');
            if (cp && !suppressChat) cp.style.display = 'flex';
        }
        // Rimbalza il tiro del giocatore a tutti gli altri giocatori (tranne a chi l'ha inviato)
        if (network.mode === 'host') {
            for (let k in network.connections) {
                if (k !== peerId && network.connections[k].conn) {
                    network.connections[k].conn.send(data);
                }
            }
            if (network.bc && peerId !== 'local') {
                network.bc.postMessage(data);
            }
        } else {
            network.send(data);
        }
    } else if (data.type === 'CHAT_MSG') {
        handleIncomingChatOnDm(data, peerId);
    } else if (data.type === 'LASER_SYNC') {
        if (!engine.lasers) engine.lasers = [];
        const existing = engine.lasers.find(l => l.id === data.payload.id);
        if (existing) {
            existing.points = data.payload.points;
            existing.active = data.payload.active;
        } else {
            engine.lasers.push(data.payload);
        }
        engine.renderUI();
        if (network.mode === 'host') {
            for (let k in network.connections) {
                if (k !== peerId && network.connections[k].conn) {
                    network.connections[k].conn.send(data);
                }
            }
        }
    } else if (data.type === 'PING') {
        if (!window._lastPeerPingTimes) window._lastPeerPingTimes = new Map();
        const now = Date.now();
        const lastPingTime = window._lastPeerPingTimes.get(peerId) || 0;
        if (now - lastPingTime < 350) return; // Rate-limiting ping per peer
        window._lastPeerPingTimes.set(peerId, now);

        const pingPayload = data.payload || data;
        const pingId = pingPayload.id || (pingPayload.x + '_' + pingPayload.y + '_' + (pingPayload.t || ''));
        if (window.lastReceivedPingId === pingId) return;
        window.lastReceivedPingId = pingId;
        if (engine.pings && engine.pings.length > 20) engine.pings.shift(); // Previene accumulo infinito di ping
        engine.pings.push({id: pingId, x: pingPayload.x, y: pingPayload.y, start: now, color: pingPayload.color || '#ff0000'});
        engine.renderUI();
        // Invia SOLO ai giocatori remoti via PeerJS (non rimbalzare sul BroadcastChannel locale se è già locale!)
        if (peerId !== 'local' && network.mode === 'offline') {
            network.send(data);
        } else if (network.mode === 'host') {
            for (let k in network.connections) {
                if (k !== peerId && network.connections[k].conn) {
                    network.connections[k].conn.send(data);
                }
            }
            if (network.bc) network.bc.postMessage(data);
        }
    } else if (data.type === 'PLAYER_DRAW') {
        const senderName = (peerId === 'local') ? (data.payload?.owner || 'local') : (network.connections[peerId] ? network.connections[peerId].name : (data.payload?.owner || 'player'));
        if (data.payload) {
            data.payload.owner = senderName;
            if (Array.isArray(data.payload.points) && data.payload.points.length > 5000) {
                data.payload.points = data.payload.points.slice(0, 5000);
            }
            const normSender = senderName.trim().toLowerCase();
            const playerStrokeCount = (engine.publicStrokes || []).filter(st => (st.owner || '').trim().toLowerCase() === normSender).length;
            if (playerStrokeCount >= 150) {
                const oldestIdx = engine.publicStrokes.findIndex(st => (st.owner || '').trim().toLowerCase() === normSender);
                if (oldestIdx !== -1) engine.publicStrokes.splice(oldestIdx, 1);
            }
            engine.publicStrokes.push(data.payload);
            engine.renderAll();
            syncState(true);
        }
    } else if (data.type === 'PLAYER_CLEAR_DRAWINGS') {
        const senderName = (peerId === 'local') ? (data.payload?.owner || 'local') : (network.connections[peerId] ? network.connections[peerId].name : (data.payload?.owner || ''));
        if (senderName) {
            const normSender = String(senderName).trim().toLowerCase();
            engine.publicStrokes = (engine.publicStrokes || []).filter(st => {
                const stOwner = (st.owner || '').trim().toLowerCase();
                return stOwner !== normSender;
            });
            engine.renderAll();
            syncState(true);
        }
    } else if (data.type === 'PLAYER_ADD_SHAPE') {
        const senderName = (peerId === 'local') ? (data.payload?.owner || 'local') : (network.connections[peerId] ? network.connections[peerId].name : null);
        if (!senderName) return;
        const normSender = senderName.trim().toLowerCase();
        const playerShapeCount = (engine.shapes || []).filter(sh => (sh.owner || '').trim().toLowerCase() === normSender).length;
        if (playerShapeCount >= 20) {
            console.warn(`Quota sagome raggiunta per ${senderName}`);
            return;
        }
        if (data.payload) {
            data.payload.owner = senderName;

            // Se non ha ancora casterTokenId/casterName completi, collegalo al token del giocatore se esistente
            if (!data.payload.casterTokenId && engine.tokens && engine.tokens.length > 0) {
                const myTok = engine.tokens.find(t => isTokenOwnedBy(t, senderName) || (t.name && (t.name.trim().toLowerCase() === normSender || t.name.trim().toLowerCase().startsWith(normSender + ' '))));
                if (myTok) {
                    data.payload.casterTokenId = myTok.id;
                    if (!data.payload.casterName || data.payload.casterName === senderName) {
                        data.payload.casterName = myTok.name;
                    }
                }
            }

            // Se in combattimento ed è il turno del giocatore/incantatore:
            if (engine.initiative && engine.initiative.active && engine.initiative.participants && engine.initiative.participants.length > 0) {
                const curP = engine.initiative.participants[engine.initiative.currentTurnIndex];
                if (curP) {
                    const curName = (curP.name || '').trim().toLowerCase();
                    const sCasterName = (data.payload.casterName || '').trim().toLowerCase();
                    const curTok = curP.tokenId ? engine.tokens.find(t => String(t.id).replace(/^tok_/, '') === String(curP.tokenId).replace(/^tok_/, '')) : null;
                    const isCurOwned = curTok ? isTokenOwnedBy(curTok, senderName) : false;
                    const sTokId = data.payload.casterTokenId ? String(data.payload.casterTokenId).replace(/^tok_/, '') : null;
                    const pTokId = curP.tokenId ? String(curP.tokenId).replace(/^tok_/, '') : null;
                    
                    if (isCurOwned || (sTokId && pTokId && sTokId === pTokId) ||
                        (curName && (curName === normSender || curName.startsWith(normSender + ' ') || curName.includes(normSender) ||
                                     curName === sCasterName || curName.startsWith(sCasterName + ' ') || curName.includes(sCasterName)))) {
                        data.payload.skipFirstDecrement = true;
                        data.payload.casterInitiativeId = curP.id;
                        if (!data.payload.casterTokenId && curP.tokenId) {
                            data.payload.casterTokenId = curP.tokenId;
                        }
                        if (!data.payload.casterName || data.payload.casterName === senderName || data.payload.casterName === 'Giocatore') {
                            data.payload.casterName = curP.name;
                        }
                    }
                }
            }

            engine.shapes.push(data.payload);
            engine.renderAll();
            syncState(true);
        }
    } else if (data.type === 'PLAYER_MOVE_SHAPE') {
        const senderName = (peerId === 'local') ? (data.payload?.player || 'local') : (network.connections[peerId] ? network.connections[peerId].name : null);
        const s = engine.shapes.find(x => x.id === data.payload.id);
        if (s && (peerId === 'local' || !s.owner || (senderName && s.owner.toLowerCase() === senderName.toLowerCase()))) {
            s.x = data.payload.x;
            s.y = data.payload.y;
            engine.requestTokenLayerRender();
            const moveMsg = {
                type: 'REMOTE_SHAPE_MOVE',
                ephemeral: true,
                payload: { id: s.id, x: s.x, y: s.y }
            };
            if (network.mode === 'host') {
                for (let k in network.connections) {
                    if (k !== peerId) network.send(moveMsg, k);
                }
                if (peerId !== 'local') network.send(moveMsg, 'local');
            }
        }
    } else if (data.type === 'PLAYER_END_SHAPE') {
        const senderName = (peerId === 'local') ? (data.payload?.player || 'local') : (network.connections[peerId] ? network.connections[peerId].name : null);
        const s = engine.shapes.find(x => x.id === data.payload.id);
        if (s && (peerId === 'local' || !s.owner || (senderName && s.owner.toLowerCase() === senderName.toLowerCase()))) {
            s.x = data.payload.x;
            s.y = data.payload.y;
            engine.renderTokensLayer();
            const endMsg = {
                type: 'REMOTE_SHAPE_MOVE',
                final: true,
                payload: { id: s.id, x: s.x, y: s.y }
            };
            if (network.mode === 'host') {
                for (let k in network.connections) {
                    if (k !== peerId) network.send(endMsg, k);
                }
                if (peerId !== 'local') network.send(endMsg, 'local');
            } else {
                network.send(endMsg);
            }
        }
    } else if (data.type === 'PLAYER_UPDATE_SHAPE') {
        const senderName = (peerId === 'local') ? (data.payload?.player || data.payload?.owner || 'local') : (network.connections[peerId] ? network.connections[peerId].name : null);
        const s = engine.shapes.find(x => x.id === data.payload.id);
        if (s && (peerId === 'local' || !s.owner || (senderName && s.owner.toLowerCase() === senderName.toLowerCase()))) {
            s.sizeFt = data.payload.sizeFt;
            if (data.payload.widthFt !== undefined) s.widthFt = data.payload.widthFt;
            s.angle = data.payload.angle;
            s.color = data.payload.color;
            if (data.payload.highlightTokens !== undefined) s.highlightTokens = data.payload.highlightTokens;
            if (data.payload.durationRounds !== undefined) {
                s.durationRounds = data.payload.durationRounds;
                s.roundsLeft = data.payload.roundsLeft;
            }
            if (data.payload.casterName !== undefined) s.casterName = data.payload.casterName;
            if (data.payload.casterTokenId !== undefined) s.casterTokenId = data.payload.casterTokenId;
            if (data.payload.casterInitiativeId !== undefined) s.casterInitiativeId = data.payload.casterInitiativeId;

            if (data.payload.skipFirstDecrement !== undefined) {
                s.skipFirstDecrement = data.payload.skipFirstDecrement;
            }

            // Se in combattimento ed è stato impostato un timer durante il proprio turno:
            if (s.durationRounds > 0 && engine.initiative && engine.initiative.active && engine.initiative.participants && engine.initiative.participants.length > 0) {
                const curP = engine.initiative.participants[engine.initiative.currentTurnIndex];
                if (curP) {
                    const normSender = senderName ? senderName.trim().toLowerCase() : '';
                    const curName = (curP.name || '').trim().toLowerCase();
                    const sCasterName = (s.casterName || data.payload.casterName || '').trim().toLowerCase();
                    const curTok = curP.tokenId ? engine.tokens.find(t => String(t.id).replace(/^tok_/, '') === String(curP.tokenId).replace(/^tok_/, '')) : null;
                    const isCurOwned = (curTok && senderName) ? isTokenOwnedBy(curTok, senderName) : false;
                    const sTokId = s.casterTokenId ? String(s.casterTokenId).replace(/^tok_/, '') : null;
                    const pTokId = curP.tokenId ? String(curP.tokenId).replace(/^tok_/, '') : null;
                    
                    if (isCurOwned || (sTokId && pTokId && sTokId === pTokId) ||
                        (s.casterInitiativeId && String(s.casterInitiativeId) === String(curP.id)) ||
                        (curName && (curName === normSender || curName.startsWith(normSender + ' ') || curName.includes(normSender) ||
                                     curName === sCasterName || curName.startsWith(sCasterName + ' ') || curName.includes(sCasterName)))) {
                        s.skipFirstDecrement = true;
                        s.casterInitiativeId = curP.id;
                        if (!s.casterTokenId && curP.tokenId) {
                            s.casterTokenId = curP.tokenId;
                        }
                        if (!s.casterName || s.casterName === senderName || s.casterName === 'Giocatore') {
                            s.casterName = curP.name;
                        }
                    }
                }
            } else if (s.durationRounds === 0) {
                delete s.skipFirstDecrement;
                delete s.roundsLeft;
                delete s.casterInitiativeId;
            }

            engine.renderAll();
            syncState(true);
        }
    } else if (data.type === 'PLAYER_DELETE_SHAPE') {
        const senderName = (peerId === 'local') ? (data.payload?.player || 'local') : (network.connections[peerId] ? network.connections[peerId].name : null);
        const s = engine.shapes.find(x => x.id === data.payload.id);
        if (s && (peerId === 'local' || !s.owner || (senderName && s.owner.toLowerCase() === senderName.toLowerCase()))) {
            engine.shapes = engine.shapes.filter(x => x.id !== data.payload.id);
            engine.renderAll();
            syncState(true);
        }
    } else if (data.type === 'PLAYER_SPAWN_TOKEN') {
        const senderName = (peerId === 'local') ? (data.payload?.owner || 'local') : (network.connections[peerId] ? network.connections[peerId].name : null);
        if (!senderName || !data.payload) return;
        const normSender = senderName.trim().toLowerCase();

        // Limite di sicurezza anti-spam: max 10 evocazioni per giocatore
        const evocationCount = (engine.tokens || []).filter(t => t.category === 'evocazioni' && (t.owner || '').trim().toLowerCase() === normSender).length;
        if (evocationCount >= 10) {
            console.warn(`Quota evocazioni raggiunta per ${senderName}`);
            return;
        }

        const tokData = data.payload;
        tokData.owner = senderName;
        tokData.owners = [senderName];
        tokData.evokerName = senderName;
        tokData.category = 'evocazioni';
        tokData.isEvocation = true;

        const durVal = parseInt(tokData.durationRounds);
        if (!isNaN(durVal) && durVal > 0) {
            tokData.durationRounds = durVal;
            tokData.roundsLeft = (tokData.roundsLeft !== undefined && tokData.roundsLeft > 0) ? parseInt(tokData.roundsLeft) : durVal;
            if (engine.initiative && engine.initiative.active && engine.initiative.participants && engine.initiative.participants.length > 0) {
                const curP = engine.initiative.participants[engine.initiative.currentTurnIndex];
                if (curP) {
                    const curTok = curP.tokenId ? engine.tokens.find(t => String(t.id) === String(curP.tokenId)) : null;
                    const curName = (curP.name || '').trim().toLowerCase();
                    if ((curTok && isTokenOwnedBy(curTok, senderName)) ||
                        curName === normSender || curName.startsWith(normSender + ' ') || curName.includes(normSender)) {
                        tokData.skipFirstDecrement = true;
                        tokData.casterInitiativeId = curP.id;
                        if (!tokData.casterTokenId && curP.tokenId) tokData.casterTokenId = curP.tokenId;
                    }
                }
            }
        } else {
            delete tokData.durationRounds;
            delete tokData.roundsLeft;
            delete tokData.skipFirstDecrement;
        }

        // Se l'immagine è un data URI procedurale, crea l'oggetto Image
        if (tokData.src) {
            const img = new Image();
            img.onload = () => {
                tokData.imageObj = img;
                engine.requestTokenLayerRender();
            };
            img.src = tokData.src;
            tokData.imageObj = img;
        }

        engine.tokens.push(tokData);
        engine.renderAll();
        syncState(true, false);

        if (typeof showToast === 'function') {
            showToast(`✨ ${senderName} ha evocato "${tokData.name}"!`);
        }
    } else if (data.type === 'PLAYER_DISMISS_TOKEN') {
        const senderName = (peerId === 'local') ? (data.payload?.player || 'local') : (network.connections[peerId] ? network.connections[peerId].name : null);
        const tokenId = data.payload?.id;
        const tok = engine.tokens.find(t => t.id === tokenId);
        if (tok && (peerId === 'local' || isTokenOwnedBy(tok, senderName))) {
            engine.tokens = engine.tokens.filter(t => t.id !== tokenId);
            if (engine.selectedTokenId === tokenId) {
                engine.selectedTokenId = null;
                if (engine.selectedTokens) engine.selectedTokens.delete(tokenId);
                if (typeof updateTokenControlsVisibility === 'function') updateTokenControlsVisibility(false);
            }
            engine.renderAll();
            syncState(true, false);
            if (typeof showToast === 'function') {
                showToast(`💨 "${tok.name}" congedato da ${senderName}.`);
            }
        }
    } else if (data.type === 'PLAYER_UPDATE_TOKEN_STATBLOCK') {
        const p = data.payload;
        if (p && p.tokenId) {
            const tok = engine.tokens.find(t => t.id === p.tokenId);
            if (tok) {
                tok.statblock = p.statblock;
                tok.hasStatblock = !!p.statblock;
                if (p.hpMax !== undefined && p.hpMax > 0) tok.hpMax = p.hpMax;
                if (p.hpCurrent !== undefined) tok.hpCurrent = p.hpCurrent;
                if (p.ac !== undefined && p.ac > 0) tok.ac = p.ac;
                if (p.name && (!tok.name || tok.name === 'Evocazione')) tok.name = p.name;
                engine.renderTokensLayer();
                syncState(true, false);
                network.send({
                    type: 'TOKEN_STATBLOCK_SYNC',
                    payload: {
                        tokenId: tok.id,
                        statblock: tok.statblock
                    }
                });
            }
        }
    } else if (data.type === 'REQUEST_TOKEN_STATBLOCK') {
        const tok = engine.tokens.find(t => t.id === data.tokenId);
        if (tok && tok.statblock) {
            network.send({
                type: 'TOKEN_STATBLOCK_SYNC',
                payload: {
                    tokenId: tok.id,
                    statblock: tok.statblock
                }
            }, peerId);
        }
    } else if (data.type === 'PLAYER_UPDATE_TOKEN_AURA') {
        const token = engine.tokens.find(t => t.id === data.payload.id);
        const senderName = (peerId === 'local') ? (data.payload.player || null) : (network.connections[peerId] ? network.connections[peerId].name : null);
        if (token && isTokenOwnedBy(token, senderName)) {
            if (data.payload.auraObj !== undefined) {
                token.aura = data.payload.auraObj;
                if (engine.initiative && engine.initiative.active && engine.initiative.participants && engine.initiative.participants.length > 0) {
                    const curP = engine.initiative.participants[engine.initiative.currentTurnIndex];
                    if (curP && (String(curP.tokenId) === String(token.id) || (curP.name && token.name && curP.name.trim().toLowerCase() === token.name.trim().toLowerCase()))) {
                        if (token.aura && token.aura.active && token.aura.durationRounds > 0) {
                            token.aura.skipFirstDecrement = true;
                        }
                    }
                }
            }
            if (data.payload.durationRounds !== undefined) {
                const durVal = parseInt(data.payload.durationRounds);
                if (!isNaN(durVal) && durVal > 0) {
                    token.durationRounds = durVal;
                    token.roundsLeft = durVal;
                    token._lastDecrementedRound = undefined;
                    if (engine.initiative && engine.initiative.active && engine.initiative.participants && engine.initiative.participants.length > 0) {
                        const curP = engine.initiative.participants[engine.initiative.currentTurnIndex];
                        if (curP) {
                            const curTok = curP.tokenId ? engine.tokens.find(t => String(t.id) === String(curP.tokenId)) : null;
                            const normSender = (senderName || '').trim().toLowerCase();
                            const curName = (curP.name || '').trim().toLowerCase();
                            if (String(curP.tokenId) === String(token.id) ||
                                (curTok && isTokenOwnedBy(curTok, senderName)) ||
                                (normSender && (curName === normSender || curName.startsWith(normSender + ' ') || curName.includes(normSender)))) {
                                token.skipFirstDecrement = true;
                                token.casterInitiativeId = curP.id;
                            }
                        }
                    }
                } else {
                    delete token.durationRounds;
                    delete token.roundsLeft;
                    delete token.skipFirstDecrement;
                    delete token._lastDecrementedRound;
                }
                if (engine.selectedTokenId === token.id && typeof window.updateSelectedTokenControls === 'function') {
                    window.updateSelectedTokenControls(token);
                }
            }
            engine.renderAll();
            syncState(true);
        }
    } else if (data.type === 'PLAYER_UPDATE_TOKEN_MARKS') {
        const p = data.payload || {};
        const token = engine.tokens.find(t => t.id === p.id);
        const senderName = (peerId === 'local') ? (p.player || null) : (network.connections[peerId] ? network.connections[peerId].name : null);
        if (token && (peerId === 'local' || isTokenOwnedBy(token, senderName))) {
            if (window.vttTokenMarks && typeof window.vttTokenMarks.applyMarksToToken === 'function') {
                window.vttTokenMarks.applyMarksToToken(token, p);
            } else {
                const v = parseFloat(p.elevation);
                if (Number.isFinite(v) && v !== 0) {
                    token.elevation = Math.round(v * 10) / 10;
                    if (p.elevUnit === 'm') token.elevUnit = 'm';
                    else delete token.elevUnit;
                } else {
                    delete token.elevation;
                    delete token.elevUnit;
                }
                if (p.facing) token.facing = String(p.facing).toUpperCase();
                else delete token.facing;
            }
            if (engine.selectedTokenId === token.id && typeof window.updateSelectedTokenControls === 'function') {
                window.updateSelectedTokenControls(token);
            }
            if (currentMapBase64) markMapDirty(true);
            engine.renderTokensLayer();
            syncState(true);
        }
    } else if (data.type === 'REQUEST_PC_SHEET') {
        const token = engine.tokens.find(t => t.id === data.tokenId);
        const reqVerKey = token ? getPcSheetVerKey(token) : null;
        if (token && !wasPcSheetJustSentTo(peerId, token.id, reqVerKey)) {
            markPcSheetSentTo(peerId, token.id, reqVerKey);
            network.send({
                type: 'PC_SHEET_SYNC',
                payload: {
                    tokenId: token.id,
                    pcSheet: token.pcSheet || null,
                    adventureJournal: token.adventureJournal || ''
                }
            }, peerId);
        }
    } else if (data.type === 'PLAYER_UPDATE_PC_SHEET') {
        const payload = data.payload || {};
        const token = engine.tokens.find(t => t.id === payload.tokenId);
        const senderName = (peerId === 'local') ? (payload.player || null) : (network.connections[peerId] ? network.connections[peerId].name : null);
        if (token && (peerId === 'local' || (senderName && isTokenOwnedBy(token, senderName)))) {
            if (payload.pcSheet) {
                token.pcSheet = payload.pcSheet;
                token.pcSheet.updatedAt = Date.now();
            }
            if (payload.adventureJournal !== undefined) {
                token.adventureJournal = payload.adventureJournal;
            }
            if (payload.evocationPresets !== undefined) {
                token.evocationPresets = payload.evocationPresets;
            }
            if (payload.hpMax !== undefined && payload.hpMax > 0) token.hpMax = payload.hpMax;
            if (payload.hpCurrent !== undefined) token.hpCurrent = payload.hpCurrent;
            if (payload.hpTemp !== undefined) token.hpTemp = payload.hpTemp;
            if (payload.ac !== undefined && payload.ac > 0) token.ac = payload.ac;

            if (engine.initiative && Array.isArray(engine.initiative.participants)) {
                const p = engine.initiative.participants.find(x => x.tokenId === token.id);
                if (p) {
                    p.hpCurrent = token.hpCurrent;
                    p.hpMax = token.hpMax;
                    p.ac = token.ac;
                    // Solo l'elenco del tracker: ridisegno e spedizione li fa già questo gestore qui sotto (una volta sola)
                    if (typeof renderTrackerList === 'function') renderTrackerList({ skipRenderAndSync: true });
                }
            }
            if (engine.selectedTokenId === token.id && typeof window.updateSelectedTokenControls === 'function') {
                window.updateSelectedTokenControls(token);
            }
            upsertTokenInCampaign(token);
            if (window.pcSheetManager) window.pcSheetManager.refreshIfOpen(token.id);
            engine.renderTokensLayer();
            window.broadcastPcSheetSync(token);
            syncState(true, false);
        }
    } else if (data.type === 'SYS_MSG') {
        // Canale dei moduli (Fase C): messaggio di un sistema di gioco consegnato al suo adattatore, con il nome di chi
        // lo invia (dalla connessione; in locale dal messaggio). Il nucleo non ne conosce il contenuto.
        const smod = window.systemManager;
        const sysAdapter = (smod && typeof smod.getAdapter === 'function') ? smod.getAdapter(data.sys) : null;
        if (sysAdapter && typeof sysAdapter.onNetworkMessage === 'function') {
            const senderName = (peerId === 'local') ? ((data.payload && data.payload.player) || null) : (network.connections[peerId] ? network.connections[peerId].name : null);
            try { sysAdapter.onNetworkMessage(data, { peerId, senderName, isDM: true }); } catch (e) { console.warn('SYS_MSG:', e); }
        }
    } else if (data.type === 'PLAYER_UPDATE_TOKEN_JOURNAL') {
        const payload = data.payload || {};
        const token = engine.tokens.find(t => t.id === payload.tokenId);
        const senderName = (peerId === 'local') ? (payload.player || null) : (network.connections[peerId] ? network.connections[peerId].name : null);
        if (token && (peerId === 'local' || (senderName && isTokenOwnedBy(token, senderName)))) {
            token.adventureJournal = payload.adventureJournal || '';
            token.adventureJournalUpdatedAt = Date.now();
            if (token.pcSheet) token.pcSheet.adventureJournal = token.adventureJournal;
            upsertTokenInCampaign(token);
            if (window.pcSheetManager) window.pcSheetManager.refreshIfOpen(token.id);
            window.broadcastPcSheetSync(token);
            syncState(true, false);
        }
    }
});


let currentTool = 'move';
let isDragging = false;
let isPanning = false;
let startPanX = 0;
let startPanY = 0;
let activeStroke = null;
let activeStrokeType = null;
let activeLaser = null;
let lastLaserSync = 0;
let tokenImages = {};
let currentMapBase64 = null;
let isMapDirty = false;
let isSuppressingDirty = false;

window.markMapDirty = function(dirty = true) {
    if (isSuppressingDirty && dirty) return;
    if (isMapDirty === dirty) return;
    isMapDirty = dirty;
    updateLoadedMapIndicator();
};

// Blocco chiusura scheda browser se ci sono modifiche alla mappa non salvate
window.addEventListener('beforeunload', (e) => {
    if (isMapDirty && currentMapBase64) {
        e.preventDefault();
        e.returnValue = '';
        return '';
    }
});

let lastClickedTokenId = null;
let lastClickedTokenTime = 0;
let lastStatblockOpenTime = 0;
let clickedTokenForInteraction = null;
let clickedShapeForInteraction = null;


window.getSmartTokenName = function(t) {
    if (t.name) return t.name;
    if (t.owner) return t.owner;
    let baseName = t.originalName || 'Mostro';
    baseName = baseName.replace(/\.[^/.]+$/, ""); // Rimuove l'estensione (es. .jpg)
    if (t.category === 'personaggi' || t.category === 'png') {
        return baseName.replace(/\s+1$/, '').trim() || baseName;
    }
    
    let count = 0;
    if (engine.initiative && engine.initiative.participants) {
        engine.initiative.participants.forEach(p => {
            if (p.tokenId === t.id) return;
            if (p.name === baseName || p.name.startsWith(baseName + ' ')) {
                count++;
            }
        });
    }
    
    if (count > 0 || baseName.toLowerCase() === 'mostro') {
        return baseName + ' ' + (count + 1);
    }
    return baseName;
};

// Inizializza il database locale



let isLockMapActive = false;
const lockMapBtn = document.getElementById('lock-map-toggle');
if (lockMapBtn) {
    lockMapBtn.addEventListener('change', (e) => {
        isLockMapActive = e.target.checked;
        syncState(true);
    });
}

const hpStyleBtn = document.getElementById('hp-display-style');
const hpStyleQuickBtn = document.getElementById('token-hp-style-quick');
if (hpStyleBtn) {
    const savedHpStyle = localStorage.getItem('vtt_hp_display_style');
    if (savedHpStyle) {
        hpStyleBtn.value = savedHpStyle;
    }
    if (hpStyleQuickBtn) hpStyleQuickBtn.value = hpStyleBtn.value;
    engine.hpDisplayStyle = hpStyleBtn.value;
    hpStyleBtn.addEventListener('change', (e) => {
        engine.hpDisplayStyle = e.target.value;
        if (hpStyleQuickBtn) hpStyleQuickBtn.value = e.target.value;
        localStorage.setItem('vtt_hp_display_style', e.target.value);
        engine.renderAll();
        syncState(true);
    });
}
if (hpStyleQuickBtn) {
    hpStyleQuickBtn.addEventListener('change', (e) => {
        engine.hpDisplayStyle = e.target.value;
        if (hpStyleBtn) hpStyleBtn.value = e.target.value;
        localStorage.setItem('vtt_hp_display_style', e.target.value);
        engine.renderAll();
        syncState(true);
    });
}

const condStyleBtn = document.getElementById('condition-display-style');
if (condStyleBtn) {
    const savedCondStyle = localStorage.getItem('vtt_condition_display_style');
    if (savedCondStyle) {
        condStyleBtn.value = savedCondStyle;
    }
    engine.conditionDisplayStyle = condStyleBtn.value;
    condStyleBtn.addEventListener('change', (e) => {
        engine.conditionDisplayStyle = e.target.value;
        localStorage.setItem('vtt_condition_display_style', e.target.value);
        engine.renderAll();
        syncState(true);
    });
}

let isSyncHandoutActive = false;
const syncHandoutBtn = document.getElementById('sync-handout-toggle');
const dmHandoutSyncCheckbox = document.getElementById('dm-handout-sync-checkbox');

function getDmHandoutRect() {
    const el = document.getElementById('dm-handout-window');
    const mapEl = document.getElementById('main-canvas-container');
    if (!el) {
        return {
            left: '100px', top: '100px', width: '500px', height: '500px',
            offsetX: 100, offsetY: 100, ratioX: 0.5, ratioY: 0.5
        };
    }
    const rect = el.getBoundingClientRect();
    const mapRect = mapEl ? mapEl.getBoundingClientRect() : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

    const w = Math.round(rect.width) || 500;
    const h = Math.round(rect.height) || 500;

    // Coordinate relative all'area effettiva della mappa (escludendo la sidebar)
    const offsetX = Math.round(rect.left - mapRect.left);
    const offsetY = Math.round(rect.top - mapRect.top);

    // Spazio disponibile nella mappa
    const availW = mapRect.width - w;
    const availH = mapRect.height - h;

    const ratioX = availW > 0 ? (offsetX / availW) : 0.5;
    const ratioY = availH > 0 ? (offsetY / availH) : 0.5;

    return {
        left: Math.round(rect.left) + 'px',
        top: Math.round(rect.top) + 'px',
        width: w + 'px',
        height: h + 'px',
        offsetX: offsetX,
        offsetY: offsetY,
        ratioX: Math.max(0, Math.min(1, ratioX)),
        ratioY: Math.max(0, Math.min(1, ratioY)),
        mapWidth: Math.round(mapRect.width),
        mapHeight: Math.round(mapRect.height)
    };
}

function setSyncHandoutState(val) {
    isSyncHandoutActive = !!val;
    if (syncHandoutBtn) syncHandoutBtn.checked = isSyncHandoutActive;
    if (dmHandoutSyncCheckbox) dmHandoutSyncCheckbox.checked = isSyncHandoutActive;
    if (engine.sharedImageId) {
        network.send({
            type: 'HANDOUT_RECT_LIVE',
            payload: {
                ...getDmHandoutRect(),
                syncHandout: isSyncHandoutActive
            }
        });
    }
    syncState(true);
}

if (syncHandoutBtn) {
    syncHandoutBtn.addEventListener('change', (e) => {
        setSyncHandoutState(e.target.checked);
    });
}
if (dmHandoutSyncCheckbox) {
    dmHandoutSyncCheckbox.addEventListener('change', (e) => {
        setSyncHandoutState(e.target.checked);
    });
}

let isViewSyncActive = false;
let lastViewSyncSend = 0;

function sendViewSync(force = false) {
    if (!isViewSyncActive || engine.scale <= 0 || !engine.container) return;
    const now = Date.now();
    if (!force && now - lastViewSyncSend < 30) return;
    lastViewSyncSend = now;

    const payload = {
        centerX: (engine.container.clientWidth / 2 - engine.offsetX) / engine.scale,
        centerY: (engine.container.clientHeight / 2 - engine.offsetY) / engine.scale,
        scale: engine.scale
    };
    network.send({
        type: 'VIEW_SYNC',
        payload: payload
    });
}

const syncToggleBtn = document.getElementById('sync-view-toggle');
if (syncToggleBtn) {
    syncToggleBtn.addEventListener('change', (e) => {
        isViewSyncActive = e.target.checked;
        if (isViewSyncActive) {
            sendViewSync(true);
        }
        syncState(true);
    });
}


let savedTokensLibrary = [];
let currentCampaignTokens = [];
let campaignTokensSaveTimer = null;
let currentTokenTab = 'map';

vttDB.init().then(async () => {
    try {
        savedTokensLibrary = await vttDB.getTokens() || [];
        if (typeof updateLibraryGallery === 'function') updateLibraryGallery();
    } catch (e) {
        console.warn("Libreria token:", e);
    }
    await refreshCampaigns(true);
    // Il Master ha ricaricato la pagina con la stanza attiva: riaprila con lo stesso codice (i giocatori stanno già riprovando)
    try {
        const activeCamp = sessionStorage.getItem('vtt_dm_room_active');
        const sel = document.getElementById('campaign-select');
        if (activeCamp && sel && sel.value === activeCamp && network.mode !== 'host') {
            showToast(trDm('🔄 Riapertura automatica della stanza online…'));
            const hb = document.getElementById('btn-host-online');
            if (hb) { hb.disabled = false; hb.click(); }
        } else if (activeCamp) {
            sessionStorage.removeItem('vtt_dm_room_active');
        }
    } catch (e) {}
});

let lastSyncTime = 0;
let syncTimeout = null;
const syncedTokenImageIds = new Set();
const syncedImageKeys = new Set();
const syncedPcSheetVers = new Map();
// Anti-duplicato invio schede mirato a un singolo peer: al join la stessa scheda partiva fino a 3 volte
// (push a t=0, risposta a REQUEST_PC_SHEET, reinvio a t=150ms). Finestra breve di 2s: una nuova richiesta
// successiva (es. pacchetto perso) viene sempre onorata, così come ogni nuova versione della scheda.
const recentPcSheetSends = new Map(); // `${peerId}|${tokenId}|${verKey}` -> timestamp
const PC_SHEET_RESEND_WINDOW_MS = 2000;
function getPcSheetVerKey(t) {
    const sVer = t.pcSheet ? (t.pcSheet.updatedAt || 1) : 0;
    return `${sVer}_${t.adventureJournalUpdatedAt || 1}`;
}
function wasPcSheetJustSentTo(peerId, tokenId, verKey) {
    const ts = recentPcSheetSends.get(`${peerId}|${tokenId}|${verKey}`);
    return !!ts && (Date.now() - ts < PC_SHEET_RESEND_WINDOW_MS);
}
function markPcSheetSentTo(peerId, tokenId, verKey) {
    const now = Date.now();
    if (recentPcSheetSends.size > 300) {
        recentPcSheetSends.forEach((ts, k) => { if (now - ts >= PC_SHEET_RESEND_WINDOW_MS) recentPcSheetSends.delete(k); });
    }
    recentPcSheetSends.set(`${peerId}|${tokenId}|${verKey}`, now);
}
function forgetPcSheetSendsTo(peerId) {
    const prefix = `${peerId}|`;
    recentPcSheetSends.forEach((ts, k) => { if (k.startsWith(prefix)) recentPcSheetSends.delete(k); });
}
const compressedTokenSrcByKey = new Map();
let cachedNetworkMapSource = null;
let cachedNetworkMapOutput = null;

window.broadcastPcSheetSync = function(token, targetPeerId = null) {
    if (!token) return;
    const sVer = token.pcSheet ? (token.pcSheet.updatedAt || 1) : 1;
    const jVer = token.adventureJournalUpdatedAt || 1;
    syncedPcSheetVers.set(token.id, `${sVer}_${jVer}`);
    network.send({
        type: 'PC_SHEET_SYNC',
        payload: {
            tokenId: token.id,
            pcSheet: token.pcSheet || null,
            adventureJournal: token.adventureJournal || ''
        }
    }, targetPeerId);
};

function getTokenImgKey(src) {
    if (!src) return null;
    const len = src.length;
    if (len <= 120) return src;
    const mid = Math.floor(len / 2);
    return 'ik_' + len + '_' + src.slice(22, 46) + '_' + src.slice(mid, mid + 24) + '_' + src.slice(len - 24);
}

function getOrCompressTokenSrc(token) {
    if (!token || !token.src) return null;
    if (!token.src.startsWith('data:image') || token.src.length <= 22000) {
        const key = getTokenImgKey(token.src);
        if (key) compressedTokenSrcByKey.set(key, token.src);
        return token.src;
    }
    const origKey = getTokenImgKey(token.src);
    if (origKey && compressedTokenSrcByKey.has(origKey)) {
        const cached = compressedTokenSrcByKey.get(origKey);
        token.src = cached;
        return cached;
    }
    if (token.imageObj && token.imageObj.width > 0 && token.imageObj.height > 0) {
        try {
            const maxDim = 160;
            let w = token.imageObj.width;
            let h = token.imageObj.height;
            if (w > maxDim || h > maxDim) {
                if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
                else { w = Math.round((w * maxDim) / h); h = maxDim; }
            }
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const ctx = c.getContext('2d');
            ctx.drawImage(token.imageObj, 0, 0, w, h);
            let small = c.toDataURL('image/webp', 0.82);
            if (!small || !small.startsWith('data:image/webp')) {
                small = c.toDataURL('image/png');
            }
            if (small && small.length < token.src.length) {
                token.src = small;
            }
        } catch (e) {
            console.warn("Token compression fallback:", e);
        }
    }
    const newKey = getTokenImgKey(token.src);
    if (origKey) compressedTokenSrcByKey.set(origKey, token.src);
    if (newKey) compressedTokenSrcByKey.set(newKey, token.src);
    return token.src;
}

function getNetworkMapPayload() {
    const raw = currentMapBase64 || (engine.mapImage ? engine.mapImage.src : null);
    if (!raw) return null;
    if (cachedNetworkMapSource === raw && cachedNetworkMapOutput) {
        return cachedNetworkMapOutput;
    }
    if (!raw.startsWith('data:image') || raw.length <= 280000 || !engine.mapImage || !engine.mapImage.width) {
        cachedNetworkMapSource = raw;
        cachedNetworkMapOutput = raw;
        return raw;
    }
    try {
        // Mantiene esattamente width e height originali per preservare al 100% le coordinate di griglia, nebbia e token!
        const c = document.createElement('canvas');
        c.width = engine.mapImage.width;
        c.height = engine.mapImage.height;
        const ctx = c.getContext('2d');
        ctx.drawImage(engine.mapImage, 0, 0);
        let compressed = c.toDataURL('image/webp', 0.72);
        if (!compressed || !compressed.startsWith('data:image/webp')) {
            compressed = c.toDataURL('image/jpeg', 0.75);
        }
        cachedNetworkMapSource = raw;
        cachedNetworkMapOutput = (compressed && compressed.length < raw.length) ? compressed : raw;
        return cachedNetworkMapOutput;
    } catch (e) {
        return raw;
    }
}

window.markTokenImageDirty = function(tokenId) {
    if (tokenId) syncedTokenImageIds.delete(tokenId);
};

function syncState(force = false, sendFullImages = false, targetPeerId = null) {
    const now = Date.now();
    // Debounce intelligente: raggruppa aggiornamenti ravvicinati senza intasare WebRTC
    if (!force && !targetPeerId && now - lastSyncTime < 50) {
        if (!syncTimeout) {
            syncTimeout = setTimeout(() => {
                syncTimeout = null;
                syncState(true, false);
            }, 50);
        }
        return;
    }
    
    if (!targetPeerId && syncTimeout) {
        clearTimeout(syncTimeout);
        syncTimeout = null;
    }
    if (!targetPeerId) {
        lastSyncTime = now;
        if (typeof reconcileSecretAreaCombatSession === 'function') reconcileSecretAreaCombatSession();
        if (!isSuppressingDirty && currentMapBase64) {
            markMapDirty(true);
        }
        if (window.vttSceneMode && window.vttSceneMode.isActive()) {
            window.vttSceneMode.refresh();
        }
    }

    if (sendFullImages && !targetPeerId) {
        syncedTokenImageIds.clear();
        syncedImageKeys.clear();
        syncedPcSheetVers.clear();
    }

    let viewSyncData = null;
    if (typeof isViewSyncActive !== 'undefined' && isViewSyncActive && engine.scale > 0 && engine.container) {
        viewSyncData = {
            centerX: (engine.container.clientWidth / 2 - engine.offsetX) / engine.scale,
            centerY: (engine.container.clientHeight / 2 - engine.offsetY) / engine.scale,
            scale: engine.scale
        };
    }

    const imagesToSendAfterState = [];
    const pcSheetsToSendAfterState = [];
    const batchQueuedKeys = new Set();

    // OTTIMIZZAZIONE CRITICA ZERO-LAG:
    // 1. Filtra i token invisibili (!t.visible): i giocatori non ricevono dati dei mostri nascosti!
    // 2. STATE_SYNC NON contiene MAI stringhe Base64 lunghe (`src: null`), restando sempre < 2-3 KB!
    //    Così rivelare 20 token o attivare un'aura arriva a tutti i giocatori in < 10 millisecondi!
    // 3. Le immagini dei token vengono compresse (~5 KB WebP) e inviate separatamente con TOKEN_IMAGE_SYNC.
    const visibleTokens = engine.tokens.filter(t => t.visible !== false);
    const networkTokens = visibleTokens.map(t => {
        const cleanSrc = getOrCompressTokenSrc(t);
        const imgKey = getTokenImgKey(cleanSrc);
        // Include token monigramma procedurali / icone corte (< 6000 caratteri) direttamente nello stato per rendering a 0ms
        const isShortUrl = cleanSrc && (cleanSrc.length <= 200 || (cleanSrc.startsWith('data:') && cleanSrc.length <= 6000));

        if (cleanSrc && !isShortUrl && imgKey) {
            // Se targetPeerId è specificato, invia immagini solo se sendFullImages è esplicitamente true (evita duplicati)
            const needSend = targetPeerId ? sendFullImages : (sendFullImages || !syncedImageKeys.has(imgKey));
            if (needSend && !batchQueuedKeys.has(imgKey)) {
                batchQueuedKeys.add(imgKey);
                imagesToSendAfterState.push({ imgKey: imgKey, src: cleanSrc });
            }
            if (!targetPeerId) {
                syncedTokenImageIds.add(t.id);
                syncedImageKeys.add(imgKey);
            }
        }

        const sheetVer = t.pcSheet ? (t.pcSheet.updatedAt || 1) : 0;
        const jVer = t.adventureJournalUpdatedAt || 1;
        const combKey = `${sheetVer}_${jVer}`;
        if (t.pcSheet || t.adventureJournal) {
            const needSheetSend = sendFullImages || !!targetPeerId || syncedPcSheetVers.get(t.id) !== combKey;
            if (needSheetSend && !(targetPeerId && wasPcSheetJustSentTo(targetPeerId, t.id, combKey))) {
                pcSheetsToSendAfterState.push({
                    tokenId: t.id,
                    pcSheet: t.pcSheet || null,
                    adventureJournal: t.adventureJournal || ''
                });
                if (targetPeerId) markPcSheetSentTo(targetPeerId, t.id, combKey);
                else syncedPcSheetVers.set(t.id, combKey);
            }
        }

        return {
            id: t.id,
            name: t.name,
            nameVisibility: t.nameVisibility,
            originalName: t.originalName,
            x: t.x,
            y: t.y,
            width: t.width,
            height: t.height,
            sizeMultiplier: t.sizeMultiplier,
            visible: true,
            hpMax: t.hpMax,
            hpCurrent: t.hpCurrent,
            hpTemp: t.hpTemp || (t.pcSheet && t.pcSheet.hpTemp) || 0,
            hpVisibleToPlayers: t.hpVisibleToPlayers,
            ac: t.ac,
            aura: t.aura,
            conditions: t.conditions,
            condition: t.condition,
            owner: t.owner,
            owners: getTokenOwners(t),
            hasPcSheet: !!t.pcSheet,
            pcSheetVer: sheetVer,
            category: t.category || (t.isEvocation ? 'evocazioni' : (t.pcSheet ? 'personaggi' : 'mostri')),
            isEvocation: !!t.isEvocation,
            evokerName: t.evokerName || null,
            durationRounds: t.durationRounds,
            roundsLeft: t.roundsLeft,
            color: t.color || null,
            hasStatblock: !!t.statblock,
            statblockName: t.statblock ? t.statblock.name : null,
            ...((window.systemManager && typeof window.systemManager.getTokenNetworkMeta === 'function')
                ? (() => { const m = window.systemManager.getTokenNetworkMeta(t); return m ? { sysMeta: m } : {}; })()
                : {}),
            ...((window.vttTokenMarks && typeof window.vttTokenMarks.readNetworkFields === 'function')
                ? window.vttTokenMarks.readNetworkFields(t)
                : {}),
            imgKey: imgKey,
            src: isShortUrl ? cleanSrc : null
        };
    });

    // Ordine di spedizione delle schede PG:
    // - aggiornamenti normali (broadcast): la scheda PRIMA dello stato. Così il Giocatore, ricostruendo i token con lo
    //   STATE_SYNC, trova già in cache la versione nuova: niente copia vecchia rimessa nel token, niente REQUEST_PC_SHEET.
    // - ingresso di un giocatore (targetPeerId) o invio completo (sendFullImages): lo stato resta PRIMO, per mostrare
    //   subito mappa e token; le schede (anche molte) seguono.
    const sheetsBeforeState = !targetPeerId && !sendFullImages;
    const sendPendingPcSheets = () => {
        if (targetPeerId && network.connections && network.connections[targetPeerId] && network.connections[targetPeerId].isSpectator) {
            return;
        }
        pcSheetsToSendAfterState.forEach(item => {
            network.send({
                type: 'PC_SHEET_SYNC',
                payload: item
            }, targetPeerId);
        });
    };
    if (sheetsBeforeState) sendPendingPcSheets();

    const hpDisplayStyle = document.getElementById('hp-display-style') ? document.getElementById('hp-display-style').value : 'bar';
    // Dati del sistema di gioco condivisi coi Giocatori (es. Monete): solo se l'adattatore ne ha. Per 5e
    // non ce ne sono e il pacchetto resta identico al byte (nessuna chiave "sys").
    let sysShared = null;
    try {
        const sysAdapter = (window.systemManager && typeof window.systemManager.getAdapter === 'function') ? window.systemManager.getAdapter(window.systemManager.getActiveSystemId()) : null;
        if (sysAdapter && typeof sysAdapter.getSharedState === 'function') sysShared = sysAdapter.getSharedState();
    } catch (e) { console.warn('getSharedState error:', e); sysShared = null; }
    const conditionDisplayStyle = document.getElementById('condition-display-style') ? document.getElementById('condition-display-style').value : 'concentric';
    network.send({
        type: 'STATE_SYNC',
        payload: {
            gameSystem: (window.systemManager ? window.systemManager.getActiveSystemId() : 'dnd5e'),
            hpDisplayStyle: hpDisplayStyle,
            conditionDisplayStyle: conditionDisplayStyle,
            grid: engine.grid,
            tokens: networkTokens,
            shapes: (engine.shapes || []).filter(s => s.visible !== false),
            initiative: engine.initiative,
            publicStrokes: engine.publicStrokes,
            viewSync: viewSyncData,
            lockMap: typeof isLockMapActive !== 'undefined' ? isLockMapActive : false,
            sharedImageId: engine.sharedImageId || null,
            syncHandout: typeof isSyncHandoutActive !== 'undefined' ? isSyncHandoutActive : false,
            sharedImageRect: getDmHandoutRect(),
            ...(sysShared ? { sys: sysShared } : {})
        }
    }, targetPeerId);

    // Invia le immagini nuove/mancanti e le schede PG in pacchetti separati per non bloccare mai STATE_SYNC
    if (imagesToSendAfterState.length > 0) {
        imagesToSendAfterState.forEach(item => {
            network.send({
                type: 'TOKEN_IMAGE_SYNC',
                payload: item
            }, targetPeerId);
        });
    }
    if (!sheetsBeforeState) sendPendingPcSheets();
}
window.syncState = syncState;

function syncFog(targetPeerId = null) {
    network.send({
        type: 'FOG_SYNC',
        payload: engine.getFogBase64()
    }, targetPeerId);
}

// Load Map (con ottimizzazione 4K/8K Zero-Freeze e supporto Drag & Drop su Canvas)
function loadMapFromFile(file) {
    if (!file || !file.type || !file.type.startsWith('image/')) return;
    checkUnsavedMapChanges(() => {
        const cleanMapName = file.name.replace(/\.[^/.]+$/, "");
        const objUrl = URL.createObjectURL(file);
        const rawImg = new Image();
        rawImg.onload = () => {
            URL.revokeObjectURL(objUrl);
            const MAX_MAP_DIM = 2560; // Risoluzione 2.5K QHD nitidissima ma fino a 9x più leggera in RAM/VRAM rispetto a 8K
            let targetW = rawImg.naturalWidth || rawImg.width || 1920;
            let targetH = rawImg.naturalHeight || rawImg.height || 1080;
            const needsDownscale = targetW > MAX_MAP_DIM || targetH > MAX_MAP_DIM;

            if (needsDownscale) {
                const ratio = Math.min(MAX_MAP_DIM / targetW, MAX_MAP_DIM / targetH);
                targetW = Math.max(1, Math.round(targetW * ratio));
                targetH = Math.max(1, Math.round(targetH * ratio));
            }

            const finalizeMapApply = (finalImg, base64Str) => {
                currentMapBase64 = base64Str;
                cachedNetworkMapSource = base64Str;
                cachedNetworkMapOutput = base64Str;
                gridResizeBaseline = null;
                engine.setMap(finalImg);
                if (typeof rescueOutOfBoundsTokens === 'function') {
                    rescueOutOfBoundsTokens();
                    engine.renderAll();
                }
                currentLoadedMapId = null;
                currentLoadedMapName = cleanMapName;
                markMapDirty(true);
                if (typeof showToast === 'function') {
                    const pfx = typeof window.t === 'function' ? window.t('🗺️ Mappa caricata:') : '🗺️ Mappa caricata:';
                    showToast(`${pfx} "${cleanMapName}"`);
                }
                // Differisci la sincronizzazione di rete al frame successivo per non bloccare mai la UI
                requestAnimationFrame(() => {
                    network.send({ type: 'MAP_UPDATE', payload: getNetworkMapPayload() });
                    syncState(true, true);
                    syncFog();
                });
            };

            if (needsDownscale || file.size > 1200000) {
                const c = document.createElement('canvas');
                c.width = targetW;
                c.height = targetH;
                const ctx = c.getContext('2d');
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(rawImg, 0, 0, targetW, targetH);
                let optimizedDataUrl = c.toDataURL('image/webp', 0.84);
                if (!optimizedDataUrl || !optimizedDataUrl.startsWith('data:image/webp')) {
                    optimizedDataUrl = c.toDataURL('image/jpeg', 0.85);
                }
                const scaledImg = new Image();
                scaledImg.onload = () => finalizeMapApply(scaledImg, optimizedDataUrl);
                scaledImg.src = optimizedDataUrl;
            } else {
                const reader = new FileReader();
                reader.onload = (ev) => finalizeMapApply(rawImg, ev.target.result);
                reader.readAsDataURL(file);
            }
        };
        rawImg.onerror = () => {
            URL.revokeObjectURL(objUrl);
        };
        rawImg.src = objUrl;
    });
}

const mapUploadEl = document.getElementById('map-upload');
if (mapUploadEl) {
    mapUploadEl.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) loadMapFromFile(file);
        e.target.value = '';
    });
}

const mainCanvasDropArea = document.getElementById('main-canvas-container');
if (mainCanvasDropArea) {
    mainCanvasDropArea.addEventListener('dragover', (e) => {
        if (e.target && e.target.closest && e.target.closest('#token-panel, #compendium-panel, #shared-images-panel, #pc-sheet-modal, #dm-secret-area-window')) return;
        if (e.dataTransfer && e.dataTransfer.types && Array.from(e.dataTransfer.types).includes('Files')) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
        }
    });
    mainCanvasDropArea.addEventListener('drop', (e) => {
        if (e.target && e.target.closest && e.target.closest('#token-panel, #compendium-panel, #shared-images-panel, #pc-sheet-modal, #dm-secret-area-window')) return;
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const file = e.dataTransfer.files[0];
            if (file && file.type && file.type.startsWith('image/')) {
                e.preventDefault();
                loadMapFromFile(file);
            }
        }
    });
}


// Inizializza Sistema Dadi
if (window.setupDiceSystem) {
    window.setupDiceSystem(true, network);
}

// Inizializza Pannello Regia & Campagna
const btnToggleCampaign = document.getElementById('btn-toggle-campaign');
const campaignPanel = document.getElementById('campaign-panel');
if (campaignPanel) {
    const campHeader = document.getElementById('campaign-panel-header');
    if (window.makeDraggable) window.makeDraggable(campaignPanel, campHeader);
    if (btnToggleCampaign) {
        btnToggleCampaign.addEventListener('click', () => {
            campaignPanel.style.display = campaignPanel.style.display === 'none' ? 'flex' : 'none';
        });
    }
    const btnCloseCamp = document.getElementById('btn-close-campaign-panel');
    if (btnCloseCamp) {
        btnCloseCamp.addEventListener('click', () => {
            campaignPanel.style.display = 'none';
        });
    }
}

// Inizializza Pannello Mappa & Griglia
const btnToggleMap = document.getElementById('btn-toggle-map');
const mapPanel = document.getElementById('map-panel');
if (mapPanel) {
    const mapHeader = document.getElementById('map-panel-header');
    if (window.makeDraggable) window.makeDraggable(mapPanel, mapHeader);
    if (btnToggleMap) {
        btnToggleMap.addEventListener('click', () => {
            mapPanel.style.display = mapPanel.style.display === 'none' ? 'flex' : 'none';
        });
    }
    const btnCloseMap = document.getElementById('btn-close-map-panel');
    if (btnCloseMap) {
        btnCloseMap.addEventListener('click', () => {
            mapPanel.style.display = 'none';
        });
    }
}

// Inizializza Pannello Zone d'Effetto (AoE)
const btnToggleAoE = document.getElementById('btn-toggle-aoe');
const aoePanel = document.getElementById('aoe-panel');
if (aoePanel) {
    const aoeHeader = document.getElementById('aoe-panel-header');
    if (window.makeDraggable) window.makeDraggable(aoePanel, aoeHeader);
    if (btnToggleAoE) {
        btnToggleAoE.addEventListener('click', () => {
            aoePanel.style.display = aoePanel.style.display === 'none' ? 'flex' : 'none';
        });
    }
    const btnCloseAoE = document.getElementById('btn-close-aoe-panel');
    if (btnCloseAoE) {
        btnCloseAoE.addEventListener('click', () => {
            aoePanel.style.display = 'none';
        });
    }
}

// Inizializza Pannello Libreria Token
const btnToggleTokens = document.getElementById('btn-toggle-tokens');
const tokenPanel = document.getElementById('token-panel');
if (tokenPanel) {
    const tokenHeader = document.getElementById('token-panel-header');
    if (window.makeDraggable) window.makeDraggable(tokenPanel, tokenHeader);

    const toggleTokenPanel = () => {
        const isHidden = tokenPanel.style.display === 'none' || !tokenPanel.style.display;
        if (isHidden) {
            tokenPanel.style.display = 'flex';
            if (typeof switchTokenTab === 'function') switchTokenTab(currentTokenTab);
        } else {
            tokenPanel.style.display = 'none';
        }
    };

    if (btnToggleTokens) btnToggleTokens.addEventListener('click', toggleTokenPanel);

    const btnCloseToken = document.getElementById('btn-close-token-panel');
    if (btnCloseToken) {
        btnCloseToken.addEventListener('click', () => {
            tokenPanel.style.display = 'none';
        });
    }

    // Drag & Drop sul pannello token
    tokenPanel.addEventListener('dragover', (e) => {
        e.preventDefault();
        tokenPanel.style.borderColor = '#00e676';
    });
    tokenPanel.addEventListener('dragleave', () => {
        tokenPanel.style.borderColor = '#00897b';
    });
    tokenPanel.addEventListener('drop', async (e) => {
        e.preventDefault();
        tokenPanel.style.borderColor = '#00897b';
        if (e.dataTransfer && e.dataTransfer.files) {
            if (typeof processTokenFiles === 'function') {
                await processTokenFiles(e.dataTransfer.files);
            }
        }
    });
}

// -- LOGICA CAMPAGNE E SALVATAGGI --

// Fase B (B3): una campagna il cui modulo di gioco non e' incluso in questa versione non viene MAI aperta.
// Il controllo avviene prima che diventi la campagna attiva: niente token caricati, niente salvataggi, database intatto.
const campaignInfoById = new Map(); // id -> { name, system }, aggiornata da refreshCampaigns
function isCampaignModuleAvailable(campObj) {
    if (!campObj || !window.systemManager || typeof window.systemManager.isRegistered !== 'function') return true;
    return window.systemManager.isRegistered(campObj.system || 'dnd5e');
}
function warnCampaignModuleMissing(campObj) {
    const sm = window.systemManager;
    const modName = (sm && typeof sm.displayName === 'function') ? sm.displayName(campObj.system) : String(campObj.system);
    vttWarn(`Questa versione del programma non include il modulo «${modName}» usato dalla campagna «${campObj.name}»: la campagna non viene aperta.`);
}

// I moduli dei sistemi (system_manager.js, adattatore 5e) si caricano DOPO dm.js: il database puo' essere
// pronto prima che si siano registrati. Le campagne si aprono solo quando la pagina ha finito di caricare gli script,
// cosi' "modulo presente/assente" e il sistema attivo sono sempre decisi con tutti i moduli gia' registrati.
function waitForSystemModules() {
    if (document.readyState !== 'loading') return Promise.resolve();
    return new Promise(resolve => document.addEventListener('DOMContentLoaded', () => resolve(), { once: true }));
}

async function refreshCampaigns(autoSelectLast = false) {
    await waitForSystemModules();
    const campaigns = await vttDB.getCampaigns();
    const select = document.getElementById('campaign-select');
    let prevValue = select.value || (autoSelectLast ? (localStorage.getItem('vtt_last_campaign_id') || '') : '');
    select.innerHTML = '<option value="">-- Seleziona Campagna --</option>';
    campaignInfoById.clear();
    campaigns.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.id; opt.textContent = c.name;
        select.appendChild(opt);
        campaignInfoById.set(c.id, { name: c.name, system: c.system });
    });
    // Ultima campagna (o quella selezionata) di un modulo non incluso: avviso, non si apre e non si sceglie altro da soli
    let skipAutoFirst = false;
    const prevCamp = prevValue ? campaigns.find(c => c.id === prevValue) : null;
    if (prevCamp && !isCampaignModuleAvailable(prevCamp)) {
        warnCampaignModuleMissing(prevCamp);
        if (localStorage.getItem('vtt_last_campaign_id') === prevValue) localStorage.removeItem('vtt_last_campaign_id');
        prevValue = '';
        select.value = '';
        skipAutoFirst = true;
    }
    if (prevValue && campaigns.some(c => c.id === prevValue)) {
        select.value = prevValue;
        currentCampaignId = prevValue;
        document.getElementById('map-manager').style.display = 'block';
        await refreshFolders(prevValue);
        await refreshMaps(prevValue, currentLoadedMapId || "");
        await loadCampaignTokensFor(prevValue);
    } else if (autoSelectLast && !skipAutoFirst && !select.value && campaigns.some(isCampaignModuleAvailable)) {
        // La prima campagna DISPONIBILE (con tutti i moduli inclusi e' la prima della lista, come prima)
        const firstId = campaigns.find(isCampaignModuleAvailable).id;
        select.value = firstId;
        currentCampaignId = firstId;
        localStorage.setItem('vtt_last_campaign_id', firstId);
        document.getElementById('map-manager').style.display = 'block';
        await refreshFolders(firstId);
        await refreshMaps(firstId, currentLoadedMapId || "");
        await loadCampaignTokensFor(firstId);
    } else {
        currentCampaignId = select.value || '';
        await loadCampaignTokensFor(select.value || '');
    }
    updateHostOnlineButtonState();
}

function updateCampaignSystemLockUI(hasActiveCampaign) {
    const sysSel = document.getElementById('campaign-system-select');
    const lockBadge = document.getElementById('campaign-system-lock-badge');
    if (sysSel) {
        sysSel.disabled = !!hasActiveCampaign;
        sysSel.style.opacity = hasActiveCampaign ? '0.65' : '1';
        sysSel.style.cursor = hasActiveCampaign ? 'not-allowed' : 'pointer';
        sysSel.title = hasActiveCampaign
            ? '🔒 Il sistema di gioco di una campagna esistente è definitivo e non può essere variato a campagna in corso.'
            : 'Seleziona il Sistema di Gioco prima di creare una nuova campagna';
    }
    if (lockBadge) {
        lockBadge.style.display = hasActiveCampaign ? 'inline-block' : 'none';
    }
}

// Voci del menu "Sistema di gioco" generate dai sistemi registrati (Fase B): un modulo assente non compare,
// un modulo nuovo compare da solo. Testo = optionLabel dell'adattatore. Il valore scelto resta se esiste ancora.
function fillSystemSelectOptions(sel) {
    if (!sel || !window.systemManager || typeof window.systemManager.listSystems !== 'function') return;
    const ids = window.systemManager.listSystems();
    if (!ids.length) return;
    const keep = sel.value;
    sel.innerHTML = '';
    ids.forEach(id => {
        const a = window.systemManager.getAdapter(id) || {};
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = a.optionLabel || a.name || id;
        sel.appendChild(opt);
    });
    if (keep && ids.indexOf(keep) >= 0) sel.value = keep;
}
// Menu fisso della barra campagne: generato quando tutti i moduli si sono registrati, poi il valore
// torna quello del sistema attivo (updateSystemUI lo reimposta)
function initToolbarSystemOptions() {
    fillSystemSelectOptions(document.getElementById('campaign-system-select'));
    if (window.systemManager && typeof window.systemManager.updateSystemUI === 'function') window.systemManager.updateSystemUI();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initToolbarSystemOptions);
else setTimeout(initToolbarSystemOptions, 0);

function openNewCampaignModal() {
    let modal = document.getElementById('modal-new-campaign');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-new-campaign';
        modal.style.cssText = 'display:none; position:fixed; inset:0; background:rgba(0,0,0,0.8); z-index:3500; align-items:center; justify-content:center; padding:15px; font-family:sans-serif;';
        modal.innerHTML = `
            <div style="background:#1c1f26; border:2px solid #00bcd4; border-radius:10px; width:420px; max-width:95vw; padding:18px; color:white; box-shadow:0 12px 32px rgba(0,0,0,0.9); display:flex; flex-direction:column; gap:12px;">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #333; padding-bottom:8px;">
                    <strong style="color:#00bcd4; font-size:15px;">📁 Crea Nuova Campagna</strong>
                    <button type="button" id="btn-cancel-new-campaign-x" style="background:none; border:none; color:#aaa; font-size:16px; cursor:pointer;">✕</button>
                </div>
                <div>
                    <label style="display:block; font-size:12px; color:#ccc; font-weight:bold; margin-bottom:5px;">Nome della Campagna:</label>
                    <input type="text" id="new-campaign-name-input" placeholder="Es. La Torre del Corvo, Valle delle Nebbie..." style="width:100%; padding:8px 10px; background:#111318; color:white; border:1px solid #444; border-radius:5px; font-size:13px; box-sizing:border-box; outline:none;">
                </div>
                <div>
                    <label style="display:block; font-size:12px; color:#fcd34d; font-weight:bold; margin-bottom:5px;">Sistema di Gioco (Definitivo):</label>
                    <select id="new-campaign-system-select" style="width:100%; padding:8px 10px; background:#14161f; color:#fcd34d; border:1px solid #d4af37; border-radius:5px; font-size:13px; font-weight:bold; cursor:pointer; box-sizing:border-box;">
                        <option value="dnd5e">⚔️ 5ª Edizione (5e SRD 5.2.1)</option>
                    </select>
                </div>
                <div style="background:#261c14; border:1px solid #ff9800; border-radius:6px; padding:8px 10px; font-size:11px; color:#ffcc80; line-height:1.4;">
                    🔒 <b>Importante:</b> Una volta assegnato un Sistema di Gioco alla campagna, resterà <b>bloccato in modo definitivo</b> per quella campagna per evitare conflitti tra schede e regole.
                </div>
                <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:4px;">
                    <button type="button" id="btn-cancel-new-campaign" style="background:#333; color:#ddd; border:1px solid #555; padding:7px 14px; border-radius:5px; cursor:pointer; font-size:12px; font-weight:bold;">Annulla</button>
                    <button type="button" id="btn-confirm-new-campaign" style="background:#4caf50; color:white; border:none; padding:7px 16px; border-radius:5px; cursor:pointer; font-size:12px; font-weight:bold; box-shadow:0 2px 6px rgba(0,0,0,0.4);">➕ Crea Campagna</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const closeFn = () => { modal.style.display = 'none'; };
        modal.querySelector('#btn-cancel-new-campaign').addEventListener('click', closeFn);
        modal.querySelector('#btn-cancel-new-campaign-x').addEventListener('click', closeFn);
        modal.querySelector('#btn-confirm-new-campaign').addEventListener('click', async () => {
            const nameInp = modal.querySelector('#new-campaign-name-input');
            const sysInp = modal.querySelector('#new-campaign-system-select');
            const name = (nameInp ? nameInp.value : '').trim();
            if (!name) {
                vttWarn('Inserisci un nome per la nuova campagna!');
                return;
            }
            const chosenSys = (sysInp && sysInp.value) ? sysInp.value : 'dnd5e';
            closeFn();
            // Modifiche token in sospeso: salvate nella campagna attuale prima di passare a quella nuova
            flushTokenFieldEdits();
            flushCampaignTokensSaveNow(currentCampaignId);

            // Chiudi eventuali schede aperte della campagna precedente
            if (window.pcSheetManager && typeof window.pcSheetManager.close === 'function') window.pcSheetManager.close();
            if (window.compendium && typeof window.compendium.close === 'function') window.compendium.close();

            // Svuota il tavolo per la nuova campagna
            if (engine) {
                engine.tokens = [];
                engine.shapes = [];
                if (engine.initiative) {
                    engine.initiative.participants = [];
                    engine.initiative.currentTurnIndex = -1;
                    engine.initiative.round = 1;
                }
                engine.selectedTokenId = null;
                if (engine.selectedTokens) engine.selectedTokens.clear();
                engine.mapImage = null;
                engine.pendingFogImage = null;
                currentMapBase64 = null;
                engine.renderAll();
            }
            currentLoadedMapId = null;
            currentLoadedMapName = "";
            currentCampaignTokens = [];
            if (typeof resetSecretAreaState === 'function') resetSecretAreaState(true);

            const newCamp = await vttDB.addCampaign(name, chosenSys);
            if (window.systemManager) window.systemManager.setActiveSystem(chosenSys);
            localStorage.setItem('vtt_last_campaign_id', newCamp.id);
            const campSel = document.getElementById('campaign-select');
            if (campSel) campSel.value = '';
            await refreshCampaigns(true);
            if (typeof showToast === 'function') {
                const chosenAdapter = (window.systemManager && typeof window.systemManager.getAdapter === 'function') ? window.systemManager.getAdapter(chosenSys) : null;
                const sysLabel = (chosenAdapter && chosenAdapter.badge) || '⚔️ 5e';
                showToast(`📁 Campagna "${name}" creata [${sysLabel} - Sistema Bloccato]!`);
            }
        });
    }

    const nameInp = modal.querySelector('#new-campaign-name-input');
    const sysInp = modal.querySelector('#new-campaign-system-select');
    const toolbarSys = document.getElementById('campaign-system-select');
    fillSystemSelectOptions(sysInp);
    if (nameInp) nameInp.value = '';
    if (sysInp && toolbarSys && !toolbarSys.disabled) {
        sysInp.value = toolbarSys.value || 'dnd5e';
    }
    modal.style.display = 'flex';
    setTimeout(() => { if (nameInp) nameInp.focus(); }, 50);
}

document.getElementById('btn-new-campaign').addEventListener('click', () => {
    openNewCampaignModal();
});

document.getElementById('btn-delete-campaign').addEventListener('click', async () => {
    const id = document.getElementById('campaign-select').value;
    if (id && await vttConfirm('Eliminare questa campagna?', { danger: true })) {
        await vttDB.deleteCampaign(id);
        if (localStorage.getItem('vtt_last_campaign_id') === id) {
            localStorage.removeItem('vtt_last_campaign_id');
        }
        currentSelectedFolder = "";
        currentLoadedMapId = null;
        currentLoadedMapName = "";
        updateLoadedMapIndicator();
        document.getElementById('map-manager').style.display = 'none';
        await refreshCampaigns(true);
    }
});

let currentCampaignId = "";
let currentLoadedMapId = null;
let currentLoadedMapName = "";
let currentSelectedFolder = "";
let pingTimeout = null;
let startMouseX = 0;
let startMouseY = 0;
let selectedNote = null;
let pendingDeselect = false;

function updateLoadedMapIndicator() {
    const badge = document.getElementById('current-loaded-map-badge');
    const saveBtn = document.getElementById('btn-save-map');
    if (badge) {
        if (currentLoadedMapName) {
            if (isMapDirty) {
                badge.textContent = `🟡 In uso: ${currentLoadedMapName} * (Non salvata)`;
                badge.style.color = '#ffb74d';
                badge.title = `Ci sono modifiche non salvate su "${currentLoadedMapName}"!`;
            } else {
                badge.textContent = `🟢 In uso: ${currentLoadedMapName}`;
                badge.style.color = '#4caf50';
                badge.title = `Mappa sincronizzata e salvata nel database`;
            }
            badge.style.display = 'inline';
        } else if (currentMapBase64 && isMapDirty) {
            badge.textContent = `🟡 Nuova Mappa * (Non salvata)`;
            badge.style.color = '#ffb74d';
            badge.title = `Mappa caricata ma non ancora salvata nel database`;
            badge.style.display = 'inline';
        } else {
            badge.textContent = '';
            badge.style.display = 'none';
        }
    }
    if (saveBtn) {
        if (currentLoadedMapName) {
            saveBtn.title = isMapDirty 
                ? `⚠️ Salva le modifiche non salvate su "${currentLoadedMapName}"` 
                : `Salva le modifiche su "${currentLoadedMapName}"`;
        } else {
            saveBtn.title = `Salva le modifiche alla mappa`;
        }
        if (isMapDirty) {
            saveBtn.style.boxShadow = '0 0 8px rgba(255, 183, 77, 0.7)';
            saveBtn.style.border = '1px solid #ffd54f';
        } else {
            saveBtn.style.boxShadow = 'none';
            saveBtn.style.border = 'none';
        }
    }
}

document.getElementById('campaign-select').addEventListener('change', async (e) => {
    const id = e.target.value;
    const oldCampaignId = currentCampaignId;
    // Campagna di un modulo non incluso: avviso, il menu torna alla campagna di prima, il tavolo resta com'era
    const pickedInfo = id ? campaignInfoById.get(id) : null;
    if (pickedInfo && !isCampaignModuleAvailable(pickedInfo)) {
        warnCampaignModuleMissing(pickedInfo);
        e.target.value = oldCampaignId || '';
        return;
    }
    flushTokenFieldEdits();
    flushCampaignTokensSaveNow(oldCampaignId);
    checkUnsavedMapChanges(async () => {
        // Chiudi eventuali schede aperte della campagna precedente per evitare qualsiasi contaminazione tra sistemi
        if (window.pcSheetManager && typeof window.pcSheetManager.close === 'function') window.pcSheetManager.close();
        if (window.compendium && typeof window.compendium.close === 'function') window.compendium.close();

        // AZZERAMENTO DI SICUREZZA TOTALE: Svuota la mappa, i token e le sagome del canvas
        // prima di passare alla nuova campagna. Questo impedisce categoricamente che i token
        // della vecchia campagna vengano salvati o sommati nella nuova campagna!
        if (engine) {
            engine.tokens = [];
            engine.shapes = [];
            if (engine.initiative) {
                engine.initiative.participants = [];
                engine.initiative.currentTurnIndex = -1;
                engine.initiative.round = 1;
            }
            engine.selectedTokenId = null;
            if (engine.selectedTokens) engine.selectedTokens.clear();
            engine.mapImage = null;
            engine.pendingFogImage = null;
            currentMapBase64 = null;
            engine.renderAll();
        }
        currentLoadedMapId = null;
        currentLoadedMapName = "";
        currentCampaignTokens = [];
        if (typeof resetSecretAreaState === 'function') resetSecretAreaState(true);

        currentCampaignId = id;
        currentSelectedFolder = "";
        if (id) {
            localStorage.setItem('vtt_last_campaign_id', id);
            document.getElementById('map-manager').style.display = 'block';
            await refreshFolders(id);
            await refreshMaps(id, "");
            await loadCampaignTokensFor(id);
            markMapDirty(false);
            updateLoadedMapIndicator();
        } else {
            document.getElementById('map-manager').style.display = 'none';
            await loadCampaignTokensFor('');
            markMapDirty(false);
            updateLoadedMapIndicator();
        }
        updateHostOnlineButtonState();
    }, () => {
        if (oldCampaignId !== undefined) {
            e.target.value = oldCampaignId;
        }
    });
});

async function refreshFolders(campaignId) {
    const folderSelect = document.getElementById('folder-select');
    if (!folderSelect) return;
    folderSelect.innerHTML = `
        <option value="">📂 Tutte le Mappe</option>
        <option value="__none__">📄 Senza Cartella (Generale)</option>
    `;
    if (!campaignId) return;
    const campaign = await vttDB.getCampaign(campaignId);
    if (campaign && Array.isArray(campaign.folders)) {
        campaign.folders.forEach(f => {
            const opt = document.createElement('option');
            opt.value = f;
            opt.textContent = `📁 ${f}`;
            folderSelect.appendChild(opt);
        });
    }
    folderSelect.value = currentSelectedFolder || "";
}

const campaignMapsMeta = new Map();

async function refreshMaps(campaignId, selectedMapId = null) {
    if (!campaignId) return;
    const select = document.getElementById('map-select');
    if (!select) return;

    let targetToSelect = null;
    if (selectedMapId !== null && selectedMapId !== undefined) {
        targetToSelect = selectedMapId;
    } else if (currentLoadedMapId) {
        targetToSelect = currentLoadedMapId;
    } else if (select.value) {
        targetToSelect = select.value;
    }

    const maps = await vttDB.getMapsByCampaign(campaignId);
    select.innerHTML = '<option value="">-- Seleziona Mappa --</option>';
    campaignMapsMeta.clear();

    let filteredMaps = maps;
    if (currentSelectedFolder === '__none__') {
        filteredMaps = maps.filter(m => !m.folder || m.folder === "");
    } else if (currentSelectedFolder && currentSelectedFolder !== "") {
        filteredMaps = maps.filter(m => m.folder === currentSelectedFolder);
    }

    let foundTarget = false;
    filteredMaps.forEach(m => {
        campaignMapsMeta.set(String(m.id), { id: m.id, name: m.name, folder: m.folder || "" });
        const opt = document.createElement('option');
        opt.value = m.id;
        if (!currentSelectedFolder && m.folder) {
            opt.textContent = `[${m.folder}] ${m.name}`;
        } else {
            opt.textContent = m.name;
        }
        select.appendChild(opt);
        if (targetToSelect && String(m.id) === String(targetToSelect)) {
            foundTarget = true;
        }
    });

    if (foundTarget && targetToSelect) {
        select.value = targetToSelect;
    } else {
        select.value = "";
    }

    updateLoadedMapIndicator();
}

document.getElementById('folder-select').addEventListener('change', (e) => {
    currentSelectedFolder = e.target.value;
    const campaignId = document.getElementById('campaign-select').value;
    if (campaignId) refreshMaps(campaignId);
});

document.getElementById('btn-new-folder').addEventListener('click', async () => {
    const campaignId = document.getElementById('campaign-select').value;
    if (!campaignId) return vttWarn('Seleziona prima una campagna!');
    const folderName = await vttPrompt('Nome della nuova cartella (es. "Valle delle Nebbie", "Terre di Confine"):');
    if (!folderName || !folderName.trim()) return;
    const trimmed = folderName.trim();
    try {
        await vttDB.addFolderToCampaign(campaignId, trimmed);
        currentSelectedFolder = trimmed;
        await refreshFolders(campaignId);
        await refreshMaps(campaignId);
    } catch (err) {
        console.error(err);
        vttWarn('Errore durante la creazione della cartella.');
    }
});

document.getElementById('btn-delete-folder').addEventListener('click', async () => {
    const campaignId = document.getElementById('campaign-select').value;
    if (!campaignId) return vttWarn('Seleziona prima una campagna!');
    if (!currentSelectedFolder || currentSelectedFolder === '__none__') {
        return vttWarn('Seleziona dal menu a tendina una cartella creata da te da eliminare (non puoi eliminare "Tutte le Mappe" o "Senza Cartella")!');
    }
    if (await vttConfirm(`Sei sicuro di voler eliminare la cartella "${currentSelectedFolder}"?\nLe mappe al suo interno NON verranno cancellate ma spostate in "Senza Cartella (Generale)".`, { danger: true })) {
        await vttDB.deleteFolderFromCampaign(campaignId, currentSelectedFolder);
        currentSelectedFolder = "";
        await refreshFolders(campaignId);
        await refreshMaps(campaignId);
    }
});


function getEngineMapState() {
    return {
        grid: engine.grid,
        tokens: engine.tokens.map(t => ({...t, imageObj: null})),
        secretTokens: (typeof getSerializedMapSecretTokens === 'function') ? getSerializedMapSecretTokens() : [],
        encounterGroups: (window.vttEncounterGroups && typeof window.vttEncounterGroups.serializeForMap === 'function') ? window.vttEncounterGroups.serializeForMap() : [],
        fogRooms: (window.vttFogRooms && typeof window.vttFogRooms.serializeForMap === 'function') ? window.vttFogRooms.serializeForMap() : [],
        progressClocks: (window.vttProgressClocks && typeof window.vttProgressClocks.serializeForMap === 'function') ? window.vttProgressClocks.serializeForMap() : [],
        sceneMode: (window.vttSceneMode && typeof window.vttSceneMode.serializeForMap === 'function') ? window.vttSceneMode.serializeForMap() : null,
        shapes: engine.shapes,
        initiative: engine.initiative,
        publicStrokes: engine.publicStrokes,
        privateStrokes: engine.privateStrokes,
        notes: engine.notes,
        fogBase64: engine.getFogBase64(),
        offsetX: engine.offsetX,
        offsetY: engine.offsetY,
        scale: engine.scale,
        sharedImageId: engine.sharedImageId || null
    };
}

async function performSaveNewMap() {
    const campaignId = document.getElementById('campaign-select')?.value;
    if (!campaignId) {
        vttWarn('Seleziona una campagna dal menu a tendina prima di salvare!');
        return false;
    }
    if (!currentMapBase64) {
        vttWarn('Devi caricare una mappa prima di poterla salvare!');
        return false;
    }

    const defaultName = currentLoadedMapName ? `${currentLoadedMapName} (Copia)` : 'Nuova Mappa';
    const name = await vttPrompt('Nome di questo nuovo salvataggio (es. "Taverna - Inizio Combattimento"):', defaultName);
    if (!name) return false;

    const state = getEngineMapState();
    const targetFolder = (currentSelectedFolder && currentSelectedFolder !== '__none__') ? currentSelectedFolder : "";
    const savedMap = await vttDB.saveMap(campaignId, name, currentMapBase64, state, null, targetFolder);
    currentLoadedMapId = savedMap.id;
    currentLoadedMapName = savedMap.name;
    await refreshMaps(campaignId, savedMap.id);
    markMapDirty(false);
    updateLoadedMapIndicator();
    if (typeof showToast === 'function') {
        const pfx = typeof window.t === 'function' ? window.t('💾 Nuova mappa salvata:') : '💾 Nuova mappa salvata:';
        showToast(`${pfx} "${savedMap.name}"` + (targetFolder ? ` (${targetFolder})` : ''));
    }
    return true;
}

async function performOverwriteMap() {
    const select = document.getElementById('map-select');
    
    // Se non c'è ancora una mappa caricata ma l'utente ne ha selezionata una dal menu a tendina
    if (!currentLoadedMapId && select && select.value) {
        const meta = campaignMapsMeta.get(String(select.value));
        if (meta) {
            currentLoadedMapId = meta.id;
            currentLoadedMapName = meta.name;
        }
    }

    if (!currentLoadedMapId) {
        return performSaveNewMap();
    }

    let campaignId = document.getElementById('campaign-select')?.value;
    const existingMap = await vttDB.getMap(currentLoadedMapId);
    if (existingMap && existingMap.campaignId) {
        campaignId = existingMap.campaignId;
    }
    if (!campaignId) {
        vttWarn('Seleziona una campagna!');
        return false;
    }
    if (!currentMapBase64) return false;

    const state = getEngineMapState();
    await vttDB.saveMap(campaignId, currentLoadedMapName, currentMapBase64, state, currentLoadedMapId);
    await refreshMaps(campaignId, currentLoadedMapId);
    markMapDirty(false);
    updateLoadedMapIndicator();
    const btn = document.getElementById('btn-save-map');
    if (btn) {
        const oldText = btn.innerText;
        btn.innerText = 'Salvato!';
        setTimeout(() => btn.innerText = oldText, 1500);
    }
    if (typeof showToast === 'function') {
        const pfx = typeof window.t === 'function' ? window.t('💾 Mappa salvata:') : '💾 Mappa salvata:';
        showToast(`${pfx} "${currentLoadedMapName}"`);
    }
    return true;
}

function checkUnsavedMapChanges(onProceed, onCancel = null) {
    if (!isMapDirty || !currentMapBase64) {
        onProceed();
        return;
    }

    const modal = document.getElementById('modal-unsaved-map');
    const textEl = document.getElementById('modal-unsaved-map-text');
    const btnOverwrite = document.getElementById('btn-unsaved-overwrite');
    const btnSaveNew = document.getElementById('btn-unsaved-save-new');
    const btnDiscard = document.getElementById('btn-unsaved-discard');
    const btnCancel = document.getElementById('btn-unsaved-cancel');

    if (!modal || !btnSaveNew || !btnDiscard || !btnCancel) {
        vttConfirm(`Ci sono modifiche non salvate alla mappa "${currentLoadedMapName || 'attuale'}"!\nVuoi salvare prima di procedere?`, { okLabel: 'Salva', cancelLabel: 'Non salvare' }).then(wantSave => {
            if (wantSave) {
                performOverwriteMap().then(saved => {
                    if (saved) onProceed();
                    else if (typeof onCancel === 'function') onCancel();
                });
            } else {
                markMapDirty(false);
                onProceed();
            }
        });
        return;
    }

    const mapName = currentLoadedMapName || 'Mappa attuale';
    if (currentLoadedMapId) {
        if (textEl) {
            textEl.innerHTML = `Ci sono modifiche non salvate su <b>"${mapName}"</b>.<br>Vuoi sovrascrivere il salvataggio esistente, salvarne una nuova copia o eliminare le modifiche?`;
        }
        if (btnOverwrite) {
            btnOverwrite.style.display = 'inline-block';
            btnOverwrite.innerHTML = `💾 Sovrascrivi "${mapName}"`;
        }
        if (btnSaveNew) {
            btnSaveNew.innerHTML = `➕ Salva come Nuova`;
        }
    } else {
        if (textEl) {
            textEl.innerHTML = `Questa mappa ha delle modifiche non salvate.<br>Vuoi salvarla come nuova mappa nella campagna prima di procedere?`;
        }
        if (btnOverwrite) {
            btnOverwrite.style.display = 'none';
        }
        if (btnSaveNew) {
            btnSaveNew.innerHTML = `💾 Salva Nuova Mappa`;
        }
    }

    modal.style.display = 'flex';

    const cleanup = () => {
        modal.style.display = 'none';
        if (btnOverwrite) btnOverwrite.onclick = null;
        btnSaveNew.onclick = null;
        btnDiscard.onclick = null;
        btnCancel.onclick = null;
    };

    if (btnOverwrite) {
        btnOverwrite.onclick = async () => {
            cleanup();
            const saved = await performOverwriteMap();
            if (saved) {
                onProceed();
            } else if (typeof onCancel === 'function') {
                onCancel();
            }
        };
    }

    btnSaveNew.onclick = async () => {
        cleanup();
        const saved = await performSaveNewMap();
        if (saved) {
            onProceed();
        } else if (typeof onCancel === 'function') {
            onCancel();
        }
    };

    btnDiscard.onclick = () => {
        cleanup();
        markMapDirty(false);
        onProceed();
    };

    btnCancel.onclick = () => {
        cleanup();
        if (typeof onCancel === 'function') {
            onCancel();
        }
    };
}

document.getElementById('btn-save-new-map').addEventListener('click', async () => {
    await performSaveNewMap();
});

document.getElementById('btn-save-map').addEventListener('click', async () => {
    await performOverwriteMap();
});

document.getElementById('btn-load-map').addEventListener('click', async () => {
    const select = document.getElementById('map-select');
    const targetMapId = select ? select.value : null;
    if (!targetMapId) return vttWarn('Seleziona una mappa da caricare!');
    
    // Se la mappa selezionata è già quella attualmente caricata e non ci sono modifiche non salvate
    if (targetMapId === currentLoadedMapId && !isMapDirty) {
        return;
    }

    const prevMapId = currentLoadedMapId;

    checkUnsavedMapChanges(async () => {
        const mapData = await vttDB.getMap(targetMapId);
        if (!mapData) return vttWarn('Impossibile leggere la mappa dal database.');
        
        isSuppressingDirty = true;
        currentLoadedMapId = mapData.id;
        currentLoadedMapName = mapData.name;
        if (select) {
            select.value = mapData.id;
        }
        updateLoadedMapIndicator();
        
        currentMapBase64 = mapData.mapImageBase64;
        const state = mapData.state;

        const img = new Image();
        img.onload = () => {
            gridResizeBaseline = null;
            engine.setMap(img);
            
            engine.grid = state.grid || engine.grid;
            if (engine.grid.opacity === undefined || engine.grid.opacity === null) {
                engine.grid.opacity = 1;
            }
            if (state.grid) {
                document.getElementById('grid-size').value = state.grid.size;
                if (document.getElementById('grid-size-slider')) document.getElementById('grid-size-slider').value = state.grid.size;
                document.getElementById('grid-color').value = state.grid.color;
                document.getElementById('grid-glow').value = state.grid.glow;
                const opacityPct = Math.round(Math.max(0, Math.min(1, Number(engine.grid.opacity))) * 100);
                if (document.getElementById('grid-opacity')) document.getElementById('grid-opacity').value = opacityPct;
                if (document.getElementById('grid-opacity-slider')) document.getElementById('grid-opacity-slider').value = opacityPct;
                if (document.getElementById('grid-opacity-val')) document.getElementById('grid-opacity-val').textContent = `${opacityPct}%`;
            }
            engine.publicStrokes = state.publicStrokes || [];
            engine.privateStrokes = state.privateStrokes || [];
            engine.shapes = state.shapes || [];
            engine.notes = state.notes || [];
            engine.offsetX = state.offsetX || 0;
            engine.offsetY = state.offsetY || 0;
            engine.scale = state.scale || 1;
            engine.updateWorkspaceTransform();

            if (state.fogBase64) {
                engine.applyFogImage(state.fogBase64);
                setTimeout(() => { syncFog(); }, 150);
            } else {
                engine.clearFog();
                syncFog();
            }

            const finishLoadingMap = () => {
                // Prima i token dell'Area Segreta di questa mappa: così i PG parcheggiati non vengono riportati in mappa
                if (typeof loadMapSecretTokensFromState === 'function') {
                    loadMapSecretTokensFromState(state.secretTokens);
                }
                if (window.vttEncounterGroups && typeof window.vttEncounterGroups.loadFromMap === 'function') {
                    window.vttEncounterGroups.loadFromMap(state.encounterGroups);
                }
                if (window.vttFogRooms && typeof window.vttFogRooms.loadFromMap === 'function') {
                    window.vttFogRooms.loadFromMap(state.fogRooms);
                }
                if (window.vttProgressClocks && typeof window.vttProgressClocks.loadFromMap === 'function') {
                    window.vttProgressClocks.loadFromMap(state.progressClocks);
                }
                if (window.vttSceneMode && typeof window.vttSceneMode.loadFromMap === 'function') {
                    window.vttSceneMode.loadFromMap(state.sceneMode);
                }
                syncCampaignPlayerCharactersToMap();
                if (typeof rescueOutOfBoundsTokens === 'function') {
                    rescueOutOfBoundsTokens();
                }
                engine.renderAll();
                syncState(true, true);
                if (typeof tokenPanel !== 'undefined' && tokenPanel && tokenPanel.style.display !== 'none') {
                    updateMapTokensGallery();
                }
                isSuppressingDirty = false;
                markMapDirty(false);
                updateLoadedMapIndicator();
                if (select) {
                    select.value = mapData.id;
                }
            };

            if (state.tokens && state.tokens.length > 0) {
                engine.tokens = []; // svuota i token vecchi
                let loadedTokensCount = 0;
                const totalToLoad = state.tokens.length;
                const finalizeLoadedTokens = () => {
                    loadedTokensCount++;
                    if (loadedTokensCount === totalToLoad) {
                        finishLoadingMap();
                    }
                };
                state.tokens.forEach(t => {
                    if (t.statblock && t.statblock._raw && t.statblock._raw.tokenSrc) {
                        delete t.statblock._raw.tokenSrc;
                    }
                    const tImg = new Image();
                    tImg.onload = () => {
                        t.imageObj = tImg;
                        getOrCompressTokenSrc(t);
                        engine.tokens.push(t);
                        finalizeLoadedTokens();
                    };
                    tImg.onerror = () => {
                        engine.tokens.push(t);
                        finalizeLoadedTokens();
                    };
                    tImg.src = t.src;
                });
            } else {
                engine.tokens = [];
                finishLoadingMap();
            }
            
            network.send({ type: 'MAP_UPDATE', payload: getNetworkMapPayload() });
            if (typeof showToast === 'function') {
                const pfx = typeof window.t === 'function' ? window.t('🗺️ Mappa caricata:') : '🗺️ Mappa caricata:';
                showToast(`${pfx} "${mapData.name}"`);
            }
        };
        img.src = currentMapBase64;
    }, () => {
        if (select && prevMapId) {
            select.value = prevMapId;
        }
    });
});

// -- EXPORT / IMPORT --
document.getElementById('btn-export-campaign').addEventListener('click', async () => {
    const id = document.getElementById('campaign-select').value;
    if (!id) return vttWarn('Seleziona una campagna da esportare!');

    const data = await vttDB.exportCampaign(id);
    if (window.vttExport && typeof window.vttExport.openCampaignExport === 'function') {
        window.vttExport.openCampaignExport(data);
        return;
    }
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `VTT_Campagna_${data.campaign.name.replace(/\s+/g, '_')}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
});

const btnPasteImportCampaign = document.getElementById('btn-paste-import-campaign');
if (btnPasteImportCampaign) {
    btnPasteImportCampaign.addEventListener('click', () => {
        if (window.vttExport && typeof window.vttExport.openCampaignPasteImport === 'function') {
            window.vttExport.openCampaignPasteImport(async (data) => {
                await vttDB.importCampaign(data);
                vttNotify('Campagna importata con successo!');
                refreshCampaigns();
            });
        }
    });
}

document.getElementById('import-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = async (ev) => {
            try {
                const data = JSON.parse(ev.target.result);
                await vttDB.importCampaign(data);
                vttNotify('Campagna importata con successo!');
                refreshCampaigns();
            } catch (err) {
                vttWarn('Errore durante l\'importazione. Il file selezionato non è valido.');
                console.error(err);
            }
        };
        reader.readAsText(file);
    }
    e.target.value = ''; // reseta l'input
});

document.getElementById('btn-delete-map').addEventListener('click', async () => {
    const select = document.getElementById('map-select');
    const id = select.value;
    if (!id) return vttWarn('Seleziona una mappa da eliminare!');
    if (await vttConfirm('Sei sicuro di voler eliminare questa mappa?', { danger: true })) {
        await vttDB.deleteMap(id);
        if (currentLoadedMapId === id) {
            currentLoadedMapId = null;
            currentLoadedMapName = "";
            markMapDirty(false);
        }
        await refreshMaps(document.getElementById('campaign-select').value, (currentLoadedMapId || ""));
        updateLoadedMapIndicator();
    }
});

document.getElementById('btn-move-map').addEventListener('click', async () => {
    const campaignId = document.getElementById('campaign-select').value;
    const select = document.getElementById('map-select');
    const mapId = select.value;
    if (!campaignId || !mapId) return vttWarn('Seleziona prima una mappa dal menu a tendina da spostare!');

    const campaign = await vttDB.getCampaign(campaignId);
    const folders = (campaign && Array.isArray(campaign.folders)) ? campaign.folders : [];

    let promptMsg = "Sposta la mappa selezionata in una cartella:\n\n";
    promptMsg += "0. [Senza cartella - Generale]\n";
    folders.forEach((f, idx) => {
        promptMsg += `${idx + 1}. ${f}\n`;
    });
    promptMsg += "\nInserisci il numero della cartella (es. 1) oppure scrivi direttamente il nome:";

    const choice = await vttPrompt(promptMsg);
    if (choice === null) return;

    const trimmed = choice.trim();
    let targetFolder = "";

    if (trimmed === "" || trimmed === "0" || trimmed.toLowerCase() === "nessuna") {
        targetFolder = "";
    } else {
        const num = parseInt(trimmed, 10);
        if (!isNaN(num) && num >= 1 && num <= folders.length) {
            targetFolder = folders[num - 1];
        } else {
            const found = folders.find(f => f.toLowerCase() === trimmed.toLowerCase());
            if (found) {
                targetFolder = found;
            } else {
                if (await vttConfirm(`La cartella "${trimmed}" non esiste ancora. Vuoi crearla e spostare qui la mappa?`, { okLabel: 'Conferma' })) {
                    await vttDB.addFolderToCampaign(campaignId, trimmed);
                    targetFolder = trimmed;
                    await refreshFolders(campaignId);
                } else {
                    return;
                }
            }
        }
    }

    await vttDB.updateMapFolder(mapId, targetFolder);
    await refreshMaps(campaignId, mapId);
    vttNotify(`Mappa spostata con successo ${targetFolder ? `nella cartella "${targetFolder}"` : 'in "Senza Cartella (Generale)"'}!`);
});

// Gestione Ancoraggio Oggetti alla Griglia
const cbGridAnchor = document.getElementById('grid-anchor-objects');
const cbMapGridAnchor = document.getElementById('map-grid-anchor-objects');

function syncGridAnchorCheckboxes(val) {
    if (cbGridAnchor) cbGridAnchor.checked = val;
    if (cbMapGridAnchor) cbMapGridAnchor.checked = val;
}
if (cbGridAnchor) {
    cbGridAnchor.addEventListener('change', (e) => syncGridAnchorCheckboxes(e.target.checked));
}
if (cbMapGridAnchor) {
    cbMapGridAnchor.addEventListener('change', (e) => syncGridAnchorCheckboxes(e.target.checked));
}

let gridResizeBaseline = null;

function rescueOutOfBoundsTokens() {
    if (!engine || !engine.mapImage || !engine.mapImage.width || !engine.mapImage.height) return false;
    const mapW = engine.mapImage.width;
    const mapH = engine.mapImage.height;
    const gSize = Math.max(10, engine.grid.size || 50);
    const effOffsetX = (engine.grid.offsetX || 0) % gSize;
    const effOffsetY = (engine.grid.offsetY || 0) % gSize;
    let rescuedAny = false;

    const outTokens = (engine.tokens || []).filter(t => {
        const tw = t.width || gSize;
        const th = t.height || gSize;
        return (
            isNaN(t.x) || isNaN(t.y) ||
            t.x < -tw * 0.4 || t.y < -th * 0.4 ||
            t.x > mapW - tw * 0.2 || t.y > mapH - th * 0.2
        );
    });

    if (outTokens.length > 0) {
        let maxRatioX = 1;
        let maxRatioY = 1;
        outTokens.forEach(t => {
            if (!isNaN(t.x) && t.x > mapW * 0.85) maxRatioX = Math.max(maxRatioX, (t.x + (t.width || gSize)) / (mapW * 0.85));
            if (!isNaN(t.y) && t.y > mapH * 0.85) maxRatioY = Math.max(maxRatioY, (t.y + (t.height || gSize)) / (mapH * 0.85));
        });
        const scaleBack = Math.max(maxRatioX, maxRatioY);
        const occupied = new Set();
        (engine.tokens || []).forEach(t => {
            if (!outTokens.includes(t)) {
                occupied.add(`${Math.round(t.x)},${Math.round(t.y)}`);
            }
        });

        outTokens.forEach((t, idx) => {
            const mult = t.sizeMultiplier || 1;
            t.width = gSize * mult;
            t.height = gSize * mult;
            const maxX = Math.max(0, mapW - t.width);
            const maxY = Math.max(0, mapH - t.height);

            let rx = isNaN(t.x) ? (mapW / 2) : (scaleBack > 1.05 && t.x > 0 ? t.x / scaleBack : t.x);
            let ry = isNaN(t.y) ? (mapH / 2) : (scaleBack > 1.05 && t.y > 0 ? t.y / scaleBack : t.y);
            rx = Math.round((rx - effOffsetX) / gSize) * gSize + effOffsetX;
            ry = Math.round((ry - effOffsetY) / gSize) * gSize + effOffsetY;
            rx = Math.max(0, Math.min(maxX, rx));
            ry = Math.max(0, Math.min(maxY, ry));

            let key = `${Math.round(rx)},${Math.round(ry)}`;
            if (occupied.has(key)) {
                let found = false;
                for (let radius = 1; radius <= 15 && !found; radius++) {
                    for (let dy = -radius; dy <= radius && !found; dy++) {
                        for (let dx = -radius; dx <= radius && !found; dx++) {
                            if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) continue;
                            const cx = Math.max(0, Math.min(maxX, rx + dx * gSize));
                            const cy = Math.max(0, Math.min(maxY, ry + dy * gSize));
                            const cKey = `${Math.round(cx)},${Math.round(cy)}`;
                            if (!occupied.has(cKey)) {
                                rx = cx;
                                ry = cy;
                                key = cKey;
                                found = true;
                            }
                        }
                    }
                }
            }
            occupied.add(key);
            t.x = rx;
            t.y = ry;
            t._baseMapX = rx;
            t._baseMapY = ry;
            t._lastGridResizeX = rx;
            t._lastGridResizeY = ry;
            rescuedAny = true;
        });
    }

    (engine.shapes || []).forEach(s => {
        if (engine.clampShapePosition) {
            const ox = s.x, oy = s.y;
            engine.clampShapePosition(s);
            if (s.x !== ox || s.y !== oy) {
                s._baseMapX = s.x;
                s._baseMapY = s.y;
                s._lastGridResizeX = s.x;
                s._lastGridResizeY = s.y;
                rescuedAny = true;
            }
        }
    });

    (engine.notes || []).forEach(n => {
        if (isNaN(n.x) || isNaN(n.y) || n.x < 10 || n.y < 10 || n.x > mapW - 10 || n.y > mapH - 10) {
            n.x = Math.max(20, Math.min(mapW - 20, isNaN(n.x) ? mapW / 2 : n.x));
            n.y = Math.max(20, Math.min(mapH - 20, isNaN(n.y) ? mapH / 2 : n.y));
            n._baseMapX = n.x;
            n._baseMapY = n.y;
            n._lastGridResizeX = n.x;
            n._lastGridResizeY = n.y;
            rescuedAny = true;
        }
    });

    return rescuedAny;
}
window.rescueOutOfBoundsTokens = rescueOutOfBoundsTokens;

function createGridResizeBaseline() {
    return { active: true };
}

function updateGridAppearance() {
    const colorEl = document.getElementById('grid-color');
    const glowEl = document.getElementById('grid-glow');
    const opacityEl = document.getElementById('grid-opacity');

    if (colorEl) engine.grid.color = colorEl.value;
    if (glowEl) engine.grid.glow = glowEl.value;
    if (opacityEl) {
        const pct = Math.max(0, Math.min(100, isNaN(parseFloat(opacityEl.value)) ? 100 : parseFloat(opacityEl.value)));
        engine.grid.opacity = pct / 100;
        const badgeEl = document.getElementById('grid-opacity-val');
        if (badgeEl) badgeEl.textContent = `${Math.round(pct)}%`;
    }

    engine.renderAll();
    if (currentMapBase64) markMapDirty(true);
    if (Date.now() - (window.lastGridSizeSync || 0) > 60) {
        window.lastGridSizeSync = Date.now();
        syncState();
    }
}

function updateGrid() {
    const sizeEl = document.getElementById('grid-size');
    const rawSize = sizeEl ? parseInt(sizeEl.value, 10) : 50;
    if (isNaN(rawSize) || rawSize < 10) return;
    const newSize = Math.max(10, Math.min(300, rawSize));

    const colorEl = document.getElementById('grid-color');
    const glowEl = document.getElementById('grid-glow');
    const opacityEl = document.getElementById('grid-opacity');
    if (colorEl) engine.grid.color = colorEl.value;
    if (glowEl) engine.grid.glow = glowEl.value;
    if (opacityEl) {
        const pct = Math.max(0, Math.min(100, isNaN(parseFloat(opacityEl.value)) ? 100 : parseFloat(opacityEl.value)));
        engine.grid.opacity = pct / 100;
    }

    const mapW = (engine.mapImage && engine.mapImage.width) ? engine.mapImage.width : 0;
    const mapH = (engine.mapImage && engine.mapImage.height) ? engine.mapImage.height : 0;

    // Preserva le coordinate reali sulla mappa (_baseMapX, _baseMapY) prima di cambiare engine.grid.size
    // così qualsiasi variazione (anche con gap enorme 300px <-> 10px) mantiene i token dentro la mappa
    // e riportando la griglia al valore originale i token tornano esattamente al pixel di partenza!
    (engine.tokens || []).forEach(t => {
        if (t._baseMapX === undefined || t._lastGridResizeX === undefined ||
            Math.abs(t.x - t._lastGridResizeX) > 0.5 || Math.abs(t.y - t._lastGridResizeY) > 0.5) {
            t._baseMapX = t.x;
            t._baseMapY = t.y;
        }
    });

    engine.grid.size = newSize;

    const isAnchor = document.getElementById('grid-anchor-objects')?.checked !== false;
    const effNewOffsetX = (engine.grid.offsetX || 0) % newSize;
    const effNewOffsetY = (engine.grid.offsetY || 0) % newSize;

    (engine.tokens || []).forEach(t => {
        const mult = t.sizeMultiplier || 1;
        t.width = newSize * mult;
        t.height = newSize * mult;
        if (t.aura && t.aura.radiusFt !== undefined) {
            t.aura.sizePx = (Number(t.aura.radiusFt) / 5) * newSize;
        }

        let nx = t._baseMapX !== undefined ? t._baseMapX : t.x;
        let ny = t._baseMapY !== undefined ? t._baseMapY : t.y;

        if (isAnchor) {
            nx = Math.round((nx - effNewOffsetX) / newSize) * newSize + effNewOffsetX;
            ny = Math.round((ny - effNewOffsetY) / newSize) * newSize + effNewOffsetY;
        }

        if (mapW > 0 && mapH > 0) {
            const maxX = Math.max(0, mapW - t.width);
            const maxY = Math.max(0, mapH - t.height);
            nx = Math.max(0, Math.min(maxX, nx));
            ny = Math.max(0, Math.min(maxY, ny));
        }

        t.x = nx;
        t.y = ny;
        t._lastGridResizeX = nx;
        t._lastGridResizeY = ny;
    });

    engine.renderAll();
    if (Date.now() - (window.lastGridSizeSync || 0) > 60) {
        window.lastGridSizeSync = Date.now();
        syncState();
    }
}

function finalizeGridResize() {
    if (gridResizeBaseline) {
        gridResizeBaseline = null;
    }
    if (currentMapBase64) markMapDirty(true);
    syncState(true);
}

const gridSizeInput = document.getElementById('grid-size');
const gridSizeSlider = document.getElementById('grid-size-slider');

if (gridSizeSlider) {
    gridSizeSlider.addEventListener('pointerdown', () => {
        gridResizeBaseline = createGridResizeBaseline();
    });
    gridSizeSlider.addEventListener('input', (e) => {
        if (gridSizeInput) gridSizeInput.value = e.target.value;
        updateGrid();
    });
    gridSizeSlider.addEventListener('change', finalizeGridResize);
    gridSizeSlider.addEventListener('pointerup', finalizeGridResize);
}

if (gridSizeInput) {
    gridSizeInput.addEventListener('focus', () => {
        gridResizeBaseline = createGridResizeBaseline();
    });
    gridSizeInput.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10);
        if (!isNaN(val) && val >= 10) {
            if (gridSizeSlider) gridSizeSlider.value = Math.min(300, val);
            updateGrid();
        }
    });
    gridSizeInput.addEventListener('change', (e) => {
        let val = parseInt(e.target.value, 10);
        if (isNaN(val) || val < 10) val = 10;
        if (val > 300) val = 300;
        e.target.value = val;
        if (gridSizeSlider) gridSizeSlider.value = val;
        updateGrid();
        finalizeGridResize();
    });
    gridSizeInput.addEventListener('blur', finalizeGridResize);
}

const gridOpacityInput = document.getElementById('grid-opacity');
const gridOpacitySlider = document.getElementById('grid-opacity-slider');

if (gridOpacitySlider) {
    gridOpacitySlider.addEventListener('input', (e) => {
        if (gridOpacityInput) gridOpacityInput.value = e.target.value;
        updateGridAppearance();
    });
    gridOpacitySlider.addEventListener('change', () => syncState(true));
}

if (gridOpacityInput) {
    gridOpacityInput.addEventListener('input', (e) => {
        let val = parseFloat(e.target.value);
        if (!isNaN(val)) {
            val = Math.max(0, Math.min(100, val));
            if (gridOpacitySlider) gridOpacitySlider.value = val;
            updateGridAppearance();
        }
    });
    gridOpacityInput.addEventListener('change', (e) => {
        let val = parseFloat(e.target.value);
        if (isNaN(val) || val < 0) val = 0;
        if (val > 100) val = 100;
        e.target.value = Math.round(val);
        if (gridOpacitySlider) gridOpacitySlider.value = Math.round(val);
        updateGridAppearance();
        syncState(true);
    });
}

document.getElementById('grid-color').addEventListener('input', updateGridAppearance);
document.getElementById('grid-glow').addEventListener('change', updateGridAppearance);

function updateToolControlsVisibility() {
    const fogControls = document.getElementById('fog-brush-controls');
    if (fogControls) fogControls.style.display = currentTool.startsWith('fog-') ? 'block' : 'none';
    const gridControls = document.getElementById('grid-align-controls');
    if (gridControls) gridControls.style.display = currentTool === 'move-grid' ? 'block' : 'none';
    const activeToolLabel = document.getElementById('active-tool-name');
    if (activeToolLabel) {
        const activeBtn = document.querySelector(`.tool-btn[data-tool="${currentTool}"]`);
        const rawLabel = (activeBtn && activeBtn.dataset.toolLabel) ? activeBtn.dataset.toolLabel : 'Muovi/Seleziona';
        activeToolLabel.setAttribute('data-i18n', rawLabel);
        activeToolLabel.textContent = (typeof window.t === 'function') ? window.t(rawLabel) : rawLabel;
    }
}

document.querySelectorAll('.tool-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tool-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentTool = btn.dataset.tool;

        updateToolControlsVisibility();
        if (!currentTool.startsWith('fog-')) {
            engine.brushPreview = null;
            engine.renderAll();
        }
    });
});

document.getElementById('btn-reset-fog').addEventListener('click', () => {
    if (window.vttUndo) window.vttUndo.recordFullFog('Copri Nebbia', () => engine.resetFog());
    else engine.resetFog();
    syncFog();
    markMapDirty(true);
});

document.getElementById('btn-remove-fog').addEventListener('click', () => {
    if (window.vttUndo) window.vttUndo.recordFullFog('Via Nebbia', () => engine.clearFog());
    else engine.clearFog();
    syncFog();
    markMapDirty(true);
});

document.getElementById('btn-clear-drawings-pub').addEventListener('click', () => {
    if (window.vttUndo) window.vttUndo.recordClear('public', engine.publicStrokes || []);
    engine.publicStrokes = [];
    engine.renderAll();
    syncState(true);
    markMapDirty(true);
    if (isViewSyncActive) {
        sendViewSync(true);
    }
});
document.getElementById('btn-clear-drawings-priv').addEventListener('click', () => {
    if (window.vttUndo) window.vttUndo.recordClear('private', engine.privateStrokes || []);
    engine.privateStrokes = [];
    engine.renderAll();
    markMapDirty(true);
    if (isViewSyncActive) {
        sendViewSync(true);
    }
});

// -- SISTEMA LIBRERIA TOKEN OTTIMIZZATO --

function resizeTokenImage(fileOrBlob, maxDim = 256) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(fileOrBlob);
        img.onload = () => {
            URL.revokeObjectURL(url);
            let w = img.width;
            let h = img.height;
            if (w > maxDim || h > maxDim) {
                if (w > h) {
                    h = Math.round((h * maxDim) / w);
                    w = maxDim;
                } else {
                    w = Math.round((w * maxDim) / h);
                    h = maxDim;
                }
            }
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            let out = canvas.toDataURL('image/webp', 0.85);
            if (!out || !out.startsWith('data:image/webp')) out = canvas.toDataURL('image/png');
            resolve(out);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("Errore caricamento immagine"));
        };
        img.src = url;
    });
}

const TOKEN_CATEGORIES = ['mostri', 'png', 'personaggi', 'vari', 'evocazioni'];
let currentTokenCategory = 'all';

function getCategoryMeta(cat) {
    switch (cat) {
        case 'png': return { id: 'png', icon: '🧑', label: 'PNG', bg: '#ef6c00' };
        case 'personaggi': return { id: 'personaggi', icon: '🛡️', label: 'Personaggi', bg: '#1565c0' };
        case 'vari': return { id: 'vari', icon: '📦', label: 'Vari', bg: '#6a1b9a' };
        case 'evocazioni': return { id: 'evocazioni', icon: '✨', label: 'Evocazioni', bg: '#4a148c' };
        case 'mostri':
        default:
            return { id: 'mostri', icon: '👹', label: 'Mostri', bg: '#c62828' };
    }
}

function inferTokenCategory(t) {
    if (!t) return 'mostri';
    // Evocazioni / evocati hanno priorità assoluta di categoria
    if (t.isEvocation || t.category === 'evocazioni') return 'evocazioni';
    // Statblock da mostro ha priorità: è SEMPRE un mostro/creatura (anche se controllato o assegnato a un giocatore!)
    if (t.statblock) return 'mostri';
    // PNG e Vari scelti a mano restano tali anche con una scheda (alleati comandati dai giocatori)
    if (t.category === 'png' || t.category === 'vari') return t.category;
    // Scheda giocatore ha priorità per i PG
    if (t.pcSheet) return 'personaggi';
    if (t.category && TOKEN_CATEGORIES.includes(t.category)) return t.category;
    if (getTokenOwners(t).length > 0) return 'personaggi';
    if (savedTokensLibrary && savedTokensLibrary.length > 0 && t.src) {
        const libMatch = savedTokensLibrary.find(x => x.src === t.src);
        if (libMatch && libMatch.category && TOKEN_CATEGORIES.includes(libMatch.category)) {
            return libMatch.category;
        }
    }
    return 'mostri';
}

function detectCategoryFromFilePath(file) {
    const pathStr = ((file && (file.webkitRelativePath || file.name)) || '').toLowerCase();
    if (/(^|[\/\\_\-\s])(pg|personaggi|personaggio|pc|players|eroi|party)([\/\\_\-\s]|$)/.test(pathStr)) return 'personaggi';
    if (/(^|[\/\\_\-\s])(png|npc|npcs|alleati|cittadini)([\/\\_\-\s]|$)/.test(pathStr)) return 'png';
    if (/(^|[\/\\_\-\s])(vari|varie|misc|oggetti|props|trappole)([\/\\_\-\s]|$)/.test(pathStr)) return 'vari';
    if (/(^|[\/\\_\-\s])(mostri|mostro|monsters|monster|nemici|boss)([\/\\_\-\s]|$)/.test(pathStr)) return 'mostri';
    if (currentTokenCategory && currentTokenCategory !== 'all') return currentTokenCategory;
    const uploadSel = document.getElementById('token-upload-category');
    return (uploadSel && TOKEN_CATEGORIES.includes(uploadSel.value)) ? uploadSel.value : 'mostri';
}

function getCleanTemplateName(rawName, category) {
    const withoutExt = String(rawName || 'Token').replace(/\.[^/.]+$/, "").trim() || 'Token';
    if (category === 'personaggi' || category === 'png') {
        return withoutExt.replace(/\s+1$/, '').trim() || withoutExt;
    }
    return withoutExt.replace(/\s+\d+$/, '').trim() || withoutExt;
}

function scheduleSaveCampaignTokens() {
    if (campaignTokensSaveTimer) clearTimeout(campaignTokensSaveTimer);
    campaignTokensSaveTimer = setTimeout(async () => {
        campaignTokensSaveTimer = null;
        const campId = document.getElementById('campaign-select')?.value || localStorage.getItem('vtt_last_campaign_id') || '';
        if (campId) {
            try {
                await vttDB.saveCampaignTokens(campId, currentCampaignTokens);
            } catch (e) {
                console.warn("Salvataggio token campagna:", e);
            }
        }
        try {
            // Evita di saturare il DOM storage e la RAM con stringhe base64: salva solo i metadati leggeri
            const lightList = currentCampaignTokens.slice(0, 50).map(t => ({
                id: t.id,
                name: t.name,
                category: t.category,
                sizeMultiplier: t.sizeMultiplier,
                hpMax: t.hpMax,
                ac: t.ac
            }));
            localStorage.setItem('vtt_default_campaign_tokens_meta', JSON.stringify(lightList));
            localStorage.removeItem('vtt_default_campaign_tokens');
        } catch (e) {}
    }, 180);
}

function upsertTokenInCampaign(token, skipGalleryRefresh = false) {
    if (!token || !token.src) return null;
    if (token.isEvocation || token.category === 'evocazioni') return null; // Non inquinare la libreria permanente di campagna con evocazioni temporanee
    const activeCamp = currentCampaignId || document.getElementById('campaign-select')?.value || '';
    if (!activeCamp) return null; // Non salvare nei token di campagna se nessuna campagna è attiva
    const cat = inferTokenCategory(token);
    const cleanName = getCleanTemplateName(token.name || token.originalName || 'Token', cat);
    const cleanSrc = getOrCompressTokenSrc(token) || token.src;
    const ownersList = getTokenOwners(token);

    let existing = currentCampaignTokens.find(x => x.src === cleanSrc || x.src === token.src);
    if (!existing && (cat === 'personaggi' || cat === 'png')) {
        existing = currentCampaignTokens.find(x => (x.category === cat) && x.name && x.name.toLowerCase() === cleanName.toLowerCase());
    }

    if (existing) {
        existing.name = cleanName;
        existing.src = cleanSrc;
        existing.category = cat;
        if (token.hpMax !== undefined && token.hpMax > 0) existing.hpMax = token.hpMax;
        if (token.hpCurrent !== undefined) existing.hpCurrent = token.hpCurrent;
        if (token.ac !== undefined && token.ac > 0) existing.ac = token.ac;
        if (token.sizeMultiplier) existing.sizeMultiplier = token.sizeMultiplier;
        if (ownersList.length > 0 || token.owners !== undefined) {
            existing.owners = ownersList;
            existing.owner = ownersList[0] || '';
        }
        if (token.nameVisibility) existing.nameVisibility = token.nameVisibility;
        if (token.hpVisibleToPlayers !== undefined) existing.hpVisibleToPlayers = token.hpVisibleToPlayers;
        if (token.adventureJournal !== undefined) {
            existing.adventureJournal = token.adventureJournal;
        }
        if (token.statblock) {
            const stCopy = JSON.parse(JSON.stringify(token.statblock));
            if (stCopy._raw && stCopy._raw.tokenSrc) delete stCopy._raw.tokenSrc;
            existing.statblock = stCopy;
        }
        if (token.pcSheet) {
            existing.pcSheet = JSON.parse(JSON.stringify(token.pcSheet));
        }
        existing.campaignId = activeCamp;
    } else {
        let stCopy = null;
        if (token.statblock) {
            stCopy = JSON.parse(JSON.stringify(token.statblock));
            if (stCopy._raw && stCopy._raw.tokenSrc) delete stCopy._raw.tokenSrc;
        }
        const pcCopy = token.pcSheet ? JSON.parse(JSON.stringify(token.pcSheet)) : null;
        existing = {
            id: 'token_c_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
            name: cleanName,
            src: cleanSrc,
            category: cat,
            hpMax: token.hpMax || 0,
            hpCurrent: token.hpCurrent !== undefined ? token.hpCurrent : (token.hpMax || 0),
            ac: token.ac || 10,
            sizeMultiplier: token.sizeMultiplier || 1,
            owners: ownersList,
            owner: ownersList[0] || '',
            nameVisibility: token.nameVisibility || 'all',
            hpVisibleToPlayers: token.hpVisibleToPlayers !== false,
            statblock: stCopy,
            pcSheet: pcCopy,
            adventureJournal: token.adventureJournal || '',
            campaignId: activeCamp
        };
        currentCampaignTokens.push(existing);
    }

    scheduleSaveCampaignTokens();
    if (!skipGalleryRefresh && typeof tokenPanel !== 'undefined' && tokenPanel && tokenPanel.style.display !== 'none' && currentTokenTab === 'map') {
        updateMapTokensGallery();
    }
    return existing;
}
window.upsertTokenInCampaign = upsertTokenInCampaign;

// --- Modifiche digitate nel pannello token (nome, PV, PV temp, CA) ---
// Il valore va subito nel token e nel tracker e la mappa si ridisegna 1 volta per frame; la copia nei token
// della Campagna (upsert con copie profonde) e l'invio ai giocatori partono dopo 300 ms di pausa o all'uscita
// dal campo. Prima: a ogni tasto upsert + tracker (che rifaceva renderAll+syncState) + renderAll + syncState.
const _tokenFieldEdits = { tokens: new Map(), timer: null, trackerRaf: false };
function queueTokenFieldEdit(tokens, opts) {
    (tokens || []).forEach(t => { if (t && t.id) _tokenFieldEdits.tokens.set(t.id, t); });
    if (opts && opts.tracker && typeof renderTrackerList === 'function' && !_tokenFieldEdits.trackerRaf) {
        _tokenFieldEdits.trackerRaf = true;
        requestAnimationFrame(() => {
            _tokenFieldEdits.trackerRaf = false;
            renderTrackerList({ skipRenderAndSync: true });
        });
    }
    engine.requestTokenLayerRender();
    if (_tokenFieldEdits.timer) clearTimeout(_tokenFieldEdits.timer);
    _tokenFieldEdits.timer = setTimeout(flushTokenFieldEdits, 300);
}
function flushTokenFieldEdits() {
    if (_tokenFieldEdits.timer) { clearTimeout(_tokenFieldEdits.timer); _tokenFieldEdits.timer = null; }
    if (_tokenFieldEdits.tokens.size === 0) return false;
    const list = Array.from(_tokenFieldEdits.tokens.values());
    _tokenFieldEdits.tokens.clear();
    // Solo token ancora sulla mappa: un token rimosso nel frattempo non deve ricomparire nei token della Campagna
    list.forEach(t => { if (engine.tokens.includes(t)) upsertTokenInCampaign(t); });
    syncState();
    return true;
}
window.flushTokenFieldEdits = flushTokenFieldEdits;

// Scrive SUBITO i token della Campagna se un salvataggio e' in attesa (cambio campagna, chiusura pagina):
// il timer di 180 ms leggerebbe la campagna gia' cambiata e i token gia' sostituiti.
function flushCampaignTokensSaveNow(campId) {
    if (!campaignTokensSaveTimer) return false;
    clearTimeout(campaignTokensSaveTimer);
    campaignTokensSaveTimer = null;
    const id = campId || currentCampaignId || document.getElementById('campaign-select')?.value || '';
    if (!id) return false;
    try { vttDB.saveCampaignTokens(id, currentCampaignTokens.slice()).catch(e => console.warn('Salvataggio token campagna:', e)); } catch (e) { console.warn('Salvataggio token campagna:', e); }
    return true;
}
window.flushCampaignTokensSaveNow = flushCampaignTokensSaveNow;
function flushPendingTokenSaves() {
    flushTokenFieldEdits();
    flushCampaignTokensSaveNow();
}
window.addEventListener('pagehide', flushPendingTokenSaves);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushPendingTokenSaves(); });

document.getElementById('campaign-system-select')?.addEventListener('change', async (e) => {
    if (currentCampaignId) {
        const lockedSys = (window.systemManager && window.systemManager.getActiveSystemId()) || 'dnd5e';
        e.target.value = lockedSys;
        updateCampaignSystemLockUI(true);
        if (typeof showToast === 'function') {
            showToast('🔒 Il sistema di gioco di una campagna esistente è bloccato e non può essere modificato!');
        }
        return;
    }
    const newSys = e.target.value || 'dnd5e';
    if (window.systemManager) window.systemManager.setActiveSystem(newSys);
});

async function loadCampaignTokensFor(campaignId) {
    let loaded = [];
    updateCampaignSystemLockUI(!!campaignId);
    if (campaignId) {
        try {
            loaded = await vttDB.getCampaignTokens(campaignId) || [];
            const campObj = await vttDB.getCampaign(campaignId);
            // Sicurezza in piu' (B3): se per una strada imprevista arriva qui una campagna di un modulo non incluso,
            // viene scartata prima di diventare attiva: nessun token caricato e nessun salvataggio possibile.
            if (campObj && !isCampaignModuleAvailable(campObj)) {
                warnCampaignModuleMissing(campObj);
                // Se la campagna aperta e' un'altra, non si tocca nulla (i suoi token in memoria restano suoi)
                if (currentCampaignId && currentCampaignId !== campaignId) return;
                currentCampaignId = '';
                const campSelEl = document.getElementById('campaign-select');
                if (campSelEl && campSelEl.value === campaignId) campSelEl.value = '';
                const mapMgrEl = document.getElementById('map-manager');
                if (mapMgrEl) mapMgrEl.style.display = 'none';
                if (localStorage.getItem('vtt_last_campaign_id') === campaignId) localStorage.removeItem('vtt_last_campaign_id');
                currentCampaignTokens = [];
                updateCampaignSystemLockUI(false);
                updateMapTokensGallery();
                return;
            }
            if (campObj && window.systemManager) {
                window.systemManager.setActiveSystem(campObj.system || 'dnd5e');
            }
            if (typeof loadCampaignSecretTokensFromCampaign === 'function') {
                loadCampaignSecretTokensFromCampaign(campObj && campObj.secretTokens);
            }
            if (window.vttProgressClocks && typeof window.vttProgressClocks.loadFromCampaign === 'function') {
                window.vttProgressClocks.loadFromCampaign(campObj && campObj.progressClocks);
            }
            // Filtra e assicura il tag di appartenenza campaignId
            loaded = loaded.filter(t => !t.campaignId || t.campaignId === campaignId);
            loaded.forEach(t => { t.campaignId = campaignId; });
            // Migrazione/recupero automatico dai salvataggi mappa della stessa campagna:
            // eseguito SOLTANTO se la campagna non ha ancora token memorizzati (evita il caricamento di decine di MB di mappe 4K in RAM!)
            if (loaded.length === 0) {
                const maps = await vttDB.getMapsByCampaign(campaignId) || [];
                let addedFromMaps = false;
                maps.forEach(m => {
                    if (m && m.state && Array.isArray(m.state.tokens)) {
                        m.state.tokens.forEach(t => {
                            if (!t || !t.src) return;
                            const cat = inferTokenCategory(t);
                            const cleanName = getCleanTemplateName(t.name || t.originalName || 'Token', cat);
                            const found = loaded.find(x => x.src === t.src || ((cat === 'personaggi' || cat === 'png') && x.category === cat && x.name && x.name.toLowerCase() === cleanName.toLowerCase()));
                            if (!found) {
                                let stCopy = null;
                                if (t.statblock) {
                                    stCopy = JSON.parse(JSON.stringify(t.statblock));
                                    if (stCopy._raw && stCopy._raw.tokenSrc) delete stCopy._raw.tokenSrc;
                                }
                                const ownersList = getTokenOwners(t);
                                loaded.push({
                                    id: 'token_c_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                                    name: cleanName,
                                    src: t.src,
                                    category: cat,
                                    hpMax: t.hpMax || 0,
                                    ac: t.ac || 10,
                                    sizeMultiplier: t.sizeMultiplier || 1,
                                    owners: ownersList,
                                    owner: ownersList[0] || '',
                                    nameVisibility: t.nameVisibility || 'all',
                                    hpVisibleToPlayers: t.hpVisibleToPlayers !== false,
                                    statblock: stCopy,
                                    pcSheet: t.pcSheet ? JSON.parse(JSON.stringify(t.pcSheet)) : null
                                });
                                addedFromMaps = true;
                            }
                        });
                    }
                });
                if (addedFromMaps) {
                    await vttDB.saveCampaignTokens(campaignId, loaded);
                }
            }
        } catch (err) {
            console.warn("Errore caricamento token campagna:", err);
        }
    } else {
        try {
            loaded = JSON.parse(localStorage.getItem('vtt_default_campaign_tokens') || '[]');
        } catch (e) {
            loaded = [];
        }
    }
    currentCampaignTokens = Array.isArray(loaded) ? loaded : [];
    // Assicura che anche eventuali token attualmente in mappa siano sincronizzati nella campagna
    if (engine && Array.isArray(engine.tokens) && engine.tokens.length > 0) {
        engine.tokens.forEach(t => upsertTokenInCampaign(t, true));
    }
    updateMapTokensGallery();
}

function syncCampaignPlayerCharactersToMap() {
    if (!Array.isArray(currentCampaignTokens) || currentCampaignTokens.length === 0) return;
    
    // Trova tutti i token identificati come Personaggi Giocatori (PG) nella campagna
    const campaignPgs = currentCampaignTokens.filter(ct => isPlayableCharacterToken(ct));
    if (campaignPgs.length === 0) return;

    const effOffsetX = (engine.grid.offsetX || 0) % engine.grid.size;
    const effOffsetY = (engine.grid.offsetY || 0) % engine.grid.size;
    const spawnBaseX = Math.round(((engine.mapImage ? engine.mapImage.width / 2 : 400) - effOffsetX) / engine.grid.size) * engine.grid.size + effOffsetX;
    const spawnBaseY = Math.round(((engine.mapImage ? engine.mapImage.height / 2 : 400) - effOffsetY) / engine.grid.size) * engine.grid.size + effOffsetY;

    let spawnedCount = 0;
    // PG parcheggiati nell'Area Segreta (Questa Mappa o Campagna): NON vanno riportati in mappa in automatico.
    // Si aggiorna solo la loro copia parcheggiata con i dati freschi della campagna.
    const secretPools = [
        (typeof mapSecretTokens !== 'undefined' && Array.isArray(mapSecretTokens)) ? mapSecretTokens : [],
        (typeof campaignSecretTokens !== 'undefined' && Array.isArray(campaignSecretTokens)) ? campaignSecretTokens : []
    ];
    let secretTouchedCampaign = false;
    campaignPgs.forEach(cpg => {
        const cleanName = (cpg.name || '').trim().toLowerCase();
        const matchesPg = (t) => {
            if (!t) return false;
            if (t.id === cpg.id) return true;
            if (cleanName && t.name && t.name.trim().toLowerCase() === cleanName) return true;
            return false;
        };
        let mapTok = engine.tokens.find(matchesPg);

        if (!mapTok) {
            let stashedTok = null;
            let stashedInCampaign = false;
            secretPools.forEach((pool, poolIdx) => {
                if (stashedTok) return;
                const found = pool.find(matchesPg);
                if (found) { stashedTok = found; stashedInCampaign = poolIdx === 1; }
            });
            if (stashedTok) {
                if (cpg.pcSheet) stashedTok.pcSheet = JSON.parse(JSON.stringify(cpg.pcSheet));
                if (cpg.adventureJournal !== undefined) stashedTok.adventureJournal = cpg.adventureJournal;
                if (cpg.hpCurrent !== undefined) stashedTok.hpCurrent = cpg.hpCurrent;
                if (cpg.hpMax !== undefined && cpg.hpMax > 0) stashedTok.hpMax = cpg.hpMax;
                if (cpg.ac !== undefined && cpg.ac > 0) stashedTok.ac = cpg.ac;
                if (cpg.owners && cpg.owners.length > 0) stashedTok.owners = [...cpg.owners];
                if (cpg.owner) stashedTok.owner = cpg.owner;
                if (stashedInCampaign) secretTouchedCampaign = true;
                return;
            }
        }

        if (mapTok) {
            // Aggiorna con i dati freschi della campagna (Scheda, Giornale, PV, CA, Proprietari)
            if (cpg.pcSheet) mapTok.pcSheet = JSON.parse(JSON.stringify(cpg.pcSheet));
            if (cpg.adventureJournal !== undefined) mapTok.adventureJournal = cpg.adventureJournal;
            if (cpg.hpCurrent !== undefined) mapTok.hpCurrent = cpg.hpCurrent;
            if (cpg.hpMax !== undefined && cpg.hpMax > 0) mapTok.hpMax = cpg.hpMax;
            if (cpg.ac !== undefined && cpg.ac > 0) mapTok.ac = cpg.ac;
            if (cpg.owners && cpg.owners.length > 0) mapTok.owners = [...cpg.owners];
            if (cpg.owner) mapTok.owner = cpg.owner;
        } else {
            // Porta il token del giocatore automaticamente sulla nuova mappa!
            const spawnX = spawnBaseX + (spawnedCount * engine.grid.size);
            const spawnY = spawnBaseY;
            spawnedCount++;

            const newTok = {
                id: cpg.id || ('token_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6)),
                name: cpg.name || 'Personaggio',
                category: 'personaggi',
                src: cpg.src,
                x: spawnX,
                y: spawnY,
                width: engine.grid.size * (cpg.sizeMultiplier || 1),
                height: engine.grid.size * (cpg.sizeMultiplier || 1),
                sizeMultiplier: cpg.sizeMultiplier || 1,
                hpMax: cpg.hpMax || 0,
                hpCurrent: cpg.hpCurrent !== undefined ? cpg.hpCurrent : (cpg.hpMax || 0),
                ac: cpg.ac || 10,
                owners: cpg.owners || (cpg.owner ? [cpg.owner] : []),
                owner: cpg.owner || '',
                nameVisibility: cpg.nameVisibility || 'all',
                hpVisibleToPlayers: cpg.hpVisibleToPlayers !== false,
                pcSheet: cpg.pcSheet ? JSON.parse(JSON.stringify(cpg.pcSheet)) : null,
                adventureJournal: cpg.adventureJournal || '',
                visible: true
            };

            if (newTok.src) {
                const img = new Image();
                img.onload = () => {
                    newTok.imageObj = img;
                    engine.renderTokensLayer();
                };
                img.src = newTok.src;
            }
            engine.tokens.push(newTok);
        }
    });
    if (secretTouchedCampaign && typeof saveCampaignSecretTokensToDB === 'function') saveCampaignSecretTokensToDB();
}
window.syncCampaignPlayerCharactersToMap = syncCampaignPlayerCharactersToMap;

function exportAllCampaignCharactersSeparateFiles() {
    const pcTokensMap = new Map();
    if (Array.isArray(currentCampaignTokens)) {
        currentCampaignTokens.forEach(ct => {
            if (ct.category === 'personaggi' || (ct.owners && ct.owners.length > 0) || ct.pcSheet) {
                pcTokensMap.set(ct.name || ct.src, ct);
            }
        });
    }
    if (engine && Array.isArray(engine.tokens)) {
        engine.tokens.forEach(t => {
            if (t.category === 'personaggi' || (t.owners && t.owners.length > 0) || t.pcSheet) {
                pcTokensMap.set(t.name || t.src, t);
            }
        });
    }
    const pcList = Array.from(pcTokensMap.values());
    if (pcList.length === 0) {
        vttWarn(typeof window.t === 'function' ? window.t('Nessun Personaggio Giocatore (PG) trovato nella campagna da esportare!') : 'Nessun Personaggio Giocatore (PG) trovato nella campagna da esportare!');
        return;
    }

    const preparedItems = pcList.map((token, index) => {
        const exportObj = {
            format: 'TABLETOP_CHARACTER_BACKUP',
            version: 1,
            exportedAt: new Date().toISOString(),
            id: token.id || ('char_' + index),
            name: token.name || 'Personaggio',
            category: 'personaggi',
            src: token.src || '',
            hpMax: token.hpMax || 0,
            hpCurrent: token.hpCurrent !== undefined ? token.hpCurrent : (token.hpMax || 0),
            ac: token.ac || 10,
            owners: token.owners || (token.owner ? [token.owner] : []),
            owner: token.owner || '',
            pcSheet: token.pcSheet || null,
            adventureJournal: token.adventureJournal || ''
        };
        const safeName = (token.name || ('Personaggio_' + (index + 1))).replace(/[^a-zA-Z0-9_\-]/g, '_');
        return {
            name: token.name || ('Personaggio ' + (index + 1)),
            filename: `${safeName}_Scheda_e_Giornale.json`,
            data: exportObj
        };
    });

    if (window.vttExport && typeof window.vttExport.openPartyExport === 'function') {
        window.vttExport.openPartyExport(preparedItems);
        return;
    }

    preparedItems.forEach((item, index) => {
        setTimeout(() => {
            const jsonStr = JSON.stringify(item.data, null, 2);
            const blob = new Blob([jsonStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.download = item.filename;
            a.href = url;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, index * 140);
    });

    if (typeof showToast === 'function') {
        showToast(`📦 Esportazione completata: scaricati ${pcList.length} file separati!`);
    }
}
window.exportAllCampaignCharactersSeparateFiles = exportAllCampaignCharactersSeparateFiles;

function importCharacterBackupFiles() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.multiple = true;
    input.onchange = (e) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        let importedCount = 0;
        let processedFiles = 0;
        const applyOneCharData = (data) => {
            if (!data || !data.name) return;
            let existing = engine.tokens.find(t => (data.id && t.id === data.id) || (t.name && t.name.toLowerCase() === data.name.toLowerCase()));
            if (existing) {
                if (data.pcSheet) existing.pcSheet = data.pcSheet;
                if (data.adventureJournal !== undefined) existing.adventureJournal = data.adventureJournal;
                if (data.hpMax !== undefined) existing.hpMax = data.hpMax;
                if (data.hpCurrent !== undefined) existing.hpCurrent = data.hpCurrent;
                if (data.ac !== undefined) existing.ac = data.ac;
                if (data.owners) existing.owners = data.owners;
                upsertTokenInCampaign(existing);
            } else {
                const effOffsetX = (engine.grid.offsetX || 0) % engine.grid.size;
                const effOffsetY = (engine.grid.offsetY || 0) % engine.grid.size;
                const spawnX = Math.round(((engine.mapImage ? engine.mapImage.width / 2 : 400) - effOffsetX) / engine.grid.size) * engine.grid.size + effOffsetX;
                const spawnY = Math.round(((engine.mapImage ? engine.mapImage.height / 2 : 400) - effOffsetY) / engine.grid.size) * engine.grid.size + effOffsetY;

                const newTok = {
                    id: data.id || ('token_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6)),
                    name: data.name,
                    category: 'personaggi',
                    src: data.src || '',
                    x: spawnX + (importedCount * engine.grid.size),
                    y: spawnY,
                    width: engine.grid.size,
                    height: engine.grid.size,
                    hpMax: data.hpMax || 0,
                    hpCurrent: data.hpCurrent !== undefined ? data.hpCurrent : (data.hpMax || 0),
                    ac: data.ac || 10,
                    owners: data.owners || (data.owner ? [data.owner] : []),
                    owner: data.owner || '',
                    pcSheet: data.pcSheet || null,
                    adventureJournal: data.adventureJournal || '',
                    visible: true
                };
                if (newTok.src) {
                    const img = new Image();
                    img.onload = () => { newTok.imageObj = img; engine.renderTokensLayer(); };
                    img.src = newTok.src;
                }
                engine.tokens.push(newTok);
                upsertTokenInCampaign(newTok);
            }
            importedCount++;
        };
        files.forEach(file => {
            const reader = new FileReader();
            reader.onload = (re) => {
                try {
                    const parsed = JSON.parse(re.target.result);
                    if (parsed && Array.isArray(parsed.characters)) {
                        parsed.characters.forEach(applyOneCharData);
                    } else {
                        applyOneCharData(parsed);
                    }
                    engine.renderTokensLayer();
                    syncState(true);
                } catch (err) {
                    console.error('Errore import backup PG:', err);
                } finally {
                    processedFiles++;
                    if (processedFiles === files.length && importedCount > 0) {
                        showToast(`✅ Importati con successo ${importedCount} personaggi!`);
                        if (typeof updateMapTokensGallery === 'function') updateMapTokensGallery();
                    }
                }
            };
            reader.readAsText(file);
        });
    };
    input.click();
}
window.importCharacterBackupFiles = importCharacterBackupFiles;
document.getElementById('btn-export-all-characters')?.addEventListener('click', exportAllCampaignCharactersSeparateFiles);
document.getElementById('btn-import-character-file')?.addEventListener('click', importCharacterBackupFiles);

function getUniqueMapTokens() {
    const mapCounts = new Map();
    if (engine && Array.isArray(engine.tokens)) {
        engine.tokens.forEach(t => {
            if (!t || !t.src) return;
            mapCounts.set(t.src, (mapCounts.get(t.src) || 0) + 1);
            // Sincronizza in memoria eventuali token presenti sulla mappa ma non ancora nel roster campagna
            const existsInCamp = currentCampaignTokens.some(c => c.src === t.src);
            if (!existsInCamp) {
                upsertTokenInCampaign(t, true);
            }
        });
    }

    return currentCampaignTokens.map(ct => {
        const cat = (ct.category && TOKEN_CATEGORIES.includes(ct.category)) ? ct.category : inferTokenCategory(ct);
        const cleanName = getCleanTemplateName(ct.name || 'Token', cat);
        return {
            id: ct.id,
            name: cleanName,
            src: ct.src,
            count: mapCounts.get(ct.src) || 0,
            hpMax: ct.hpMax || 0,
            category: cat,
            template: ct
        };
    });
}

function updateMapTokensGallery() {
    const gallery = document.getElementById('token-gallery-map');
    const badge = document.getElementById('badge-count-map');
    const empty = document.getElementById('token-gallery-empty');
    if (!gallery) return;

    const campaignTokens = getUniqueMapTokens();
    if (badge) badge.textContent = campaignTokens.length;

    gallery.innerHTML = '';
    const query = (document.getElementById('token-search')?.value || '').toLowerCase().trim();

    const fragment = document.createDocumentFragment();
    let visibleCount = 0;
    campaignTokens.forEach(t => {
        const cat = t.category || 'mostri';
        const matchesCat = (currentTokenCategory === 'all' || cat === currentTokenCategory);
        const matchesQuery = !query || t.name.toLowerCase().includes(query);
        if (!matchesCat || !matchesQuery) return;
        visibleCount++;
        const card = createTokenCard(t.name, t.src, t.count, true, t.id, t.hpMax, cat, 'campaign', t.template);
        fragment.appendChild(card);
    });
    gallery.appendChild(fragment);

    if (currentTokenTab === 'map') {
        if (empty) empty.style.display = visibleCount === 0 ? 'block' : 'none';
    }
}

let filteredLibraryTokensCache = [];
let renderedLibraryCount = 0;
const LIBRARY_RENDER_BATCH = 60;

function renderNextLibraryBatch() {
    const gallery = document.getElementById('token-gallery-library');
    if (!gallery || renderedLibraryCount >= filteredLibraryTokensCache.length) return;
    const nextSlice = filteredLibraryTokensCache.slice(renderedLibraryCount, renderedLibraryCount + LIBRARY_RENDER_BATCH);
    const fragment = document.createDocumentFragment();
    nextSlice.forEach(t => {
        const cat = (t.category && TOKEN_CATEGORIES.includes(t.category)) ? t.category : 'mostri';
        const displayName = getCleanTemplateName(t.name, cat);
        const card = createTokenCard(displayName, t.src, 1, true, t.id, t.hpMax || null, cat, 'library', t);
        fragment.appendChild(card);
    });
    gallery.appendChild(fragment);
    renderedLibraryCount += nextSlice.length;
}

const tokenGalleryScrollEl = document.getElementById('token-gallery-scroll');
if (tokenGalleryScrollEl) {
    tokenGalleryScrollEl.addEventListener('scroll', () => {
        if (currentTokenTab === 'library' && renderedLibraryCount < filteredLibraryTokensCache.length) {
            if (tokenGalleryScrollEl.scrollTop + tokenGalleryScrollEl.clientHeight >= tokenGalleryScrollEl.scrollHeight - 140) {
                renderNextLibraryBatch();
            }
        }
    });
}

function updateLibraryGallery() {
    const gallery = document.getElementById('token-gallery-library');
    const badge = document.getElementById('badge-count-library');
    const empty = document.getElementById('token-gallery-empty');
    if (!gallery) return;

    if (badge) badge.textContent = savedTokensLibrary.length;
    gallery.innerHTML = '';

    const query = (document.getElementById('token-search')?.value || '').toLowerCase().trim();
    filteredLibraryTokensCache = savedTokensLibrary.filter(t => {
        const cat = (t.category && TOKEN_CATEGORIES.includes(t.category)) ? t.category : 'mostri';
        const matchesCat = (currentTokenCategory === 'all' || cat === currentTokenCategory);
        if (!matchesCat) return false;
        if (!query) return true;
        return (t.name || '').toLowerCase().includes(query);
    });

    renderedLibraryCount = 0;
    if (tokenGalleryScrollEl && currentTokenTab === 'library') {
        tokenGalleryScrollEl.scrollTop = 0;
    }
    renderNextLibraryBatch();

    if (currentTokenTab === 'library') {
        if (empty) empty.style.display = filteredLibraryTokensCache.length === 0 ? 'block' : 'none';
    }
}

function createTokenCard(name, src, count = 1, allowDelete = false, id = null, inheritedHp = null, category = 'mostri', sourceType = 'library', templateObj = null) {
    const card = document.createElement('div');
    card.className = 'gallery-token-card';
    let currentCat = TOKEN_CATEGORIES.includes(category) ? category : 'mostri';
    const meta = getCategoryMeta(currentCat);
    const hpTitle = (inheritedHp && inheritedHp > 0) ? ` (❤️ Full PV: ${inheritedHp})` : '';
    const catLabelT = typeof window.t === 'function' ? window.t(meta.label) : meta.label;
    card.title = `${typeof window.t === 'function' ? window.t('Clicca per posizionare:') : 'Clicca per posizionare:'} ${name} [${catLabelT}]${hpTitle}`;
    card.style.cssText = 'display: flex; flex-direction: column; align-items: center; cursor: pointer; position: relative; padding: 5px 4px; border-radius: 6px; background: #1c1c1c; border: 1px solid #333; transition: all 0.15s; user-select: none; min-width: 0; max-width: 100%; width: 100%; overflow: hidden; box-sizing: border-box;';

    card.onmouseenter = () => { card.style.borderColor = '#4db6ac'; card.style.background = '#252525'; };
    card.onmouseleave = () => { card.style.borderColor = '#333'; card.style.background = '#1c1c1c'; };

    const imgWrapper = document.createElement('div');
    imgWrapper.style.cssText = 'position: relative; width: 52px; height: 52px; flex-shrink: 0;';

    const img = document.createElement('img');
    img.loading = 'lazy';
    img.src = src;
    img.style.cssText = 'width: 100%; height: 100%; object-fit: cover; border-radius: 50%; border: 1px solid #555; pointer-events: none; display: block;';
    imgWrapper.appendChild(img);

    if (count > 1 || (sourceType === 'campaign' && count === 1)) {
        const countBadge = document.createElement('span');
        countBadge.textContent = count > 1 ? `x${count}` : '●';
        countBadge.title = count > 1 ? `${count} in mappa` : 'Presente in mappa';
        countBadge.style.cssText = 'position: absolute; top: -3px; right: -3px; background: #00897b; color: white; font-size: 9.5px; font-weight: bold; border-radius: 8px; padding: 0 4px; box-shadow: 0 1px 3px rgba(0,0,0,0.6); pointer-events: none;';
        imgWrapper.appendChild(countBadge);
    }

    // Badge Cartella cliccabile per spostare rapidamente il token tra Mostri / PNG / Personaggi / Vari
    const catBadge = document.createElement('button');
    catBadge.type = 'button';
    catBadge.textContent = meta.icon;
    catBadge.title = `${typeof window.t === 'function' ? window.t('Cartella:') : 'Cartella:'} ${catLabelT} (${typeof window.t === 'function' ? window.t('Clicca per cambiare cartella') : 'Clicca per cambiare cartella'})`;
    catBadge.style.cssText = `position: absolute; bottom: -2px; right: -3px; background: ${meta.bg}; color: white; border: 1px solid #222; border-radius: 50%; width: 18px; height: 18px; font-size: 10px; line-height: 1; cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 0; box-shadow: 0 1px 3px rgba(0,0,0,0.7);`;
    catBadge.onclick = async (e) => {
        e.stopPropagation();
        const nextIdx = (TOKEN_CATEGORIES.indexOf(currentCat) + 1) % TOKEN_CATEGORIES.length;
        const nextCat = TOKEN_CATEGORIES[nextIdx];
        currentCat = nextCat;
        const nextMeta = getCategoryMeta(nextCat);

        // Aggiorna in Libreria
        const libItem = savedTokensLibrary.find(x => (id && x.id === id) || x.src === src);
        if (libItem) {
            libItem.category = nextCat;
            libItem.name = getCleanTemplateName(libItem.name, nextCat);
            await vttDB.saveToken(libItem);
        }
        // Aggiorna nei Token della Campagna
        const campItem = currentCampaignTokens.find(x => (id && x.id === id) || x.src === src);
        if (campItem) {
            campItem.category = nextCat;
            campItem.name = getCleanTemplateName(campItem.name, nextCat);
            scheduleSaveCampaignTokens();
        }
        // Aggiorna anche eventuali token in mappa con la stessa immagine
        engine.tokens.forEach(tok => {
            if (tok.src === src) {
                tok.category = nextCat;
                if ((nextCat === 'personaggi' || nextCat === 'png') && tok.name) {
                    tok.name = tok.name.replace(/\s+1$/, '').trim() || tok.name;
                }
            }
        });
        engine.renderAll();
        const targets = getSelectedTargetTokens();
        if (targets.length > 0 && typeof window.updateSelectedTokenControls === 'function') {
            window.updateSelectedTokenControls(targets[targets.length - 1]);
        }
        if (currentTokenTab === 'map') updateMapTokensGallery();
        else updateLibraryGallery();

        if (typeof showToast === 'function') {
            const nextLabelT = typeof window.t === 'function' ? window.t(nextMeta.label) : nextMeta.label;
            showToast(`${nextMeta.icon} "${name}" → ${nextLabelT}`);
        }
    };
    imgWrapper.appendChild(catBadge);

    if (allowDelete && id) {
        const delBtn = document.createElement('button');
        delBtn.innerHTML = '✕';
        delBtn.title = sourceType === 'campaign' ? 'Rimuovi dai token della Campagna' : 'Rimuovi dalla libreria';
        delBtn.style.cssText = sourceType === 'campaign'
            ? 'position: absolute; top: -3px; left: -3px; background: #c62828; color: white; border: 1px solid #fff; border-radius: 50%; width: 16px; height: 16px; font-size: 9.5px; font-weight: bold; cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 0; box-shadow: 0 1px 3px rgba(0,0,0,0.8); z-index: 5;'
            : 'position: absolute; top: -4px; left: -4px; background: rgba(180, 0, 0, 0.85); color: white; border: none; border-radius: 50%; width: 16px; height: 16px; font-size: 9px; cursor: pointer; display: none; align-items: center; justify-content: center; padding: 0;';
        if (sourceType !== 'campaign') {
            card.addEventListener('mouseenter', () => delBtn.style.display = 'flex');
            card.addEventListener('mouseleave', () => delBtn.style.display = 'none');
        }
        delBtn.onclick = async (e) => {
            e.stopPropagation();
            if (sourceType === 'campaign') {
                if (await vttConfirm(`Rimuovere "${name}" dai token salvati nella Campagna?`, { danger: true, okLabel: 'Conferma' })) {
                    currentCampaignTokens = currentCampaignTokens.filter(x => x.id !== id && x.src !== src);
                    scheduleSaveCampaignTokens();
                    updateMapTokensGallery();
                }
            } else {
                if (await vttConfirm(`Rimuovere "${name}" dalla libreria salvata?`, { danger: true, okLabel: 'Conferma' })) {
                    await vttDB.deleteToken(id);
                    savedTokensLibrary = savedTokensLibrary.filter(x => x.id !== id);
                    updateLibraryGallery();
                }
            }
        };
        imgWrapper.appendChild(delBtn);
    }

    const label = document.createElement('span');
    label.textContent = name;
    label.style.cssText = 'font-size: 10.5px; color: #ddd; margin-top: 3px; text-align: center; width: 100%; max-width: 100%; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; pointer-events: none;';

    card.appendChild(imgWrapper);
    card.appendChild(label);

    if (inheritedHp && inheritedHp > 0) {
        const hpTag = document.createElement('span');
        hpTag.textContent = `❤️ ${inheritedHp} PV`;
        hpTag.style.cssText = 'font-size: 9.5px; color: #ef5350; font-weight: bold; margin-top: 1px; pointer-events: none; line-height: 1; white-space: nowrap;';
        card.appendChild(hpTag);
    }

    card.onclick = () => {
        addTokenToMap(name, src, inheritedHp, currentCat, templateObj);
        setTimeout(() => {
            updateMapTokensGallery();
        }, 50);
    };

    return card;
}

async function processTokenFiles(fileList) {
    if (!fileList || fileList.length === 0) return;
    const newTokens = [];
    for (let file of fileList) {
        if (!file.type || !file.type.startsWith('image/')) continue;
        try {
            const optimizedSrc = await resizeTokenImage(file, 256);
            const cleanName = file.name.replace(/\.[^/.]+$/, "");
            const detectedCat = detectCategoryFromFilePath(file);
            const tokenItem = {
                id: 'token_lib_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                name: cleanName,
                src: optimizedSrc,
                category: detectedCat
            };
            newTokens.push(tokenItem);
            savedTokensLibrary.push(tokenItem);
        } catch (err) {
            console.error("Errore processamento token:", file.name, err);
        }
    }
    if (newTokens.length > 0) {
        await vttDB.saveTokensBatch(newTokens);
        switchTokenTab('library');
        if (typeof showToast === 'function') {
            const meta = getCategoryMeta(newTokens[0].category);
            const catName = typeof window.t === 'function' ? window.t(meta.label) : meta.label;
            showToast(`📥 ${newTokens.length} token ${typeof window.t === 'function' ? window.t('salvati in') : 'salvati in'} "${catName}"!`);
        }
    }
}

function setTokenCategoryFilter(cat) {
    currentTokenCategory = cat || 'all';
    document.querySelectorAll('.token-cat-btn').forEach(btn => {
        const isAct = btn.dataset.cat === currentTokenCategory;
        btn.classList.toggle('active', isAct);
        btn.style.background = isAct ? '#00695c' : '#222';
        btn.style.color = isAct ? 'white' : '#bbb';
        btn.style.borderColor = isAct ? '#00897b' : '#444';
        btn.style.fontWeight = isAct ? 'bold' : 'normal';
    });
    if (currentTokenCategory !== 'all') {
        const uploadSel = document.getElementById('token-upload-category');
        if (uploadSel) uploadSel.value = currentTokenCategory;
    }
    if (currentTokenTab === 'map') {
        updateMapTokensGallery();
    } else {
        updateLibraryGallery();
    }
}

document.querySelectorAll('.token-cat-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        setTokenCategoryFilter(btn.dataset.cat);
    });
});

function switchTokenTab(tab) {
    currentTokenTab = tab;
    const tabMap = document.getElementById('tab-tokens-map');
    const tabLib = document.getElementById('tab-tokens-library');
    const galleryMap = document.getElementById('token-gallery-map');
    const galleryLib = document.getElementById('token-gallery-library');
    const empty = document.getElementById('token-gallery-empty');

    if (tab === 'map') {
        if (tabMap) {
            tabMap.style.background = '#00897b';
            tabMap.style.color = 'white';
            tabMap.style.border = 'none';
            tabMap.style.fontWeight = 'bold';
        }
        if (tabLib) {
            tabLib.style.background = '#222';
            tabLib.style.color = '#aaa';
            tabLib.style.border = '1px solid #444';
            tabLib.style.fontWeight = 'normal';
        }
        if (galleryMap) galleryMap.style.display = 'grid';
        if (galleryLib) galleryLib.style.display = 'none';
        updateMapTokensGallery();
    } else {
        if (tabLib) {
            tabLib.style.background = '#00897b';
            tabLib.style.color = 'white';
            tabLib.style.border = 'none';
            tabLib.style.fontWeight = 'bold';
        }
        if (tabMap) {
            tabMap.style.background = '#222';
            tabMap.style.color = '#aaa';
            tabMap.style.border = '1px solid #444';
            tabMap.style.fontWeight = 'normal';
        }
        if (galleryLib) galleryLib.style.display = 'grid';
        if (galleryMap) galleryMap.style.display = 'none';
        updateLibraryGallery();
    }
}

document.getElementById('tab-tokens-map')?.addEventListener('click', () => switchTokenTab('map'));
document.getElementById('tab-tokens-library')?.addEventListener('click', () => switchTokenTab('library'));

document.getElementById('token-folder-input')?.addEventListener('change', async (e) => {
    await processTokenFiles(e.target.files);
    e.target.value = '';
});

document.getElementById('token-file-input')?.addEventListener('change', async (e) => {
    await processTokenFiles(e.target.files);
    e.target.value = '';
});

document.getElementById('btn-clear-token-library')?.addEventListener('click', async () => {
    if (!savedTokensLibrary || savedTokensLibrary.length === 0) return vttWarn('La libreria è già vuota!');
    if (await vttConfirm('Sei sicuro di voler svuotare tutta la libreria di token salvata? (I token già presenti sulle mappe non verranno eliminati)', { danger: true, okLabel: 'Conferma' })) {
        await vttDB.clearTokens();
        savedTokensLibrary = [];
        updateLibraryGallery();
    }
});

document.getElementById('token-search')?.addEventListener('input', () => {
    if (currentTokenTab === 'map') {
        updateMapTokensGallery();
    } else {
        updateLibraryGallery();
    }
});

function getAvailablePlayerNames() {
    const names = [];
    const seen = new Set();
    const add = (n) => {
        if (!n || typeof n !== 'string') return;
        const t = n.trim();
        if (!t) return;
        const low = t.toLowerCase();
        if (!seen.has(low)) {
            seen.add(low);
            names.push(t);
        }
    };
    for (let k in network.connections) {
        if (network.connections[k] && network.connections[k].name) {
            add(network.connections[k].name);
        }
    }
    try {
        const savedParty = JSON.parse(localStorage.getItem('dnd_party') || '[]');
        if (Array.isArray(savedParty)) savedParty.forEach(add);
    } catch (e) {}
    engine.tokens.forEach(t => getTokenOwners(t).forEach(add));
    return names;
}

window.renderTokenOwnersChips = function() {
    const container = document.getElementById('token-owners-chips');
    if (!container) return;
    container.innerHTML = '';

    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;

    // Conta per ogni proprietario su quanti token selezionati è presente
    const ownerCounts = new Map();
    const ownerCanonical = new Map();
    targets.forEach(t => {
        getTokenOwners(t).forEach(o => {
            const low = o.toLowerCase();
            if (!ownerCanonical.has(low)) ownerCanonical.set(low, o);
            ownerCounts.set(low, (ownerCounts.get(low) || 0) + 1);
        });
    });

    if (ownerCounts.size === 0) {
        const dmBadge = document.createElement('span');
        dmBadge.style.cssText = 'font-size: 10.5px; color: #999; background: #1c1c1c; border: 1px solid #3a3a3a; border-radius: 10px; padding: 1px 8px;';
        dmBadge.textContent = '🔒 Controllo: Solo DM';
        container.appendChild(dmBadge);
        return;
    }

    ownerCounts.forEach((count, lowKey) => {
        const displayName = ownerCanonical.get(lowKey);
        const chip = document.createElement('span');
        chip.style.cssText = 'display: inline-flex; align-items: center; gap: 4px; background: #004d40; color: #e0f2f1; border: 1px solid #00897b; border-radius: 12px; padding: 1px 7px; font-size: 10.5px; font-weight: bold;';
        const countSuffix = (targets.length > 1 && count < targets.length) ? ` (${count}/${targets.length})` : '';
        
        const txt = document.createElement('span');
        txt.textContent = `👤 ${displayName}${countSuffix}`;
        
        const btnRevoke = document.createElement('button');
        btnRevoke.type = 'button';
        btnRevoke.textContent = '✕';
        btnRevoke.title = `Revoca controllo a ${displayName}`;
        btnRevoke.style.cssText = 'background: #c62828; color: white; border: none; border-radius: 50%; width: 14px; height: 14px; font-size: 9px; line-height: 1; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; padding: 0; margin-left: 2px;';
        btnRevoke.onclick = (e) => {
            e.stopPropagation();
            targets.forEach(t => {
                const updated = getTokenOwners(t).filter(o => o.toLowerCase() !== lowKey);
                setTokenOwners(t, updated);
            });
            window.renderTokenOwnersChips();
            syncState(true);
            if (typeof showToast === 'function') {
                showToast(`Controllo revocato a ${displayName}`);
            }
        };

        chip.appendChild(txt);
        chip.appendChild(btnRevoke);
        container.appendChild(chip);
    });
};

function updateVisibilityButtonUI(targets) {
    const btnVis = document.getElementById('btn-toggle-visibility');
    if (!btnVis || !targets || targets.length === 0) return;
    const hiddenCount = targets.filter(t => t.visible === false).length;
    if (hiddenCount === 0) {
        btnVis.innerHTML = '👁️ Visib.';
        btnVis.style.background = '#2e7d32';
        btnVis.style.borderColor = '#4caf50';
        btnVis.title = 'Attualmente Visibile ai Giocatori (Clicca per nascondere)';
    } else if (hiddenCount === targets.length) {
        btnVis.innerHTML = '🚫 Nasc.';
        btnVis.style.background = '#424242';
        btnVis.style.borderColor = '#777';
        btnVis.title = 'Attualmente Nascosto ai Giocatori (Clicca per rendere visibile)';
    } else {
        btnVis.innerHTML = `👁️ Misti (${targets.length - hiddenCount}/${targets.length})`;
        btnVis.style.background = '#ef6c00';
        btnVis.style.borderColor = '#ffa726';
        btnVis.title = 'Alcuni token sono nascosti: clicca per renderli TUTTI visibili!';
    }
}

window.updateSelectedTokenControls = function(ent) {
    const controls = document.getElementById('selected-token-controls');
    const noTokenMsg = document.getElementById('no-token-selected-msg');
    if (!controls) return;
    const targets = getSelectedTargetTokens();
    if (!ent && targets.length > 0) ent = targets[targets.length - 1];
    if (!ent || targets.length === 0) {
        controls.style.display = 'none';
        if (noTokenMsg) noTokenMsg.style.display = 'block';
        return;
    }
    controls.style.display = 'block';
    if (noTokenMsg) noTokenMsg.style.display = 'none';

    const titleEl = document.getElementById('selected-token-title');
    if (titleEl) {
        if (targets.length > 1) {
            titleEl.innerHTML = `🎯 ${targets.length} Token Selezionati <span style="font-size:10px; background:#00838f; color:white; padding:1px 5px; border-radius:8px; font-weight:normal;">Gruppo</span>`;
        } else {
            titleEl.innerHTML = `🎯 Token Selezionato`;
        }
    }
    const quickNameEl = document.getElementById('selected-token-quick-name');
    if (quickNameEl) {
        const displayName = (targets.length === 1 && ent) ? (ent.name || (ent.originalName ? ent.originalName.replace(/\.[^/.]+$/, "") : '')) : '';
        quickNameEl.textContent = displayName;
        quickNameEl.title = displayName;
    }

    updateVisibilityButtonUI(targets);

    const nameInput = document.getElementById('token-name-edit');
    if (nameInput) {
        if (targets.length > 1) {
            nameInput.placeholder = `Rinomina tutti i ${targets.length} token...`;
            nameInput.value = ent.name || (ent.originalName ? ent.originalName.replace(/\.[^/.]+$/, "") : '');
        } else {
            nameInput.placeholder = 'Nome (es. Goblin 1)';
            nameInput.value = ent.name || (ent.originalName ? ent.originalName.replace(/\.[^/.]+$/, "") : '');
        }
    }

    const visInput = document.getElementById('token-name-visibility');
    if (visInput) visInput.value = ent.nameVisibility || 'all';

    const sizeInput = document.getElementById('token-edit-size');
    if (sizeInput) sizeInput.value = ent.sizeMultiplier || 1;

    const catSelect = document.getElementById('token-edit-category');
    if (catSelect) catSelect.value = inferTokenCategory(ent);

    const hpCurrInput = document.getElementById('token-hp-current');
    if (hpCurrInput) hpCurrInput.value = (ent.hpCurrent !== undefined && ent.hpCurrent !== null) ? ent.hpCurrent : '';

    const hpMaxInput = document.getElementById('token-hp-max');
    if (hpMaxInput) hpMaxInput.value = ent.hpMax || 0;

    const hpTempInput = document.getElementById('token-hp-temp');
    if (hpTempInput) {
        const tVal = ent.hpTemp !== undefined ? ent.hpTemp : ((ent.pcSheet && ent.pcSheet.hpTemp) || 0);
        hpTempInput.value = tVal > 0 ? tVal : '';
    }

    const hpStyleQuick = document.getElementById('token-hp-style-quick');
    if (hpStyleQuick) hpStyleQuick.value = engine.hpDisplayStyle || 'bar';

    const hpVisInput = document.getElementById('token-hp-visible');
    if (hpVisInput) hpVisInput.checked = ent.hpVisibleToPlayers !== false;

    const hpModInput = document.getElementById('token-hp-mod');
    if (hpModInput) hpModInput.value = '';

    // Controlli salute specifici del sistema di gioco (es. barra salute personalizzata).
    // Se il sistema attivo non definisce renderTokenHealthControls (5e), restano i controlli standard.
    const hpDefBox = document.getElementById('token-hp-controls-default');
    const hpCustBox = document.getElementById('token-hp-controls-custom');
    const hpHdrLbl = document.getElementById('token-hp-header-label');
    let handledCustomHp = false;
    if (hpCustBox && window.systemManager && typeof window.systemManager.renderTokenHealthControls === 'function') {
        handledCustomHp = window.systemManager.renderTokenHealthControls(hpCustBox, ent, targets, {
            headerLabelEl: hpHdrLbl,
            onMutate(updatedTargets, opts = {}) {
                const list = Array.isArray(updatedTargets) && updatedTargets.length > 0 ? updatedTargets : targets;
                list.forEach(t => {
                    if (!t) return;
                    if (engine.initiative && Array.isArray(engine.initiative.participants)) {
                        const part = engine.initiative.participants.find(p => p.tokenId === t.id);
                        if (part) {
                            part.hpCurrent = t.hpCurrent;
                            part.hpMax = t.hpMax;
                        }
                    }
                    if (typeof window.upsertTokenInCampaign === 'function') window.upsertTokenInCampaign(t);
                    if (opts.syncSheet && t.pcSheet && typeof window.broadcastPcSheetSync === 'function') {
                        window.broadcastPcSheetSync(t);
                    }
                });
                if (typeof engine.renderAll === 'function') engine.renderAll();
                if (typeof renderTrackerList === 'function') renderTrackerList({ skipRenderAndSync: true });
                if (typeof syncState === 'function') syncState(true, false);
                if (currentMapBase64) markMapDirty(true);
                if (typeof window.updateSelectedTokenControls === 'function') {
                    window.updateSelectedTokenControls(ent);
                }
            }
        });
    }
    if (hpDefBox) hpDefBox.style.display = handledCustomHp ? 'none' : 'flex';
    if (hpCustBox) hpCustBox.style.display = handledCustomHp ? 'block' : 'none';
    if (hpHdrLbl && !handledCustomHp) {
        hpHdrLbl.textContent = (typeof window.t === 'function') ? window.t('❤️ Punti Ferita') : '❤️ Punti Ferita';
        hpHdrLbl.style.color = '#ef5350';
    }

    // Testi e caselle del sistema di gioco attivo, forniti dal suo adattatore (adattatore modulare)
    const sysUi = (window.systemManager && typeof window.systemManager.ui === 'function') ? window.systemManager.ui() : {
        hideAc: false, hideTempHp: false, statblockIcon: '📜', statblockLabel: '📜 Mostro', statblockTitle: 'Cerca e assegna scheda statistiche mostro',
        pcIcon: '🧙', pcLabel: '🧙 Scheda PG', pcTitle: 'Apri o Importa Scheda Personaggio (PG)', pcTitleNamed: 'Apri Scheda PG: {name} (Liv. {level})'
    };
    const acBox = document.getElementById('token-ac-box');
    const tempHpBox = document.getElementById('token-temp-hp-box');
    if (acBox) acBox.style.display = sysUi.hideAc ? 'none' : 'flex';
    if (tempHpBox) tempHpBox.style.display = sysUi.hideTempHp ? 'none' : 'flex';

    // CA (Classe Armatura)
    const acInput = document.getElementById('token-ac');
    if (acInput) acInput.value = (ent.ac !== undefined && ent.ac !== null) ? ent.ac : '';

    // Pulsante Scheda Mostro / Antagonista
    const btnStat = document.getElementById('btn-open-statblock');
    const isEvoc = ent.isEvocation || ent.category === 'evocazioni';
    if (btnStat && sysUi.hideStatblockButton) {
        // Sistemi senza schede degli avversari (se disabilitato dal profilo sistema)
        btnStat.style.display = 'none';
    } else if (btnStat) {
        btnStat.style.display = 'flex';
        if (ent.statblock && ent.statblock.name) {
            btnStat.innerHTML = `<span>${sysUi.statblockIcon} ${escapeHTML(ent.statblock.name)}</span>`;
            btnStat.style.background = '#00897b';
            btnStat.title = `Visualizza Scheda: ${ent.statblock.name}`;
        } else if (isEvoc) {
            btnStat.innerHTML = `<span>🐉 Scheda Creatura</span>`;
            btnStat.style.background = '#0277bd';
            btnStat.title = 'Assegna o cerca scheda mostro/creatura per questa evocazione';
        } else {
            btnStat.innerHTML = `<span>${sysUi.statblockLabel}</span>`;
            btnStat.style.background = '#0277bd';
            btnStat.title = sysUi.statblockTitle;
        }
    }

    // Pulsante Scheda Personaggio (PG / Eroe)
    const btnPc = document.getElementById('btn-open-pcsheet');
    if (btnPc) {
        if (isEvoc) {
            btnPc.style.display = 'none';
        } else {
            btnPc.style.display = 'flex';
            if (ent.pcSheet && ent.pcSheet.name) {
                btnPc.innerHTML = `<span>${sysUi.pcIcon} ${escapeHTML(ent.pcSheet.name)}</span>`;
                btnPc.style.background = '#4a148c';
                btnPc.style.borderColor = '#ffd54f';
                // {level} prima di {name}: un nome che contiene "{level}" resta scritto com'e'
                btnPc.title = String(sysUi.pcTitleNamed)
                    .replace('{level}', () => String(ent.pcSheet.level || 1))
                    .replace('{name}', () => String(ent.pcSheet.name));
            } else {
                btnPc.innerHTML = `<span>${sysUi.pcLabel}</span>`;
                btnPc.style.background = '#6a1b9a';
                btnPc.style.borderColor = '#ab47bc';
                btnPc.title = sysUi.pcTitle;
            }
        }
    }

    const ownerSelect = document.getElementById('token-owner');
    if (ownerSelect) {
        ownerSelect.innerHTML = '<option value="">➕ Assegna Player...</option>';
        const optClear = document.createElement('option');
        optClear.value = '__clear__';
        optClear.innerText = '🔒 Solo DM (Revoca tutti)';
        ownerSelect.appendChild(optClear);

        const players = getAvailablePlayerNames();
        if (players.length > 1) {
            const optAll = document.createElement('option');
            optAll.value = '__all__';
            optAll.innerText = '👥 Tutti i Giocatori';
            ownerSelect.appendChild(optAll);
        }
        players.forEach(pName => {
            const opt = document.createElement('option');
            opt.value = pName;
            opt.innerText = '👤 + ' + pName;
            ownerSelect.appendChild(opt);
        });
        ownerSelect.value = '';
    }
    window.renderTokenOwnersChips();

    const aura = ent.aura || {};
    const auraActive = document.getElementById('token-aura-active');
    if (auraActive) auraActive.checked = !!aura.active;
    const auraSize = document.getElementById('token-aura-size');
    if (auraSize) auraSize.value = aura.sizeRaw || 20;
    const auraUnit = document.getElementById('token-aura-unit');
    if (auraUnit) auraUnit.value = aura.unit || 'ft';
    if (auraSize) auraSize.step = (aura.unit || 'ft') === 'ft' ? '5' : '1.5';
    const auraColor = document.getElementById('token-aura-color');
    if (auraColor) auraColor.value = aura.color || '#ffff00';
    const auraHl = document.getElementById('token-aura-highlight');
    if (auraHl) auraHl.checked = aura.highlightTokens !== false;
    const auraDur = document.getElementById('token-aura-duration');
    if (auraDur) {
        auraDur.value = (aura.roundsLeft !== undefined) ? aura.roundsLeft : (aura.durationRounds || '');
    }

    const tokDur = document.getElementById('token-duration');
    if (tokDur) {
        const dLeft = (ent.roundsLeft !== undefined && ent.roundsLeft !== null) ? ent.roundsLeft : ent.durationRounds;
        tokDur.value = (dLeft !== undefined && dLeft !== null && Number(dLeft) > 0) ? dLeft : '';
    }

    const elevInput = document.getElementById('token-elevation');
    const elevUnitSel = document.getElementById('token-elev-unit');
    if (elevUnitSel) {
        const u = (ent.elevUnit === 'm') ? 'm' : 'ft';
        elevUnitSel.value = u;
        if (elevInput) elevInput.step = u === 'm' ? '1.5' : '5';
    }
    if (elevInput) {
        const eVal = Number(ent.elevation);
        elevInput.value = (Number.isFinite(eVal) && eVal !== 0) ? eVal : '';
    }
    const facingSel = document.getElementById('token-facing');
    if (facingSel) {
        facingSel.value = ent.facing || '';
    }

    if (typeof window.renderConditionsList === 'function') {
        window.renderConditionsList();
    }
};

function duplicateSelectedTokens() {
    let toDuplicate = [];
    if (engine.selectedTokens && engine.selectedTokens.size > 0) {
        toDuplicate = engine.tokens.filter(t => engine.selectedTokens.has(t.id));
    } else if (engine.selectedTokenId) {
        const t = engine.tokens.find(tok => tok.id === engine.selectedTokenId);
        if (t) toDuplicate.push(t);
    }
    if (toDuplicate.length === 0) return;

    const newSelectedIds = new Set();
    const gridSize = engine.grid ? (engine.grid.size || 50) : 50;

    toDuplicate.forEach(sourceToken => {
        const fullName = sourceToken.name || (sourceToken.originalName ? sourceToken.originalName.replace(/\.[^/.]+$/, "") : 'Token');
        const match = fullName.match(/^(.*?)(?:\s+(\d+))?$/);
        const baseName = (match && match[1] ? match[1].trim() : fullName) || 'Token';

        let maxNum = 0;
        engine.tokens.forEach(t => {
            const tName = t.name || (t.originalName ? t.originalName.replace(/\.[^/.]+$/, "") : '');
            if (tName === baseName) {
                if (maxNum < 1) maxNum = 1;
            } else if (tName.startsWith(baseName + ' ')) {
                const numPart = parseInt(tName.substring(baseName.length + 1));
                if (!isNaN(numPart) && numPart > maxNum) {
                    maxNum = numPart;
                }
            }
        });

        const nextNum = maxNum + 1;
        const newName = `${baseName} ${nextNum}`;
        
        const effOffsetX = (engine.grid.offsetX || 0) % gridSize;
        const effOffsetY = (engine.grid.offsetY || 0) % gridSize;
        const tokW = sourceToken.width || gridSize;
        const tokH = sourceToken.height || gridSize;
        const stepX = Math.max(gridSize, tokW);
        const stepY = Math.max(gridSize, tokH);
        const baseSnapX = Math.round((sourceToken.x - effOffsetX) / gridSize) * gridSize + effOffsetX;
        const baseSnapY = Math.round((sourceToken.y - effOffsetY) / gridSize) * gridSize + effOffsetY;

        const isCellOccupied = (cx, cy) => {
            return engine.tokens.some(other => {
                const ox = other.x;
                const oy = other.y;
                const ow = other.width || gridSize;
                const oh = other.height || gridSize;
                return (cx < ox + ow - 4) && (cx + tokW > ox + 4) && (cy < oy + oh - 4) && (cy + tokH > oy + 4);
            });
        };

        const isWithinMap = (cx, cy) => {
            if (!engine.mapImage || !engine.mapImage.width || !engine.mapImage.height) return true;
            return cx >= 0 && cy >= 0 && (cx + tokW) <= engine.mapImage.width && (cy + tokH) <= engine.mapImage.height;
        };

        let newX = baseSnapX + stepX;
        let newY = baseSnapY;
        let foundSpot = false;

        // Cerca la prima casella libera contigua (destra, sinistra, basso, alto, diagonali, e poi anelli successivi)
        for (let ring = 1; ring <= 8 && !foundSpot; ring++) {
            const candidates = [
                { dx: ring, dy: 0 },
                { dx: -ring, dy: 0 },
                { dx: 0, dy: ring },
                { dx: 0, dy: -ring },
                { dx: ring, dy: ring },
                { dx: -ring, dy: ring },
                { dx: ring, dy: -ring },
                { dx: -ring, dy: -ring }
            ];
            for (let s = 1; s < ring; s++) {
                candidates.push(
                    { dx: ring, dy: s }, { dx: ring, dy: -s },
                    { dx: -ring, dy: s }, { dx: -ring, dy: -s },
                    { dx: s, dy: ring }, { dx: -s, dy: ring },
                    { dx: s, dy: -ring }, { dx: -s, dy: -ring }
                );
            }
            for (const c of candidates) {
                const candX = baseSnapX + c.dx * stepX;
                const candY = baseSnapY + c.dy * stepY;
                if (isWithinMap(candX, candY) && !isCellOccupied(candX, candY)) {
                    newX = candX;
                    newY = candY;
                    foundSpot = true;
                    break;
                }
            }
        }

        const maxHpVal = sourceToken.hpMax || 0;
        const newToken = {
            id: 'token_' + Date.now() + '_' + Math.floor(Math.random() * 10000),
            name: newName,
            nameVisibility: sourceToken.nameVisibility || 'all',
            originalName: sourceToken.originalName || baseName,
            category: inferTokenCategory(sourceToken),
            x: newX,
            y: newY,
            width: sourceToken.width,
            height: sourceToken.height,
            sizeMultiplier: sourceToken.sizeMultiplier || 1,
            src: sourceToken.src,
            visible: sourceToken.visible !== undefined ? sourceToken.visible : true,
            imageObj: sourceToken.imageObj,
            // SEMPRE A PIENA VITA: hpCurrent = hpMax
            hpMax: maxHpVal,
            hpCurrent: maxHpVal,
            hpVisibleToPlayers: sourceToken.hpVisibleToPlayers !== false,
            // CA E SCHEDA STATISTICHE COPIATE!
            ac: sourceToken.ac !== undefined ? sourceToken.ac : 0,
            statblock: sourceToken.statblock ? JSON.parse(JSON.stringify(sourceToken.statblock)) : null,
            pcSheet: sourceToken.pcSheet ? JSON.parse(JSON.stringify(sourceToken.pcSheet)) : null,
            aura: sourceToken.aura ? JSON.parse(JSON.stringify(sourceToken.aura)) : null,
            conditions: sourceToken.conditions ? JSON.parse(JSON.stringify(sourceToken.conditions)) : [],
            durationRounds: sourceToken.durationRounds > 0 ? sourceToken.durationRounds : undefined,
            roundsLeft: sourceToken.durationRounds > 0 ? sourceToken.durationRounds : undefined,
            isEvocation: !!sourceToken.isEvocation,
            evokerName: sourceToken.evokerName || null,
            owner: sourceToken.owner || '',
            owners: getTokenOwners(sourceToken),
            ...((window.vttTokenMarks && typeof window.vttTokenMarks.readNetworkFields === 'function')
                ? window.vttTokenMarks.readNetworkFields(sourceToken)
                : {})
        };

        engine.tokens.push(newToken);
        newSelectedIds.add(newToken.id);
    });

    engine.selectedTokens = newSelectedIds;
    engine.selectedTokenId = Array.from(newSelectedIds).pop();

    const lastToken = engine.tokens.find(t => t.id === engine.selectedTokenId);
    if (lastToken && typeof window.updateSelectedTokenControls === 'function') {
        window.updateSelectedTokenControls(lastToken);
    }

    engine.renderAll();
    syncState(true, false);
    if (typeof tokenPanel !== 'undefined' && tokenPanel && tokenPanel.style.display !== 'none') {
        updateMapTokensGallery();
    }
    if (typeof showToast === 'function') {
        showToast(toDuplicate.length === 1 ? `Duplicato ${toDuplicate[0].name} (Full PV)!` : `Duplicati ${toDuplicate.length} token (Full PV)!`);
    }
}

// Scorciatoia da tastiera Ctrl+D per duplicare token selezionati + tracciamento tasto Shift
window.addEventListener('keydown', (e) => {
    if (e.key === 'Shift') window._vttShiftDown = true;

    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'd' || e.key === 'D' || e.code === 'KeyD')) {
        // Impedisce SEMPRE al browser di aprire il pannello "Aggiungi ai preferiti" con Ctrl+D
        e.preventDefault();
        e.stopPropagation();
        // Se l'utente stava modificando il nome del token nell'input, applica il blur così il nome è consolidato
        if (document.activeElement && document.activeElement.id === 'token-name-edit') {
            document.activeElement.blur();
        }
        duplicateSelectedTokens();
        return;
    }
}, { capture: true });

window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') window._vttShiftDown = false;
}, { capture: true });

window.addEventListener('blur', () => {
    window._vttShiftDown = false;
});

document.getElementById('btn-duplicate-token')?.addEventListener('click', duplicateSelectedTokens);

function addTokenToMap(name, src, explicitHp = null, explicitCategory = null, templateObj = null) {
    const campMatch = templateObj || currentCampaignTokens.find(x => x.src === src);
    const libMatch = savedTokensLibrary.find(x => x.src === src);
    const sizeSelect = document.getElementById('token-size-select');
    const sizeMultiplier = (templateObj && templateObj.sizeMultiplier)
        ? parseInt(templateObj.sizeMultiplier) || 1
        : (parseInt(sizeSelect?.value) || (campMatch && campMatch.sizeMultiplier ? parseInt(campMatch.sizeMultiplier) : 1) || 1);
    const isVisible = (document.getElementById('token-visibility-select')?.value || 'visible') === 'visible';
    const pxSize = engine.grid.size * sizeMultiplier;
    const categoryToAssign = (explicitCategory && TOKEN_CATEGORIES.includes(explicitCategory))
        ? explicitCategory
        : ((templateObj && TOKEN_CATEGORIES.includes(templateObj.category))
            ? templateObj.category
            : ((currentTokenCategory && currentTokenCategory !== 'all')
                ? currentTokenCategory
                : ((campMatch && TOKEN_CATEGORIES.includes(campMatch.category))
                    ? campMatch.category
                    : ((libMatch && TOKEN_CATEGORIES.includes(libMatch.category)) ? libMatch.category : 'mostri'))));
    
    // Calcolo PV, CA, proprietari e statblock predefiniti:
    // 1. templateObj / campMatch (token salvato nella Campagna)
    // 2. explicitHp (ereditato dalla card)
    // 3. Valore digitato nel campo "token-default-hp"
    // 4. Token esistente in mappa o in libreria con stesso nome/src
    let hpToAssign = 0;
    let acToAssign = (campMatch && campMatch.ac > 0) ? campMatch.ac : 10;
    let statblockToAssign = (campMatch && campMatch.statblock) ? JSON.parse(JSON.stringify(campMatch.statblock)) : null;
    let pcSheetToAssign = (campMatch && campMatch.pcSheet) ? JSON.parse(JSON.stringify(campMatch.pcSheet)) : null;
    let ownersToAssign = (campMatch && Array.isArray(campMatch.owners)) ? [...campMatch.owners] : [];
    let ownerStrToAssign = (campMatch && campMatch.owner) ? campMatch.owner : (ownersToAssign[0] || '');
    let nameVisToAssign = (campMatch && campMatch.nameVisibility) ? campMatch.nameVisibility : 'all';
    let hpVisToAssign = (campMatch && campMatch.hpVisibleToPlayers !== undefined) ? campMatch.hpVisibleToPlayers : true;

    const defAcInput = document.getElementById('token-ac');
    if (!campMatch && defAcInput && defAcInput.value !== '') {
        const parsedAc = parseInt(defAcInput.value);
        if (!isNaN(parsedAc) && parsedAc > 0) acToAssign = parsedAc;
    }

    if (explicitHp !== null && explicitHp !== undefined && explicitHp > 0) {
        hpToAssign = parseInt(explicitHp) || 0;
    } else if (campMatch && campMatch.hpMax > 0) {
        hpToAssign = parseInt(campMatch.hpMax) || 0;
    } else {
        const defHpInput = document.getElementById('token-default-hp');
        const defHpVal = defHpInput ? parseInt(defHpInput.value) : 0;
        if (!isNaN(defHpVal) && defHpVal > 0) {
            hpToAssign = defHpVal;
        } else {
            let testBase = (name || 'Token').replace(/\.[^/.]+$/, "").replace(/\s+\d+$/, '').trim().toLowerCase();
            const existingWithHp = engine.tokens.find(t => {
                if (!t.hpMax || t.hpMax <= 0) return false;
                if (t.src && t.src === src) return true;
                const tBase = (t.name || t.originalName || '').replace(/\.[^/.]+$/, "").replace(/\s+\d+$/, '').trim().toLowerCase();
                return tBase === testBase;
            });
            if (existingWithHp) {
                hpToAssign = existingWithHp.hpMax;
                if (existingWithHp.ac) acToAssign = existingWithHp.ac;
                if (existingWithHp.statblock) statblockToAssign = JSON.parse(JSON.stringify(existingWithHp.statblock));
                if (existingWithHp.pcSheet) pcSheetToAssign = JSON.parse(JSON.stringify(existingWithHp.pcSheet));
            } else if (libMatch && libMatch.hpMax > 0) {
                hpToAssign = libMatch.hpMax;
            }
        }
    }

    const imgObj = new Image();
    imgObj.onload = () => {
        const centerWorld = engine.screenToWorld(engine.layers.ui.width/2, engine.layers.ui.height/2);
        
        const effOffsetX = (engine.grid.offsetX || 0) % engine.grid.size;
        const effOffsetY = (engine.grid.offsetY || 0) % engine.grid.size;

        const snappedX = Math.round((centerWorld.x - effOffsetX) / engine.grid.size) * engine.grid.size + effOffsetX;
        const snappedY = Math.round((centerWorld.y - effOffsetY) / engine.grid.size) * engine.grid.size + effOffsetY;

        // Regola numerazione:
        // PG ('personaggi') e PNG ('png') sono unici e NON hanno mai il numero progressivo finale (es. "Rendal" resta "Rendal").
        // Mostri ('mostri') e Vari ('vari') mantengono la numerazione progressiva ("Goblin 1", "Goblin 2", ecc.).
        let assignedName;
        if (categoryToAssign === 'personaggi' || categoryToAssign === 'png') {
            assignedName = (name || 'Token').replace(/\.[^/.]+$/, "").replace(/\s+1$/, '').trim() || 'Token';
        } else {
            let baseName = (name || 'Token').replace(/\.[^/.]+$/, "").replace(/\s+\d+$/, '').trim() || 'Token';
            let maxNum = 0;
            let foundAny = false;
            engine.tokens.forEach(t => {
                const tName = t.name || (t.originalName ? t.originalName.replace(/\.[^/.]+$/, "") : '');
                if (tName === baseName) {
                    foundAny = true;
                    if (maxNum < 1) maxNum = 1;
                } else if (tName.startsWith(baseName + ' ')) {
                    foundAny = true;
                    const numPart = parseInt(tName.substring(baseName.length + 1));
                    if (!isNaN(numPart) && numPart > maxNum) {
                        maxNum = numPart;
                    }
                }
            });
            assignedName = (foundAny || maxNum > 0) ? `${baseName} ${maxNum + 1}` : `${baseName} 1`;
        }

        const defDurInput = document.getElementById('token-default-duration');
        const defDurVal = defDurInput ? parseInt(defDurInput.value) : 0;
        const tokDurToAssign = (!isNaN(defDurVal) && defDurVal > 0) ? defDurVal : undefined;
        let tokSkipFirst = false;
        if (tokDurToAssign && engine.initiative && engine.initiative.active && engine.initiative.participants && engine.initiative.participants.length > 0) {
            tokSkipFirst = true;
        }

        const token = {
            id: 'token_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            name: assignedName,
            nameVisibility: nameVisToAssign,
            originalName: name,
            category: categoryToAssign,
            isEvocation: categoryToAssign === 'evocazioni',
            x: snappedX,
            y: snappedY,
            width: pxSize,
            height: pxSize,
            sizeMultiplier: sizeMultiplier,
            src: src,
            visible: isVisible,
            imageObj: imgObj,
            // SEMPRE FULL VITA!
            hpMax: hpToAssign,
            hpCurrent: hpToAssign,
            hpVisibleToPlayers: hpVisToAssign,
            ac: acToAssign,
            statblock: statblockToAssign,
            pcSheet: pcSheetToAssign,
            durationRounds: tokDurToAssign,
            roundsLeft: tokDurToAssign,
            skipFirstDecrement: tokSkipFirst,
            owner: ownerStrToAssign,
            owners: ownersToAssign
        };
        engine.tokens.push(token);
        upsertTokenInCampaign(token);

        // Seleziona subito il nuovo token e mostra i controlli con i PV
        engine.selectedTokens.clear();
        engine.selectedTokens.add(token.id);
        engine.selectedTokenId = token.id;
        if (typeof window.updateSelectedTokenControls === 'function') {
            window.updateSelectedTokenControls(token);
        }

        engine.renderAll();
        if (isVisible) syncState(true, false);
        else markMapDirty(true);
        if (typeof tokenPanel !== 'undefined' && tokenPanel && tokenPanel.style.display !== 'none') {
            updateMapTokensGallery();
        }
        if (typeof showToast === 'function') {
            const pfx = isVisible
                ? (typeof window.t === 'function' ? window.t('♟️ Token creato:') : '♟️ Token creato:')
                : (typeof window.t === 'function' ? window.t('🙈 Token creato (Invisibile):') : '🙈 Token creato (Invisibile):');
            showToast(`${pfx} "${assignedName}"`);
        }
    };
    imgObj.src = src;
}

document.getElementById('btn-toggle-visibility').addEventListener('click', () => {
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;

    // Se almeno un token del gruppo è nascosto, rendili TUTTI visibili; altrimenti nascondili tutti!
    const makeVisible = targets.some(t => t.visible === false);
    let initUpdated = false;

    targets.forEach(token => {
        token.visible = makeVisible;
        if (engine.initiative && engine.initiative.participants) {
            const pItem = engine.initiative.participants.find(p => p.tokenId === token.id);
            if (pItem) {
                pItem.isHidden = !token.visible;
                initUpdated = true;
            }
        }
    });

    if (initUpdated && typeof renderTrackerList === 'function') {
        renderTrackerList();
    }
    updateVisibilityButtonUI(targets);
    engine.renderAll();
    syncState(true);
    if (targets.length > 1 && typeof showToast === 'function') {
        showToast(makeVisible ? `${targets.length} token resi VISIBILI ai giocatori!` : `${targets.length} token NASCOSTI ai giocatori!`);
    }
});

document.getElementById('token-name-edit').addEventListener('input', (e) => {
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;
    const rawVal = e.target.value;

    if (targets.length === 1) {
        targets[0].name = rawVal;
        if (engine.initiative && engine.initiative.participants) {
            const p = engine.initiative.participants.find(x => x.tokenId === targets[0].id);
            if (p) p.name = rawVal || window.getSmartTokenName(targets[0]);
        }
    } else {
        const base = rawVal.replace(/\s+\d+$/, '').trim();
        targets.forEach((t, idx) => {
            const cat = inferTokenCategory(t);
            t.name = base ? ((cat === 'personaggi' || cat === 'png') ? base : `${base} ${idx + 1}`) : '';
            if (engine.initiative && engine.initiative.participants) {
                const p = engine.initiative.participants.find(x => x.tokenId === t.id);
                if (p) p.name = t.name || window.getSmartTokenName(t);
            }
        });
    }
    queueTokenFieldEdit(targets, { tracker: !!engine.initiative });
});

document.getElementById('token-name-visibility').addEventListener('change', (e) => {
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;
    targets.forEach(t => {
        t.nameVisibility = e.target.value;
        upsertTokenInCampaign(t);
    });
    engine.renderAll();
    syncState(true);
});

document.getElementById('token-edit-size').addEventListener('change', (e) => {
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;
    const mult = parseInt(e.target.value) || 1;
    targets.forEach(token => {
        token.sizeMultiplier = mult;
        token.width = engine.grid.size * mult;
        token.height = engine.grid.size * mult;
        upsertTokenInCampaign(token);
    });
    engine.renderAll();
    syncState(true);
});

document.getElementById('token-edit-category')?.addEventListener('change', async (e) => {
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;
    const newCat = e.target.value;
    if (!TOKEN_CATEGORIES.includes(newCat)) return;
    for (const token of targets) {
        token.category = newCat;
        if ((newCat === 'personaggi' || newCat === 'png') && token.name) {
            token.name = token.name.replace(/\s+1$/, '').trim();
            const nameInput = document.getElementById('token-name-edit');
            if (nameInput && targets.length === 1) nameInput.value = token.name;
        }
        upsertTokenInCampaign(token);
        const libItem = savedTokensLibrary.find(x => x.src === token.src);
        if (libItem) {
            libItem.category = newCat;
            await vttDB.saveToken(libItem);
        }
    }
    engine.renderAll();
    syncState(true);
    if (typeof tokenPanel !== 'undefined' && tokenPanel && tokenPanel.style.display !== 'none') {
        updateMapTokensGallery();
        updateLibraryGallery();
    }
    if (typeof showToast === 'function') {
        const meta = getCategoryMeta(newCat);
        const catName = typeof window.t === 'function' ? window.t(meta.label) : meta.label;
        showToast(`${meta.icon} ${typeof window.t === 'function' ? window.t('Cartella assegnata:') : 'Cartella assegnata:'} ${catName}`);
    }
});

document.getElementById('btn-save-token-to-lib')?.addEventListener('click', async () => {
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;
    const catSelect = document.getElementById('token-edit-category');
    const chosenCat = (catSelect && TOKEN_CATEGORIES.includes(catSelect.value)) ? catSelect.value : 'mostri';
    let savedCount = 0;

    for (const token of targets) {
        if (!token.src) continue;
        token.category = chosenCat;
        if ((chosenCat === 'personaggi' || chosenCat === 'png') && token.name) {
            token.name = token.name.replace(/\s+1$/, '').trim();
        }
        upsertTokenInCampaign(token);
        const cleanSrc = getOrCompressTokenSrc(token) || token.src;
        const baseName = (chosenCat === 'personaggi' || chosenCat === 'png')
            ? ((token.name || token.originalName || 'Token').replace(/\.[^/.]+$/, "").replace(/\s+1$/, '').trim() || 'Token')
            : ((token.name || token.originalName || 'Token').replace(/\.[^/.]+$/, "").replace(/\s+\d+$/, '').trim() || 'Token');
        let existing = savedTokensLibrary.find(x => x.src === cleanSrc || x.src === token.src);
        if (existing) {
            existing.category = chosenCat;
            existing.name = baseName;
            if (token.hpMax > 0) existing.hpMax = token.hpMax;
            await vttDB.saveToken(existing);
        } else {
            const newItem = {
                id: 'token_lib_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6),
                name: baseName,
                src: cleanSrc,
                category: chosenCat,
                hpMax: token.hpMax || 0
            };
            savedTokensLibrary.push(newItem);
            await vttDB.saveToken(newItem);
        }
        savedCount++;
    }

    if (savedCount > 0) {
        updateLibraryGallery();
        updateMapTokensGallery();
        if (typeof showToast === 'function') {
            const meta = getCategoryMeta(chosenCat);
            const catName = typeof window.t === 'function' ? window.t(meta.label) : meta.label;
            showToast(`💾 ${savedCount} token ${typeof window.t === 'function' ? window.t('salvati in Libreria') : 'salvati in Libreria'} (${meta.icon} ${catName})!`);
        }
    }
});

document.getElementById('btn-delete-token').addEventListener('click', () => {
    const toDelete = (engine.selectedTokens && engine.selectedTokens.size > 0)
        ? engine.selectedTokens
        : (engine.selectedTokenId ? new Set([engine.selectedTokenId]) : new Set());

    if (toDelete.size === 0) return;

    const isPlayerToken = (t) => (t && ((Array.isArray(t.owners) && t.owners.length > 0) || (t.owner && t.owner.length > 0) || t.category === 'personaggi' || !!t.pcSheet));
    const pgsInDelete = engine.tokens.filter(t => toDelete.has(t.id) && isPlayerToken(t));

    // Scudo PG: Se stiamo cancellando più token contemporaneamente (es. lasso sui mostri) e sono inclusi accidentalmente dei PG,
    // proteggiamo i PG cancellando solo i mostri/PNG!
    if (toDelete.size > 1 && pgsInDelete.length > 0 && pgsInDelete.length < toDelete.size) {
        engine.tokens = engine.tokens.filter(t => !toDelete.has(t.id) || isPlayerToken(t));
        if (typeof showToast === 'function') {
            showToast("🛡️ Mostri rimossi. I Personaggi dei Giocatori sono stati protetti!");
        }
    } else {
        engine.tokens = engine.tokens.filter(t => !toDelete.has(t.id));
        if (pgsInDelete.length > 0 && typeof showToast === 'function') {
            showToast("🛡️ Token rimosso dalla mappa (è sempre al sicuro nel Roster della Campagna)!");
        }
    }

    engine.selectedTokens.clear();
    engine.selectedTokenId = null;
    updateTokenControlsVisibility(false);
    engine.renderAll();
    syncState();
    if (typeof tokenPanel !== 'undefined' && tokenPanel && tokenPanel.style.display !== 'none') {
        updateMapTokensGallery();
    }
});

// Pulsante esplicito per rimuovere il token direttamente e definitivamente dal Roster della Campagna
document.getElementById('btn-delete-from-campaign')?.addEventListener('click', async () => {
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;
    const names = targets.map(t => t.name || 'Token').join(', ');
    const confirmMsg = typeof window.t === 'function' 
        ? window.t(`Rimuovere definitivamente ${names} dal Roster della Campagna attiva?`)
        : `Rimuovere definitivamente ${names} dal Roster della Campagna attiva?`;
    
    if (await vttConfirm(confirmMsg, { danger: true, okLabel: 'Conferma' })) {
        targets.forEach(tok => {
            currentCampaignTokens = currentCampaignTokens.filter(x => x.id !== tok.id && x.src !== tok.src);
            engine.tokens = engine.tokens.filter(t => t.id !== tok.id);
        });
        scheduleSaveCampaignTokens();
        engine.selectedTokenId = null;
        if (engine.selectedTokens) engine.selectedTokens.clear();
        engine.renderAll();
        syncState(true);
        updateMapTokensGallery();
        updateTokenControlsVisibility(false);
        if (typeof showToast === 'function') {
            showToast(`🗑️ ${names} rimosso dal Roster della Campagna!`);
        }
    }
});


function updateTokenHP(e) {
    const targetTokens = getSelectedTargetTokens();
    if (targetTokens.length === 0) return;

    // Se è stata toccata SOLO la checkbox di visibilità PV, aggiorna la visibilità su tutti i token selezionati senza sovrascrivere i loro PV!
    if (e && e.target && e.target.id === 'token-hp-visible') {
        const isVisible = e.target.checked;
        targetTokens.forEach(token => {
            token.hpVisibleToPlayers = isVisible;
            upsertTokenInCampaign(token);
        });
        engine.renderAll();
        syncState(true);
        return;
    }

    // Se è stato modificato SOLO il campo PV Temporanei (#token-hp-temp)
    if (e && e.target && e.target.id === 'token-hp-temp') {
        const tempVal = Math.max(0, parseInt(e.target.value) || 0);
        targetTokens.forEach(token => {
            token.hpTemp = tempVal;
            if (token.pcSheet) token.pcSheet.hpTemp = tempVal;
            if (engine.initiative && engine.initiative.participants) {
                const pItem = engine.initiative.participants.find(p => p.tokenId === token.id);
                if (pItem) pItem.hpTemp = tempVal;
            }
        });
        queueTokenFieldEdit(targetTokens, { tracker: !!(engine.initiative && engine.initiative.participants) });
        return;
    }

    const maxInput = document.getElementById('token-hp-max');
    const currInput = document.getElementById('token-hp-current');
    const tempInput = document.getElementById('token-hp-temp');
    if (!maxInput || !currInput) return;

    let maxVal = parseInt(maxInput.value) || 0;
    let currVal = parseInt(currInput.value);
    let tempVal = tempInput ? Math.max(0, parseInt(tempInput.value) || 0) : 0;

    const isEditingMax = e && e.target && e.target.id === 'token-hp-max';
    // Se modifichiamo Max e l'attuale era vuoto o 0, porta subito a Full Vita!
    if (isEditingMax && maxVal > 0 && (isNaN(currVal) || currVal === 0 || currInput.value === '')) {
        currVal = maxVal;
        currInput.value = maxVal;
    } else if (isNaN(currVal)) {
        currVal = maxVal > 0 ? maxVal : 0;
        currInput.value = maxVal > 0 ? maxVal : '';
    }

    const isVisible = document.getElementById('token-hp-visible').checked;

    targetTokens.forEach(token => {
        token.hpMax = maxVal;
        token.hpCurrent = currVal;
        token.hpTemp = tempVal;
        if (token.pcSheet) {
            token.pcSheet.hpMax = maxVal;
            token.pcSheet.hpCurrent = currVal;
            token.pcSheet.hpTemp = tempVal;
        }
        token.hpVisibleToPlayers = isVisible;
        if (engine.initiative && engine.initiative.participants) {
            const pItem = engine.initiative.participants.find(p => p.tokenId === token.id);
            if (pItem) {
                pItem.hpCurrent = token.hpCurrent;
                pItem.hpMax = token.hpMax;
                pItem.hpTemp = token.hpTemp;
            }
        }
    });

    queueTokenFieldEdit(targetTokens, { tracker: !!(engine.initiative && engine.initiative.participants) });
}


document.getElementById('token-owner').addEventListener('change', (e) => {
    const val = e.target.value;
    if (!val) return;
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) {
        e.target.value = '';
        return;
    }

    if (val === '__clear__') {
        targets.forEach(t => { setTokenOwners(t, []); upsertTokenInCampaign(t); });
        if (typeof showToast === 'function') showToast('Controllo impostato su: Solo DM');
    } else if (val === '__all__') {
        const allPlayers = getAvailablePlayerNames();
        targets.forEach(t => { setTokenOwners(t, allPlayers); upsertTokenInCampaign(t); });
        if (typeof showToast === 'function') showToast('Controllo assegnato a tutti i giocatori!');
    } else {
        const cleanVal = val.trim();
        targets.forEach(t => {
            const current = getTokenOwners(t);
            if (!current.some(o => o.toLowerCase() === cleanVal.toLowerCase())) {
                current.push(cleanVal);
            }
            setTokenOwners(t, current);
            upsertTokenInCampaign(t);
        });
        if (typeof showToast === 'function') {
            showToast(targets.length > 1 ? `Giocatore ${cleanVal} assegnato a ${targets.length} token!` : `Giocatore ${cleanVal} assegnato al token!`);
        }
    }

    e.target.value = '';
    window.renderTokenOwnersChips();
    syncState(true);
});

document.getElementById('token-hp-current').addEventListener('input', updateTokenHP);
document.getElementById('token-hp-max').addEventListener('input', updateTokenHP);
document.getElementById('token-hp-temp')?.addEventListener('input', updateTokenHP);
document.getElementById('token-hp-current').addEventListener('change', updateTokenHP);
document.getElementById('token-hp-max').addEventListener('change', updateTokenHP);
document.getElementById('token-hp-temp')?.addEventListener('change', updateTokenHP);
document.getElementById('token-hp-visible').addEventListener('change', updateTokenHP);

// Listener CA (Classe Armatura)
document.getElementById('token-ac')?.addEventListener('input', (e) => {
    const val = parseInt(e.target.value) || 0;
    const targetTokens = getSelectedTargetTokens();
    targetTokens.forEach(t => {
        t.ac = val;
        if (engine.initiative && engine.initiative.participants) {
            const p = engine.initiative.participants.find(x => x.tokenId === t.id);
            if (p) p.ac = val;
        }
    });
    queueTokenFieldEdit(targetTokens, { tracker: !!engine.initiative });
});

// Uscita dal campo (change = blur o Invio): salva e invia subito, senza aspettare i 300 ms
['token-name-edit', 'token-hp-current', 'token-hp-max', 'token-hp-temp', 'token-ac'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => flushTokenFieldEdits());
});

// Listener apertura Scheda Statistiche Compendio
document.getElementById('btn-open-statblock')?.addEventListener('click', () => {
    const targets = getSelectedTargetTokens();
    const token = targets.length > 0 ? targets[targets.length - 1] : null;
    if (window.compendium) {
        window.compendium.open(token ? token.statblock : null);
    }
});

// Listener apertura Scheda Personaggio (PG)
document.getElementById('btn-open-pcsheet')?.addEventListener('click', () => {
    const targets = getSelectedTargetTokens();
    const token = targets.length > 0 ? targets[targets.length - 1] : null;
    if (window.pcSheetManager) {
        window.pcSheetManager.open(token);
    }
});


function applyHpMod(isHeal) {
    const modInput = document.getElementById('token-hp-mod');
    let modVal = parseInt(modInput.value);
    if (!isNaN(modVal)) {
        const absVal = Math.abs(modVal);
        
        const targetTokens = getSelectedTargetTokens();
        if (targetTokens.length === 0) return;

        targetTokens.forEach(token => {
            let curr = token.hpCurrent !== undefined ? token.hpCurrent : (token.hpMax || 0);
            const maxHp = token.hpMax || 0;
            let tempHp = Math.max(0, parseInt(token.hpTemp) || (token.pcSheet && parseInt(token.pcSheet.hpTemp)) || 0);

            if (isHeal) {
                let newHp = curr + absVal;
                if (newHp > maxHp && maxHp > 0) newHp = maxHp;
                token.hpCurrent = newHp;
            } else {
                let dmg = absVal;
                if (tempHp > 0) {
                    const absorbed = Math.min(tempHp, dmg);
                    tempHp -= absorbed;
                    dmg -= absorbed;
                    token.hpTemp = tempHp;
                    if (token.pcSheet) token.pcSheet.hpTemp = tempHp;
                }
                let newHp = Math.max(0, curr - dmg);
                token.hpCurrent = newHp;
            }
            if (token.pcSheet) {
                token.pcSheet.hpCurrent = token.hpCurrent;
            }
            upsertTokenInCampaign(token);
            if (engine.initiative && engine.initiative.participants) {
                const pItem = engine.initiative.participants.find(p => p.tokenId === token.id);
                if (pItem) {
                    pItem.hpCurrent = token.hpCurrent;
                    pItem.hpTemp = token.hpTemp || 0;
                }
            }
        });

        const primToken = targetTokens[targetTokens.length - 1];
        if (primToken) {
            document.getElementById('token-hp-current').value = primToken.hpCurrent !== undefined ? primToken.hpCurrent : '';
            const tempInput = document.getElementById('token-hp-temp');
            if (tempInput) {
                const tVal = primToken.hpTemp || 0;
                tempInput.value = tVal > 0 ? tVal : '';
            }
        }

        modInput.value = '';
        if (engine.initiative && engine.initiative.participants && typeof renderTrackerList === 'function') {
            renderTrackerList();
        }
        engine.renderAll();
        syncState(true);
    }
}
document.getElementById('btn-apply-hp-dmg').addEventListener('click', () => applyHpMod(false));
document.getElementById('btn-apply-hp-heal').addEventListener('click', () => applyHpMod(true));

function updateTokenAuraCond() {
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;
    
    let _raw = parseFloat(document.getElementById('token-aura-size').value); if(isNaN(_raw)) _raw = 0; let sizeRaw = Math.max(0.1, _raw);
    
    const unit = document.getElementById('token-aura-unit').value;
    const squares = unit === 'ft' ? sizeRaw / 5 : sizeRaw / 1.5;
    const isActive = document.getElementById('token-aura-active').checked;
    const auraColor = document.getElementById('token-aura-color').value;
    const isHighlight = document.getElementById('token-aura-highlight') ? document.getElementById('token-aura-highlight').checked : true;
    
    const durInput = document.getElementById('token-aura-duration');
    let durVal = durInput ? parseInt(durInput.value) : 0;
    if (isNaN(durVal) || durVal <= 0) durVal = 0;

    let skipFirst = false;
    if (engine.initiative && engine.initiative.active && engine.initiative.participants && engine.initiative.participants.length > 0) {
        const curP = engine.initiative.participants[engine.initiative.currentTurnIndex];
        if (curP && targets.some(t => t.id === curP.tokenId || (t.name && curP.name && t.name.trim().toLowerCase() === curP.name.trim().toLowerCase()))) {
            skipFirst = true;
        }
    }

    targets.forEach(token => {
        token.aura = {
            active: isActive,
            sizeRaw: sizeRaw,
            unit: unit,
            sizePx: squares * engine.grid.size,
            color: auraColor,
            highlightTokens: isHighlight,
            durationRounds: durVal > 0 ? durVal : undefined,
            roundsLeft: durVal > 0 ? durVal : undefined,
            skipFirstDecrement: skipFirst
        };
    });
    
    engine.renderAll();
    syncState(true);
}

document.getElementById('token-aura-active').addEventListener('change', updateTokenAuraCond);
document.getElementById('token-aura-highlight')?.addEventListener('change', updateTokenAuraCond);
document.getElementById('token-aura-size').addEventListener('input', updateTokenAuraCond);
document.getElementById('token-aura-duration')?.addEventListener('input', updateTokenAuraCond);

document.getElementById('token-duration')?.addEventListener('input', (e) => {
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;
    const rawVal = parseInt(e.target.value);
    const durVal = (!isNaN(rawVal) && rawVal > 0) ? rawVal : 0;

    let skipFirst = false;
    let curInitId = null;
    if (durVal > 0 && engine.initiative && engine.initiative.active && engine.initiative.participants && engine.initiative.participants.length > 0) {
        const curP = engine.initiative.participants[engine.initiative.currentTurnIndex];
        if (curP) {
            const curName = (curP.name || '').trim().toLowerCase();
            const isMatch = targets.some(t => {
                if (String(t.id) === String(curP.tokenId)) return true;
                if (t.name && curName && t.name.trim().toLowerCase() === curName) return true;
                if (t.evokerName && curName && (curName === t.evokerName.trim().toLowerCase() || curName.startsWith(t.evokerName.trim().toLowerCase() + ' '))) return true;
                if (isTokenOwnedBy(t, curP.name)) return true;
                return false;
            });
            if (isMatch) {
                skipFirst = true;
                curInitId = curP.id;
            }
        }
    }

    targets.forEach(token => {
        if (durVal > 0) {
            token.durationRounds = durVal;
            token.roundsLeft = durVal;
            token.skipFirstDecrement = skipFirst;
            token._lastDecrementedRound = undefined;
            if (curInitId && !token.casterInitiativeId) token.casterInitiativeId = curInitId;
        } else {
            delete token.durationRounds;
            delete token.roundsLeft;
            delete token.skipFirstDecrement;
            delete token._lastDecrementedRound;
            delete token.casterInitiativeId;
        }
    });

    engine.renderAll();
    syncState(true);
});
document.getElementById('token-aura-unit').addEventListener('change', (e) => {
    const input = document.getElementById('token-aura-size');
    let oldVal = parseFloat(input.value); if(isNaN(oldVal)) oldVal = 0;
    if (e.target.value === 'ft') {
        input.step = '5';
        input.value = Math.round(oldVal / 1.5 * 5);
    } else {
        input.step = '1.5';
        let newVal = (oldVal / 5 * 1.5);
        input.value = Number.isInteger(newVal) ? newVal : newVal.toFixed(1);
    }
    updateTokenAuraCond();
});
document.getElementById('token-aura-color').addEventListener('input', updateTokenAuraCond);

window.renderConditionsList = function() {
    const listDiv = document.getElementById('active-conditions-list');
    if (!listDiv) return;
    listDiv.innerHTML = '';
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;

    // Aggrega tutte le condizioni presenti sui token selezionati
    const condMap = new Map();
    targets.forEach(token => {
        if (token.condition && !token.conditions) {
            if (token.condition.active) token.conditions = [token.condition];
            else token.conditions = [];
            delete token.condition;
        }
        if (!token.conditions) token.conditions = [];
        token.conditions.forEach(cond => {
            const key = (cond.text || cond.type || '').trim();
            if (!key) return;
            if (!condMap.has(key)) {
                condMap.set(key, { cond: cond, count: 1 });
            } else {
                condMap.get(key).count++;
            }
        });
    });

    condMap.forEach((entry, key) => {
        const cond = entry.cond;
        const d = document.createElement('div');
        d.style.display = 'flex';
        d.style.justifyContent = 'space-between';
        d.style.alignItems = 'center';
        d.style.background = '#333';
        d.style.padding = '2px 5px';
        d.style.borderRadius = '3px';
        d.style.borderLeft = '4px solid ' + cond.color;
        d.style.gap = '4px';
        
        const span = document.createElement('span');
        span.style.fontSize = '12px';
        span.style.flex = '1';
        const suffix = (targets.length > 1 && entry.count < targets.length) ? ` (${entry.count}/${targets.length})` : '';
        const rLeft = cond.roundsLeft !== undefined ? cond.roundsLeft : cond.durationRounds;
        const durText = (rLeft !== undefined && rLeft !== null && Number(rLeft) > 0) ? ` ⏳ ${rLeft} rnd` : '';
        span.innerText = cond.text + durText + suffix;
        
        const btn = document.createElement('button');
        btn.innerText = 'X';
        btn.style.background = '#f44336';
        btn.style.color = 'white';
        btn.style.border = 'none';
        btn.style.borderRadius = '3px';
        btn.style.cursor = 'pointer';
        
        btn.onclick = () => {
            targets.forEach(token => {
                if (Array.isArray(token.conditions)) {
                    token.conditions = token.conditions.filter(c => (c.text || c.type || '').trim() !== key);
                    token._condRingCacheKey = null;
                }
            });
            renderConditionsList();
            engine.renderAll();
            syncState(true);
        };
        
        d.appendChild(span);
        d.appendChild(btn);
        listDiv.appendChild(d);
    });
};

document.getElementById('token-condition-type')?.addEventListener('change', (e) => {
    const val = (e.target.value || '').toLowerCase();
    const colorInput = document.getElementById('token-condition-color');
    if (!colorInput) return;
    const defaultColors = {
        'paralizzato': '#ffb300',
        'avvelenato': '#4caf50',
        'accecato': '#9e9e9e',
        'affascinato': '#e91e63',
        'afferrato': '#ff7043',
        'assordato': '#78909c',
        'inabile': '#ef5350',
        'invisibile': '#80deea',
        'pietrificato': '#8d6e63',
        'privo di sensi': '#b71c1c',
        'prono': '#ffa726',
        'spaventato': '#ab47bc',
        'stordito': '#ffee58',
        'trattenuto': '#ff8a65',
        'sfinimento': '#5c6bc0'
    };
    for (const [k, hex] of Object.entries(defaultColors)) {
        if (val.startsWith(k)) {
            colorInput.value = hex;
            break;
        }
    }
});

document.getElementById('btn-add-condition').addEventListener('click', () => {
    const targets = getSelectedTargetTokens();
    if (targets.length === 0) return;
    
    const cType = document.getElementById('token-condition-type').value;
    const cLang = document.getElementById('token-condition-lang').value;
    const parts = cType.split(',');
    const text = cLang === 'it' ? parts[0] : parts[1];
    const color = document.getElementById('token-condition-color').value;
    const durInput = document.getElementById('token-condition-duration');
    let durVal = durInput ? parseInt(durInput.value) : 0;
    if (isNaN(durVal) || durVal <= 0) durVal = 0;

    let skipFirst = false;
    if (durVal > 0 && engine.initiative && engine.initiative.active && engine.initiative.participants && engine.initiative.participants.length > 0) {
        const curP = engine.initiative.participants[engine.initiative.currentTurnIndex];
        if (curP && targets.some(t => t.id === curP.tokenId || (t.name && curP.name && t.name.trim().toLowerCase() === curP.name.trim().toLowerCase()))) {
            skipFirst = true;
        }
    }
    
    targets.forEach(token => {
        if (!token.conditions) {
            if (token.condition && token.condition.active) token.conditions = [token.condition];
            else token.conditions = [];
            delete token.condition;
        }
        const existingIdx = token.conditions.findIndex(c => (c.text || '') === text);
        if (existingIdx >= 0) {
            token.conditions[existingIdx].color = color;
            token.conditions[existingIdx].durationRounds = durVal > 0 ? durVal : undefined;
            token.conditions[existingIdx].roundsLeft = durVal > 0 ? durVal : undefined;
            token.conditions[existingIdx].skipFirstDecrement = skipFirst;
        } else {
            token.conditions.push({
                type: cType,
                lang: cLang,
                color: color,
                text: text,
                durationRounds: durVal > 0 ? durVal : undefined,
                roundsLeft: durVal > 0 ? durVal : undefined,
                skipFirstDecrement: skipFirst
            });
        }
        token._condRingCacheKey = null;
        upsertTokenInCampaign(token);
    });
    
    if (durInput) durInput.value = '';
    renderConditionsList();
    engine.renderAll();
    syncState(true);
});


document.getElementById('note-title').addEventListener('input', () => {
    if(selectedNote) selectedNote.title = document.getElementById('note-title').value;
    syncState();
});
document.getElementById('note-text').addEventListener('input', () => {
    if(selectedNote) selectedNote.text = document.getElementById('note-text').value;
    syncState();
});
document.getElementById('btn-delete-note').addEventListener('click', () => {
    if(!selectedNote) return;
    engine.notes = engine.notes.filter(n => n !== selectedNote);
    selectedNote = null;
    document.getElementById('selected-note-controls').style.display = 'none';
    engine.renderAll();
    syncState();
});

document.getElementById('aoe-type').addEventListener('change', (e) => {
    document.getElementById('aoe-width').style.display = e.target.value === 'line' ? 'block' : 'none';
});

document.getElementById('aoe-unit').addEventListener('change', (e) => {
    const input = document.getElementById('aoe-size');
    const inputW = document.getElementById('aoe-width');
    let oldVal = parseFloat(input.value); if (isNaN(oldVal)) oldVal = 0;
    let oldW = parseFloat(inputW.value); if (isNaN(oldW)) oldW = 5;
    if (e.target.value === 'ft') {
        input.step = '5';
        input.value = Math.round(oldVal / 1.5 * 5);
        inputW.step = '1';
        inputW.value = Math.round(oldW / 1.5 * 5);
    } else {
        input.step = '1.5';
        let newVal = (oldVal / 5 * 1.5);
        input.value = Number.isInteger(newVal) ? newVal : newVal.toFixed(1);
        inputW.step = '0.5';
        let newW = (oldW / 5 * 1.5);
        inputW.value = Number.isInteger(newW) ? newW : newW.toFixed(1);
    }
});

// AoE Logic
document.getElementById('btn-add-aoe').addEventListener('click', () => {
    const type = document.getElementById('aoe-type').value;
    let _raw = parseFloat(document.getElementById('aoe-size').value); if(isNaN(_raw)) _raw = 15; const rawSize = Math.max(0.1, _raw);
    const unit = document.getElementById('aoe-unit').value;
    const sizeFt = unit === 'm' ? (rawSize / 1.5) * 5 : rawSize;
    let _w = parseFloat(document.getElementById('aoe-width').value); if(isNaN(_w)) _w = 5; _w = Math.max(0.1, _w);
    const widthFt = unit === 'm' ? (_w / 1.5) * 5 : _w;
    const color = document.getElementById('aoe-color').value;
    const centerWorld = engine.getSafeAoESpawnPosition 
        ? engine.getSafeAoESpawnPosition(type, sizeFt, widthFt)
        : engine.screenToWorld(engine.layers.ui.width/2, engine.layers.ui.height/2);

    const highlightTokens = document.getElementById('aoe-highlight-tokens') ? document.getElementById('aoe-highlight-tokens').checked : true;
    const aoeVisSelect = document.getElementById('aoe-visibility');
    const isShapeVisible = aoeVisSelect ? (aoeVisSelect.value !== 'hidden') : true;

    const durInput = document.getElementById('aoe-duration');
    let durVal = durInput ? parseInt(durInput.value) : 0;
    if (isNaN(durVal) || durVal <= 0) durVal = 0;

    let casterTokenId = null;
    let casterName = 'DM';
    let casterId = null;
    let skipFirst = false;

    const curP = (engine.initiative && engine.initiative.active && engine.initiative.participants && engine.initiative.participants.length > 0)
        ? engine.initiative.participants[engine.initiative.currentTurnIndex]
        : null;

    if (engine.selectedTokenId) {
        const selTok = engine.tokens.find(t => t.id === engine.selectedTokenId);
        if (selTok) {
            casterTokenId = selTok.id;
            casterName = selTok.name;
            casterId = 'tok_' + selTok.id;
            if (curP && (String(curP.tokenId) === String(selTok.id) || (curP.name && selTok.name && curP.name.trim().toLowerCase() === selTok.name.trim().toLowerCase()))) {
                skipFirst = true;
            }
        }
    } else if (curP) {
        casterId = curP.id;
        casterName = curP.name;
        casterTokenId = curP.tokenId || null;
        skipFirst = true; // Lanciato durante il suo turno: non scalare alla chiusura di questo stesso turno!
    }

    const newShapeId = 'aoe_' + Date.now();
    const newShape = {
        id: newShapeId,
        type: type,
        x: centerWorld.x,
        y: centerWorld.y,
        sizeFt: sizeFt,
        widthFt: widthFt,
        color: color,
        angle: 0,
        visible: isShapeVisible,
        highlightTokens: highlightTokens,
        durationRounds: durVal > 0 ? durVal : undefined,
        roundsLeft: durVal > 0 ? durVal : undefined,
        casterId: casterId,
        casterTokenId: casterTokenId,
        casterName: casterName,
        skipFirstDecrement: skipFirst
    };
    engine.shapes.push(newShape);

    // Auto-seleziona la nuova sagoma creata per permetterne la modifica immediata
    engine.selectedShapeId = newShapeId;
    const aoePanelEl = document.getElementById('aoe-panel') || document.getElementById('aoe-controls');
    if (aoePanelEl) aoePanelEl.style.display = 'flex';
    const shapeControls = document.getElementById('selected-shape-controls');
    if (shapeControls) {
        shapeControls.style.display = 'flex';
        const wCtrl = document.getElementById('shape-edit-width');
        if (wCtrl) wCtrl.style.display = type === 'line' ? 'block' : 'none';
        const unitEl = document.getElementById('shape-edit-unit');
        if (unitEl) unitEl.value = 'ft';
        const szEl = document.getElementById('shape-edit-size');
        if (szEl) { szEl.step = '5'; szEl.value = Math.round(sizeFt * 10) / 10; }
        const wEl = document.getElementById('shape-edit-width');
        if (wEl) { wEl.step = '1'; wEl.value = widthFt !== undefined ? Math.round(widthFt * 10) / 10 : 5; }
        const hlCb = document.getElementById('shape-edit-highlight-tokens');
        if (hlCb) hlCb.checked = highlightTokens !== false;
        const durEdit = document.getElementById('shape-edit-duration');
        if (durEdit) durEdit.value = durVal > 0 ? durVal : '';
        updateShapeVisibilityUI(newShape);
    }

    engine.renderAll();
    syncState(true);
});

function updateShapeVisibilityUI(shape) {
    if (!shape) return;
    const isVis = shape.visible !== false;
    const visSelect = document.getElementById('shape-edit-visibility');
    if (visSelect) {
        visSelect.value = isVis ? 'visible' : 'hidden';
    }
    const visBtn = document.getElementById('btn-shape-toggle-visibility');
    if (visBtn) {
        if (isVis) {
            visBtn.innerHTML = '👁️ Visibile';
            visBtn.style.background = '#2e7d32';
            visBtn.style.borderColor = '#66bb6a';
            visBtn.title = 'Clicca per nascondere questa sagoma ai giocatori';
        } else {
            visBtn.innerHTML = '🙈 Nascosta';
            visBtn.style.background = '#6a1b9a';
            visBtn.style.borderColor = '#ba68c8';
            visBtn.title = 'Clicca per rendere questa sagoma visibile ai giocatori';
        }
    }
}
window.updateShapeVisibilityUI = updateShapeVisibilityUI;

const shapeEditVisibility = document.getElementById('shape-edit-visibility');
if (shapeEditVisibility) {
    shapeEditVisibility.addEventListener('change', (e) => {
        const shape = engine.shapes.find(s => s.id === engine.selectedShapeId);
        if (shape) {
            shape.visible = (e.target.value !== 'hidden');
            updateShapeVisibilityUI(shape);
            engine.renderTokensLayer();
            syncState(true);
            if (typeof showToast === 'function') {
                showToast(shape.visible ? '👁️ Sagoma AoE visibile ai giocatori' : '🙈 Sagoma AoE nascosta ai giocatori (visibile solo al DM)');
            }
        }
    });
}

const btnShapeToggleVisibility = document.getElementById('btn-shape-toggle-visibility');
if (btnShapeToggleVisibility) {
    btnShapeToggleVisibility.addEventListener('click', () => {
        const shape = engine.shapes.find(s => s.id === engine.selectedShapeId);
        if (shape) {
            shape.visible = (shape.visible === false);
            updateShapeVisibilityUI(shape);
            engine.renderTokensLayer();
            syncState(true);
            if (typeof showToast === 'function') {
                showToast(shape.visible ? '👁️ Sagoma AoE visibile ai giocatori' : '🙈 Sagoma AoE nascosta ai giocatori (visibile solo al DM)');
            }
        }
    });
}

const shapeEditDuration = document.getElementById('shape-edit-duration');
if (shapeEditDuration) {
    shapeEditDuration.addEventListener('input', () => {
        const shape = engine.shapes.find(s => s.id === engine.selectedShapeId);
        if (shape) {
            const raw = parseInt(shapeEditDuration.value);
            if (!isNaN(raw) && raw > 0) {
                shape.durationRounds = raw;
                shape.roundsLeft = raw;

                const curP = (engine.initiative && engine.initiative.active && engine.initiative.participants && engine.initiative.participants.length > 0)
                    ? engine.initiative.participants[engine.initiative.currentTurnIndex]
                    : null;

                // Se la sagoma non ha ancora un incantatore valido, collegala al token selezionato o al partecipante di turno
                if (!shape.casterTokenId && (!shape.casterName || shape.casterName === 'DM')) {
                    if (engine.selectedTokenId) {
                        const selTok = engine.tokens.find(t => t.id === engine.selectedTokenId);
                        if (selTok) {
                            shape.casterTokenId = selTok.id;
                            shape.casterName = selTok.name;
                            shape.casterId = 'tok_' + selTok.id;
                        }
                    } else if (curP) {
                        shape.casterId = curP.id;
                        shape.casterName = curP.name;
                        shape.casterTokenId = curP.tokenId || null;
                    }
                }

                // Se impostato durante il turno dell'incantatore in combattimento, salta il primo decremento
                if (curP) {
                    const curName = (curP.name || '').trim().toLowerCase();
                    const sCaster = (shape.casterName || '').trim().toLowerCase();
                    if ((shape.casterTokenId && String(curP.tokenId) === String(shape.casterTokenId)) ||
                        (shape.casterId && String(curP.id) === String(shape.casterId)) ||
                        (shape.casterInitiativeId && String(curP.id) === String(shape.casterInitiativeId)) ||
                        curName === sCaster || curName.startsWith(sCaster + ' ') || curName.includes(sCaster)) {
                        shape.skipFirstDecrement = true;
                        shape.casterInitiativeId = curP.id;
                    }
                }
            } else {
                shape.durationRounds = 0;
                delete shape.roundsLeft;
                delete shape.skipFirstDecrement;
                delete shape.casterInitiativeId;
            }
            engine.renderTokensLayer();
            syncState();
        }
    });
}

const shapeEditHighlight = document.getElementById('shape-edit-highlight-tokens');
if (shapeEditHighlight) {
    shapeEditHighlight.addEventListener('change', (e) => {
        const shape = engine.shapes.find(s => s.id === engine.selectedShapeId);
        if (shape) {
            shape.highlightTokens = e.target.checked;
            engine.renderTokensLayer();
            syncState();
        }
    });
}

document.getElementById('btn-shape-rot-left').addEventListener('click', () => {
    const shape = engine.shapes.find(s => s.id === engine.selectedShapeId);
    if (shape) { shape.angle -= 15; engine.renderAll(); syncState(); }
});

document.getElementById('btn-shape-rot-right').addEventListener('click', () => {
    const shape = engine.shapes.find(s => s.id === engine.selectedShapeId);
    if (shape) { shape.angle += 15; engine.renderAll(); syncState(); }
});

function updateShapeSize() {
    const shape = engine.shapes.find(s => s.id === engine.selectedShapeId);
    if (shape) {
        let _raw = parseFloat(document.getElementById('shape-edit-size').value); if(isNaN(_raw)) _raw = 0; const rawSize = Math.max(0.1, _raw);
        let _w = parseFloat(document.getElementById('shape-edit-width').value); if(isNaN(_w)) _w = 5; _w = Math.max(0.1, _w);
        const unit = document.getElementById('shape-edit-unit').value;
        shape.sizeFt = unit === 'm' ? (rawSize / 1.5) * 5 : rawSize;
        shape.widthFt = unit === 'm' ? (_w / 1.5) * 5 : _w;
        engine.renderAll(); syncState(); 
    }
}
document.getElementById('shape-edit-size').addEventListener('input', updateShapeSize);
document.getElementById('shape-edit-width').addEventListener('input', updateShapeSize);
document.getElementById('shape-edit-unit').addEventListener('change', (e) => {
    const shape = engine.shapes.find(s => s.id === engine.selectedShapeId);
    if (!shape) return;
    const input = document.getElementById('shape-edit-size');
    const inputW = document.getElementById('shape-edit-width');
    let oldVal = parseFloat(input.value); if(isNaN(oldVal)) oldVal = 0;
    let oldW = parseFloat(inputW.value); if(isNaN(oldW)) oldW = 5;
    if (e.target.value === 'ft') {
        input.step = '5';
        input.value = Math.round(oldVal / 1.5 * 5);
        inputW.step = '1';
        inputW.value = Math.round(oldW / 1.5 * 5);
    } else {
        input.step = '1.5';
        let newVal = (oldVal / 5 * 1.5);
        input.value = Number.isInteger(newVal) ? newVal : newVal.toFixed(1);
        inputW.step = '0.5';
        let newW = (oldW / 5 * 1.5);
        inputW.value = Number.isInteger(newW) ? newW : newW.toFixed(1);
    }
    updateShapeSize();
});

document.getElementById('btn-delete-shape').addEventListener('click', () => {
    engine.shapes = engine.shapes.filter(s => s.id !== engine.selectedShapeId);
    engine.selectedShapeId = null;
    document.getElementById('selected-shape-controls').style.display = 'none';
    engine.renderAll();
    syncState();
});


// Canvas Interactions
const uiLayer = engine.layers.ui;
let _cachedUiRect = null;
let _cachedUiRectTime = 0;
window.addEventListener('resize', () => { _cachedUiRect = null; });

function getUiLayerRect() {
    const now = performance.now();
    if (!_cachedUiRect || (now - _cachedUiRectTime > 250)) {
        _cachedUiRect = uiLayer.getBoundingClientRect();
        _cachedUiRectTime = now;
    }
    return _cachedUiRect;
}

function getEventPos(e) {
    const rect = getUiLayerRect();
    if (e && e.touches && e.touches.length > 0) {
        return { x: e.touches[0].clientX - rect.left, y: e.touches[0].clientY - rect.top };
    }
    if (e && e.changedTouches && e.changedTouches.length > 0) {
        return { x: e.changedTouches[0].clientX - rect.left, y: e.changedTouches[0].clientY - rect.top };
    }
    if (e && e.clientX !== undefined) {
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
    return { x: typeof startMouseX !== 'undefined' ? startMouseX : 0, y: typeof startMouseY !== 'undefined' ? startMouseY : 0 };
}

function openTokenStatblock(token) {
    if (!token) return;
    const now = Date.now();
    if (now - lastStatblockOpenTime < 350) return;
    lastStatblockOpenTime = now;

    const isEvoc = token.isEvocation || token.category === 'evocazioni';
    // Non aprire MAI la scheda PG per evocazioni, mostri o token senza scheda PG!
    // Alcuni adattatori possono aprire una scheda vergine anche su un token "personaggi" senza scheda (impostazione dell'adattatore)
    const pcWithoutSheet = !!(window.systemManager && typeof window.systemManager.ui === 'function' && window.systemManager.ui().pcWithoutSheet);
    const isRealPc = !isEvoc && !token.statblock && (token.pcSheet || (inferTokenCategory(token) === 'personaggi' && (token.pcSheet || token.hasPcSheet || pcWithoutSheet)));
    if (isRealPc) {
        if (window.pcSheetManager) {
            window.pcSheetManager.open(token);
            return;
        }
    }
    // Sistemi senza schede degli avversari: il doppio clic su un token non personaggio non apre nulla
    if (window.systemManager && typeof window.systemManager.ui === 'function' && window.systemManager.ui().hideStatblockButton) return;

    if (window.compendium) {
        window.compendium.open(token.statblock || null);
    }
}

function handleDoubleClick(e) {
    if (e.button !== 0) return;
    if (currentTool.startsWith('draw-') || currentTool.startsWith('fog-') || currentTool === 'laser') return;

    const pos = getEventPos(e);
    const worldPos = engine.screenToWorld(pos.x, pos.y);

    for (let i = engine.tokens.length - 1; i >= 0; i--) {
        const t = engine.tokens[i];
        if (worldPos.x >= t.x && worldPos.x <= t.x + t.width &&
            worldPos.y >= t.y && worldPos.y <= t.y + t.height) {
            engine.selectedTokens.clear();
            engine.selectedTokens.add(t.id);
            engine.selectedTokenId = t.id;
            if (window.updateSelectedTokenControls) {
                window.updateSelectedTokenControls(t);
            }
            engine.renderAll();
            openTokenStatblock(t);
            break;
        }
    }
}

uiLayer.addEventListener('mousedown', handleStart);
uiLayer.addEventListener('touchstart', handleStart, {passive: false});

window.addEventListener('mousemove', handleMove);
window.addEventListener('touchmove', handleMove, {passive: false});

window.addEventListener('mouseup', handleEnd);
window.addEventListener('touchend', handleEnd);
window.addEventListener('blur', () => {
    if (isDragging || isPanning || (engine && engine.lasso)) {
        handleEnd({});
    }
});
uiLayer.addEventListener('dblclick', handleDoubleClick);

uiLayer.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
    }
    const pos = getEventPos(e);
    const worldPosBefore = engine.screenToWorld(pos.x, pos.y);
    
    if (e.deltaY < 0) engine.scale *= 1.1;
    else engine.scale /= 1.1;
    engine.scale = Math.max(0.1, Math.min(engine.scale, 10));

    const worldPosAfter = engine.screenToWorld(pos.x, pos.y);
    engine.offsetX += (worldPosAfter.x - worldPosBefore.x) * engine.scale;
    engine.offsetY += (worldPosAfter.y - worldPosBefore.y) * engine.scale;

    engine.renderViewport();
    if (isViewSyncActive) {
        sendViewSync();
    }
    if (currentMapBase64) markMapDirty(true);
});

let isPinching = false;
let pinchStartDist = 0;
let pinchStartScale = 1;
let pinchStartWorldPos = null;
let pinchMidX = 0;
let pinchMidY = 0;

function handleStart(e) {
    if (e.touches && e.touches.length >= 2) {
        e.preventDefault();
        if (pingTimeout) {
            clearTimeout(pingTimeout);
            pingTimeout = null;
        }
        isPinching = true;
        isDragging = false;
        isPanning = false;
        activeStroke = null;
        activeStrokeType = null;
        clickedTokenForInteraction = null;
        clickedShapeForInteraction = null;
        pendingDeselect = false;
        if (engine && engine.lasso) engine.lasso = null;

        const rect = uiLayer.getBoundingClientRect();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        pinchStartDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        pinchStartScale = engine.scale;

        pinchMidX = (t0.clientX + t1.clientX) / 2 - rect.left;
        pinchMidY = (t0.clientY + t1.clientY) / 2 - rect.top;
        pinchStartWorldPos = engine.screenToWorld(pinchMidX, pinchMidY);
        return;
    }

    e.preventDefault();
    if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
    }
    const pos = getEventPos(e);
    
    if (e.button === 1 || e.button === 2) {
        if (!document.getElementById('lock-dm-map-toggle').checked) {
            isPanning = true;
            startPanX = pos.x - engine.offsetX;
            startPanY = pos.y - engine.offsetY;
            document.body.classList.add('vtt-dragging');
        }
        return;
    }

    const worldPos = engine.screenToWorld(pos.x, pos.y);
    isDragging = true;
    startMouseX = pos.x;
    startMouseY = pos.y;
    document.body.classList.add('vtt-dragging');

    if (currentTool === 'select-lasso') {
        let clickedToken = null;
        const isTouch = e && e.touches && e.touches.length > 0;
        const pad = isTouch ? (10 / Math.min(1, engine.scale)) : 0;
        for (let i = engine.tokens.length - 1; i >= 0; i--) {
            const t = engine.tokens[i];
            if (worldPos.x >= t.x - pad && worldPos.x <= t.x + t.width + pad &&
                worldPos.y >= t.y - pad && worldPos.y <= t.y + t.height + pad) {
                clickedToken = t;
                break;
            }
        }

        if (clickedToken && engine.selectedTokens && engine.selectedTokens.has(clickedToken.id)) {
            // L'utente ha selezionato con il lazo e ora clicca su un token del gruppo per muoverlo:
            // Passa automaticamente a 'move' e attiva il trascinamento del gruppo senza perdere la selezione!
            currentTool = 'move';
            document.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === 'move'));
            updateToolControlsVisibility();
            activeStroke = clickedToken;
            activeStrokeType = 'token';
            activeStroke._hasMovedDuringDrag = false;
            activeStroke._freeMoveShift = !!(e.shiftKey || window._vttShiftDown);
            activeStroke._shiftTogglePending = false;
            engine.selectedTokenId = clickedToken.id;
            if (engine.selectedTokens.size > 1) {
                activeStroke._groupDragOffsets = engine.tokens
                    .filter(gt => gt.id !== activeStroke.id && engine.selectedTokens.has(gt.id))
                    .map(gt => ({ token: gt, dx: gt.x - activeStroke.x, dy: gt.y - activeStroke.y }));
            } else {
                activeStroke._groupDragOffsets = null;
            }
            if (window.vttDragRuler) {
                window.vttDragRuler.start(activeStroke, {
                    freeMove: !!activeStroke._freeMoveShift,
                    groupTokens: activeStroke._groupDragOffsets ? activeStroke._groupDragOffsets.map(o => o.token) : null
                });
            }
            if (pingTimeout) { clearTimeout(pingTimeout); pingTimeout = null; }
            pendingDeselect = false;
            
            // Ping su token del gruppo se tenuto premuto
            const pingTargetX = clickedToken.x + (clickedToken.width || 0) / 2;
            const pingTargetY = clickedToken.y + (clickedToken.height || 0) / 2;
            pingTimeout = setTimeout(() => {
                pingTimeout = null;
                isPanning = false;
                pendingDeselect = false;
                isDragging = false;
                activeStroke = null;
                activeStrokeType = null;
                clickedTokenForInteraction = null;
                if (window.vttDragRuler) window.vttDragRuler.end();
                const pId = 'dm_ping_' + Date.now();
                window.lastReceivedPingId = pId;
                engine.pings.push({id: pId, x: pingTargetX, y: pingTargetY, start: Date.now(), color: '#ffcc00'});
                engine.renderUI();
                network.send({ type: 'PING', payload: { id: pId, x: pingTargetX, y: pingTargetY, color: '#ffcc00', t: Date.now() } });
            }, 600);
            
            engine.renderAll();
            return;
        }

        engine.lasso = { startX: worldPos.x, startY: worldPos.y, endX: worldPos.x, endY: worldPos.y };
        if (!e.shiftKey) {
            engine.selectedTokens.clear();
            engine.selectedTokenId = null;
            updateTokenControlsVisibility(false);
        }
        engine.renderAll();
        if (pingTimeout) { clearTimeout(pingTimeout); pingTimeout = null; }
        pendingDeselect = false;
        return;
    }

    if (currentTool === 'move') {
        selectedNote = null;
        document.getElementById('selected-note-controls').style.display = 'none';
        
        let clickedEntity = null;
        
        // 1. Controlla prima il badge o la maniglia AoE in primo piano (priorità di click assoluta sopra i token)
        if (!clickedEntity && engine.shapes && engine.shapes.length > 0) {
            for (let i = engine.shapes.length - 1; i >= 0; i--) {
                const s = engine.shapes[i];
                const dx = worldPos.x - s.x;
                const dy = worldPos.y - s.y;
                const hasTimer = s.durationRounds !== undefined && s.durationRounds !== null && Number(s.durationRounds) > 0;
                let isHit = false;
                if (hasTimer) {
                    isHit = (Math.abs(dx) <= 26 && Math.abs(dy) <= 16) || (dx*dx + dy*dy <= 650);
                } else {
                    isHit = (dx*dx + dy*dy <= 400);
                }
                if (isHit) {
                    clickedEntity = { type: 'shape', ref: s };
                    break;
                }
            }
        }

        // Cerca Note prima
        if (!clickedEntity) {
            for(const n of engine.notes) {
                if (worldPos.x >= n.x - 15 && worldPos.x <= n.x + 15 && worldPos.y >= n.y - 15 && worldPos.y <= n.y + 15) {
                    clickedEntity = { type: 'note', ref: n };
                    break;
                }
            }
        }

        // Cerca token se non hai cliccato una nota o una sagoma
        if (!clickedEntity) {
            const isTouch = e && e.touches && e.touches.length > 0;
            const pad = isTouch ? (10 / Math.min(1, engine.scale)) : 0;
            for (let i = engine.tokens.length - 1; i >= 0; i--) {
                const t = engine.tokens[i];
                if (worldPos.x >= t.x - pad && worldPos.x <= t.x + t.width + pad &&
                    worldPos.y >= t.y - pad && worldPos.y <= t.y + t.height + pad) {
                    clickedEntity = { type: 'token', ref: t };
                    clickedTokenForInteraction = t;
                    break;
                }
            }
        }

        // Fallback per click su sagoma AoE (maniglia o corpo della sagoma)
        if (!clickedEntity && engine.shapes && engine.shapes.length > 0) {
            const handleRadius = Math.max(28, 28 / Math.min(1, engine.scale || 1));
            const handleRadiusSq = handleRadius * handleRadius;

            // 1. Priorità al badge / maniglia centrale
            for (let i = engine.shapes.length - 1; i >= 0; i--) {
                const s = engine.shapes[i];
                const dx = worldPos.x - s.x;
                const dy = worldPos.y - s.y;
                if (dx*dx + dy*dy <= handleRadiusSq) {
                    clickedEntity = { type: 'shape', ref: s };
                    break;
                }
            }

            // 2. Se non ha cliccato la maniglia, verifica se ha cliccato sul corpo della sagoma
            if (!clickedEntity && engine.isPointInShape) {
                for (let i = engine.shapes.length - 1; i >= 0; i--) {
                    const s = engine.shapes[i];
                    if (engine.isPointInShape(worldPos.x, worldPos.y, s)) {
                        clickedEntity = { type: 'shape', ref: s };
                        break;
                    }
                }
            }
        }

        engine.selectedShapeId = null;
        document.getElementById('selected-shape-controls').style.display = 'none';

        if (clickedEntity) {
            if (pingTimeout) { clearTimeout(pingTimeout); pingTimeout = null; }
            pendingDeselect = false;
            const ent = clickedEntity.ref;
            if (clickedEntity.type === 'note') {
                engine.selectedTokenId = null;
                updateTokenControlsVisibility(false);
                selectedNote = ent;
                document.getElementById('selected-note-controls').style.display = 'block';
                document.getElementById('note-title').value = ent.title || "";
                document.getElementById('note-text').value = ent.text || "";
                activeStroke = ent;
                activeStrokeType = 'note';

                pingTimeout = setTimeout(() => {
                    pingTimeout = null;
                    isPanning = false;
                    pendingDeselect = false;
                    isDragging = false;
                    activeStroke = null;
                    activeStrokeType = null;
                    const pId = 'dm_ping_' + Date.now();
                    window.lastReceivedPingId = pId;
                    engine.pings.push({id: pId, x: ent.x, y: ent.y, start: Date.now(), color: '#ffcc00'});
                    engine.renderUI();
                    network.send({ type: 'PING', payload: { id: pId, x: ent.x, y: ent.y, color: '#ffcc00', t: Date.now() } });
                }, 600);
            } else if (clickedEntity.type === 'token') {
                if (e.shiftKey) {
                    if (engine.selectedTokens.has(ent.id)) {
                        // Non deselezionare subito al mousedown: se l'utente trascina col mouse tenendo premuto Shift,
                        // serve per il movimento fluido senza calamita (grid snap). Se invece rilascia senza muovere, fa toggle selezione!
                        ent._shiftTogglePending = true;
                        engine.selectedTokenId = ent.id;
                        activeStroke = ent;
                        activeStrokeType = 'token';
                    } else {
                        ent._shiftTogglePending = false;
                        engine.selectedTokens.add(ent.id);
                        engine.selectedTokenId = ent.id;
                        activeStroke = ent;
                        activeStrokeType = 'token';
                    }
                } else {
                    ent._shiftTogglePending = false;
                    if (!engine.selectedTokens.has(ent.id)) {
                        engine.selectedTokens.clear();
                        engine.selectedTokens.add(ent.id);
                    }
                    engine.selectedTokenId = ent.id;
                    activeStroke = ent;
                    activeStrokeType = 'token';
                }
                if (activeStroke) {
                    activeStroke._hasMovedDuringDrag = false;
                    activeStroke._freeMoveShift = !!(e.shiftKey || window._vttShiftDown);
                    activeStroke._dragStartX = activeStroke.x;
                    activeStroke._dragStartY = activeStroke.y;
                }

                // Se stiamo trascinando un token che fa parte di una selezione multipla, prepara gli offset del gruppo!
                if (activeStroke && engine.selectedTokens && engine.selectedTokens.size > 1 && engine.selectedTokens.has(activeStroke.id)) {
                    activeStroke._groupDragOffsets = engine.tokens
                        .filter(gt => gt.id !== activeStroke.id && engine.selectedTokens.has(gt.id))
                        .map(gt => {
                            gt._dragStartX = gt.x;
                            gt._dragStartY = gt.y;
                            return { token: gt, dx: gt.x - activeStroke.x, dy: gt.y - activeStroke.y };
                        });
                } else if (activeStroke) {
                    activeStroke._groupDragOffsets = null;
                }
                
                if (activeStroke && window.vttDragRuler) {
                    window.vttDragRuler.start(activeStroke, {
                        freeMove: !!activeStroke._freeMoveShift,
                        groupTokens: activeStroke._groupDragOffsets ? activeStroke._groupDragOffsets.map(o => o.token) : null
                    });
                }
                if (engine.selectedTokenId || (engine.selectedTokens && engine.selectedTokens.size > 0)) {
                    const prim = engine.tokens.find(t => t.id === engine.selectedTokenId) || ent;
                    if (window.updateSelectedTokenControls) window.updateSelectedTokenControls(prim);
                } else {
                    updateTokenControlsVisibility(false);
                }

                // Avvia Ping su Creatura se tenuta premuta (senza shift)
                if (!e.shiftKey) {
                    const pingTargetX = ent.x + (ent.width || 0) / 2;
                    const pingTargetY = ent.y + (ent.height || 0) / 2;
                    pingTimeout = setTimeout(() => {
                        pingTimeout = null;
                        isPanning = false;
                        pendingDeselect = false;
                        isDragging = false;
                        activeStroke = null;
                        activeStrokeType = null;
                        clickedTokenForInteraction = null;
                        if (window.vttDragRuler) window.vttDragRuler.end();
                        const pId = 'dm_ping_' + Date.now();
                        window.lastReceivedPingId = pId;
                        engine.pings.push({id: pId, x: pingTargetX, y: pingTargetY, start: Date.now(), color: '#ffcc00'});
                        engine.renderUI();
                        network.send({ type: 'PING', payload: { id: pId, x: pingTargetX, y: pingTargetY, color: '#ffcc00', t: Date.now() } });
                    }, 600);
                }
            } else if (clickedEntity.type === 'shape') {
                engine.selectedTokenId = null;
                if (engine.selectedTokens) engine.selectedTokens.clear();
                updateTokenControlsVisibility(false);
                activeStroke = ent;
                activeStrokeType = 'shape';
                clickedShapeForInteraction = ent;
            }
        } else {
            activeStroke = null;
            activeStrokeType = null;
            startMouseX = pos.x;
            startMouseY = pos.y;
            if (pingTimeout) { clearTimeout(pingTimeout); pingTimeout = null; }
            pingTimeout = setTimeout(() => {
                pingTimeout = null;
                isPanning = false;
                pendingDeselect = false;
                const pId = 'dm_ping_' + Date.now();
                window.lastReceivedPingId = pId;
                engine.pings.push({id: pId, x: worldPos.x, y: worldPos.y, start: Date.now(), color: '#ffcc00'});
                engine.renderUI();
                network.send({ type: 'PING', payload: { id: pId, x: worldPos.x, y: worldPos.y, color: '#ffcc00', t: Date.now() } });
            }, 600);

            if (!e.shiftKey) {
                pendingDeselect = true;
            }
            if (!document.getElementById('lock-dm-map-toggle').checked) {
                isPanning = true;
                startPanX = pos.x - engine.offsetX;
                startPanY = pos.y - engine.offsetY;
            }
        }
    } else if (currentTool === 'note') {
        engine.notes.push({ x: worldPos.x, y: worldPos.y, title: '', text: '' });
        engine.renderAll();
        syncState(true);
    } else if (currentTool === 'move-grid') {
        activeStroke = {
            startOffsetX: engine.grid.offsetX || 0,
            startOffsetY: engine.grid.offsetY || 0,
            startWorldX: worldPos.x,
            startWorldY: worldPos.y,
            tokensStart: engine.tokens.map(t => ({ token: t, startX: t.x, startY: t.y })),
            shapesStart: (engine.shapes || []).map(s => ({ shape: s, startX: s.x, startY: s.y })),
            notesStart: (engine.notes || []).map(n => ({ note: n, startX: n.x, startY: n.y }))
        };
        activeStrokeType = 'grid';
    } else if (currentTool === 'ruler') {
        engine.ruler = { startX: worldPos.x, startY: worldPos.y, endX: worldPos.x, endY: worldPos.y };
    } else if (currentTool.startsWith('draw-')) {
        activeStroke = {
            color: currentTool === 'draw-public' ? '#ff0000' : '#ffff00',
            width: 10,
            points: [worldPos]
        };
        if (currentTool === 'draw-public') engine.publicStrokes.push(activeStroke);
        else engine.privateStrokes.push(activeStroke);
    } else if (currentTool === 'laser') {
        activeLaser = {
            id: Date.now() + '_' + Math.random(),
            color: '#00ffcc',
            active: true,
            points: [{x: Math.round(worldPos.x * 10) / 10, y: Math.round(worldPos.y * 10) / 10, t: Date.now()}]
        };
        const colors = ['#ff0055', '#00ffcc', '#ffff00', '#ff8800', '#ff00ff', '#55ff00'];
        activeLaser.color = colors[Math.floor(Math.random() * colors.length)];
        if (typeof isDM !== 'undefined' && isDM) activeLaser.color = '#ff0055'; // DM is red
        
        if (!engine.lasers) engine.lasers = [];
        engine.lasers.push(activeLaser);
        
        engine.renderUI();
        return;
    } else if (currentTool.startsWith('fog-')) {
        const shape = document.getElementById('fog-brush-shape').value;
        const size = parseInt(document.getElementById('fog-brush-size').value) || 150;
        activeStroke = [worldPos];
        // Annulla/Ripristina: copia della nebbia prima del tratto (js/undo_redo.js)
        if (window.vttUndo) { window.vttUndo.beginFog(currentTool === 'fog-erase' ? 'Cancella Nebbia' : 'Aggiungi Nebbia'); window.vttUndo.trackFog([worldPos], size); }
        engine.drawFogStroke([worldPos, {x: worldPos.x+0.1, y: worldPos.y}], currentTool === 'fog-erase', shape, size);
        engine.renderUI();
        return;
    } else if (currentTool === 'ruler') {
        engine.renderUI();
        return;
    }
    
    if (isPanning && !activeStroke) {
        return;
    }
    engine.renderTokensLayer();
}

function handleMove(e) {
    if (isPinching && e.touches && e.touches.length >= 2) {
        e.preventDefault();
        if (pingTimeout) {
            clearTimeout(pingTimeout);
            pingTimeout = null;
        }
        const rect = getUiLayerRect();
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const curDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        const curMidX = (t0.clientX + t1.clientX) / 2 - rect.left;
        const curMidY = (t0.clientY + t1.clientY) / 2 - rect.top;

        if (pinchStartDist > 5 && pinchStartWorldPos) {
            const factor = curDist / pinchStartDist;
            let newScale = pinchStartScale * factor;
            newScale = Math.max(0.1, Math.min(newScale, 10));
            engine.scale = newScale;

            engine.offsetX = curMidX - pinchStartWorldPos.x * engine.scale;
            engine.offsetY = curMidY - pinchStartWorldPos.y * engine.scale;

            engine.renderViewport();
            if (isViewSyncActive && (Date.now() - (window.lastPinchSyncSend || 0) > 40)) {
                window.lastPinchSyncSend = Date.now();
                sendViewSync();
            }
        }
        return;
    }

    if (e.touches && e.touches.length >= 2 && pingTimeout) {
        clearTimeout(pingTimeout);
        pingTimeout = null;
    }

    if ((isDragging || isPanning || (currentTool === 'select-lasso' && engine.lasso)) && e.buttons === 0) {
        handleEnd(e);
        return;
    }

    if (!isDragging && !isPanning && !(currentTool === 'select-lasso' && engine.lasso) && !pingTimeout && !activeLaser && !activeStroke) {
        if (currentTool.startsWith('fog-')) {
            const pos = getEventPos(e);
            const worldPos = engine.screenToWorld(pos.x, pos.y);
            engine.brushPreview = {
                x: worldPos.x,
                y: worldPos.y,
                shape: document.getElementById('fog-brush-shape').value,
                size: parseInt(document.getElementById('fog-brush-size').value) || 150,
                isErase: currentTool === 'fog-erase'
            };
            engine.renderUI();
        } else if (engine.brushPreview) {
            engine.brushPreview = null;
            engine.renderUI();
        }
        return;
    }

    const pos = getEventPos(e);
    const worldPos = engine.screenToWorld(pos.x, pos.y);

    if (pingTimeout) {
        if (Math.hypot(pos.x - startMouseX, pos.y - startMouseY) > 10) {
            clearTimeout(pingTimeout);
            pingTimeout = null;
        } else {
            return;
        }
    }
    if (pendingDeselect && Math.hypot(pos.x - startMouseX, pos.y - startMouseY) > 10) {
        pendingDeselect = false;
    }

    if (currentTool.startsWith('fog-')) {
        engine.brushPreview = {
            x: worldPos.x,
            y: worldPos.y,
            shape: document.getElementById('fog-brush-shape').value,
            size: parseInt(document.getElementById('fog-brush-size').value) || 150,
            isErase: currentTool === 'fog-erase'
        };
    } else {
        engine.brushPreview = null;
    }

    
    if (currentTool === 'select-lasso' && engine.lasso) {
        engine.lasso.endX = worldPos.x;
        engine.lasso.endY = worldPos.y;
        engine.renderUI();
        return;
    }

    if (!isDragging && !isPanning) {
        if (currentTool.startsWith('fog-')) engine.renderUI();
        return;
    }
    e.preventDefault();

    if (isPanning) {
        engine.offsetX = pos.x - startPanX;
        engine.offsetY = pos.y - startPanY;
        engine.renderViewport();
        if (isViewSyncActive) {
            sendViewSync();
        }
        return;
    }

    if (currentTool === 'move' && typeof activeStroke === 'object' && activeStroke !== null) {
        const isToken = activeStrokeType === 'token' || (activeStroke && engine.tokens.some(t => t === activeStroke || (activeStroke.id && t.id === activeStroke.id)));
        const isShape = !isToken && (activeStrokeType === 'shape' || (activeStroke && ((activeStroke.id && String(activeStroke.id).startsWith('aoe_')) || engine.shapes.some(s => s === activeStroke || (activeStroke.id && s.id === activeStroke.id)))));

        if (isToken) {
            if (!activeStroke._hasMovedDuringDrag && Math.hypot(pos.x - startMouseX, pos.y - startMouseY) < 4) {
                return;
            }
            activeStroke._hasMovedDuringDrag = true;
            activeStroke._shiftTogglePending = false;
            activeStroke._freeMoveShift = !!(e.shiftKey || window._vttShiftDown);

            activeStroke.x = worldPos.x - activeStroke.width/2;
            activeStroke.y = worldPos.y - activeStroke.height/2;
            if (window.vttDragRuler) {
                window.vttDragRuler.update(activeStroke, { freeMove: !!activeStroke._freeMoveShift });
            }
            if (activeStroke._groupDragOffsets && activeStroke._groupDragOffsets.length > 0) {
                activeStroke._groupDragOffsets.forEach(item => {
                    item.token.x = activeStroke.x + item.dx;
                    item.token.y = activeStroke.y + item.dy;
                });
            }
            if (Date.now() - (window.lastGmTokenMoveSend || 0) > 35) {
                window.lastGmTokenMoveSend = Date.now();
                if (activeStroke._groupDragOffsets && activeStroke._groupDragOffsets.length > 0) {
                    const batch = [];
                    if (activeStroke.visible !== false) {
                        batch.push({ id: activeStroke.id, x: activeStroke.x, y: activeStroke.y });
                    }
                    activeStroke._groupDragOffsets.forEach(item => {
                        if (item.token.visible !== false) {
                            batch.push({ id: item.token.id, x: item.token.x, y: item.token.y });
                        }
                    });
                    if (batch.length > 0) {
                        network.send({
                            type: 'REMOTE_TOKENS_MOVE_BATCH',
                            ephemeral: true,
                            payload: batch
                        });
                    }
                } else {
                    if (activeStroke.visible !== false) {
                        network.send({
                            type: 'REMOTE_TOKEN_MOVE',
                            ephemeral: true,
                            payload: { id: activeStroke.id, x: activeStroke.x, y: activeStroke.y }
                        });
                    }
                }
            }
            if (typeof updateSecretAreaDragHover === 'function' && e) {
                updateSecretAreaDragHover(e.clientX, e.clientY);
            }
            engine.requestTokenLayerRender();
        } else if (isShape) {
            activeStroke.x = worldPos.x;
            activeStroke.y = worldPos.y;
            if (engine.clampShapePosition) engine.clampShapePosition(activeStroke);
            if (activeStroke.visible !== false && Date.now() - (window.lastGmShapeMoveSend || 0) > 35) {
                window.lastGmShapeMoveSend = Date.now();
                network.send({
                    type: 'REMOTE_SHAPE_MOVE',
                    ephemeral: true,
                    payload: { id: activeStroke.id, x: activeStroke.x, y: activeStroke.y }
                });
            }
            engine.requestTokenLayerRender();
        } else {
            activeStroke.x = worldPos.x;
            activeStroke.y = worldPos.y;
            // Trascinamento Pin/Nota: vive solo sul livello disegni privato. Ridisegnare a ogni movimento
            // anche token, sagome, anelli e targhette (renderAll) era lavoro inutile; il ridisegno completo
            // avviene comunque al rilascio (handleEnd -> needsFullRender).
            if (activeStrokeType === 'note') engine.renderDrawings();
            else engine.renderAll();
        }
    } else if (currentTool === 'move-grid' && activeStroke) {
        const dx = worldPos.x - activeStroke.startWorldX;
        const dy = worldPos.y - activeStroke.startWorldY;
        engine.grid.offsetX = activeStroke.startOffsetX + dx;
        engine.grid.offsetY = activeStroke.startOffsetY + dy;

        const isAnchor = document.getElementById('grid-anchor-objects')?.checked !== false;
        if (isAnchor) {
            if (activeStroke.tokensStart) {
                activeStroke.tokensStart.forEach(item => {
                    item.token.x = item.startX + dx;
                    item.token.y = item.startY + dy;
                });
            }
            if (activeStroke.shapesStart) {
                activeStroke.shapesStart.forEach(item => {
                    item.shape.x = item.startX + dx;
                    item.shape.y = item.startY + dy;
                });
            }
            if (activeStroke.notesStart) {
                activeStroke.notesStart.forEach(item => {
                    item.note.x = item.startX + dx;
                    item.note.y = item.startY + dy;
                });
            }
        }

        engine.requestRenderAll();
        if (Date.now() - (window.lastGridMoveSend || 0) > 40) {
            window.lastGridMoveSend = Date.now();
            network.send({
                type: 'GRID_MOVE_LIVE',
                payload: {
                    offsetX: engine.grid.offsetX,
                    offsetY: engine.grid.offsetY,
                    dx: dx,
                    dy: dy,
                    anchor: isAnchor
                }
            });
        }
    } else if (currentTool === 'ruler') {
        engine.ruler.endX = worldPos.x;
        engine.ruler.endY = worldPos.y;
        engine.renderUI();
    } else if (currentTool === 'laser' && activeLaser) {
        engine.addLaserPoint(activeLaser, worldPos.x, worldPos.y);
        if (Date.now() - lastLaserSync > 40) {
            network.send({ type: 'LASER_SYNC', payload: activeLaser });
            lastLaserSync = Date.now();
        }
    } else if (currentTool.startsWith('draw-')) {
        activeStroke.points.push(worldPos);
        // Disegno a mano libera: a ogni punto si aggiunge solo l'ultimo segmento (prima: tutti i tratti).
        // Il ridisegno completo avviene al rilascio (handleEnd -> needsFullRender).
        engine.appendStrokeSegment(currentTool === 'draw-public' ? 'drawPublic' : 'drawPrivate', activeStroke);
        if (currentTool === 'draw-public') {
            if (Date.now() - (window.lastDrawLiveSend || 0) > 40) {
                window.lastDrawLiveSend = Date.now();
                network.send({
                    type: 'LIVE_DRAW_POINT',
                    payload: { color: activeStroke.color, width: activeStroke.width, point: worldPos }
                });
            }
        }
    } else if (currentTool.startsWith('fog-')) {
        const shape = document.getElementById('fog-brush-shape').value;
        const size = parseInt(document.getElementById('fog-brush-size').value) || 150;
        if (!activeStroke || !Array.isArray(activeStroke)) activeStroke = [worldPos];
        activeStroke.push(worldPos);
        if (window.vttUndo) window.vttUndo.trackFog([worldPos], size);
        engine.drawFogStroke(activeStroke, currentTool === 'fog-erase', shape, size);
        activeStroke = [activeStroke[activeStroke.length-1], worldPos];
        engine.renderUI();
    }
}

function handleEnd(e) {
    if (isPinching) {
        if (e && e.touches && e.touches.length >= 2) {
            return;
        }
        isPinching = false;
        pinchStartDist = 0;
        pinchStartWorldPos = null;
        if (pingTimeout) {
            clearTimeout(pingTimeout);
            pingTimeout = null;
        }
        document.body.classList.remove('vtt-dragging');
        engine.renderViewport();
        if (isViewSyncActive) {
            sendViewSync(true);
        }
        if (currentMapBase64) markMapDirty(true);
        return;
    }

    document.body.classList.remove('vtt-dragging');
    const pos = getEventPos(e);

    if (pingTimeout) {
        clearTimeout(pingTimeout);
        pingTimeout = null;
    }

    if (pendingDeselect) {
        pendingDeselect = false;
        engine.selectedTokens.clear();
        engine.selectedTokenId = null;
        updateTokenControlsVisibility(false);
        engine.renderTokensLayer();
    }

    if (currentTool === 'select-lasso' && engine.lasso) {
        const minX = Math.min(engine.lasso.startX, engine.lasso.endX);
        const maxX = Math.max(engine.lasso.startX, engine.lasso.endX);
        const minY = Math.min(engine.lasso.startY, engine.lasso.endY);
        const maxY = Math.max(engine.lasso.startY, engine.lasso.endY);
        
        if (maxX - minX < 5 && maxY - minY < 5) {
            let clicked = null;
            for (let i = engine.tokens.length - 1; i >= 0; i--) {
                const t = engine.tokens[i];
                if (engine.lasso.startX >= t.x && engine.lasso.startX <= t.x + t.width &&
                    engine.lasso.startY >= t.y && engine.lasso.startY <= t.y + t.height) {
                    clicked = t;
                    break;
                }
            }
            if (clicked) {
                const now = Date.now();
                const isTouch = e && ((e.touches && e.touches.length > 0) || (e.changedTouches && e.changedTouches.length > 0) || e.pointerType === 'touch');
                const maxInterval = isTouch ? 500 : 380;
                if (lastClickedTokenId === clicked.id && (now - lastClickedTokenTime) < maxInterval) {
                    openTokenStatblock(clicked);
                    lastClickedTokenId = null;
                    lastClickedTokenTime = 0;
                } else {
                    lastClickedTokenId = clicked.id;
                    lastClickedTokenTime = now;
                }
                if (e.shiftKey) {
                    if (engine.selectedTokens.has(clicked.id)) {
                        engine.selectedTokens.delete(clicked.id);
                        if (engine.selectedTokenId === clicked.id) {
                            engine.selectedTokenId = engine.selectedTokens.size > 0 ? Array.from(engine.selectedTokens).pop() : null;
                        }
                    } else {
                        engine.selectedTokens.add(clicked.id);
                        engine.selectedTokenId = clicked.id;
                    }
                } else {
                    engine.selectedTokens.clear();
                    engine.selectedTokens.add(clicked.id);
                    engine.selectedTokenId = clicked.id;
                }
                currentTool = 'move';
                document.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === 'move'));
                updateToolControlsVisibility();
            } else if (!e.shiftKey) {
                engine.selectedTokens.clear();
                engine.selectedTokenId = null;
            }
        } else {
            if (!e.shiftKey) { engine.selectedTokens.clear(); }
            engine.tokens.forEach(t => {
                const tCenterX = t.x + t.width/2;
                const tCenterY = t.y + t.height/2;
                if (tCenterX >= minX && tCenterX <= maxX && tCenterY >= minY && tCenterY <= maxY) {
                    engine.selectedTokens.add(t.id);
                }
            });
            if (engine.selectedTokens.size > 0) {
                engine.selectedTokenId = Array.from(engine.selectedTokens).pop();
                currentTool = 'move';
                document.querySelectorAll('.tool-btn').forEach(b => b.classList.toggle('active', b.dataset.tool === 'move'));
                updateToolControlsVisibility();
            }
        }
        
        engine.lasso = null;
        isDragging = false;
        
        if (engine.selectedTokenId) {
            const ent = engine.tokens.find(t => t.id === engine.selectedTokenId);
            if (ent && window.updateSelectedTokenControls) {
                window.updateSelectedTokenControls(ent);
            }
        } else {
            updateTokenControlsVisibility(false);
        }
        engine.renderTokensLayer();
        return;
    }

    if (pingTimeout) {
        clearTimeout(pingTimeout);
        pingTimeout = null;
    }
    if (!isDragging && !isPanning) return;
    
    if (isPanning) {
        isPanning = false;
        if (isViewSyncActive) {
            sendViewSync(true);
        }
        return;
    }

    let needsFullRender = false;
    let needsTokenLayerRender = false;
    let needsUiRender = false;

    if (currentTool === 'move' && typeof activeStroke === 'object' && activeStroke !== null) {
        const isToken = activeStrokeType === 'token' || (activeStroke && engine.tokens.some(t => t === activeStroke || (activeStroke.id && t.id === activeStroke.id)));
        const isShape = !isToken && (activeStrokeType === 'shape' || (activeStroke && ((activeStroke.id && String(activeStroke.id).startsWith('aoe_')) || engine.shapes.some(s => s === activeStroke || (activeStroke.id && s.id === activeStroke.id)))));

        // Snap per i token (salvo Shift premuto per movimento fluido libero). Le AoE si muovono liberamente e non si "snappano".
        if (isToken) {
            const drEnded = window.vttDragRuler ? window.vttDragRuler.end() : null;
            if (typeof clearSecretAreaDragHover === 'function') clearSecretAreaDragHover();
            if (activeStroke._hasMovedDuringDrag && e && typeof isPointOverSecretArea === 'function' && isPointOverSecretArea(e.clientX, e.clientY)) {
                const draggedList = [activeStroke];
                if (activeStroke._groupDragOffsets && activeStroke._groupDragOffsets.length > 0) {
                    activeStroke._groupDragOffsets.forEach(item => {
                        if (item && item.token && !draggedList.includes(item.token)) draggedList.push(item.token);
                    });
                }
                activeStroke._groupDragOffsets = null;
                activeStroke._hasMovedDuringDrag = false;
                activeStroke._freeMoveShift = false;
                activeStroke._shiftTogglePending = false;
                if (activeSecretAreaTab === 'encounters' && window.vttEncounterGroups && typeof window.vttEncounterGroups.addTokensToGroup === 'function') {
                    let targetGid = window.vttEncounterGroups.getGroupIdAtClientPoint(e.clientX, e.clientY);
                    if (!targetGid) {
                        const created = window.vttEncounterGroups.createGroup();
                        targetGid = created ? created.id : null;
                    }
                    if (targetGid) {
                        window.vttEncounterGroups.addTokensToGroup(targetGid, draggedList, { hideNow: true });
                    }
                } else if (typeof stashTokensToSecretArea === 'function') {
                    stashTokensToSecretArea(draggedList);
                }
                // Se tra i token trascinati sull'Area Segreta c'erano PG (che vengono bloccati dallo stash),
                // riportali alla loro posizione di partenza in mappa così non cadono mai nella zona nera!
                draggedList.forEach(t => {
                    if (engine.tokens.some(live => live === t)) {
                        if (typeof t._dragStartX === 'number' && typeof t._dragStartY === 'number') {
                            t.x = t._dragStartX;
                            t.y = t._dragStartY;
                            t._baseMapX = t.x;
                            t._baseMapY = t.y;
                            t._lastGridResizeX = t.x;
                            t._lastGridResizeY = t.y;
                        }
                    }
                    delete t._dragStartX;
                    delete t._dragStartY;
                });
                needsTokenLayerRender = true;
            } else if (activeStroke._hasMovedDuringDrag) {
                const isFreeMove = !!(e && e.shiftKey) || !!window._vttShiftDown || !!activeStroke._freeMoveShift || !!(drEnded && drEnded.wasFreeMove);
                const gSize = (engine.grid && engine.grid.size) ? engine.grid.size : 50;
                const effOffsetX = ((engine.grid && engine.grid.offsetX) || 0) % gSize;
                const effOffsetY = ((engine.grid && engine.grid.offsetY) || 0) % gSize;
                const mapW = (engine.mapImage && engine.mapImage.width) ? engine.mapImage.width : null;
                const mapH = (engine.mapImage && engine.mapImage.height) ? engine.mapImage.height : null;

                const clampToMapBounds = (tok, rawX, rawY) => {
                    let cx = rawX;
                    let cy = rawY;
                    if (mapW !== null && mapH !== null) {
                        const tw = tok.width || gSize;
                        const th = tok.height || gSize;
                        const maxX = Math.max(0, mapW - tw);
                        const maxY = Math.max(0, mapH - th);
                        cx = Math.max(0, Math.min(maxX, cx));
                        cy = Math.max(0, Math.min(maxY, cy));
                    }
                    return { x: cx, y: cy };
                };
                
                if (!isFreeMove && gSize > 0) {
                    activeStroke.x = Math.round((activeStroke.x - effOffsetX) / gSize) * gSize + effOffsetX;
                    activeStroke.y = Math.round((activeStroke.y - effOffsetY) / gSize) * gSize + effOffsetY;
                }
                const clampedPrimary = clampToMapBounds(activeStroke, activeStroke.x, activeStroke.y);
                activeStroke.x = clampedPrimary.x;
                activeStroke.y = clampedPrimary.y;
                activeStroke._baseMapX = activeStroke.x;
                activeStroke._baseMapY = activeStroke.y;
                activeStroke._lastGridResizeX = activeStroke.x;
                activeStroke._lastGridResizeY = activeStroke.y;
                delete activeStroke._dragStartX;
                delete activeStroke._dragStartY;

                if (activeStroke._groupDragOffsets && activeStroke._groupDragOffsets.length > 0) {
                    const batch = [];
                    if (activeStroke.visible !== false) {
                        batch.push({ id: activeStroke.id, x: activeStroke.x, y: activeStroke.y });
                    }
                    activeStroke._groupDragOffsets.forEach(item => {
                        if (!isFreeMove && gSize > 0) {
                            item.token.x = Math.round(((activeStroke.x + item.dx) - effOffsetX) / gSize) * gSize + effOffsetX;
                            item.token.y = Math.round(((activeStroke.y + item.dy) - effOffsetY) / gSize) * gSize + effOffsetY;
                        } else {
                            item.token.x = activeStroke.x + item.dx;
                            item.token.y = activeStroke.y + item.dy;
                        }
                        const clampedItem = clampToMapBounds(item.token, item.token.x, item.token.y);
                        item.token.x = clampedItem.x;
                        item.token.y = clampedItem.y;
                        item.token._baseMapX = item.token.x;
                        item.token._baseMapY = item.token.y;
                        item.token._lastGridResizeX = item.token.x;
                        item.token._lastGridResizeY = item.token.y;
                        delete item.token._dragStartX;
                        delete item.token._dragStartY;
                        if (item.token.visible !== false) {
                            batch.push({ id: item.token.id, x: item.token.x, y: item.token.y });
                        }
                    });
                    network.send({
                        type: 'REMOTE_TOKENS_MOVE_BATCH',
                        final: true,
                        payload: batch
                    });
                    activeStroke._groupDragOffsets = null;
                } else {
                    if (activeStroke.visible !== false) {
                        network.send({
                            type: 'REMOTE_TOKEN_MOVE',
                            final: true,
                            payload: { id: activeStroke.id, x: activeStroke.x, y: activeStroke.y }
                        });
                    }
                }
                if (currentMapBase64) markMapDirty(true);
                needsTokenLayerRender = true;
            } else {
                if (activeStroke._shiftTogglePending) {
                    engine.selectedTokens.delete(activeStroke.id);
                    if (engine.selectedTokenId === activeStroke.id) {
                        engine.selectedTokenId = engine.selectedTokens.size > 0 ? Array.from(engine.selectedTokens).pop() : null;
                    }
                    if (engine.selectedTokenId) {
                        const prim = engine.tokens.find(t => t.id === engine.selectedTokenId);
                        if (prim && window.updateSelectedTokenControls) window.updateSelectedTokenControls(prim);
                    } else {
                        updateTokenControlsVisibility(false);
                    }
                    needsTokenLayerRender = true;
                }
                activeStroke._groupDragOffsets = null;
            }
            activeStroke._hasMovedDuringDrag = false;
            activeStroke._freeMoveShift = false;
            activeStroke._shiftTogglePending = false;
        } else if (isShape) {
            if (engine.clampShapePosition) engine.clampShapePosition(activeStroke);
            if (activeStroke.visible !== false) {
                network.send({
                    type: 'REMOTE_SHAPE_MOVE',
                    final: true,
                    payload: { id: activeStroke.id, x: activeStroke.x, y: activeStroke.y }
                });
            }
            if (currentMapBase64) markMapDirty(true);
            needsTokenLayerRender = true;
        } else {
            syncState(true);
            needsFullRender = true;
        }
    } else if (currentTool === 'move-grid') {
        const isAnchor = document.getElementById('grid-anchor-objects')?.checked !== false;
        if (isAnchor && activeStroke) {
            const effOffsetX = (engine.grid.offsetX || 0) % engine.grid.size;
            const effOffsetY = (engine.grid.offsetY || 0) % engine.grid.size;
            engine.tokens.forEach(t => {
                t.x = Math.round((t.x - effOffsetX) / engine.grid.size) * engine.grid.size + effOffsetX;
                t.y = Math.round((t.y - effOffsetY) / engine.grid.size) * engine.grid.size + effOffsetY;
                t._baseMapX = t.x;
                t._baseMapY = t.y;
                t._lastGridResizeX = t.x;
                t._lastGridResizeY = t.y;
            });
        }
        if (currentMapBase64) markMapDirty(true);
        syncState(true);
        needsFullRender = true;
    } else if (currentTool === 'ruler') {
        engine.ruler = null;
        needsUiRender = true;
    } else if (currentTool === 'laser') {
        if (activeLaser) {
            activeLaser.active = false;
            network.send({ type: 'LASER_SYNC', payload: activeLaser });
            activeLaser = null;
        }
        needsUiRender = true;
    } else if (currentTool.startsWith('draw-')) {
        if (window.vttUndo && activeStroke && Array.isArray(activeStroke.points)) {
            window.vttUndo.recordStroke(currentTool === 'draw-public' ? 'public' : 'private', activeStroke);
        }
        syncState(true);
        markMapDirty(true);
        needsFullRender = true;
    } else if (currentTool.startsWith('fog-')) {
        if (window.vttUndo) window.vttUndo.endFog(currentTool === 'fog-erase' ? 'Cancella Nebbia' : 'Aggiungi Nebbia');
        syncFog();
        markMapDirty(true);
        needsUiRender = true;
    }

    isDragging = false;
    activeStroke = null;
    activeStrokeType = null;
    if (needsFullRender) {
        engine.renderAll();
    } else if (needsTokenLayerRender) {
        engine.renderTokensLayer();
    } else if (needsUiRender) {
        engine.renderUI();
    }

    // Rilevamento rapido doppio click / doppio tap per aprire la scheda
    if (clickedTokenForInteraction) {
        const isTouch = e && ((e.touches && e.touches.length > 0) || (e.changedTouches && e.changedTouches.length > 0) || e.pointerType === 'touch');
        const maxMove = isTouch ? 25 : 10;
        const maxInterval = isTouch ? 500 : 380;
        const moveDist = Math.hypot(pos.x - startMouseX, pos.y - startMouseY);
        if (moveDist < maxMove) {
            const now = Date.now();
            if (lastClickedTokenId === clickedTokenForInteraction.id && (now - lastClickedTokenTime) < maxInterval) {
                openTokenStatblock(clickedTokenForInteraction);
                lastClickedTokenId = null;
                lastClickedTokenTime = 0;
            } else {
                lastClickedTokenId = clickedTokenForInteraction.id;
                lastClickedTokenTime = now;
            }
        } else {
            lastClickedTokenId = null;
            lastClickedTokenTime = 0;
        }
        clickedTokenForInteraction = null;
    } else {
        lastClickedTokenId = null;
        lastClickedTokenTime = 0;
    }

    if (clickedShapeForInteraction) {
        const isTouch = e && ((e.touches && e.touches.length > 0) || (e.changedTouches && e.changedTouches.length > 0) || e.pointerType === 'touch');
        const maxMove = isTouch ? 25 : 10;
        const moveDist = Math.hypot(pos.x - startMouseX, pos.y - startMouseY);

        if (moveDist < maxMove) {
            // È stato un CLICK/TAP sul bottone AoE: apri il pannello di modifica!
            const ent = clickedShapeForInteraction;
            engine.selectedShapeId = ent.id;
            if (aoePanel) aoePanel.style.display = 'flex';
            document.getElementById('selected-shape-controls').style.display = 'flex';
            document.getElementById('shape-edit-width').style.display = ent.type === 'line' ? 'block' : 'none';
            document.getElementById('shape-edit-unit').value = 'ft';
            document.getElementById('shape-edit-size').step = '5';
            document.getElementById('shape-edit-width').step = '1';
            document.getElementById('shape-edit-size').value = Math.round(ent.sizeFt * 10) / 10;
            document.getElementById('shape-edit-width').value = ent.widthFt !== undefined ? Math.round(ent.widthFt * 10) / 10 : 5;
            const highlightCb = document.getElementById('shape-edit-highlight-tokens');
            if (highlightCb) highlightCb.checked = ent.highlightTokens !== false;
            const durEdit = document.getElementById('shape-edit-duration');
            if (durEdit) {
                durEdit.value = (ent.roundsLeft !== undefined) ? ent.roundsLeft : (ent.durationRounds || '');
            }
            updateShapeVisibilityUI(ent);
            engine.renderTokensLayer();
        } else {
            // È stato un TRASCINAMENTO (spostamento): NON aprire il pannello di modifica!
            engine.selectedShapeId = null;
            document.getElementById('selected-shape-controls').style.display = 'none';
            engine.renderTokensLayer();
        }
        clickedShapeForInteraction = null;
    }
}


const btnAddToInit = document.getElementById('btn-add-to-init');
if(btnAddToInit) {
    btnAddToInit.addEventListener('click', async () => {
        if (!engine.initiative || !engine.initiative.participants) return vttWarn("Avvia prima l'iniziativa col tasto giallo in alto!");
        if (!engine.selectedTokens || engine.selectedTokens.size === 0) return vttWarn("Seleziona almeno un token prima!");

        // Adattatore iniziativa personalizzato senza d20
        // del Rischio (gli Incrementi arrivano dal tiro o li scrive il Master nel tracker).
        if (window.seventhSeaInitiative && typeof window.seventhSeaInitiative.handlesTracker === 'function' && window.seventhSeaInitiative.handlesTracker()) {
            let added = 0;
            engine.selectedTokens.forEach(tokenId => {
                const t = engine.tokens.find(tok => tok.id === tokenId);
                if (!t) return;
                if (engine.initiative.participants.some(p => String(p.tokenId) === String(t.id))) return;
                engine.initiative.participants.push({
                    id: 'tok_' + t.id,
                    name: window.getSmartTokenName(t),
                    isToken: true,
                    tokenId: t.id,
                    isHidden: !t.visible,
                    init: '',
                    hpCurrent: t.hpCurrent,
                    hpMax: t.hpMax,
                    ac: t.ac || 0
                });
                added++;
            });
            if (typeof renderTrackerList === 'function') renderTrackerList();
            syncState(true);
            if (typeof showToast === 'function') {
                showToast(added > 0
                    ? `⚔️ ${added} ${typeof window.t === 'function' ? window.t("token aggiunti alla Sequenza d'Azione: attendono il tiro del Rischio (Incrementi).") : "token aggiunti alla Sequenza d'Azione: attendono il tiro del Rischio (Incrementi)."}`
                    : (typeof window.t === 'function' ? window.t('I token selezionati sono già nella Sequenza.') : 'I token selezionati sono già nella Sequenza.'));
            }
            return;
        }
        
        let roll = await vttPrompt("Inserisci il valore di Iniziativa per il/i token selezionati:", "10");
        if (roll === null) return;
        
        let count = 0;
        engine.selectedTokens.forEach(tokenId => {
            const t = engine.tokens.find(tok => tok.id === tokenId);
            if (t) {
                const existing = engine.initiative.participants.find(p => p.tokenId === t.id);
                if (existing) {
                    existing.init = parseFloat(roll) || 0;
                    existing.ac = t.ac || 0;
                } else {
                    engine.initiative.participants.push({
                        id: 'tok_' + t.id,
                        name: window.getSmartTokenName(t),
                        isToken: true,
                        tokenId: t.id,
                        isHidden: !t.visible,
                        init: parseFloat(roll) || 0,
                        hpCurrent: t.hpCurrent,
                        hpMax: t.hpMax,
                        ac: t.ac || 0
                    });
                }
                count++;
            }
        });
        
        engine.initiative.participants.sort((a, b) => {
            const valA = parseFloat(a.init) || 0;
            const valB = parseFloat(b.init) || 0;
            return valB - valA;
        });
        
        if (typeof renderTrackerList === 'function') renderTrackerList();
        syncState(true);
        if (typeof showToast === 'function') showToast(`Aggiunti ${count} token all'Iniziativa!`);
    });
}


let toastHideTimeout = null;
function showToast(msg, durationMs) {
    if (typeof window.t === 'function') msg = window.t(msg);
    let t = document.getElementById('toast-msg');
    if(!t) {
        t = document.createElement('div');
        t.id = 'toast-msg';
        t.style.position = 'fixed';
        t.style.top = '20px';
        t.style.left = '50%';
        t.style.transform = 'translateX(-50%)';
        t.style.background = 'rgba(46, 125, 50, 0.95)';
        t.style.border = '1px solid #81c784';
        t.style.boxShadow = '0 4px 12px rgba(0,0,0,0.6)';
        t.style.color = 'white';
        t.style.padding = '10px 20px';
        t.style.borderRadius = '6px';
        t.style.zIndex = '10000';
        t.style.fontWeight = 'bold';
        t.style.fontSize = '13px';
        t.style.transition = 'opacity 0.25s';
        t.style.pointerEvents = 'none';
        document.body.appendChild(t);
    }
    t.innerText = msg;
    if (msg.includes('🔴')) {
        t.style.background = 'rgba(198, 40, 40, 0.95)';
        t.style.border = '1px solid #ef5350';
    } else if (msg.includes('🔄')) {
        t.style.background = 'rgba(21, 101, 192, 0.95)';
        t.style.border = '1px solid #64b5f6';
    } else {
        t.style.background = 'rgba(46, 125, 50, 0.95)';
        t.style.border = '1px solid #81c784';
    }
    t.style.opacity = '1';
    if (toastHideTimeout) clearTimeout(toastHideTimeout);
    toastHideTimeout = setTimeout(() => {
        t.style.opacity = '0';
        toastHideTimeout = null;
    }, durationMs || 3200);
}



// --- LOGICA CONDIVISIONE IMMAGINI (HANDOUTS) ---
engine.sharedImageId = null;
engine.sharedImageData = null;

document.getElementById('share-image-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = (ev) => {
            const base64 = ev.target.result;
            engine.sharedImageId = null;
            engine.sharedImageData = base64;
            // Mostra al DM
            document.getElementById('dm-handout-image').src = base64;
            const dmHw = document.getElementById('dm-handout-window');
            dmHw.style.display = 'flex';
            
            // Posiziona al centro della MAPPA del DM (escludendo la sidebar)
            const mapEl = document.getElementById('main-canvas-container');
            const mapRect = mapEl ? mapEl.getBoundingClientRect() : { left: 350, top: 0, width: window.innerWidth - 350, height: window.innerHeight };
            const initLeft = Math.round(mapRect.left + (mapRect.width - 500) / 2);
            const initTop = Math.round(Math.max(20, (mapRect.height - 500) / 2));
            
            dmHw.style.left = Math.max(mapRect.left + 10, initLeft) + 'px';
            dmHw.style.top = Math.max(20, initTop) + 'px';
            dmHw.style.width = '500px';
            dmHw.style.height = '500px';
            dmHw.style.right = 'auto';
            dmHw.style.bottom = 'auto';
        };
        reader.readAsDataURL(file);
    }
    e.target.value = '';
});


document.getElementById('btn-dm-handout-transmit').addEventListener('click', () => {
    if (!engine.sharedImageData) {
        if (typeof showToast === 'function') showToast("Carica prima un'immagine!");
        return;
    }
    const targetSel = document.getElementById('dm-handout-target');
    const targetId = targetSel ? targetSel.value : 'all';
    if (targetId && targetId !== 'all') {
        const found = getDmConnectedChatTargets().find(t => t.id === targetId);
        if (!found) {
            const msg = typeof window.t === 'function' ? window.t('⚠️ Destinatario non connesso.') : '⚠️ Destinatario non connesso.';
            if (typeof showToast === 'function') showToast(msg);
            refreshChatAndHandoutTargets();
            return;
        }
        const privPayload = {
            imageId: 'priv_img_' + Date.now(),
            data: engine.sharedImageData,
            rect: getDmHandoutRect(),
            syncHandout: !!isSyncHandoutActive,
            targetName: found.name
        };
        if (sendPrivateToTarget(targetId, { type: 'PRIVATE_HANDOUT', payload: privPayload })) {
            const pfx = typeof window.t === 'function' ? window.t('🔒 Immagine inviata solo a:') : '🔒 Immagine inviata solo a:';
            if (typeof showToast === 'function') showToast(`${pfx} ${found.name}`);
        } else {
            const msg = typeof window.t === 'function' ? window.t('⚠️ Destinatario non connesso.') : '⚠️ Destinatario non connesso.';
            if (typeof showToast === 'function') showToast(msg);
            refreshChatAndHandoutTargets();
        }
        return;
    }
    engine.sharedImageId = 'img_' + Date.now();
    if (isSyncHandoutActive) {
        network.send({
            type: 'HANDOUT_RECT_LIVE',
            payload: {
                ...getDmHandoutRect(),
                syncHandout: true
            }
        });
    }
    syncState(true);
    if (typeof showToast === 'function') showToast("Immagine trasmessa ai giocatori!");
});


document.getElementById('btn-dm-handout-close-self').addEventListener('click', () => {
    document.getElementById('dm-handout-window').style.display = 'none';
});

document.getElementById('btn-dm-handout-close-all').addEventListener('click', () => {
    engine.sharedImageId = null;
    engine.sharedImageData = null;
    document.getElementById('dm-handout-window').style.display = 'none';
    syncState(true);
    try {
        if (network.mode === 'host') {
            for (const k in network.connections) {
                if (network.connections[k]?.conn?.open) network.connections[k].conn.send({ type: 'PRIVATE_HANDOUT_CLOSE' });
            }
        }
        if (network.bc) network.bc.postMessage({ type: 'PRIVATE_HANDOUT_CLOSE' });
    } catch (e) {}
    if (typeof showToast === 'function') showToast("Immagine rimossa per tutti.");
});

// Dragging logic for DM Handout Window (PC mouse + Tablet touch)
let isDraggingHandoutDM = false;
let handoutDMOffsetX = 0, handoutDMOffsetY = 0;
const dmHandoutWindow = document.getElementById('dm-handout-window');
const dmHandoutHeader = document.getElementById('dm-handout-header');
if (dmHandoutHeader) {
    dmHandoutHeader.style.touchAction = 'none';
    dmHandoutHeader.addEventListener('mousedown', (e) => {
        if (e.target.tagName.toLowerCase() === 'button' || e.target.tagName.toLowerCase() === 'select' || e.target.closest('button') || e.target.closest('label') || e.target.closest('select')) return;
        isDraggingHandoutDM = true;
        const rect = dmHandoutWindow.getBoundingClientRect();
        handoutDMOffsetX = e.clientX - rect.left;
        handoutDMOffsetY = e.clientY - rect.top;
    });
    dmHandoutHeader.addEventListener('touchstart', (e) => {
        if (e.target.tagName.toLowerCase() === 'button' || e.target.tagName.toLowerCase() === 'select' || e.target.closest('button') || e.target.closest('label') || e.target.closest('select')) return;
        if (!e.touches || e.touches.length !== 1) return;
        if (e.cancelable) e.preventDefault();
        isDraggingHandoutDM = true;
        const rect = dmHandoutWindow.getBoundingClientRect();
        handoutDMOffsetX = e.touches[0].clientX - rect.left;
        handoutDMOffsetY = e.touches[0].clientY - rect.top;
        dmHandoutWindow.style.right = 'auto';
        dmHandoutWindow.style.bottom = 'auto';
        dmHandoutWindow.style.left = rect.left + 'px';
        dmHandoutWindow.style.top = rect.top + 'px';
    }, { passive: false });
}

function handleDmHandoutMove(clientX, clientY) {
    if (!isDraggingHandoutDM) return;
    dmHandoutWindow.style.left = (clientX - handoutDMOffsetX) + 'px';
    dmHandoutWindow.style.top = (clientY - handoutDMOffsetY) + 'px';
    dmHandoutWindow.style.right = 'auto';
    dmHandoutWindow.style.bottom = 'auto';
    if (isSyncHandoutActive && Date.now() - (window.lastHandoutMoveSend || 0) > 30) {
        window.lastHandoutMoveSend = Date.now();
        network.send({
            type: 'HANDOUT_RECT_LIVE',
            payload: {
                ...getDmHandoutRect(),
                syncHandout: true
            }
        });
    }
}

document.addEventListener('mousemove', (e) => {
    handleDmHandoutMove(e.clientX, e.clientY);
});
document.addEventListener('touchmove', (e) => {
    if (!isDraggingHandoutDM || !e.touches || e.touches.length !== 1) return;
    if (e.cancelable) e.preventDefault();
    handleDmHandoutMove(e.touches[0].clientX, e.touches[0].clientY);
}, { passive: false });

function handleDmHandoutEnd() {
    if (isDraggingHandoutDM) {
        isDraggingHandoutDM = false;
        if (isSyncHandoutActive) {
            network.send({
                type: 'HANDOUT_RECT_LIVE',
                payload: {
                    ...getDmHandoutRect(),
                    syncHandout: true
                }
            });
            syncState(false);
        }
    }
}
document.addEventListener('mouseup', handleDmHandoutEnd);
document.addEventListener('touchend', handleDmHandoutEnd);
document.addEventListener('touchcancel', handleDmHandoutEnd);



// Sincronizza geometria handout
const handoutResizeObserver = new ResizeObserver(() => {
    if (isSyncHandoutActive && document.getElementById('dm-handout-window').style.display !== 'none') {
        if (Date.now() - (window.lastHandoutResizeSend || 0) > 30) {
            window.lastHandoutResizeSend = Date.now();
            network.send({
                type: 'HANDOUT_RECT_LIVE',
                payload: {
                    ...getDmHandoutRect(),
                    syncHandout: true
                }
            });
        }
    }
});
handoutResizeObserver.observe(document.getElementById('dm-handout-window'));

// =========================================================================
// AREA SEGRETA (ZONA FRANCA SOLO DM — QUESTA MAPPA & CAMPAGNA)
// - Invisibile al 100% ai Giocatori (mai in engine.tokens né in STATE_SYNC)
// - Le auree e gli effetti dei token parcheggiati non toccano mai la mappa
// - Conserva tutte le proprietà del token (visibilità, PV, auree, condizioni, schede)
// - Conserva il tiro/posizione in Iniziativa finché lo stesso combattimento è attivo;
//   se il combattimento finisce/si resetta mentre è nell'Area Segreta, rientra come token normale.
// =========================================================================
let mapSecretTokens = [];
let campaignSecretTokens = [];
let activeSecretAreaTab = 'map'; // 'map' | 'campaign'
let secretAreaCollapsed = false;
let secretAreaExpandedHeight = '500px';
let draggingSecretTokenRef = null; // { scope, tokenId }

function serializeSecretToken(tok) {
    if (!tok) return null;
    const copy = {};
    Object.keys(tok).forEach(k => {
        if (k === 'imageObj' || k === '_condRingCacheCanvas' || k === '_groupDragOffsets') return;
        copy[k] = tok[k];
    });
    try {
        return JSON.parse(JSON.stringify(copy));
    } catch (e) {
        return { ...copy, imageObj: null };
    }
}

function cloneSecretTokenSafe(tok) {
    return serializeSecretToken(tok);
}

function getSerializedMapSecretTokens() {
    return mapSecretTokens.map(serializeSecretToken).filter(Boolean);
}

function saveCampaignSecretTokensToDB() {
    if (!currentCampaignId || typeof vttDB === 'undefined' || !vttDB || typeof vttDB.updateCampaignField !== 'function') return;
    const payload = campaignSecretTokens.map(serializeSecretToken).filter(Boolean);
    vttDB.updateCampaignField(currentCampaignId, 'secretTokens', payload).catch(err => {
        console.warn('[Area Segreta] Errore salvataggio token segreti campagna:', err);
    });
}

function resetSecretAreaState(clearCampaignToo = false) {
    mapSecretTokens = [];
    if (clearCampaignToo) campaignSecretTokens = [];
    if (window.vttEncounterGroups && typeof window.vttEncounterGroups.resetForMap === 'function') {
        window.vttEncounterGroups.resetForMap();
    }
    if (window.vttProgressClocks && typeof window.vttProgressClocks.resetState === 'function') {
        window.vttProgressClocks.resetState(clearCampaignToo);
    }
    if (window.vttFogRooms && typeof window.vttFogRooms.resetForMap === 'function') {
        window.vttFogRooms.resetForMap();
    }
    renderSecretAreaUI();
}

function loadMapSecretTokensFromState(savedList) {
    mapSecretTokens = Array.isArray(savedList) ? savedList.map(cloneSecretTokenSafe).filter(Boolean) : [];
    // Se al caricamento della mappa non c'è combattimento attivo, pulisce eventuali iniziative residue
    if (!engine || !engine.initiative || !engine.initiative.active) {
        mapSecretTokens.forEach(t => { if (t && t._stashedInit) delete t._stashedInit; });
    }
    renderSecretAreaUI();
}

function loadCampaignSecretTokensFromCampaign(savedList) {
    campaignSecretTokens = Array.isArray(savedList) ? savedList.map(cloneSecretTokenSafe).filter(Boolean) : [];
    if (!engine || !engine.initiative || !engine.initiative.active) {
        campaignSecretTokens.forEach(t => { if (t && t._stashedInit) delete t._stashedInit; });
    }
    renderSecretAreaUI();
}

function clearAllStashedInitiatives() {
    if (engine && engine.initiative) {
        delete engine.initiative._combatSessionId;
    }
    let changedMap = false;
    let changedCamp = false;
    mapSecretTokens.forEach(t => {
        if (t && t._stashedInit) { delete t._stashedInit; changedMap = true; }
    });
    campaignSecretTokens.forEach(t => {
        if (t && t._stashedInit) { delete t._stashedInit; changedCamp = true; }
    });
    if (window.vttEncounterGroups && typeof window.vttEncounterGroups.clearStashedInitiatives === 'function') {
        if (window.vttEncounterGroups.clearStashedInitiatives(null)) changedMap = true;
    }
    if (changedMap && currentMapBase64) markMapDirty(true);
    if (changedCamp) saveCampaignSecretTokensToDB();
    if (changedMap || changedCamp) renderSecretAreaUI();
}

let lastObservedInitiativeActive = false;
function reconcileSecretAreaCombatSession() {
    const isActive = !!(engine && engine.initiative && engine.initiative.active);
    if (isActive && !lastObservedInitiativeActive) {
        if (!engine.initiative._combatSessionId) {
            engine.initiative._combatSessionId = 'cbt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
        }
        const curSid = engine.initiative._combatSessionId;
        let changedMap = false;
        let changedCamp = false;
        mapSecretTokens.forEach(t => {
            if (t && t._stashedInit && t._stashedInit.combatSessionId !== curSid) { delete t._stashedInit; changedMap = true; }
        });
        campaignSecretTokens.forEach(t => {
            if (t && t._stashedInit && t._stashedInit.combatSessionId !== curSid) { delete t._stashedInit; changedCamp = true; }
        });
        if (window.vttEncounterGroups && typeof window.vttEncounterGroups.clearStashedInitiatives === 'function') {
            if (window.vttEncounterGroups.clearStashedInitiatives(curSid)) changedMap = true;
        }
        if (changedMap && currentMapBase64) markMapDirty(true);
        if (changedCamp) saveCampaignSecretTokensToDB();
        if (changedMap || changedCamp) renderSecretAreaUI();
    } else if (!isActive && lastObservedInitiativeActive) {
        clearAllStashedInitiatives();
    }
    lastObservedInitiativeActive = isActive;
}

function ensureCombatSessionId() {
    reconcileSecretAreaCombatSession();
    if (!engine || !engine.initiative || !engine.initiative.active) return null;
    if (!engine.initiative._combatSessionId) {
        engine.initiative._combatSessionId = 'cbt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    }
    return engine.initiative._combatSessionId;
}

function isPointOverSecretArea(clientX, clientY) {
    const win = document.getElementById('dm-secret-area-window');
    if (!win || win.style.display === 'none' || !win.style.display) return false;
    const rect = win.getBoundingClientRect();
    return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
}

function updateSecretAreaDragHover(clientX, clientY) {
    const win = document.getElementById('dm-secret-area-window');
    if (!win || win.style.display === 'none' || !win.style.display) return;
    const over = isPointOverSecretArea(clientX, clientY);
    const banner = document.getElementById('secret-area-drop-banner');
    if (over) {
        win.style.borderColor = '#ffd54f';
        win.style.boxShadow = '0 0 22px rgba(255, 213, 79, 0.55)';
        if (banner) {
            banner.style.background = 'rgba(255, 213, 79, 0.22)';
            banner.style.color = '#ffe082';
            const msg = typeof window.t === 'function' ? window.t("📥 Rilascia qui per archiviare nell'Area Segreta!") : "📥 Rilascia qui per archiviare nell'Area Segreta!";
            banner.textContent = msg;
        }
    } else {
        clearSecretAreaDragHover();
    }
}

function clearSecretAreaDragHover() {
    const win = document.getElementById('dm-secret-area-window');
    if (!win) return;
    win.style.borderColor = '#ab47bc';
    win.style.boxShadow = '0 8px 26px rgba(0,0,0,0.85)';
    const banner = document.getElementById('secret-area-drop-banner');
    if (banner) {
        banner.style.background = 'rgba(74, 20, 140, 0.18)';
        banner.style.color = '#b39ddb';
        const msg = typeof window.t === 'function' ? window.t('Trascina qui un token dalla mappa, o trascinalo fuori per schierarlo.') : 'Trascina qui un token dalla mappa, o trascinalo fuori per schierarlo.';
        banner.textContent = msg;
    }
}

function stashTokensToSecretArea(tokensToStash, targetScope = null) {
    if (!Array.isArray(tokensToStash) || tokensToStash.length === 0 || !engine || !Array.isArray(engine.tokens)) return 0;

    // Regola: i Personaggi Giocatori (PG) non possono essere nascosti nell'Area Segreta.
    // L'Area Segreta è la zona franca riservata al Master per mostri, PNG, sgherri e incontri.
    const pgTokens = [];
    const validTokens = [];
    tokensToStash.forEach(t => {
        if (!t) return;
        const live = engine.tokens.find(x => x.id === t.id) || t;
        if (typeof isPlayableCharacterToken === 'function' && isPlayableCharacterToken(live)) {
            pgTokens.push(live);
        } else {
            validTokens.push(live);
        }
    });

    if (pgTokens.length > 0) {
        const msg = (pgTokens.length === 1)
            ? `⚠️ I Personaggi Giocatori non possono essere nascosti nell'Area Segreta (${pgTokens[0].name || 'PG'}).`
            : `⚠️ I Personaggi Giocatori non possono essere nascosti nell'Area Segreta (${pgTokens.length} PG esclusi).`;
        if (typeof showToast === 'function') {
            showToast(typeof window.t === 'function' ? window.t(msg) : msg);
        }
    }

    if (validTokens.length === 0) return 0;

    const scope = (targetScope === 'campaign' || targetScope === 'map') ? targetScope : activeSecretAreaTab;
    const destList = (scope === 'campaign') ? campaignSecretTokens : mapSecretTokens;
    const idsToRemove = new Set();
    let initTouched = false;
    const combatSid = (engine.initiative && engine.initiative.active) ? ensureCombatSessionId() : null;

    validTokens.forEach(tok => {
        if (!tok || !tok.id) return;
        const liveTok = engine.tokens.find(t => t.id === tok.id) || tok;
        idsToRemove.add(liveTok.id);

        const stashed = serializeSecretToken(liveTok);
        if (!stashed) return;
        // Memorizza la posizione esatta sulla mappa (pre-drag se trascinato) quando archiviato in Questa Mappa
        const savedPosX = (typeof liveTok._dragStartX === 'number' && Number.isFinite(liveTok._dragStartX)) ? liveTok._dragStartX : liveTok.x;
        const savedPosY = (typeof liveTok._dragStartY === 'number' && Number.isFinite(liveTok._dragStartY)) ? liveTok._dragStartY : liveTok.y;
        if (scope === 'map' && Number.isFinite(savedPosX) && Number.isFinite(savedPosY)) {
            stashed._savedMapX = savedPosX;
            stashed._savedMapY = savedPosY;
        } else {
            delete stashed._savedMapX;
            delete stashed._savedMapY;
        }

        // Se il combattimento/Sequenza è attivo e il token è nel Tracker, rimuovilo dal Tracker
        // salvando il suo tiro/partecipante legato a questa sessione di combattimento.
        if (combatSid && engine.initiative && Array.isArray(engine.initiative.participants)) {
            const pIdx = engine.initiative.participants.findIndex(p => String(p.tokenId) === String(liveTok.id));
            if (pIdx >= 0) {
                const partCopy = JSON.parse(JSON.stringify(engine.initiative.participants[pIdx]));
                stashed._stashedInit = {
                    combatSessionId: combatSid,
                    system: (window.systemManager ? window.systemManager.getActiveSystemId() : 'dnd5e'),
                    participant: partCopy,
                    originalIndex: pIdx
                };
                if (typeof engine.initiative.currentTurnIndex === 'number' && pIdx < engine.initiative.currentTurnIndex) {
                    engine.initiative.currentTurnIndex = Math.max(0, engine.initiative.currentTurnIndex - 1);
                }
                engine.initiative.participants.splice(pIdx, 1);
                if (typeof engine.initiative.currentTurnIndex === 'number' && engine.initiative.currentTurnIndex >= engine.initiative.participants.length) {
                    engine.initiative.currentTurnIndex = Math.max(0, engine.initiative.participants.length - 1);
                }
                initTouched = true;
            }
        } else if (stashed._stashedInit) {
            delete stashed._stashedInit;
        }

        // Evita duplicati con lo stesso ID nella stessa area
        const existingIdx = destList.findIndex(x => x.id === stashed.id);
        if (existingIdx >= 0) destList[existingIdx] = stashed;
        else destList.push(stashed);
    });

    if (idsToRemove.size === 0) return 0;

    // Rimuove i token dalla mappa (le auree, condizioni ed effetti spariscono subito dal canvas!)
    engine.tokens = engine.tokens.filter(t => !idsToRemove.has(t.id));
    if (engine.selectedTokens) {
        idsToRemove.forEach(id => engine.selectedTokens.delete(id));
    }
    if (engine.selectedTokenId && idsToRemove.has(engine.selectedTokenId)) {
        engine.selectedTokenId = (engine.selectedTokens && engine.selectedTokens.size > 0) ? Array.from(engine.selectedTokens).pop() : null;
    }
    if (engine.selectedTokenId) {
        const prim = engine.tokens.find(t => t.id === engine.selectedTokenId);
        if (prim && typeof window.updateSelectedTokenControls === 'function') window.updateSelectedTokenControls(prim);
    } else if (typeof updateTokenControlsVisibility === 'function') {
        updateTokenControlsVisibility(false);
    }

    if (scope === 'campaign') {
        saveCampaignSecretTokensToDB();
    } else if (currentMapBase64) {
        markMapDirty(true);
    }

    if (typeof engine.updateTokensInShapes === 'function') engine.updateTokensInShapes();
    if (typeof engine.renderAll === 'function') engine.renderAll();
    if (initTouched && typeof renderTrackerList === 'function') renderTrackerList({ skipRenderAndSync: true });
    if (typeof updateMapTokensGallery === 'function') updateMapTokensGallery();
    if (typeof syncState === 'function') syncState(true, false);
    renderSecretAreaUI();

    if (typeof showToast === 'function') {
        const destLabel = scope === 'campaign' ? 'Campagna' : 'Questa Mappa';
        const cnt = idsToRemove.size;
        showToast(cnt === 1 ? `🕵️ Token spostato nell'Area Segreta (${destLabel})` : `🕵️ ${cnt} token spostati nell'Area Segreta (${destLabel})`);
    }
    return idsToRemove.size;
}

function deploySecretTokenToMap(scope, tokenId, worldX = null, worldY = null, asDuplicate = false) {
    reconcileSecretAreaCombatSession();
    const srcList = (scope === 'campaign') ? campaignSecretTokens : mapSecretTokens;
    const idx = srcList.findIndex(t => t.id === tokenId);
    if (idx < 0 || !engine || !Array.isArray(engine.tokens)) return null;

    const stored = srcList[idx];
    const tok = cloneSecretTokenSafe(stored);
    if (!tok) return null;

    if (asDuplicate) {
        tok.id = 'token_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
        delete tok._stashedInit;
    } else {
        srcList.splice(idx, 1);
        // Se in mappa esiste già un token con lo stesso ID (es. copia automatica di un PG creata da una versione
        // precedente), la copia dell'Area Segreta è quella autorevole: rimuovi il doppione per non avere 2 token con lo stesso ID.
        const dupIdx = engine.tokens.findIndex(t => t && t.id === tok.id);
        if (dupIdx >= 0) {
            engine.tokens.splice(dupIdx, 1);
            if (engine.selectedTokens) engine.selectedTokens.delete(tok.id);
        }
    }

    // Calcola posizione di arrivo:
    // 1) Se rilasciato con drag-and-drop (worldX/worldY espliciti) -> punto di drop snappato
    // 2) Se clic rapido (Scena o "→") da "Questa Mappa" -> ripristina la posizione esatta memorizzata prima dello stash!
    // 3) Se da "Campagna" (senza posizione su questa mappa) -> centro vista con spirale anti-sovrapposizione
    const gSize = (engine.grid && engine.grid.size) ? engine.grid.size : 50;
    const effOffsetX = ((engine.grid && engine.grid.offsetX) || 0) % gSize;
    const effOffsetY = ((engine.grid && engine.grid.offsetY) || 0) % gSize;
    const sizeMult = Number(tok.sizeMultiplier) || 1;
    tok.width = gSize * sizeMult;
    tok.height = gSize * sizeMult;

    const deployMapW = engine.mapImage ? (engine.mapImage.naturalWidth || engine.mapImage.width || 0) : 0;
    const deployMapH = engine.mapImage ? (engine.mapImage.naturalHeight || engine.mapImage.height || 0) : 0;
    const clampToMap = (px, py) => {
        if (deployMapW > 0 && deployMapH > 0) {
            return {
                x: Math.min(Math.max(0, deployMapW - tok.width), Math.max(0, px)),
                y: Math.min(Math.max(0, deployMapH - tok.height), Math.max(0, py))
            };
        }
        return { x: px, y: py };
    };

    const hasExplicitDrop = (worldX !== null && worldY !== null && Number.isFinite(worldX) && Number.isFinite(worldY));
    const hasSavedMapPos = !hasExplicitDrop && !asDuplicate && scope === 'map' && (
        (Number.isFinite(tok._savedMapX) && Number.isFinite(tok._savedMapY)) ||
        (Number.isFinite(tok.x) && Number.isFinite(tok.y))
    );

    if (hasExplicitDrop) {
        const tx = worldX - tok.width / 2;
        const ty = worldY - tok.height / 2;
        const sx = (gSize > 0) ? (Math.round((tx - effOffsetX) / gSize) * gSize + effOffsetX) : tx;
        const sy = (gSize > 0) ? (Math.round((ty - effOffsetY) / gSize) * gSize + effOffsetY) : ty;
        const c = clampToMap(sx, sy);
        tok.x = c.x;
        tok.y = c.y;
    } else if (hasSavedMapPos) {
        const origX = Number.isFinite(tok._savedMapX) ? tok._savedMapX : tok.x;
        const origY = Number.isFinite(tok._savedMapY) ? tok._savedMapY : tok.y;
        const c = clampToMap(origX, origY);
        tok.x = c.x;
        tok.y = c.y;
    } else {
        let targetX, targetY;
        if (engine.layers && engine.layers.ui && typeof engine.screenToWorld === 'function') {
            const centerWorld = engine.screenToWorld(engine.layers.ui.width / 2, engine.layers.ui.height / 2);
            targetX = centerWorld.x - tok.width / 2;
            targetY = centerWorld.y - tok.height / 2;
        } else {
            targetX = effOffsetX;
            targetY = effOffsetY;
        }
        let baseX = (gSize > 0) ? (Math.round((targetX - effOffsetX) / gSize) * gSize + effOffsetX) : targetX;
        let baseY = (gSize > 0) ? (Math.round((targetY - effOffsetY) / gSize) * gSize + effOffsetY) : targetY;
        const bc = clampToMap(baseX, baseY);
        baseX = bc.x;
        baseY = bc.y;

        // Anti-sovrapposizione a spirale per token provenienti dalla Campagna o duplicati
        const step = Math.max(gSize, tok.width || gSize || 50);
        const isOccupied = (cx, cy) => engine.tokens.some(other =>
            other && Math.abs((other.x || 0) - cx) < step * 0.45 && Math.abs((other.y || 0) - cy) < step * 0.45
        );
        let chosenX = baseX, chosenY = baseY;
        if (isOccupied(baseX, baseY)) {
            let found = false;
            for (let ring = 1; ring <= 8 && !found; ring++) {
                for (let dx = -ring; dx <= ring && !found; dx++) {
                    for (let dy = -ring; dy <= ring && !found; dy++) {
                        if (Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
                        const cand = clampToMap(baseX + dx * step, baseY + dy * step);
                        if (!isOccupied(cand.x, cand.y)) {
                            chosenX = cand.x;
                            chosenY = cand.y;
                            found = true;
                        }
                    }
                }
            }
        }
        tok.x = chosenX;
        tok.y = chosenY;
    }
    delete tok._savedMapX;
    delete tok._savedMapY;
    tok._baseMapX = tok.x;
    tok._baseMapY = tok.y;
    tok._lastGridResizeX = tok.x;
    tok._lastGridResizeY = tok.y;

    // Gestione intelligente dell'Iniziativa:
    // - Se lo STESSO combattimento è ancora attivo -> ripristina alla posizione/tiro originale preservando il turno!
    // - Se il combattimento è finito/resettato (o è uno nuovo) -> scarta _stashedInit (token normale)!
    let restoredInit = false;
    const stashedInit = tok._stashedInit;
    delete tok._stashedInit;

    if (
        !asDuplicate &&
        stashedInit &&
        engine.initiative &&
        engine.initiative.active &&
        engine.initiative._combatSessionId &&
        stashedInit.combatSessionId === engine.initiative._combatSessionId &&
        Array.isArray(engine.initiative.participants)
    ) {
        const curIdx = (typeof engine.initiative.currentTurnIndex === 'number') ? engine.initiative.currentTurnIndex : 0;
        const curActivePart = engine.initiative.participants[curIdx] || null;
        const curActiveKey = curActivePart ? String(curActivePart.tokenId || curActivePart.id || curActivePart.name) : null;

        const restoredPart = Object.assign({}, stashedInit.participant, {
            tokenId: tok.id,
            name: tok.name || stashedInit.participant.name,
            isHidden: tok.visible === false,
            hpCurrent: tok.hpCurrent,
            hpMax: tok.hpMax,
            ac: tok.ac || 0
        });
        if (!engine.initiative.participants.some(p => String(p.tokenId) === String(tok.id))) {
            engine.initiative.participants.push(restoredPart);
            if (typeof sortInitiativeParticipants === 'function') {
                sortInitiativeParticipants();
            } else {
                engine.initiative.participants.sort((a, b) => (parseFloat(b.init) || 0) - (parseFloat(a.init) || 0));
            }
            if (curActiveKey !== null) {
                const newActiveIdx = engine.initiative.participants.findIndex(p => String(p.tokenId || p.id || p.name) === curActiveKey);
                if (newActiveIdx >= 0) engine.initiative.currentTurnIndex = newActiveIdx;
            }
            restoredInit = true;
        }
    }

    // Ricrea imageObj per il canvas
    tok.imageObj = null;
    if (tok.src) {
        const imgObj = new Image();
        imgObj.onload = () => {
            tok.imageObj = imgObj;
            if (typeof engine.renderAll === 'function') engine.renderAll();
        };
        imgObj.src = tok.src;
    }

    engine.tokens.push(tok);
    if (engine.selectedTokens) {
        engine.selectedTokens.clear();
        engine.selectedTokens.add(tok.id);
    }
    engine.selectedTokenId = tok.id;
    if (typeof window.upsertTokenInCampaign === 'function') window.upsertTokenInCampaign(tok);
    if (typeof window.updateSelectedTokenControls === 'function') window.updateSelectedTokenControls(tok);

    if (scope === 'campaign' && !asDuplicate) {
        saveCampaignSecretTokensToDB();
    }
    if (currentMapBase64) markMapDirty(true);

    if (typeof engine.updateTokensInShapes === 'function') engine.updateTokensInShapes();
    if (typeof engine.renderAll === 'function') engine.renderAll();
    if (restoredInit && typeof renderTrackerList === 'function') renderTrackerList({ skipRenderAndSync: true });
    if (typeof updateMapTokensGallery === 'function') updateMapTokensGallery();
    if (typeof syncState === 'function') syncState(true, false);
    if (tok.pcSheet && typeof window.broadcastPcSheetSync === 'function') {
        window.broadcastPcSheetSync(tok);
    }
    renderSecretAreaUI();

    if (typeof showToast === 'function') {
        const initNote = restoredInit ? ' (ripristinato in Iniziativa)' : '';
        showToast(`♟️ "${tok.name || 'Token'}" schierato in mappa${initNote}!`);
    }
    return tok;
}

function moveSecretTokenScope(fromScope, tokenId) {
    const src = (fromScope === 'campaign') ? campaignSecretTokens : mapSecretTokens;
    const dst = (fromScope === 'campaign') ? mapSecretTokens : campaignSecretTokens;
    const idx = src.findIndex(t => t.id === tokenId);
    if (idx < 0) return;
    const [item] = src.splice(idx, 1);
    if (fromScope === 'map') {
        delete item._savedMapX;
        delete item._savedMapY;
    }
    const existing = dst.findIndex(t => t.id === item.id);
    if (existing >= 0) dst[existing] = item;
    else dst.push(item);

    saveCampaignSecretTokensToDB();
    if (currentMapBase64) markMapDirty(true);
    renderSecretAreaUI();
}

function toggleSecretTokenVisibility(scope, tokenId) {
    const list = (scope === 'campaign') ? campaignSecretTokens : mapSecretTokens;
    const tok = list.find(t => t.id === tokenId);
    if (!tok) return;
    tok.visible = (tok.visible === false);
    if (scope === 'campaign') saveCampaignSecretTokensToDB();
    else if (currentMapBase64) markMapDirty(true);
    renderSecretAreaUI();
}

async function deleteSecretToken(scope, tokenId) {
    const list = (scope === 'campaign') ? campaignSecretTokens : mapSecretTokens;
    const idx = list.findIndex(t => t.id === tokenId);
    if (idx < 0) return;
    const tok = list[idx];
    if (tok.pcSheet && typeof vttConfirm === 'function') {
        const ok = await vttConfirm(`Rimuovere definitivamente "${tok.name || 'Token'}" (ha una scheda PG/Eroe) dall'Area Segreta?`);
        if (!ok) return;
    }
    list.splice(idx, 1);
    if (scope === 'campaign') saveCampaignSecretTokensToDB();
    else if (currentMapBase64) markMapDirty(true);
    renderSecretAreaUI();
}

function switchSecretAreaTab(tab) {
    activeSecretAreaTab = (tab === 'campaign' || tab === 'encounters') ? tab : 'map';
    if (activeSecretAreaTab !== 'encounters' && window.vttEncounterGroups && typeof window.vttEncounterGroups.clearGhostPreview === 'function') {
        window.vttEncounterGroups.clearGhostPreview();
    }
    const btnMap = document.getElementById('btn-secret-tab-map');
    const btnEnc = document.getElementById('btn-secret-tab-encounters');
    const btnCamp = document.getElementById('btn-secret-tab-campaign');
    const styleTab = (btn, active) => {
        if (!btn) return;
        btn.style.background = active ? '#2d1444' : 'transparent';
        btn.style.color = active ? '#f3e5f5' : '#9e9e9e';
        btn.style.borderBottomColor = active ? '#ce93d8' : 'transparent';
    };
    styleTab(btnMap, activeSecretAreaTab === 'map');
    styleTab(btnEnc, activeSecretAreaTab === 'encounters');
    styleTab(btnCamp, activeSecretAreaTab === 'campaign');
    const selStashScope = document.getElementById('stash-secret-scope');
    if (selStashScope && (activeSecretAreaTab === 'map' || activeSecretAreaTab === 'campaign') && selStashScope.value !== activeSecretAreaTab) {
        selStashScope.value = activeSecretAreaTab;
    }
    renderSecretAreaUI();
}

function renderSecretAreaUI() {
    const mCnt = mapSecretTokens.length;
    const cCnt = campaignSecretTokens.length;
    const encParkedCnt = (window.vttEncounterGroups && typeof window.vttEncounterGroups.getTotalParkedCount === 'function')
        ? window.vttEncounterGroups.getTotalParkedCount() : 0;
    const encGrpCnt = (window.vttEncounterGroups && typeof window.vttEncounterGroups.getGroups === 'function')
        ? window.vttEncounterGroups.getGroups().length : 0;
    const total = mCnt + cCnt + encParkedCnt;

    const dockBadge = document.getElementById('secret-area-dock-badge');
    if (window.vttSceneMode && window.vttSceneMode.isActive()) window.vttSceneMode.refresh();
    if (dockBadge) {
        dockBadge.textContent = String(total);
        dockBadge.style.display = total > 0 ? 'inline-flex' : 'none';
    }
    const hdrCount = document.getElementById('secret-area-header-count');
    if (hdrCount) {
        hdrCount.textContent = encParkedCnt > 0 ? `M:${mCnt} • I:${encParkedCnt} • C:${cCnt}` : `M:${mCnt} • C:${cCnt}`;
    }
    const tabMapCount = document.getElementById('secret-tab-map-count');
    if (tabMapCount) tabMapCount.textContent = `(${mCnt})`;
    const tabEncCount = document.getElementById('secret-tab-encounters-count');
    if (tabEncCount) tabEncCount.textContent = `(${encGrpCnt})`;
    const tabCampCount = document.getElementById('secret-tab-campaign-count');
    if (tabCampCount) tabCampCount.textContent = `(${cCnt})`;

    const grid = document.getElementById('secret-area-grid');
    if (!grid) return;

    if (activeSecretAreaTab === 'encounters') {
        if (window.vttEncounterGroups && typeof window.vttEncounterGroups.renderIntoContainer === 'function') {
            window.vttEncounterGroups.renderIntoContainer(grid);
        }
        return;
    }

    const list = (activeSecretAreaTab === 'campaign') ? campaignSecretTokens : mapSecretTokens;
    grid.innerHTML = '';

    if (list.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'grid-column: 1 / -1; text-align: center; color: #8c7a9e; font-size: 11px; font-style: italic; padding: 26px 10px;';
        const emptyKey = activeSecretAreaTab === 'campaign'
            ? 'Nessun token parcheggiato nella campagna.'
            : 'Nessun token parcheggiato in questa mappa.';
        empty.textContent = typeof window.t === 'function' ? window.t(emptyKey) : emptyKey;
        grid.appendChild(empty);
        return;
    }

    const activeCombatSid = (engine && engine.initiative && engine.initiative.active && engine.initiative._combatSessionId)
        ? engine.initiative._combatSessionId : null;

    list.forEach(tok => {
        const card = document.createElement('div');
        card.draggable = true;
        card.dataset.secretScope = activeSecretAreaTab;
        card.dataset.secretTokenId = tok.id;
        card.style.cssText = 'background: #1e182b; border: 1px solid #4a2d6b; border-radius: 6px; padding: 6px; display: flex; flex-direction: column; align-items: center; gap: 4px; cursor: grab; user-select: none; position: relative; box-sizing: border-box;';

        card.addEventListener('dragstart', (ev) => {
            draggingSecretTokenRef = { scope: activeSecretAreaTab, tokenId: tok.id };
            try {
                ev.dataTransfer.setData('text/plain', JSON.stringify(draggingSecretTokenRef));
                ev.dataTransfer.effectAllowed = 'move';
            } catch (err) {}
            card.style.opacity = '0.55';
        });
        card.addEventListener('dragend', () => {
            card.style.opacity = '1';
            setTimeout(() => { draggingSecretTokenRef = null; }, 50);
        });

        // Avatar
        const img = document.createElement('img');
        img.src = tok.src || '';
        img.alt = tok.name || 'Token';
        img.draggable = false;
        img.style.cssText = `width: 44px; height: 44px; border-radius: 50%; object-fit: cover; border: 2px solid ${tok.visible === false ? '#ef5350' : '#ce93d8'}; background: #111; opacity: ${tok.visible === false ? '0.65' : '1'};`;
        card.appendChild(img);

        // Nome
        const nameEl = document.createElement('div');
        nameEl.textContent = tok.name || 'Token';
        nameEl.title = tok.name || 'Token';
        nameEl.style.cssText = 'font-size: 11px; font-weight: bold; color: #f3e5f5; width: 100%; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;';
        card.appendChild(nameEl);

        // Badge stato (Invisibile, Aura, Condizioni, PV, Iniziativa salvata)
        const badges = [];
        if (tok.visible === false) badges.push('🙈');
        if (tok.aura && tok.aura.active) badges.push('✨');
        const condCount = (Array.isArray(tok.conditions) ? tok.conditions.length : 0) + (tok.condition && tok.condition.active ? 1 : 0);
        if (condCount > 0) badges.push(`⚡${condCount}`);
        if (tok.hpMax && tok.hpMax > 0) badges.push(`❤️${tok.hpCurrent ?? tok.hpMax}/${tok.hpMax}`);
        if (activeCombatSid && tok._stashedInit && tok._stashedInit.combatSessionId === activeCombatSid) {
            const iv = tok._stashedInit.participant ? tok._stashedInit.participant.init : '';
            badges.push(`⚔️${iv !== '' && iv !== undefined ? iv : 'Init'}`);
        }
        const metaEl = document.createElement('div');
        metaEl.textContent = badges.join(' ') || '👁️ Pronto';
        metaEl.style.cssText = 'font-size: 9.5px; color: #ce93d8; text-align: center; min-height: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;';
        card.appendChild(metaEl);

        // Pulsanti azione compatti (zero padding ereditato)
        const actions = document.createElement('div');
        actions.style.cssText = 'display: flex; gap: 3px; width: 100%; margin-top: 2px;';

        const mkBtn = (label, bg, color, title, onClick, flexVal = '1') => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = label;
            b.title = typeof window.t === 'function' ? window.t(title) : title;
            b.style.cssText = `flex: ${flexVal}; display: inline-flex; align-items: center; justify-content: center; padding: 2px 3px; height: 22px; font-size: 10px; font-weight: bold; background: ${bg}; color: ${color}; border: 1px solid rgba(255,255,255,0.16); border-radius: 4px; cursor: pointer; line-height: 1;`;
            b.addEventListener('click', (ev) => { ev.stopPropagation(); onClick(); });
            return b;
        };

        actions.appendChild(mkBtn('→', '#2e7d32', '#fff', '→ Mappa', () => deploySecretTokenToMap(activeSecretAreaTab, tok.id), '1.2'));
        actions.appendChild(mkBtn(tok.visible === false ? '🙈' : '👁️', '#263238', '#fff', tok.visible === false ? 'Rendi Visibile al rientro' : 'Prepara Invisibile al rientro', () => toggleSecretTokenVisibility(activeSecretAreaTab, tok.id), '1'));
        if (activeSecretAreaTab === 'campaign') {
            actions.appendChild(mkBtn('📋', '#0277bd', '#fff', 'Duplica sulla Mappa', () => deploySecretTokenToMap('campaign', tok.id, null, null, true), '1'));
        }
        actions.appendChild(mkBtn('⇄', '#4a148c', '#e1bee7', activeSecretAreaTab === 'map' ? 'Sposta in Campagna' : 'Sposta in Questa Mappa', () => moveSecretTokenScope(activeSecretAreaTab, tok.id), '1'));
        actions.appendChild(mkBtn('✕', '#4a1c1c', '#ef9a9a', "Elimina dall'Area Segreta", () => deleteSecretToken(activeSecretAreaTab, tok.id), '0.9'));

        card.appendChild(actions);
        grid.appendChild(card);
    });
}

(function initSecretAreaUI() {
    const win = document.getElementById('dm-secret-area-window');
    const hdr = document.getElementById('dm-secret-area-header');
    const body = document.getElementById('dm-secret-area-body');
    const btnToggle = document.getElementById('btn-toggle-secret-area');
    const btnCollapse = document.getElementById('btn-collapse-secret-area');
    const btnClose = document.getElementById('btn-close-secret-area');
    const btnTabMap = document.getElementById('btn-secret-tab-map');
    const btnTabEnc = document.getElementById('btn-secret-tab-encounters');
    const btnTabCamp = document.getElementById('btn-secret-tab-campaign');
    const btnStashSel = document.getElementById('btn-stash-selected-tokens');

    if (win && hdr && window.makeDraggable) {
        window.makeDraggable(win, hdr);
    }

    if (btnToggle && win) {
        btnToggle.addEventListener('click', () => {
            const isHidden = win.style.display === 'none' || !win.style.display;
            win.style.display = isHidden ? 'flex' : 'none';
            if (isHidden) renderSecretAreaUI();
            else if (window.vttEncounterGroups && typeof window.vttEncounterGroups.clearGhostPreview === 'function') {
                window.vttEncounterGroups.clearGhostPreview();
            }
        });
    }

    if (btnClose && win) {
        btnClose.addEventListener('click', () => {
            win.style.display = 'none';
            if (window.vttEncounterGroups && typeof window.vttEncounterGroups.clearGhostPreview === 'function') {
                window.vttEncounterGroups.clearGhostPreview();
            }
        });
    }

    if (btnCollapse && win && body) {
        btnCollapse.addEventListener('click', (e) => {
            e.stopPropagation();
            secretAreaCollapsed = !secretAreaCollapsed;
            if (secretAreaCollapsed) {
                if (win.style.height && win.style.height !== 'auto') secretAreaExpandedHeight = win.style.height;
                body.style.display = 'none';
                win.style.height = 'auto';
                win.style.resize = 'none';
                btnCollapse.textContent = '▾';
                if (window.vttEncounterGroups && typeof window.vttEncounterGroups.clearGhostPreview === 'function') {
                    window.vttEncounterGroups.clearGhostPreview();
                }
            } else {
                body.style.display = 'flex';
                win.style.height = secretAreaExpandedHeight || '500px';
                win.style.resize = 'both';
                btnCollapse.textContent = '▴';
            }
        });
    }

    if (btnTabMap) btnTabMap.addEventListener('click', () => switchSecretAreaTab('map'));
    if (btnTabEnc) btnTabEnc.addEventListener('click', () => switchSecretAreaTab('encounters'));
    if (btnTabCamp) btnTabCamp.addEventListener('click', () => switchSecretAreaTab('campaign'));

    if (btnStashSel) {
        btnStashSel.addEventListener('click', async () => {
            const targets = (typeof getSelectedTargetTokens === 'function') ? getSelectedTargetTokens() : [];
            if (!targets || targets.length === 0) return;
            const selScope = document.getElementById('stash-secret-scope');
            const rawVal = selScope ? String(selScope.value || '') : '';

            // Destinazione: Gruppo d'Incontro sulla mappa (esistente o nuovo)
            if (rawVal.startsWith('enc:') && window.vttEncounterGroups) {
                let targetGid = rawVal.slice(4);
                if (targetGid === '__new__') {
                    const promptLabel = typeof window.t === 'function' ? window.t('Nome del nuovo Gruppo d\'Incontro:') : 'Nome del nuovo Gruppo d\'Incontro:';
                    const defaultName = (typeof window.t === 'function' ? window.t('Incontro') : 'Incontro') + ' ' + (window.vttEncounterGroups.getGroups().length + 1);
                    const chosenName = (typeof vttPrompt === 'function') ? await vttPrompt(promptLabel, defaultName) : defaultName;
                    if (chosenName === null || chosenName === undefined || !String(chosenName).trim()) return;
                    const created = window.vttEncounterGroups.createGroup(chosenName);
                    targetGid = created ? created.id : '';
                }
                if (!targetGid) return;
                const moved = window.vttEncounterGroups.addTokensToGroup(targetGid, targets, { hideNow: true });
                if (moved > 0) {
                    if (selScope) selScope.value = 'enc:' + targetGid;
                    switchSecretAreaTab('encounters');
                    if (win && (win.style.display === 'none' || !win.style.display)) {
                        win.style.display = 'flex';
                    }
                }
                return;
            }

            const chosenScope = (rawVal === 'campaign' || rawVal === 'map')
                ? rawVal
                : (activeSecretAreaTab === 'campaign' ? 'campaign' : 'map');
            const moved = stashTokensToSecretArea(targets, chosenScope);
            if (moved > 0) {
                switchSecretAreaTab(chosenScope);
                if (win && (win.style.display === 'none' || !win.style.display)) {
                    win.style.display = 'flex';
                }
            }
        });
    }

    // Drop Area Segreta -> Mappa (sul contenitore canvas #main-canvas-container)
    const viewportEl = document.getElementById('main-canvas-container') || document.body;
    if (viewportEl) {
        viewportEl.addEventListener('dragover', (e) => {
            if (!draggingSecretTokenRef) return;
            e.preventDefault();
            if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        });
        viewportEl.addEventListener('drop', (e) => {
            let ref = draggingSecretTokenRef;
            if (!ref && e.dataTransfer) {
                try {
                    const parsed = JSON.parse(e.dataTransfer.getData('text/plain') || '');
                    if (parsed && parsed.scope && parsed.tokenId) ref = parsed;
                } catch (err) {}
            }
            if (!ref || !ref.tokenId) return;
            // Se rilasciato dentro la finestra stessa dell'Area Segreta, non schierare
            if (isPointOverSecretArea(e.clientX, e.clientY)) {
                draggingSecretTokenRef = null;
                return;
            }
            e.preventDefault();
            let wx = null, wy = null;
            if (engine && engine.layers && engine.layers.ui && typeof engine.screenToWorld === 'function') {
                const rect = engine.layers.ui.getBoundingClientRect();
                const pt = engine.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
                wx = pt.x;
                wy = pt.y;
            }
            deploySecretTokenToMap(ref.scope, ref.tokenId, wx, wy, false);
            draggingSecretTokenRef = null;
        });
    }

    // Aggancio non invasivo al ciclo di Iniziativa (ZERO modifiche a initiative.js!):
    // - Ferma/Reset: invalida tutte le iniziative parcheggiate nell'Area Segreta
    // - Avvia Combattimento: crea un nuovo combatSessionId univoco se il combattimento era spento
    const btnTrackerReset = document.getElementById('btn-tracker-reset');
    if (btnTrackerReset) {
        btnTrackerReset.addEventListener('click', () => {
            setTimeout(() => {
                if (!engine || !engine.initiative || !engine.initiative.active) {
                    clearAllStashedInitiatives();
                }
            }, 0);
        });
    }
    const btnTrackerState = document.getElementById('btn-tracker-state');
    if (btnTrackerState) {
        btnTrackerState.addEventListener('click', () => {
            const wasActive = !!(engine && engine.initiative && engine.initiative.active);
            setTimeout(() => {
                if (!wasActive && engine && engine.initiative && engine.initiative.active) {
                    engine.initiative._combatSessionId = 'cbt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
                    // Eventuali vecchie iniziative parcheggiate appartenevano a un combattimento precedente: ripulisci
                    mapSecretTokens.forEach(t => { if (t && t._stashedInit && t._stashedInit.combatSessionId !== engine.initiative._combatSessionId) delete t._stashedInit; });
                    campaignSecretTokens.forEach(t => { if (t && t._stashedInit && t._stashedInit.combatSessionId !== engine.initiative._combatSessionId) delete t._stashedInit; });
                    if (window.vttEncounterGroups && typeof window.vttEncounterGroups.clearStashedInitiatives === 'function') {
                        window.vttEncounterGroups.clearStashedInitiatives(engine.initiative._combatSessionId);
                    }
                    renderSecretAreaUI();
                }
            }, 0);
        }, true);
    }

    window.dmSecretArea = {
        getMapTokens: () => mapSecretTokens,
        getCampaignTokens: () => campaignSecretTokens,
        getActiveTab: () => activeSecretAreaTab,
        switchTab: switchSecretAreaTab,
        stashTokens: stashTokensToSecretArea,
        deployToken: deploySecretTokenToMap,
        moveScope: moveSecretTokenScope,
        toggleVisibility: toggleSecretTokenVisibility,
        deleteToken: deleteSecretToken,
        clearAllStashedInitiatives,
        render: renderSecretAreaUI
    };

    renderSecretAreaUI();
})();

// =========================================================================
// CORE UI: SELETTORE LAYOUT STRUMENTI DM (Barra Icone ↔ Con Testo + Riduci/Apri)
// Valido su tutti i sistemi di gioco (5e SRD 5.2.1).
// Sposta lo stesso #dm-tool-rail senza duplicare alcun pulsante o ID nel DOM.
// =========================================================================
(function initDmToolsLayoutSwitcher() {
    const STORAGE_MODE_KEY = 'vtt_dm_tools_layout';
    const STORAGE_OPEN_KEY = 'vtt_dm_tools_inline_open';
    const STORAGE_TOKVIEW_KEY = 'vtt_dm_token_view';

    const rail = document.getElementById('dm-tool-rail');
    const sidebar = document.getElementById('sidebar');
    const inlineSlot = document.getElementById('dm-inline-tools-slot');
    const layoutSelect = document.getElementById('dm-tools-layout-select');
    const btnToggleInline = document.getElementById('btn-toggle-inline-tools');
    const tokViewSelect = document.getElementById('dm-token-view-select');
    const tokControls = document.getElementById('selected-token-controls');
    if (!rail || !sidebar || !inlineSlot || !layoutSelect) return;

    let currentMode = 'rail';
    let inlineOpen = true;
    let tokView = 'full';           // 'full' (Pagina Unica) | 'tabs' (3 Sotto-Tab)
    let tokViewExplicit = false;    // true se scelto esplicitamente dall'utente
    let activeTokTab = 'combat';

    try {
        const savedMode = localStorage.getItem(STORAGE_MODE_KEY);
        if (savedMode === 'inline' || savedMode === 'rail') currentMode = savedMode;
        const savedOpen = localStorage.getItem(STORAGE_OPEN_KEY);
        if (savedOpen === '0') inlineOpen = false;
        const savedTokView = localStorage.getItem(STORAGE_TOKVIEW_KEY);
        if (savedTokView === 'full' || savedTokView === 'tabs') {
            tokView = savedTokView;
            tokViewExplicit = true;
        } else {
            tokView = (currentMode === 'inline') ? 'tabs' : 'full';
        }
    } catch (e) {}

    function setTokenTab(tab) {
        if (tab !== 'combat' && tab !== 'effects' && tab !== 'info') tab = 'combat';
        activeTokTab = tab;
        if (!tokControls) return;
        tokControls.querySelectorAll('.tok-tab-btn').forEach(b => {
            b.classList.toggle('active', b.dataset.tokTab === activeTokTab);
        });
        tokControls.querySelectorAll('.tok-tab-pane').forEach(p => {
            p.classList.toggle('active', p.dataset.tokPane === activeTokTab);
        });
    }

    function applyTokenView(persist = true) {
        if (tokViewSelect && tokViewSelect.value !== tokView) {
            tokViewSelect.value = tokView;
        }
        if (tokControls) {
            tokControls.classList.toggle('tok-tabbed', tokView === 'tabs');
            if (tokView === 'tabs') setTokenTab(activeTokTab);
        }
        if (persist && tokViewExplicit) {
            try { localStorage.setItem(STORAGE_TOKVIEW_KEY, tokView); } catch (e) {}
        }
    }

    function applyLayout(persist = true) {
        if (layoutSelect.value !== currentMode) layoutSelect.value = currentMode;

        if (currentMode === 'rail') {
            rail.classList.remove('inline-mode');
            rail.style.display = 'flex';
            if (rail.parentNode !== document.body || rail.nextSibling !== sidebar) {
                document.body.insertBefore(rail, sidebar);
            }
            if (btnToggleInline) btnToggleInline.style.display = 'none';
        } else {
            rail.classList.add('inline-mode');
            if (rail.parentNode !== inlineSlot) {
                inlineSlot.appendChild(rail);
            }
            rail.style.display = inlineOpen ? 'grid' : 'none';
            if (btnToggleInline) {
                btnToggleInline.style.display = 'inline-flex';
                const rawLbl = inlineOpen ? '▴ Riduci' : '▾ Apri';
                btnToggleInline.setAttribute('data-i18n', rawLbl);
                btnToggleInline.textContent = (typeof window.t === 'function') ? window.t(rawLbl) : rawLbl;
                btnToggleInline.style.background = inlineOpen ? '#2c2538' : '#1b3a4b';
                btnToggleInline.style.borderColor = inlineOpen ? '#7b1fa2' : '#0288d1';
                btnToggleInline.style.color = inlineOpen ? '#e1bee7' : '#81d4fa';
            }
        }

        if (!tokViewExplicit) {
            tokView = (currentMode === 'inline') ? 'tabs' : 'full';
        }
        applyTokenView(persist);

        if (persist) {
            try {
                localStorage.setItem(STORAGE_MODE_KEY, currentMode);
                localStorage.setItem(STORAGE_OPEN_KEY, inlineOpen ? '1' : '0');
            } catch (e) {}
        }

        requestAnimationFrame(() => {
            if (typeof engine !== 'undefined' && engine) {
                if (typeof engine.resizeUI === 'function') engine.resizeUI();
                else if (typeof engine.renderAll === 'function') engine.renderAll();
            }
        });
    }

    layoutSelect.addEventListener('change', () => {
        currentMode = (layoutSelect.value === 'inline') ? 'inline' : 'rail';
        // Quando si passa a "Con Testo", parte sempre srotolato così gli strumenti sono subito visibili
        if (currentMode === 'inline') inlineOpen = true;
        applyLayout(true);
    });

    if (tokViewSelect) {
        // Impedisce che il clic sulla tendina attivi il collasso della sezione <h3>Tokens</h3>
        tokViewSelect.addEventListener('click', (e) => e.stopPropagation());
        tokViewSelect.addEventListener('mousedown', (e) => e.stopPropagation());
        tokViewSelect.addEventListener('change', () => {
            tokView = (tokViewSelect.value === 'tabs') ? 'tabs' : 'full';
            tokViewExplicit = true;
            applyTokenView(true);
        });
    }

    if (btnToggleInline) {
        btnToggleInline.addEventListener('click', () => {
            if (currentMode !== 'inline') return;
            inlineOpen = !inlineOpen;
            applyLayout(true);
        });
    }

    if (tokControls) {
        tokControls.querySelectorAll('.tok-tab-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                setTokenTab(btn.dataset.tokTab);
            });
        });
    }

    window.dmToolsLayout = {
        getMode: () => currentMode,
        setMode: (m) => {
            currentMode = (m === 'inline') ? 'inline' : 'rail';
            if (currentMode === 'inline') inlineOpen = true;
            applyLayout(true);
        },
        isInlineOpen: () => inlineOpen,
        setInlineOpen: (open) => {
            inlineOpen = !!open;
            applyLayout(true);
        },
        getTokenView: () => tokView,
        setTokenView: (v) => {
            tokView = (v === 'tabs') ? 'tabs' : 'full';
            tokViewExplicit = true;
            applyTokenView(true);
        },
        getTokenTab: () => activeTokTab,
        setTokenTab
    };

    applyLayout(false);
})();

// =========================================================================
// RIDUZIONE A ICONA SIDEBAR DM -> MINI-STRISCIA ICONE RAPIDE (PROPOSTA C)
// =========================================================================
(function initDmSidebarCollapse() {
    const STORAGE_KEY = 'vtt_dm_sidebar_collapsed';
    const sidebar = document.getElementById('sidebar');
    const strip = document.getElementById('dm-sidebar-strip');
    const btnCollapse = document.getElementById('btn-collapse-sidebar');
    const btnExpand = document.getElementById('btn-expand-sidebar');
    const btnTracker = document.getElementById('btn-strip-tracker');
    const btnPc = document.getElementById('btn-strip-pcsheet');
    const btnStat = document.getElementById('btn-strip-statblock');
    const btnCredits = document.getElementById('btn-strip-credits');
    if (!sidebar || !strip) return;

    let isCollapsed = false;
    try {
        if (localStorage.getItem(STORAGE_KEY) === '1') isCollapsed = true;
    } catch (e) {}

    function applyCollapseState(persist = true) {
        sidebar.style.display = isCollapsed ? 'none' : 'flex';
        strip.style.display = isCollapsed ? 'flex' : 'none';
        if (persist) {
            try { localStorage.setItem(STORAGE_KEY, isCollapsed ? '1' : '0'); } catch (e) {}
        }
        requestAnimationFrame(() => {
            _cachedUiRect = null;
            if (typeof engine !== 'undefined' && engine) {
                if (typeof engine.resizeUI === 'function') engine.resizeUI();
                else if (typeof engine.renderAll === 'function') engine.renderAll();
            }
            try { window.dispatchEvent(new Event('resize')); } catch (e) {}
        });
    }

    if (btnCollapse) btnCollapse.addEventListener('click', () => { isCollapsed = true; applyCollapseState(true); });
    if (btnExpand) btnExpand.addEventListener('click', () => { isCollapsed = false; applyCollapseState(true); });

    if (btnTracker) {
        btnTracker.addEventListener('click', () => {
            document.getElementById('btn-toggle-tracker')?.click();
        });
    }
    if (btnPc) {
        btnPc.addEventListener('click', () => {
            if (typeof engine !== 'undefined' && engine && engine.selectedTokenId) {
                document.getElementById('btn-open-pcsheet')?.click();
            } else {
                isCollapsed = false;
                applyCollapseState(true);
                if (typeof showToast === 'function') {
                    showToast((typeof window.t === 'function') ? window.t('Seleziona un token sulla mappa per aprire la Scheda PG') : 'Seleziona un token sulla mappa per aprire la Scheda PG');
                }
            }
        });
    }
    if (btnStat) {
        btnStat.addEventListener('click', () => {
            document.getElementById('btn-open-statblock')?.click();
        });
    }
    if (btnCredits) {
        btnCredits.addEventListener('click', () => {
            isCollapsed = false;
            applyCollapseState(true);
            const det = document.getElementById('vtt-credits');
            if (det) {
                det.open = true;
                setTimeout(() => det.scrollIntoView({ behavior: 'smooth', block: 'end' }), 30);
            }
        });
    }

    window.dmSidebarCollapse = {
        isCollapsed: () => isCollapsed,
        setCollapsed: (val) => { isCollapsed = !!val; applyCollapseState(true); },
        toggle: () => { isCollapsed = !isCollapsed; applyCollapseState(true); }
    };

    applyCollapseState(false);
})();

// =========================================================================
// CHAT TESTUALE, SUSSURRI PRIVATI (WHISPER) E DESTINATARI HANDOUT (DM)
// =========================================================================
const dmLocalChatPlayers = new Set();
const dmSeenChatIds = new Set();

function getDmConnectedChatTargets() {
    const list = [];
    const seen = new Set();
    for (const pid in (network.connections || {})) {
        const entry = network.connections[pid];
        if (entry && !entry.isSpectator && entry.name && entry.conn && entry.conn.open) {
            const clean = entry.name.trim();
            const low = clean.toLowerCase();
            if (clean && !seen.has(low)) {
                seen.add(low);
                list.push({ id: pid, name: clean, isLocal: false });
            }
        }
    }
    dmLocalChatPlayers.forEach(name => {
        const clean = String(name || '').trim();
        const low = clean.toLowerCase();
        if (clean && !seen.has(low)) {
            seen.add(low);
            list.push({ id: 'local:' + clean, name: clean, isLocal: true });
        }
    });
    return list;
}

function refreshChatAndHandoutTargets() {
    const targets = getDmConnectedChatTargets();
    const tFn = (s) => (typeof window.t === 'function') ? window.t(s) : s;
    ['chat-target-select', 'dm-handout-target'].forEach(selId => {
        const sel = document.getElementById(selId);
        if (!sel) return;
        const prev = sel.value || 'all';
        sel.innerHTML = '';
        const optAll = document.createElement('option');
        optAll.value = 'all';
        optAll.textContent = tFn('👥 Tutti');
        sel.appendChild(optAll);
        targets.forEach(p => {
            const o = document.createElement('option');
            o.value = p.id;
            o.textContent = `🔒 ${p.name}`;
            sel.appendChild(o);
        });
        if (Array.from(sel.options).some(o => o.value === prev)) sel.value = prev;
        else sel.value = 'all';
    });
    const names = targets.map(p => p.name);
    try {
        if (network.mode === 'host') {
            for (const k in network.connections) {
                const c = network.connections[k];
                if (c && c.conn && c.conn.open) c.conn.send({ type: 'CHAT_PEERS', payload: { players: names } });
            }
        }
        if (network.bc) network.bc.postMessage({ type: 'CHAT_PEERS', payload: { players: names } });
    } catch (e) {}
}

function sendPrivateToTarget(targetId, msg) {
    if (!targetId || targetId === 'all') return false;
    if (targetId.startsWith('local:')) {
        if (network.bc) {
            network.bc.postMessage(msg);
            return true;
        }
        return false;
    }
    const entry = network.connections && network.connections[targetId];
    // Verifica obbligatoria: MAI usare network.send(msg, pid) se il peer non e' aperto (farebbe broadcast!)
    if (!entry || !entry.conn || !entry.conn.open) return false;
    entry.conn.send(msg);
    return true;
}

function appendChatMessageToLog(payload) {
    if (!payload || !payload.text) return;
    if (payload.id) {
        if (dmSeenChatIds.has(payload.id)) return;
        dmSeenChatIds.add(payload.id);
        if (dmSeenChatIds.size > 200) dmSeenChatIds.delete(dmSeenChatIds.values().next().value);
    }
    const chatLog = document.getElementById('chat-log');
    if (!chatLog) return;
    const li = document.createElement('li');
    const isW = !!payload.isWhisper;
    li.style.background = isW ? 'rgba(147, 51, 234, 0.22)' : 'rgba(56, 189, 248, 0.12)';
    li.style.padding = '6px 8px';
    li.style.borderRadius = '4px';
    li.style.borderLeft = isW ? '3px solid #c084fc' : '3px solid #38bdf8';
    li.style.marginBottom = '4px';
    li.style.fontSize = '12.5px';
    li.style.lineHeight = '1.35';
    li.style.wordBreak = 'break-word';
    const sender = escapeHTML(payload.sender || 'Master');
    const txt = escapeHTML(payload.text);
    const tSuss = (typeof window.t === 'function') ? window.t('Sussurro') : 'Sussurro';
    const header = isW
        ? `<strong style="color:#d8b4fe;">🔒 ${escapeHTML(tSuss)} (${sender} → ${escapeHTML(payload.targetName || 'Master')}):</strong>`
        : `<strong style="color:#38bdf8;">${sender}:</strong>`;
    li.innerHTML = `${header} <span style="color:#f1f5f9;">${txt}</span>`;
    chatLog.appendChild(li);
    chatLog.scrollTop = chatLog.scrollHeight;
}

function handleIncomingChatOnDm(data, peerId) {
    const p = data && data.payload;
    if (!p || typeof p.text !== 'string') return;
    const cleanText = p.text.trim().slice(0, 500);
    if (!cleanText) return;
    if (p.id && dmSeenChatIds.has(p.id)) return;

    const realSender = (peerId && peerId !== 'local' && network.connections[peerId] && network.connections[peerId].name)
        ? network.connections[peerId].name.trim()
        : String(p.sender || 'Giocatore').trim().slice(0, 60);
    const outPayload = {
        id: p.id || ('chat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
        sender: realSender,
        senderPeerId: peerId || p.senderPeerId || null,
        text: cleanText,
        isWhisper: !!p.isWhisper,
        targetType: p.targetType || 'all',
        targetName: p.targetName || ''
    };

    appendChatMessageToLog(outPayload);
    const cp = document.getElementById('chat-panel');
    if (cp && (outPayload.isWhisper || cp.style.display === 'none')) {
        if (outPayload.isWhisper) {
            cp.style.display = 'flex';
            if (typeof showToast === 'function') showToast(`🔒 ${realSender}: ${cleanText.slice(0, 60)}`);
        }
    }

    if (!outPayload.isWhisper || outPayload.targetType === 'all') {
        if (network.mode === 'host') {
            for (const k in network.connections) {
                if (k !== peerId && network.connections[k]?.conn?.open) {
                    network.connections[k].conn.send({ type: 'CHAT_MSG', payload: outPayload });
                }
            }
        }
        if (network.bc && peerId !== 'local') {
            network.bc.postMessage({ type: 'CHAT_MSG', payload: outPayload });
        }
    } else if (outPayload.targetType === 'player' && outPayload.targetName) {
        const wanted = outPayload.targetName.trim().toLowerCase();
        const match = getDmConnectedChatTargets().find(t => t.name.toLowerCase() === wanted);
        if (match) {
            sendPrivateToTarget(match.id, { type: 'CHAT_MSG', payload: outPayload });
        }
    }
    // Se targetType === 'dm': resta SOLO sul Master, mai inoltrato ad altri peer!
}

function sendDmChatMessage() {
    const inp = document.getElementById('chat-text-input');
    const sel = document.getElementById('chat-target-select');
    if (!inp) return;
    const text = inp.value.trim().slice(0, 500);
    if (!text) return;
    const targetId = sel ? sel.value : 'all';
    const isWhisper = targetId !== 'all';
    let targetName = '';
    if (isWhisper) {
        const found = getDmConnectedChatTargets().find(t => t.id === targetId);
        if (!found) {
            const msg = typeof window.t === 'function' ? window.t('⚠️ Destinatario non connesso.') : '⚠️ Destinatario non connesso.';
            if (typeof showToast === 'function') showToast(msg);
            refreshChatAndHandoutTargets();
            return;
        }
        targetName = found.name;
    }
    const payload = {
        id: 'chat_dm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        sender: 'Master',
        senderPeerId: 'dm',
        text,
        isWhisper,
        targetType: isWhisper ? 'player' : 'all',
        targetName
    };
    if (isWhisper) {
        if (!sendPrivateToTarget(targetId, { type: 'CHAT_MSG', payload })) {
            const msg = typeof window.t === 'function' ? window.t('⚠️ Destinatario non connesso.') : '⚠️ Destinatario non connesso.';
            if (typeof showToast === 'function') showToast(msg);
            refreshChatAndHandoutTargets();
            return;
        }
    } else {
        if (network.mode === 'host') {
            for (const k in network.connections) {
                if (network.connections[k]?.conn?.open) network.connections[k].conn.send({ type: 'CHAT_MSG', payload });
            }
        }
        if (network.bc) network.bc.postMessage({ type: 'CHAT_MSG', payload });
    }
    appendChatMessageToLog(payload);
    inp.value = '';
}

document.getElementById('btn-send-chat')?.addEventListener('click', sendDmChatMessage);
document.getElementById('chat-text-input')?.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
        e.preventDefault();
        sendDmChatMessage();
    }
});
window.refreshChatAndHandoutTargets = refreshChatAndHandoutTargets;


// --- CONTROLLI QUOTA / VOLO E DIREZIONE (FACING) LATO DM (Scaletta Fascia 1 #3) ---
(function initDmTokenMarksControls() {
    const elevInput = document.getElementById('token-elevation');
    const elevUnitSel = document.getElementById('token-elev-unit');
    const btnElevMinus = document.getElementById('btn-token-elev-minus');
    const btnElevPlus = document.getElementById('btn-token-elev-plus');
    const btnElevClear = document.getElementById('btn-token-elev-clear');
    const facingSel = document.getElementById('token-facing');
    const btnFacingLeft = document.getElementById('btn-token-facing-left');
    const btnFacingRight = document.getElementById('btn-token-facing-right');
    const btnFacingClear = document.getElementById('btn-token-facing-clear');

    function applyDmMarks(patch) {
        const targets = getSelectedTargetTokens();
        if (!targets || targets.length === 0) return;
        targets.forEach(t => {
            if (window.vttTokenMarks && typeof window.vttTokenMarks.applyMarksToToken === 'function') {
                window.vttTokenMarks.applyMarksToToken(t, patch);
            } else {
                if (patch.elevation !== undefined) {
                    const v = parseFloat(patch.elevation);
                    if (Number.isFinite(v) && v !== 0) {
                        t.elevation = Math.round(v * 10) / 10;
                        if (patch.elevUnit === 'm') t.elevUnit = 'm'; else delete t.elevUnit;
                    } else { delete t.elevation; delete t.elevUnit; }
                }
                if (patch.facing !== undefined) {
                    if (patch.facing) t.facing = patch.facing; else delete t.facing;
                }
            }
        });
        if (currentMapBase64) markMapDirty(true);
        engine.renderTokensLayer();
        syncState(true, false);
    }

    function readElevStep() {
        return (elevUnitSel && elevUnitSel.value === 'm') ? 1.5 : 5;
    }

    function setElevFromStep(deltaDir) {
        if (!elevInput) return;
        const unit = elevUnitSel ? elevUnitSel.value : 'ft';
        const step = readElevStep();
        const cur = parseFloat(elevInput.value);
        const base = Number.isFinite(cur) ? cur : 0;
        const next = Math.round((base + deltaDir * step) * 10) / 10;
        elevInput.value = next === 0 ? '' : String(next);
        applyDmMarks({ elevation: next, elevUnit: unit });
    }

    if (elevInput) {
        const onElevEdit = () => {
            const unit = elevUnitSel ? elevUnitSel.value : 'ft';
            applyDmMarks({ elevation: elevInput.value, elevUnit: unit });
        };
        elevInput.addEventListener('input', onElevEdit);
        elevInput.addEventListener('change', onElevEdit);
    }
    if (elevUnitSel) {
        elevUnitSel.addEventListener('change', () => {
            const u = elevUnitSel.value === 'm' ? 'm' : 'ft';
            if (elevInput) elevInput.step = u === 'm' ? '1.5' : '5';
            applyDmMarks({ elevation: elevInput ? elevInput.value : 0, elevUnit: u });
        });
    }
    if (btnElevMinus) btnElevMinus.addEventListener('click', () => setElevFromStep(-1));
    if (btnElevPlus) btnElevPlus.addEventListener('click', () => setElevFromStep(1));
    if (btnElevClear) {
        btnElevClear.addEventListener('click', () => {
            if (elevInput) elevInput.value = '';
            applyDmMarks({ elevation: 0, elevUnit: elevUnitSel ? elevUnitSel.value : 'ft' });
        });
    }

    if (facingSel) {
        facingSel.addEventListener('change', () => {
            applyDmMarks({ facing: facingSel.value });
        });
    }
    function rotateDmFacing(delta) {
        const cur = facingSel ? facingSel.value : '';
        const next = (window.vttTokenMarks && typeof window.vttTokenMarks.stepFacing === 'function')
            ? window.vttTokenMarks.stepFacing(cur, delta)
            : 'N';
        if (facingSel) facingSel.value = next;
        applyDmMarks({ facing: next });
    }
    if (btnFacingLeft) btnFacingLeft.addEventListener('click', () => rotateDmFacing(-1));
    if (btnFacingRight) btnFacingRight.addEventListener('click', () => rotateDmFacing(1));
    if (btnFacingClear) {
        btnFacingClear.addEventListener('click', () => {
            if (facingSel) facingSel.value = '';
            applyDmMarks({ facing: '' });
        });
    }
})();

// Callback di annullamento drag con Esc (ripristina stato DM e invia posizione originale ai client)
(function bindDmDragRulerCancel() {
    const setup = () => {
        if (!window.vttDragRuler || typeof window.vttDragRuler.setCancelHandler !== 'function') return;
        window.vttDragRuler.setCancelHandler((ds) => {
            if (pingTimeout) { clearTimeout(pingTimeout); pingTimeout = null; }
            isDragging = false;
            document.body.classList.remove('vtt-dragging');
            if (typeof clearSecretAreaDragHover === 'function') clearSecretAreaDragHover();
            if (activeStroke) {
                activeStroke._hasMovedDuringDrag = false;
                activeStroke._freeMoveShift = false;
                activeStroke._groupDragOffsets = null;
            }
            activeStroke = null;
            activeStrokeType = null;
            if (ds && ds.moved && ds.token) {
                if (ds.groupOrig && ds.groupOrig.length > 0) {
                    const batch = [];
                    if (ds.token.visible !== false) batch.push({ id: ds.token.id, x: ds.token.x, y: ds.token.y });
                    ds.groupOrig.forEach(it => {
                        if (it && it.token && it.token.visible !== false) batch.push({ id: it.token.id, x: it.token.x, y: it.token.y });
                    });
                    if (batch.length > 0) network.send({ type: 'REMOTE_TOKENS_MOVE_BATCH', final: true, payload: batch });
                } else if (ds.token.visible !== false) {
                    network.send({ type: 'REMOTE_TOKEN_MOVE', final: true, payload: { id: ds.token.id, x: ds.token.x, y: ds.token.y } });
                }
            }
        });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
    else setTimeout(setup, 0);
})();

// Bridge unificato Area Segreta per moduli esterni (es. js/scene_mode.js)
// Condivide 100% gli stessi dati tra VTT e Modalità Scena: Mappa, Gruppi d'Incontro e Campagna.
window._vttSecretAreaApi = {
    getTokens: () => {
        const encounters = [];
        if (window.vttEncounterGroups && typeof window.vttEncounterGroups.getGroups === 'function') {
            const liveIds = new Set((engine && Array.isArray(engine.tokens)) ? engine.tokens.map(t => t && t.id) : []);
            window.vttEncounterGroups.getGroups().forEach(g => {
                if (!g || !Array.isArray(g.members)) return;
                g.members.forEach(m => {
                    if (m && m.tokenData && !liveIds.has(m.id)) {
                        encounters.push({
                            groupId: g.id,
                            groupName: g.name || 'Incontro',
                            groupColor: g.color || '#ab47bc',
                            memberId: m.id,
                            deployVisible: m.deployVisible !== false,
                            tok: m.tokenData
                        });
                    }
                });
            });
        }
        return { map: mapSecretTokens, campaign: campaignSecretTokens, encounters };
    },
    deploy: (scope, id, groupId, makeVisible) => {
        if (scope === 'encounter' && groupId && window.vttEncounterGroups && typeof window.vttEncounterGroups.deployMember === 'function') {
            return window.vttEncounterGroups.deployMember(groupId, id, null, null, (typeof makeVisible === 'boolean') ? makeVisible : undefined);
        }
        return deploySecretTokenToMap(scope, id);
    },
    deployGroup: (groupId) => {
        if (groupId && window.vttEncounterGroups && typeof window.vttEncounterGroups.deployGroup === 'function') {
            return window.vttEncounterGroups.deployGroup(groupId);
        }
        return [];
    },
    stash: (tok) => {
        const list = Array.isArray(tok) ? tok : [tok];
        const remaining = [];
        let handled = 0;
        if (window.vttEncounterGroups && typeof window.vttEncounterGroups.getGroups === 'function') {
            const groups = window.vttEncounterGroups.getGroups();
            list.forEach(t => {
                if (!t || !t.id) return;
                const ownerGrp = groups.find(g => g && Array.isArray(g.members) && g.members.some(m => m && m.id === t.id));
                if (ownerGrp && window.vttEncounterGroups.hideMember(ownerGrp.id, t.id)) {
                    handled++;
                } else {
                    remaining.push(t);
                }
            });
        } else {
            remaining.push(...list);
        }
        if (remaining.length > 0) {
            // Salva sempre in "Questa Mappa" (non dipende dal tab aperto per caso nella finestra VTT!)
            handled += stashTokensToSecretArea(remaining, 'map');
        }
        return handled;
    }
};
