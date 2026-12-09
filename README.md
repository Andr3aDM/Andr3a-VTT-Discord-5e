# 🎲 Andr3a VTT 5e — Discord Activity

**[Italiano](#italiano) · [English](#english)**

---

<a id="italiano"></a>
## 🇮🇹 Italiano

**Andr3a VTT 5e** è un tavolo virtuale (Virtual Tabletop) leggero, immediato e senza dipendenze esterne progettato esclusivamente come **Discord Activity** per sessioni di **5ª Edizione compatibile SRD 5.2.1 (CC-BY-4.0)**, pensato anche per server pubblici con molti tavoli vocali contemporanei.

### Funzionalità principali
- **🟣 Lobby Discord nativa (`discord.html`):**
  - Autenticazione con solo scope minimo `identify` (nome, avatar e canale vocale attivo).
  - **🔒 Protezione Master (Master Lock + Grace Period 90s):** il primo Master che avvia la stanza lega il ruolo Host al proprio `userId` Discord; gli altri partecipanti non possono rubare la regia, mentre il Master titolare può rientrare subito in caso di ricarica pagina o breve caduta di linea (rilascio immediato con *Chiudi Stanza*).
  - **👁️ Ruolo Spettatore in sola lettura:** ingresso immediato senza tendina PG e senza barra strumenti, con filtro scritture lato server (impossibile spostare/modificare token, nessun sussurro o scheda privata altrui, contatori separati Giocatori/Spettatori).
  - **🚫 Espulsione (Kick) e Chiusura Stanza pulite:** svuotano istantaneamente mappa/token lato client espulso e riportano alla Lobby Discord.
- **🗺️ Mappa, Nebbia di Guerra & Strumenti Tattici:**
  - Motore Canvas 2D multi-livello (**0% CPU a riposo**, sincronizzazione `STATE_SYNC < 3 KB`, chunking WebSocket per mappe grandi) e **sidebar Master riducibile a mini-striscia icone rapide** (`◀ Riduci` ↔ `▶`) per liberare tutto lo schermo mappa.
  - **🎨 7 Skin grafiche selezionabili** (predefinita *Discord Pro*, più *Standard/Classica*, *Ossidiana & Oro*, *Grimorio Mimic*, *Arcano Astrale*, *Smeraldo Silvano* e *Minimal Tattico*), salvate per dispositivo in `localStorage` senza impatti su rete o CPU.
  - Nebbia di guerra manuale + **🚪 Svela Stanze in 1 clic**, disegni pubblici e privati DM, `Ctrl+Z` / `Ctrl+Y` (15 passi), puntatore laser e ping.
  - **👣 Drag Ruler 5e** al trascinamento con velocità e waypoint, sagome AoE (Cono, Sfera, Linea, Quadrato), quota/volo e direzione (Facing) sui token.
  - **🎭 Modalità Scena / Teatro della Mente**, **⏱️ Orologi di Progresso / Countdown**, **🕵️ Area Segreta DM & Gruppi d'Incontro**.
- **⚔️ Scheda PG 5e, Mostri, Iniziativa & Dadi 3D:**
  - **Scheda Personaggio 5e** completa a 5 tab (Combattimento, Incantesimi, Privilegi, Inventario, Giornale) con importazione 100% locale da file `.json` o `Ctrl+V`.
  - **Schede Mostri / PNG** con importazione locale da testo o JSON, tiri cliccabili con selettore **Normale / Vantaggio / Svantaggio** (intestazione creatura fissa allo scroll) e dizionario incantesimi SRD 5.2.1 offline (IT/EN).
  - **Tracker Iniziativa 5e**, **Dadi 3D GPU** leggeri (disattivabili per dispositivo) e **Toast tiri a scomparsa** (3 stili selezionabili) con nome PG/creatura e motivo del tiro (es. *TS Forza*, *TxC*) quando la Chat è chiusa.
- **💾 Backup & Esportazione compatibili con l'iframe Discord:**
  - Esportazione Campagna (**📦 Backup Completo** o **⚡ Solo Dati Leggeri** senza mappe pesanti), Esporta Tutti i PG / Singolo PG via **Copia JSON negli Appunti** o **Salva file `.json`**, e ripristino diretto tramite **📋 Incolla Backup** o caricamento file.
- **🔒 Privacy & Conformità:**
  - Zero chiamate esterne bloccate dalla CSP di Discord, zero tracciamento, zero pubblicità, zero salvataggio dati su database esterni (tutto resta nel browser in `IndexedDB`).
  - Pagine legali dedicate: [Privacy Policy](privacy.html) · [Terms of Service & SRD 5.2.1 (CC-BY-4.0)](terms.html).

---

<a id="english"></a>
## 🇬🇧 English

**Andr3a VTT 5e** is a lightweight, zero-dependency Virtual Tabletop built exclusively as a **Discord Activity** for **5th Edition (SRD 5.2.1 CC-BY-4.0)** sessions, engineered to scale cleanly across public Discord servers with multiple concurrent voice tables.

### Key Features
- **🟣 Native Discord Lobby (`discord.html`):**
  - Minimum-privilege OAuth2 (`identify` scope only: display name, avatar, and active voice channel).
  - **🔒 Host Lock + 90s Grace Period:** the first Game Master binds host ownership to their Discord `userId`; other users cannot hijack the table, while the rightful GM can immediately reconnect after a refresh or brief disconnect (or release the room immediately via *Close Room*).
  - **👁️ Read-Only Spectator Role:** instant read-only join with no PC picker and no toolbar, server-side write filtering (cannot move tokens or alter state, excluded from private whispers/sheets, separate Player & Spectator counters).
  - **🚫 Clean Kick & Room Close:** immediately wipes local map/tokens on the kicked client and returns cleanly to the Discord Lobby.
- **🗺️ Tactical Map, Fog of War & GM Tools:**
  - Multi-layer 2D Canvas engine (**0% idle CPU**, `STATE_SYNC < 3 KB`, WebSocket chunking for large maps) plus a **collapsible GM sidebar mini-strip** (`◀ Collapse` ↔ `▶`) to maximize visible map space in 1 click.
  - **🎨 7 Selectable UI Skins** (*Discord Pro* default, plus *Standard/Classic*, *Obsidian Gold*, *Mimic Grimoire*, *Astral Aether*, *Emerald Warden*, and *Tactical Slate*), saved locally per device in `localStorage` with zero network or CPU overhead.
  - Fog of War + **🚪 1-Click Room Reveal**, public & GM-only drawings, `Ctrl+Z` / `Ctrl+Y` (15 steps), laser pointer & pings.
  - **👣 5e Drag Ruler** with movement speed & waypoints, AoE templates (Cone, Sphere, Line, Square), elevation & facing marks.
  - **🎭 Scene / Theater of the Mind Mode**, **⏱️ Progress & Countdown Clocks**, **🕵️ GM Secret Area & Encounter Groups**.
- **⚔️ 5e Character Sheets, Monsters, Initiative & 3D Dice:**
  - Full 5-tab **5e Character Sheet** (Combat, Spells, Features, Inventory, Journal) with 100% local `.json` upload or `Ctrl+V` paste.
  - **Monster / NPC Statblocks** with local text/JSON import, one-click rolls with **Normal / Advantage / Disadvantage** toggle (sticky creature header while scrolling), and built-in offline SRD 5.2.1 spell tooltips (IT/EN).
  - **5e Initiative Tracker**, lightweight toggleable **3D Dice**, and **auto-dismiss Roll Toasts** (3 selectable styles) showing the character/creature name and roll reason (e.g., *STR Save*, *Attack Roll*) when Chat is collapsed.
- **💾 Discord-Safe Campaign & Character Backup:**
  - Campaign export with **📦 Full Backup** or **⚡ Light Data Only** (without heavy map images), Party & Single-PC export via **Copy JSON to Clipboard** or **Save `.json`**, plus direct restore via **📋 Paste Backup** or file upload.
- **🔒 Privacy & Compliance:**
  - Zero unauthorized external calls (100% Discord CSP compliant), zero tracking, zero ads, no external database (all saves remain locally in your browser's `IndexedDB`).
  - Legal pages: [Privacy Policy](privacy.html) · [Terms of Service & SRD 5.2.1 (CC-BY-4.0)](terms.html).

---

## 📜 Licence & SRD 5.2.1 Attribution (CC-BY-4.0)

This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at <https://www.dndbeyond.com/srd>. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at <https://creativecommons.org/licenses/by/4.0/legalcode>.

Andr3a VTT 5e is an independent, unofficial fan project and is not affiliated with, endorsed, or sponsored by Discord Inc. or Wizards of the Coast LLC.
