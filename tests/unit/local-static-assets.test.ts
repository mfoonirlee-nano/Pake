import os from 'os';
import path from 'path';
import fsExtra from 'fs-extra';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { prepareLocalStaticAssets } from '../../bin/helpers/merge';
import { validateUrlInput } from '../../bin/utils/validate';
import type { PakeTauriConfig } from '../../bin/types';

function makeTauriConfig(): PakeTauriConfig {
  return {
    pake: {
      windows: [
        {
          url: '',
          url_type: 'web',
        },
      ],
    },
    bundle: {},
    app: {},
    build: {
      frontendDist: '../dist',
    },
  } as PakeTauriConfig;
}

describe('prepareLocalStaticAssets', () => {
  let tempRoot: string;
  let tauriRootDirectory: string;

  beforeEach(async () => {
    tempRoot = await fsExtra.mkdtemp(path.join(os.tmpdir(), 'pake-local-'));
    tauriRootDirectory = path.join(tempRoot, 'src-tauri');
    await fsExtra.ensureDir(tauriRootDirectory);
  });

  afterEach(async () => {
    await fsExtra.remove(tempRoot);
  });

  it('copies the entry directory and configures a local app URL', async () => {
    const siteDirectory = path.join(tempRoot, 'site');
    const entryPath = path.join(siteDirectory, 'index.html');
    await fsExtra.outputFile(
      entryPath,
      '<script src="./assets/app.js"></script>',
    );
    await fsExtra.outputFile(
      path.join(siteDirectory, 'assets', 'app.js'),
      'window.ready = true;',
    );

    const tauriConf = makeTauriConfig();
    await prepareLocalStaticAssets(entryPath, true, tauriConf, {
      frontendDist: '.pake/test-frontend',
      tauriRootDirectory,
    });

    const frontendDistPath = path.join(
      tauriRootDirectory,
      '.pake/test-frontend',
    );
    await expect(
      fsExtra.pathExists(path.join(frontendDistPath, 'index.html')),
    ).resolves.toBe(true);
    await expect(
      fsExtra.pathExists(path.join(frontendDistPath, 'assets', 'app.js')),
    ).resolves.toBe(true);
    expect(tauriConf.pake.windows[0].url).toBe('index.html');
    expect(tauriConf.pake.windows[0].url_type).toBe('local');
    expect(tauriConf.build?.frontendDist).toBe('.pake/test-frontend');
  });

  it('keeps single-file local packaging compatible without copying assets', async () => {
    const siteDirectory = path.join(tempRoot, 'single-file-site');
    const entryPath = path.join(siteDirectory, 'index.html');
    await fsExtra.outputFile(entryPath, '<h1>Local</h1>');
    await fsExtra.outputFile(
      path.join(siteDirectory, 'assets', 'app.js'),
      'window.ready = true;',
    );

    const tauriConf = makeTauriConfig();
    await prepareLocalStaticAssets(entryPath, false, tauriConf, {
      frontendDist: '.pake/test-frontend',
      tauriRootDirectory,
    });

    const frontendDistPath = path.join(
      tauriRootDirectory,
      '.pake/test-frontend',
    );
    await expect(
      fsExtra.pathExists(path.join(frontendDistPath, 'index.html')),
    ).resolves.toBe(true);
    await expect(
      fsExtra.pathExists(path.join(frontendDistPath, 'assets', 'app.js')),
    ).resolves.toBe(false);
    expect(tauriConf.pake.windows[0].url).toBe('index.html');
    expect(tauriConf.pake.windows[0].url_type).toBe('local');
  });

  it('does not overwrite the CLI build artifact when the site is copied', async () => {
    const packageDistCliPath = path.join(tempRoot, 'dist', 'cli.js');
    await fsExtra.outputFile(packageDistCliPath, 'existing cli artifact');

    const siteDirectory = path.join(tempRoot, 'site-with-cli-name');
    const entryPath = path.join(siteDirectory, 'index.html');
    await fsExtra.outputFile(entryPath, '<script src="./cli.js"></script>');
    await fsExtra.outputFile(path.join(siteDirectory, 'cli.js'), 'site script');

    const tauriConf = makeTauriConfig();
    await prepareLocalStaticAssets(entryPath, true, tauriConf, {
      frontendDist: '.pake/test-frontend',
      tauriRootDirectory,
    });

    await expect(fsExtra.readFile(packageDistCliPath, 'utf8')).resolves.toBe(
      'existing cli artifact',
    );
    await expect(
      fsExtra.readFile(
        path.join(tauriRootDirectory, '.pake/test-frontend', 'cli.js'),
        'utf8',
      ),
    ).resolves.toBe('site script');
  });

  it('rejects directories as local entry files', async () => {
    const tauriConf = makeTauriConfig();
    await fsExtra.ensureDir(path.join(tempRoot, 'site-directory'));

    await expect(
      prepareLocalStaticAssets(
        path.join(tempRoot, 'site-directory'),
        true,
        tauriConf,
        {
          frontendDist: '.pake/test-frontend',
          tauriRootDirectory,
        },
      ),
    ).rejects.toThrow(/requires an existing file/);
  });
});

describe('validateUrlInput local fallback', () => {
  it('keeps missing paths on the existing URL validation path', () => {
    expect(() => validateUrlInput('bad host/path')).toThrow(/invalid/i);
    expect(() => validateUrlInput('./missing-local-entry.html')).toThrow(
      /invalid/i,
    );
    expect(() =>
      validateUrlInput(
        path.join(os.tmpdir(), `missing-local-entry-${process.pid}.html`),
      ),
    ).toThrow(/invalid/i);
  });

  it('rejects unsupported and bare invalid URLs', () => {
    expect(() => validateUrlInput('invalid-url')).toThrow(/invalid/i);
    expect(() => validateUrlInput('not://a/valid[url]')).toThrow(/invalid/i);
  });

  it('continues to normalize common web and localhost URLs', () => {
    expect(validateUrlInput('example.com')).toBe('https://example.com');
    expect(validateUrlInput('localhost:3000')).toBe('https://localhost:3000');
    expect(validateUrlInput('http://localhost:3000')).toBe(
      'http://localhost:3000',
    );
    expect(validateUrlInput('http://myhost')).toBe('http://myhost');
  });
});
