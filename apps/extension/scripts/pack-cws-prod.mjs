import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');
const extRoot = path.resolve(__dirname, '..');
const distDir = path.join(extRoot, 'dist');

const prodApiUrl = (
  process.env.SPREE_PROD_API_URL ||
  process.env.VITE_API_URL ||
  'https://spree-api-production.up.railway.app'
)
  .trim()
  .replace(/\/+$/, '');

if (!prodApiUrl || !prodApiUrl.startsWith('https://')) {
  console.error(
    'ERROR: Set SPREE_PROD_API_URL to your deployed HTTPS API origin first.\n' +
      'Example (PowerShell): $env:SPREE_PROD_API_URL="https://spree-api.onrender.com"; npm run pack:cws'
  );
  process.exit(1);
}

const apiOrigin = new URL(prodApiUrl).origin;

// 1) Build extension with VITE_API_URL baked into popup & background service worker
console.log(`[pack:cws] Building production extension targeting ${apiOrigin}...`);
execSync('npm run build:extension', {
  cwd: repoRoot,
  stdio: 'inherit',
  env: { ...process.env, VITE_API_URL: apiOrigin },
});

// 2) Rewrite dist/manifest.json with strict Chrome Web Store permissions (no localhost, no https://*/* host_permissions)
const manifestPath = path.join(distDir, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

manifest.host_permissions = [`${apiOrigin}/*`];
manifest.content_scripts = [
  {
    matches: [
      'https://*.paystack.com/*',
      'https://*.paystack.co/*',
      'https://*.paystack.shop/*',
      'https://*.flutterwave.com/*',
      'https://*.flutterwave.store/*',
      'https://*.ravepay.co/*',
      'https://*.korapay.com/*',
      'https://*.koraapi.com/*',
      'https://*.monnify.com/*',
      'https://*.moniepoint.com/*',
      'https://*.nomba.com/*',
      'https://*.squadco.com/*',
      'https://*.habaripay.com/*',
      'https://*.interswitchng.com/*',
      'https://*.quickteller.com/*',
      'https://*.remita.net/*',
      'https://*.opaycheckout.com/*',
      'https://*.opayweb.com/*',
      'https://*.palmpay.com/*',
      'https://*.seerbit.com/*',
      'https://*.seerbitapi.com/*',
      'https://*.budpay.com/*',
      'https://*.ercaspay.com/*',
      'https://*.payaza.africa/*',
      'https://*.fincra.com/*',
      'https://*.credocentral.com/*',
      'https://*.hydrogenpay.com/*',
      'https://*.alatpay.ng/*',
      'https://*.xpresspay.com.ng/*',
      'https://*.coralpay.com/*',
      'https://*.klasha.com/*',
      'https://*.voguepay.com/*',
      'https://*.payvessel.com/*',
      'https://*.lenco.co/*',
      'https://*.paga.com/*',
      'https://*.kongapay.com/*',
      'https://*.konga.com/*',
      'https://*.jumia.com.ng/*',
      'https://*.jumiapay.com/*',
      'https://*.jiji.ng/*',
      'https://*.chowdeck.com/*',
      'https://*.mainstack.me/*',
      'https://*.bumpa.shop/*',
      'https://*.selar.co/*',
      'https://*.selar.com/*',
      'https://*.tix.africa/*',
      'https://*.wakanow.com/*',
      'https://*.flyairpeace.com/*',
      'https://*.ibomair.com/*',
      'https://*.glovoapp.com/*',
      'https://spendingspree.xyz/*',
      'https://*.spendingspree.xyz/*',
    ],
    all_frames: true,
    js: ['content.js'],
    run_at: 'document_idle',
  },
];

fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

// 3) Zip contents of dist/ cleanly for Chrome Web Store Developer Console upload
const zipPath = path.join(repoRoot, `spree-chrome-webstore-v${manifest.version}.zip`);
if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

if (process.platform === 'win32') {
  execSync(
    `powershell -NoProfile -Command "Compress-Archive -Path '${distDir}\\*' -DestinationPath '${zipPath}' -Force"`,
    { stdio: 'inherit' }
  );
} else {
  execSync(`cd "${distDir}" && zip -r "${zipPath}" .`, { stdio: 'inherit' });
}

console.log(`\n[pack:cws] Ready for Chrome Web Store upload: ${zipPath}`);
