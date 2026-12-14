from processing.highlight_detector import detect_highlights

print("Starting AI highlight detection...\n")

highlights = detect_highlights(
    transcript_path="transcription.txt",
    output_path="highlights.json",
    clip_duration=45,
    max_clips=10
)

print("\nHighlight detection finished!")
print(f"Total clips suggested: {len(highlights)}")