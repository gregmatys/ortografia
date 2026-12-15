import { spawnSync } from 'node:child_process';
const check = spawnSync('xcodebuild', ['-version'], { encoding: 'utf8' });
if (check.status !== 0 || !/Xcode (2[6-9]|[3-9]\d)/.test(check.stdout)) {
  console.error('Potrzebny jest pełny Xcode 26+ z iOS SDK, wybrany w Xcode → Settings → Locations. Command Line Tools nie wystarczą.');
  process.exit(1);
}
const result = spawnSync('xcodebuild', ['-project','ios/App/App.xcodeproj','-scheme','App','-configuration','Release','-sdk','iphonesimulator','-destination','generic/platform=iOS Simulator','-derivedDataPath','ios/DerivedData','CODE_SIGNING_ALLOWED=NO','build'], { stdio: 'inherit' });
process.exit(result.status ?? 1);
