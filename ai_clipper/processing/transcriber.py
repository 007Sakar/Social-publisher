
import os
import json
import time
import subprocess
import tempfile
from pathlib import Path
from faster_whisper import WhisperModel
import ollama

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
# LOCAL AI TRANSCRIPT REVIEWER (OLLAMA)
# ============================================================

def review_transcript_with_qwen(text, model="qwen3:4b"):
    """
    Review transcript quality using a local Ollama model.
    Does not rewrite or modify the original transcript.
    """

    if not text or not text.strip():
        return {
            "readability": 0,
            "coherence": 0,
            "suspicious": True,
            "reason": "Empty transcript."
        }

    try:
        response = ollama.chat(
            model=model,
            format={
                "type": "object",
                "properties": {
                    "readability": {"type": "integer"},
                    "coherence": {"type": "integer"},
                    "suspicious": {"type": "boolean"},
                    "reason": {"type": "string"}
                },
                "required": [
                    "readability",
                    "coherence",
                    "suspicious",
                    "reason"
                ]
            },
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are an objective English speech transcript "
                        "quality reviewer. Evaluate only the supplied text. "
                        "Rate readability and coherence from 0 to 100. "
                        "Flag genuinely unclear, corrupted, or excessively "
                        "repetitive text. Do not assume the subject or invent "
                        "errors. Do not rewrite the transcript. "
                        "Keep the reason under 30 words."
                    )
                },
                {
                    "role": "user",
                    "content": f"Review this transcript:\n{text}"
                }
            ],
            think=False,
            options={"temperature": 0, "num_predict": 120}
        )

        result = json.loads(response["message"]["content"])

        # Validate model output before accepting it.
        for key in ("readability", "coherence"):
            if not isinstance(result.get(key), int):
                raise ValueError(f"Invalid {key} score.")

            result[key] = max(0, min(100, result[key]))

        if not isinstance(result.get("suspicious"), bool):
            raise ValueError("Invalid suspicious flag.")

        if not isinstance(result.get("reason"), str):
            raise ValueError("Invalid review reason.")

        return result

    except Exception as error:
        return {
            "readability": None,
            "coherence": None,
            "suspicious": None,
            "reason": f"Qwen review failed: {error}"
        }


def combine_transcript_reviews(heuristic, qwen):
    """
    Combine heuristic and Qwen assessments.
    Never automatically rewrite or delete transcript text.
    """

    heuristic_flag = heuristic["suspicious"]
    qwen_flag = qwen["suspicious"]

    readability = qwen.get("readability")
    coherence = qwen.get("coherence")

    # Qwen failed: rely on the heuristic.
    if qwen_flag is None:
        return {
            "status": "review_required" if heuristic_flag else "unverified",
            "needs_review": heuristic_flag,
            "agreement": False
        }

    # Both systems identify suspicious text.
    if heuristic_flag and qwen_flag:
        return {
            "status": "high_confidence_warning",
            "needs_review": True,
            "agreement": True
        }

    # Qwen detects poor quality through its scores,
    # even if its Boolean suspicious flag is False.
    if (
        readability is None
        or coherence is None
        or readability < 60
        or coherence < 60
    ):
        return {
            "status": "review_required",
            "needs_review": True,
            "agreement": False
        }

    # Qwen flags suspicious text despite good scores.
    if qwen_flag:
        return {
            "status": "review_required",
            "needs_review": True,
            "agreement": False
        }

    # Both systems consider the text acceptable.
    return {
        "status": "accepted",
        "needs_review": False,
        "agreement": True
    }


    # The systems disagree.
    return {
        "status": "review_required",
        "needs_review": True,
        "agreement": False
    }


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
    retry_gaps=True,
    gap_threshold=8,
    recovery_window=15
):
    """
    Transcribe a video and optionally recover missing speech.

    Original segments are preserved.
    Recovered segments are marked with source='recovered'.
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
        text = segment.text.strip()

        if not text:
            continue

        transcript.append({
            "start": round(segment.start, 2),
            "end": round(segment.end, 2),
            "text": text
        })

    transcript.sort(key=lambda item: item["start"])

    duration = float(info.duration)
    detected_language = info.language

    def find_gaps(items):
        gaps = []

        for index in range(len(items) - 1):
            gap_start = items[index]["end"]
            gap_end = items[index + 1]["start"]
            gap_duration = gap_end - gap_start

            if gap_duration > 0:
                if gap_duration >= gap_threshold:
                    gaps.append({
                        "start": round(gap_start, 2),
                        "end": round(gap_end, 2),
                        "duration": round(gap_duration, 2)
                    })

        return gaps

    def calculate_coverage(items):
        intervals = []

        for item in items:
            start = max(0, item["start"])
            end = min(duration, item["end"])

            if end > start:
                intervals.append((start, end))

        intervals.sort()

        covered = 0
        current_start = None
        current_end = None

        for start, end in intervals:
            if current_start is None:
                current_start = start
                current_end = end

            elif start <= current_end:
                current_end = max(current_end, end)

            else:
                covered += current_end - current_start
                current_start = start
                current_end = end

        if current_start is not None:
            covered += current_end - current_start

        percentage = (
            min(100, covered / duration * 100)
            if duration > 0 else 0
        )

        return round(covered, 2), round(percentage, 2)

    # --------------------------------------------------------
    # INITIAL TRANSCRIPT
    # --------------------------------------------------------

    original_count = len(transcript)
    initial_gaps = find_gaps(transcript)

    print("\nINITIAL TRANSCRIPTION COMPLETE")
    print("Original segments:", original_count)
    print("Detected gaps:", len(initial_gaps))

    # --------------------------------------------------------
    # AUTOMATIC GAP RECOVERY
    # --------------------------------------------------------

    recovery_attempts = []
    recovered_count = 0

    if retry_gaps and initial_gaps:

        print("\nStarting automatic gap recovery...")

        for index, gap in enumerate(initial_gaps, 1):

            print(
                f"\nRecovering gap {index}/{len(initial_gaps)}: "
                f"{gap['start']}s - {gap['end']}s"
            )

            recovered, attempts = recover_gap(
                model=model,
                video_path=video_path,
                start=gap["start"],
                end=gap["end"],
                language=detected_language,
                beam_size=beam_size,
                window_seconds=recovery_window
            )

            accepted_for_gap = []

            for item in recovered:

                # Keep recovered segments inside their target gap.
                item_start = max(item["start"], gap["start"])
                item_end = min(item["end"], gap["end"])

                if item_end <= item_start:
                    continue

                # Do not add segments that substantially overlap
                # existing original transcript segments.
                overlaps_original = False

                for original in transcript[:original_count]:
                    overlap = max(
                        0,
                        min(item_end, original["end"])
                        - max(item_start, original["start"])
                    )

                    item_duration = item_end - item_start

                    if (
                        item_duration > 0
                        and overlap / item_duration >= 0.5
                    ):
                        overlaps_original = True
                        break

                if overlaps_original:
                    continue


                
                heuristic = item.get("heuristic_quality") or assess_transcript_quality(
                    item["text"]
                )

                print("Qwen reviewing recovered segment...")

                qwen_review = review_transcript_with_qwen(
                    item["text"]
                )

                review_decision = combine_transcript_reviews(
                    heuristic,
                    qwen_review
                )

                accepted_for_gap.append({
                    "start": round(item_start, 2),
                    "end": round(item_end, 2),
                    "text": item["text"],
                    "source": "recovered",
                    "heuristic_quality": heuristic,
                    "qwen_review": qwen_review,
                    "review_decision": review_decision,
                    "needs_review": review_decision["needs_review"]
                })


            transcript.extend(accepted_for_gap)
            recovered_count += len(accepted_for_gap)

            recovery_attempts.append({
                "gap": gap,
                "windows": attempts,
                "recovered_segments": len(accepted_for_gap)
            })

            print(
                "Accepted recovered segments:",
                len(accepted_for_gap)
            )

    # --------------------------------------------------------
    # FINAL TRANSCRIPT
    # --------------------------------------------------------

    transcript.sort(key=lambda item: item["start"])

    final_gaps = find_gaps(transcript)

    covered_seconds, coverage = calculate_coverage(transcript)

    processing_time = round(time.time() - start_time, 2)

    result = {
        "file": video_path.name,
        "model": model_size,
        "language": detected_language,
        "duration": round(duration, 2),
        "processing_time": processing_time,
        "segments": transcript,
        "statistics": {
            "original_segment_count": original_count,
            "recovered_segment_count": recovered_count,
            "segment_count": len(transcript),
            "covered_seconds": covered_seconds,
            "coverage_percent": coverage,
            "initial_gap_count": len(initial_gaps),
            "remaining_gap_count": len(final_gaps)
        },
        "initial_gaps": initial_gaps,
        "gaps": final_gaps,
        "recovery": {
            "enabled": retry_gaps,
            "attempts": recovery_attempts
        }
    }

    # --------------------------------------------------------
    # SAVE JSON
    # --------------------------------------------------------

    json_path = output_dir / f"{video_path.stem}_transcript.json"

    with open(json_path, "w", encoding="utf-8") as file:
        json.dump(
            result,
            file,
            ensure_ascii=False,
            indent=2
        )

    # --------------------------------------------------------
    # SAVE TXT
    # --------------------------------------------------------

    txt_path = output_dir / f"{video_path.stem}_transcript.txt"

    with open(txt_path, "w", encoding="utf-8") as file:

        for item in transcript:
            marker = (
                " [RECOVERED]"
                if item.get("source") == "recovered"
                else ""
            )

            file.write(
                f"[{item['start']:.2f}s - "
                f"{item['end']:.2f}s]{marker} "
                f"{item['text']}\n"
            )

    # --------------------------------------------------------
    # FINAL REPORT
    # --------------------------------------------------------

    print("\nTRANSCRIPTION COMPLETE")
    print("----------------------")
    print("Language:", detected_language)
    print("Duration:", round(duration, 2), "seconds")
    print("Original segments:", original_count)
    print("Recovered segments:", recovered_count)
    print("Final segments:", len(transcript))
    print("Coverage:", coverage, "%")
    print("Initial gaps:", len(initial_gaps))
    print("Remaining gaps:", len(final_gaps))
    print("Processing time:", processing_time, "seconds")
    print("JSON:", json_path)
    print("TXT:", txt_path)

    return result


# ============================================================
# TRANSCRIPTION QUALITY CONTROL AND GAP RECOVERY
# ============================================================


def is_suspicious_transcript(text):
    """
    Detect empty, repetitive, extremely short, or obviously
    corrupted transcription.

    This is a heuristic filter, not a guarantee of accuracy.
    Hindi-English mixed commentary is allowed.
    """

    import re
    import unicodedata

    if not text or len(text.strip()) < 8:
        return True

    text = unicodedata.normalize("NFKC", text).strip()

    # Extract words while preserving Unicode characters.
    words = re.findall(r"[^\W_]+", text.lower(), flags=re.UNICODE)

    if not words:
        return True

    # Reject excessive repetition.
    if len(words) >= 12:
        unique_ratio = len(set(words)) / len(words)

        if unique_ratio < 0.25:
            return True

    # Reject repeated phrases.
    if len(words) >= 8:
        for size in range(2, min(7, len(words) // 2 + 1)):
            for start in range(len(words) - size * 2 + 1):
                phrase = words[start:start + size]
                following = words[start + size:start + size * 2]

                if phrase == following:
                    return True

    # Detect excessive one-character tokens.
    if len(words) >= 8:
        short_words = sum(1 for word in words if len(word) == 1)

        if short_words / len(words) > 0.45:
            return True

    # Detect extremely unusual symbol-heavy output.
    alphanumeric = sum(
        1 for char in text
        if char.isalnum()
    )

    if alphanumeric / len(text) < 0.45:
        return True

    return False

def assess_transcript_quality(text):
    """
    Assign a basic heuristic quality score to a transcript segment.

    This does not verify whether the words match the audio.
    """

    import re

    if not text or not text.strip():
        return {
            "quality_score": 0,
            "suspicious": True,
            "reasons": ["Empty transcription"]
        }

    words = re.findall(r"[^\W_]+", text.lower(), flags=re.UNICODE)

    score = 100
    reasons = []

    if len(text.strip()) < 4:
        score -= 40
        reasons.append("Very short transcription")

    if not words:
        score = 0
        reasons.append("No recognizable words")

    if len(words) >= 6:
        unique_ratio = len(set(words)) / len(words)

        if unique_ratio < 0.35:
            score -= 45
            reasons.append("Excessive word repetition")

    if len(words) >= 8:
        short_words = sum(1 for word in words if len(word) == 1)

        if short_words / len(words) > 0.45:
            score -= 20
            reasons.append("Excessive fragmented words")

    alphanumeric = sum(1 for char in text if char.isalnum())

    if alphanumeric / len(text) < 0.45:
        score -= 30
        reasons.append("Unusual symbol-heavy output")

    score = max(0, min(100, score))

    return {
        "quality_score": score,
        "suspicious": score < 60,
        "reasons": reasons
    }




def recover_gap(
    model,
    video_path,
    start,
    end,
    language="hi",
    beam_size=5,
    window_seconds=15,
    context_seconds=5
):
    """
    Recover missing transcript sections using temporary WAV files.

    Each window includes surrounding audio context to help Whisper
    understand speech more accurately.

    Returns recovered segments with timestamps on the original
    video timeline, plus recovery metadata.
    """

    recovered = []
    attempts = []

    video_path = Path(video_path)

    window_start = start

    while window_start < end:

        window_end = min(
            window_start + window_seconds,
            end
        )

        # Include context before and after the target window.
        audio_start = max(
            0,
            window_start - context_seconds
        )

        audio_duration = (
            window_end - audio_start + context_seconds
        )

        try:
            with tempfile.TemporaryDirectory() as temp_dir:

                audio_path = Path(temp_dir) / "recovery.wav"

                # Extract temporary audio using FFmpeg.
                command = [
                    "ffmpeg",
                    "-y",
                    "-ss", str(audio_start),
                    "-i", str(video_path),
                    "-t", str(audio_duration),
                    "-vn",
                    "-ac", "1",
                    "-ar", "16000",
                    "-c:a", "pcm_s16le",
                    str(audio_path)
                ]

                result = subprocess.run(
                    command,
                    capture_output=True,
                    text=True
                )

                if result.returncode != 0:
                    raise RuntimeError(
                        f"FFmpeg audio extraction failed: {result.stderr[-1000:]}"
                    )

                if not audio_path.exists() or audio_path.stat().st_size == 0:
                    raise RuntimeError("Extracted audio file is empty.")

                # Transcribe the extracted WAV independently.
                segments, info = model.transcribe(
                    str(audio_path),
                    language=language,
                    beam_size=beam_size,
                    vad_filter=False
                )

                window_segments = []

                for segment in segments:

                    text = segment.text.strip()

                    if not text:
                        continue

                    # Convert local WAV timestamps to video timestamps.
                    absolute_start = segment.start + audio_start
                    absolute_end = segment.end + audio_start

                    # Keep segments whose midpoint belongs to this
                    # target window, not merely its surrounding context.
                    midpoint = (
                        absolute_start + absolute_end
                    ) / 2

                    if not (
                        window_start <= midpoint <= window_end
                    ):
                        continue

                    item = {
                        "start": round(absolute_start, 2),
                        "end": round(absolute_end, 2),
                        "text": text
                    }

                    quality = assess_transcript_quality(text)

                    item["heuristic_quality"] = quality
                    item["needs_review"] = quality["suspicious"]

                    window_segments.append(item)

                recovered.extend(window_segments)

                attempts.append({
                    "start": round(window_start, 2),
                    "end": round(window_end, 2),
                    "audio_start": round(audio_start, 2),
                    "context_seconds": context_seconds,
                    "accepted_segments": len(window_segments)
                })

        except Exception as error:

            attempts.append({
                "start": round(window_start, 2),
                "end": round(window_end, 2),
                "error": str(error)
            })

        # Two-second overlap between target windows.
        window_start = window_end - 2

        if window_end >= end:
            break

    # Sort recovered segments chronologically.
    recovered.sort(key=lambda item: item["start"])

    # Remove duplicate segments caused by overlapping windows.
    cleaned = []

    for item in recovered:

        duplicate = False

        for existing in cleaned:

            overlap_start = max(
                item["start"],
                existing["start"]
            )

            overlap_end = min(
                item["end"],
                existing["end"]
            )

            overlap = max(
                0,
                overlap_end - overlap_start
            )

            shorter_duration = min(
                item["end"] - item["start"],
                existing["end"] - existing["start"]
            )

            if shorter_duration > 0:

                overlap_ratio = overlap / shorter_duration

                if overlap_ratio >= 0.7:

                    duplicate = True

                    # Keep the longer transcript segment.
                    if len(item["text"]) > len(existing["text"]):
                        cleaned.remove(existing)
                        cleaned.append(item)

                    break

        if not duplicate:
            cleaned.append(item)

    cleaned.sort(key=lambda item: item["start"])

    return cleaned, attempts
