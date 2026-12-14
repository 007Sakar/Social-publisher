
import ollama
import json

print("Testing Qwen3 JSON generation...")

response = ollama.chat(
    model="qwen3:4b",
    messages=[
        {
            "role": "user",
            "content": '/no_think Return only this JSON: {"status": "working"}'
        }
    ],
        format="json",
    think=False,
    options={
        "temperature": 0,
        "num_predict": 512
    }
)


print("\nFULL RAW RESPONSE:")
print(repr(response))

print("\nMESSAGE DETAILS:")
print("Content:", repr(response["message"].get("content")))
print("Thinking:", repr(response["message"].get("thinking")))
print("Done reason:", response.get("done_reason"))
print("Prompt tokens:", response.get("prompt_eval_count"))
print("Generated tokens:", response.get("eval_count"))