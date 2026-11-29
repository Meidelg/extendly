# NVENC H.264 smoke

Изолированная проверка кодирования синтетических NV12 кадров в H.264 Annex B через NVIDIA PyNvVideoCodec. Она не проверяет WebRTC, Safari, IddCx или захват рабочего стола.

## Reproduce

Зависимости и результат остаются вне репозитория. В PowerShell из `experiments/nvenc`:

```powershell
$repo = (Resolve-Path '..\..').Path
$scratch = Join-Path (Split-Path $repo -Parent) 'extendly-nvenc-work'
$target = Join-Path $scratch 'deps'
New-Item -ItemType Directory -Force -Path $target | Out-Null
python -m pip --no-cache-dir install --no-deps --only-binary=:all: --target $target 'PyNvVideoCodec==2.2.4'
python -m pip --no-cache-dir install --only-binary=:all: --target $target 'numpy==2.5.5'

$env:PYNV_DEPS = $target
$out = Join-Path $scratch 'artifacts'
New-Item -ItemType Directory -Force -Path $out | Out-Null
Push-Location $out
try { python (Join-Path $repo 'experiments\nvenc\smoke.py') } finally { Pop-Location }
```

Скрипт использует CPU-буфер, H.264, `low_latency`, CBR и ноль B-кадров. Он создаёт 12 синтетических кадров 640×360 NV12 и проверяет наличие пакетов, размер потока и заголовок SPS в формате Annex B.

## Результат на ПК владельца

- Windows 10 build 19045; Python 3.13.17.
- NVIDIA GeForce RTX 4060; driver 621.01.
- PyNvVideoCodec 2.2.4; NumPy 2.5.5.
- **PASS**: 12 H.264 packets, 13,155 bytes; Annex B SPS header detected.
- Configured: 640×360 NV12 at 30 fps, P3, `low_latency`, CBR 1.5 Mbit/s, GOP 30, B-frames 0.
- On this run, Python wall time around `Encode()` calls averaged 0.406 ms and peaked at 3.808 ms; flushing took 0.322 ms; the whole run took 89.343 ms.

Времена включают накладные расходы Python и входного буфера; это не задержка GPU-кодирования, не сквозная задержка и не подтверждение FPS. Независимый декодер и счётчик загрузки NVENC не использовались. Выходные `.h264` и `result.json` сохраняются в текущей папке вне репозитория.

NVIDIA sources: [PyNvVideoCodec Windows/GPU requirements and distribution](https://developer.nvidia.com/pynvvideocodec), [API programming guide](https://docs.nvidia.com/video-technologies/pynvvideocodec/pynvc-api-prog-guide/latest/using_pynvvideocodec_apis.html), [Encoder API reference](https://docs.nvidia.com/video-technologies/pynvvideocodec/pynvc-api-reference/latest/encoder.html).

