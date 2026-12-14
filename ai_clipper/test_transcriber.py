
from processing.transcriber import transcribe_video

video_path = r"D:\python\WTFF!! MBAPPE, DIOMANDE DESTROY ARSENAL WITHOUT VINI!! _ REAL MADRID 4-2 ARSENAL _CRAZYY_.mp4"

result = transcribe_video(
    video_path=video_path,
    model_size="medium",
    language=None,
    vad_enabled=True,
    vad_settings={
        "threshold": 0.25,
        "min_silence_duration_ms": 1000,
        "speech_pad_ms": 500
    },
    beam_size=5,
    output_dir="transcripts"
)

print("\nFINAL STATISTICS")
print(result["statistics"])
print("Language:", result["language"])
print("Processing time:", result["processing_time"], "seconds")
