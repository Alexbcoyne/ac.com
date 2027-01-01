#!/usr/bin/env python3
"""Send this Raspberry Pi's vitals to alexandercoyne.com. Cron runs it once a minute.

It sends seven readings and nothing else: no name, address or network details.
The token is read from ~/.config/ac-heartbeat. Setup steps are in docs/SETUP.md.
Run it with --show to print the readings without sending them.
"""
import json
import os
import shutil
import sys
import time
import urllib.request

URL = os.environ.get("AC_HEARTBEAT_URL", "https://alexandercoyne.com/api/pi")
TOKEN_FILE = os.path.expanduser("~/.config/ac-heartbeat")


def read(path):
    with open(path) as file:
        return file.read()


def cpu_times():
    fields = [int(n) for n in read("/proc/stat").splitlines()[0].split()[1:9]]
    return sum(fields), fields[3] + fields[4]  # all time, and time spent idle or waiting


def cpu_percent():
    total, idle = cpu_times()
    time.sleep(2)
    total2, idle2 = cpu_times()
    return max(0.0, min(100.0, 100 * (1 - (idle2 - idle) / max(1, total2 - total))))


def memory_percent():
    sizes = {line.split(":")[0]: int(line.split()[1]) for line in read("/proc/meminfo").splitlines()}
    return 100 * (1 - sizes["MemAvailable"] / sizes["MemTotal"])


def disk_percent():
    disk = shutil.disk_usage("/")
    return 100 * disk.used / (disk.used + disk.free)


def readings():
    return {
        "temp": int(read("/sys/class/thermal/thermal_zone0/temp")) / 1000,
        "cpu": round(cpu_percent(), 1),
        "memory": round(memory_percent(), 1),
        "disk": round(disk_percent(), 1),
        "uptime": int(float(read("/proc/uptime").split()[0])),
        "load": [round(n, 2) for n in os.getloadavg()],
    }


def main():
    data = readings()
    if "--show" in sys.argv:
        print(json.dumps(data, indent=2))
        return
    request = urllib.request.Request(
        URL,
        data=json.dumps(data).encode(),
        headers={
            "authorization": "Bearer " + read(TOKEN_FILE).strip(),
            "content-type": "application/json",
            "user-agent": "ac-heartbeat/1",
        },
    )
    urllib.request.urlopen(request, timeout=15).close()


if __name__ == "__main__":
    try:
        main()
    except Exception as problem:
        sys.exit(f"Heartbeat not sent: {problem}")
