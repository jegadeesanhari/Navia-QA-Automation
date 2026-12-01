"""Bounded lab-only workload, driven by fresh local Prometheus samples."""
import argparse
import math
import mmap
import multiprocessing as mp
import os
import signal
import time
import urllib.parse
import urllib.request
import json
from pathlib import Path

MIB = 1024 * 1024
PAGE = os.sysconf('SC_PAGE_SIZE')


def metric(query):
    endpoint = 'http://127.0.0.1:9090/api/v1/query?'
    def get(expression):
        with urllib.request.urlopen(endpoint + urllib.parse.urlencode({'query': expression}), timeout=5) as response:
            body = json.load(response)
        rows = body['data']['result']
        if body['status'] != 'success' or len(rows) != 1:
            raise RuntimeError(f'Missing or ambiguous metric: {expression}')
        result = float(rows[0]['value'][1])
        if not math.isfinite(result):
            raise RuntimeError(f'Invalid metric: {expression}')
        return result
    if abs(time.time() - get(f'timestamp({query})')) > 45:
        raise RuntimeError(f'Stale metric: {query}')
    value = get(query)
    if not 0 <= value <= 100:
        raise RuntimeError(f'Out of range: {value}')
    return value


def available_mib():
    with open('/proc/meminfo', encoding='utf-8') as source:
        for line in source:
            if line.startswith('MemAvailable:'):
                return int(line.split()[1]) / 1024
    raise RuntimeError('Missing MemAvailable')


def cpu_worker(duty, stopped):
    period = 0.2
    while not stopped.is_set():
        start = time.monotonic()
        end = start + period * duty.value / 100
        x = 1
        while time.monotonic() < end:
            x = (x * 1664525 + 1013904223) & 0xffffffff
        stopped.wait(max(0, start + period - time.monotonic()))


def run(args):
    # The parent alone handles SIGTERM; subprocesses are joined/terminated in finally.
    stopped = mp.Event()
    def halt(*_):
        stopped.set()
    signal.signal(signal.SIGTERM, halt)
    signal.signal(signal.SIGINT, halt)
    stop_file = Path(args.stop_path)
    def stopping():
        return stopped.is_set() or stop_file.exists()
    deadline = time.monotonic() + (700 if args.mode == 'cpu' else 820)
    blocks = []
    allocated = 0
    workers = []
    duty = mp.Value('i', min(98, args.initial) if args.mode == 'cpu' else 0)
    def allocate(amount):
        nonlocal allocated
        while amount > 0 and not stopping() and time.monotonic() < deadline:
            chunk = min(16, amount, 1024 - allocated)
            if chunk <= 0 or available_mib() < 320 + chunk:
                print(f'Headroom limit: allocated={allocated} MiB available={available_mib():.1f} MiB', flush=True)
                break
            block = mmap.mmap(-1, chunk * MIB)
            try:
                for offset in range(0, chunk * MIB, PAGE):
                    if offset % MIB == 0 and (stopping() or time.monotonic() >= deadline):
                        block.close()
                        return
                    block[offset] = 1
            except BaseException:
                block.close()
                raise
            blocks.append((block, chunk))
            allocated += chunk
            amount -= chunk
    def release(amount):
        nonlocal allocated
        while blocks and amount > 0:
            block, chunk = blocks.pop()
            block.close()
            allocated -= chunk
            amount -= chunk
    def sweep():
        # Read existing pages, never grow allocation here.
        checksum = 0
        for block, chunk in blocks:
            for offset in range(0, chunk * MIB, PAGE):
                if offset % MIB == 0 and (stopping() or time.monotonic() >= deadline):
                    return
                checksum += block[offset]
        print(f'Page sweep checksum={checksum}', flush=True)
    try:
        if args.mode == 'cpu':
            # Linux fork context: worker does not need to serialize the controller.
            for _ in range(args.cores):
                worker = mp.Process(target=cpu_worker, args=(duty, stopped), daemon=True)
                worker.start()
                workers.append(worker)
        else:
            allocate(args.initial)
        print(f'Adaptive {args.mode} started, target={args.target}%, initial={args.initial}, allocated={allocated} MiB', flush=True)
        started = time.monotonic()
        next_adjust = started + (60 if args.mode == 'cpu' else 30)
        next_sample = started
        next_sweep = started + 15
        first_in_band = None
        errors = 0
        # Stop signal comes only after test notification validation, or after a test failure.
        while not stopping() and time.monotonic() < deadline:
            now = time.monotonic()
            if args.mode == 'cpu' and any(not worker.is_alive() for worker in workers):
                raise RuntimeError('CPU worker exited prematurely')
            if args.mode == 'ram':
                if available_mib() < 320:
                    release(32)
                    print(f'Safety release: {allocated} MiB remains', flush=True)
                if now >= next_sweep:
                    sweep()
                    next_sweep = time.monotonic() + 15
            if now >= next_sample:
                next_sample = now + 15
                try:
                    value = metric(f'navia:{args.mode}_usage_percent')
                    errors = 0
                except Exception as error:
                    errors += 1
                    print(f'Metric read failure {errors}: {error}', flush=True)
                    if errors >= 3:
                        raise
                    stopped.wait(1)
                    continue
                print(f'Metric={value:.2f}% target={args.target}% duty={duty.value}% allocated={allocated} MiB available={available_mib():.1f} MiB', flush=True)
                if abs(value - args.target) <= 3 and first_in_band is None:
                    first_in_band = now
                if first_in_band is not None and now - first_in_band >= args.seconds:
                    raise RuntimeError('Maximum hold elapsed before test requested workload stop')
                if now >= next_adjust:
                    if args.mode == 'cpu':
                        if value < args.target - 2:
                            duty.value = min(98, duty.value + 5)
                        elif value > args.target + 2:
                            duty.value = max(5, duty.value - 5)
                        next_adjust = time.monotonic() + 60
                    else:
                        if value < args.target - 1:
                            allocate(16 if args.target - value < 3 else 32)
                        elif value > args.target + 1:
                            release(16 if value - args.target < 3 else 32)
                        next_adjust = time.monotonic() + 30
            stopped.wait(0.5)
        if not stop_file.exists():
            raise RuntimeError('Workload deadline or termination reached before explicit stop')
    finally:
        stopped.set()
        for worker in workers:
            worker.join(timeout=2)
            if worker.is_alive():
                worker.kill()
                worker.join(timeout=2)
        release(1024)
        print('Memory released' if args.mode == 'ram' else 'CPU workers released', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('mode', choices=['cpu', 'ram'])
    parser.add_argument('target', type=int, choices=[65, 75, 82, 83])
    parser.add_argument('initial', type=int)
    parser.add_argument('cores', type=int)
    parser.add_argument('seconds', type=int)
    parser.add_argument('stop_path')
    args = parser.parse_args()
    if not 1 <= args.seconds <= 480 or not 1 <= args.cores <= 2 or args.cores > len(os.sched_getaffinity(0)):
        parser.error('Unsafe duration or CPU count')
    if not 1 <= args.initial <= (98 if args.mode == 'cpu' else 1024):
        parser.error('Unsafe initial workload')
    if not args.stop_path.startswith('/tmp/navia-workload-') or not args.stop_path.endswith('.stop') or '/' in args.stop_path[len('/tmp/'):]:
        parser.error('Invalid stop path')
    run(args)
