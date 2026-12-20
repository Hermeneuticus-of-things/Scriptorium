'use strict';
const fs = require('node:fs');
const path = require('node:path');

// All instances must share the same lock directory, including portable ones.
module.exports = function profileRoot(app, env = process.env) {
  try {
    return app.getPath('appData');
  } catch (error) {
    const { APPDATA, USERPROFILE } = env;
    if (!APPDATA || !USERPROFILE || !path.isAbsolute(USERPROFILE) ||
        !path.isAbsolute(APPDATA) ||
        path.relative(path.join(USERPROFILE, 'AppData', 'Roaming'), APPDATA) !== '') throw error;
    fs.mkdirSync(APPDATA, { recursive: true });
    app.setPath('appData', APPDATA);
    return app.getPath('appData');
  }
};
