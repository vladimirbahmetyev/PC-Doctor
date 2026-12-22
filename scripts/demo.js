// npm run demo: the app with made-up data (demo/data.js), no PowerShell, nothing is scanned
const { spawn } = require('child_process');
const electron = require('electron');

spawn(electron, ['.'], { cwd: `${__dirname}/..`, stdio: 'inherit', env: { ...process.env, PCDOC_DEMO: '1' } })
  .on('exit', (code) => process.exit(code ?? 0));
