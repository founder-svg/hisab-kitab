const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'client', 'dist');

if (!fs.existsSync(distDir)) {
  console.error('client/dist not found. Run npm run build inside client/ first.');
  process.exit(1);
}

// Clear old root assets/ before copying fresh Vite hashed bundles
const rootAssetsDir = path.join(rootDir, 'assets');
if (fs.existsSync(rootAssetsDir)) {
  fs.rmSync(rootAssetsDir, { recursive: true, force: true });
}

for (const entry of fs.readdirSync(distDir)) {
  const src = path.join(distDir, entry);
  const dest = path.join(rootDir, entry);
  fs.cpSync(src, dest, { recursive: true, force: true });
}

// Ensure .nojekyll exists so GitHub Pages serves static files directly instead of Jekyll README
fs.writeFileSync(path.join(rootDir, '.nojekyll'), '');

console.log('Synced client/dist to repository root for GitHub Pages.');
