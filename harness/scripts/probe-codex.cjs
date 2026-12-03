'use strict';

const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createInterface } = require('node:readline');

const cwd = fs.realpathSync(process.cwd());
const configPath = path.join(cwd, '.codex', 'config.toml');
const rolesPath = path.join(cwd, '.codex', 'agents');
const expectedSkills = ['task-execute', 'task-verify', 'visual-regression', 'release-reproduce'];

function roleInventory() {
  if (!fs.existsSync(rolesPath)) return [];
  if (fs.realpathSync(rolesPath) !== rolesPath) throw new Error('Agent directory resolves outside its expected path.');
  return fs.readdirSync(rolesPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /^[a-z][a-z0-9_-]*\.toml$/.test(entry.name))
    .map((entry) => entry.name.slice(0, -5))
    .sort();
}

function isolatedEnvironment(probeHome) {
  const environment = {};
  const permitted = /^(?:PATH|PATHEXT|SystemRoot|SystemDrive|WINDIR|COMSPEC|ProgramFiles(?:\(x86\))?|ProgramData|TEMP|TMP|LANG|LC_ALL)$/i;
  for (const [key, value] of Object.entries(process.env)) {
    if (permitted.test(key)) environment[key] = value;
  }
  environment.CODEX_HOME = probeHome;
  environment.OTEL_SDK_DISABLED = 'true';
  return environment;
}

function inspectCodex(probeHome) {
  const windows = process.platform === 'win32';
  const args = [
    'app-server', '--strict-config', '--listen', 'stdio://',
    '-c', 'analytics.enabled=false', '-c', 'cli_auth_credentials_store="file"',
    '-c', 'mcp_oauth_credentials_store="file"',
  ];

  return new Promise((resolve, reject) => {
    const child = spawn(windows ? 'codex.exe' : 'codex', args, {
      cwd,
      env: isolatedEnvironment(probeHome),
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
    });
    const results = new Map();
    const requested = new Map([
      [2, ['config/read', { cwd, includeLayers: true }]],
      [3, ['skills/list', { cwds: [cwd], forceReload: true }]],
    ]);
    if (windows) requested.set(4, ['windowsSandbox/readiness']);
    let bytes = 0;
    let failure;
    let initialized = false;

    function stop(message) {
      failure ||= new Error(message);
      child.kill();
    }

    function send(method, id, params) {
      child.stdin.write(JSON.stringify({
        method,
        ...(id === undefined ? {} : { id }),
        ...(params === undefined ? {} : { params }),
      }) + '\n');
    }

    const timer = setTimeout(() => stop('Codex configuration probe timed out.'), 12000);
    child.on('error', () => {
      clearTimeout(timer);
      reject(new Error('Could not launch the local Codex CLI.'));
    });
    child.stdin.on('error', () => stop('Codex did not accept the probe request.'));
    child.stdout.on('data', (chunk) => {
      bytes += chunk.length;
      if (bytes > 2 * 1024 * 1024) stop('Codex probe output exceeded its byte limit.');
    });
    createInterface({ input: child.stdout }).on('line', (line) => {
      let reply;
      try {
        reply = JSON.parse(line);
      } catch {
        stop('Codex returned invalid JSONL.');
        return;
      }
      if (reply.id === 1) {
        if (initialized || reply.error || !reply.result) {
          stop('Codex initialization failed.');
          return;
        }
        initialized = true;
        send('initialized');
        for (const [id, [method, params]] of requested) send(method, id, params);
        return;
      }
      if (!requested.has(reply.id)) return;
      if (reply.error || results.has(reply.id) || !reply.result) {
        stop('Codex probe RPC failed: ' + requested.get(reply.id)[0]);
        return;
      }
      results.set(reply.id, reply.result);
      if (results.size === requested.size) child.stdin.end();
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (failure) reject(failure);
      else if (code !== 0 || results.size !== requested.size) {
        reject(new Error('Codex closed before completing the configuration probe.'));
      } else resolve(results);
    });
    send('initialize', 1, {
      clientInfo: { name: 'usaco_campaign_probe', title: 'USACO Codex configuration probe', version: '1.0.0' },
      capabilities: { experimentalApi: true },
    });
  });
}

function smokeSandbox(probeHome, profileName) {
  if (process.platform !== 'win32' || typeof profileName !== 'string') {
    return { status: 'NOT_RUN' };
  }
  const marker = 'usaco-campaign-sandbox-smoke';
  const result = spawnSync('codex.exe', [
    'sandbox', '-C', cwd, '-P', profileName, '--', 'cmd.exe', '/d', '/c', 'echo', marker,
  ], {
    cwd,
    env: isolatedEnvironment(probeHome),
    timeout: 30000,
    maxBuffer: 65536,
    windowsHide: true,
    encoding: 'utf8',
  });
  if (result.status === 0 && result.stdout.trim() === marker) return { status: 'PASS' };
  if (/native MXC is unavailable on this executor/i.test(result.stderr ?? '')) {
    return { status: 'BLOCKED', reason: 'Native MXC is unavailable on this executor.' };
  }
  return { status: 'FAIL', exitCode: result.status };
}

async function main() {
  const argumentsList = process.argv.slice(2);
  if (argumentsList.length > 1 || (argumentsList.length === 1 && argumentsList[0] !== '--sandbox-smoke')) {
    throw new Error('Run from the project root with no arguments or --sandbox-smoke.');
  }
  if (!fs.existsSync(configPath) || fs.realpathSync(configPath) !== configPath) {
    throw new Error('Run from a project root with a local .codex/config.toml.');
  }
  const files = roleInventory();
  // A synthetic Codex home containing only explicit test trust keeps this probe
  // separate from the owner's sign-in, configuration and persisted trust.
  const probeHome = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'usaco-codex-probe-'));
  fs.writeFileSync(path.join(probeHome, 'config.toml'),
    '[projects.' + JSON.stringify(cwd) + ']\ntrust_level = "trusted"\n', { flag: 'wx' });
  const result = await inspectCodex(probeHome);
  const inspection = result.get(2);
  const { config } = inspection;
  const projectLoaded = inspection.layers?.some((layer) => {
    if (layer.name?.type !== 'project' || layer.disabledReason) return false;
    const projectDirectory = layer.name.dotCodexFolder;
    return typeof projectDirectory === 'string'
      && path.normalize(projectDirectory) === path.dirname(configPath);
  }) ?? false;
  const profile = config.permissions?.[config.default_permissions];
  const discoveredSkills = (result.get(3).data ?? []).flatMap((entry) => entry.skills ?? []);
  const skills = expectedSkills.filter((name) => discoveredSkills.some(
    (skill) => skill.name === name && skill.enabled &&
      path.resolve(skill.path) === path.join(cwd, '.agents', 'skills', name, 'SKILL.md'),
  ));
  const effectiveRoles = files.filter((name) => Object.hasOwn(config.agents ?? {}, name));
  const sandbox = ['mxc', 'elevated'].includes(config.windows?.sandbox)
    ? config.windows.sandbox : null;
  const approval = config.approval_policy === 'on-request' ? 'on-request' : null;
  const authentication = config.forced_login_method === 'chatgpt' ? 'chatgpt' : null;
  const workspaceWrite = profile?.extends === ':workspace' || config.sandbox_mode === 'workspace-write';
  const shellNetwork = profile?.network?.enabled ?? config.sandbox_workspace_write?.network_access;
  const credentialReadDenials = ['~/.codex', '~/.ssh', '~/.aws', '~/.git-credentials', '~/.config/gh', '~/.npmrc']
    .every((credentialPath) => profile?.filesystem?.[credentialPath] === 'deny');
  const readiness = result.get(4)?.status === 'ready' ? 'ready' : null;
  const children = config.agents?.max_concurrent_threads_per_session ?? config.agents?.max_threads;
  const depth = config.agents?.max_depth;
  const highReasoning = config.model_reasoning_effort === 'high';
  const v1Selected = config.features?.multi_agent_v2 === false;
  const passed = projectLoaded && approval && authentication && workspaceWrite && shellNetwork === false
    && (process.platform !== 'win32' || (sandbox && (sandbox !== 'mxc' || readiness)))
    && children === 4 && depth === 1
    && highReasoning && v1Selected && credentialReadDenials
    && skills.length === expectedSkills.length && files.length === 7;
  const execution = passed && argumentsList.length ? smokeSandbox(probeHome, config.default_permissions) : { status: 'NOT_RUN' };

  console.log(JSON.stringify({
    status: passed ? 'PASS' : 'FAIL',
    projectLoaded, approval, authentication, workspaceWrite,
    shellNetworkDisabled: shellNetwork === false, credentialReadDenials, sandbox, readiness, execution,
    maximumChildren: Number.isInteger(children) ? children : null,
    v1MaximumDepth: Number.isInteger(depth) ? depth : null,
    highReasoning, v1Selected, skills,
    agents: { files, reportedByConfigRpc: effectiveRoles, spawnProbe: 'NOT_RUN' },
    isolatedProbeHome: probeHome,
  }, null, 2));
  if (!passed || (argumentsList.length && execution.status !== 'PASS')) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message.startsWith('Codex') || error.message.startsWith('Run from')
    ? error.message : 'Local Codex configuration probe could not complete.');
  process.exitCode = 1;
});
