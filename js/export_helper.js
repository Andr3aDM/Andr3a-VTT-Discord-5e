// js/export_helper.js — Modale Backup & Esportazione JSON compatibile con iframe Discord (Opzione C)
// Gestisce:
//  - Esporta Campagna: scelta tra Backup Completo (mappe + token + nebbia + schede) e Solo Dati Leggeri (senza immagini mappe)
//  - Esporta Tutti i PG (Party): copia singolo PG, copia intero Party in 1 JSON, o salva file .json
//  - Esporta Singolo PG / Diagnostica: copia JSON negli appunti in 1 clic + salva file .json
//  - Incolla Backup Campagna: ripristina una campagna incollando direttamente il JSON dagli appunti
// Zero dialoghi nativi, 0% CPU a riposo, 0 byte in STATE_SYNC.
(function () {
    'use strict';

    const OVERLAY_ID = 'vtt-export-modal-overlay';
    let styleInjected = false;

    function tr(key) {
        return (typeof window.t === 'function') ? window.t(key) : key;
    }

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        }[ch]));
    }

    function formatBytes(byteLen) {
        if (!Number.isFinite(byteLen) || byteLen < 0) return '0 B';
        if (byteLen < 1024) return `${byteLen} B`;
        if (byteLen < 1024 * 1024) return `${(byteLen / 1024).toFixed(1)} KB`;
        return `${(byteLen / (1024 * 1024)).toFixed(2)} MB`;
    }

    function utf8ByteLength(str) {
        try {
            if (typeof Blob !== 'undefined') return new Blob([str]).size;
        } catch (_) {}
        return String(str || '').length;
    }

    function notifyOk(msg) {
        if (typeof window.vttNotify === 'function') window.vttNotify(msg);
        else if (typeof window.showToast === 'function') window.showToast(msg);
    }

    function notifyWarn(msg) {
        if (typeof window.vttWarn === 'function') window.vttWarn(msg);
        else if (typeof window.showToast === 'function') window.showToast(msg);
    }

    async function copyTextRobust(text) {
        const str = String(text || '');
        // 1) Clipboard API moderna (veloce anche su JSON multi-MB, senza bloccare il DOM)
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            try {
                await navigator.clipboard.writeText(str);
                return true;
            } catch (_) {
                // fallback sotto
            }
        }
        // 2) Fallback execCommand('copy') compatibile con iframe sandbox
        try {
            const ta = document.createElement('textarea');
            ta.value = str;
            ta.setAttribute('readonly', '');
            ta.style.cssText = 'position:fixed; top:-9999px; left:-9999px; opacity:0; pointer-events:none;';
            document.body.appendChild(ta);
            ta.focus();
            ta.select();
            ta.setSelectionRange(0, str.length);
            const ok = document.execCommand('copy');
            document.body.removeChild(ta);
            if (ok) return true;
        } catch (_) {}
        return false;
    }

    async function saveFileRobust(filename, text) {
        const str = String(text || '');
        // 1) File System Access API se disponibile e non bloccata dall'iframe
        if (typeof window.showSaveFilePicker === 'function') {
            try {
                const handle = await window.showSaveFilePicker({
                    suggestedName: filename,
                    types: [{ description: 'JSON', accept: { 'application/json': ['.json'] } }]
                });
                const writable = await handle.createWritable();
                await writable.write(str);
                await writable.close();
                return 'picker';
            } catch (err) {
                if (err && err.name === 'AbortError') return 'cancelled';
                // Altrimenti (es. SecurityError in iframe Discord) ricade sul blob download
            }
        }
        // 2) Blob + <a download> (funziona su browser normali / fuori da sandbox restrittive)
        try {
            const blob = new Blob([str], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 4000);
            return 'anchor';
        } catch (_) {
            return 'failed';
        }
    }

    function buildLiteCampaignData(fullData) {
        const campSrc = (fullData && fullData.campaign) ? fullData.campaign : {};
        const campCopy = JSON.parse(JSON.stringify(campSrc));
        // Mantiene tutti i dati leggeri: party, schede PG, mostri, note, cartelle, orologi, gruppi d'incontro
        // Rimuove solo le immagini mappe pesanti (maps: []) così il backup resta leggero (~20-80 KB)
        return {
            format: 'VTT_CAMPAIGN_LITE_BACKUP',
            version: 1,
            lite: true,
            exportedAt: new Date().toISOString(),
            campaign: campCopy,
            maps: []
        };
    }

    function ensureStyles() {
        if (styleInjected) return;
        styleInjected = true;
        const st = document.createElement('style');
        st.id = 'vtt-export-helper-styles';
        st.textContent = `
            #${OVERLAY_ID} {
                position: fixed;
                inset: 0;
                z-index: 12000;
                background: rgba(8, 10, 16, 0.78);
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 16px;
                box-sizing: border-box;
                font-family: 'Segoe UI', system-ui, sans-serif;
            }
            .vtt-exp-card {
                width: 100%;
                max-width: 500px;
                max-height: 90vh;
                overflow-y: auto;
                background: #1b202d;
                color: #eef2ff;
                border: 2px solid #5865f2;
                border-radius: 10px;
                padding: 15px 16px;
                box-shadow: 0 16px 42px rgba(0,0,0,0.75);
                display: flex;
                flex-direction: column;
                gap: 11px;
                box-sizing: border-box;
            }
            .vtt-exp-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                border-bottom: 1px solid #334155;
                padding-bottom: 8px;
            }
            .vtt-exp-head strong {
                font-size: 14.5px;
                color: #c7d2fe;
            }
            .vtt-exp-close {
                background: transparent;
                border: none;
                color: #94a3b8;
                font-size: 16px;
                cursor: pointer;
                padding: 2px 6px;
                line-height: 1;
            }
            .vtt-exp-close:hover { color: #fff; }
            .vtt-exp-meta {
                background: #121622;
                border: 1px solid #2e3850;
                border-radius: 7px;
                padding: 9px 11px;
                font-size: 12px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
            }
            .vtt-exp-fname {
                color: #fde68a;
                font-weight: 700;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                min-width: 0;
            }
            .vtt-exp-fsize {
                color: #7dd3fc;
                font-family: monospace;
                font-size: 11.5px;
                white-space: nowrap;
                flex-shrink: 0;
            }
            .vtt-exp-hint {
                font-size: 11.5px;
                color: #cbd5e1;
                line-height: 1.45;
                background: rgba(88, 101, 242, 0.12);
                border-left: 3px solid #5865f2;
                padding: 8px 10px;
                border-radius: 4px;
            }
            .vtt-exp-radios {
                display: grid;
                grid-template-columns: 1fr 1fr;
                gap: 8px;
            }
            .vtt-exp-radio {
                background: #121622;
                border: 2px solid #2e3850;
                border-radius: 8px;
                padding: 9px;
                cursor: pointer;
                font-size: 11px;
                color: #94a3b8;
                text-align: left;
                transition: border-color 0.12s, background 0.12s;
            }
            .vtt-exp-radio.active {
                border-color: #38bdf8;
                background: rgba(56, 189, 248, 0.12);
                color: #e2e8f0;
            }
            .vtt-exp-radio b {
                display: block;
                color: #fff;
                font-size: 12px;
                margin-bottom: 3px;
            }
            .vtt-exp-row {
                display: flex;
                gap: 7px;
                flex-wrap: wrap;
            }
            .vtt-exp-btn {
                border: none;
                border-radius: 6px;
                padding: 8px 11px;
                font-size: 12px;
                font-weight: 700;
                cursor: pointer;
                color: #fff;
                transition: filter 0.12s;
            }
            .vtt-exp-btn:hover { filter: brightness(1.1); }
            .vtt-exp-btn.primary { background: #5865f2; flex: 1.4; }
            .vtt-exp-btn.secondary { background: #0277bd; flex: 1; }
            .vtt-exp-btn.success { background: #2e7d32; flex: 1; }
            .vtt-exp-btn.dark { background: #334155; }
            .vtt-exp-pg-list {
                display: flex;
                flex-direction: column;
                gap: 5px;
                max-height: 190px;
                overflow-y: auto;
            }
            .vtt-exp-pg-item {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                background: #121622;
                border: 1px solid #2c354c;
                border-radius: 6px;
                padding: 6px 9px;
                font-size: 12px;
            }
            .vtt-exp-textarea {
                width: 100%;
                min-height: 110px;
                background: #0b0e16;
                color: #a5d6a7;
                border: 1px solid #334155;
                border-radius: 6px;
                padding: 8px;
                font-family: monospace;
                font-size: 11px;
                resize: vertical;
                box-sizing: border-box;
            }
        `;
        document.head.appendChild(st);
    }

    function closeModal() {
        const prev = document.getElementById(OVERLAY_ID);
        if (prev) prev.remove();
        document.removeEventListener('keydown', onEscClose, true);
    }

    function onEscClose(e) {
        if (e.key === 'Escape') {
            e.stopPropagation();
            closeModal();
        }
    }

    function mountModal(innerHtml) {
        ensureStyles();
        closeModal();
        const ov = document.createElement('div');
        ov.id = OVERLAY_ID;
        ov.innerHTML = `<div class="vtt-exp-card" role="dialog" aria-modal="true">${innerHtml}</div>`;
        ov.addEventListener('click', (e) => {
            if (e.target === ov) closeModal();
        });
        document.body.appendChild(ov);
        document.addEventListener('keydown', onEscClose, true);
        const closeBtn = ov.querySelector('.vtt-exp-close');
        if (closeBtn) closeBtn.addEventListener('click', closeModal);
        return ov;
    }

    // 1. Esporta Campagna (Opzione C: Completo vs Solo Dati Leggeri)
    function openCampaignExport(fullData) {
        if (!fullData || !fullData.campaign) {
            notifyWarn(tr('Nessuna campagna valida da esportare.'));
            return;
        }
        const safeCamp = String(fullData.campaign.name || 'Campagna').replace(/[^a-zA-Z0-9_\-]+/g, '_');
        const fullJson = JSON.stringify(fullData);
        const liteData = buildLiteCampaignData(fullData);
        const liteJson = JSON.stringify(liteData);
        const fullBytes = utf8ByteLength(fullJson);
        const liteBytes = utf8ByteLength(liteJson);
        const mapsCount = Array.isArray(fullData.maps) ? fullData.maps.length : 0;

        let mode = 'full';

        const ov = mountModal(`
            <div class="vtt-exp-head">
                <strong>💾 ${esc(tr('Esporta Campagna (JSON)'))}</strong>
                <button type="button" class="vtt-exp-close" title="${esc(tr('Chiudi'))}">✕</button>
            </div>
            <div class="vtt-exp-radios">
                <button type="button" class="vtt-exp-radio active" data-mode="full">
                    <b>📦 ${esc(tr('Backup Completo'))}</b>
                    <span>${esc(tr('Mappe'))} (${mapsCount}), ${esc(tr('token, nebbia, schede PG, mostri e note'))} · <strong style="color:#7dd3fc;">${formatBytes(fullBytes)}</strong></span>
                </button>
                <button type="button" class="vtt-exp-radio" data-mode="lite">
                    <b>⚡ ${esc(tr('Solo Dati Leggeri'))}</b>
                    <span>${esc(tr('Party, schede PG, mostri, orologi e note (senza immagini mappe)'))} · <strong style="color:#4ade80;">${formatBytes(liteBytes)}</strong></span>
                </button>
            </div>
            <div class="vtt-exp-meta">
                <span class="vtt-exp-fname" id="vtt-exp-fname">📄 VTT_Campagna_${esc(safeCamp)}.json</span>
                <span class="vtt-exp-fsize" id="vtt-exp-fsize">${formatBytes(fullBytes)}</span>
            </div>
            <div class="vtt-exp-hint">
                ${esc(tr("Dentro l'app Discord il download automatico può essere bloccato dall'iframe."))}<br>
                1) ${esc(tr('Premi'))} <b>📋 ${esc(tr('Copia JSON negli Appunti'))}</b>.<br>
                2) ${esc(tr('Incolla in Blocco Note e salva come'))} <code>.json</code> — ${esc(tr('oppure ripristina subito con'))} <b>📋 ${esc(tr('Incolla Backup'))}</b>!
            </div>
            <div class="vtt-exp-row">
                <button type="button" class="vtt-exp-btn primary" id="vtt-exp-copy">📋 ${esc(tr('Copia JSON negli Appunti'))}</button>
                <button type="button" class="vtt-exp-btn secondary" id="vtt-exp-save">💾 ${esc(tr('Salva file .json'))}</button>
            </div>
        `);

        const getActive = () => mode === 'lite'
            ? { name: `VTT_Campagna_${safeCamp}_Leggero.json`, text: liteJson, bytes: liteBytes }
            : { name: `VTT_Campagna_${safeCamp}.json`, text: fullJson, bytes: fullBytes };

        const syncMeta = () => {
            const cur = getActive();
            const fn = ov.querySelector('#vtt-exp-fname');
            const fs = ov.querySelector('#vtt-exp-fsize');
            if (fn) fn.textContent = '📄 ' + cur.name;
            if (fs) fs.textContent = formatBytes(cur.bytes);
            ov.querySelectorAll('.vtt-exp-radio').forEach(b => {
                b.classList.toggle('active', b.getAttribute('data-mode') === mode);
            });
        };

        ov.querySelectorAll('.vtt-exp-radio').forEach(b => {
            b.addEventListener('click', () => {
                mode = b.getAttribute('data-mode') || 'full';
                syncMeta();
            });
        });

        ov.querySelector('#vtt-exp-copy').addEventListener('click', async () => {
            const cur = getActive();
            const ok = await copyTextRobust(cur.text);
            if (ok) {
                notifyOk(`✅ ${cur.name} (${formatBytes(cur.bytes)}) ${tr('copiato negli appunti!')}`);
            } else {
                notifyWarn(tr('Impossibile accedere agli appunti: prova "Salva file .json".'));
            }
        });

        ov.querySelector('#vtt-exp-save').addEventListener('click', async () => {
            const cur = getActive();
            const res = await saveFileRobust(cur.name, cur.text);
            if (res === 'picker') {
                notifyOk(`💾 ${cur.name} ${tr('salvato!')}`);
            } else if (res === 'anchor') {
                notifyOk(`💾 ${tr('Download avviato (se Discord lo blocca, usa "Copia JSON negli Appunti")')}`);
            } else if (res === 'failed') {
                notifyWarn(tr('Download bloccato dal browser: usa "Copia JSON negli Appunti".'));
            }
        });
    }

    // 2. Esporta Singolo File JSON (Singolo PG o Diagnostica)
    function openSingleExport(opts) {
        const title = (opts && opts.title) || tr('Esporta Backup (JSON)');
        const filename = (opts && opts.filename) || 'backup.json';
        const text = typeof opts.text === 'string'
            ? opts.text
            : JSON.stringify(opts.data, null, opts.indent != null ? opts.indent : 2);
        const bytes = utf8ByteLength(text);

        const ov = mountModal(`
            <div class="vtt-exp-head">
                <strong>💾 ${esc(title)}</strong>
                <button type="button" class="vtt-exp-close" title="${esc(tr('Chiudi'))}">✕</button>
            </div>
            <div class="vtt-exp-meta">
                <span class="vtt-exp-fname">📄 ${esc(filename)}</span>
                <span class="vtt-exp-fsize">${formatBytes(bytes)}</span>
            </div>
            <div class="vtt-exp-hint">
                ${esc(tr('Copia il JSON negli appunti con un clic per salvarlo in un file'))} <code>.json</code> ${esc(tr('o incollarlo subito con Ctrl+V nella finestra Scheda PG.'))}
            </div>
            <div class="vtt-exp-row">
                <button type="button" class="vtt-exp-btn primary" id="vtt-exp-copy">📋 ${esc(tr('Copia JSON negli Appunti'))}</button>
                <button type="button" class="vtt-exp-btn secondary" id="vtt-exp-save">💾 ${esc(tr('Salva file .json'))}</button>
            </div>
        `);

        ov.querySelector('#vtt-exp-copy').addEventListener('click', async () => {
            const ok = await copyTextRobust(text);
            if (ok) notifyOk(`✅ ${filename} ${tr('copiato negli appunti!')}`);
            else notifyWarn(tr('Impossibile accedere agli appunti: prova "Salva file .json".'));
        });

        ov.querySelector('#vtt-exp-save').addEventListener('click', async () => {
            const res = await saveFileRobust(filename, text);
            if (res === 'picker') notifyOk(`💾 ${filename} ${tr('salvato!')}`);
            else if (res === 'anchor') notifyOk(`💾 ${tr('Download avviato (se Discord lo blocca, usa "Copia JSON negli Appunti")')}`);
            else if (res === 'failed') notifyWarn(tr('Download bloccato dal browser: usa "Copia JSON negli Appunti".'));
        });
    }

    // 3. Esporta Tutti i PG (Party): lista singoli + 1 JSON intero party
    function openPartyExport(items) {
        const list = Array.isArray(items) ? items : [];
        if (list.length === 0) {
            notifyWarn(tr('Nessun Personaggio Giocatore (PG) trovato nella campagna da esportare!'));
            return;
        }
        const prepared = list.map((it, idx) => {
            const text = JSON.stringify(it.data, null, 2);
            return {
                idx,
                name: it.name || ('PG ' + (idx + 1)),
                filename: it.filename || (`PG_${idx + 1}.json`),
                data: it.data,
                text,
                bytes: utf8ByteLength(text)
            };
        });
        const bundleObj = {
            format: 'TABLETOP_PARTY_BACKUP',
            version: 1,
            exportedAt: new Date().toISOString(),
            characters: prepared.map(p => p.data)
        };
        const bundleText = JSON.stringify(bundleObj, null, 2);
        const bundleBytes = utf8ByteLength(bundleText);
        const bundleFilename = `VTT_Party_${prepared.length}_PG.json`;

        const rowsHtml = prepared.map(p => `
            <div class="vtt-exp-pg-item">
                <span style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                    🛡️ <b>${esc(p.name)}</b> <small style="color:#94a3b8;">· ${formatBytes(p.bytes)}</small>
                </span>
                <button type="button" class="vtt-exp-btn primary vtt-exp-copy-one" data-idx="${p.idx}" style="flex:0; padding:4px 9px; font-size:11px;">📋 ${esc(tr('Copia'))}</button>
            </div>
        `).join('');

        const ov = mountModal(`
            <div class="vtt-exp-head">
                <strong>📦 ${esc(tr('Esporta Personaggi del Party'))} (${prepared.length})</strong>
                <button type="button" class="vtt-exp-close" title="${esc(tr('Chiudi'))}">✕</button>
            </div>
            <div class="vtt-exp-hint">
                ${esc(tr('In Discord il download multiplo è bloccato: puoi copiare ogni singolo PG oppure copiare/salvare tutto il party in un unico file JSON (re-importabile con "Importa PG").'))}
            </div>
            <div class="vtt-exp-pg-list">${rowsHtml}</div>
            <div class="vtt-exp-row">
                <button type="button" class="vtt-exp-btn success" id="vtt-exp-copy-all">📋 ${esc(tr('Copia Tutto il Party'))} (${formatBytes(bundleBytes)})</button>
                <button type="button" class="vtt-exp-btn secondary" id="vtt-exp-save-all" style="flex:0.8;">💾 ${esc(tr('Salva .json'))}</button>
            </div>
        `);

        ov.querySelectorAll('.vtt-exp-copy-one').forEach(btn => {
            btn.addEventListener('click', async () => {
                const p = prepared[Number(btn.getAttribute('data-idx'))];
                if (!p) return;
                const ok = await copyTextRobust(p.text);
                if (ok) notifyOk(`✅ ${p.name} ${tr('copiato negli appunti!')}`);
                else notifyWarn(tr('Impossibile accedere agli appunti.'));
            });
        });

        ov.querySelector('#vtt-exp-copy-all').addEventListener('click', async () => {
            const ok = await copyTextRobust(bundleText);
            if (ok) notifyOk(`✅ ${bundleFilename} (${prepared.length} PG) ${tr('copiato negli appunti!')}`);
            else notifyWarn(tr('Impossibile accedere agli appunti: prova "Salva .json".'));
        });

        ov.querySelector('#vtt-exp-save-all').addEventListener('click', async () => {
            const res = await saveFileRobust(bundleFilename, bundleText);
            if (res === 'picker') notifyOk(`💾 ${bundleFilename} ${tr('salvato!')}`);
            else if (res === 'anchor') notifyOk(`💾 ${tr('Download avviato (se Discord lo blocca, usa "Copia Tutto il Party")')}`);
            else if (res === 'failed') notifyWarn(tr('Download bloccato dal browser: usa "Copia Tutto il Party".'));
        });
    }

    // 4. Ripristina Campagna incollando JSON dagli Appunti
    function openCampaignPasteImport(onImportData) {
        const ov = mountModal(`
            <div class="vtt-exp-head">
                <strong>📋 ${esc(tr('Ripristina Campagna da Appunti (JSON)'))}</strong>
                <button type="button" class="vtt-exp-close" title="${esc(tr('Chiudi'))}">✕</button>
            </div>
            <div class="vtt-exp-hint">
                ${esc(tr('Incolla qui il JSON di una campagna esportata in precedenza (Completo o Solo Dati Leggeri) e premi'))} <b>📥 ${esc(tr('Importa Campagna'))}</b>.
            </div>
            <textarea class="vtt-exp-textarea" id="vtt-exp-paste-input" placeholder="${esc(tr('Clicca qui e premi Ctrl+V per incollare il backup JSON della campagna...'))}"></textarea>
            <div class="vtt-exp-row">
                <button type="button" class="vtt-exp-btn success" id="vtt-exp-do-import">📥 ${esc(tr('Importa Campagna'))}</button>
                <button type="button" class="vtt-exp-btn dark" id="vtt-exp-cancel">${esc(tr('Annulla'))}</button>
            </div>
        `);

        const ta = ov.querySelector('#vtt-exp-paste-input');
        if (ta) setTimeout(() => ta.focus(), 40);
        ov.querySelector('#vtt-exp-cancel').addEventListener('click', closeModal);

        ov.querySelector('#vtt-exp-do-import').addEventListener('click', async () => {
            const raw = (ta ? ta.value : '').trim();
            if (!raw) {
                notifyWarn(tr('Incolla prima il testo JSON della campagna!'));
                if (ta) ta.focus();
                return;
            }
            try {
                const parsed = JSON.parse(raw);
                if (!parsed || !parsed.campaign || !Array.isArray(parsed.maps)) {
                    throw new Error(tr('Formato campagna non riconosciuto.'));
                }
                if (typeof onImportData === 'function') {
                    await onImportData(parsed);
                }
                closeModal();
            } catch (err) {
                notifyWarn(tr('JSON non valido: ') + (err && err.message ? err.message : String(err)));
            }
        });
    }

    window.vttExport = {
        openCampaignExport,
        openSingleExport,
        openPartyExport,
        openCampaignPasteImport,
        buildLiteCampaignData,
        copyTextRobust,
        saveFileRobust,
        closeModal
    };
})();
