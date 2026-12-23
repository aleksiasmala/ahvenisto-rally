// Where things live. GAME_DIR and WORK_DIR override the defaults, for example to bake into a copy of the game.
const path = require('path');
const root = path.resolve(process.env.GAME_DIR || path.join(__dirname, '../..'));
const workDir = path.resolve(process.env.WORK_DIR || path.join(__dirname, '../work'));
exports.game = (...p) => path.join(root, ...p);
exports.work = (...p) => path.join(workDir, ...p);
