
import os
from faster_whisper import WhisperModel

# NVIDIA DLL locations
nvidia_path = (
    r"C:\Users\sakar\OneDrive\Desktop\SocialPublisher"
    r"\venv\Lib\site-packages\nvidia"
)

dll_directories = [
    os.add_dll_directory(os.path.join(nvidia_path, folder, "bin"))
    for folder in ["cudnn", "cublas", "cuda_nvrtc"]
]

# Input video
video_path = r"D:\python\WTFF!! MBAPPE, DIOMANDE DESTROY ARSENAL WITHOUT VINI!! _ REAL MADRID 4-2 ARSENAL _CRAZYY_.mp4"

# Output transcript
output_path = "transcription.txt"

print("Loading Whisper Small on RTX 4050...")

model = WhisperModel(
    "small",
    device="cuda",
    compute_type="float16"
)

print("Starting transcription...")

segments, info = model.transcribe(
    video_path,
    beam_size=5,
    vad_filter=True
)

print(f"Detected language: {info.language}")
print(f"Duration: {info.duration:.2f} seconds")

with open(output_path, "w", encoding="utf-8") as file:
    for segment in segments:
        line = (
            f"[{segment.start:.2f}s - {segment.end:.2f}s] "
            f"{segment.text.strip()}"
        )
        print(line)
        file.write(line + "\n")

print(f"\nTranscription complete! Saved to: {output_path}")
