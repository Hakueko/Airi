const fs = require('node:fs');
const path = require('node:path');

// Loads every command file in commands/<category>/*.js
function loadCommands() {
  const commands = new Map();
  const components = new Map(); // "poll" -> handler for customIds "poll:..."
  const modules = []; // every file, including listener-only ones
  const root = path.join(__dirname, '..', 'commands');
  for (const category of fs.readdirSync(root)) {
    const dir = path.join(root, category);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.js'))) {
      const mod = require(path.join(dir, file));
      modules.push(mod);
      if (mod.data) { mod.category = category; commands.set(mod.data.name, mod); }
      for (const [prefix, fn] of Object.entries(mod.components ?? {})) {
        if (components.has(prefix)) throw new Error(`Duplicate component prefix: ${prefix}`);
        components.set(prefix, fn);
      }
    }
  }
  return { commands, components, modules };
}

module.exports = { loadCommands };
