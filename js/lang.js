// js/lang.js - Motore di Traduzione Internazionale (Italiano / Inglese)

const dict = {
    "DM Console": "DM Console",
    "Apri Schermo Giocatori": "Open Players Screen",
    "Campagne & Salvataggi": "Campaigns & Saves",
    "-- Seleziona Campagna --": "-- Select Campaign --",
    "Nuova": "New",
    "Salva": "Save",
    "Esporta (JSON)": "Export (JSON)",
    "Importa": "Import",
    "Mappa & Griglia": "Map & Grid",
    "Sincronizza Vista Giocatori (Pan/Zoom)": "Sync Players View (Pan/Zoom)",
    "Sincronizza Posizione Immagine (Master comanda)": "Sync Image Position (GM Controls)",
    "Comanda Posizione": "Control Position",
    "Nascondi Barra Giocatori (Modalità TV)": "Hide Player Toolbar (TV Mode)",
    "-- Seleziona Mappa --": "-- Select Map --",
    "Carica Mappa": "Load Map",
    "Salva Nuova": "Save New",
    "Elimina Mappa Selezionata": "Delete Selected Map",
    "Celle (px):": "Cells (px):",
    "Opacità Griglia (%):": "Grid Opacity (%):",
    "Colore": "Color",
    "Allinea Griglia": "Align Grid",
    "🟣 Stanza Discord": "🟣 Discord Room",
    "Canale Discord:": "Discord Channel:",
    "Avvia Stanza Online": "Start Online Room",
    "Stato: Stanza non avviata": "Status: Room not started",
    "Nessun giocatore connesso.": "No players connected.",
    "Gestione Party": "Party Management",
    "Nessuno": "None",
    "Strumenti Base": "Basic Tools",
    "Muovi/Seleziona": "Move/Select",
    "(Tieni premuto per Ping)": "(Hold to Ping)",
    "Metro (ft/m)": "Ruler (ft/m)",
    "Disegna (Tutti)": "Draw (All)",
    "Disegna (Solo DM)": "Draw (DM Only)",
    "Seleziona (Lazo)": "Select (Lasso)",
    "+ Aggiungi all'Iniziativa": "+ Add to Initiative",
    "Aggiungi Nebbia": "Add Fog",
    "Cancella Nebbia": "Erase Fog",
    "Pin Segreto (DM)": "Secret Pin (DM)",
    "Impostazioni Nebbia": "Fog Settings",
    "Forma pennello": "Brush Shape",
    "Cerchio": "Circle",
    "Quadrato": "Square",
    "Dimensione Pennello (px)": "Brush Size (px)",
    "Copri tutto di Nebbia": "Cover all with Fog",
    "Rimuovi tutta la Nebbia": "Remove all Fog",
    "Pulisci Dis. (Pub)": "Clear Draw (Pub)",
    "Pulisci Dis. (DM)": "Clear Draw (DM)",
    "Tokens": "Tokens",
    "Carica Tokens (Cartella/File)": "Load Tokens (Folder/Files)",
    "Cerca token per nome...": "Search token by name...",
    "Impostazioni nuovo Token:": "New Token Settings:",
    "Nascosto (Invisibile)": "Hidden (Invisible)",
    "Assegna questo token a un giocatore": "Assign this token to a player",
    "-- Nessuno (Solo DM) --": "-- None (DM Only) --",
    "Aggiungi": "Add",
    "Token Selezionato": "Selected Token",
    "Modifica Taglia": "Edit Size",
    "Media/Piccola (1x1)": "Medium/Small (1x1)",
    "Grande (2x2)": "Large (2x2)",
    "Enorme (3x3)": "Huge (3x3)",
    "Mastodontica (4x4)": "Gargantuan (4x4)",
    "Nascondi/Rivela": "Hide/Reveal",
    "Elimina": "Delete",
    "Punti Ferita (HP)": "Hit Points (HP)",
    "Attuali": "Current",
    "Max (0=Off)": "Max (0=Off)",
    "Mostra stato (colori) ai giocatori": "Show status (colors) to players",
    "Aura Mobile": "Mobile Aura",
    "Raggio Aura": "Aura Radius",
    "Stato / Condizione": "Status / Condition",
    "Lingua": "Language",
    "Accecato / Blinded": "Accecato / Blinded",
    "Affascinato / Charmed": "Affascinato / Charmed",
    "Afferrato / Grappled": "Afferrato / Grappled",
    "Assordato / Deafened": "Assordato / Deafened",
    "Avvelenato / Poisoned": "Avvelenato / Poisoned",
    "Inabile / Incapacitated": "Inabile / Incapacitated",
    "Invisibile / Invisible": "Invisibile / Invisible",
    "Paralizzato / Paralyzed": "Paralizzato / Paralyzed",
    "Pietrificato / Petrified": "Pietrificato / Petrified",
    "Privo di sensi / Unconscious": "Privo di sensi / Unconscious",
    "Prono / Prone": "Prono / Prone",
    "Spaventato / Frightened": "Spaventato / Frightened",
    "Stordito / Stunned": "Stordito / Stunned",
    "Trattenuto / Restrained": "Trattenuto / Restrained",
    "Sfinimento / Exhaustion": "Sfinimento / Exhaustion",
    "Pin Segreto": "Secret Pin",
    "Titolo (es. Trappola)": "Title (e.g. Trap)",
    "Descrizione...": "Description...",
    "Elimina Pin": "Delete Pin",
    "Zone d'Effetto (AoE)": "Area of Effect (AoE)",
    "Visibile ai giocatori": "Visible to players",
    "Dimensione": "Size",
    "Unità": "Unit",
    "Bagliore:": "Glow:",
    "Cerchio (Sfera/Cilindro)": "Circle (Sphere/Cylinder)",
    "Cono": "Cone",
    "Linea": "Line",
    "Crea AoE al Centro": "Create AoE at Center",
    "Modifica AoE Selezionata": "Edit Selected AoE",
    "Modifica Dimensione": "Edit Size",
    "Apri Tracker Iniziativa": "Open Initiative Tracker",
    "Tracker Iniziativa": "Initiative Tracker",
    "Avvia Combattimento": "Start Combat",
    "Ferma/Reset": "Stop/Reset",
    "Mostra ai Giocatori": "Show to Players",
    "In Alto (Orizz.)": "Top (Horiz.)",
    "In Basso (Orizz.)": "Bottom (Horiz.)",
    "A Sinistra (Vert.)": "Left (Vert.)",
    "A Destra (Vert.)": "Right (Vert.)",
    "Nome": "Name",
    "HP (+/-)": "HP (+/-)",
    "Iniz.": "Init.",
    "Azioni": "Actions",
    "Danni/Cure": "Damage/Heal",
    "◀ Precedente": "◀ Previous",
    "Prossimo Turno ▶": "Next Turn ▶",
    "+ Aggiungi Entità Extra": "+ Add Extra Entity",
    "Unisciti alla Partita": "Join the Game",
    "Il tuo Nome (es: Marco)": "Your Name (e.g. Marco)",
    "Codice Stanza (es: ABCD-1234)": "Room Code (e.g. ABCD-1234)",
    "Entra al Tavolo": "Join Table",
    "Usa Schermo Locale (Offline)": "Use Local Screen (Offline)",
    "Ordine di Iniziativa": "Initiative Order",
    "Opzioni Token": "Token Options",
    "Aura Attiva:": "Active Aura:",
    "Raggio / Lato:": "Radius / Side:",
    "Colore Aura:": "Aura Color:",
    "Chiudi": "Close",
    "Opzioni Magia AoE": "AoE Spell Options",
    "Dimensione / Lunghezza:": "Size / Length:",
    "Rotazione (°):": "Rotation (°):",
    "Colore:": "Color:",
    "Elimina Magia": "Delete Spell",
    "Muovi Token": "Move Token",
    "Disegna (Pubblico)": "Draw (Public)",
    "Metro": "Ruler",
    "Crea Sfera": "Create Sphere",
    "Crea Cono": "Create Cone",
    "Crea Linea": "Create Line",
    "Il tuo Colore (per Disegni e Ping)": "Your Color (for Draws and Pings)",
    "DM Dashboard - VTT": "DM Dashboard - VTT",
    "Andr3a VTT": "Andr3a VTT",
    "Andr3a VTT - Schermo Giocatori": "Andr3a VTT - Player Screen",
    "Immagine Condivisa": "Shared Image",
    "Trasmetti ai Giocatori": "Transmit to Players",
    "Chiudi per Tutti": "Close for All",
    "⚔️ Tracker Iniziativa": "⚔️ Initiative Tracker",
    "Puntatore Laser": "Laser Pointer",
    "♟️ Libreria & Nuovi Token": "♟️ Library & New Tokens",
    "Apri la Libreria Token per caricare cartelle e inserire pedine": "Open Token Library to load folders and spawn tokens",
    "Stile PV Token (Lato Giocatori):": "Token HP Style (Player Side):",
    "Solo Barra (Classico)": "Bar Only (Classic)",
    "Solo Alone (Immersivo)": "Aura Only (Immersive)",
    "Barra + Alone": "Bar + Aura",
    "Stile Condizioni Multiple:": "Multiple Conditions Style:",
    "Anelli Concentrici (Testo Curvo)": "Concentric Rings (Curved Text)",
    "Anello Singolo (Spicchi)": "Single Ring (Segments)",
    "Pillole con Nome (es. Prono)": "Name Pills (e.g. Prone)",
    "🎯 Token Selezionato": "🎯 Selected Token",
    "Nome (es. Goblin 1)": "Name (e.g. Goblin 1)",
    "Nome visualizzato nella targhetta": "Name displayed on nameplate",
    "Nome: A tutti": "Name: To All",
    "Nome: Solo DM": "Name: DM Only",
    "Nome: Spento": "Name: Hidden",
    "Visibilità Targhetta Nome": "Nameplate Visibility",
    "Taglia: Media (1x1)": "Size: Medium (1x1)",
    "Taglia: Grande (2x2)": "Size: Large (2x2)",
    "Taglia: Enorme (3x3)": "Size: Huge (3x3)",
    "Taglia: Mastod. (4x4)": "Size: Gargantuan (4x4)",
    "👤 Solo DM": "👤 DM Only",
    "📋 Duplica": "📋 Duplicate",
    "Duplica Token (Ctrl+D)": "Duplicate Token (Ctrl+D)",
    "👁️ Visib.": "👁️ Visib.",
    "Mostra/Nascondi ai Giocatori": "Show/Hide to Players",
    "⚔️ + Iniz.": "⚔️ + Init.",
    "Aggiungi al Tracker di Iniziativa": "Add to Initiative Tracker",
    "🗑️ Del": "🗑️ Del",
    "Elimina Token": "Delete Token",
    "❤️ Punti Ferita": "❤️ Hit Points",
    "Visibile a giocatori": "Visible to players",
    "Mostra barra/alone di salute ai giocatori": "Show health bar/aura to players",
    "HP Attuali": "Current HP",
    "HP Massimi (0=Off)": "Max HP (0=Off)",
    "Att": "Cur",
    "Max": "Max",
    "± Danno": "± Damage",
    "Valore Danno (-) o Cura (+)": "Damage (-) or Healing (+) value",
    "Applica Danno": "Apply Damage",
    "Applica Cura": "Apply Healing",
    "🛡️ CA:": "🛡️ AC:",
    "Classe Armatura (CA)": "Armor Class (AC)",
    "CA": "AC",
    "📜 Scheda Mostro": "📜 Monster Statblock",
    "Apri o Assegna Scheda Statistiche Mostro": "Open or Assign Monster Statblock",
    "✨ Aura:": "✨ Aura:",
    "Attiva/Disattiva Aura": "Toggle Aura",
    "Colore Aura": "Aura Color",
    "Seleziona Condizione": "Select Condition",
    "Lingua tag": "Tag Language",
    "Colore Condizione": "Condition Color",
    "Aggiungi Condizione": "Add Condition",
    "+ Aggiungi": "+ Add",
    "Compendio & Scheda Mostro": "Monster Compendium & Statblock",
    "Modifiche alla Mappa non Salvate": "Unsaved Map Changes",
    "Ci sono modifiche non salvate alla mappa attuale. Se procedi senza salvare, le modifiche andranno perse. Cosa desideri fare?": "There are unsaved changes to the current map. If you proceed without saving, changes will be lost. What would you like to do?",
    "🗑️ Elimina modifiche": "🗑️ Discard changes",
    "💾 Salva Mappa": "💾 Save Map",
    "💾 Sovrascrivi Mappa": "💾 Overwrite Map",
    "Sovrascrivi Mappa": "Overwrite Map",
    "Sovrascrivi": "Overwrite",
    "➕ Salva come Nuova": "➕ Save as New",
    "Salva come Nuova": "Save as New",
    "💾 Salva Nuova Mappa": "💾 Save New Map",
    "Salva Nuova": "Save New",
    "Salva Mappa": "Save Map",
    "Elimina modifiche": "Discard changes",
    "📥 Incolla JSON": "📥 Paste JSON",
    "📥 Incolla JSON / Testo": "📥 Paste JSON / Text",
    "Incolla JSON Creatura": "Paste Creature JSON",
    "Incolla JSON o Testo Scheda Creatura/PNG": "Paste Creature/NPC JSON or Statblock Text",
    "📥 Incolla JSON o Testo Scheda (Mostro / PNG)": "📥 Paste JSON or Statblock Text (Monster / NPC)",
    "🖼️ Immagine Token (Opzionale)": "🖼️ Token Artwork (Optional)",
    "👹 Mostro": "👹 Monster",
    "🎭 PNG": "🎭 NPC",
    "Importa Scheda": "Import Statblock",
    "Cerca": "Search",
    "🔍 Cerca mostro in inglese (es. Goblin, Dragon, Wolf)...": "🔍 Search monster in English (e.g. Goblin, Dragon, Wolf)...",
    "Cerca un mostro dalla barra in alto oppure seleziona un token che ha già una scheda associata.": "Search for a monster from the top bar or select a token that already has an assigned statblock.",
    "👁️ Invia tiri ai Giocatori": "👁️ Send rolls to Players",
    "Se disattivato, i tiri della scheda saranno segreti per il DM": "If unchecked, statblock rolls will be secret for the DM",
    "Clicca sui dadi 🎲 per tirare": "Click on dice 🎲 to roll",
    "⚡ Assegna al Token Selezionato": "⚡ Assign to Selected Token",
    "Assegna questa scheda e i relativi PV/CA al token selezionato": "Assign this statblock and its HP/AC to selected token",
    "♟️ Crea Token": "♟️ Create Token",
    "Crea direttamente un nuovo token sulla mappa": "Spawn a new token on the map directly",
    "📥 Incolla JSON &amp; Token Creatura": "📥 Paste JSON &amp; Creature Token",
    "📥 Incolla JSON & Token Creatura": "📥 Paste JSON & Creature Token",
    "Copia il mostro in formato JSON (": "Copy the creature in JSON format (",
    ") e incollalo qui sotto:": ") and paste it below:",
    "🖼️ Token Ufficiale Mostro (Opzionale)": "🖼️ Monster Token Artwork (Optional)",
    "Click destro sull'immagine &rarr;": "Right-click the image &rarr;",
    "\"Copia immagine\"": "\"Copy image\"",
    "e premi": "and press",
    "qui.": "here.",
    "✕ Rimuovi": "✕ Remove",
    "Importa Mostro": "Import Monster",
    "Regia & Campagna (P2P, Salvataggi, Party)": "Director & Campaign (P2P, Saves, Party)",
    "Mappa & Griglia (Caricamento, Griglia, Visuale)": "Map & Grid (Upload, Grid, Viewport)",
    "Zone d'Effetto (AoE / Magie)": "Areas of Effect (AoE / Spells)",
    "Audio & Soundboard": "Audio & Soundboard",
    "Libreria Token (Cartella & In Mappa)": "Token Library (Folder & On Map)",
    "Chat Log": "Chat Log",
    "Dadi": "Dice",
    "🎲 Pannello Dadi": "🎲 Dice Panel",
    "✕ Azzera": "✕ Reset",
    "Azzera tutti i dadi e modificatori": "Reset all dice and modifiers",
    "Tiro:": "Roll:",
    "Nessun dado": "No dice",
    "Modificatore:": "Modifier:",
    "Applica a:": "Apply to:",
    "Al Totale (Danno)": "To Total (Damage)",
    "A ciascun dado (Vantaggio)": "To each die (Advantage)",
    "Mostra ai giocatori": "Show to players",
    "🎲 Tira Dadi": "🎲 Roll Dice",
    "Tira Dadi": "Roll Dice",
    "🔄 Ripeti (": "🔄 Reroll (",
    "💬 Storico Tiri": "💬 Roll Log",
    "Invia a Player": "Send to Players",
    "Se attivo, i tiri (anche delle schede mostri) sono inviati ai giocatori. Se disattivato, restano segreti per il DM.": "If checked, rolls (including monster statblocks) are sent to players. If unchecked, they stay secret to the DM.",
    "Chiudi Chat": "Close Chat",
    "⚙️ Regia & Campagna": "⚙️ Director & Campaign",
    "🖥️ Apri Schermo Giocatori (TV / 2° Monitor)": "🖥️ Open Players Screen (TV / 2nd Monitor)",
    "Regia & Campagna (Discord, Salvataggi, Party)": "Control & Campaign (Discord, Saves, Party)",
    "Avvia Stanza": "Start Room",
    "Apri Schermo Online": "Open Online Screen",
    "Apri Schermo Giocatore per test o accesso con codice stanza": "Open Player Screen for testing or room code access",
    "📁 Campagne & Salvataggi": "📁 Campaigns & Saves",
    "Cartella:": "Folder:",
    "📂 Tutte le Mappe": "📂 All Maps",
    "📄 Senza Cartella (Generale)": "📄 Uncategorized (General)",
    "+ Cartella": "+ Folder",
    "Crea nuova cartella nella campagna": "Create new folder in campaign",
    "Elimina la cartella selezionata (le mappe verranno spostate in Senza Cartella)": "Delete selected folder (maps will be moved to Uncategorized)",
    "Mappe della Campagna:": "Campaign Maps:",
    "Mappa attualmente in uso": "Currently loaded map",
    "Carica": "Load",
    "📁 Sposta in...": "📁 Move to...",
    "Sposta la mappa selezionata in un'altra cartella": "Move selected map to another folder",
    "Elimina Mappa": "Delete Map",
    "👥 Gestione Party": "👥 Party Management",
    "Nome PG": "PC Name",
    "🗺️ Mappa & Griglia": "🗺️ Map & Grid",
    "Visuale & Permessi:": "Viewport & Permissions:",
    "Nascondi Barra Giocatori (Modalit&agrave; TV)": "Hide Player Toolbar (TV Mode)",
    "Blocca Movimento Mappa Master": "Lock DM Map Movement",
    "Blocca Mappa Player": "Lock Player Map",
    "Carica Immagini:": "Upload Images:",
    "📁 Carica Mappa dal PC": "📁 Load Map from PC",
    "🖼️ Condividi Immagine Handout": "🖼️ Share Handout Image",
    "Regolazione Griglia:": "Grid Calibration:",
    "Dimensione Celle (px):": "Cell Size (px):",
    "Bagliore Griglia:": "Grid Glow:",
    "Bianco": "White",
    "Nero": "Black",
    "🪄 Zone d'Effetto (AoE)": "🪄 Areas of Effect (AoE)",
    "Crea Nuova Sagoma:": "Create New Template:",
    "Quadrato (Cubo)": "Square (Cube)",
    "Spessore (solo Linea)": "Thickness (Line only)",
    "+ Crea AoE al Centro Mappa": "+ Create AoE at Map Center",
    "Evidenzia token nell'area": "Highlight tokens in area",
    "🎯 Evidenzia token nell'area": "🎯 Highlight tokens in area",
    "Evidenzia token coinvolti": "Highlight affected tokens",
    "🎯 Evidenzia token coinvolti": "🎯 Highlight affected tokens",
    "Modifica AoE Selezionata:": "Edit Selected AoE:",
    "↩️ Ruota sx": "↩️ Rotate left",
    "Ruota dx ↪️": "Rotate right ↪️",
    "🎵 Audio & Soundboard": "🎵 Audio & Soundboard",
    "🎵 Audio Partita": "🎵 Session Audio",
    "🎶 Ambiente (BGM)": "🎶 Ambience (BGM)",
    "🔊 Soundboard (SFX)": "🔊 Soundboard (SFX)",
    "In riproduzione:": "Now playing:",
    "Nessuna": "None",
    "Nessuna traccia": "No track",
    "▶ Riprendi": "▶ Resume",
    "⏸ Pausa": "⏸ Pause",
    "⏹ Stop": "⏹ Stop",
    "Loop Continuo": "Continuous Loop",
    "Volume DM:": "DM Volume:",
    "Nuova Traccia:": "New Track:",
    "Nome traccia (es. Taverna)...": "Track name (e.g. Tavern)...",
    "Incolla URL audio (mp3/ogg)...": "Paste audio URL (mp3/ogg)...",
    "📁 Scegli File PC": "📁 Choose PC File",
    "▶ Suona": "▶ Play",
    "+ Playlist": "+ Playlist",
    "Playlist Ambientale:": "Ambient Playlist:",
    "Clicca un pad per riprodurlo all'istante a tutti i giocatori!": "Click a pad to instantly play it to all players!",
    "Aggiungi Effetto Rapido:": "Add Quick Effect:",
    "Nome effetto (es. 💣 Trappola)...": "Effect name (e.g. 💣 Trap)...",
    "Incolla link audio...": "Paste audio link...",
    "+ Aggiungi Pad": "+ Add Pad",
    "♟️ Libreria Token": "♟️ Token Library",
    "📁 Cartella PC": "📁 PC Folder",
    "Seleziona una cartella dal PC (legge tutte le immagini all'interno)": "Select a folder from PC (reads all images inside)",
    "🖼️ File Singoli": "🖼️ Single Files",
    "Seleziona uno o più file immagine": "Select one or more image files",
    "Svuota la libreria personale salvata": "Clear saved personal library",
    "🗺️ In Mappa": "🗺️ On Map",
    "📁 Libreria": "📁 Library",
    "📖 Mostri": "📖 Monsters",
    "Apri Compendio Mostri & Schede Statistiche": "Open Monster Compendium & Statblocks",
    "🔍 Cerca token per nome...": "🔍 Search token by name...",
    "Nessun token trovato. Carica una cartella o apri una mappa con pedine!": "No tokens found. Load a folder or open a map with tokens!",
    "💡 Trascina qui file o cartelle dal PC per caricarli subito": "💡 Drag & drop files or folders here to load immediately",
    "Piazzamento nuovi token:": "New token placement:",
    "👁️ Visibile": "👁️ Visible",
    "🙈 Nascosto": "🙈 Hidden",
    "PV Full": "Full HP",
    "Punti Ferita predefiniti a piena vita (lascia vuoto per disattivare la barra dei PV)": "Default full Hit Points (leave empty to disable HP bar)",
    "Mostra Strumenti (Tasto H)": "Show Tools (Key H)",
    "Chiudi Barra Strumenti (Tasto H)": "Close Toolbar (Key H)",
    "Crea Quadrato": "Create Square",
    "Audio & Volume": "Audio & Volume",
    "🔇 Muta Audio": "🔇 Mute Audio",
    "Volume Personale (max 20%):": "Personal Volume (max 20%):",
    "⚠️ Clicca qui per abilitare l'audio nel browser!": "⚠️ Click here to enable audio in the browser!",
    "Dimensione / Lunghezza": "Size / Length",
    "Immagine trasmessa ai giocatori!": "Image transmitted to players!",
    "Immagine rimossa per tutti.": "Image closed for all.",
    "Carica prima un'immagine!": "Please load an image first!",
    "Combattimento avviato!": "Combat started!",
    "Ordine aggiornato!": "Order updated!",
    "👁️ Tiri mostri/dadi: PUBBLICI (inviati ai giocatori)": "👁️ Monster/dice rolls: PUBLIC (sent to players)",
    "🔒 Tiri mostri/dadi: SEGRETI (visibili solo al DM)": "🔒 Monster/dice rolls: SECRET (DM only)",
    "Avvia prima l'iniziativa col tasto giallo in alto!": "Start initiative first with the yellow button at top!",
    "Seleziona almeno un token prima!": "Select at least one token first!",
    "Inserisci il valore di Iniziativa per il/i token selezionati:": "Enter the Initiative value for selected token(s):",
    "Seleziona o cerca prima un mostro!": "Search or select a monster first!",
    "Nessun mostro trovato": "No monsters found",
    "Errore durante la ricerca": "Search error",
    "Caricamento...": "Loading...",
    "Tavolo TV": "TV Tabletop",
    "Connessione in corso...": "Connecting...",
    "Errore di connessione. Verifica il codice stanza.": "Connection error. Check room code.",
    "Giocatore": "Player",
    "Master": "Master",
    "Nessuna traccia in riproduzione": "No track currently playing",
    "✅ Token acquisito pronto per la mappa!": "✅ Token acquired and ready for map!",
    "Trascina un'immagine o premi Ctrl+V per incollare l'immagine del token": "Drag an image or press Ctrl+V to paste token artwork",

    // --- Nuove traduzioni Beta 1.0 & Beta 1.1 ---
    "🎯 Token Selezionato": "🎯 Selected Token",
    "Gruppo": "Group",
    "➕ Assegna Player...": "➕ Assign Player...",
    "🔒 Solo DM (Revoca tutti)": "🔒 DM Only (Revoke all)",
    "👥 Tutti i Giocatori": "👥 All Players",
    "🔒 Controllo: Solo DM": "🔒 Control: DM Only",
    "Controllo impostato su: Solo DM": "Control set to: DM Only",
    "Controllo assegnato a tutti i giocatori": "Control assigned to all players",
    "Assegna il controllo a uno o più giocatori": "Assign control to one or more players",
    "Cancella i miei disegni a mano libera": "Clear my freehand drawings",
    "Attualmente Visibile ai Giocatori (Clicca per nascondere)": "Currently Visible to Players (Click to hide)",
    "Attualmente Nascosto ai Giocatori (Clicca per rendere visibile)": "Currently Hidden from Players (Click to reveal)",
    "Alcuni token sono nascosti: clicca per renderli TUTTI visibili!": "Some tokens are hidden: click to make ALL visible!",
    "📁 Cartella: Mostri": "📁 Folder: Monsters",
    "📁 Cartella: PNG": "📁 Folder: NPCs",
    "📁 Cartella: Personaggi": "📁 Folder: Characters (PCs)",
    "📁 Cartella: Vari": "📁 Folder: Misc",
    "Assegna cartella nella Libreria Token": "Assign folder in Token Library",
    "💾 In Libreria": "💾 To Library",
    "Salva questo token nella Libreria permanente sotto la cartella scelta": "Save this token to permanent Library under the chosen folder",
    "👹 Mostri": "👹 Monsters",
    "🧑 PNG": "🧑 NPCs",
    "🛡️ Personaggi": "🛡️ Characters",
    "🛡️ PG": "🛡️ PCs",
    "📦 Vari": "📦 Misc",
    "📂 Tutti": "📂 All",
    "Mostri": "Monsters",
    "PNG": "NPCs",
    "Personaggi": "Characters",
    "Vari": "Misc",
    "Cartella:": "Folder:",
    "Cartella assegnata:": "Assigned folder:",
    "Clicca per cambiare cartella": "Click to change folder",
    "Clicca per posizionare:": "Click to place:",
    "salvati in": "saved in",
    "salvati in Libreria": "saved to Library",
    "Cartella di destinazione per i nuovi token caricati": "Destination folder for newly uploaded tokens",
    "Nessun token trovato in questa cartella. Clicca sul badge cartella di un token per spostarlo!": "No tokens found in this folder. Click a token's folder badge to move it!",
    "💡 Trascina file dal PC o clicca il badge cartella (👹/🧑/🛡️/📦) su un token per spostarlo": "💡 Drag files from PC or click the folder badge (👹/🧑/🛡️/📦) on a token to move it",
    "🙈 Crea Invisibile": "🙈 Spawn Invisible",
    "Se attivato, il tasto Crea Token genera il token direttamente come invisibile ai giocatori": "If checked, Create Token spawns the token directly hidden from players",
    "🙈 Crea Token Invisibile": "🙈 Create Invisible Token",
    "Se spuntato, il token creato sarà invisibile ai giocatori finché non lo riveli": "If checked, the created token will be invisible to players until revealed",
    "♟️ Importa & Crea Token": "♟️ Import & Spawn Token",
    "Importa la scheda e crea subito il token sulla mappa": "Import statblock and immediately spawn token on map",
    "Carica la scheda nel Compendio": "Load statblock into Compendium",
    "⚔️ Tracker Iniziativa": "⚔️ Initiative Tracker",
    "📂 Raggruppa Simili": "📂 Group Similar",
    "Raggruppa automaticamente i token con lo stesso nome (es. Goblin 1..5) e assegna un tiro condiviso per gruppo con Auto-Roll": "Automatically group tokens with the same base name (e.g. Goblin 1..5) and assign a shared roll per group with Auto-Roll",
    "Raggruppa automaticamente i token con lo stesso nome (es. Goblin 1..5) per mantenere la lista compatta": "Automatically group tokens with the same base name (e.g. Goblin 1..5) to keep the list compact",
    "🎲 Auto-Roll (Escludi PG)": "🎲 Auto-Roll (Exclude PCs)",
    "🎲 Auto-Roll (Includi PG)": "🎲 Auto-Roll (Include PCs)",
    "Tira automaticamente l'iniziativa (1d20 + Mod. Destrezza/Iniziativa) per Mostri e PNG, escludendo i PG": "Automatically roll initiative (1d20 + DEX/Init Mod) for Monsters and NPCs, excluding PCs",
    "Tira automaticamente l'iniziativa (1d20 + Mod. Destrezza/Iniziativa) per TUTTI i partecipanti, inclusi i PG": "Automatically roll initiative (1d20 + DEX/Init Mod) for ALL participants, including PCs",
    "Tiro Mostri (DEX):": "Monster Roll (DEX):",
    "Condivisa (Gruppo)": "Shared (Group)",
    "Singola (Uno per volta)": "Individual (One by one)",
    "Scegli se un tiro DEX dal compendio assegna l'iniziativa a tutto il gruppo o a ciascuno singolarmente": "Choose whether a DEX roll sets initiative for the whole group or individually",
    "entità": "entities",
    "0 entità": "0 entities",
    "HP Gruppo": "Group HP",
    "Modifica HP a tutto il gruppo (es. -10)": "Modify HP for the entire group (e.g. -10)",
    "Rimuovi tutto il gruppo dall'iniziativa": "Remove entire group from initiative",
    "Clicca per espandere/comprimere il gruppo": "Click to expand/collapse group",
    "🟢 Giocatore connesso:": "🟢 Player connected:",
    "🔄 Giocatore riconnesso:": "🔄 Player reconnected:",
    "🩺 Registro diagnostico giocatori": "🩺 Player diagnostic log",
    "Ripristina": "Redo",
    "Annulla azione": "Undo",
    "Annullato:": "Undone:",
    "Ripristinato:": "Redone:",
    "Disegno (Tutti)": "Drawing (Everyone)",
    "Disegno (Solo DM)": "Drawing (GM only)",
    "Pulisci Disegni (Tutti)": "Clear Drawings (Everyone)",
    "Pulisci Disegni (DM)": "Clear Drawings (GM)",
    "Annulla (Ctrl+Z)": "Undo (Ctrl+Z)",
    "Ripristina (Ctrl+Y)": "Redo (Ctrl+Y)",
    "token aggiunti alla Sequenza d'Azione: attendono il tiro del Rischio (Incrementi).": "tokens added to the Action Sequence: waiting for the Risk roll (Raises).",
    "I token selezionati sono già nella Sequenza.": "The selected tokens are already in the Sequence.",
    "✏️ Modifica": "✏️ Edit",
    "✔ Fine modifica": "✔ Done editing",
    "Elimina, sposta o rinomina i pad": "Delete, move or rename pads",
    "⬇️ Esporta": "⬇️ Export",
    "Salva soundboard e playlist in un file": "Save soundboard and playlist to a file",
    "⬆️ Importa": "⬆️ Import",
    "Carica una soundboard da un file": "Load a soundboard from a file",
    "↺ Ripristina predefiniti": "↺ Restore defaults",
    "Rimette gli 8 suoni originali che hai eliminato": "Brings back the 8 original sounds you deleted",
    "Trascina i pad o usa ◀ ▶ per spostarli; tocca il nome per rinominarlo.": "Drag pads or use ◀ ▶ to move them; tap the name to rename it.",
    "↺ Suoni predefiniti ripristinati:": "↺ Default sounds restored:",
    "Tutti i suoni predefiniti sono già presenti.": "All default sounds are already there.",
    "Cosa vuoi esportare?": "What do you want to export?",
    "Solo": "Only",
    "Tutti i sistemi": "All systems",
    "⚠️ File audio del pad non trovato:": "⚠️ Pad audio file not found:",
    "Tocca per rinominare": "Tap to rename",
    "Sposta indietro": "Move back",
    "Sposta avanti": "Move forward",
    "Elimina pad": "Delete pad",
    "⚠️ File audio non trovato:": "⚠️ Audio file not found:",
    "Suona": "Play",
    "Sposta su": "Move up",
    "Sposta giù": "Move down",
    "Elimina brano": "Delete track",
    "File troppo grande per la playlist (massimo 20 MB):": "File too large for the playlist (max 20 MB):",
    "Salvataggio del file audio non riuscito: spazio del browser esaurito?": "Saving the audio file failed: browser storage full?",
    "Effetto troppo grande (massimo 2 MB; consigliati file brevi sotto i 300 KB):": "Effect too large (max 2 MB; short files under 300 KB recommended):",
    "⬇️ Soundboard esportata:": "⬇️ Soundboard exported:",
    "⚠️ Esportazione della soundboard non riuscita.": "⚠️ Soundboard export failed.",
    "File non valido: non è una soundboard esportata dal VTT.": "Invalid file: not a soundboard exported by the VTT.",
    "Il file non contiene nessuna soundboard.": "The file contains no soundboard.",
    "nella soundboard di": "into the soundboard of",
    "sistemi": "systems",
    "➕ Aggiungi ai pad attuali": "➕ Add to current pads",
    "♻️ Sostituisci": "♻️ Replace",
    "⬆️ Soundboard importata: elementi": "⬆️ Soundboard imported: items",
    "scartati": "skipped",
    "⚠️ Importazione non riuscita: spazio del browser esaurito?": "⚠️ Import failed: browser storage full?",
    "⚠️ Salvataggio della soundboard non riuscito: spazio del browser esaurito?": "⚠️ Saving the soundboard failed: browser storage full?",
    "🔊 Archivio audio del browser non disponibile: soundboard e playlist non verranno salvate.": "🔊 Browser audio storage unavailable: soundboard and playlist will not be saved.",
    "Registra gli ultimi 10 minuti di eventi sui dispositivi dei giocatori, per capire eventuali problemi. Spento non consuma risorse.": "Records the last 10 minutes of events on the players' devices, to understand problems. When off it uses no resources.",
    "🩺 Registro diagnostico acceso per i giocatori (ultimi 10 minuti).": "🩺 Diagnostic log on for players (last 10 minutes).",
    "🩺 Registro diagnostico spento.": "🩺 Diagnostic log off.",
    "🩺 Richiesta diagnosi inviata a:": "🩺 Diagnostic request sent to:",
    "🩺 Diagnosi scaricata:": "🩺 Diagnostic log downloaded:",
    "🩺 Nessuna risposta alla diagnosi da:": "🩺 No diagnostic answer from:",
    "Scarica il registro diagnostico di questo giocatore": "Download this player's diagnostic log",
    "↩️ Rientra in campagna": "↩️ Rejoin campaign",
    "Entra automaticamente su questo dispositivo": "Join automatically on this device",
    "Dimentica questo accesso": "Forget this entry",
    "↩️ Rientro automatico come": "↩️ Rejoining automatically as",
    "Non entrare più in automatico": "Stop joining automatically",
    "tra": "in",
    "Sei entrato con questo personaggio da un'altra finestra o dispositivo.": "You joined with this character from another window or device.",
    "Annulla": "Cancel",
    "Gruppi leggendari: nessun file caricato": "Legendary groups: no file loaded",
    "Carica file…": "Load file…",
    "Effetti regionali per i mostri importati che indicano solo il nome del proprio gruppo leggendario. Il file resta in questo browser.": "Regional effects for imported monsters that only name their legendary group. The file stays in this browser.",
    "Rimuovere i gruppi leggendari caricati in questo browser?": "Remove the legendary groups loaded in this browser?",
    "Gruppi leggendari rimossi.": "Legendary groups removed.",
    "File dei gruppi leggendari non riconosciuto: nessun effetto regionale trovato.": "Legendary groups file not recognised: no regional effects found.",
    "Il file dei gruppi leggendari è troppo grande per essere salvato in questo browser.": "The legendary groups file is too large to be saved in this browser.",
    "Il file scelto non è un JSON valido.": "The chosen file is not valid JSON.",
    "Impossibile leggere il file dei gruppi leggendari.": "Could not read the legendary groups file.",
    "Rimuovi": "Remove",
    "ℹ️ Crediti e licenze": "ℹ️ Credits and licences",
    "Progetto amatoriale indipendente e non ufficiale, compatibile con la quinta edizione. Non è affiliato, sponsorizzato né approvato dagli editori dei giochi citati.": "Independent, unofficial fan project, compatible with fifth edition. It is not affiliated with, sponsored or endorsed by the publishers of the games mentioned.",
    "Le descrizioni degli incantesimi integrate sono riassunti e traduzioni di quel materiale, fatti dagli autori di questo progetto.": "The built-in spell descriptions are summaries and translations of that material, made by the authors of this project.",
    "Schede, mostri, mappe e immagini che importi restano nel tuo browser: sei responsabile dei diritti sul materiale che carichi.": "Sheets, monsters, maps and images you import stay in your browser: you are responsible for the rights to the material you load.",
    "Inserisci un nome per la nuova campagna!": "Enter a name for the new campaign!",
    "Seleziona prima una campagna!": "Select a campaign first!",
    "Errore durante la creazione della cartella.": "Error while creating the folder.",
    "Seleziona dal menu a tendina una cartella creata da te da eliminare (non puoi eliminare \"Tutte le Mappe\" o \"Senza Cartella\")!": "Select from the dropdown a folder you created to delete (you cannot delete \"All Maps\" or \"No Folder\")!",
    "Seleziona una campagna dal menu a tendina prima di salvare!": "Select a campaign from the dropdown before saving!",
    "Devi caricare una mappa prima di poterla salvare!": "You must load a map before you can save it!",
    "Seleziona una campagna!": "Select a campaign!",
    "Seleziona una mappa da caricare!": "Select a map to load!",
    "Impossibile leggere la mappa dal database.": "Could not read the map from the database.",
    "Seleziona una campagna da esportare!": "Select a campaign to export!",
    "Campagna importata con successo!": "Campaign imported successfully!",
    "Errore durante l'importazione. Il file selezionato non è valido.": "Import error. The selected file is not valid.",
    "Seleziona una mappa da eliminare!": "Select a map to delete!",
    "Seleziona prima una mappa dal menu a tendina da spostare!": "Select a map from the dropdown to move first!",
    "La libreria è già vuota!": "The library is already empty!",
    "Incolla prima un URL audio (es. mp3) oppure carica un file dal PC!": "Paste an audio URL (e.g. mp3) first, or load a file from your PC!",
    "Inserisci un link audio o scegli un file prima di salvare in playlist!": "Enter an audio link or choose a file before saving to the playlist!",
    "Incolla prima il JSON o il testo della scheda!": "Paste the JSON or the sheet text first!",
    "Formato scheda o JSON non riconosciuto o incompleto. Verifica il testo o il JSON incollato.": "Sheet or JSON format not recognized or incomplete. Check the pasted text or JSON.",
    "Seleziona prima almeno un token sulla mappa cliccandoci sopra!": "First select at least one token on the map by clicking it!",
    "Errore critico: network.js non è stato caricato!": "Critical error: network.js was not loaded!",
    "Nessun Personaggio Giocatore (PG) trovato nella campagna da esportare!": "No Player Character (PC) found in the campaign to export!",
    "Terminare la sessione online e disconnettere tutti i giocatori?": "End the online session and disconnect all players?",
    "Eliminare questa campagna?": "Delete this campaign?",
    "Sei sicuro di voler eliminare questa mappa?": "Are you sure you want to delete this map?",
    "Sei sicuro di voler svuotare tutta la libreria di token salvata? (I token già presenti sulle mappe non verranno eliminati)": "Are you sure you want to empty the whole saved token library? (Tokens already on maps will not be deleted)",
    "Nome della nuova cartella (es. \"Valle delle Nebbie\", \"Terre di Confine\"):": "New folder name (e.g. \"Misty Vale\", \"Borderlands\"):",
    "Nome di questo nuovo salvataggio (es. \"Taverna - Inizio Combattimento\"):": "Name of this new save (e.g. \"Tavern - Combat Start\"):",
    "Non salvare": "Don't save",
    "Attenzione: i file audio caricati dal PC sono troppo grandi per essere memorizzati permanentemente nella cache del browser. Usa link diretti (.mp3/.ogg) per salvarli nella Playlist permanente!": "Warning: audio files loaded from your PC are too large to be stored permanently in the browser cache. Use direct links (.mp3/.ogg) to save them to the permanent Playlist!",
    "Conferma": "Confirm",
    "OK": "OK",
    "Codice Campagna:": "Campaign Code:",
    "Codice Campagna": "Campaign Code",
    "es. CORVO-2026": "e.g. CORVO-2026",
    "Codice Campagna (es: CORVO-2026)": "Campaign Code (e.g. CORVO-2026)",
    "Es. La Torre del Corvo, Valle delle Nebbie...": "E.g. The Raven Tower, Valley of Mists...",
    "⚔️ 5ª Edizione (5e) (Default)": "⚔️ 5th Edition (5e) (Default)",
    "Traduci la scheda in italiano con la terminologia ufficiale della 5e": "Translate the sheet into Italian with the official 5e terminology",
    "Incolla il JSON del mostro": "Paste the monster JSON",
    "Codice fisso della campagna: i giocatori lo usano per entrare anche nelle sessioni successive. Cambiarlo blocca l'accesso con quello vecchio.": "Fixed campaign code: players use it to join in later sessions too. Changing it blocks access with the old one.",
    "Genera un nuovo codice casuale": "Generate a new random code",
    "⚠️ Il Codice Campagna deve avere da 6 a 24 lettere o cifre.": "⚠️ The Campaign Code must have 6 to 24 letters or digits.",
    "⚠️ Questo codice è già usato da un'altra tua campagna.": "⚠️ This code is already used by another of your campaigns.",
    "🔑 Codice Campagna salvato:": "🔑 Campaign Code saved:",
    "Codice ancora occupato dalla sessione precedente, nuovo tentativo…": "Code still held by the previous session, retrying…",
    "Codice già in uso da un'altra stanza: cambia il Codice Campagna e riprova.": "Code already used by another room: change the Campaign Code and try again.",
    "🔄 Riapertura automatica della stanza online…": "🔄 Reopening the online room automatically…",
    "Codice non valido: servono da 6 a 24 lettere o cifre.": "Invalid code: 6 to 24 letters or digits are required.",
    "Inserisci il Codice Campagna": "Enter the Campaign Code",
    "Errore di connessione.": "Connection error.",
    "🔄 Connessione con il Master persa.": "🔄 Connection to the GM lost.",
    "Tentativo di rientro": "Reconnection attempt",
    "Nuovo tentativo": "Next attempt",
    "Riprova ora": "Retry now",
    "Riprova": "Retry",
    "🔴 Impossibile ricollegarsi al Master.": "🔴 Unable to reconnect to the GM.",
    "🟢 Riconnesso al Master!": "🟢 Reconnected to the GM!",
    "Accesso rifiutato dal Master.": "Access denied by the GM.",
    "Il Master ha terminato la sessione.": "The GM has ended the session.",
    "Sei stato espulso dalla stanza dal Master.": "You have been removed from the room by the GM.",
    "🔴 Giocatore disconnesso:": "🔴 Player disconnected:",
    "🟢 Schermo Giocatore Locale connesso!": "🟢 Local Player Screen connected!",
    "♟️ Token creato:": "♟️ Token created:",
    "🙈 Token creato (Invisibile):": "🙈 Token created (Invisible):",
    "♟️ Creato token": "♟️ Created token",
    "🙈 Creato token INVISIBILE": "🙈 Created INVISIBLE token",
    "💾 Nuova mappa salvata:": "💾 New map saved:",
    "💾 Mappa salvata:": "💾 Map saved:",
    "🗺️ Mappa caricata:": "🗺️ Map loaded:",
    "🏰 Campagna": "🏰 Campaign",
    "Token salvati nella Campagna attiva (PG, PNG e creature della campagna)": "Tokens saved in active Campaign (PCs, NPCs & campaign creatures)",
    "Nessun token nella Campagna in questa cartella.": "No tokens in the Campaign for this folder.",
    "Rimuovi dai token della Campagna": "Remove from Campaign tokens",
    "Presente in mappa": "Present on map",
    "Clicca per mettere in campo (Full Vita) • Tasto destro per cambiare cartella": "Click to place on map (Full HP) • Right-click to change folder",
    "📜 Mostro": "📜 Monster",
    "🧙 Scheda PG": "🧙 PC Sheet",
    "🧙 Apri Scheda PG": "🧙 Open PC Sheet",
    "Apri Scheda Personaggio (PG)": "Open Character Sheet (PC)",
    "Apri o Importa Scheda Personaggio (PG)": "Open or Import Character Sheet (PC)",
    "Apri la Scheda del tuo Personaggio": "Open your Character Sheet",
    "⚓ Apri Scheda Eroe": "⚓ Open Hero Sheet",
    "Apri la Scheda del tuo Eroe": "Open your Hero Sheet",
    "⚔️ Scheda Antagonista": "⚔️ Antagonist Sheet",
    "⚔️ 5ª Edizione (5e SRD 5.2.1)": "⚔️ 5th Edition (5e SRD 5.2.1)",
    "+1 successo (1 Speranza)": "+1 success (1 Hope)",
    "Rievoca una Cicatrice": "Recall a Scar",
    "Aiuta con la Disciplina": "Help with Discipline",
    "Aiuto": "Help",
    "solo successi, non conta per la Forza": "successes only, does not count for Strength",
    "Ombre": "Shadows",
    "Migliorare i Successi": "Improve Successes",
    "Cicatrice rievocata": "Scar recalled",
    "Gettare un'Ombra": "Cast a Shadow",
    "Il Master ha rifiutato la richiesta.": "The GM rejected the request.",
    "Non ci sono abbastanza Monete di Disperazione.": "There are not enough Despair Coins.",
    "Nessun conflitto aperto.": "No open conflict.",
    "Questo Protagonista sta già aiutando.": "This Protagonist is already helping.",
    "Richiesta non valida.": "Invalid request.",
    "Coppe": "Cups",
    "Disperazione": "Despair",
    "Speranza": "Hope",
    "Porta Luce": "Bring Light",
    "Fine sessione": "End of session",
    "Tirare il Fiato: −1 Sfinimento": "Catch your Breath: −1 Exhaustion",
    "Tirare il Fiato: libera una Reazione": "Catch your Breath: clear a Response",
    "Recuperare la Disciplina": "Recover Discipline",
    "Tirare il Fiato": "Catch your Breath",
    "Monete": "Coins",
    "Costo": "Cost",
    "Spendi": "Spend",
    "Chiedi al Master": "Ask the GM",
    "Approva": "Approve",
    "Rifiuta": "Reject",
    "Reazioni liberate": "Responses cleared",
    "Monete di Speranza": "Hope Coins",
    "Non ci sono abbastanza Monete di Speranza.": "There are not enough Hope Coins.",
    "Questa azione non si può usare ora su questo Protagonista.": "This action cannot be used on this Protagonist now.",
    "Il Master ha rifiutato la richiesta di Portare Luce.": "The GM rejected the Bring Light request.",
    "Richiesta inviata al Master.": "Request sent to the GM.",
    "Richiesta di Portare Luce da approvare nelle Coppe.": "A Bring Light request is waiting for approval in the Cups.",
    "Il Master ha approvato: Portare Luce applicato.": "The GM approved: Bring Light applied.",
    "Fine sessione: le Monete avanzate non passano alla prossima sessione. Avete già speso la Speranza rimasta? Le Coppe verranno svuotate e i segni delle Cicatrici cancellati.": "End of session: leftover Coins do not carry over to the next session. Have you already spent the remaining Hope? The Cups will be emptied and Scar marks erased.",
    "Fine sessione: Coppe svuotate e segni delle Cicatrici cancellati.": "End of session: Cups emptied and Scar marks erased.",
    "trasformata": "transformed",
    "Rievocata in questa sessione (il segno si cancella a fine sessione)": "Recalled this session (the mark is erased at the end of the session)",
    "Trasformata: resta nella storia ma non si può più usare": "Transformed: it stays in the story but can no longer be used",
    "🎲 Conflitto": "🎲 Conflict",
    "🎲 Tira i miei dadi": "🎲 Roll my dice",
    "🎲 Tira i dadi del Protagonista": "🎲 Roll the Protagonist's dice",
    "In attesa dei dadi del Protagonista": "Waiting for the Protagonist's dice",
    "In attesa del GM": "Waiting for the GM",
    "Lo imposta il GM": "Set by the GM",
    "🟣 Tira il Dolore": "🟣 Roll Pain",
    "Mostra a tutti": "Show to everyone",
    "📣 Apri il conflitto": "📣 Open the conflict",
    "✔ Concludi": "✔ Conclude",
    "✖ Annulla": "✖ Cancel",
    "Risultato provvisorio": "Provisional result",
    "Conflitto concluso": "Conflict concluded",
    "Il Master sta già risolvendo un conflitto.": "The GM is already resolving a conflict.",
    "Questo Protagonista non è tuo.": "This Protagonist is not yours.",
    "Il Protagonista ha già tirato in questo conflitto.": "The Protagonist has already rolled in this conflict.",
    "Protagonista non trovato sulla mappa.": "Protagonist not found on the map.",
    "🎲 Tira": "🎲 Roll",
    "Apri la finestra del tiro": "Open the roll window",
    "dalla scheda": "from the sheet",
    "+1 volontario": "+1 voluntary",
    "🔴 Follia scelta": "🔴 Chosen Madness",
    "solo per questo tiro": "this roll only",
    "🟣 Dolore (GM)": "🟣 Pain (GM)",
    "uso minore": "minor use",
    "uso maggiore": "major use",
    "Dadi nel tiro:": "Dice in the roll:",
    "Puoi ancora aggiungere:": "You can still add:",
    "🎲 Tira i dadi": "🎲 Roll the dice",
    "vince il Protagonista": "the Protagonist wins",
    "vince il GM": "the GM wins",
    "+1 Sfinimento volontario": "+1 voluntary Exhaustion",
    "Talento di Sfinimento: uso minore": "Exhaustion Talent: minor use",
    "Talento di Sfinimento: uso maggiore": "Exhaustion Talent: major use",
    "Aiutanti": "Helpers",
    "Domina": "Dominates",
    "Disciplina": "Discipline",
    "Sfinimento": "Exhaustion",
    "Follia": "Madness",
    "Dolore": "Pain",
    "il giocatore può togliere 1 Sfinimento o liberare una Reazione": "the player may remove 1 Exhaustion or clear a Response",
    "+1 Sfinimento": "+1 Exhaustion",
    "il giocatore riempie una Reazione (Lotta o Fuggi)": "the player fills a Response (Fight or Flight)",
    "+1 Moneta nella Coppa della Disperazione": "+1 Coin in the Despair Cup",
    "Conseguenza del fallimento (la sceglie il GM):": "Failure consequence (chosen by the GM):",
    "riempire una Reazione": "fill a Response",
    "Tiro di dado 5e": "5e Dice Roll",
    "Protagonista": "Protagonist",
    "Grado": "Rank",
    "⚪ −1 Sfinimento": "⚪ −1 Exhaustion",
    "⚪ Libera una Reazione": "⚪ Clear a Response",
    "⚫ +1 Sfinimento": "⚫ +1 Exhaustion",
    "⚫ Crollo": "⚫ Crash",
    "🔴 Riempi Lotta": "🔴 Fill Fight",
    "🔴 Riempi Fuggi": "🔴 Fill Flight",
    "🔴 Schizzi": "🔴 Snap",
    "GM: +1 Sfinimento": "GM: +1 Exhaustion",
    "GM: Crollo": "GM: Crash",
    "GM: Riempi Lotta": "GM: Fill Fight",
    "GM: Riempi Fuggi": "GM: Fill Flight",
    "GM: Schizzi": "GM: Snap",
    "Crolli!": "You Crash!",
    "Schizzi!": "You Snap!",
    "🌙 Scheda Protagonista": "🌙 Protagonist Sheet",
    "🌙 Apri Scheda Protagonista": "🌙 Open Protagonist Sheet",
    "Apri o crea la Scheda del Protagonista": "Open or create the Protagonist Sheet",
    "Apri la Scheda del tuo Protagonista": "Open your Protagonist Sheet",
    "Mi chiamo…": "My name is…",
    "e sono…": "and I am…",
    "Cosa ti tiene sveglio?": "What keeps you awake?",
    "Cosa ti è appena successo?": "What just happened to you?",
    "Cosa c'è in superficie?": "What's on the surface?",
    "Cosa giace in profondità?": "What lies beneath?",
    "Qual è la tua strada?": "What's your path?",
    "⚪ Disciplina": "⚪ Discipline",
    "🔴 Follia Permanente": "🔴 Permanent Madness",
    "⚫ Sfinimento": "⚫ Exhaustion",
    "Reazioni": "Responses",
    "Lotta": "Fight",
    "Fuggi": "Flight",
    "Riquadro riempito": "Box filled",
    "Talento di Sfinimento": "Exhaustion Talent",
    "Talento di Follia": "Madness Talent",
    "Cicatrici": "Scars",
    "segnata": "marked",
    "+ Aggiungi Cicatrice": "+ Add Scar",
    "Togli la Cicatrice": "Remove the Scar",
    "Esporta la scheda in un file JSON": "Export the sheet to a JSON file",
    "Importa la scheda da un file JSON": "Import the sheet from a JSON file",
    "Sfinimento a 6: un altro aumento ti fa Crollare.": "Exhaustion at 6: one more increase makes you Crash.",
    "Reazioni tutte piene: alla prossima Reazione Schizzi.": "All Responses filled: at the next Response you Snap.",
    "Disciplina a 0: il Protagonista diventa un Incubo.": "Discipline at 0: the Protagonist becomes a Nightmare.",
    "Solo lettura: questa scheda appartiene a un altro giocatore.": "Read only: this sheet belongs to another player.",
    "Seleziona prima il token del Protagonista sulla mappa!": "Select the Protagonist's token on the map first!",
    "Scheda del Protagonista importata!": "Protagonist sheet imported!",
    "Il file contiene una scheda di un altro sistema di gioco.": "The file contains a sheet from another game system.",
    "File JSON non valido.": "Invalid JSON file.",
    "👁️ Incubo": "👁️ Nightmare",
    "Esporta Campagna (JSON)": "Export Campaign (JSON)",
    "🐉 Scheda Creatura / Mostro": "🐉 Creature / Monster Sheet",
    "Scheda Personaggio": "Character Sheet",
    "⚔️ Combattimento & Abilità": "⚔️ Combat & Skills",
    "✨ Incantesimi": "✨ Spells",
    "📜 Privilegi & Tratti": "📜 Features & Traits",
    "🎒 Inventario": "🎒 Inventory",
    "📖 Giornale dell'Avventura": "📖 Adventure Journal",
    "📖 Giornale": "📖 Journal",
    "📦 Esporta Tutti i PG": "📦 Export All PCs",
    "📂 Importa PG (.json)": "📂 Import PCs (.json)",
    "Esporta PG (.json)": "Export PC (.json)",
    "Ripristina PG": "Restore PC",
    "Esporta tutti i Personaggi Giocatori della Campagna (Schede + Giornali) in file .json separati": "Export all Campaign Player Characters (Sheets + Journals) into separate .json files",
    "Importa file .json di backup salvati (ripristina Scheda, Giornale e Token)": "Import saved backup .json files (restores Sheet, Journal and Token)",
    "🛡️ Mostri rimossi. I Personaggi dei Giocatori sono stati protetti!": "🛡️ Monsters removed. Player Characters were protected!",
    "🛡️ Token rimosso dalla mappa (è sempre al sicuro nel Roster della Campagna)!": "🛡️ Token removed from map (it remains safe in the Campaign Roster)!",
    "🔄 Aggiorna": "🔄 Update",
    "⚙️ Link": "⚙️ Link",
    "📥 Importa JSON": "📥 Import JSON",
    "📂 Carica file .json": "📂 Upload .json file",
    "📋 Applica JSON incollato": "📋 Apply pasted JSON",
    "Nessun token ti è ancora stato assegnato dal Master sulla mappa!": "No token has been assigned to you by the GM on the map yet!",
    "Virtù (Sorte Deck)": "Virtue (Sorte Deck)",
    "Superbia / Hubris": "Hubris",
    "Passa il mouse per info": "Hover for info",
    "-- Seleziona Virtù --": "-- Select Virtue --",
    "-- Seleziona Superbia --": "-- Select Hubris --",
    "Virtù attiva": "Active Virtue",
    "Superbia / Hubris attiva": "Active Hubris",
    "🔍 Cerca Virtù o Arcano...": "🔍 Search Virtue or Arcanum...",
    "🔍 Cerca Superbia o Arcano...": "🔍 Search Hubris or Arcanum...",
    "-- Nessuna Virtù (Deseleziona) --": "-- No Virtue (Deselect) --",
    "-- Nessuna Superbia (Deseleziona) --": "-- No Hubris (Deselect) --",
    "🃏 MAZZO DELLA SORTE (MANUALE BASE)": "🃏 SORTE DECK (CORE RULEBOOK)",
    "📖 Manuale Base (Passo 6: Arcani, pagg. 156–158)": "📖 Core Rulebook (Step 6: Arcana, pp. 156–158)",
    "Effetto della Virtù": "Virtue Effect",
    "Innesco dell'Hubris": "Hubris Trigger",
    "1 / Sessione • 0 PE": "1 / Session • 0 HP",
    "1 / Sessione • +1 PE": "1 / Session • +1 HP",
    "Regola di Attivazione:": "Activation Rule:",
    "Le Virtù possono essere usate solo una volta a sessione, non richiedono alcun costo (non consumano Punti Eroe) e funzionano nelle circostanze specifiche descritte.": "Virtues can only be used once per session, require no cost (do not spend Hero Points), and work in the specific circumstances described.",
    "Si può attivare solo una volta per sessione guadagnando 1 Punto Eroe (anche su offerta del GM, che il giocatore può rifiutare).": "Can only be activated once per session to gain 1 Hero Point (including when offered by the GM, which the player may refuse).",
    "(Scelta libera tra i 20 Arcani)": "(Free choice among the 20 Arcana)",

    // --- AREA SEGRETA (SOLO DM) ---
    "Area Segreta (Solo DM)": "Secret Area (DM Only)",
    "Area Segreta (Solo DM — Token fuori mappa)": "Secret Area (DM Only — Off-map Tokens)",
    "🗺️ Questa Mappa": "🗺️ This Map",
    "🗺️ Mappa": "🗺️ Map",
    "🌍 Campagna": "🌍 Campaign",
    "🕵️ Area Segreta": "🕵️ Secret Area",
    "🕵️ Sposta in Area Segreta": "🕵️ Move to Secret Area",
    "Trascina qui un token dalla mappa, o trascinalo fuori per schierarlo.": "Drag a token here from the map, or drag it out to deploy.",
    "📥 Rilascia qui per archiviare nell'Area Segreta!": "📥 Drop here to store in Secret Area!",
    "Riduci a sola intestazione / Espandi": "Collapse to header / Expand",
    "Chiudi Area Segreta": "Close Secret Area",
    "Nessun token parcheggiato in questa mappa.": "No tokens stored for this map.",
    "Nessun token parcheggiato nella campagna.": "No tokens stored in this campaign.",
    "→ Mappa": "→ Map",
    "Sposta in Campagna": "Move to Campaign",
    "Sposta in Questa Mappa": "Move to This Map",
    "Duplica sulla Mappa": "Duplicate to Map",
    "Elimina dall'Area Segreta": "Remove from Secret Area",
    "⚠️ I Personaggi Giocatori non possono essere nascosti nell'Area Segreta": "⚠️ Player Characters cannot be hidden in the Secret Area",
    "Tieni premuto per Ping": "Hold for Ping",
    "Muovi/Seleziona (Tieni premuto per Ping)": "Move/Select (Hold for Ping)",
    "📐 Barra Icone": "📐 Icon Rail",
    "📋 Con Testo": "📋 With Labels",
    "▴ Riduci": "▴ Collapse",
    "◀ Riduci": "◀ Collapse",
    "Riduci pannello laterale a icona": "Collapse sidebar to mini strip",
    "Espandi pannello laterale Master": "Expand Master sidebar",
    "Seleziona un token sulla mappa per aprire la Scheda PG": "Select a token on the map to open the PC Sheet",
    "▾ Apri": "▾ Expand",
    "⚔️ Combat": "⚔️ Combat",
    "✨ Auree/Stati": "✨ Auras/Status",
    "⚙️ Dettagli": "⚙️ Details",
    "Muovi": "Move",
    "Lazo": "Lasso",
    "Griglia": "Grid",
    "Metro": "Ruler",
    "Dis. Tutti": "Draw All",
    "Dis. DM": "Draw DM",
    "+ Nebbia": "+ Fog",
    "- Nebbia": "- Fog",
    "Pin DM": "DM Pin",
    "Laser": "Laser",
    "Copri Nebbia": "Cover Fog",
    "Via Nebbia": "Clear Fog",
    "Pulisci Pub": "Clear Pub",
    "Pulisci DM": "Clear DM",
    "📄 Pagina Unica": "📄 Single Page",
    "📑 Schede (Tab)": "📑 Tabs View",
    "🎲 Dadi 3D": "🎲 3D Dice",
    "🔊 Suono": "🔊 Sound",
    "Suono clic dei dadi 3D": "3D dice clack sound",
    "Blu Zaffiro": "Sapphire Blue",
    "Rosso Rubino": "Ruby Red",
    "Verde Smeraldo": "Emerald Green",
    "Viola Ametista": "Amethyst Purple",
    "Ambra": "Amber",
    "Avorio": "Ivory",
    "Ossidiana": "Obsidian",
    "Colore personalizzato": "Custom color",
    "Vantaggio": "Advantage",
    "Svantaggio": "Disadvantage",
    "Incrementi": "Raises",
    "Normale": "Normal",
    "✨ Vant.": "✨ Adv.",
    "💢 Svant.": "💢 Dis.",
    "Tira 2d20 e tiene il più alto": "Roll 2d20 and keep highest",
    "Tira 2d20 e tiene il più basso": "Roll 2d20 and keep lowest",
    "💬 Chat & Tiri": "💬 Chat & Rolls",
    "👥 Tutti": "👥 Everyone",
    "🔒 Solo Master": "🔒 GM Only",
    "Scrivi un messaggio...": "Write a message...",
    "Invia messaggio": "Send message",
    "Destinatario del messaggio": "Message recipient",
    "Destinatario immagine condivisa": "Shared image recipient",
    "Trasmetti": "Transmit",
    "Sussurro": "Whisper",
    "🔒 Immagine Privata (DM)": "🔒 Private Image (GM)",
    "⚠️ Destinatario non connesso.": "⚠️ Recipient is not connected.",
    "🔒 Immagine inviata solo a:": "🔒 Image sent only to:",
    "🪽 Quota:": "🪽 Elev.:",
    "🪽 Quota / Volo:": "🪽 Elevation / Flight:",
    "🧭 Dir.:": "🧭 Facing:",
    "🧭 Direzione:": "🧭 Facing:",
    "— Nessuna": "— None",
    "Diminuisci quota": "Decrease elevation",
    "Aumenta quota": "Increase elevation",
    "Quota / Altitudine del token (0 o vuoto = a terra)": "Token elevation / altitude (0 or empty = grounded)",
    "Unità di misura della quota": "Elevation unit",
    "Azzera quota (a terra)": "Reset elevation (grounded)",
    "Direzione verso cui guarda il token (opzionale)": "Direction the token is facing (optional)",
    "Ruota -45°": "Rotate -45°",
    "Ruota +45°": "Rotate +45°",
    "Rimuovi direzione": "Clear facing",
    "📏 Righello al trascinamento": "📏 Drag Ruler",
    "Righello al trascinamento (ON/OFF)": "Drag Ruler (ON/OFF)",
    "Righello al trascinamento (ON/OFF — oppure tieni Shift mentre trascini un token)": "Drag Ruler (ON/OFF — or hold Shift while dragging a token)",
    "Passi": "Steps",
    "📍 Tappa": "📍 Waypoint",
    "↩ Indietro": "↩ Undo",
    "🔓 Libero": "🔓 Free",
    "✕ Annulla": "✕ Cancel",
    "Spazio": "Space",
    "Scena": "Scene",
    "Modalità Scena / Teatro della Mente (ON/OFF)": "Scene Mode / Theater of the Mind (ON/OFF)",
    "🎭 Modalità Scena: ATTIVA": "🎭 Scene Mode: ON",
    "🗺️ Mappa Tattica ripristinata": "🗺️ Tactical Map restored",
    "Titolo della scena (opzionale)...": "Scene title (optional)...",
    "Sottotitolo / atmosfera (opzionale)...": "Subtitle / atmosphere (optional)...",
    "🎩 Area Segreta": "🎩 Secret Area",
    "🎩 Area Segreta → In Scena": "🎩 Secret Area → On Stage",
    "🖼️ Adatta": "🖼️ Fit",
    "🖼️ Riempi": "🖼️ Fill",
    "✨ Azzera Primo Piano": "✨ Clear Spotlight",
    "↺ Riordina": "↺ Reset Layout",
    "Riporta tutte le carte nelle file automatiche": "Reset all cards to automatic rows",
    "🗺️ Torna alla Mappa": "🗺️ Back to Map",
    "Nessun token nell’Area Segreta. Parcheggia PNG o mostri nell’Area Segreta per schierarli qui in 1 clic!": "No tokens in Secret Area. Stash NPCs or monsters in the Secret Area to deploy them here in 1 click!",
    "+ In Scena": "+ On Stage",
    "Porta subito in Scena (visibile ai giocatori)": "Bring on Stage now (visible to players)",
    "Porta in Scena nascosto (Solo DM)": "Bring on Stage hidden (DM Only)",
    "Nascosto (Solo DM)": "Hidden (DM Only)",
    "⭐ IN SCENA": "⭐ SPOTLIGHT",
    "📜 Scheda": "📜 Sheet",
    "📜 Apri Scheda": "📜 Open Sheet",
    "📜 La mia Scheda": "📜 My Sheet",
    "Apri scheda completa": "Open full sheet",
    "Metti / togli dal Primo Piano (anche più personaggi)": "Toggle Spotlight (multiple characters supported)",
    "Rivela ai giocatori": "Reveal to players",
    "Nascondi ai giocatori (Solo DM)": "Hide from players (DM Only)",
    "Rimanda nell’Area Segreta": "Send back to Secret Area",
    "Nessun personaggio in scena. Usa «🎩 Area Segreta» qui sopra o aggiungi token dalla Libreria Token!": "No characters on stage. Use «🎩 Secret Area» above or add tokens from the Token Library!",
    "Avversario": "Adversary",
    "Creatura": "Creature",
    "Fer. Dr.": "Dr. W.",
    "📏 Righello al trascinamento: ATTIVO": "📏 Drag Ruler: ON",
    "📏 Righello al trascinamento: SPENTO": "📏 Drag Ruler: OFF",
    "Mostra la distanza durante il trascinamento di un token (Spazio/Tasto destro = curva, Shift = libero, Esc = annulla)": "Show distance while dragging a token (Space/Right-click = waypoint, Shift = free, Esc = cancel)",
    "Modalità colori del righello": "Drag ruler color mode",
    "Regola calcolo diagonali": "Diagonal distance rule",
    "Velocità 5e": "5e Speed",
    "Libero (Neutro)": "Free (Neutral)",
    "Euclidea": "Euclidean",
    "Scatto": "Dash",
    "Oltre!": "Over!",
    "⚔️ Incontri": "⚔️ Encounters",
    "Gruppi d'Incontro salvati su questa mappa con posizione memorizzata": "Encounter Groups saved on this map with memorized positions",
    "⚔️ Gruppi d'Incontro (Mappa)": "⚔️ Encounter Groups (Map)",
    "➕ Nuovo Gruppo…": "➕ New Group…",
    "Nome del nuovo Gruppo d'Incontro:": "Name of the new Encounter Group:",
    "Nuovo nome del Gruppo d'Incontro:": "New name for the Encounter Group:",
    "Nuovo gruppo (es. Imboscata)...": "New group (e.g. Ambush)...",
    "Colore etichetta gruppo": "Group tag color",
    "Crea": "Create",
    "Incontro": "Encounter",
    "Gruppo creato": "Group created",
    "Gruppo eliminato": "Group deleted",
    "Eliminare il gruppo": "Delete group",
    "I token nascosti verranno spostati al sicuro nel tab \"Questa Mappa\" dell'Area Segreta.": "Hidden tokens will be safely moved to the \"Map\" tab of the Secret Area.",
    "Crea un Gruppo d'Incontro su questa mappa (se hai token selezionati, li ripone subito dentro con la loro posizione)": "Create an Encounter Group on this map (if tokens are selected, they are stashed inside with their saved position)",
    "Nessun Gruppo d'Incontro su questa mappa. Seleziona uno o più mostri/PNG e premi \"+ Crea\" oppure scegli \"Nuovo Gruppo\" dal menu a sinistra: la loro posizione verrà memorizzata.": "No Encounter Groups on this map. Select one or more monsters/NPCs and click \"+ Create\" or pick \"New Group\" on the left: their positions will be memorized.",
    "Trascina qui un token dalla mappa o selezionalo a sinistra.": "Drag a token here from the map or select it on the left.",
    "nascosti": "hidden",
    "in mappa": "on map",
    "Vuoto": "Empty",
    "Mostra": "Deploy",
    "Schiera tutti i token nascosti del gruppo nelle loro posizioni salvate (rispettando Visibile/Invisibile di ogni singolo componente)": "Deploy all hidden tokens of this group at their saved positions (respecting each member's Visible/Invisible setting)",
    "Nasconde tutti i token del gruppo presenti in mappa, salvando la posizione attuale": "Hide all live tokens of this group back into the group, saving their current position",
    "Tutti i nascosti sono impostati su Invisibile (Solo DM) — clicca per impostare tutti su Visibile": "All hidden members are set to Invisible (DM Only) — click to set all to Visible",
    "Imposta tutti i componenti nascosti di questo gruppo su Invisibile (Solo DM) prima dello schieramento": "Set all hidden members of this group to Invisible (DM Only) before deployment",
    "Passa il mouse per vedere sulla mappa i fantasmi nelle posizioni salvate (Solo DM)": "Hover to preview ghosts at their saved positions on the map (DM Only)",
    "Rinomina gruppo": "Rename group",
    "Elimina gruppo": "Delete group",
    "In mappa": "On map",
    "In mappa (Inv.)": "On map (Inv.)",
    "Nascosto": "Hidden",
    "Visibile in mappa — clicca per rendere Invisibile ai giocatori": "Visible on map — click to make Invisible to players",
    "Invisibile in mappa (Solo DM) — clicca per rivelare ai giocatori": "Invisible on map (DM Only) — click to reveal to players",
    "Pronto Visibile — clicca per schierarlo Invisibile (Solo DM)": "Ready Visible — click to deploy Invisible (DM Only)",
    "Pronto Invisibile (Solo DM) — clicca per schierarlo Visibile": "Ready Invisible (DM Only) — click to deploy Visible",
    "Nascondi questo singolo token salvando la posizione corrente": "Hide this single token saving its current position",
    "Schiera questo singolo token nella sua posizione salvata": "Deploy this single token at its saved position",
    "Rimuovi dal gruppo (se nascosto va in Questa Mappa)": "Remove from group (if hidden, moves to Map tab)",
    "nascosto in": "hidden in",
    "token nascosti (posizioni salvate)": "tokens hidden (positions saved)",
    "schierato in": "deployed at",
    "token schierati nelle posizioni salvate": "tokens deployed at saved positions",
    "invisibile": "invisible",
    "invisibili": "invisible",
    "Schiera tutto il gruppo in Scena e sulla Mappa": "Deploy the whole group on Stage and on the Map",
    "Orologi di Progresso / Conto alla Rovescia": "Progress Clocks / Countdowns",
    "Orologi di Progresso": "Progress Clocks",
    "Chiudi Orologi": "Close Clocks",
    "Titolo (es. Rituale, Arrivo Guardie)...": "Title (e.g. Ritual, Guards Arrive)...",
    "4 spicchi": "4 segments",
    "6 spicchi": "6 segments",
    "8 spicchi": "8 segments",
    "12 spicchi": "12 segments",
    "🔴 Minaccia": "🔴 Threat",
    "🟠 Tempo": "🟠 Time",
    "🟣 Rituale": "🟣 Ritual",
    "🔵 Indagine": "🔵 Investigation",
    "🟢 Salvezza": "🟢 Rescue",
    "📈 Progresso (0→N)": "📈 Progress (0→N)",
    "⏳ Countdown (N→0)": "⏳ Countdown (N→0)",
    "👥 Tutti (PG)": "👥 Everyone (PC)",
    "🔁 Aggancia a Iniziativa": "🔁 Hook to Initiative",
    "+ Crea Orologio": "+ Create Clock",
    "I medaglioni sulla mappa e in Scena si spostano trascinandoli.": "Medallions on the map and in Scene Mode can be dragged freely.",
    "Nessun orologio attivo. Creane uno qui sopra: apparirà sulla mappa e in Modalità Scena come medaglione spostabile.": "No active clocks. Create one above: it will appear on the map and in Scene Mode as a draggable medallion.",
    "Orologio": "Clock",
    "orologi": "clocks",
    "spicchi": "segments",
    "Limite massimo raggiunto": "Maximum limit reached",
    "Fine Round": "End of Round",
    "Orologio scaduto": "Clock expired",
    "Orologio completato": "Clock completed",
    "scaduto": "expired",
    "completato": "completed",
    "visibile a Giocatori e TV": "visible to Players and TV",
    "nascosto (Solo DM)": "hidden (DM Only)",
    "aggancio Iniziativa disattivato": "Initiative hook disabled",
    "agganciato al turno di": "hooked to the turn of",
    "Agganciato al turno di": "Hooked to the turn of",
    "avanza in automatico a fine Round": "advances automatically at end of Round",
    "Avanza in automatico a fine Round": "Advances automatically at end of Round",
    "Trascina per spostare · Clic sinistro avanza · Clic destro indietro": "Drag to move · Left-click advance · Right-click step back",
    "Indietro": "Step back",
    "Scala −1": "Tick −1",
    "Avanza +1": "Tick +1",
    "Ripristina orologio": "Reset clock",
    "Visibile a tutti — clicca per Solo DM": "Visible to everyone — click for DM Only",
    "Solo DM — clicca per mostrare a tutti": "DM Only — click to show to everyone",
    "Scollega dal turno di Iniziativa": "Unhook from Initiative turn",
    "Aggancia al turno corrente di Iniziativa": "Hook to current Initiative turn",
    "Elimina orologio": "Delete clock",
    "turno corrente": "current turn",
    "Stendardo": "Banner",
    "Emblema Epico": "Epic Emblem",
    "Minimal": "Minimal",
    "Off (apri Chat)": "Off (open Chat)",
    "Solo Dadi 3D": "3D Dice only",
    "Basso": "Bottom",
    "Alto": "Top",
    "Basso Dx": "Bottom R",
    "Stile del Toast a scomparsa quando la Chat è chiusa": "Auto-dismiss Toast style when Chat is closed",
    "Posizione Toast": "Toast position",
    "Quando la Chat è chiusa i tiri appaiono come Toast a scomparsa": "When Chat is closed, dice rolls appear as auto-dismiss Toasts",
    "CRITICO NATURALE!": "NATURAL CRIT!",
    "FALLIMENTO CRITICO!": "CRITICAL FUMBLE!",
    "COLPO DA MAESTRO!": "MASTERSTROKE!",
    "NESSUN INCREMENTO": "NO RAISES",
    "INCREMENTO": "RAISE",
    "INCREMENTI": "RAISES",
    "INCR.": "RAISES",
    "TOTALE": "TOTAL",
    "SEGRETO": "SECRET",
    "AZIONE": "ACTION",
    "Dadi": "Dice",
    "scarto": "leftover",
    "Tiro dadi": "Dice roll",
    "VINCE PG": "PC WINS",
    "VINCE MASTER": "GM WINS",
    "PARI": "TIE",
    "Domina": "Dominates",
    "Clicca per chiudere subito": "Click to dismiss now",
    "Stanze & Porte — Svela Nebbia in 1 clic (Solo DM)": "Rooms & Doors — 1-Click Fog Reveal (DM Only)",
    "Stanze & Porte (1 clic)": "Rooms & Doors (1-click)",
    "Chiudi Stanze": "Close Rooms",
    "▭ Rettangolo": "▭ Rectangle",
    "⬡ Poligono": "⬡ Polygon",
    "👁️ Mostra contorni e porte (Solo DM)": "👁️ Show outlines & doors (DM Only)",
    "☁️ Copri Tutte": "☁️ Cover All",
    "☀️ Svela Tutte": "☀️ Reveal All",
    "Clicca un nome per rinominare · Trascina 🚪 sulla porta": "Click a name to rename · Drag 🚪 onto the door",
    "▭ Trascina sulla mappa per tracciare la stanza": "▭ Drag on the map to draw the room",
    "⬡ Vertici": "⬡ Vertices",
    "clicca il 1° punto verde, doppio clic o premi Invio": "click the 1st green point, double-click, or press Enter",
    "⬡ Clicca sulla mappa per aggiungere vertici": "⬡ Click on the map to add vertices",
    "✔ Chiudi Stanza": "✔ Close Room",
    "Rimuovi ultimo vertice (Backspace)": "Remove last vertex (Backspace)",
    "Stanza": "Room",
    "aggiunta! Clicca la porta per svelarla.": "added! Click the door to reveal it.",
    "⚠️ Servono almeno 3 vertici per chiudere una stanza poligonale.": "⚠️ At least 3 vertices are needed to close a polygon room.",
    "⚠️ Carica prima una mappa per tracciare le stanze.": "⚠️ Load a map first to draw rooms.",
    "Svela Stanza": "Reveal Room",
    "Copri Stanza": "Cover Room",
    "Elimina Stanza": "Delete Room",
    "svelata": "revealed",
    "svelata!": "revealed!",
    "token schierati!": "tokens deployed!",
    "coperta di nebbia": "covered with fog",
    "eliminata (nebbia ripristinata)": "deleted (fog restored)",
    "Copri tutte le stanze": "Cover all rooms",
    "Svela tutte le stanze": "Reveal all rooms",
    "☁️ Tutte le stanze ricoperte di nebbia": "☁️ All rooms covered with fog",
    "Tutte le stanze svelate": "All rooms revealed",
    "☀️ Tutte le stanze svelate!": "☀️ All rooms revealed!",
    "Clicca per coprire di nebbia": "Click to cover with fog",
    "Clicca per svelare la stanza": "Click to reveal room",
    "Trascina per spostare la porta": "Drag to move the door",
    "Nessuna stanza su questa mappa. Usa «▭ Rettangolo» o «⬡ Poligono» per tracciare una stanza da svelare in 1 clic.": "No rooms on this map. Use «▭ Rectangle» or «⬡ Polygon» to draw a room for 1-click reveal.",
    "Clicca sul nome per rinominare la stanza": "Click the name to rename this room",
    "☁️ Copri": "☁️ Cover",
    "☀️ Svela": "☀️ Reveal",
    "Elimina stanza (ricopre la zona di nebbia)": "Delete room (restores fog over the area)",
    "Gruppo di Incontro da schierare automaticamente allo svelamento": "Encounter Group to auto-deploy when revealed",
    "Nessun gruppo collegato": "No linked group"
};

const dynamicPatterns = [
    { re: /^(?:\uD83D\uDD34\s*)?Questa versione del programma non include il modulo «(.+)» usato dalla campagna «(.+)»: la campagna non viene aperta\.$/i, en: (m) => `This version of the program does not include the «${m[1]}» module used by the campaign «${m[2]}»: the campaign is not opened.` },
    { re: /^(?:\uD83D\uDD34\s*)?Questa versione del programma non include il modulo «(.+)»\.$/i, en: (m) => `This version of the program does not include the «${m[1]}» module.` },
    { re: /^(?:\uD83D\uDD34\s*)?Gruppi leggendari caricati:\s*(\d+)$/i, en: (m) => `Legendary groups loaded: ${m[1]}` },
    { re: /^Espellere\s+(.+)\s+dalla stanza\?$/i, en: (m) => `Kick ${m[1]} from the room?` },
    { re: /^Eliminare il pad "(.+)"\?$/i, en: (m) => `Delete the pad "${m[1]}"?` },
    { re: /^Rimuovere "(.+)" dai token salvati nella Campagna\?$/i, en: (m) => `Remove "${m[1]}" from the tokens saved in the Campaign?` },
    { re: /^Rimuovere "(.+)" dalla libreria salvata\?$/i, en: (m) => `Remove "${m[1]}" from the saved library?` },
    { re: /^Rimuovere definitivamente (.+) dal Roster della Campagna attiva\?$/i, en: (m) => `Permanently remove ${m[1]} from the active Campaign Roster?` },
    { re: /^La cartella "(.+)" non esiste ancora\. Vuoi crearla e spostare qui la mappa\?$/i, en: (m) => `The folder "${m[1]}" does not exist yet. Create it and move the map here?` },
    { re: /^Sei sicuro di voler eliminare la cartella "(.+)"\?\s*Le mappe al suo interno NON verranno cancellate ma spostate in "Senza Cartella \(Generale\)"\.$/i, en: (m) => `Are you sure you want to delete the folder "${m[1]}"?\nMaps inside will NOT be deleted but moved to "No Folder (General)".` },
    { re: /^Ci sono modifiche non salvate alla mappa "(.+)"!\s*Vuoi salvare prima di procedere\?$/i, en: (m) => `There are unsaved changes to the map "${m[1]}"!\nDo you want to save before proceeding?` },
    { re: /^Mappa spostata con successo nella cartella "(.+)"!$/i, en: (m) => `Map moved successfully to the folder "${m[1]}"!` },
    { re: /^⚠️ I Personaggi Giocatori non possono essere nascosti nell'Area Segreta \((.+)\)\.$/i, en: (m) => `⚠️ Player Characters cannot be hidden in the Secret Area (${m[1]}).` },
    { re: /^Mappa spostata con successo in "Senza Cartella \(Generale\)"!$/i, en: () => `Map moved successfully to "No Folder (General)"!` },
    { re: /^File di backup non valido o danneggiato:\s*(.+)$/i, en: (m) => `Invalid or corrupted backup file: ${m[1]}` },
    { re: /^Errore nella lettura della scheda:\s*(.+)$/i, en: (m) => `Error reading the sheet: ${m[1]}` },
    { re: /^Errore durante la traduzione:\s*(.+)$/i, en: (m) => `Translation error: ${m[1]}` },
    { re: /^Errore nel tentativo di connessione:\s*(.+)$/i, en: (m) => `Connection attempt error: ${m[1]}` },
    { re: /^🎯\s*(\d+)\s*Token Selezionati$/i, en: (m) => `🎯 ${m[1]} Selected Tokens` },
    { re: /^👁️\s*Misti\s*\((\d+\/\d+)\)$/i, en: (m) => `👁️ Mixed (${m[1]})` },
    { re: /^Rinomina tutti i\s*(\d+)\s*token\.\.\.$/i, en: (m) => `Rename all ${m[1]} tokens...` },
    { re: /^(\d+)\s*entità$/i, en: (m) => `${m[1]} entities` },
    { re: /^Revoca controllo a\s+(.+)$/i, en: (m) => `Revoke control from ${m[1]}` },
    { re: /^Controllo revocato a\s+(.+)$/i, en: (m) => `Control revoked from ${m[1]}` },
    { re: /^Controllo aggiunto a:\s+(.+)$/i, en: (m) => `Control added to: ${m[1]}` },
    { re: /^(\d+)\s*token resi VISIBILI ai giocatori!$/i, en: (m) => `${m[1]} tokens made VISIBLE to players!` },
    { re: /^(\d+)\s*token NASCOSTI ai giocatori!$/i, en: (m) => `${m[1]} tokens HIDDEN from players!` },
    { re: /^Duplicato\s+(.+)\s+\(Full PV\)!$/i, en: (m) => `Duplicated ${m[1]} (Full HP)!` },
    { re: /^Duplicati\s+(\d+)\s+token\s+\(Full PV\)!$/i, en: (m) => `Duplicated ${m[1]} tokens (Full HP)!` },
    { re: /^Aggiunti\s+(\d+)\s+token all'Iniziativa!$/i, en: (m) => `Added ${m[1]} tokens to Initiative!` },
    { re: /^Condizione applicata a\s+(\d+)\s+token!$/i, en: (m) => `Condition applied to ${m[1]} tokens!` },
    { re: /^Condizione rimossa da\s+(\d+)\s+token!$/i, en: (m) => `Condition removed from ${m[1]} tokens!` },
    { re: /^⚔️ Iniziativa per (.*):\s*(\d+)$/i, en: (m) => `⚔️ Initiative for ${m[1]}: ${m[2]}` },
    { re: /^⚔️ Iniziativa (.*)\s*\((\d+)\):\s*(\d+)$/i, en: (m) => `⚔️ Initiative ${m[1]} (${m[2]}): ${m[3]}` }
];

let currentLang = localStorage.getItem('vtt_lang') || 'it';

// Funzione globale helper per tradurre stringhe dinamiche
window.t = function(key) {
    if (!key) return key;
    if (currentLang === 'en') {
        if (dict[key]) return dict[key];
        const clean = String(key).replace(/:$/, '').trim();
        if (dict[clean]) {
            return dict[clean] + (String(key).endsWith(':') ? ':' : '');
        }
        return translateText(String(key));
    }
    return key;
};

function translateText(original) {
    if (!original || typeof original !== 'string') return original;
    const trimmed = original.trim();
    if (trimmed === '' || trimmed.length <= 1) return original;
    if (/^[0-9\s.,:\-+*/\\()#%€$!?|><=_]+$/.test(trimmed)) return original;

    if (dict[trimmed]) return dict[trimmed];

    // Prova togliendo i due punti finali
    const clean = trimmed.replace(/:$/, '').trim();
    if (dict[clean]) {
        return dict[clean] + (trimmed.endsWith(':') ? ':' : '');
    }

    // Prova decodificando eventuali entità HTML
    if (trimmed.includes('&')) {
        const temp = document.createElement('textarea');
        temp.innerHTML = trimmed;
        const decoded = temp.value;
        if (dict[decoded]) return dict[decoded];
    }

    // Prova pattern dinamici con numeri/nomi
    for (let i = 0; i < dynamicPatterns.length; i++) {
        const m = trimmed.match(dynamicPatterns[i].re);
        if (m) return dynamicPatterns[i].en(m);
    }

    return trimmed;
}

function translateNode(node) {
    if (node.nodeType === 3) { // Text node
        const text = node.nodeValue.trim();
        if (text === '' || text.length <= 1) return;
        if (/^[0-9\s.,:\-+*/\\()#%€$!?|><=_]+$/.test(text)) return;
        
        // Se il testo è stato modificato dinamicamente via JS, aggiorna originalText
        if (!node.originalText || (node.lastTranslatedText && text !== node.lastTranslatedText && text !== node.originalText)) {
            node.originalText = text;
        }
        
        let targetText = node.originalText; // Default Italiano
        
        if (currentLang === 'en') {
            targetText = translateText(node.originalText);
        }
        
        node.lastTranslatedText = targetText;
        if (node.nodeValue.trim() !== targetText) {
            const leading = node.nodeValue.match(/^\s*/)[0];
            const trailing = node.nodeValue.match(/\s*$/)[0];
            node.nodeValue = leading + targetText + trailing;
        }
    } else if (node.nodeType === 1) { // Element node
        if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE') return;

        // Traduzione per elementi <option>
        if (node.tagName === 'OPTION') {
            const optText = node.textContent.trim();
            if (optText) {
                if (!node.originalOptionText || (node.lastTranslatedOptionText && optText !== node.lastTranslatedOptionText && optText !== node.originalOptionText)) {
                    node.originalOptionText = optText;
                }
                let target = node.originalOptionText;
                if (currentLang === 'en') target = translateText(node.originalOptionText);
                node.lastTranslatedOptionText = target;
                if (node.textContent.trim() !== target) {
                    node.textContent = target;
                }
            }
        }
        
        // Traduzione per placeholder
        if (node.hasAttribute('placeholder')) {
            const curPh = node.getAttribute('placeholder');
            if (!node.originalPlaceholder || (node.lastTranslatedPlaceholder && curPh !== node.lastTranslatedPlaceholder && curPh !== node.originalPlaceholder)) {
                node.originalPlaceholder = curPh;
            }
            let target = node.originalPlaceholder;
            if (currentLang === 'en') target = translateText(node.originalPlaceholder);
            node.lastTranslatedPlaceholder = target;
            if (curPh !== target) node.setAttribute('placeholder', target);
        }
        
        // Traduzione per title / tooltip
        if (node.hasAttribute('title')) {
            const curTitle = node.getAttribute('title');
            if (!node.originalTitle || (node.lastTranslatedTitle && curTitle !== node.lastTranslatedTitle && curTitle !== node.originalTitle)) {
                node.originalTitle = curTitle;
            }
            let target = node.originalTitle;
            if (currentLang === 'en') target = translateText(node.originalTitle);
            node.lastTranslatedTitle = target;
            if (curTitle !== target) node.setAttribute('title', target);
        }

        // Traduzione per input buttons / submit
        if (node.tagName === 'INPUT' && (node.type === 'button' || node.type === 'submit')) {
            if (!node.originalValue) node.originalValue = node.value;
            let target = node.originalValue;
            if (currentLang === 'en') target = translateText(node.originalValue);
            if (node.value !== target) node.value = target;
        }

        // Traduzione per elementi marcati con data-i18n
        if (node.hasAttribute('data-i18n')) {
            const key = node.getAttribute('data-i18n');
            if (!node.originalI18n) node.originalI18n = key;
            let target = node.originalI18n;
            if (currentLang === 'en') target = translateText(node.originalI18n);
            
            if (node.children && node.children.length > 0) {
                // Non distruggere elementi figli (es. input, icone) se marcato con data-i18n
                const textChild = Array.from(node.childNodes).find(n => n.nodeType === 3 && n.nodeValue.trim().length > 0);
                if (textChild) {
                    textChild.nodeValue = target;
                }
            } else if (node.textContent.trim() !== target) {
                node.textContent = target;
            }
        }

        // Ricorsione sui figli
        for (let child of node.childNodes) {
            translateNode(child);
        }
    }
}

function applyLanguage() {
    translateNode(document.body);
    
    const btn = document.getElementById('lang-toggle');
    if (btn) {
        btn.innerText = currentLang === 'it' ? '🇮🇹 IT' : '🇬🇧 EN';
        btn.title = currentLang === 'it' ? 'Lingua: Italiano (Clicca per Inglese)' : 'Language: English (Click for Italian)';
    }
}

function toggleLanguage() {
    currentLang = currentLang === 'it' ? 'en' : 'it';
    localStorage.setItem('vtt_lang', currentLang);
    runFullTranslationPass();
}

// ---------------------------------------------------------------------------------------------
// OSSERVATORE DOM A BASSO COSTO
// - Italiano (lingua sorgente dell'interfaccia): l'osservatore non fa NULLA. Prima ripercorreva
//   l'intero document.body a ogni nodo aggiunto (riga chat, tracker, scheda...) senza cambiare niente.
// - Inglese: traduce subito SOLO i nodi appena aggiunti, poi una singola passata completa di sicurezza
//   ~400 ms dopo l'ultima raffica (recupera title/testi modificati senza aggiungere nodi).
// - Le mutazioni generate dalla traduzione stessa vengono scartate con takeRecords(): niente più
//   finestra cieca di 50 ms in cui i nodi aggiunti venivano persi.
// ---------------------------------------------------------------------------------------------
const langStats = { fullPasses: 0, incrementalNodes: 0 };
if (typeof window !== 'undefined') window._vttLangStats = langStats;

let safetyPassTimer = null;
let safetyPassDeadline = 0;

function runFullTranslationPass() {
    if (safetyPassTimer) { clearTimeout(safetyPassTimer); safetyPassTimer = null; }
    applyLanguage();
    langStats.fullPasses++;
    observer.takeRecords();
}

function scheduleSafetyPass() {
    const now = Date.now();
    if (safetyPassTimer) clearTimeout(safetyPassTimer);
    else safetyPassDeadline = now + 1500; // sotto attività continua la passata non slitta oltre 1,5 s
    const delay = Math.min(400, Math.max(0, safetyPassDeadline - now));
    safetyPassTimer = setTimeout(() => {
        safetyPassTimer = null;
        if (currentLang === 'en') runFullTranslationPass();
    }, delay);
}

function translateAddedNode(n) {
    // Testo inserito dentro <option> o dentro un elemento data-i18n: la logica di traduzione
    // (e il ricordo del testo originale italiano) vive sull'elemento genitore.
    if (n.nodeType === 3) {
        const parent = n.parentNode;
        if (parent && parent.nodeType === 1 && (parent.tagName === 'OPTION' || parent.hasAttribute('data-i18n'))) {
            translateNode(parent);
            return;
        }
    }
    translateNode(n);
}

const observer = new MutationObserver((mutations) => {
    if (currentLang !== 'en') return;
    let translated = false;
    for (let i = 0; i < mutations.length; i++) {
        const added = mutations[i].addedNodes;
        for (let j = 0; j < added.length; j++) {
            const n = added[j];
            if ((n.nodeType === 1 || n.nodeType === 3) && n.isConnected) {
                translateAddedNode(n);
                langStats.incrementalNodes++;
                translated = true;
            }
        }
    }
    if (translated) {
        observer.takeRecords();
        scheduleSafetyPass();
    }
});

window.addEventListener('DOMContentLoaded', () => {
    // Se il pulsante #lang-toggle è già presente nell'header compatto di index.html, collegalo subito
    const existingBtn = document.getElementById('lang-toggle');
    if (existingBtn && !existingBtn.onclick) {
        existingBtn.onclick = toggleLanguage;
    }

    // Inserisci pulsante toggle lingua accanto al titolo in index.html (fallback se non presente)
    const title = document.querySelector('#sidebar h2');
    if (title && !document.getElementById('lang-toggle')) {
        const btn = document.createElement('button');
        btn.id = 'lang-toggle';
        btn.style.marginTop = '10px';
        btn.style.display = 'block';
        btn.style.width = '100%';
        btn.style.padding = '6px';
        btn.style.background = '#333';
        btn.style.color = '#fff';
        btn.style.border = '1px solid #666';
        btn.style.borderRadius = '4px';
        btn.style.cursor = 'pointer';
        btn.style.fontWeight = 'bold';
        btn.style.fontSize = '12px';
        btn.onclick = toggleLanguage;
        title.parentNode.insertBefore(btn, title.nextSibling);
    }
    
    // Inserisci pulsante in player.html
    const loginOverlay = document.getElementById('login-overlay');
    if (loginOverlay && !title && !document.getElementById('lang-toggle')) {
        const btn = document.createElement('button');
        btn.id = 'lang-toggle';
        btn.style.position = 'absolute';
        btn.style.top = '20px';
        btn.style.right = '20px';
        btn.style.padding = '6px 12px';
        btn.style.background = '#333';
        btn.style.color = '#fff';
        btn.style.border = '1px solid #ffcc00';
        btn.style.borderRadius = '4px';
        btn.style.cursor = 'pointer';
        btn.style.fontWeight = 'bold';
        btn.style.fontSize = '12px';
        btn.onclick = toggleLanguage;
        loginOverlay.appendChild(btn);
    }

    runFullTranslationPass();
    observer.observe(document.body, { childList: true, subtree: true });
});
