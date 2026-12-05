#!/usr/bin/env node
/**
 * Pack-install smoke test for the OpenClaw plugin (@monid/<name>).
 *
 * Packs plugins/<name> with `npm pack`, installs the tarball into a scratch
 * OPENCLAW_STATE_DIR, and asserts what a user would see after
 * `openclaw plugins install clawhub:@monid/<name>`: the plugin is enabled and
 * loaded as a bundle with its skills and MCP servers, every skill under
 * skills/ is eligible, and each MCP server keeps `auth: "oauth"` so OpenClaw
 * offers Sign in. Needs no credentials, no Gateway and no network beyond npm.
 *
 * Usage: node scripts/smoke-openclaw.mjs [plugin-name]   (default: monid)
 * Env:   OPENCLAW_BIN   path to the openclaw binary (default: openclaw on PATH)
 *        SMOKE_OUT      directory for inspect/skills JSON (default: a temp dir)
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const name = process.argv[2] ?? 'monid';
const pluginDir = join(root, 'plugins', name);
const openclaw = process.env.OPENCLAW_BIN || 'openclaw';
const out = process.env.SMOKE_OUT || mkdtempSync(join(tmpdir(), 'openclaw-smoke-out-'));
mkdirSync(out, { recursive: true });

const problems = [];
const fail = (msg) => problems.push(msg);

// OpenClaw 2026.12.2 wants Node 24.22.1+ or 26.12.1+ (CA trust store fix) and
// otherwise respawns under whatever newer Node is on PATH, hiding the version.
const atLeast = (v, min) => {
  for (let i = 0; i < 3; i++) if (v[i] !== min[i]) return v[i] > min[i];
  return true;
};
const nodeVersion = process.versions.node.split('.').map(Number);
const nodeOk = nodeVersion[0] === 24 ? atLeast(nodeVersion, [24, 22, 1]) : atLeast(nodeVersion, [26, 12, 1]);
if (!nodeOk) {
  console.error(`Node ${process.versions.node} is too old; OpenClaw needs 24.22.1+ or 26.12.1+.`);
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(join(pluginDir, 'package.json'), 'utf8'));
const expectedSkills = readdirSync(join(pluginDir, 'skills'), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(pluginDir, 'skills', d.name, 'SKILL.md')))
  .map((d) => d.name)
  .sort();
const expectedServers = Object.keys(
  JSON.parse(readFileSync(join(pluginDir, 'mcp.json'), 'utf8')).mcpServers ?? {},
).sort();

const stateDir = mkdtempSync(join(tmpdir(), 'openclaw-smoke-state-'));
const packDir = mkdtempSync(join(tmpdir(), 'openclaw-smoke-pack-'));
// An inherited OPENCLAW_CONFIG_PATH beats OPENCLAW_STATE_DIR and would point the
// install at the caller's real config.
const env = {
  ...process.env,
  OPENCLAW_STATE_DIR: stateDir,
  OPENCLAW_CONFIG_PATH: join(stateDir, 'openclaw.json'),
  NO_COLOR: '1',
};
const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20, ...opts });

console.log(`OpenClaw: ${run(openclaw, ['--version']).trim()}`);
console.log(`Node:     ${process.versions.node}`);
console.log(`State:    ${stateDir}`);

const tgzName = run('npm', ['pack', '--silent', '--pack-destination', packDir], { cwd: pluginDir }).trim().split('\n').pop();
const tgz = join(packDir, tgzName);
console.log(`Packed:   ${tgzName}`);

// A local archive, not `npm-pack:` — OpenClaw's npm installer requires
// openclaw.extensions (a code plugin) and rejects bundles. ClawHub installs a
// bundle-plugin from an archive the same way.
const install = run(openclaw, ['plugins', 'install', tgz, '--force', '--accept-capabilities']);
writeFileSync(join(out, 'install.txt'), install);

const inspectRaw = run(openclaw, ['plugins', 'inspect', name, '--json']);
writeFileSync(join(out, 'inspect.json'), inspectRaw);
const inspect = JSON.parse(inspectRaw);
const p = inspect.plugin ?? {};

if (p.id !== name) fail(`plugin id is "${p.id}", expected "${name}"`);
if (p.enabled !== true) fail(`plugin is not enabled (enabled=${p.enabled})`);
if (p.status !== 'loaded') fail(`plugin status is "${p.status}", expected "loaded"`);
if (p.packageName !== pkg.name) fail(`package name is "${p.packageName}", expected "${pkg.name}"`);
if (p.version !== pkg.version) fail(`installed version is "${p.version}", expected "${pkg.version}"`);
for (const cap of ['skills', 'mcpServers']) {
  if (!(inspect.bundleCapabilities ?? []).includes(cap)) fail(`bundle capability "${cap}" missing`);
}
const servers = (inspect.mcpServers ?? []).map((s) => s.name).sort();
for (const s of expectedServers) if (!servers.includes(s)) fail(`MCP server "${s}" not registered (got ${servers.join(', ') || 'none'})`);
for (const d of inspect.diagnostics ?? []) fail(`diagnostic: ${JSON.stringify(d)}`);

// `plugins inspect` does not report the auth mode, so read the installed copy.
const installPath = inspect.install?.installPath;
const installedManifest = installPath && join(installPath, '.codex-plugin', 'plugin.json');
if (p.bundleFormat !== 'codex') fail(`bundle format is "${p.bundleFormat}", expected "codex" (the manifest that carries OAuth)`);
if (!installedManifest || !existsSync(installedManifest)) {
  fail('installed copy has no .codex-plugin/plugin.json');
} else {
  const inline = JSON.parse(readFileSync(installedManifest, 'utf8')).mcpServers ?? {};
  for (const s of expectedServers) {
    if (inline[s]?.auth !== 'oauth') fail(`installed MCP server "${s}" lacks "auth": "oauth" — OpenClaw would show no Sign in`);
  }
}

const skillsRaw = run(openclaw, ['skills', 'list', '--json']);
writeFileSync(join(out, 'skills.json'), skillsRaw);
const skills = JSON.parse(skillsRaw).skills ?? [];
for (const s of expectedSkills) {
  const found = skills.find((k) => k.name === s);
  if (!found) {
    fail(`skill "${s}" not loaded`);
    continue;
  }
  const missing = Object.entries(found.missing ?? {}).filter(([, v]) => v.length).map(([k, v]) => `${k}: ${v.join(', ')}`);
  if (!found.eligible || found.disabled || missing.length) {
    fail(`skill "${s}" not ready (eligible=${found.eligible}, disabled=${found.disabled}${missing.length ? `, missing ${missing.join('; ')}` : ''})`);
  }
}

console.log(`Plugin:   ${p.id} ${p.version} ${p.format}/${p.bundleFormat} enabled=${p.enabled} status=${p.status}`);
console.log(`Skills:   ${expectedSkills.join(', ')}`);
console.log(`MCP:      ${servers.join(', ')}`);
console.log(`Output:   ${out}`);

if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n`);
  for (const m of problems) console.error(`  ✗ ${m}`);
  process.exit(1);
}
console.log('\n✓ OpenClaw pack-install smoke passed');
