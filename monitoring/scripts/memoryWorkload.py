
import sys
import time
import mmap
import os

if len(sys.argv) not in (3, 4) or (len(sys.argv) == 4 and sys.argv[3] != "--active"):
    raise SystemExit(
        "Usage: memoryWorkload.py <MiB> <seconds> [--active]"
    )

mib = int(sys.argv[1])
seconds = int(sys.argv[2])

if not 1 <= mib <= 1024:
    raise ValueError("Unsafe memory allocation")

if not 1 <= seconds <= 480:
    raise ValueError("Unsafe workload duration")

active = len(sys.argv) == 4


def diagnostics(phase):
    # Shared anonymous mmap may not be represented fully by VmSwap.
    with open("/proc/self/status", encoding="utf-8") as status:
        fields = [line.strip() for line in status if line.startswith(
            ("VmRSS:", "VmSwap:", "RssAnon:", "RssShmem:")
        )]
    print(f"{phase}: PID={os.getpid()} elapsed={time.monotonic()-started:.2f}s "
          + " | ".join(fields), flush=True)


size = mib * 1024 * 1024
page_size = os.sysconf("SC_PAGE_SIZE")

started = time.monotonic()

print(f"Allocating {mib} MiB", flush=True)

with mmap.mmap(-1, size) as memory:

    for offset in range(0, size, page_size):
        memory[offset] = 1

    allocation_time = time.monotonic() - started

    print(f"Touched {size} bytes", flush=True)

    print(
        f"Allocation completed in {allocation_time:.2f}s",
        flush=True
    )

    print(f"Holding memory for {seconds}s", flush=True)

    if not active:
        time.sleep(seconds)
    else:
        deadline = time.monotonic() + seconds
        diagnostics("Hold start")
        sweeps = 0
        while time.monotonic() < deadline:
            # Sleep between sweeps; read one byte per page, without growing allocation.
            time.sleep(min(15, max(0, deadline - time.monotonic())))
            if time.monotonic() >= deadline:
                break
            checksum = 0
            for offset in range(0, size, page_size):
                if offset % (1024 * 1024) == 0 and time.monotonic() >= deadline:
                    break
                checksum += memory[offset]
            sweeps += 1
            diagnostics(f"Sweep {sweeps}, checksum={checksum}")
        diagnostics("Hold end")

print("Memory released", flush=True)

print(
    f"Total execution: {time.monotonic() - started:.2f}s",
    flush=True
)
