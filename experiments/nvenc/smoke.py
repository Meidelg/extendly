"""Encode synthetic NV12 frames with NVIDIA NVENC and record a small smoke result."""

from __future__ import annotations

import json
import os
import platform
import statistics
import subprocess
import sys
import time
from pathlib import Path

dependency_path = os.environ.get("PYNV_DEPS")
if dependency_path:
    deps = Path(dependency_path)
    sys.path.insert(0, str(deps))
    package_dlls = deps / "PyNvVideoCodec"
    _DLL_HANDLES = [os.add_dll_directory(str(package_dlls))] if os.name == "nt" and package_dlls.is_dir() else []
else:
    _DLL_HANDLES = []

import numpy as np  # noqa: E402
import PyNvVideoCodec as nvc  # noqa: E402


WIDTH = 640
HEIGHT = 360
FPS = 30
FRAME_COUNT = 12
OUTPUT = Path.cwd() / "nvenc-smoke.h264"
RESULT = Path.cwd() / "result.json"


def gpu_info() -> dict[str, str] | None:
    try:
        output = subprocess.check_output(
            ["nvidia-smi", "--query-gpu=name,driver_version", "--format=csv,noheader"],
            text=True,
            timeout=5,
        ).strip().splitlines()[0]
        name, driver = (part.strip() for part in output.split(",", 1))
        return {"name": name, "driver": driver}
    except (OSError, subprocess.SubprocessError, IndexError, ValueError):
        return None


def main() -> None:
    encoder = nvc.CreateEncoder(
        WIDTH,
        HEIGHT,
        "NV12",
        True,
        gpu_id=0,
        codec="h264",
        preset="P3",
        tuning_info="low_latency",
        rc="cbr",
        bitrate=1_500_000,
        fps=FPS,
        gop=FPS,
        bf=0,
    )

    y, x = np.indices((HEIGHT, WIDTH), dtype=np.uint16)
    encode_ms: list[float] = []
    packet_count = 0
    bitstream_bytes = 0
    started = time.perf_counter()

    def write_packets(packets, output) -> None:
        nonlocal packet_count, bitstream_bytes
        for packet in packets:
            data = bytes(packet["data"])
            output.write(data)
            packet_count += 1
            bitstream_bytes += len(data)

    try:
        with OUTPUT.open("wb") as output:
            for index in range(FRAME_COUNT):
                frame = np.empty(WIDTH * HEIGHT * 3 // 2, dtype=np.uint8)
                frame[: WIDTH * HEIGHT] = (32 + ((x + y + index * 17) % 190)).astype(np.uint8).ravel()
                frame[WIDTH * HEIGHT :] = 128
                frame_started = time.perf_counter()
                write_packets(encoder.Encode(frame), output)
                encode_ms.append((time.perf_counter() - frame_started) * 1000)

            flush_started = time.perf_counter()
            write_packets(encoder.EndEncode(), output)
            flush_ms = (time.perf_counter() - flush_started) * 1000
    finally:
        del encoder

    output_bytes = OUTPUT.stat().st_size
    prefix = OUTPUT.read_bytes()[:5]
    has_h264_sps_header = len(prefix) == 5 and prefix[:4] == b"\x00\x00\x00\x01" and prefix[4] & 0x1F == 7
    assert packet_count > 0 and bitstream_bytes > 0 and output_bytes == bitstream_bytes and has_h264_sps_header

    result = {
        "status": "PASS",
        "scope": "NVENC H.264 encode smoke only; no WebRTC or Safari test",
        "pynvvideocodec": nvc.__version__,
        "python": platform.python_version(),
        "platform": platform.platform(),
        "gpu": gpu_info(),
        "input": {"format": "NV12", "width": WIDTH, "height": HEIGHT, "fps": FPS, "frames": FRAME_COUNT},
        "encoder": {
            "codec": "h264",
            "preset": "P3",
            "tuning_info": "low_latency",
            "rate_control": "cbr",
            "bitrate_bps": 1_500_000,
            "gop": FPS,
            "b_frames": 0,
            "input_buffer": "CPU",
        },
        "output": {
            "path": OUTPUT.name,
            "bytes": output_bytes,
            "packets": packet_count,
            "annex_b_sps_header": has_h264_sps_header,
            "encode_call_ms_mean": round(statistics.mean(encode_ms), 3),
            "encode_call_ms_max": round(max(encode_ms), 3),
            "flush_ms": round(flush_ms, 3),
            "total_ms": round((time.perf_counter() - started) * 1000, 3),
        },
    }
    RESULT.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()

