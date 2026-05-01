const express = require('express');
const path = require('path');
const fs = require('fs');
const os = require('os');

const app = express();
const PORT = 8080;

// static files
app.use(express.static(path.join(__dirname, 'public')));

// ── File System API ──
app.get('/api/files', (req, res) => {
  const requestedPath = req.query.path || os.homedir();
  const resolved = path.resolve(requestedPath);

  // block access outside home (safety)
  const home = os.homedir();
  if (!resolved.startsWith(home) && resolved !== '/') {
    return res.json({ error: 'Access denied', path: resolved, items: [] });
  }

  try {
    const stat = fs.statSync(resolved);
    if (!stat.isDirectory()) {
      return res.json({ error: 'Not a directory', path: resolved, items: [] });
    }

    const entries = fs.readdirSync(resolved, { withFileTypes: true });
    const items = [];

    for (const entry of entries) {
      // skip hidden files starting with .
      if (entry.name.startsWith('.')) continue;

      try {
        const fullPath = path.join(resolved, entry.name);
        const entryStat = fs.statSync(fullPath);
        items.push({
          name: entry.name,
          path: fullPath,
          isDir: entry.isDirectory(),
          size: entryStat.size,
          modified: entryStat.mtime.toISOString(),
          ext: entry.isDirectory() ? '' : path.extname(entry.name).slice(1).toLowerCase(),
        });
      } catch {
        // skip unreadable entries
      }
    }

    // directories first, then files, both alphabetical
    items.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    res.json({
      path: resolved,
      parent: path.dirname(resolved),
      items,
    });
  } catch (err) {
    res.json({ error: err.message, path: resolved, items: [] });
  }
});

// ── File preview API ──
app.get('/api/preview', (req, res) => {
  const filePath = req.query.path;
  if (!filePath) return res.json({ error: 'No path' });

  const resolved = path.resolve(filePath);
  const home = os.homedir();
  if (!resolved.startsWith(home)) {
    return res.json({ error: 'Access denied' });
  }

  const textExts = ['txt', 'md', 'js', 'ts', 'jsx', 'tsx', 'py', 'json', 'html', 'css', 'yml', 'yaml', 'toml', 'sh', 'bash', 'zsh', 'env', 'gitignore', 'swift', 'go', 'rs', 'java', 'kt', 'c', 'cpp', 'h', 'sql', 'xml', 'csv', 'log'];
  const ext = path.extname(resolved).slice(1).toLowerCase();

  if (!textExts.includes(ext)) {
    return res.json({ type: 'binary', ext, preview: `[Binary file: .${ext}]` });
  }

  try {
    const content = fs.readFileSync(resolved, 'utf-8');
    const lines = content.split('\n');
    const preview = lines.slice(0, 50).join('\n');
    const totalLines = lines.length;
    res.json({ type: 'text', ext, preview, totalLines });
  } catch (err) {
    res.json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n  NEXUS Motion Tracker`);
  console.log(`  http://localhost:${PORT}\n`);
});
