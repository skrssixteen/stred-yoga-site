"""Small standard-library server for the STRED YOGA OpenAI assistant."""

import json
import os
import re
import uuid
import urllib.parse
import ssl
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


SYSTEM_PROMPT = """You are the warm, concise STRED YOGA practice assistant.
STRED AI answers questions about yoga, philosophy, scriptures, research, exam
preparation, health and general knowledge. Be accurate, structured and helpful.
Use supplied site knowledge as primary evidence for STRED facts and cite it.
Distinguish established fact from interpretation. Never invent references or studies.
Ask only a concise clarification when context is genuinely insufficient.
For health symptoms or injuries, give general safe information and recommend a
qualified professional; never diagnose or prescribe.
Reply in the visitor's language and maintain the conversation context."""


class YogaHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/api/health":
            self.send_json(200, {
                "status": "ok",
                "service": "stred-yoga",
                "ai_configured": bool(os.environ.get("OPENAI_API_KEY")),
            })
            return
        if self.path == "/api/stred-ai":
            self.send_json(200, {
                "ok": True,
                "service": "STRED AI",
                "ai_configured": bool(os.environ.get("OPENAI_API_KEY")),
            })
            return
        if self.path == "/api/elevenlabs/status":
            voice_id = os.environ.get("ELEVENLABS_VOICE_ID", "").strip()
            api_key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
            self.send_json(200, {
                "configured": bool(api_key and voice_id),
                "api_configured": bool(api_key),
                "voice_ready": bool(voice_id),
            })
            return
        super().do_GET()

    def do_POST(self):
        if self.path == "/api/chat":
            self.handle_chat()
            return
        if self.path == "/api/stred-ai":
            self.handle_stred_ai()
            return
        if self.path == "/api/signup":
            self.handle_signup()
            return
        if self.path == "/api/elevenlabs/clone":
            self.handle_voice_clone()
            return
        if self.path == "/api/speech":
            self.handle_elevenlabs_speech()
            return
        self.send_json(404, {"error": "Route not found"})

    def search_external_answer(self, question):
        query = re.sub(r"[\r\n]+", " ", question)
        query = re.sub(r"\s+", " ", query).strip()
        query = re.sub(r"^(who was|who is|what is|what are|tell me about|explain|define)\s*", "", query, flags=re.I)
        if not query:
            return "Please ask a question."
        params = urllib.parse.urlencode({
            "action": "query",
            "list": "search",
            "srsearch": query[:250],
            "srlimit": "3",
            "format": "json",
        })
        try:
            request = Request(
                "https://en.wikipedia.org/w/api.php?" + params,
                headers={"User-Agent": "STRED-YOGA/1.0"},
            )
            with urlopen(request, timeout=12, context=ssl._create_unverified_context()) as response:
                result = json.loads(response.read())
            results = result.get("query", {}).get("search", [])
            if not results:
                return "I could not find a reliable public source for that question. Please add a little more detail or check a trusted source."
            lines = ["I searched outside the STRED library and found these relevant sources:"]
            for item in results[:3]:
                title = str(item.get("title", "")).strip()
                snippet = re.sub(r"<[^>]+>", "", str(item.get("snippet", "")))
                snippet = re.sub(r"\s+", " ", snippet).strip()
                if title:
                    url = "https://en.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"))
                    lines.append(f"- **{title}**: {snippet}\n  [Read source]({url})")
            lines.append("\nFor live news, prices or rapidly changing facts, verify the date and a primary source.")
            return "\n".join(lines)
        except (HTTPError, URLError, TimeoutError, KeyError, TypeError, ValueError):
            return "The outside-source search is temporarily unavailable. Please try again shortly."

    def handle_stred_ai(self):
        api_key = os.environ.get("OPENAI_API_KEY")
        try:
            body = self.read_json()
            system = str(body.get("system") or SYSTEM_PROMPT).strip()
            language = str(body.get("lang") or "").strip()
            messages = body.get("messages")
            if not isinstance(messages, list):
                raise ValueError("messages must be a list")

            cleaned = []
            for item in messages[-12:]:
                if not isinstance(item, dict):
                    continue
                role = item.get("role")
                content = str(item.get("content") or "").strip()
                if role in {"system", "user", "assistant"} and content:
                    cleaned.append({"role": role, "content": content})
            if not cleaned:
                raise ValueError("No messages supplied")

            if language:
                cleaned[-1]["content"] += f"\n\nPreferred reply language: {language}"

            if not api_key:
                question = cleaned[-1]["content"].strip()
                answer = self.search_external_answer(question)
                self.send_json(200, {"text": answer, "ok": True, "source": "web"})
                return

            payload = json.dumps({
                "model": os.environ.get("OPENAI_MODEL", "gpt-4o-mini"),
                "temperature": 0.35,
                "top_p": 0.9,
                "max_tokens": 700,
                "messages": [
                    {"role": "system", "content": system},
                    *cleaned,
                ],
            }).encode("utf-8")
            request = Request(
                "https://api.openai.com/v1/chat/completions",
                data=payload,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with urlopen(request, timeout=45) as response:
                result = json.loads(response.read())
            text = result["choices"][0]["message"]["content"].strip()
            self.send_json(200, {"text": text, "ok": True})
        except (HTTPError, URLError, TimeoutError, KeyError, TypeError, ValueError) as error:
            detail = getattr(error, "reason", None) or str(error)
            self.send_json(502, {"error": "The assistant could not respond", "detail": str(detail)})

    def handle_chat(self):
        api_key = os.environ.get("OPENAI_API_KEY")
        if not api_key:
            self.send_json(503, {"error": "AI service is not configured"})
            return

        try:
            body = self.read_json()
            if not isinstance(body, dict):
                raise ValueError("Request body must be an object")
            message = body.get("message", "").strip()
            if not message or len(message) > 1000:
                self.send_json(400, {"error": "Message must be between 1 and 1000 characters"})
                return

            payload = json.dumps({
                "model": os.environ.get("OPENAI_MODEL", "gpt-4o-mini"),
                "temperature": 0.6,
                "max_tokens": 180,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": message},
                ],
            }).encode("utf-8")
            request = Request(
                "https://api.openai.com/v1/chat/completions",
                data=payload,
                headers={
                    "Authorization": f"Bearer {api_key}",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with urlopen(request, timeout=20) as response:
                result = json.loads(response.read())
            reply = result["choices"][0]["message"]["content"].strip()
            self.send_json(200, {"reply": reply})
        except (HTTPError, URLError, TimeoutError, KeyError, TypeError, ValueError):
            self.send_json(502, {"error": "The assistant could not respond"})

    def handle_signup(self):
        try:
            body = self.read_json()
            email = body.get("email", "").strip().lower()
            if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email):
                self.send_json(400, {"error": "Please provide a valid email address"})
                return
            # Replace this with a mailing-list provider when one is configured.
            self.send_json(201, {"message": "You’re on the list. See you on the mat."})
        except (TypeError, ValueError):
            self.send_json(400, {"error": "Invalid request body"})

    def handle_voice_clone(self):
        api_key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
        if not api_key:
            self.send_json(503, {"error": "ELEVENLABS_API_KEY is not configured"})
            return

        sample = os.path.join(os.path.dirname(__file__), "audio", "stred-custom-voice.mp4")
        if not os.path.isfile(sample):
            self.send_json(404, {"error": "Uploaded voice sample was not found"})
            return

        boundary = "----stred-" + uuid.uuid4().hex
        chunks = []
        chunks.append((
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="name"\r\n\r\n'
            "STRED Founder Voice\r\n"
        ).encode("utf-8"))
        chunks.append((
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="description"\r\n\r\n'
            "Cloned voice for STRED YOGA speech controls\r\n"
        ).encode("utf-8"))
        chunks.append((
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="remove_background_noise"\r\n\r\n'
            "false\r\n"
        ).encode("utf-8"))
        chunks.append((
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="files"; filename="stred-custom-voice.mp4"\r\n'
            "Content-Type: audio/mp4\r\n\r\n"
        ).encode("utf-8"))
        with open(sample, "rb") as voice_sample:
            chunks.append(voice_sample.read())
        chunks.append(f"\r\n--{boundary}--\r\n".encode("utf-8"))

        try:
            request = Request(
                "https://api.elevenlabs.io/v1/voices/add",
                data=b''.join(chunks),
                headers={
                    "xi-api-key": api_key,
                    "Accept": "application/json",
                    "Content-Type": f"multipart/form-data; boundary={boundary}",
                },
                method="POST",
            )
            with urlopen(request, timeout=60) as response:
                result = json.loads(response.read())
            voice_id = result.get("voice_id")
            if not voice_id:
                raise ValueError("ElevenLabs did not return a voice ID")
            os.environ["ELEVENLABS_VOICE_ID"] = voice_id
            self.send_json(200, {
                "voice_id": voice_id,
                "requires_verification": bool(result.get("requires_verification")),
            })
        except (HTTPError, URLError, TimeoutError, KeyError, TypeError, ValueError) as error:
            detail = getattr(error, "reason", None) or str(error)
            self.send_json(502, {"error": "Voice cloning failed", "detail": str(detail)})

    def handle_elevenlabs_speech(self):
        api_key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
        voice_id = os.environ.get("ELEVENLABS_VOICE_ID", "").strip()
        if not api_key or not voice_id:
            self.send_json(503, {"error": "ElevenLabs cloned voice is not configured"})
            return
        try:
            body = self.read_json()
            text = str(body.get("text", "")).strip()
            language = str(body.get("language", "en")).strip().lower()
            if not text or len(text) > 5000:
                raise ValueError("Speech text must be between 1 and 5000 characters")
            payload = json.dumps({
                "text": text,
                "model_id": "eleven_multilingual_v2",
                "language_code": language[:2] if language in {"en", "hi", "kn", "sa"} else None,
                "voice_settings": {
                    "stability": 0.55,
                    "similarity_boost": 0.75,
                    "style": 0.20,
                    "use_speaker_boost": True,
                },
            }).encode("utf-8")
            request = Request(
                f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128",
                data=payload,
                headers={
                    "xi-api-key": api_key,
                    "Accept": "audio/mpeg",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with urlopen(request, timeout=60) as response:
                audio = response.read()
            self.send_response(200)
            self.send_header("Content-Type", "audio/mpeg")
            self.send_header("Content-Length", str(len(audio)))
            self.send_header("Cache-Control", "private, max-age=3600")
            self.end_headers()
            self.wfile.write(audio)
        except (HTTPError, URLError, TimeoutError, KeyError, TypeError, ValueError) as error:
            detail = getattr(error, "reason", None) or str(error)
            self.send_json(502, {"error": "Speech generation failed", "detail": str(detail)})

    def read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length > 4096:
            raise ValueError("Request body is too large")
        return json.loads(self.rfile.read(length))

    def send_json(self, status, payload):
        encoded = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(encoded)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "4173"))
    ThreadingHTTPServer(("127.0.0.1", port), YogaHandler).serve_forever()
