
import os
from faster_whisper import WhisperModel

# Load NVIDIA DLLs
nvidia_path = (
    r"C:\Users\sakar\OneDrive\Desktop\SocialPublisher"
    r"\venv\Lib\site-packages\nvidia"
)

dll_directories = [
    os.add_dll_directory(os.path.join(nvidia_path, folder, "bin"))
    for folder in ["cudnn", "cublas", "cuda_nvrtc"]
]

video_path = r"D:\python\WTFF!! MBAPPE, DIOMANDE DESTROY ARSENAL WITHOUT VINI!! _ REAL MADRID 4-2 ARSENAL _CRAZYY_.mp4"

print("Loading Whisper Medium on RTX 4050...")

model = WhisperModel(
    "medium",
    device="cuda",
    compute_type="int8_float16"
)

print("\nTesting missing section: 375–480 seconds")
print("VAD enabled with more sensitive settings...")

segments, info = model.transcribe(
    video_path,
    beam_size=5,
    vad_filter=True,
    vad_parameters={
    "threshold": 0.25,
    "min_silence_duration_ms": 1000,
    "speech_pad_ms": 500
},
    clip_timestamps=[375, 480]
)

for segment in segments:
    print(
        f"[{segment.start:.2f}s - {segment.end:.2f}s] "
        f"{segment.text.strip()}"
    )

print("\nGap test completed.")
