"""Run a command within the same WSL boot, with bounded subprocess cleanup."""
import os
import signal
import subprocess
import sys
from pathlib import Path

BOOT = Path('/proc/sys/kernel/random/boot_id')


def main():
    expected, seconds, *command = sys.argv[1:]
    seconds = int(seconds)
    if not command or not 1 <= seconds <= 1200:
        raise ValueError('Invalid command or timeout')
    before = BOOT.read_text().strip()
    if expected != '-' and before != expected:
        print(f'INFRASTRUCTURE: WSL boot ID changed; expected {expected}, observed {before}', file=sys.stderr)
        return 75
    child = subprocess.Popen(command, start_new_session=True)

    def terminate():
        if child.poll() is not None:
            return
        try:
            os.killpg(child.pid, signal.SIGTERM)
            child.wait(timeout=5)
        except subprocess.TimeoutExpired:
            os.killpg(child.pid, signal.SIGKILL)
            child.wait()
        except ProcessLookupError:
            child.wait()

    def interrupted(signum, _frame):
        terminate()
        raise SystemExit(128 + signum)

    signal.signal(signal.SIGTERM, interrupted)
    signal.signal(signal.SIGINT, interrupted)
    try:
        try:
            code = child.wait(timeout=seconds)
        except subprocess.TimeoutExpired:
            terminate()
            print(f'Command deadline exceeded: {seconds}s', file=sys.stderr)
            code = 124
    finally:
        terminate()
    after = BOOT.read_text().strip()
    if before != after:
        print(f'INFRASTRUCTURE: WSL boot ID changed; {before} -> {after}', file=sys.stderr)
        return 75
    return code if code >= 0 else 128 - code


if __name__ == '__main__':
    sys.exit(main())
