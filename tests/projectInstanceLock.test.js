import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createProjectInstanceLock, keyFor, processStartMs } = require('../lib/projectInstanceLock.cjs');

const temps = [];
function tempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pneuma-project-lock-'));
  temps.push(dir);
  return dir;
}
afterEach(() => { while (temps.length) fs.rmSync(temps.pop(), { recursive: true, force: true }); });

describe('projectInstanceLock', () => {
  it('permite un singur owner pentru aceeași carte între procese', () => {
    const root = tempDir();
    const first = createProjectInstanceLock({ root, pid: 101, version: '1.2.7', execPath: 'first.exe', alive: () => true });
    // Synthetic owner: do not ask Windows PowerShell for the start time of fake PID 101.
    const second = createProjectInstanceLock({ root, pid: 202, version: '1.2.6', execPath: 'second.exe', alive: () => true, startMs: (pid) => { expect(pid).toBe(101); return 0; } });
    const project = path.join(tempDir(), 'book.scribner');
    expect(first.claim(project).ok).toBe(true);
    const result = second.claim(project);
    expect(result.ok).toBe(false);
    expect(result.owner).toMatchObject({ pid: 101, version: '1.2.7', execPath: 'first.exe' });
    expect(fs.existsSync(path.join(root, `${keyFor(project)}.json`))).toBe(true);
  });

  it('recuperează lockul rămas după un proces mort', () => {
    const root = tempDir();
    const first = createProjectInstanceLock({ root, pid: 101, version: '1.2.6', execPath: 'old.exe', alive: () => false });
    const second = createProjectInstanceLock({ root, pid: 202, version: '1.2.7', execPath: 'new.exe', alive: (pid) => pid !== 101 });
    const project = path.join(tempDir(), 'book.scribner');
    expect(first.claim(project).ok).toBe(true);
    expect(second.claim(project)).toMatchObject({ ok: true, recovered: true });
    expect(second.ownerOf(project)).toMatchObject({ pid: 202, version: '1.2.7' });
  });

  it('eliberarea nu șterge lockul preluat ulterior de alt proces', () => {
    const root = tempDir();
    const first = createProjectInstanceLock({ root, pid: 101, version: '1.2.6', execPath: 'old.exe', alive: () => false });
    const second = createProjectInstanceLock({ root, pid: 202, version: '1.2.7', execPath: 'new.exe', alive: (pid) => pid !== 101 });
    const project = path.join(tempDir(), 'book.scribner');
    first.claim(project);
    second.claim(project);
    first.release(project);
    expect(second.ownerOf(project)).toMatchObject({ pid: 202 });
    second.release(project);
    expect(second.ownerOf(project)).toBe(null);
  });
  it('recuperează lockul când PID-ul a fost refolosit de un proces pornit ulterior', () => {
    const root = tempDir();
    const first = createProjectInstanceLock({ root, pid: 101, execPath: 'old.exe', alive: () => true, startMs: () => null });
    const project = path.join(tempDir(), 'book.scribner');
    expect(first.claim(project).ok).toBe(true);
    const lockedAt = Date.parse(first.ownerOf(project).startedAt);
    const second = createProjectInstanceLock({ root, pid: 202, execPath: 'new.exe', alive: () => true, startMs: () => lockedAt + 60_000 });
    expect(second.claim(project)).toMatchObject({ ok: true, recovered: true });
    expect(second.ownerOf(project)).toMatchObject({ pid: 202 });
  });

  it('respectă lockul când procesul proprietar a pornit înaintea lockului', () => {
    const root = tempDir();
    const first = createProjectInstanceLock({ root, pid: 101, execPath: 'old.exe', alive: () => true, startMs: () => null });
    const project = path.join(tempDir(), 'book.scribner');
    first.claim(project);
    const lockedAt = Date.parse(first.ownerOf(project).startedAt);
    const second = createProjectInstanceLock({ root, pid: 202, execPath: 'new.exe', alive: () => true, startMs: () => lockedAt - 60_000 });
    expect(second.claim(project)).toMatchObject({ ok: false, owner: { pid: 101 } });
  });

  it('ora reală de pornire a procesului curent precede acum', () => {
    const ms = processStartMs(process.pid);
    if (ms != null) expect(ms).toBeLessThanOrEqual(Date.now());
  }, 15_000);
});
