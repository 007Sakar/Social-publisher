
import re
import json
import ollama


MODEL_NAME = "qwen3:4b"


def read_transcript(transcript_path):
    """Read timestamped Whisper transcription."""

    segments = []

    with open(transcript_path, "r", encoding="utf-8") as file:
        for line in file:
            match = re.match(
                r"\[(\d+(?:\.\d+)?)s\s*-\s*(\d+(?:\.\d+)?)s\]\s*(.*)",
                line.strip()
            )

            if match:
                segments.append({
                    "start": float(match.group(1)),
                    "end": float(match.group(2)),
                    "text": match.group(3)
                })

    return segments


def split_into_chunks(segments, chunk_seconds=90):
    """Divide transcript into manageable sections."""

    chunks = []
    current_chunk = []

    if not segments:
        return chunks

    chunk_start = segments[0]["start"]

    for segment in segments:
        elapsed = segment["end"] - chunk_start

        if current_chunk and elapsed >= chunk_seconds:
            chunks.append(current_chunk)
            current_chunk = []
            chunk_start = segment["start"]

        current_chunk.append(segment)

    if current_chunk:
        chunks.append(current_chunk)

    return chunks


def normalize_text(text):
    """Normalize text for transcript evidence comparison."""

    return re.sub(
        r"[^\w]",
        "",
        str(text).casefold(),
        flags=re.UNICODE
    )


def analyse_chunk(segments):
    """Ask Qwen3 to identify genuine highlights."""

    transcript = "\n".join(
        f"[{s['start']:.2f}s - {s['end']:.2f}s] {s['text']}"
        for s in segments
    )

    prompt = f"""
You are a professional AI video editor and content analyst.

Identify genuinely engaging, self-contained short-form video
moments from ANY type of video.

Content can include:
- Gaming
- Podcasts
- Interviews
- Education
- Sports
- Comedy
- Vlogs
- Tutorials
- Documentaries
- Reactions
- Livestreams
- Entertainment
- Any other subject

FIRST UNDERSTAND THE CONTENT.

Analyse meaning, context, emotional tone, conversation flow
and important events.

SELECT MOMENTS THAT HAVE:

- Genuine humour or unexpected reactions.
- Interesting stories or surprising developments.
- Strong opinions, debates or memorable statements.
- Useful explanations or educational value.
- Exciting actions or emotional moments.
- Strong questions followed by interesting answers.
- A satisfying beginning and ending.
- Enough context to make sense independently.

STRICT ACCURACY RULES:

1. Every highlight must be supported by the transcript.
2. Never invent names, events, facts or dialogue.
3. Never assume something happened if the transcript
   does not establish it.
4. Do not create generic highlights just to fill the limit.
5. Do not use repetitive clickbait hooks.
6. Understand the language, including mixed-language speech.
7. Preserve the actual meaning of what the speaker says.
8. Avoid selecting multiple highlights covering the same event.

TIMESTAMP RULES:

- Use timestamps from the supplied transcript.
- Identify the actual beginning and ending of each moment.
- Include enough context for the moment to make sense.
- Aim for 15-60 seconds per highlight.
- Do not extend a moment unnecessarily.

HOOK RULES:

- Write a short, engaging hook based on the actual moment.
- Prefer specific details from the conversation.
- Never use generic phrases such as:
  "You won't believe what happens next."
  "This is absolutely crazy."
  "Wait until the end."
- Do not introduce information absent from the transcript.

EVIDENCE RULES:

- Include a short, exact phrase copied from the transcript.
- Evidence must directly support the selected highlight.
- Do not invent or paraphrase the evidence.
- Preserve the original language of the phrase.

SCORING:

1-3: Uninteresting.
4-5: Average.
6-7: Moderately interesting.
8-9: Strong highlight.
10: Exceptional highlight.

Only return highlights scoring 7 or higher.

Return at most 5 highlights from this section.
Returning zero highlights is perfectly acceptable.

RETURN ONLY VALID JSON:

{{
    "highlights": [
        {{
            "start": 120.5,
            "end": 150.0,
            "score": 9,
            "category": "Education",
            "reason": "The speaker explains a useful concept with a clear example.",
            "hook": "A specific hook based on the actual discussion",
            "evidence": "An exact phrase copied from the transcript"
        }}
    ]
}}

If no good highlights exist, return:
{{"highlights": []}}

TRANSCRIPT:

{transcript}
"""

    response = ollama.chat(
        model=MODEL_NAME,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a universal AI video highlight detector. "
                    "Analyse the transcript carefully. "
                    "Return concise, valid JSON only. "
                    "Do not include explanations outside the JSON."
                )
            },
            {
                "role": "user",
                "content": prompt
            }
        ],
        format="json",
        think=False,
        options={
            "temperature": 0.0,
            "num_ctx": 4096,
            "num_predict": 1024
        }
    )

    content = response["message"]["content"].strip()

    if not content:
        raise ValueError(
            f"Qwen3 returned an empty response. "
            f"Reason: {response.get('done_reason', 'unknown')}"
        )

    try:
        result = json.loads(content)
    except json.JSONDecodeError as error:
        raise ValueError(
            f"Qwen3 returned invalid JSON: {error}"
        )

    if not isinstance(result, dict):
        raise ValueError("Qwen3 returned an unexpected JSON structure.")

    highlights = result.get("highlights", [])

    if not isinstance(highlights, list):
        raise ValueError("Qwen3 highlights must be a JSON list.")

    return highlights


def detect_highlights(
    transcript_path,
    output_path="highlights.json",
    clip_duration=45,
    max_clips=10
):
    """Detect, validate, rank and save video highlights."""

    print("\nStarting universal AI highlight detection...")

    if clip_duration <= 0:
        raise ValueError("Clip duration must be greater than zero.")

    if max_clips <= 0:
        raise ValueError("Maximum clips must be greater than zero.")

    segments = read_transcript(transcript_path)

    print(f"Loaded {len(segments)} transcript segments.")

    if not segments:
        print("No transcript segments found.")
        return []

    chunks = split_into_chunks(segments)

    print(f"Created {len(chunks)} transcript chunks.")

    candidates = []

    for index, chunk in enumerate(chunks, start=1):

        print(
            f"\nQwen3 analysing section "
            f"{index}/{len(chunks)}..."
        )

        try:
            results = analyse_chunk(chunk)

            chunk_start = chunk[0]["start"]
            chunk_end = chunk[-1]["end"]

            chunk_text = normalize_text(
                " ".join(segment["text"] for segment in chunk)
            )

            for item in results:

                if not isinstance(item, dict):
                    continue

                try:
                    start = float(item["start"])
                    end = float(item["end"])
                    score = int(item["score"])

                except (KeyError, TypeError, ValueError):
                    continue

                category = str(
                    item.get("category", "General")
                ).strip()

                reason = str(
                    item.get("reason", "")
                ).strip()

                hook = str(
                    item.get("hook", "")
                ).strip()

                evidence = str(
                    item.get("evidence", "")
                ).strip()

                normalized_evidence = normalize_text(evidence)

                # Validate timestamps and scores.
                if (
                    start < chunk_start
                    or end > chunk_end
                    or end <= start
                    or end - start < 5
                    or end - start > 90
                    or score < 7
                    or score > 10
                ):
                    continue

                # Require meaningful supporting evidence.
                if (
                    len(normalized_evidence) < 8
                    or normalized_evidence not in chunk_text
                ):
                    print(
                        "Skipped highlight: transcript evidence "
                        "could not be verified."
                    )
                    continue

                if not category or not reason or not hook:
                    continue

                candidates.append({
                    "start": start,
                    "end": end,
                    "score": score,
                    "category": category,
                    "reason": reason,
                    "hook": hook,
                    "evidence": evidence
                })

        except Exception as error:
            print(f"Section analysis failed: {error}")

    # Rank the strongest moments first.
    candidates.sort(
        key=lambda item: item["score"],
        reverse=True
    )

    highlights = []

    video_start = segments[0]["start"]
    video_end = segments[-1]["end"]

    for candidate in candidates:

        if len(highlights) >= max_clips:
            break

        # Preserve the actual AI-selected moment.
        moment_start = max(
            video_start,
            candidate["start"]
        )

        moment_end = min(
            video_end,
            candidate["end"]
        )

        moment_duration = moment_end - moment_start

        if moment_duration <= 0:
            continue

        # Do not shorten a genuine highlight just to meet
        # the preferred clip duration.
        target_duration = min(
            clip_duration,
            video_end - video_start
        )

        remaining_context = max(
            0,
            target_duration - moment_duration
        )

        # Initially distribute context equally.
        context_before = remaining_context / 2
        context_after = remaining_context / 2

        clip_start = max(
            video_start,
            moment_start - context_before
        )

        clip_end = min(
            video_end,
            moment_end + context_after
        )

        # Redistribute unused context near video boundaries.
        missing_duration = target_duration - (
            clip_end - clip_start
        )

        if missing_duration > 0:

            extend_before = min(
                missing_duration,
                clip_start - video_start
            )

            clip_start -= extend_before
            missing_duration -= extend_before

            extend_after = min(
                missing_duration,
                video_end - clip_end
            )

            clip_end += extend_after

        # Prevent duplicate or overlapping clips.
        overlap = any(
            clip_start < existing["end"]
            and clip_end > existing["start"]
            for existing in highlights
        )

        if overlap:
            continue

        highlights.append({
            "start": round(clip_start, 2),
            "end": round(clip_end, 2),
            "duration": round(clip_end - clip_start, 2),
            "score": candidate["score"],
            "category": candidate["category"],
            "reason": candidate["reason"],
            "hook": candidate["hook"],
            "evidence": candidate["evidence"]
        })

    # Present clips in chronological order.
    highlights.sort(
        key=lambda item: item["start"]
    )

    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(
            highlights,
            file,
            indent=4,
            ensure_ascii=False
        )

    print(
        f"\nQwen3 found {len(highlights)} potential highlights."
    )

    for index, highlight in enumerate(highlights, start=1):

        print(f"\nClip {index}")

        print(
            f"Time: {highlight['start']}s - "
            f"{highlight['end']}s"
        )

        print(f"Duration: {highlight['duration']} seconds")
        print(f"Score: {highlight['score']}/10")
        print(f"Category: {highlight['category']}")
        print(f"Reason: {highlight['reason']}")
        print(f"Hook: {highlight['hook']}")
        print(f"Evidence: {highlight['evidence']}")

    print(f"\nSaved results to: {output_path}")

    return highlights
