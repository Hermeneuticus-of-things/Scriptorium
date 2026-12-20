const { execFileSync } = require('node:child_process');
const bin = process.platform === 'win32' ? 'pneuma-audit.exe' : 'pneuma-audit';
execFileSync('cargo', ['build','--locked','--release','--manifest-path','audit/Cargo.toml','--target-dir','audit/target'], { stdio: 'inherit' });
require('node:fs').copyFileSync('audit/target/release/' + bin, 'lib/' + bin);
