#!/usr/bin/env node
/**
 * Version consistency guard.
 *
 * The plugin version is the single source of truth. It is the update signal that
 * Claude Code, Cursor, and `npx plugins` use — if it does not move, users never
 * receive a changed SKILL.md. This script fails the build when the copies drift.
 *
 * Checks, for every plugin listed in .claude-plugin/marketplace.json:
 *   1. plugin.json (Agent Plugins root manifest)      == marketplace entry version
 *   2. .claude-plugin/plugin.json                     == marketplace entry version
 *   3. .cursor-plugin/marketplace.json entry          == marketplace entry version
 *   4. every skills/<name>/SKILL.md metadata.version  == marketplace entry version
 *   5. each SKILL.md frontmatter uses only agentskills.io spec fields
 *   6. mcp.json is valid and declares a transport per server
 *   7. when the plugin ships to OpenClaw (openclaw.plugin.json present):
 *      openclaw.plugin.json and package.json versions, the @monid/ package
 *      scope, one category, the skills root, recommendedPrompts limits,
 *      MCP URL parity with mcp.json, the .codex-plugin manifest that carries
 *      OpenClaw sign-in, the .clawhubignore that leaves ClawHub one manifest,
 *      MIT-0 licensing, and the ClawHub icon
 */

import { readFileSync, existsSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Fields allowed in SKILL.md frontmatter by the Agent Skills spec. */
const SPEC_FIELDS = new Set([
  'name',
  'description',
  'license',
  'compatibility',
  'metadata',
  'allowed-tools',
]);

const errors = [];
const notes = [];

const fail = (msg) => errors.push(msg);
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

/**
 * Minimal YAML frontmatter reader.
 *
 * Only needs to handle the subset this repo writes: top-level scalar keys, a
 * `>-` folded block for `description`, and a one-level `metadata:` map. Avoids
 * adding a YAML dependency to a repo that agents clone on every install.
 */
function parseFrontmatter(content) {
  if (!content.startsWith('---\n')) return null;
  const end = content.indexOf('\n---', 3);
  if (end === -1) return null;
  const body = content.slice(4, end + 1);

  const top = {};
  const lines = body.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.startsWith('#')) continue;
    // Only consider unindented keys as top-level.
    const m = /^([A-Za-z0-9_-]+):(.*)$/.exec(line);
    if (!m) continue;

    const key = m[1];
    const rest = m[2].trim();

    if (rest === '' || rest === '>-' || rest === '|' || rest === '>') {
      // Block scalar or nested map — collect the indented run that follows.
      const nested = {};
      let sawNested = false;
      let j = i + 1;
      for (; j < lines.length; j++) {
        if (!lines[j].trim()) continue;
        if (!/^\s/.test(lines[j])) break;
        const nm = /^\s+([A-Za-z0-9_-]+):\s*(.*)$/.exec(lines[j]);
        if (nm) {
          sawNested = true;
          nested[nm[1]] = nm[2].trim().replace(/^["']|["']$/g, '');
        }
      }
      top[key] = rest === '' && sawNested ? nested : '<block>';
      i = j - 1;
    } else {
      top[key] = rest.replace(/^["']|["']$/g, '');
    }
  }
  return top;
}

const marketplacePath = join(ROOT, '.claude-plugin', 'marketplace.json');
if (!existsSync(marketplacePath)) {
  fail('.claude-plugin/marketplace.json is missing');
  report();
}

const marketplace = readJson(marketplacePath);
const cursorPath = join(ROOT, '.cursor-plugin', 'marketplace.json');
const cursor = existsSync(cursorPath) ? readJson(cursorPath) : null;

for (const entry of marketplace.plugins ?? []) {
  const rel = String(entry.source).replace(/^\.\//, '');
  const dir = join(ROOT, rel);
  const expected = entry.version;
  const label = `plugin "${entry.name}"`;

  if (!expected) {
    fail(`${label}: marketplace entry has no "version" — it is the update signal and is required`);
    continue;
  }
  if (!existsSync(dir)) {
    fail(`${label}: source directory "${rel}" does not exist`);
    continue;
  }

  // 1. Agent Plugins root manifest
  const agentManifest = join(dir, 'plugin.json');
  if (!existsSync(agentManifest)) {
    fail(`${label}: missing root plugin.json (required by the Agent Plugins spec / Cursor)`);
  } else {
    const m = readJson(agentManifest);
    if (m.version !== expected) {
      fail(`${label}: plugin.json version "${m.version}" != marketplace "${expected}"`);
    }
    if (!m.$schema?.includes('agent-plugins.org')) {
      fail(`${label}: plugin.json is missing the Agent Plugins $schema identifier`);
    }
    if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(m.name ?? '') || /--|\.\./.test(m.name ?? '')) {
      fail(`${label}: plugin.json name "${m.name}" violates Agent Plugins name constraints`);
    }
  }

  // 2. Claude Code manifest
  const claudeManifest = join(dir, '.claude-plugin', 'plugin.json');
  if (!existsSync(claudeManifest)) {
    fail(`${label}: missing .claude-plugin/plugin.json`);
  } else {
    const m = readJson(claudeManifest);
    if (m.version !== expected) {
      fail(`${label}: .claude-plugin/plugin.json version "${m.version}" != marketplace "${expected}"`);
    }
  }

  // 3. Cursor marketplace entry
  if (cursor) {
    const cEntry = (cursor.plugins ?? []).find((p) => p.name === entry.name);
    if (!cEntry) {
      fail(`${label}: absent from .cursor-plugin/marketplace.json`);
    } else if (cEntry.version !== expected) {
      fail(`${label}: cursor marketplace version "${cEntry.version}" != "${expected}"`);
    }
  }

  // 4 + 5. Skills
  const skillsDir = join(dir, 'skills');
  if (existsSync(skillsDir)) {
    for (const name of readdirSync(skillsDir)) {
      const skillFile = join(skillsDir, name, 'SKILL.md');
      if (!existsSync(skillFile)) continue;

      const fm = parseFrontmatter(readFileSync(skillFile, 'utf8'));
      if (!fm) {
        fail(`${label}: ${name}/SKILL.md has no YAML frontmatter`);
        continue;
      }

      for (const key of Object.keys(fm)) {
        if (!SPEC_FIELDS.has(key)) {
          fail(
            `${label}: ${name}/SKILL.md has non-spec frontmatter field "${key}". ` +
              `claude.ai and the OpenAI plugin importer reject unknown fields — ` +
              `move it under "metadata:".`,
          );
        }
      }

      if (fm.name !== name) {
        fail(`${label}: ${name}/SKILL.md frontmatter name "${fm.name}" != directory "${name}"`);
      }

      const skillVersion = fm.metadata?.version;
      if (!skillVersion) {
        fail(`${label}: ${name}/SKILL.md is missing metadata.version`);
      } else if (skillVersion !== expected) {
        fail(
          `${label}: ${name}/SKILL.md metadata.version "${skillVersion}" != plugin "${expected}". ` +
            `Bump the plugin version and this together, or users never receive the change.`,
        );
      }
    }
  }

  // 5b. A declared logo must exist on disk.
  //
  // Cursor resolves a relative logo path against raw.githubusercontent.com at
  // display time, so a stale path renders as a broken image in the marketplace
  // listing and surfaces no error anywhere we would notice. Its submission
  // checklist also requires the logo to be committed to the repo.
  const cursorEntry = cursor?.plugins?.find((p) => p.name === entry.name);
  for (const [source, logo] of [
    ['.cursor-plugin/marketplace.json', cursorEntry?.logo],
    ['marketplace entry', entry.logo],
  ]) {
    if (!logo || /^https?:\/\//.test(logo)) continue; // absolute URLs aren't ours to verify
    if (!existsSync(join(dir, logo))) {
      fail(`${label}: ${source} declares logo "${logo}", which does not exist at ${rel}/${logo}`);
    }
  }

  // 6. mcp.json / .mcp.json
  //
  // Two files on purpose. The Agent Plugins spec (Cursor) reads `mcp.json`;
  // the `plugins` CLI and Claude Code's default discovery read `.mcp.json`.
  // A symlink would break on Windows checkouts, so both are real files and
  // this check keeps them from drifting.
  const mcpPath = join(dir, 'mcp.json');
  const dotMcpPath = join(dir, '.mcp.json');

  if (existsSync(mcpPath) !== existsSync(dotMcpPath)) {
    fail(
      `${label}: mcp.json and .mcp.json must both exist. ` +
        `Cursor/Agent Plugins reads "mcp.json"; the plugins CLI and Claude Code read ".mcp.json".`,
    );
  } else if (existsSync(mcpPath)) {
    const a = JSON.stringify(readJson(mcpPath));
    const b = JSON.stringify(readJson(dotMcpPath));
    if (a !== b) {
      fail(`${label}: mcp.json and .mcp.json have diverged — they must stay identical`);
    }
  }

  if (existsSync(mcpPath)) {
    const mcp = readJson(mcpPath);
    for (const [name, server] of Object.entries(mcp.mcpServers ?? {})) {
      if (!server.type) {
        fail(`${label}: mcp.json server "${name}" has no "type" — Claude Code reads it as stdio and skips it`);
      }
      if (server.url && !server.url.startsWith('https://')) {
        fail(`${label}: mcp.json server "${name}" must use https`);
      }
      if (server.headers && Object.keys(server.headers).length) {
        notes.push(
          `${label}: mcp.json server "${name}" declares headers — these are public package data, never put credentials there`,
        );
      }
    }
  }

  // 7. OpenClaw / ClawHub (@monid/<name>), published from this same folder.
  const openclawPath = join(dir, 'openclaw.plugin.json');
  if (existsSync(openclawPath)) {
    const oc = readJson(openclawPath);
    if (oc.version !== expected) {
      fail(`${label}: openclaw.plugin.json version "${oc.version}" != marketplace "${expected}"`);
    }
    // ClawHub accepts exactly one declared category per new release.
    if (!Array.isArray(oc.categories) || oc.categories.length !== 1) {
      fail(`${label}: openclaw.plugin.json must declare exactly one category (ClawHub rejects more)`);
    }
    if (!(oc.skills ?? []).includes('./skills')) {
      fail(`${label}: openclaw.plugin.json must list "./skills" so OpenClaw loads the shared skill`);
    }
    // An invalid list is dropped whole, silently on ClawHub, so check the limits here.
    if (oc.recommendedPrompts !== undefined) {
      const prompts = oc.recommendedPrompts;
      if (!Array.isArray(prompts) || prompts.length > 3) {
        fail(`${label}: openclaw.plugin.json recommendedPrompts must be an array of at most 3 prompts`);
      } else {
        for (const p of prompts) {
          const text = typeof p === 'string' ? p.trim().replace(/\s+/g, ' ') : '';
          if (!text) fail(`${label}: openclaw.plugin.json recommendedPrompts has an empty prompt`);
          else if ([...text].length > 128) fail(`${label}: recommended prompt over 128 characters: "${text}"`);
        }
      }
    }

    const pkgPath = join(dir, 'package.json');
    if (!existsSync(pkgPath)) {
      fail(`${label}: missing package.json (ClawHub reads the package name and scope from it)`);
    } else {
      const pkg = readJson(pkgPath);
      if (pkg.version !== expected) fail(`${label}: package.json version "${pkg.version}" != marketplace "${expected}"`);
      // The scope must match the ClawHub publisher, or the publish is rejected.
      if (!String(pkg.name).startsWith('@monid/')) {
        fail(`${label}: package.json name "${pkg.name}" must be scoped @monid/ to publish as the monid owner`);
      }
      if (pkg.repository?.directory !== rel) {
        fail(`${label}: package.json repository.directory "${pkg.repository?.directory}" != "${rel}"`);
      }
      // An openclaw block marks a code plugin: OpenClaw then wants a runtime
      // entry and ClawHub warns about the missing plugin API range.
      if (pkg.openclaw) {
        fail(`${label}: package.json must not declare an "openclaw" block — this plugin is a bundle with no runtime code`);
      }
    }

    // openclaw.plugin.json declares the same server as mcp.json; a drifted URL is silent.
    const bundleServers = existsSync(mcpPath) ? readJson(mcpPath).mcpServers ?? {} : {};
    for (const [server, def] of Object.entries(oc.mcpServers ?? {})) {
      if (!def.url?.startsWith('https://')) fail(`${label}: openclaw.plugin.json MCP server "${server}" must use https`);
      if (!bundleServers[server]) {
        fail(`${label}: openclaw.plugin.json MCP server "${server}" is not in mcp.json`);
      } else if (bundleServers[server].url !== def.url) {
        fail(`${label}: MCP server "${server}" url differs between openclaw.plugin.json and mcp.json`);
      }
    }

    // OpenClaw detects bundle manifests in this order: .codex-plugin, .cursor-plugin,
    // .claude-plugin, then openclaw.plugin.json, and reads MCP servers from the
    // winner. OpenClaw only offers Sign in for `auth: "oauth"`, a key the Agent
    // Plugins mcp.json schema rejects, so the Codex manifest inlines the server.
    // The Claude, Cursor and Agent Plugins files stay untouched by the OpenClaw work.
    const codexPath = join(dir, '.codex-plugin', 'plugin.json');
    if (!existsSync(codexPath)) {
      fail(`${label}: missing .codex-plugin/plugin.json — without it OpenClaw shows no Sign in`);
    } else {
      const codex = readJson(codexPath);
      const claude = readJson(join(dir, '.claude-plugin', 'plugin.json'));
      if (codex.version !== expected) fail(`${label}: .codex-plugin/plugin.json version "${codex.version}" != marketplace "${expected}"`);
      for (const key of ['name', 'description']) {
        if (codex[key] !== claude[key]) fail(`${label}: .codex-plugin/plugin.json ${key} differs from .claude-plugin/plugin.json`);
      }
      if (codex.skills !== './skills') fail(`${label}: .codex-plugin/plugin.json must set "skills": "./skills"`);
      if (typeof codex.mcpServers !== 'object' || codex.mcpServers === null) {
        fail(`${label}: .codex-plugin/plugin.json must inline mcpServers with auth "oauth" for OpenClaw sign-in`);
      } else {
        for (const [server, def] of Object.entries(bundleServers)) {
          const inline = codex.mcpServers[server];
          if (!inline) fail(`${label}: .codex-plugin/plugin.json is missing MCP server "${server}" from mcp.json`);
          else {
            if (inline.url !== def.url) fail(`${label}: MCP server "${server}" url differs between .codex-plugin/plugin.json and mcp.json`);
            if (inline.auth !== 'oauth') fail(`${label}: .codex-plugin/plugin.json MCP server "${server}" needs "auth": "oauth" or OpenClaw shows no Sign in`);
          }
        }
      }
    }

    // clawhub CLI 0.27.0 rejects a bundle that carries more than one client manifest
    // ("requires exactly one supported bundle manifest"). .clawhubignore keeps the
    // Claude and Cursor manifests out of the ClawHub upload without touching them.
    const ignorePath = join(dir, '.clawhubignore');
    const ignored = existsSync(ignorePath) ? readFileSync(ignorePath, 'utf8').split(/\r?\n/).map((l) => l.trim()) : [];
    for (const manifestDir of ['.claude-plugin/', '.cursor-plugin/']) {
      if (existsSync(join(dir, manifestDir)) && !ignored.includes(manifestDir)) {
        fail(`${label}: ${rel}/.clawhubignore must list "${manifestDir}" so ClawHub sees exactly one bundle manifest`);
      }
    }

    // ClawHub publishes every skill under MIT-0 and rejects conflicting license
    // terms, so the OpenClaw-facing metadata and the plugin folder say MIT-0.
    const licensePath = join(dir, 'LICENSE');
    if (!existsSync(licensePath) || !/^MIT No Attribution/m.test(readFileSync(licensePath, 'utf8'))) {
      fail(`${label}: ${rel}/LICENSE must be the MIT-0 ("MIT No Attribution") text`);
    }
    const pkgLicense = existsSync(join(dir, 'package.json')) ? readJson(join(dir, 'package.json')).license : undefined;
    if (pkgLicense !== 'MIT-0') fail(`${label}: package.json license "${pkgLicense}" must be "MIT-0"`);

    // ClawHub only uses a bundled assets/icon.png (valid PNG, <= 512 KiB).
    const iconPath = join(dir, 'assets', 'icon.png');
    if (!existsSync(iconPath)) {
      fail(`${label}: missing assets/icon.png — ClawHub shows a generic plug icon without it`);
    } else {
      const icon = readFileSync(iconPath);
      if (icon.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') fail(`${label}: assets/icon.png is not a PNG`);
      if (icon.length > 512 * 1024) fail(`${label}: assets/icon.png exceeds ClawHub's 512 KiB limit`);
    }
  }
}

report();

function report() {
  for (const n of notes) console.warn(`warn  ${n}`);
  if (errors.length) {
    console.error(`\n${errors.length} version/manifest problem(s):\n`);
    for (const e of errors) console.error(`  ✗ ${e}`);
    console.error('');
    process.exit(1);
  }
  console.log('✓ manifests and skill versions are consistent');
}
