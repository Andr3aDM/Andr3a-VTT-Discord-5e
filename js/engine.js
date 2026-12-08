
Math.easeOutQuad = function (t) {
    return t * (2 - t);
};
class VTTEngine {
    constructor(containerId, isDM = false) {
        this.container = document.getElementById(containerId);
        this.isDM = isDM;
        
        this.workspace = document.createElement('div');
        this.workspace.style.position = 'absolute';
        this.workspace.style.top = '0';
        this.workspace.style.left = '0';
        this.workspace.style.transformOrigin = '0 0';
        this.workspace.style.willChange = 'transform';
        this.workspace.style.backfaceVisibility = 'hidden';
        this.container.appendChild(this.workspace);

        this.layers = {
            bg: this.createCanvas('bg-layer', 0),
            grid: this.createCanvas('grid-layer', 1),
            drawPublic: this.createCanvas('draw-public-layer', 2),
            drawPrivate: this.createCanvas('draw-private-layer', 3),
            tokens: this.createCanvas('tokens-layer', 4),
            tokenEffects: this.createCanvas('token-effects-layer', 5),
            // Parti pulsanti degli anelli (alone colorato + filo bianco): disegnate una volta, la pulsazione
            // e' un'animazione CSS di opacita' eseguita dal browser (GPU) -> zero ridisegni al secondo.
            tokenPulse: this.createCanvas('token-pulse-layer', 5),
            tokenOverlays: this.createCanvas('token-overlays-layer', 6),
            fog: this.createCanvas('fog-layer', 7)
        };

        if (this.isDM) {
            this.layers.fog.style.opacity = '0.55';
        }
        this._setupPulseAnimation();

        this.layers.ui = document.createElement('canvas');
        this.layers.ui.id = 'ui-layer';
        this.layers.ui.style.position = 'absolute';
        this.layers.ui.style.zIndex = 8;
        this.layers.ui.style.top = '0';
        this.layers.ui.style.left = '0';
        this.container.appendChild(this.layers.ui);

        this.ctx = {
            bg: this.layers.bg.getContext('2d'),
            grid: this.layers.grid.getContext('2d'),
            drawPublic: this.layers.drawPublic.getContext('2d'),
            drawPrivate: this.layers.drawPrivate.getContext('2d'),
            tokens: this.layers.tokens.getContext('2d'),
            tokenEffects: this.layers.tokenEffects.getContext('2d'),
            tokenPulse: this.layers.tokenPulse.getContext('2d'),
            tokenOverlays: this.layers.tokenOverlays.getContext('2d'),
            fog: this.layers.fog.getContext('2d'),
            ui: this.layers.ui.getContext('2d')
        };

        this.offsetX = 0;
        this.offsetY = 0;
        this.scale = 1;

        this.mapImage = null;
        this.grid = { size: 100, color: '#000000', opacity: 1, glow: 'none', offsetX: 0, offsetY: 0 };
        this._dirtyTokenRects = [];
        this._dirtyEffectRects = [];
        this._dirtyOverlayRects = [];
        this._fogStateAll = 'full';
        this._fogHitData = null;
        
        this.tokens = [];
        this.pings = [];
        this.notes = [];
        this.shapes = []; // AoE shapes
        this.publicStrokes = [];
        this.privateStrokes = [];
        this.ruler = null;
        this.initiative = null;
        this.selectedTokenId = null;
        this.selectedTokens = new Set();
        this.lasso = null;
        this.selectedShapeId = null;
        this._tokenLayerRenderPending = false;

        window.addEventListener('resize', () => this.resizeUI());
        this.resizeUI();
    }

    // Pulsazione degli anelli via CSS: stessa forma della vecchia pulse = (sin(now/200)+1)/2 (periodo ~1257 ms,
    // opacita' 0.75 -> 1 -> 0.75). Animazione CSS standard di opacita': Chrome, Edge, Firefox, Safari iOS/macOS,
    // Android. Il ritardo negativo allinea la fase all'orologio, cosi' il cambio colore (AoE multiple) cade al minimo.
    _setupPulseAnimation() {
        const PERIOD = 2 * Math.PI * 200;
        this._pulsePeriodMs = PERIOD;
        if (!document.getElementById('vtt-pulse-style')) {
            const st = document.createElement('style');
            st.id = 'vtt-pulse-style';
            st.textContent = '@keyframes vttTokenPulse { 0% { opacity: 0.75; } 50% { opacity: 1; } 100% { opacity: 0.75; } }';
            (document.head || document.documentElement).appendChild(st);
        }
        const minPhase = (1.5 * Math.PI) * 200; // istante (mod periodo) in cui la vecchia pulse valeva 0
        const delay = -(((Date.now() - minPhase) % PERIOD) + PERIOD) % PERIOD;
        const c = this.layers.tokenPulse;
        c.style.animation = `vttTokenPulse ${Math.round(PERIOD)}ms ease-in-out ${Math.round(delay)}ms infinite`;
        c.style.willChange = 'opacity';
    }

    createCanvas(id, zIndex) {
        const canvas = document.createElement('canvas');
        canvas.id = id;
        canvas.style.position = 'absolute';
        canvas.style.zIndex = zIndex;
        canvas.style.top = '0';
        canvas.style.left = '0';
        canvas.style.pointerEvents = 'none';
        this.workspace.appendChild(canvas);
        return canvas;
    }

    resizeUI() {
        const w = this.container.clientWidth;
        const h = this.container.clientHeight;
        this.layers.ui.width = w;
        this.layers.ui.height = h;
        this.renderUI();
    }

    ensureLayerSize(key) {
        if (!this.mapImage || !this.layers[key]) return;
        const w = this.mapImage.width;
        const h = this.mapImage.height;
        if (this.layers[key].width !== w || this.layers[key].height !== h) {
            this.layers[key].width = w;
            this.layers[key].height = h;
        }
    }

    clearDirtyRects(ctx, rects, fallbackW, fallbackH) {
        if (!ctx) return;
        if (rects && rects.length > 0) {
            for (let i = 0; i < rects.length; i++) {
                const r = rects[i];
                ctx.clearRect(r.x, r.y, r.w, r.h);
            }
            rects.length = 0;
        }
    }

    setMap(img) {
        this.mapImage = img;
        const w = img.width;
        const h = img.height;
        
        for (const key in this.layers) {
            if (key === 'ui') continue;
            // Allocazione pigra (1x1) per i layer di disegno libero finché non ci sono tratti/note (risparmia centinaia di MB su mappe 4K/8K!)
            if (key === 'drawPrivate') {
                const hasPriv = this.isDM && ((this.privateStrokes && this.privateStrokes.length > 0) || (this.notes && this.notes.length > 0));
                this.layers[key].width = hasPriv ? w : 1;
                this.layers[key].height = hasPriv ? h : 1;
                continue;
            }
            if (key === 'drawPublic') {
                const hasPub = this.publicStrokes && this.publicStrokes.length > 0;
                this.layers[key].width = hasPub ? w : 1;
                this.layers[key].height = hasPub ? h : 1;
                continue;
            }
            this.layers[key].width = w;
            this.layers[key].height = h;
        }
        
        this._bgDrawn = false;
        this._lastGridSig = null;
        this._lastDrawSig = null;
        this._dirtyTokenRects = [];
        this._dirtyEffectRects = [];
        this._dirtyOverlayRects = [];

        this.fitToScreen();
        if (this.pendingFogImage) {
            this.applyFogImage(this.pendingFogImage);
            this.pendingFogImage = null;
        } else if (!this.isDM && this._lastAppliedFogBase64) {
            this.applyFogImage(this._lastAppliedFogBase64);
        } else {
            this.resetFog();
        }
        this.renderAll();
    }

    fitToScreen() {
        if (!this.mapImage) return;
        const w = this.container.clientWidth;
        const h = this.container.clientHeight;
        
        this.scale = Math.max(w / this.mapImage.width, h / this.mapImage.height);
        this.offsetX = (w - (this.mapImage.width * this.scale)) / 2;
        this.offsetY = (h - (this.mapImage.height * this.scale)) / 2;
        this.updateWorkspaceTransform();
    }

    updateWorkspaceTransform() {
        this.workspace.style.transform = `translate3d(${this.offsetX}px, ${this.offsetY}px, 0px) scale(${this.scale})`;
    }

    renderViewport() {
        if (!this.mapImage) return;
        this.updateWorkspaceTransform();
        this.renderUI();
    }

    renderTokensLayer() {
        this._tokenLayerRenderPending = false;
        if (!this.mapImage) return;
        const w = this.mapImage.width;
        const h = this.mapImage.height;
        if (w > 0 && h > 0) {
            this.clearDirtyRects(this.ctx.tokens, this._dirtyTokenRects, w, h);
            this.renderShapes();
            this.renderTokens();
            this.updateTokensInShapes();
        }
        this.renderTokenEffects();
        this.renderTokenOverlays();
        this.renderUI();
    }

    // Aggiunge un punto alla scia del laser. Scia di 5 s invariata, ma: coordinate arrotondate (meta' dei byte
    // per punto nel LASER_SYNC), nessun punto se il mouse si e' mosso meno di ~3 px sullo schermo, massimo 300 punti.
    // Misura 13/11/2026 (misura_scenari.js, G): 5 s di laser = ~260 punti e 16 KB inviati ogni 40-50 ms.
    addLaserPoint(laser, x, y) {
        if (!laser || !Array.isArray(laser.points)) return false;
        const pts = laser.points;
        const last = pts[pts.length - 1];
        const minDist = 3 / (this.scale || 1);
        if (last && Math.abs(last.x - x) < minDist && Math.abs(last.y - y) < minDist) return false;
        pts.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, t: Date.now() });
        if (pts.length > 300) pts.splice(0, pts.length - 300);
        return true;
    }

    // Ridisegno completo al massimo una volta per frame (spostamento griglia, ecc.)
    requestRenderAll() {
        if (this._renderAllPending) return;
        this._renderAllPending = true;
        requestAnimationFrame(() => {
            this._renderAllPending = false;
            this.renderAll();
        });
    }

    // Disegno a mano libera: aggiunge SOLO l'ultimo segmento del tratto sul suo livello, invece di ridisegnare
    // tutti i tratti della mappa a ogni movimento. Colori pieni + estremi arrotondati: risultato identico al
    // tratto intero. Il ridisegno completo resta al rilascio. Misura 13/11 (scenario E): ~14 ms/mossa con 200 tratti.
    appendStrokeSegment(layerKey, stroke) {
        if (!this.mapImage || !stroke || !Array.isArray(stroke.points) || stroke.points.length < 2) return;
        const layer = this.layers[layerKey];
        const ctx = this.ctx[layerKey];
        if (!layer || !ctx) return;
        // Livello ancora 1x1 (allocazione pigra): il primo ridisegno completo lo porta a misura mappa
        if (layer.width !== this.mapImage.width || layer.height !== this.mapImage.height) {
            this.renderDrawings();
            return;
        }
        const n = stroke.points.length;
        const a = stroke.points[n - 2], b = stroke.points[n - 1];
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeStyle = stroke.color;
        ctx.lineWidth = stroke.width;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
    }

    requestTokenLayerRender() {
        if (this._tokenLayerRenderPending) return;
        this._tokenLayerRenderPending = true;
        requestAnimationFrame(() => {
            this._tokenLayerRenderPending = false;
            this.renderTokensLayer();
        });
    }

    renderAll() {
        if (!this.mapImage) return;
        this.updateWorkspaceTransform();
        const w = this.mapImage.width;
        const h = this.mapImage.height;
        if (w === 0 || h === 0) return;

        // Disegna la mappa statica solo quando cambia
        if (!this._bgDrawn) {
            this.ctx.bg.clearRect(0, 0, w, h);
            this.ctx.bg.drawImage(this.mapImage, 0, 0);
            this._bgDrawn = true;
        }

        // Opacità griglia istantanea accelerata via GPU compositor (zero redraw necessario per variazioni di opacità!)
        const gridOpacity = (this.grid.opacity !== undefined && this.grid.opacity !== null) ? Number(this.grid.opacity) : 1;
        const clampedOpacity = Math.max(0, Math.min(1, isNaN(gridOpacity) ? 1 : gridOpacity));
        if (this.layers.grid.style.opacity !== String(clampedOpacity)) {
            this.layers.grid.style.opacity = String(clampedOpacity);
        }

        // Ridisegna la griglia solo se i parametri geometrici/colore sono cambiati
        const gridSig = `${this.grid.size}_${this.grid.color}_${this.grid.glow}_${this.grid.offsetX || 0}_${this.grid.offsetY || 0}_${w}_${h}`;
        if (this._lastGridSig !== gridSig) {
            this.ctx.grid.clearRect(0, 0, w, h);
            this.renderGrid();
            this._lastGridSig = gridSig;
        }

        // Ridisegna i tratti a mano libera e i pin solo se effettivamente modificati
        const pubLen = this.publicStrokes ? this.publicStrokes.length : 0;
        const pubLastPts = pubLen > 0 && this.publicStrokes[pubLen - 1].points ? this.publicStrokes[pubLen - 1].points.length : 0;
        const privLen = this.privateStrokes ? this.privateStrokes.length : 0;
        const privLastPts = privLen > 0 && this.privateStrokes[privLen - 1].points ? this.privateStrokes[privLen - 1].points.length : 0;
        const notesSig = (this.isDM && this.notes && this.notes.length > 0)
            ? this.notes.map(n => `${Math.round(n.x)},${Math.round(n.y)}`).join(';')
            : '';
        const drawSig = `${pubLen}:${pubLastPts}_${privLen}:${privLastPts}_${notesSig}_${w}_${h}`;
        if (this._lastDrawSig !== drawSig) {
            this.renderDrawings();
            this._lastDrawSig = drawSig;
        }

        this.clearDirtyRects(this.ctx.tokens, this._dirtyTokenRects, w, h);

        this.renderShapes(); // Draw AoE before tokens
        this.renderTokens();
        this.updateTokensInShapes();
        this.renderTokenEffects();
        this.renderTokenOverlays();
        this.renderUI();
    }

    clearAll() {
        const w = this.mapImage ? this.mapImage.width : 0;
        const h = this.mapImage ? this.mapImage.height : 0;
        if(w === 0) return;

        this.ctx.grid.clearRect(0, 0, w, h);
        this.ctx.tokens.clearRect(0, 0, w, h);
        if (this.ctx.tokenEffects) this.ctx.tokenEffects.clearRect(0, 0, w, h);
        if (this.ctx.tokenOverlays) this.ctx.tokenOverlays.clearRect(0, 0, w, h);
        if (this.layers.drawPublic.width > 1) this.ctx.drawPublic.clearRect(0, 0, w, h);
        if (this.layers.drawPrivate.width > 1) this.ctx.drawPrivate.clearRect(0, 0, w, h);
        this._dirtyTokenRects = [];
        this._dirtyEffectRects = [];
        this._dirtyOverlayRects = [];
        this._lastDrawSig = null;
    }

    renderGrid() {
        const ctx = this.ctx.grid;
        if (this.grid.size <= 0) return;
        
        ctx.strokeStyle = this.grid.color;
        ctx.lineWidth = 1;

        if (this.grid.glow !== 'none') {
            ctx.shadowColor = this.grid.glow === 'white' ? 'white' : 'black';
            ctx.shadowBlur = 4;
        } else {
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
        }

        ctx.beginPath();
        
        const offsetX = this.grid.offsetX || 0;
        const offsetY = this.grid.offsetY || 0;
        
        let startX = offsetX % this.grid.size;
        if (startX > 0) startX -= this.grid.size;

        for (let x = startX; x <= this.mapImage.width; x += this.grid.size) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, this.mapImage.height);
        }
        
        let startY = offsetY % this.grid.size;
        if (startY > 0) startY -= this.grid.size;

        for (let y = startY; y <= this.mapImage.height; y += this.grid.size) {
            ctx.moveTo(0, y);
            ctx.lineTo(this.mapImage.width, y);
        }
        ctx.stroke();
    }

    renderShapes() {
        const ctx = this.ctx.tokens; 
        this.shapes.forEach(shape => {
            if (!this.isDM && shape.visible === false) return;

            const pixelsPerFoot = this.grid.size / 5;
            const sizePx = Math.max(0.1, shape.sizeFt * pixelsPerFoot);
            const widthPx = ((shape.widthFt || 5) * pixelsPerFoot);
            const ext = Math.ceil(Math.max(sizePx, widthPx) + 16);
            this._dirtyTokenRects.push({
                x: Math.floor(shape.x - ext),
                y: Math.floor(shape.y - ext),
                w: ext * 2,
                h: ext * 2
            });
            const isHiddenDM = this.isDM && shape.visible === false;
            
            ctx.save();
            ctx.translate(shape.x, shape.y);
            ctx.rotate(shape.angle * Math.PI / 180);
            
            if (isHiddenDM) {
                ctx.globalAlpha = 0.55;
                ctx.setLineDash([7, 5]);
            }
            ctx.fillStyle = shape.color + (isHiddenDM ? '44' : '66'); // semi-transparent
            ctx.strokeStyle = shape.color;
            ctx.lineWidth = isHiddenDM ? 2.5 : 2;

            ctx.beginPath();
            if (shape.type === 'circle') {
                ctx.arc(0, 0, sizePx, 0, Math.PI * 2);
            } else if (shape.type === 'cone') {
                const halfAngle = Math.atan(0.5); 
                ctx.moveTo(0, 0);
                ctx.arc(0, 0, sizePx, -halfAngle, halfAngle, false);
                ctx.closePath();
            } else if (shape.type === 'line') {
                const widthFt = shape.widthFt || 5;
                const halfWidth = (widthFt / 2) * pixelsPerFoot;
                ctx.rect(0, -halfWidth, sizePx, halfWidth * 2);
            } else if (shape.type === 'square') {
                ctx.rect(-sizePx/2, -sizePx/2, sizePx, sizePx);
            }
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        });
    }

    renderShapeHandles(targetCtx) {
        const ctx = targetCtx || this.ctx.tokenEffects || this.ctx.tokens;
        if (!this.shapes || this.shapes.length === 0) return;

        this.shapes.forEach(shape => {
            if (!this.isDM && shape.visible === false) return;

            // Se la sagoma è in nebbia di guerra per i player, sparisce completamente!
            if (!this.isDM && this.isPointInFog(shape.x, shape.y)) return;

            const isMyShape = shape.owner && shape.owner === this.localPlayerName;
            const canControl = this.isDM || isMyShape;
            const isSelected = this.isDM ? (this.selectedShapeId === shape.id) : (window.editingPlayerShape && window.editingPlayerShape.id === shape.id);
            const hasTimer = shape.durationRounds !== undefined && shape.durationRounds !== null && Number(shape.durationRounds) > 0;
            const roundsLeft = shape.roundsLeft !== undefined ? shape.roundsLeft : shape.durationRounds;
            const isHiddenDM = this.isDM && shape.visible === false;

            // Se ha il timer: visibile a tutti (DM e Players)!
            // Se permanente: visibile solo se canControl (DM o proprietario) per mantenere la mappa pulita per gli altri player
            if (!hasTimer && !canControl) return;

            this._dirtyEffectRects.push({
                x: Math.floor(shape.x - 105),
                y: Math.floor(shape.y - 60),
                w: 210,
                h: 110
            });

            ctx.save();
            ctx.translate(shape.x, shape.y);

            if (hasTimer) {
                // Badge con clessidra e contatore turni: ⏳ 3 (o 🙈 ⏳ 3 se nascosta al DM)
                const text = isHiddenDM ? `🙈 ⏳ ${roundsLeft}` : `⏳ ${roundsLeft}`;
                ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
                const textMetrics = ctx.measureText(text);
                const padX = 8;
                const pillH = 24;
                const pillW = Math.max(38, Math.round(textMetrics.width + padX * 2));
                const rx = -pillW / 2;
                const ry = -pillH / 2;
                const pillRadius = Math.round(pillH / 2);

                // 1. Ombra esterna netta sopra qualsiasi token/sfondo
                ctx.save();
                ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
                ctx.shadowBlur = 6;
                ctx.shadowOffsetY = 1.5;

                // 2. Sfondo solido scuro per leggibilità perfetta
                ctx.beginPath();
                if (ctx.roundRect) {
                    ctx.roundRect(rx, ry, pillW, pillH, pillRadius);
                } else {
                    ctx.rect(rx, ry, pillW, pillH);
                }
                ctx.fillStyle = isSelected ? '#003747' : (isHiddenDM ? '#2a1038' : '#141414');
                ctx.fill();
                ctx.restore();

                // 3. Bordo marcato con colore sagoma (o ciano evidenziato se selezionata)
                ctx.beginPath();
                if (ctx.roundRect) {
                    ctx.roundRect(rx, ry, pillW, pillH, pillRadius);
                } else {
                    ctx.rect(rx, ry, pillW, pillH);
                }
                ctx.strokeStyle = isSelected ? '#00ffff' : (isHiddenDM ? '#ba68c8' : (shape.color || '#ff5722'));
                ctx.lineWidth = isSelected ? 2.5 : 2;
                ctx.stroke();

                // 4. Testo centrato nitido e ben leggibile
                ctx.fillStyle = '#ffffff';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(text, 0, 1);

                // 5. Se controllabile, indicatore di rotazione
                if (canControl) {
                    ctx.rotate(shape.angle * Math.PI / 180);
                    ctx.fillStyle = isSelected ? '#00ffff' : '#ffffff';
                    ctx.fillRect(pillW / 2 + 1, -2, 7, 4);
                }
            } else if (canControl) {
                // Sagoma PERMANENTE: classico bottone circolare con tacca di rotazione
                // Disegnato su layer 5 sopra i token (raggio 13px, diametro 26px)
                const r = 13;
                ctx.save();
                ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
                ctx.shadowBlur = 5;
                ctx.shadowOffsetY = 1;
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.fillStyle = isSelected ? '#00ffff' : (isHiddenDM ? '#38154c' : '#ffffff');
                ctx.fill();
                ctx.restore();

                ctx.strokeStyle = isSelected ? '#007799' : (isHiddenDM ? '#ba68c8' : '#000000');
                ctx.lineWidth = 2;
                ctx.stroke();

                ctx.save();
                ctx.rotate(shape.angle * Math.PI / 180);
                ctx.fillStyle = isHiddenDM ? '#ba68c8' : '#000000';
                ctx.fillRect(0, -2.5, 17, 5);
                ctx.restore();

                if (isHiddenDM) {
                    ctx.font = '12px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('🙈', 0, 1);
                }
            }

            ctx.restore();
        });
    }

    hexToRgba(hexOrColor, alpha = 1) {
        if (!hexOrColor) return `rgba(255, 87, 34, ${alpha})`;
        if (hexOrColor.startsWith('rgba')) {
            return hexOrColor.replace(/[\d\.]+\)$/, `${alpha})`);
        }
        if (hexOrColor.startsWith('rgb')) {
            return hexOrColor.replace('rgb', 'rgba').replace(')', `, ${alpha})`);
        }
        let c = hexOrColor.replace('#', '').trim();
        if (c.length === 3) c = c.split('').map(x => x + x).join('');
        if (c.length >= 6) {
            const num = parseInt(c.slice(0, 6), 16);
            if (!isNaN(num)) {
                const r = (num >> 16) & 255;
                const g = (num >> 8) & 255;
                const b = num & 255;
                return `rgba(${r}, ${g}, ${b}, ${alpha})`;
            }
        }
        return `rgba(255, 87, 34, ${alpha})`;
    }

    isTokenInShape(token, shape, pixelsPerFoot) {
        if (!token || !shape) return false;
        const sizePx = (shape.sizeFt || 15) * pixelsPerFoot;
        
        // Tolleranza geometrica interna: evita falsi positivi quando l'AoE sfiora solo il filo del quadretto
        const inset = 2; // Tolleranza di 2px: esclude filo griglia e micropixel, attiva appena sborda nel quadretto
        const tX = token.x + inset;
        const tY = token.y + inset;
        const tW = Math.max(1, (token.width || 50) - inset * 2);
        const tH = Math.max(1, (token.height || 50) - inset * 2);
        const tMaxX = tX + tW;
        const tMaxY = tY + tH;
        
        // 1. Cerchio / Sfera
        if (shape.type === 'circle') {
            const cx = Math.max(tX, Math.min(shape.x, tMaxX));
            const cy = Math.max(tY, Math.min(shape.y, tMaxY));
            return ((shape.x - cx) ** 2 + (shape.y - cy) ** 2) <= sizePx * sizePx;
        }
        
        // 2. Quadrato (Cubo) / Linea (Rettangolo Orientato)
        if (shape.type === 'square' || shape.type === 'line') {
            const isLine = shape.type === 'line';
            const halfWidth = isLine ? (((shape.widthFt || 5) / 2) * pixelsPerFoot) : (sizePx / 2);
            const minL_X = isLine ? 0 : -sizePx / 2;
            const maxL_X = isLine ? sizePx : sizePx / 2;
            const minL_Y = -halfWidth;
            const maxL_Y = halfWidth;
            
            const shapeAngle = shape.angle || 0;
            const rad = -shapeAngle * Math.PI / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            
            const toLocal = (px, py) => {
                const dx = px - shape.x;
                const dy = py - shape.y;
                return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
            };
            
            const c1 = toLocal(tX, tY);
            const c2 = toLocal(tMaxX, tY);
            const c3 = toLocal(tMaxX, tMaxY);
            const c4 = toLocal(tX, tMaxY);
            
            const minLX = Math.min(c1.x, c2.x, c3.x, c4.x);
            const maxLX = Math.max(c1.x, c2.x, c3.x, c4.x);
            if (maxLX < minL_X || minLX > maxL_X) return false;
            
            const minLY = Math.min(c1.y, c2.y, c3.y, c4.y);
            const maxLY = Math.max(c1.y, c2.y, c3.y, c4.y);
            if (maxLY < minL_Y || minLY > maxL_Y) return false;
            
            // Verifica separazione sugli assi del mondo
            const wrad = shapeAngle * Math.PI / 180;
            const wcos = Math.cos(wrad);
            const wsin = Math.sin(wrad);
            const toWorld = (lx, ly) => ({
                x: shape.x + lx * wcos - ly * wsin,
                y: shape.y + lx * wsin + ly * wcos
            });
            
            const sc1 = toWorld(minL_X, minL_Y);
            const sc2 = toWorld(maxL_X, minL_Y);
            const sc3 = toWorld(maxL_X, maxL_Y);
            const sc4 = toWorld(minL_X, maxL_Y);
            
            const minWX = Math.min(sc1.x, sc2.x, sc3.x, sc4.x);
            const maxWX = Math.max(sc1.x, sc2.x, sc3.x, sc4.x);
            if (maxWX < tX || minWX > tMaxX) return false;
            
            const minWY = Math.min(sc1.y, sc2.y, sc3.y, sc4.y);
            const maxWY = Math.max(sc1.y, sc2.y, sc3.y, sc4.y);
            if (maxWY < tY || minWY > tMaxY) return false;
            
            return true;
        }
        
        // 3. Cono
        if (shape.type === 'cone') {
            const cx = Math.max(tX, Math.min(shape.x, tMaxX));
            const cy = Math.max(tY, Math.min(shape.y, tMaxY));
            if ((shape.x - cx)**2 + (shape.y - cy)**2 > sizePx * sizePx) return false;
            
            if (shape.x >= tX && shape.x <= tMaxX && shape.y >= tY && shape.y <= tMaxY) return true;
            
            const shapeAngleRad = (shape.angle || 0) * Math.PI / 180;
            const halfAngle = Math.atan(0.5);
            
            const testPoints = [
                { x: tX, y: tY },
                { x: tMaxX, y: tY },
                { x: tMaxX, y: tMaxY },
                { x: tX, y: tMaxY },
                { x: tX + tW / 2, y: tY + tH / 2 },
                { x: tX + tW / 2, y: tY },
                { x: tX + tW / 2, y: tMaxY },
                { x: tX, y: tY + tH / 2 },
                { x: tMaxX, y: tY + tH / 2 }
            ];
            
            for (let i = 0; i < testPoints.length; i++) {
                const pt = testPoints[i];
                const dSq = (pt.x - shape.x)**2 + (pt.y - shape.y)**2;
                if (dSq <= sizePx * sizePx) {
                    const a = Math.atan2(pt.y - shape.y, pt.x - shape.x);
                    let diff = (a - shapeAngleRad + Math.PI * 3) % (Math.PI * 2) - Math.PI;
                    if (Math.abs(diff) <= halfAngle) return true;
                }
            }
            
            function segIntersectsBox(x0, y0, x1, y1, minX, minY, maxX, maxY) {
                let dx = x1 - x0, dy = y1 - y0;
                let p = [-dx, dx, -dy, dy];
                let q = [x0 - minX, maxX - x0, y0 - minY, maxY - y0];
                let u1 = 0, u2 = 1;
                for (let i = 0; i < 4; i++) {
                    if (p[i] === 0) {
                        if (q[i] < 0) return false;
                    } else {
                        let t = q[i] / p[i];
                        if (p[i] < 0) { if (t > u2) return false; if (t > u1) u1 = t; }
                        else { if (t < u1) return false; if (t < u2) u2 = t; }
                    }
                }
                return true;
            }
            
            const a1 = shapeAngleRad - halfAngle;
            const a2 = shapeAngleRad + halfAngle;
            if (segIntersectsBox(shape.x, shape.y, shape.x + Math.cos(a1) * sizePx, shape.y + Math.sin(a1) * sizePx, tX, tY, tMaxX, tMaxY)) return true;
            if (segIntersectsBox(shape.x, shape.y, shape.x + Math.cos(a2) * sizePx, shape.y + Math.sin(a2) * sizePx, tX, tY, tMaxX, tMaxY)) return true;
            
            return false;
        }
        
        return false;
    }

    updateTokensInShapes() {
        if (!this.tokens || this.tokens.length === 0) {
            if (this._tokensWithAoE && this._tokensWithAoE.size > 0) {
                this._tokensWithAoE.clear();
            }
            return;
        }
        
        if (!this._tokensWithAoE) {
            this._tokensWithAoE = new Map();
        } else {
            this._tokensWithAoE.clear();
        }
        
        const pixelsPerFoot = (this.grid && this.grid.size ? this.grid.size : 50) / 5;
        
        const activeShapes = (this.shapes || []).filter(s => {
            if (!this.isDM && !s.visible) return false;
            return s.highlightTokens !== false;
        });

        const activeTokenAuras = this.tokens.filter(t => {
            if (!this.isDM && !t.visible) return false;
            return t.aura && t.aura.active && t.aura.sizePx > 0 && t.aura.highlightTokens !== false;
        });
        
        if (activeShapes.length === 0 && activeTokenAuras.length === 0) return;
        
        const precomputedAuras = [];
        for (let i = 0; i < activeTokenAuras.length; i++) {
            const st = activeTokenAuras[i];
            const size = st.width || (this.grid ? this.grid.size : 50);
            precomputedAuras.push({
                id: st.id,
                cx: st.x + size / 2,
                cy: st.y + size / 2,
                radiusSq: st.aura.sizePx * st.aura.sizePx,
                color: st.aura.color || '#ffff00'
            });
        }
        
        this.tokens.forEach(token => {
            if (!this.isDM && !token.visible) return;
            const colors = [];

            // 1. Sagome AoE sulla mappa
            activeShapes.forEach(shape => {
                if (this.isTokenInShape(token, shape, pixelsPerFoot)) {
                    colors.push(shape.color || '#ff5722');
                }
            });

            // 2. Aure mobili emanate da altri token
            // Tolleranza geometrica: evita falso positivo sul filo della griglia
            const inset = 2; // Tolleranza di 2px: esclude filo griglia e micropixel, attiva appena sborda nel quadretto
            const tX = token.x + inset;
            const tY = token.y + inset;
            const tMaxX = token.x + token.width - inset;
            const tMaxY = token.y + token.height - inset;

            for (let i = 0; i < precomputedAuras.length; i++) {
                const pa = precomputedAuras[i];
                if (pa.id === token.id) continue;
                const cx = Math.max(tX, Math.min(pa.cx, tMaxX));
                const cy = Math.max(tY, Math.min(pa.cy, tMaxY));
                const dx = pa.cx - cx;
                const dy = pa.cy - cy;
                if ((dx * dx + dy * dy) <= pa.radiusSq) {
                    colors.push(pa.color);
                }
            }

            if (colors.length > 0) {
                this._tokensWithAoE.set(token.id, colors);
            }
        });
    }

    renderTokens() {
        const ctx = this.ctx.tokens;
        
        // Draw Auras first so they are under tokens
        this.tokens.forEach(token => {
            if (!this.isDM && !token.visible) return;
            
            const px = token.x;
            const py = token.y;
            const sizePx = token.width;
            
            if (token.aura && token.aura.active && token.aura.sizePx > 0) {
                const auraRadius = token.aura.sizePx;
                const ext = Math.ceil(auraRadius + 6);
                const cx = px + sizePx / 2;
                const cy = py + sizePx / 2;
                this._dirtyTokenRects.push({
                    x: Math.floor(cx - ext),
                    y: Math.floor(cy - ext),
                    w: ext * 2,
                    h: ext * 2
                });
                ctx.beginPath();
                ctx.arc(cx, cy, auraRadius, 0, Math.PI * 2);
                ctx.fillStyle = token.aura.color + '33'; // 20% opacity
                ctx.fill();
                ctx.strokeStyle = token.aura.color;
                ctx.lineWidth = 2;
                ctx.stroke();
            }
        });

        // Draw Tokens
        this.tokens.forEach(token => {
            if (!this.isDM && !token.visible) return;

            this._dirtyTokenRects.push({
                x: Math.floor(token.x - 16),
                y: Math.floor(token.y - 16),
                w: Math.ceil(token.width + 32),
                h: Math.ceil(token.height + 32)
            });

            if (token.imageObj) {
                if (this.isDM && !token.visible) {
                    ctx.globalAlpha = 0.5;
                } else {
                    ctx.globalAlpha = 1.0;
                }
                ctx.drawImage(token.imageObj, token.x, token.y, token.width, token.height);
                ctx.globalAlpha = 1.0;
                
                // Draw Aura if enabled
                const style = this.hpDisplayStyle || 'bar';
                if (style === 'aura' || style === 'both') {
                    if (this.isDM || token.hpVisibleToPlayers !== false) {
                        if (token.hpMax && token.hpMax > 0 && token.hpCurrent !== undefined && token.hpCurrent !== null && token.hpCurrent > 0) {
                            const percent = Math.max(0, Math.min(1, token.hpCurrent / token.hpMax));
                            if (percent < 1.0) {
                                let barColor = '#4caf50';
                                if (percent <= 0.66 && percent > 0.33) barColor = '#ffeb3b';
                                else if (percent <= 0.33) barColor = '#f44336';
                                
                                if (!this.tintCanvas) {
                                    this.tintCanvas = document.createElement('canvas');
                                    this.tintCanvas.width = 512;
                                    this.tintCanvas.height = 512;
                                    this.tintCtx = this.tintCanvas.getContext('2d');
                                }
                                const tw = Math.min(token.width, 512);
                                const th = Math.min(token.height, 512);
                                this.tintCtx.globalCompositeOperation = 'source-over';
                                this.tintCtx.clearRect(0, 0, tw, th);
                                this.tintCtx.drawImage(token.imageObj, 0, 0, tw, th);
                                this.tintCtx.globalCompositeOperation = 'source-in';
                                this.tintCtx.fillStyle = barColor;
                                this.tintCtx.fillRect(0, 0, tw, th);
                                this.tintCtx.globalCompositeOperation = 'source-over';
                                
                                ctx.save();
                                ctx.globalAlpha = 0.38;
                                ctx.drawImage(this.tintCanvas, 0, 0, tw, th, token.x, token.y, token.width, token.height);
                                ctx.restore();
                            }
                        }
                    }
                }
            } else {
                // Fallback elegante se il token non ha un file immagine (es. generato via codice o pedina rapida)
                const cx = token.x + token.width / 2;
                const cy = token.y + token.height / 2;
                const r = Math.max(8, Math.min(token.width, token.height) / 2 - 3);

                ctx.save();
                if (this.isDM && !token.visible) ctx.globalAlpha = 0.5;

                ctx.beginPath();
                ctx.arc(cx, cy, r, 0, Math.PI * 2);
                ctx.fillStyle = token.color || '#37474f';
                ctx.fill();
                ctx.lineWidth = 3;
                ctx.strokeStyle = '#ffffff';
                ctx.shadowColor = 'rgba(0,0,0,0.6)';
                ctx.shadowBlur = 6;
                ctx.stroke();

                // Velatura per token fallback se feriti e stile Alone abilitato
                const styleFallback = this.hpDisplayStyle || 'bar';
                if ((styleFallback === 'aura' || styleFallback === 'both') && (this.isDM || token.hpVisibleToPlayers !== false)) {
                    if (token.hpMax && token.hpMax > 0 && token.hpCurrent !== undefined && token.hpCurrent !== null && token.hpCurrent > 0) {
                        const percent = Math.max(0, Math.min(1, token.hpCurrent / token.hpMax));
                        if (percent < 1.0) {
                            let fbBarColor = '#4caf50';
                            if (percent <= 0.66 && percent > 0.33) fbBarColor = '#ffeb3b';
                            else if (percent <= 0.33) fbBarColor = '#f44336';
                            ctx.beginPath();
                            ctx.arc(cx, cy, r, 0, Math.PI * 2);
                            ctx.fillStyle = fbBarColor;
                            ctx.globalAlpha = 0.38;
                            ctx.fill();
                            ctx.globalAlpha = (this.isDM && !token.visible) ? 0.5 : 1.0;
                        }
                    }
                }

                ctx.shadowBlur = 0;
                ctx.fillStyle = '#ffffff';
                ctx.font = `bold ${Math.round(r * 0.9)}px sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const initial = (token.name || '?').trim().charAt(0).toUpperCase();
                ctx.fillText(initial, cx, cy);
                ctx.restore();
            }

            // Teschio Morte (HP <= 0)
            if (token.hpCurrent !== undefined && token.hpCurrent !== null && token.hpCurrent !== "" && parseFloat(token.hpCurrent) <= 0) {
                ctx.font = `bold ${token.width * 0.7}px Arial`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = '#ff3333';
                ctx.strokeStyle = 'black';
                ctx.lineWidth = Math.max(2, token.width * 0.05);
                const skullX = token.x + token.width / 2;
                const skullY = token.y + token.height / 2;
                ctx.strokeText('💀', skullX, skullY);
                ctx.fillText('💀', skullX, skullY);
            }
        });
    }

    renderTokenOverlays() {
        if (!this.mapImage || !this.ctx.tokenOverlays) return;
        const ctx = this.ctx.tokenOverlays;
        this.clearDirtyRects(ctx, this._dirtyOverlayRects, this.layers.tokenOverlays.width, this.layers.tokenOverlays.height);
        this.tokens.forEach(token => {
            if (!this.isDM && !token.visible) return;
            const condCount = (token.conditions ? token.conditions.length : 0) + (token.condition && token.condition.active ? 1 : 0) + 1;
            const ringExt = Math.ceil(token.width / 2 + 36 + condCount * 22);
            const hExt = Math.max(ringExt, Math.ceil(token.width / 2 + 140));
            const vExt = Math.max(ringExt, Math.ceil(token.height / 2 + 40));
            const cx = token.x + token.width / 2;
            const cy = token.y + token.height / 2;
            this._dirtyOverlayRects.push({
                x: Math.floor(cx - hExt),
                y: Math.floor(cy - vExt),
                w: hExt * 2,
                h: vExt * 2
            });
            this.drawTokenOverlays(ctx, token);
        });
    }

    isPointInFog(worldX, worldY) {
        if (!this.mapImage || !this.layers.fog) return false;
        const fw = this.layers.fog.width;
        const fh = this.layers.fog.height;
        if (worldX < 0 || worldY < 0 || worldX >= fw || worldY >= fh) return false;
        if (this._fogStateAll === 'full') return true;
        if (this._fogStateAll === 'clear') return false;
        if (this._fogHitData && fw > 0 && fh > 0) {
            const hx = Math.min(255, Math.max(0, Math.floor((worldX / fw) * 256)));
            const hy = Math.min(255, Math.max(0, Math.floor((worldY / fh) * 256)));
            return this._fogHitData[(hy * 256 + hx) * 4 + 3] > 25;
        }
        try {
            const pixel = this.ctx.fog.getImageData(Math.floor(worldX), Math.floor(worldY), 1, 1).data;
            return pixel[3] > 25;
        } catch (e) {
            return false;
        }
    }

    // Firma leggera di cio' che gli anelli mostrano (turno corrente + bersagli AoE con colori).
    _effectsSignature() {
        let sig = '';
        const I = this.initiative;
        if (I && I.active && I.participants && I.participants.length > 0) {
            const cp = I.participants[I.currentTurnIndex];
            sig += 'T' + (cp && cp.tokenId);
        }
        if (this._tokensWithAoE && this._tokensWithAoE.size > 0) {
            this._tokensWithAoE.forEach((cols, id) => { sig += '|' + id + ':' + (cols && cols.join ? cols.join(',') : ''); });
        }
        return sig;
    }

    renderTokenEffects() {
        if (!this.mapImage || !this.ctx.tokenEffects) return;
        this._lastEffectsSig = this._effectsSignature();
        const ctx = this.ctx.tokenEffects;
        const pctx = this.ctx.tokenPulse;
        this.clearDirtyRects(ctx, this._dirtyEffectRects, this.layers.tokenEffects.width, this.layers.tokenEffects.height);
        if (!this._dirtyPulseRects) this._dirtyPulseRects = [];
        this.clearDirtyRects(pctx, this._dirtyPulseRects, this.layers.tokenPulse.width, this.layers.tokenPulse.height);
        if (this._pulseColorTimer) { clearTimeout(this._pulseColorTimer); this._pulseColorTimer = null; }
        let needsColorCycle = false;

        let hasActiveInitiative = (this.initiative && this.initiative.active && this.initiative.participants.length > 0);
        let turnToken = null;
        if (hasActiveInitiative) {
            const currentParticipant = this.initiative.participants[this.initiative.currentTurnIndex];
            if (currentParticipant && currentParticipant.isToken && currentParticipant.tokenId) {
                const t = this.tokens.find(tok => tok.id === currentParticipant.tokenId);
                if (t && (this.isDM || t.visible)) {
                    turnToken = t;
                }
            }
        }

        const hasAoEHighlights = this._tokensWithAoE && this._tokensWithAoE.size > 0;
        if (!turnToken && !hasAoEHighlights) {
            this.renderShapeHandles(ctx);
            return;
        }

        const now = Date.now();
        const pulse = 1; // la pulsazione ora e' l'opacita' CSS del layer tokenPulse (0.75 -> 1)

            // Raccogli tutti i token che necessitano di anelli
            const tokensWithRings = new Set();
            if (turnToken) tokensWithRings.add(turnToken);
            if (hasAoEHighlights) {
                const tokenMap = new Map();
                for (let i = 0; i < this.tokens.length; i++) {
                    tokenMap.set(this.tokens[i].id, this.tokens[i]);
                }
                this._tokensWithAoE.forEach((colors, tokenId) => {
                    const tok = tokenMap.get(tokenId);
                    if (tok && (this.isDM || tok.visible)) {
                        tokensWithRings.add(tok);
                    }
                });
            }

            const useFastNeon = true; // 100% Fast Hardware Neon: zero GPU blur, zero CPU spike, ventole silenziose!

            tokensWithRings.forEach(token => {
                const cx = token.x + token.width / 2;
                const cy = token.y + token.height / 2;
                const R = token.width / 2;
                const ringBoxHalf = Math.ceil(R + 20);
                const ringBox = {
                    x: Math.floor(cx - ringBoxHalf),
                    y: Math.floor(cy - ringBoxHalf),
                    w: ringBoxHalf * 2,
                    h: ringBoxHalf * 2
                };
                this._dirtyEffectRects.push(ringBox);
                this._dirtyPulseRects.push({ x: ringBox.x, y: ringBox.y, w: ringBox.w, h: ringBox.h });
                const isCurrentTurn = (turnToken && turnToken.id === token.id);
                const aoeColors = (this._tokensWithAoE && this._tokensWithAoE.get(token.id)) || null;

                // 1. AURA ESTERNA: AoE (se presente) - Subito dopo il token, raggio R + 4
                if (aoeColors && aoeColors.length > 0) {
                    let aoeColor = aoeColors[0];
                    if (aoeColors.length > 1) {
                        needsColorCycle = true;
                        const cycleIndex = Math.floor((now / 200 - Math.PI * 1.5) / (2 * Math.PI));
                        const safeIndex = ((cycleIndex % aoeColors.length) + aoeColors.length) % aoeColors.length;
                        aoeColor = aoeColors[safeIndex];
                    }
                    const r_aoe = R + 4;
                    ctx.save();

                    // Livello 1: Sottile contorno scuro per contrasto su qualsiasi sfondo/mappa
                    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
                    ctx.lineWidth = 6;
                    ctx.beginPath();
                    ctx.arc(cx, cy, r_aoe, 0, Math.PI * 2);
                    ctx.stroke();

                    if (useFastNeon) {
                        pctx.strokeStyle = this.hexToRgba(aoeColor, 0.35);
                        pctx.lineWidth = 9;
                        pctx.beginPath();
                        pctx.arc(cx, cy, r_aoe, 0, Math.PI * 2);
                        pctx.stroke();

                        ctx.strokeStyle = this.hexToRgba(aoeColor, 0.85);
                        ctx.lineWidth = 4.5;
                        ctx.beginPath();
                        ctx.arc(cx, cy, r_aoe, 0, Math.PI * 2);
                        ctx.stroke();
                    } else {
                        const aoeAlpha = 0.75 + pulse * 0.25;
                        ctx.strokeStyle = this.hexToRgba(aoeColor, aoeAlpha);
                        ctx.lineWidth = 4.5;
                        ctx.shadowColor = aoeColor;
                        ctx.shadowBlur = 10 + pulse * 6;
                        ctx.beginPath();
                        ctx.arc(cx, cy, r_aoe, 0, Math.PI * 2);
                        ctx.stroke();
                    }

                    if (!useFastNeon) {
                        ctx.shadowColor = '#ffffff';
                        ctx.shadowBlur = 4;
                    }
                    pctx.strokeStyle = 'rgba(255, 255, 255, 1)';
                    pctx.lineWidth = 1.6;
                    pctx.beginPath();
                    pctx.arc(cx, cy, r_aoe, 0, Math.PI * 2);
                    pctx.stroke();

                    ctx.restore();
                }

                // 2. AURA INTERNA: Turno Iniziativa (se è il suo turno) - Leggermente interno al bordo, raggio R - 3
                if (isCurrentTurn) {
                    const r_turn = Math.max(1, R - 3);
                    ctx.save();

                    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
                    ctx.lineWidth = 5;
                    ctx.beginPath();
                    ctx.arc(cx, cy, r_turn, 0, Math.PI * 2);
                    ctx.stroke();

                    if (useFastNeon) {
                        pctx.strokeStyle = 'rgba(0, 255, 0, 0.35)';
                        pctx.lineWidth = 7.5;
                        pctx.beginPath();
                        pctx.arc(cx, cy, r_turn, 0, Math.PI * 2);
                        pctx.stroke();

                        ctx.strokeStyle = `rgba(0, 255, 0, 0.85)`;
                        ctx.lineWidth = 3.5;
                        ctx.beginPath();
                        ctx.arc(cx, cy, r_turn, 0, Math.PI * 2);
                        ctx.stroke();
                    } else {
                        const turnAlpha = 0.75 + pulse * 0.25;
                        ctx.strokeStyle = `rgba(0, 255, 0, ${turnAlpha})`;
                        ctx.lineWidth = 3.5;
                        ctx.shadowColor = '#00ff00';
                        ctx.shadowBlur = 8 + pulse * 4;
                        ctx.beginPath();
                        ctx.arc(cx, cy, r_turn, 0, Math.PI * 2);
                        ctx.stroke();
                    }

                    if (!useFastNeon) {
                        ctx.shadowColor = '#ffffff';
                        ctx.shadowBlur = 3;
                    }
                    pctx.strokeStyle = 'rgba(255, 255, 255, 1)';
                    pctx.lineWidth = 1.3;
                    pctx.beginPath();
                    pctx.arc(cx, cy, r_turn, 0, Math.PI * 2);
                    pctx.stroke();

                    ctx.restore();
                }

            });

        // Token in piu' AoE di colori diversi: l'anello alterna i colori. Si ridisegna solo al prossimo cambio
        // colore (circa ogni 1,26 s, al minimo della pulsazione), non 30 volte al secondo.
        if (needsColorCycle) {
            const P = this._pulsePeriodMs || (2 * Math.PI * 200);
            const minPhase = (1.5 * Math.PI) * 200;
            const toNext = P - ((((Date.now() - minPhase) % P) + P) % P) + 5;
            this._pulseColorTimer = setTimeout(() => { this._pulseColorTimer = null; this.renderTokenEffects(); }, toNext);
        }

        // 4. BADGE E MANIGLIE AoE: Disegnati su layer tokenEffects (livello 5)
        // Più in alto dei token (livello 4), MA sotto la nebbia (livello 6)!
        this.renderShapeHandles(ctx);
    }

    isTokenControlledByLocalPlayer(token) {
        if (!token) return false;
        if (typeof window.isTokenOwnedByLocalPlayer === 'function') {
            if (window.isTokenOwnedByLocalPlayer(token)) return true;
        }
        const myName = String(this.localPlayerName || (typeof network !== 'undefined' && network ? network.playerName : '') || '').trim().toLowerCase();
        if (!myName) return false;
        if (Array.isArray(token.owners) && token.owners.length > 0) {
            if (token.owners.some(o => String(o).trim().toLowerCase() === myName)) return true;
        }
        if (token.owner && typeof token.owner === 'string' && token.owner.trim().toLowerCase() === myName) {
            return true;
        }
        if ((token.isEvocation || token.category === 'evocazioni') && token.evokerName && String(token.evokerName).trim().toLowerCase() === myName) {
            return true;
        }
        return false;
    }

    drawTokenOverlays(ctx, token) {
        if (!this.isDM && !token.visible) return;
        
        const px = token.x;
        const py = token.y;
        const sizePx = token.width;
            
            // 1. Targhetta con Nome (ALL'INTERNO del token, ZONA ALTA)
            const displayName = token.name || (token.originalName ? token.originalName.replace(/\.[^/.]+$/, "") : '');
            const nameVis = token.nameVisibility || 'all'; // 'all', 'dm', 'hidden'
            const canShowName = this.isDM ? (nameVis !== 'hidden') : (nameVis === 'all');

            if (canShowName && displayName) {
                ctx.save();
                
                // Calcolo dinamico dimensione testo per massima leggibilità
                let fontSize = (token.width >= 90) ? 14 : 13;
                ctx.font = `bold ${fontSize}px Arial`;
                const measuredNameW = ctx.measureText(displayName).width;
                const maxBadgeW = Math.max(token.width - 4, Math.min(token.width + 60, Math.ceil(measuredNameW + 16)));
                const badgeH = 18;
                const badgeW = maxBadgeW;
                const badgeX = Math.round(token.x + (token.width - badgeW) / 2);
                const badgeY = token.y + 2; // In cima, dentro al riquadro

                // Sfondo barra superiore
                const isDMOnly = (this.isDM && nameVis === 'dm');
                ctx.fillStyle = isDMOnly ? 'rgba(45, 15, 60, 0.92)' : 'rgba(0, 0, 0, 0.82)';

                ctx.beginPath();
                if (ctx.roundRect) {
                    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 3);
                } else {
                    ctx.rect(badgeX, badgeY, badgeW, badgeH);
                }
                ctx.fill();

                ctx.strokeStyle = isDMOnly ? '#ba68c8' : 'rgba(255, 255, 255, 0.3)';
                ctx.lineWidth = 1;
                ctx.stroke();

                const maxTextW = badgeW - 6;
                if (token._cachedDisplayName !== displayName || token._cachedBadgeW !== badgeW) {
                    let fSize = fontSize;
                    ctx.font = `bold ${fSize}px Arial`;
                    while (ctx.measureText(displayName).width > maxTextW && fSize > 9) {
                        fSize--;
                        ctx.font = `bold ${fSize}px Arial`;
                    }
                    token._cachedDisplayName = displayName;
                    token._cachedBadgeW = badgeW;
                    token._cachedFontSize = fSize;
                }
                fontSize = token._cachedFontSize || fontSize;
                ctx.font = `bold ${fontSize}px Arial`;

                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';

                // Contorno nero marcato per renderlo chiarissimo
                ctx.strokeStyle = 'black';
                ctx.lineWidth = 3.5;
                ctx.strokeText(displayName, token.x + token.width / 2, badgeY + badgeH / 2 + 1);

                ctx.fillStyle = isDMOnly ? '#f3e5f5' : '#ffffff';
                ctx.fillText(displayName, token.x + token.width / 2, badgeY + badgeH / 2 + 1);
                ctx.restore();

                // Sottotitolo per evocazioni: "✦ di [Nome Evocatore]" (CHIARO, GRANDE E AD ALTO CONTRASTO)
                if (token.evokerName || (token.category === 'evocazioni' && token.owner)) {
                    const evoker = token.evokerName || token.owner;
                    const tLeft = (token.durationRounds !== undefined && Number(token.durationRounds) > 0)
                        ? (token.roundsLeft !== undefined ? token.roundsLeft : token.durationRounds)
                        : null;
                    const subText = tLeft !== null ? `✦ di ${evoker} (⏳${tLeft}r)` : `✦ di ${evoker}`;
                    ctx.save();
                    
                    let subFontSize = (token.width >= 90) ? 12.5 : 11.5;
                    ctx.font = `bold ${subFontSize}px Arial, sans-serif`;
                    if (token._cachedSubText !== subText || token._cachedSubTokenW !== token.width) {
                        const measuredW = ctx.measureText(subText).width;
                        const subH = (token.width >= 90) ? 18 : 16;
                        const maxSubW = Math.max(token.width + 80, 220);
                        token._cachedSubW = Math.min(maxSubW, Math.max(Math.round(token.width * 0.85), Math.ceil(measuredW + 18)));
                        token._cachedSubH = subH;
                        token._cachedSubText = subText;
                        token._cachedSubTokenW = token.width;
                    }
                    const subW = token._cachedSubW;
                    const subH = token._cachedSubH || ((token.width >= 90) ? 18 : 16);
                    const subX = Math.round(token.x + (token.width - subW) / 2);
                    const subY = badgeY + badgeH + 2;

                    ctx.fillStyle = 'rgba(12, 10, 22, 0.94)';
                    ctx.beginPath();
                    if (ctx.roundRect) {
                        ctx.roundRect(subX, subY, subW, subH, 3.5);
                    } else {
                        ctx.rect(subX, subY, subW, subH);
                    }
                    ctx.fill();

                    // Bordo dorato/viola luminoso
                    ctx.strokeStyle = '#b388ff';
                    ctx.lineWidth = 1.2;
                    ctx.stroke();

                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    
                    // Contorno nero marcato 3.5px per massima chiarezza e contrasto
                    ctx.strokeStyle = '#000000';
                    ctx.lineWidth = 3.5;
                    ctx.strokeText(subText, token.x + token.width / 2, subY + subH / 2 + 0.5);
                    
                    // Testo ORO LUMINOSO / AMBRA (#ffe082) - sempre nitido e perfettamente leggibile sia per GM che per Player!
                    ctx.fillStyle = '#ffe082';
                    ctx.fillText(subText, token.x + token.width / 2, subY + subH / 2 + 0.5);
                    ctx.restore();
                }
            }

            // 2. Health Bar (ZONA BASSA)
            const isControlledByMe = !this.isDM && this.isTokenControlledByLocalPlayer(token);
            const showDetailedHp = this.isDM || isControlledByMe;
            const hpStyle = this.hpDisplayStyle || 'bar';
            const showBar = isControlledByMe || hpStyle === 'bar' || hpStyle === 'both';
            let customHpBarHeight = null;
            
            if (showBar && token.hpMax && token.hpMax > 0) {
                if (showDetailedHp || token.hpVisibleToPlayers !== false) {
                    if (typeof window !== 'undefined' && window.systemManager && typeof window.systemManager.drawTokenHpBar === 'function') {
                        const customRes = window.systemManager.drawTokenHpBar(ctx, token, {
                            showDetailedHp, isDM: this.isDM, isControlledByMe, hpStyle
                        });
                        if (customRes && customRes.handled) {
                            customHpBarHeight = customRes.barHeight || (showDetailedHp ? 20 : 12);
                        }
                    }
                }
            }

            if (customHpBarHeight === null && showBar && token.hpMax && token.hpMax > 0) {
                if (showDetailedHp || token.hpVisibleToPlayers !== false) {
                    const hpMax = token.hpMax;
                    const hpCurr = token.hpCurrent || 0;
                    const hpTemp = Math.max(0, parseInt(token.hpTemp) || (token.pcSheet && parseInt(token.pcSheet.hpTemp)) || 0);
                    const percent = Math.max(0, Math.min(1, hpCurr / hpMax));
                    
                    let barColor = '#9e9e9e'; // Grigiastra (morto)
                    if (percent > 0) {
                        if (percent > 0.66) barColor = '#4caf50'; // Verde
                        else if (percent > 0.33) barColor = '#ffeb3b'; // Gialla
                        else barColor = '#f44336'; // Rossa
                    }
                    if (percent >= 1.0) barColor = '#00bcd4'; // Celeste
                    
                    const barHeight = showDetailedHp ? 16 : 10;
                    const barY = token.y + token.height - barHeight - 3;
                    
                    const text = hpTemp > 0 ? `${hpCurr}/${hpMax} (+${hpTemp})` : `${hpCurr}/${hpMax}`;
                    const fontSize = Math.max(10, Math.min(12, Math.round(barHeight * 0.72)));
                    ctx.font = `bold ${fontSize}px Arial, sans-serif`;
                    const textW = ctx.measureText(text).width;
                    
                    // Capsula compatta ed agile: larghezza calibrata per ospitare comodamente gli HP
                    const desiredW = showDetailedHp ? Math.round(textW + 20) : Math.round(Math.min(token.width * 0.55, 60));
                    const maxBarW = Math.max(30, hpTemp > 0 ? token.width + 12 : token.width - 4);
                    const barWidth = Math.min(Math.max(desiredW, showDetailedHp ? 50 : 36), maxBarW);
                    const barX = Math.round(token.x + (token.width - barWidth) / 2);
                    const barRadius = Math.round(barHeight / 2);
                    
                    ctx.save();
                    // 1. Sfondo scuro della capsula con leggera ombra
                    ctx.save();
                    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
                    ctx.shadowBlur = 4;
                    ctx.shadowOffsetY = 1;
                    ctx.beginPath();
                    if (ctx.roundRect) {
                        ctx.roundRect(barX, barY, barWidth, barHeight, barRadius);
                    } else {
                        ctx.rect(barX, barY, barWidth, barHeight);
                    }
                    ctx.fillStyle = 'rgba(18, 18, 18, 0.88)';
                    ctx.fill();
                    ctx.restore();
                    
                    // 2. Clip per il riempimento progressivo arrotondato ai bordi + indicatore blu PV Temp
                    ctx.save();
                    ctx.beginPath();
                    if (ctx.roundRect) {
                        ctx.roundRect(barX, barY, barWidth, barHeight, barRadius);
                    } else {
                        ctx.rect(barX, barY, barWidth, barHeight);
                    }
                    ctx.clip();
                    
                    if (hpTemp > 0) {
                        const totalEffectiveMax = Math.max(hpMax, hpCurr + hpTemp);
                        const tempRatio = Math.max(0.18, Math.min(0.65, hpTemp / totalEffectiveMax));
                        const tempWidth = Math.max(8, Math.round(barWidth * tempRatio));
                        const maxNormalWidth = Math.max(0, barWidth - tempWidth);
                        const fillWidth = Math.min(maxNormalWidth, Math.round(barWidth * percent));
                        if (fillWidth > 0) {
                            ctx.fillStyle = barColor;
                            ctx.fillRect(barX, barY, fillWidth, barHeight);
                        }
                        ctx.fillStyle = '#2979ff';
                        ctx.fillRect(barX + fillWidth, barY, tempWidth, barHeight);
                    } else {
                        const fillWidth = showDetailedHp ? (barWidth * percent) : (barWidth * percent);
                        if (fillWidth > 0) {
                            ctx.fillStyle = barColor;
                            ctx.fillRect(barX, barY, fillWidth, barHeight);
                        }
                    }
                    ctx.restore();
                    
                    // 3. Bordo sottile di rifinitura per la capsula (azzurro/blu vivo se ha PV Temp!)
                    ctx.beginPath();
                    if (ctx.roundRect) {
                        ctx.roundRect(barX, barY, barWidth, barHeight, barRadius);
                    } else {
                        ctx.rect(barX, barY, barWidth, barHeight);
                    }
                    ctx.strokeStyle = hpTemp > 0 ? '#00e5ff' : 'rgba(0, 0, 0, 0.75)';
                    ctx.lineWidth = hpTemp > 0 ? 2 : 1.5;
                    ctx.stroke();
                    
                    // 4. Testo HP centrato (DM View + Personaggio del Giocatore e le sue Evocazioni!)
                    if (showDetailedHp) {
                        ctx.fillStyle = '#ffffff';
                        ctx.font = `bold ${fontSize}px Arial, sans-serif`;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'middle';
                        ctx.strokeStyle = '#000000';
                        ctx.lineWidth = 2.5;
                        ctx.strokeText(text, token.x + token.width / 2, barY + barHeight / 2 + 0.5);
                        ctx.fillText(text, token.x + token.width / 2, barY + barHeight / 2 + 0.5);
                    }
                    ctx.restore();
                }
            }

            // 3. Draw Conditions IN PRIMO PIANO (sopra a nome e barra PV!)
            let rawConditions = [];
            if (token.conditions && token.conditions.length > 0) {
                rawConditions = token.conditions.slice();
            } else if (token.condition && token.condition.active) {
                rawConditions = [token.condition];
            }

            // Se il token ha un'Aura a tempo attiva o una Durata Token attiva, aggiungi il relativo badge
            const hasAuraTimer = token.aura && token.aura.active && token.aura.durationRounds > 0;
            const auraRoundsLeft = hasAuraTimer ? (token.aura.roundsLeft !== undefined ? token.aura.roundsLeft : token.aura.durationRounds) : null;
            const hasEvokerSubtitle = (canShowName && displayName) && !!(token.evokerName || (token.category === 'evocazioni' && token.owner));
            const hasTokenTimer = !hasEvokerSubtitle && token.durationRounds !== undefined && Number(token.durationRounds) > 0;
            const tokenRoundsLeft = hasTokenTimer ? (token.roundsLeft !== undefined ? token.roundsLeft : token.durationRounds) : null;

            let activeConditions = rawConditions.slice();
            if (hasAuraTimer) {
                activeConditions.unshift({
                    text: `⏳ ${auraRoundsLeft}`,
                    color: token.aura.color || '#ffee58',
                    isAuraTimer: true
                });
            }
            if (hasTokenTimer) {
                activeConditions.unshift({
                    text: `⏳ ${tokenRoundsLeft}r`,
                    color: '#b388ff',
                    isAuraTimer: true
                });
            }
            
            if (activeConditions.length > 0) {
                const cx = px + sizePx/2;
                const cy = py + sizePx/2;
                let style = this.conditionDisplayStyle || 'concentric';
                if (token.isEvocation || token.category === 'evocazioni') {
                    style = 'pills';
                }
                const ringConditions = activeConditions.filter(c => !c.isAuraTimer);
                
                // A) Anelli Concentrici / Spicchi (con Cache Offscreen per fluidità assoluta e zero lag!)
                if ((style === 'concentric' || style === 'segmented') && ringConditions.length > 0) {
                    const cacheKey = `${style}_${sizePx}_` + ringConditions.map(c => `${c.text || ''}|${c.color || ''}`).join(';');
                    const maxRingRadius = (style === 'concentric')
                        ? (sizePx / 2 + 10 + ((ringConditions.length - 1) * 20))
                        : (sizePx / 2 + 10);
                    const halfSide = Math.ceil(maxRingRadius + 22);
                    const side = halfSide * 2;

                    if (token._condRingCacheKey !== cacheKey || !token._condRingCacheCanvas) {
                        if (!token._condRingCacheCanvas) {
                            token._condRingCacheCanvas = document.createElement('canvas');
                        }
                        token._condRingCacheCanvas.width = side;
                        token._condRingCacheCanvas.height = side;
                        const rCtx = token._condRingCacheCanvas.getContext('2d');
                        rCtx.clearRect(0, 0, side, side);
                        rCtx.save();
                        rCtx.translate(halfSide, halfSide);

                        if (style === 'concentric') {
                            ringConditions.forEach((cond, index) => {
                                const condRadius = sizePx / 2 + 10 + (index * 20);
                                rCtx.beginPath();
                                rCtx.arc(0, 0, condRadius, 0, Math.PI * 2);
                                rCtx.strokeStyle = cond.color;
                                rCtx.lineWidth = 4;
                                rCtx.stroke();

                                let text = (cond.text || "CONDIZIONE").toUpperCase() + "  •  ";
                                rCtx.font = `bold 16px Arial`;
                                rCtx.fillStyle = "white";
                                rCtx.strokeStyle = "black";
                                rCtx.lineWidth = 3;
                                rCtx.textBaseline = "middle";
                                rCtx.textAlign = "center";

                                const textWidth = rCtx.measureText(text).width;
                                const circumference = 2 * Math.PI * condRadius;
                                let repeats = Math.floor(circumference / (textWidth + 15));
                                if (repeats < 1) repeats = 1;
                                const arcPerRepeat = (2 * Math.PI) / repeats;

                                for (let r = 0; r < repeats; r++) {
                                    let currentAngle = -Math.PI / 2 + r * arcPerRepeat;
                                    for (let i = 0; i < text.length; i++) {
                                        const char = text[i];
                                        const charWidth = rCtx.measureText(char).width;
                                        const angle = charWidth / condRadius;
                                        rCtx.save();
                                        rCtx.rotate(currentAngle + angle / 2);
                                        rCtx.translate(0, -condRadius);
                                        rCtx.strokeText(char, 0, 0);
                                        rCtx.fillText(char, 0, 0);
                                        rCtx.restore();
                                        currentAngle += angle;
                                    }
                                }
                            });
                        } else if (style === 'segmented') {
                            const condRadius = sizePx / 2 + 10;
                            const numConds = ringConditions.length;
                            const arcLen = (2 * Math.PI) / numConds;

                            for (let i = 0; i < numConds; i++) {
                                rCtx.beginPath();
                                rCtx.arc(0, 0, condRadius, i * arcLen, (i + 1) * arcLen);
                                rCtx.strokeStyle = ringConditions[i].color;
                                rCtx.lineWidth = 4;
                                rCtx.stroke();
                            }

                            let text = ringConditions.map(c => (c.text || "").toUpperCase()).join(" • ") + " • ";
                            rCtx.font = `bold 16px Arial`;
                            rCtx.fillStyle = "white";
                            rCtx.strokeStyle = "black";
                            rCtx.lineWidth = 3;
                            rCtx.textBaseline = "middle";
                            rCtx.textAlign = "center";

                            const textWidth = rCtx.measureText(text).width;
                            const circumference = 2 * Math.PI * condRadius;
                            let repeats = Math.floor(circumference / (textWidth + 15));
                            if (repeats < 1) repeats = 1;
                            const arcPerRepeat = (2 * Math.PI) / repeats;

                            for (let r = 0; r < repeats; r++) {
                                let currentAngle = -Math.PI / 2 + r * arcPerRepeat;
                                for (let i = 0; i < text.length; i++) {
                                    const char = text[i];
                                    const charWidth = rCtx.measureText(char).width;
                                    const angle = charWidth / condRadius;
                                    rCtx.save();
                                    rCtx.rotate(currentAngle + angle / 2);
                                    rCtx.translate(0, -condRadius);
                                    rCtx.strokeText(char, 0, 0);
                                    rCtx.fillText(char, 0, 0);
                                    rCtx.restore();
                                    currentAngle += angle;
                                }
                            }
                        }
                        rCtx.restore();
                        token._condRingCacheKey = cacheKey;
                        token._condRingCacheHalf = halfSide;
                    }

                    const hSide = token._condRingCacheHalf || halfSide;
                    ctx.drawImage(token._condRingCacheCanvas, Math.round(cx - hSide), Math.round(cy - hSide));
                }

                // B) Pillole con Nome (es. [ Prono ]) - Ancorate sopra la vita / sotto il nome
                if (style === 'pills') {
                    const hasHpBar = (showDetailedHp || hpStyle === 'bar' || hpStyle === 'both') && 
                                     token.hpMax && token.hpMax > 0 && 
                                     (showDetailedHp || token.hpVisibleToPlayers !== false);
                    const barHeight = (customHpBarHeight !== null) ? customHpBarHeight : (showDetailedHp ? 16 : 10);
                    const barTopY = hasHpBar ? (py + sizePx - barHeight - 3) : (py + sizePx - 2);

                    const canShowName = (this.isDM || token.nameVisibleToPlayers !== false) && token.name && token.name.trim() !== '';
                    const nameBottomY = canShowName ? (py + 21) : (py + 2);

                    const pillH = Math.max(16, Math.min(22, Math.round(sizePx * 0.20)));
                    const fontSize = Math.max(9, Math.min(12, Math.round(pillH * 0.58)));
                    ctx.font = `bold ${fontSize}px Arial, sans-serif`;

                    const formatTitleCase = (str) => {
                        if (!str) return 'Condizione';
                        if (String(str).startsWith('⏳')) return String(str);
                        return str.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
                    };

                    const pillItems = activeConditions.map(cond => {
                        let labelText = formatTitleCase(cond.text || cond.type);
                        if (!cond.isAuraTimer) {
                            const cRounds = cond.roundsLeft !== undefined ? cond.roundsLeft : cond.durationRounds;
                            if (cRounds !== undefined && cRounds !== null && Number(cRounds) > 0) {
                                labelText += ` ⏳${cRounds}`;
                            }
                        }
                        const textW = ctx.measureText(labelText).width;
                        const padX = Math.max(6, Math.round(pillH * 0.35));
                        const w = Math.round(textW + (padX * 2));
                        return { cond, text: labelText, w };
                    });

                    // Distribuzione delle righe:
                    // Riga Bassa (sopra barra PV): condizioni 1 e 2
                    // Riga Alta (sotto targhetta nome): condizioni 3 e 4
                    let bottomRow = [];
                    let topRow = [];

                    if (pillItems.length === 1) {
                        bottomRow = [pillItems[0]];
                    } else if (pillItems.length === 2) {
                        // Se due condizioni lunghe eccedono eccessivamente la larghezza del token, le dividiamo
                        if ((pillItems[0].w + pillItems[1].w + 4) > (sizePx * 1.35) && sizePx < 90) {
                            bottomRow = [pillItems[0]];
                            topRow = [pillItems[1]];
                        } else {
                            bottomRow = [pillItems[0], pillItems[1]];
                        }
                    } else if (pillItems.length === 3) {
                        bottomRow = [pillItems[0], pillItems[1]];
                        topRow = [pillItems[2]];
                    } else {
                        // 4 o più
                        bottomRow = [pillItems[0], pillItems[1]];
                        topRow = [pillItems[2], pillItems[3]];
                    }

                    const bottomRowY = barTopY - pillH - 4;
                    const topRowY = nameBottomY + 1;

                    const drawPillRow = (items, rowY) => {
                        if (!items || items.length === 0) return;
                        const gap = 3;
                        const totalW = items.reduce((sum, it) => sum + it.w, 0) + ((items.length - 1) * gap);
                        let startX = px + (sizePx / 2) - (totalW / 2);

                        ctx.save();
                        items.forEach(item => {
                            const pillX = Math.round(startX);
                            const pillW = item.w;
                            const pillRadius = Math.round(pillH / 2);

                            // 1. Ombra esterna netta
                            ctx.save();
                            ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
                            ctx.shadowBlur = 4;
                            ctx.shadowOffsetY = 1;

                            // 2. Sfondo scuro compatto
                            ctx.beginPath();
                            if (ctx.roundRect) {
                                ctx.roundRect(pillX, rowY, pillW, pillH, pillRadius);
                            } else {
                                ctx.rect(pillX, rowY, pillW, pillH);
                            }
                            ctx.fillStyle = '#141414';
                            ctx.fill();
                            ctx.restore();

                            // 3. Bordo vivo con colore della condizione
                            ctx.beginPath();
                            if (ctx.roundRect) {
                                ctx.roundRect(pillX, rowY, pillW, pillH, pillRadius);
                            } else {
                                ctx.rect(pillX, rowY, pillW, pillH);
                            }
                            ctx.strokeStyle = item.cond.color || '#ff9800';
                            ctx.lineWidth = 2.2;
                            ctx.stroke();

                            // 4. Testo nitido centrato ad alto contrasto
                            ctx.font = `bold ${fontSize}px Arial, sans-serif`;
                            ctx.textAlign = 'center';
                            ctx.textBaseline = 'middle';
                            
                            ctx.strokeStyle = '#000000';
                            ctx.lineWidth = 2.5;
                            ctx.strokeText(item.text, pillX + (pillW / 2), rowY + (pillH / 2) + 0.5);

                            ctx.fillStyle = '#ffffff';
                            ctx.fillText(item.text, pillX + (pillW / 2), rowY + (pillH / 2) + 0.5);

                            startX += pillW + gap;
                        });
                        ctx.restore();
                    };

                    drawPillRow(bottomRow, bottomRowY);
                    drawPillRow(topRow, topRowY);
                } else {
                    // Se lo stile condizioni è concentric o segmented, mostra comunque le pillole dei timer (Token, Aura o Condizioni a tempo) sopra la barra PV
                    const timedBadges = [];
                    if (hasTokenTimer) {
                        timedBadges.push({ label: `⏳ ${tokenRoundsLeft}r`, color: '#b388ff' });
                    }
                    if (hasAuraTimer) {
                        timedBadges.push({ label: `⏳ ${auraRoundsLeft}`, color: token.aura.color || '#ffee58' });
                    }
                    ringConditions.forEach(cond => {
                        const cRounds = cond.roundsLeft !== undefined ? cond.roundsLeft : cond.durationRounds;
                        if (cRounds !== undefined && cRounds !== null && Number(cRounds) > 0) {
                            timedBadges.push({ label: `⏳ ${cRounds}`, color: cond.color || '#00bcd4' });
                        }
                    });

                    if (timedBadges.length > 0) {
                        const hasHpBar = (showDetailedHp || hpStyle === 'bar' || hpStyle === 'both') && 
                                         token.hpMax && token.hpMax > 0 && 
                                         (showDetailedHp || token.hpVisibleToPlayers !== false);
                        const barHeight = showDetailedHp ? 16 : 10;
                        const barTopY = hasHpBar ? (py + sizePx - barHeight - 3) : (py + sizePx - 2);
                        const pillH = Math.max(16, Math.min(22, Math.round(sizePx * 0.20)));
                        const fontSize = Math.max(9, Math.min(12, Math.round(pillH * 0.58)));
                        ctx.font = `bold ${fontSize}px Arial, sans-serif`;
                        const padX = Math.max(6, Math.round(pillH * 0.35));
                        const gap = 3;

                        const items = timedBadges.map(b => {
                            const w = Math.round(ctx.measureText(b.label).width + (padX * 2));
                            return { ...b, w };
                        });
                        const totalW = items.reduce((s, it) => s + it.w, 0) + ((items.length - 1) * gap);
                        let startX = px + (sizePx / 2) - (totalW / 2);
                        const pillY = barTopY - pillH - 1;
                        const pillRadius = Math.round(pillH / 2);

                        items.forEach(it => {
                            const pillX = Math.round(startX);
                            const pillW = it.w;

                            ctx.save();
                            ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
                            ctx.shadowBlur = 4;
                            ctx.shadowOffsetY = 1;

                            ctx.beginPath();
                            if (ctx.roundRect) ctx.roundRect(pillX, pillY, pillW, pillH, pillRadius);
                            else ctx.rect(pillX, pillY, pillW, pillH);
                            ctx.fillStyle = '#141414';
                            ctx.fill();
                            ctx.restore();

                            ctx.beginPath();
                            if (ctx.roundRect) ctx.roundRect(pillX, pillY, pillW, pillH, pillRadius);
                            else ctx.rect(pillX, pillY, pillW, pillH);
                            ctx.strokeStyle = it.color;
                            ctx.lineWidth = 2.2;
                            ctx.stroke();

                            ctx.font = `bold ${fontSize}px Arial, sans-serif`;
                            ctx.textAlign = 'center';
                            ctx.textBaseline = 'middle';
                            ctx.strokeStyle = '#000000';
                            ctx.lineWidth = 2.5;
                            ctx.strokeText(it.label, pillX + (pillW / 2), pillY + (pillH / 2) + 0.5);
                            ctx.fillStyle = '#ffffff';
                            ctx.fillText(it.label, pillX + (pillW / 2), pillY + (pillH / 2) + 0.5);

                            startX += pillW + gap;
                        });
                    }
                }
            }

            // 4. Bordo Selezione
            if (this.isDM && (this.selectedTokenId === token.id || this.selectedTokens.has(token.id))) {
                ctx.strokeStyle = this.selectedTokenId === token.id ? '#0288d1' : '#00bcd4';
                ctx.lineWidth = 4;
                ctx.strokeRect(token.x, token.y, token.width, token.height);
            }
    }

    renderDrawings() {
        if (!this.mapImage) return;
        const w = this.mapImage.width;
        const h = this.mapImage.height;

        // _liveStroke: tratto del Giocatore ancora in corso (non ancora in publicStrokes): resta visibile
        // anche se nel frattempo arriva un ridisegno completo (es. STATE_SYNC del Master).
        const live = (this._liveStroke && !(this.publicStrokes || []).includes(this._liveStroke)) ? this._liveStroke : null;
        if ((this.publicStrokes && this.publicStrokes.length > 0) || live) {
            this.ensureLayerSize('drawPublic');
            this.ctx.drawPublic.clearRect(0, 0, w, h);
            this.drawStrokes(this.ctx.drawPublic, this.publicStrokes || []);
            if (live) this.drawStrokes(this.ctx.drawPublic, [live]);
        } else if (this.layers.drawPublic.width > 1) {
            this.ctx.drawPublic.clearRect(0, 0, this.layers.drawPublic.width, this.layers.drawPublic.height);
        }

        if (this.isDM) {
            const hasPriv = (this.privateStrokes && this.privateStrokes.length > 0) || (this.notes && this.notes.length > 0);
            if (hasPriv) {
                this.ensureLayerSize('drawPrivate');
                this.ctx.drawPrivate.clearRect(0, 0, w, h);
                this.drawStrokes(this.ctx.drawPrivate, this.privateStrokes);
                
                for (const note of this.notes) {
                    const nx = note.x;
                    const ny = note.y;
                    
                    this.ctx.drawPrivate.fillStyle = '#ffcc00';
                    this.ctx.drawPrivate.fillRect(nx - 15, ny - 15, 30, 30);
                    this.ctx.drawPrivate.strokeStyle = 'black';
                    this.ctx.drawPrivate.lineWidth = 2;
                    this.ctx.drawPrivate.strokeRect(nx - 15, ny - 15, 30, 30);
                    
                    this.ctx.drawPrivate.fillStyle = 'black';
                    this.ctx.drawPrivate.font = 'bold 20px Arial';
                    this.ctx.drawPrivate.textAlign = 'center';
                    this.ctx.drawPrivate.textBaseline = 'middle';
                    this.ctx.drawPrivate.fillText('N', nx, ny);
                }
            } else if (this.layers.drawPrivate.width > 1) {
                this.ctx.drawPrivate.clearRect(0, 0, this.layers.drawPrivate.width, this.layers.drawPrivate.height);
            }
        }
    }

    drawStrokes(ctx, strokes) {
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        
        strokes.forEach(stroke => {
            if (stroke.points.length < 2) return;
            ctx.strokeStyle = stroke.color;
            ctx.lineWidth = stroke.width;
            ctx.beginPath();
            ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
            for (let i = 1; i < stroke.points.length; i++) {
                ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
            }
            ctx.stroke();
        });
    }

    renderUI(fromAnimLoop = false) {
        const now = Date.now();
        let hasActivePings = false;
        let hasActiveLasers = false;
        
        if (!this.lasers) this.lasers = [];
        
        // Controlla se ci sono elementi attivi sul layer UI prima di pulire
        const hasLaserPoints = this.lasers.some(l => l.active || (l.points && l.points.length > 0));
        const hasPingPoints = this.pings && this.pings.length > 0;
        const hasUiDrawings = hasLaserPoints || hasPingPoints || this.lasso || this.ruler || this.brushPreview;
        const ctx = this.ctx.ui;

        if (hasUiDrawings) {
            ctx.clearRect(0, 0, this.layers.ui.width, this.layers.ui.height);
            this._uiCanvasClean = false;
        } else if (!this._uiCanvasClean) {
            ctx.clearRect(0, 0, this.layers.ui.width, this.layers.ui.height);
            this._uiCanvasClean = true;
        }

        for (let i = this.lasers.length - 1; i >= 0; i--) {
            const laser = this.lasers[i];
            // Rimuovi punti vecchi di 5 secondi
            laser.points = laser.points.filter(p => now - p.t < 5000);
            
            if (laser.points.length === 0 && !laser.active) {
                this.lasers.splice(i, 1);
                continue;
            }
            if (laser.points.length > 0) hasActiveLasers = true;
            
            if (laser.points.length > 1) {
                ctx.save();
                ctx.lineJoin = 'round';
                ctx.lineCap = 'round';
                ctx.lineWidth = 6 * this.scale;
                
                // Effetto Neon
                ctx.shadowBlur = 12 * this.scale;
                ctx.shadowColor = laser.color || '#ff00ff';
                ctx.strokeStyle = laser.color || '#ff00ff';
                
                ctx.beginPath();
                for (let j = 0; j < laser.points.length; j++) {
                    const pt = laser.points[j];
                    const px = pt.x * this.scale + this.offsetX;
                    const py = pt.y * this.scale + this.offsetY;
                    
                    if (j === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.stroke();
                
                // Anima interna bianca (laser)
                ctx.lineWidth = 2 * this.scale;
                ctx.strokeStyle = '#ffffff';
                ctx.shadowBlur = 0;
                ctx.stroke();
                
                ctx.restore();
            }
        }
        
        for (let i = this.pings.length - 1; i >= 0; i--) {
            const p = this.pings[i];
            const age = now - p.start;
            if (age > 1500) {
                this.pings.splice(i, 1);
                continue;
            }
            hasActivePings = true;
            
            const px = p.x * this.scale + this.offsetX;
            const py = p.y * this.scale + this.offsetY;
            
            // Animazione cerchio che si espande
            const progress = age / 1500; // da 0 a 1
            const maxRadius = Math.max(35, 100 * this.scale);
            const radius = maxRadius * Math.easeOutQuad(progress);
            
            let rgb = '255, 0, 0';
            if (p.color && typeof p.color === 'string' && p.color.startsWith('#')) {
                let hex = p.color.slice(1);
                if (hex.length === 3) {
                    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
                }
                if (hex.length >= 6) {
                    const r = parseInt(hex.slice(0, 2), 16) || 0;
                    const g = parseInt(hex.slice(2, 4), 16) || 0;
                    const b = parseInt(hex.slice(4, 6), 16) || 0;
                    rgb = `${r}, ${g}, ${b}`;
                }
            }
            ctx.beginPath();
            ctx.arc(px, py, radius, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${rgb}, ${1 - progress})`;
            ctx.lineWidth = Math.max(3, 5 * Math.min(this.scale, 1.5));
            ctx.stroke();
            
            // Cerchio fisso al centro
            ctx.beginPath();
            ctx.arc(px, py, Math.max(5, 10 * this.scale), 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${rgb}, ${1 - progress})`;
            ctx.fill();
        }
        
        let hasActiveInitiative = (this.initiative && this.initiative.active && this.initiative.participants.length > 0);
        const hasAoEHighlights = this._tokensWithAoE && this._tokensWithAoE.size > 0;
        // L'anello del turno pulsa solo se il turno corrente e' di un token presente (e visibile al giocatore).
        // Turno su una voce senza token (es. voce tracker senza pedina): niente da animare, niente loop.
        // Misura 13/11/2026 (TEST/misura_scenari.js, scenario C): il loop a vuoto costava ~40% CPU a scena ferma.
        if (hasActiveInitiative) {
            const cp = this.initiative.participants[this.initiative.currentTurnIndex];
            const tt = (cp && cp.isToken && cp.tokenId) ? this.tokens.find(tok => tok.id === cp.tokenId) : null;
            hasActiveInitiative = !!(tt && (this.isDM || tt.visible));
        }

        // Anelli Turno/AoE: non piu' ridisegnati in loop (la pulsazione e' CSS sul layer tokenPulse).
        // renderTokensLayer/renderAll li ridisegnano gia'; qui, per sicurezza, si ridisegnano solo se
        // il turno o l'insieme dei bersagli AoE e' cambiato senza passare da quei metodi.
        if (hasActiveInitiative || hasAoEHighlights || this._lastEffectsSig) {
            if (this._effectsSignature() !== this._lastEffectsSig) this.renderTokenEffects();
        }

        if (this.lasso) {
            ctx.strokeStyle = 'rgba(0, 153, 255, 0.8)';
            ctx.fillStyle = 'rgba(0, 153, 255, 0.2)';
            ctx.lineWidth = 2;
            const x = Math.min(this.lasso.startX, this.lasso.endX) * this.scale + this.offsetX;
            const y = Math.min(this.lasso.startY, this.lasso.endY) * this.scale + this.offsetY;
            const w = Math.abs(this.lasso.startX - this.lasso.endX) * this.scale;
            const h = Math.abs(this.lasso.startY - this.lasso.endY) * this.scale;
            ctx.fillRect(x, y, w, h);
            ctx.strokeRect(x, y, w, h);
        }
        
        // Loop di animazione UI a 30fps: fluidità perfetta per l'occhio, ventole spente, zero lag su mouse e RAM stabile
        if (hasActivePings || hasActiveLasers) {
            if (!this._uiAnimFrameId) {
                this._uiAnimFrameId = requestAnimationFrame(() => {
                    this._uiAnimFrameId = null;
                    const curTime = Date.now();
                    if (!this._lastUiAnimTime || (curTime - this._lastUiAnimTime >= 30)) {
                        this._lastUiAnimTime = curTime;
                        this.renderUI(true);
                    } else {
                        this._uiAnimFrameId = requestAnimationFrame(() => {
                            this._uiAnimFrameId = null;
                            this._lastUiAnimTime = Date.now();
                            this.renderUI(true);
                        });
                    }
                });
            }
        }


        if (this.ruler) {
            ctx.strokeStyle = '#ffff00';
            ctx.lineWidth = 3;
            ctx.setLineDash([5, 5]);
            
            const startX = this.ruler.startX * this.scale + this.offsetX;
            const startY = this.ruler.startY * this.scale + this.offsetY;
            const endX = this.ruler.endX * this.scale + this.offsetX;
            const endY = this.ruler.endY * this.scale + this.offsetY;

            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(endX, endY);
            ctx.stroke();
            ctx.setLineDash([]);

            const dx = this.ruler.endX - this.ruler.startX;
            const dy = this.ruler.endY - this.ruler.startY;
            const distancePx = Math.sqrt(dx*dx + dy*dy);
            const squares = distancePx / this.grid.size;
            
            const distanceFeet = Math.round(squares * 5);
            const distanceMeters = (squares * 1.5).toFixed(1);

            ctx.font = 'bold 18px Arial';
            ctx.fillStyle = 'black';
            ctx.fillText(`${distanceFeet} ft / ${distanceMeters}m (${squares.toFixed(1)} sq)`, endX + 12, endY + 12);
            ctx.fillStyle = 'yellow';
            ctx.fillText(`${distanceFeet} ft / ${distanceMeters}m (${squares.toFixed(1)} sq)`, endX + 10, endY + 10);
        }

        if (this.brushPreview) {
            const size = this.brushPreview.size * this.scale;
            const px = this.brushPreview.x * this.scale + this.offsetX;
            const py = this.brushPreview.y * this.scale + this.offsetY;

            ctx.strokeStyle = this.brushPreview.isErase ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.8)';
            ctx.fillStyle = this.brushPreview.isErase ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.2)';
            ctx.lineWidth = 2;
            
            if (this.brushPreview.shape === 'circle') {
                ctx.beginPath();
                ctx.arc(px, py, size / 2, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            } else {
                ctx.fillRect(px - size/2, py - size/2, size, size);
                ctx.strokeRect(px - size/2, py - size/2, size, size);
            }
        }
    }

    resetFog() {
        if (!this.mapImage) return;
        const ctx = this.ctx.fog;
        ctx.fillStyle = 'black';
        ctx.fillRect(0, 0, this.layers.fog.width, this.layers.fog.height);
        this._fogStateAll = 'full';
        this._fogHitData = null;
    }

    clearFog() {
        if (!this.mapImage) return;
        const ctx = this.ctx.fog;
        ctx.clearRect(0, 0, this.layers.fog.width, this.layers.fog.height);
        this._fogStateAll = 'clear';
        this._fogHitData = null;
    }

    drawFogStroke(points, isErase, shape = 'circle', size = 150) {
        const ctx = this.ctx.fog;
        ctx.lineJoin = shape === 'circle' ? 'round' : 'miter';
        ctx.lineCap = shape === 'circle' ? 'round' : 'square';
        ctx.lineWidth = size;

        if (isErase) {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.strokeStyle = 'rgba(0,0,0,1)';
        } else {
            ctx.globalCompositeOperation = 'source-over';
            ctx.strokeStyle = 'black';
        }

        if (shape !== 'circle') {
            // Pennello QUADRATO: riempie esattamente l'area spazzata dal quadrato DRITTO dell'anteprima tra un punto
            // e il successivo (inviluppo convesso dei due quadrati). Prima era una linea spessa con estremi squadrati,
            // che in diagonale/curva si orientava lungo il movimento: bordi storti, diversi dall'anteprima.
            ctx.fillStyle = isErase ? 'rgba(0,0,0,1)' : 'black';
            const h = size / 2;
            const pts = (points.length === 1) ? [points[0], points[0]] : points;
            for (let i = 1; i < pts.length; i++) {
                this._fillSquareSweep(ctx, pts[i - 1], pts[i], h);
            }
        } else {
            ctx.beginPath();
            if (points.length > 0) {
                ctx.moveTo(points[0].x, points[0].y);
                for (let i = 1; i < points.length; i++) {
                    ctx.lineTo(points[i].x, points[i].y);
                }
                ctx.stroke();
            }
        }
        
        ctx.globalCompositeOperation = 'source-over';
        this._fogStateAll = 'mixed';
    }

    // Riempie l'inviluppo convesso di due quadrati allineati agli assi (lato 2h) centrati in a e b.
    _fillSquareSweep(ctx, a, b, h) {
        const c = [
            [a.x - h, a.y - h], [a.x + h, a.y - h], [a.x + h, a.y + h], [a.x - h, a.y + h],
            [b.x - h, b.y - h], [b.x + h, b.y - h], [b.x + h, b.y + h], [b.x - h, b.y + h]
        ].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
        const lower = [], upper = [];
        for (const p of c) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
        for (let i = c.length - 1; i >= 0; i--) { const p = c[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
        const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
        ctx.beginPath();
        ctx.moveTo(hull[0][0], hull[0][1]);
        for (let i = 1; i < hull.length; i++) ctx.lineTo(hull[i][0], hull[i][1]);
        ctx.closePath();
        ctx.fill();
    }

    applyFogImage(base64Image) {
        if (!base64Image) return;
        this._lastAppliedFogBase64 = base64Image;
        const img = new Image();
        img.onload = () => {
            if (this.layers.fog.width > 0 && this.layers.fog.height > 0) {
                const ctx = this.ctx.fog;
                ctx.clearRect(0, 0, this.layers.fog.width, this.layers.fog.height);
                ctx.drawImage(img, 0, 0, this.layers.fog.width, this.layers.fog.height);
                this._fogStateAll = 'mixed';
                if (!this.isDM) {
                    if (!this._fogHitCanvas) {
                        this._fogHitCanvas = document.createElement('canvas');
                        this._fogHitCanvas.width = 256;
                        this._fogHitCanvas.height = 256;
                        this._fogHitCtx = this._fogHitCanvas.getContext('2d', { willReadFrequently: true });
                    }
                    this._fogHitCtx.clearRect(0, 0, 256, 256);
                    this._fogHitCtx.drawImage(img, 0, 0, 256, 256);
                    try {
                        this._fogHitData = this._fogHitCtx.getImageData(0, 0, 256, 256).data;
                    } catch (e) {
                        this._fogHitData = null;
                    }
                    this.renderTokenEffects();
                    this.renderTokenOverlays();
                }
            }
        };
        img.src = base64Image;
    }

    getFogBase64() {
        const fw = this.layers.fog.width;
        const fh = this.layers.fog.height;
        if (!fw || !fh) return '';
        const maxDim = 1024;
        if (fw <= maxDim && fh <= maxDim) {
            return this.layers.fog.toDataURL('image/png');
        }
        const ratio = Math.min(maxDim / fw, maxDim / fh);
        const tw = Math.max(1, Math.round(fw * ratio));
        const th = Math.max(1, Math.round(fh * ratio));
        if (!this._fogExportCanvas) {
            this._fogExportCanvas = document.createElement('canvas');
            this._fogExportCtx = this._fogExportCanvas.getContext('2d');
        }
        this._fogExportCanvas.width = tw;
        this._fogExportCanvas.height = th;
        this._fogExportCtx.clearRect(0, 0, tw, th);
        this._fogExportCtx.drawImage(this.layers.fog, 0, 0, tw, th);
        return this._fogExportCanvas.toDataURL('image/png');
    }

    screenToWorld(screenX, screenY) {
        return {
            x: (screenX - this.offsetX) / this.scale,
            y: (screenY - this.offsetY) / this.scale
        };
    }

    worldToScreen(worldX, worldY) {
        return {
            x: worldX * this.scale + this.offsetX,
            y: worldY * this.scale + this.offsetY
        };
    }

    centerOn(worldX, worldY) {
        if (!this.mapImage) return;
        const viewW = this.container ? this.container.clientWidth : (window.innerWidth || 1000);
        const viewH = this.container ? this.container.clientHeight : (window.innerHeight || 800);
        this.offsetX = (viewW / 2) - (worldX * this.scale);
        this.offsetY = (viewH / 2) - (worldY * this.scale);
        this.renderViewport();
    }

    clampShapePosition(shape) {
        if (!shape || !this.mapImage || !this.mapImage.width || !this.mapImage.height) return;
        const pad = 24;
        shape.x = Math.max(pad, Math.min(this.mapImage.width - pad, shape.x));
        shape.y = Math.max(pad, Math.min(this.mapImage.height - pad, shape.y));
    }

    isPointInShape(px, py, shape) {
        if (!shape || shape.x === undefined || shape.y === undefined) return false;
        const pixelsPerFoot = (this.grid && this.grid.size ? this.grid.size : 50) / 5;
        const sizePx = Math.max(0.1, (shape.sizeFt || 15) * pixelsPerFoot);
        const normType = (shape.type === 'sphere' ? 'circle' : shape.type) || 'circle';

        const dx = px - shape.x;
        const dy = py - shape.y;

        if (normType === 'circle') {
            return (dx * dx + dy * dy) <= (sizePx * sizePx);
        }

        if (normType === 'square') {
            const rad = -(shape.angle || 0) * Math.PI / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            const lx = dx * cos - dy * sin;
            const ly = dx * sin + dy * cos;
            const halfS = sizePx / 2;
            return Math.abs(lx) <= halfS && Math.abs(ly) <= halfS;
        }

        if (normType === 'cone') {
            const dSq = dx * dx + dy * dy;
            if (dSq > sizePx * sizePx) return false;
            if (dSq < 16) return true; // apex
            const a = Math.atan2(dy, dx);
            const shapeAngleRad = (shape.angle || 0) * Math.PI / 180;
            const diff = (a - shapeAngleRad + Math.PI * 3) % (Math.PI * 2) - Math.PI;
            return Math.abs(diff) <= Math.atan(0.5);
        }

        if (normType === 'line') {
            const rad = -(shape.angle || 0) * Math.PI / 180;
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            const lx = dx * cos - dy * sin;
            const ly = dx * sin + dy * cos;
            const halfWidth = (((shape.widthFt || 5) / 2) * pixelsPerFoot);
            return lx >= 0 && lx <= sizePx && Math.abs(ly) <= halfWidth;
        }

        return false;
    }

    getSafeAoESpawnPosition(shapeType = 'circle', sizeFt = 15, widthFt = 5) {
        const pixelsPerFoot = (this.grid && this.grid.size ? this.grid.size : 50) / 5;
        const sizePx = Math.max(1, (sizeFt || 15) * pixelsPerFoot);
        const halfWidthPx = Math.max(1, ((widthFt || 5) / 2) * pixelsPerFoot);

        const viewW = this.container ? this.container.clientWidth : (window.innerWidth || 1000);
        const viewH = this.container ? this.container.clientHeight : (window.innerHeight || 800);

        // Se non c'è una mappa caricata, usa il centro dello schermo
        if (!this.mapImage || !this.mapImage.width || !this.mapImage.height) {
            return this.screenToWorld(viewW / 2, viewH / 2);
        }

        const mapW = this.mapImage.width;
        const mapH = this.mapImage.height;

        // Coordinate mondiali dell'area di schermo attualmente visibile
        const p0 = this.screenToWorld(0, 0);
        const p1 = this.screenToWorld(viewW, viewH);

        const visMinX = Math.min(p0.x, p1.x);
        const visMaxX = Math.max(p0.x, p1.x);
        const visMinY = Math.min(p0.y, p1.y);
        const visMaxY = Math.max(p0.y, p1.y);

        // Intersezione tra viewport e rettangolo effettivo della mappa
        const interMinX = Math.max(0, visMinX);
        const interMaxX = Math.min(mapW, visMaxX);
        const interMinY = Math.max(0, visMinY);
        const interMaxY = Math.min(mapH, visMaxY);

        let targetX, targetY;

        // Se una porzione rilevante della mappa è visibile a schermo, centrare su quella porzione di mappa
        if (interMaxX > interMinX + 20 && interMaxY > interMinY + 20) {
            targetX = (interMinX + interMaxX) / 2;
            targetY = (interMinY + interMaxY) / 2;
        } else {
            // Se la mappa è completamente fuori dallo schermo, centrare al centro della mappa
            targetX = mapW / 2;
            targetY = mapH / 2;
            this.centerOn(targetX, targetY);
        }

        // Calcola margini minimi per evitare che la sagoma e la maniglia sbordino fuori mappa
        const pad = 32;
        let minX = pad, maxX = mapW - pad;
        let minY = pad, maxY = mapH - pad;

        const normType = (shapeType === 'sphere' ? 'circle' : shapeType) || 'circle';

        if (normType === 'circle') {
            if (sizePx * 2 <= mapW) {
                minX = sizePx;
                maxX = mapW - sizePx;
            } else {
                minX = mapW / 2;
                maxX = mapW / 2;
            }
            if (sizePx * 2 <= mapH) {
                minY = sizePx;
                maxY = mapH - sizePx;
            } else {
                minY = mapH / 2;
                maxY = mapH / 2;
            }
        } else if (normType === 'square') {
            const halfS = sizePx / 2;
            if (sizePx <= mapW) {
                minX = halfS;
                maxX = mapW - halfS;
            } else {
                minX = mapW / 2;
                maxX = mapW / 2;
            }
            if (sizePx <= mapH) {
                minY = halfS;
                maxY = mapH - halfS;
            } else {
                minY = mapH / 2;
                maxY = mapH / 2;
            }
        } else if (normType === 'cone') {
            const halfSpread = sizePx * 0.5;
            if (sizePx + pad <= mapW) {
                minX = pad;
                maxX = mapW - sizePx;
            } else {
                minX = pad;
                maxX = Math.max(pad, mapW - pad);
            }
            if (halfSpread * 2 <= mapH) {
                minY = halfSpread;
                maxY = mapH - halfSpread;
            } else {
                minY = mapH / 2;
                maxY = mapH / 2;
            }
        } else if (normType === 'line') {
            if (sizePx + pad <= mapW) {
                minX = pad;
                maxX = mapW - sizePx;
            } else {
                minX = pad;
                maxX = Math.max(pad, mapW - pad);
            }
            if (halfWidthPx * 2 <= mapH) {
                minY = halfWidthPx;
                maxY = mapH - halfWidthPx;
            } else {
                minY = mapH / 2;
                maxY = mapH / 2;
            }
        }

        if (minX > maxX) { minX = mapW / 2; maxX = mapW / 2; }
        if (minY > maxY) { minY = mapH / 2; maxY = mapH / 2; }

        targetX = Math.max(minX, Math.min(maxX, targetX));
        targetY = Math.max(minY, Math.min(maxY, targetY));

        // Se dopo il clamping la posizione ricadesse fuori dalla visuale dello schermo (es. zoom estremo sul bordo),
        // porta dolcemente l'inquadratura sulla sagoma appena creata
        const screenPos = this.worldToScreen(targetX, targetY);
        if (screenPos.x < 20 || screenPos.x > viewW - 20 || screenPos.y < 20 || screenPos.y > viewH - 20) {
            this.centerOn(targetX, targetY);
        }

        return { x: targetX, y: targetY };
    }
}
