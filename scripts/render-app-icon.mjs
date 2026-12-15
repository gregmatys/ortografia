// Renderuje istniejący znak WWW do rozmiaru wymaganego przez Apple.
import { webkit } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { PNG } from 'pngjs';
const browser = await webkit.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 1024 }, deviceScaleFactor: 1 });
  const svg = readFileSync('src/public/quiz/favicon.svg', 'utf8');
  await page.setContent(`<style>html,body{margin:0;width:1024px;height:1024px;background:#ffc64d}svg{width:1024px;height:1024px}</style>${svg}`);
  await page.screenshot({ path: 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', omitBackground: false });
} finally { await browser.close(); }
// Usunięcie kanału alfa wymagane przez App Store; piksele pozostają bez zmian.
const iconPath = 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png';
writeFileSync(iconPath, PNG.sync.write(PNG.sync.read(readFileSync(iconPath)), { colorType: 2 }));
