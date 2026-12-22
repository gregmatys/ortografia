"""Testy obsługi opóźnień symulatora bez uruchamiania Xcode."""
import importlib.util
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

script = Path(__file__).resolve().parents[1] / 'scripts' / 'simulator-smoke.py'
spec = importlib.util.spec_from_file_location('simulator_smoke', script)
smoke = importlib.util.module_from_spec(spec)
spec.loader.exec_module(smoke)


class SimulatorScreenTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.image = Path(directory.name) / 'iPhone.png'
        self.capture = self.mock(smoke, 'simctl')
        self.verify = self.mock(smoke.subprocess, 'run')
        self.mock(smoke.time, 'sleep')
        self.timeout = subprocess.TimeoutExpired('simctl', 90)

    def mock(self, module, name):
        replacement = patch.object(module, name)
        self.addCleanup(replacement.stop)
        return replacement.start()

    def test_timeout_removes_partial_image_and_checks_retry(self):
        def capture(*args, **kwargs):
            if self.capture.call_count == 1:
                self.image.write_bytes(b'partial')
                raise self.timeout
            self.assertFalse(self.image.exists())
            self.image.write_bytes(b'fresh')

        self.capture.side_effect = capture
        self.verify.return_value = subprocess.CompletedProcess('node', 0)
        smoke.check_screen('device', self.image)
        self.assertEqual(self.image.read_bytes(), b'fresh')
        self.assertEqual(self.capture.call_count, 2)
        self.verify.assert_called_once_with(
            ['node', 'scripts/check-simulator-screen.mjs', self.image], timeout=30)

    def test_second_timeout_fails(self):
        self.capture.side_effect = self.timeout
        with self.assertRaises(subprocess.TimeoutExpired):
            smoke.check_screen('device', self.image)
        self.assertEqual(self.capture.call_count, 2)
        self.verify.assert_not_called()

    def test_blank_frame_does_not_reset_retry_budget(self):
        self.capture.side_effect = [self.timeout, None, self.timeout]
        self.verify.return_value = subprocess.CompletedProcess('node', 2)
        with self.assertRaises(subprocess.TimeoutExpired):
            smoke.check_screen('device', self.image)
        self.assertEqual(self.capture.call_count, 3)

    def test_blank_screen_still_fails_after_retry(self):
        self.capture.side_effect = [self.timeout] + [None] * 6
        self.verify.return_value = subprocess.CompletedProcess('node', 2)
        with self.assertRaisesRegex(RuntimeError, 'pusty'):
            smoke.check_screen('device', self.image)
        self.assertEqual(self.verify.call_count, 6)

    def test_simctl_error_is_not_retried(self):
        self.capture.side_effect = subprocess.CalledProcessError(1, 'simctl')
        with self.assertRaises(subprocess.CalledProcessError):
            smoke.check_screen('device', self.image)
        self.capture.assert_called_once()
        self.verify.assert_not_called()


if __name__ == '__main__':
    unittest.main()
