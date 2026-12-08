// discord/config.js — Configurazione della Discord Activity di Andr3a VTT
// Compila clientId dopo aver creato l'app gratuita sul Discord Developer Portal
// (vedi docs/GUIDA_DISCORD_SETUP.md per la guida passo-passo).
window.VTT_DISCORD_CONFIG = {
    // 1. Application ID (Client ID) preso da Discord Developer Portal -> General Information
    clientId: '1579923847262638162',

    // 2. Percorso proxy configurato in Discord Developer Portal -> Activities -> URL Mappings
    //    Esempio URL Mapping: Prefix "/discord-api"  -->  Target "<tuo-worker>.workers.dev"
    apiBase: '/discord-api',

    // 3. Solo per test locali sul PC (quando apri discord.html fuori da Discord):
    //    Avvia "node strumenti/discord-worker/local_relay.js"
    localRelayHttp: 'http://127.0.0.1:8787',
    localRelayWs: 'ws://127.0.0.1:8787/ws'
};
