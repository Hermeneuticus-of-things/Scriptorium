import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';

const require = createRequire(import.meta.url);
const { createEngineRegistry } = require('../lib/engineRegistry.cjs');
const { locate, engineRegistry } = require('../lib/dted.cjs');
const { dtedRoot, dtedProgramDir, dtedManifestPath, dtedProgramDirFromRoot } = require('../lib/dtedPaths.cjs');

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pneuma-engine-'));

describe('EngineRegistry', () => {
  it('înregistrează descriptorul public fără resolver intern', async () => {
    const registry = createEngineRegistry([{ id: 'fake', kind: 'local-process', capabilities: ['offline'], resolve: ({ value }) => value }]);
    expect(registry.list()).toEqual([{ id: 'fake', kind: 'local-process', capabilities: ['offline'] }]);
    expect(registry.resolve('fake', { value: { command: 'fake' } })).toEqual({ command: 'fake' });
    await expect(registry.inspect('missing')).rejects.toThrow(/Engine necunoscut/);
  });

  it('expune D&TED ca engine local cu capabilități stabile', () => {
    expect(engineRegistry.get('dted')).toMatchObject({ id: 'dted', kind: 'local-process' });
    expect(engineRegistry.get('dted').capabilities).toEqual(expect.arrayContaining(['dictation', 'transcription', 'offline']));
  });
});

describe('canonical D&TED paths', () => {
  it('derivă root, program și manifest din LOCALAPPDATA', () => {
    const env = { LOCALAPPDATA: 'C:\\Users\\Test\\AppData\\Local' };
    const root = dtedRoot(env);
    expect(root).toBe(path.join(env.LOCALAPPDATA, 'Dictare&Transcriere Română'));
    expect(dtedProgramDir(env)).toBe(path.join(root, 'program'));
    expect(dtedManifestPath(env)).toBe(path.join(root, 'versiuni.json'));
    expect(dtedProgramDirFromRoot(root)).toBe(path.join(root, 'program'));
  });

  it('preferă programul canonical înaintea folderului legacy', () => {
    const local = temp();
    const env = { LOCALAPPDATA: local, ProgramFiles: temp() };
    const canonical = dtedProgramDir(env);
    fs.mkdirSync(canonical, { recursive: true });
    fs.writeFileSync(path.join(canonical, 'DTED.exe'), 'canonical');
    const legacy = path.join(env.LOCALAPPDATA, 'Programs', 'D&TED – Dictare și transcriere în limba română');
    fs.mkdirSync(legacy, { recursive: true });
    fs.writeFileSync(path.join(legacy, 'DTED.exe'), 'legacy');
    expect(locate({ platform: 'win32', env }).command).toBe(path.join(canonical, 'DTED.exe'));
    fs.rmSync(local, { recursive: true, force: true });
    fs.rmSync(env.ProgramFiles, { recursive: true, force: true });
  });
});
