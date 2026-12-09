#!/usr/bin/env node

const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const backendRoot = path.resolve(projectRoot, '..', 'bb-agent-core');
const binaryName = process.platform === 'win32' ? 'bbcore.exe' : 'bbcore';
const binaryPath = path.join(backendRoot, 'target', 'release', binaryName);
const args = new Set(process.argv.slice(2));

if (args.has('--help')) {
  console.log(`Usage: bun run build:local [options]

Build the sibling bb-agent-core release binary and the BBUI renderer.

Options:
  --no-install     Do not copy bbcore into $CARGO_HOME/bin
  --no-frontend    Do not run the electron-vite renderer build
  --help           Show this help
`);
  process.exit(0);
}

if (!fs.existsSync(path.join(backendRoot, 'Cargo.toml'))) {
  throw new Error(`bb-agent-core checkout not found at ${backendRoot}`);
}

console.log('[build:local] building bbcore release');
execFileSync('cargo', ['build', '--release', '-p', 'bb-app'], {
  cwd: backendRoot,
  stdio: 'inherit',
});
if (!fs.existsSync(binaryPath)) {
  throw new Error(`release binary missing at ${binaryPath}`);
}

if (!args.has('--no-install')) {
  const cargoHome = process.env.CARGO_HOME || path.join(os.homedir(), '.cargo');
  const installDir = path.join(cargoHome, 'bin');
  const installedPath = path.join(installDir, binaryName);
  fs.mkdirSync(installDir, { recursive: true });
  fs.copyFileSync(binaryPath, installedPath);
  console.log(`[build:local] installed ${installedPath}`);
}

if (!args.has('--no-frontend')) {
  console.log('[build:local] building BBUI renderer');
  execFileSync(process.platform === 'win32' ? 'bun.cmd' : 'bun', ['run', 'package'], {
    cwd: projectRoot,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}

const hash = createHash('sha256').update(fs.readFileSync(binaryPath)).digest('hex');
console.log(`[build:local] bbcore sha256=${hash}`);
