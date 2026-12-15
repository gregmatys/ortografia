import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const project = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8');
for (const value of ['pl.ortolama.app', 'MARKETING_VERSION = 1.0.0;', 'IPHONEOS_DEPLOYMENT_TARGET = 15.0;', 'PrivacyInfo.xcprivacy in Resources', 'OrtoLamaNativePlugin.swift in Sources', 'TARGETED_DEVICE_FAMILY = "1,2"']) assert.ok(project.includes(value), value);
assert.ok(readFileSync('ios/App/CapApp-SPM/Package.swift','utf8').includes('exact: "8.7.1"'));
assert.ok(readFileSync('ios/App/App/SceneDelegate.swift','utf8').includes('OrtoLamaViewController()'));
if (process.platform === 'darwin') {
  const r = spawnSync('plutil', ['-lint', 'ios/App/App/Info.plist', 'ios/App/App/PrivacyInfo.xcprivacy', 'ios/App/App.xcodeproj/project.pbxproj'], { stdio: 'inherit' });
  assert.equal(r.status, 0);
}
console.log('Konfiguracja projektu iOS zweryfikowana; kompilacja wymaga Xcode 26+.');
