"""pip install openai httpx. Set OPENAI_API_KEY and optionally BRIDGE_MODEL."""
import os
from uuid import uuid4

import httpx
from openai import OpenAI

base = os.getenv("OPENAI_BASE_URL", "http://127.0.0.1:8787/v1").rstrip("/")
api = OpenAI(base_url=base, max_retries=0)
model = os.getenv("BRIDGE_MODEL") or api.models.list().data[0].id
question = {"role": "user", "content": "请用一句话介绍你自己。"}

with api.chat.completions.create(
    model=model, messages=[question], stream=True, max_tokens=128,
    extra_body={"context_mode": "none"},
) as stream:
    for chunk in stream:
        print(chunk.choices[0].delta.content or "", end="", flush=True)
print()

with httpx.Client(base_url=base + "/", headers={
    "Authorization": "Bearer " + os.environ["OPENAI_API_KEY"],
}, timeout=120) as sessions:
    response = sessions.post("sessions", json={"model": model})
    response.raise_for_status()
    sid = response.json()["id"]
    path = "sessions/" + sid
    try:
        def turn(messages):
            result = api.chat.completions.create(
                model=model, messages=messages,
                extra_body={"context_mode": "managed", "session_id": sid},
                extra_headers={"Idempotency-Key": str(uuid4())},
            )
            print(result.choices[0].message.content)
        turn([question])
        sessions.post(path + "/close").raise_for_status()
        # A new client process can resume in exactly the same way with the same key.
        response = sessions.get(path + "/messages")
        response.raise_for_status()
        turn([*response.json()["data"], {"role": "user", "content": "再简短一些。"}])
        sessions.post(path + "/reset").raise_for_status()
    finally:
        sessions.delete(path).raise_for_status()

