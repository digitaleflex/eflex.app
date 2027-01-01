#!/usr/bin/env node
import fetch from 'node-fetch';
import { homedir } from 'node:os';
import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import * as readline from 'node:readline';

const XDG_CONFIG_HOME = process.env.XDG_CONFIG_HOME || homedir() + '/.config';
const CONFIG_DIR = process.env.EFEX_CONFIG_DIR || XDG_CONFIG_HOME + '/eflex';
const CONFIG_FILE = CONFIG_DIR + '/config.json';

interface Config { baseUrl: string; token?: string; organization?: string; }

function loadConfigBase(): Config {
  try {
    const data = readFileSync(CONFIG_FILE, 'utf-8');
    return JSON.parse(data) as Config;
  } catch {
    return { baseUrl: 'https://eflex.app' };
  }
}

function saveConfigBase(cfg: Config) {
  mkdirSync(CONFIG_DIR, { recursive: true });
  writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2));
}

const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const BLUE = '\x1b[34m';
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';

function info(...msgs: any[]) { console.log(BLUE + 'ℹ' + RESET + ' ' + msgs.join(' ')); }
function success(...msgs: any[]) { console.log(GREEN + '✓' + RESET + ' ' + msgs.join(' ')); }
function warning(...msgs: any[]) { console.log(YELLOW + '⚠' + RESET + ' ' + msgs.join(' ')); }
function error(...msgs: any[]) { console.log(RED + '✗' + RESET + ' ' + msgs.join(' ')); }
function highlight(t: string) { return BOLD + t + RESET; }

async function apiFetch(endpoint: string, init: RequestInit = {}): Promise<any> {
  const cfg = loadConfigBase();
  const url = new URL(endpoint, cfg.baseUrl || 'https://eflex.app').href;
  const headers: HeadersInit = { 'Content-Type': 'application/json' };
  if (cfg.token) headers.Authorization = 'Bearer ' + cfg.token;
  const r = await fetch(url, { ...init, headers });
  if (!r.ok) {
    const t = await r.text();
    throw new Error('API ' + r.status + ': ' + t.substring(0, 200));
  }
  return r.json();
}

async function cmdDetect(dir: string) {
  const { execSync } = await import('node:child_process');
  try {
    execSync('pnpm detect ' + dir, { cwd: '/home/lesaint/eflex', stdio: 'pipe' });
    success('Détection effectuee.');
  } catch (e: any) { error('Erreur: ' + e.message); }
}

async function cmdRender(dir: string) {
  const { execSync } = await import('node:child_process');
  try {
    execSync('pnpm render ' + dir, { cwd: '/home/lesaint/eflex', stdio: 'pipe' });
    success('Rende effectue.');
  } catch (e: any) { error('Erreur: ' + e.message); }
}

async function cmdLs() {
  const cfg = loadConfigBase();
  try {
    const p = await apiFetch('/api/projects');
    if (p.length === 0) { warning('Aucun projet.'); return; }
    console.log(highlight('📦 Projets (' + p.length + ')'));
    p.forEach((p: any, i: number) => {
      const sc = p.status === 'live' ? GREEN : p.status === 'failed' ? RED : p.status === 'queued' ? YELLOW : '';
      console.log((i + 1) + '. ' + highlight(p.name) + ' (' + highlight(p.framework) + ')');
      console.log('   ID: ' + p.id);
      console.log('   Statut: ' + (sc ? sc(p.status) : p.status));
      if (p.coolifyAppId) console.log('   Coolify App: ' + p.coolifyAppId);
      console.log('');
    });
  } catch (e: any) { error('Erreur: ' + e.message); process.exit(1); }
}

async function cmdStatus(id: string) {
  const cfg = loadConfigBase();
  try {
    const d = await apiFetch('/api/deployments/' + id);
    console.log(highlight('📊 État déploiement ' + id));
    console.log('Statut: ' + highlight(d.status));
    if (d.startedAt) console.log('Démarré: ' + new Date(d.startedAt).toLocaleString());
    if (d.finishedAt) console.log('Terminé: ' + new Date(d.finishedAt).toLocaleString());
    if (d.error) console.log('⚠ Erreur: ' + highlight(d.error));
    if (d.tlsValid !== undefined) console.log('🔒 TLS: ' + (d.tlsValid ? 'Valide' : 'Non valide'));
    if (d.tlsExpiresAt) console.log('   Expiration: ' + new Date(d.tlsExpiresAt).toLocaleDateString());
    if (d.projectId) console.log('Projet: ' + highlight(d.projectId));
  } catch (e: any) { error('Erreur: ' + e.message); process.exit(1); }
}

async function cmdLogs(id: string) {
  const cfg = loadConfigBase();
  try {
    const l = await apiFetch('/api/projects/' + id + '/deployments/' + id + '/logs');
    const t = String(l);
    const dl = t.split('\n').slice(0, 100);
    console.log(highlight('📜 Logs déploiement ' + id));
    dl.forEach((l: string, i: number) => {
      const c = l.includes('ERROR') || l.includes('error') ? RED + l + RESET : l.includes('WARN') || l.includes('warn') ? YELLOW + l + RESET : l;
      console.log(' ' + c);
    });
    if (t.split('\n').length > 100) console.log('... (total ' + t.split('\n').length + ' lignes, affichage 100 premières)');
  } catch (e: any) { error('Erreur logs: ' + e.message); process.exit(1); }
}

function cmdHelp(): void {
  console.log('E-FLEX CLI Commandes :\n' +
    'detect <chemin>       Analyse fichier → BuildPlan JSON\n' +
    'render <chemin>       Genere docker-compose à partir du plan\n' +
    'ls                    Liste vos projets\n' +
    'status <id>           Etat d\'un deployment\n' +
    'logs <id>             Voir les logs d\'un deployment\n' +
    'configure             Configurer le CLI (URL + token)\n' +
    'whoami                Afficher votre compte utilisateur\n' +
    'help                  Cette aide\n' +
    'Options globales : --json --dry-run\n' +
    'Exemples : $ efxlex detect ./mon-repo $ efxlex ls $ efxlex status deploy-123 $ efxlex configure');
}

async function cmdConfigure(): Promise<void> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const ask = (question: string) => new Promise((resolve) => rl.question(question, resolve));

  const defaultBase = 'https://eflex.app';
  const defaultToken = '';
  const defaultOrg = '';

  const baseUrl = await ask('Base URL portal [' + defaultBase + ']: ') || defaultBase;
  const token = await ask('Token Better Auth [' + defaultToken + ']: ') || defaultToken;
  const organization = await ask('Organisation [' + defaultOrg + ']: ') || defaultOrg;

  const cfg: Config = { baseUrl: baseUrl, token: token, organization: organization };
  saveConfigBase(cfg);
  success('Configuration sauvegardee dans ' + CONFIG_FILE);
  info('Base URL: ' + highlight(baseUrl));
  if (token) info('Token: ' + highlight(token.substring(0, 10) + '...'));
  if (organization) info('Organisation: ' + highlight(organization));

  rl.close();
}

async function cmdWhoami(): Promise<void> {
  const cfg = loadConfigBase();

  if (!cfg.token) {
    warning('Non authentifie. Utilisez efxlex configure d abord.');
    return;
  }

  try {
    const u = await apiFetch('/api/auth/me');
    console.log(highlight('👤 Utilisateur connecte'));
    console.log('Organisation: ' + highlight(cfg.organization || 'inconnue'));
    console.log('Rôle: ' + highlight('invite'));
    console.log('User ID: ' + highlight('inconnu'));
  } catch (e: any) { error('Erreur: ' + e.message); }
}

async function main() {
  const args = process.argv.slice(2);
  const command = args.find(a => !a.startsWith('--'));
  const commandArgs = args.filter(a => !a.startsWith('--') && a !== command);

  if (!command) { cmdHelp(); process.exit(0); return; }

  const cfg = loadConfigBase();

  try {
    switch (command) {
      case 'detect':
        if (!commandArgs[0]) { error('Usage: efxlex detect <chemin>'); process.exit(1); }
        await cmdDetect(commandArgs[0]);
        break;

      case 'render':
        if (!commandArgs[0]) { error('Usage: efxlex render <chemin>'); process.exit(1); }
        await cmdRender(commandArgs[0]);
        break;

      case 'ls':
        await cmdLs();
        break;

      case 'status':
        if (!commandArgs[0]) { error('Usage: efxlex status <id-deployment>'); process.exit(1); }
        await cmdStatus(commandArgs[0]);
        break;

      case 'logs':
        if (!commandArgs[0]) { error('Usage: efxlex logs <id-deployment>'); process.exit(1); }
        await cmdLogs(commandArgs[0]);
        break;

      case 'configure':
        await cmdConfigure();
        break;

      case 'whoami':
        await cmdWhoami();
        break;

      case 'help':
      case '--help':
      case '-h':
        cmdHelp();
        break;

      default:
        error('Commande inconnue: ' + command);
        cmdHelp();
        process.exit(1);
    }
  } catch (e: any) {
    error('Erreur fatale: ' + e.message);
    process.exit(1);
  }
}

main().catch((e) => { error('Erreur fatale: ' + e.message); process.exit(1); });