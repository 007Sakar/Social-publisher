
import os
import json
import time
from pathlib import Path
from faster_whisper import WhisperModel


# ============================================================
# CONFIGURATION
# ============================================================

MODEL_CONFIGS = {
    "small": {
        "model": "small",
        "compute_type": "float16"
    },
    "medium": {
        "model": "medium",
        "compute_type": "int8_float16"
    }
}

DEFAULT_MODEL = "medium"

DEFAULT_VAD = {
    "threshold": 0.25,
    "min_silence_duration_ms": 1000,
    "speech_pad_ms": 500
}

# Keep DLL handles alive while CTranslate2 uses CUDA.
_DLL_DIRECTORIES = []


# ============================================================
# GPU INITIALIZATION
# ============================================================

def configure_cuda():
    """
    Load NVIDIA DLL directories from the main project venv.
    Return True if CUDA is available.
    """

    global _DLL_DIRECTORIES

    nvidia_path = (
        Path(__file__).resolve().parents[2]
        / "venv"
        / "Lib"
        / "site-packages"
        / "nvidia"
    )

    if nvidia_path.exists():
        for folder in ["cudnn", "cublas", "cuda_nvrtc"]:
            dll_path = nvidia_path / folder / "bin"

            if dll_path.exists():
                try:
                    handle = os.add_dll_directory(str(dll_path))
                    _DLL_DIRECTORIES.append(handle)
                except OSError:
                    pass

    try:
        import ctranslate2
        return ctranslate2.get_cuda_device_count() > 0
    except Exception:
        return False


# ============================================================
# MODEL LOADING
# ============================================================

def load_model(model_size=DEFAULT_MODEL, device=None):
    """
    Load the selected Whisper model.
    """

    if model_size not in MODEL_CONFIGS:
        raise ValueError(
            f"Unsupported model: {model_size}. "
            f"Available: {list(MODEL_CONFIGS)}"
        )

    cuda_available = configure_cuda()

    if device is None:
        device = "cuda" if cuda_available else "cpu"

    if device == "cuda" and not cuda_available:
        raise RuntimeError("CUDA requested but no CUDA device is available.")

    config = MODEL_CONFIGS[model_size]

    compute_type = config["compute_type"]

    if device == "cpu":
        compute_type = "int8"

    print(f"Loading Whisper {model_size} on {device}...")

    model = WhisperModel(
        config["model"],
        device=device,
        compute_type=compute_type
    )

    print("Whisper model loaded successfully.")

    return model


# ============================================================
# TRANSCRIPTION
# ============================================================

def transcribe_video(
    video_path,
    model_size=DEFAULT_MODEL,
    language=None,
    vad_enabled=True,
    vad_settings=None,
    beam_size=5,
    output_dir="transcripts",
    retry_gaps=True
):
    """
    Transcribe audio from a video or audio file.

    Returns a dictionary containing:
    - Transcript segments
    - Language
    - Duration
    - Processing time
    - Coverage statistics
    - Detected transcript gaps
    """

    video_path = Path(video_path)

    if not video_path.exists():
        raise FileNotFoundError(f"Input file not found: {video_path}")

    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    model = load_model(model_size)

    vad_parameters = vad_settings or DEFAULT_VAD.copy()

    print("\nStarting transcription...")
    start_time = time.time()

    segments, info = model.transcribe(
        str(video_path),
        language=language,
        beam_size=beam_size,
        vad_filter=vad_enabled,
        vad_parameters=vad_parameters if vad_enabled else None
    )

    transcript = []

    for segment in segments:
        item = {
            "start": round(segment.start, 2),
            "end": round(segment.end, 2),
            "text": segment.text.strip()
        }

        if item["text"]:
            transcript.append(item)

            print(
                f"[{item['start']:.2f}s - "
                f"{item['end']:.2f}s] {item['text']}"
            )

    processing_time = round(time.time() - start_time, 2)

    duration = float(info.duration)

    covered_seconds = sum(
        item["end"] - item["start"]
        for item in transcript
    )

    gaps = []

    for index in range(len(transcript) - 1):
        gap_start = transcript[index]["end"]
        gap_end = transcript[index + 1]["start"]
        gap_duration = gap_end - gap_start

        if gap_duration > 5:
            gaps.append({
                "start": round(gap_start, 2),
                "end": round(gap_end, 2),
                "duration": round(gap_duration, 2)
            })

    coverage = (
        min(100, covered_seconds / duration * 100)
        if duration > 0 else 0
    )

    result = {
        "file": video_path.name,
        "model": model_size,
        "language": info.language,
        "duration": round(duration, 2),
        "processing_time": processing_time,
        "segments": transcript,
        "statistics": {
            "segment_count": len(transcript),
            "covered_seconds": round(covered_seconds, 2),
            "coverage_percent": round(coverage, 2),
            "gap_count": len(gaps)
        },
        "gaps": gaps
    }

    # Save JSON transcript.
    json_path = output_dir / f"{video_path.stem}_transcript.json"

    with open(json_path, "w", encoding="utf-8") as file:
        json.dump(
            result,
            file,
            ensure_ascii=False,
            indent=2
        )

    # Save readable TXT transcript.
    txt_path = output_dir / f"{video_path.stem}_transcript.txt"

    with open(txt_path, "w", encoding="utf-8") as file:
        for item in transcript:
            file.write(
                f"[{item['start']:.2f}s - "
                f"{item['end']:.2f}s] "
                f"{item['text']}\n"
            )

    print("\nTRANSCRIPTION COMPLETE")
    print("----------------------")
    print("Language:", info.language)
    print("Duration:", round(duration, 2), "seconds")
    print("Segments:", len(transcript))
    print("Coverage:", round(coverage, 2), "%")
    print("Large gaps:", len(gaps))
    print("Processing time:", processing_time, "seconds")
    print("JSON:", json_path)
    print("TXT:", txt_path)

    return result
