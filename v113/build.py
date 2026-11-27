from pathlib import Path
import hashlib
import shutil

root = Path(__file__).resolve().parent.parent
parts = sorted((root / 'v113' / 'parts').glob('part-*.bin'))
assert len(parts) == 10, 'Missing parts'
h = hashlib.sha256()
original = root / 'index.original.tmp'
output = root / 'index.html'
with original.open('wb') as out:
    for p in parts:
        with p.open('rb') as f:
            while chunk := f.read(1024 * 1024):
                h.update(chunk)
                out.write(chunk)
assert h.hexdigest() == 'd953bb388d353d8a9a6ea8f43b7ad9b9bb453e102a8768f5a42b4753ab75a569', 'SHA256 mismatch'
print('V113 verified', flush=True)
patches = [
    ("MODEL: 'gemini-2.5-flash'", "MODEL: 'claude-haiku-4-5-20251001'"),
    ("PROXY_URL: '/api/gemini'", "PROXY_URL: '/api/claude'"),
    ("const current=(saved=read())=>String(saved?.geminiModel||'').trim()||defaultModel();",
     "const current=(saved=read())=>defaultModel();"),
    ("const apiKey=(saved=read())=>String(saved?.geminiKey||window.LIFEQUEST_AI_CONFIG?.GEMINI_API_KEY||'').trim();",
     "const apiKey=(saved=read())=>'';"),
    ("let probe = null;", "let probe = null, probeUntil = 0;"),
    ("if (!probe)\n            probe = fetch(window.LIFEQUEST_AI_CONFIG?.PROXY_URL",
     "if (!probe || Date.now() > probeUntil) {\n            probeUntil = Date.now() + 5000;\n            probe = fetch(window.LIFEQUEST_AI_CONFIG?.PROXY_URL"),
    ("signal: AbortSignal.timeout(2500),", "signal: AbortSignal.timeout(8000),"),
    (".catch(() => false);\n          return probe;", ".catch(() => false);\n          }\n          return probe;"),
    ("return " + chr(96) + "Gemini (" + chr(36) + "{this.model})" + chr(96) + ";",
     "return 'Claude Haiku 4.5';"),
    ("if (!e.explain) throw Error(" + chr(96) + "The word helper requires an AI connection." + chr(96) + ");",
     "if (!e.explain) e = await pr();\n          if (!e.explain) throw Error('Claude Haiku 4.5 is not connected. Check server AI settings and retry.');"),
]
with original.open('rb') as src, output.open('wb') as out:
    head = src.read(5 * 1024 * 1024)
    for old, new in patches:
        old, new = old.encode('utf-8'), new.encode('utf-8')
        assert head.count(old) == 1, 'Unexpected frontend patch match: ' + repr(old[:80])
        head = head.replace(old, new, 1)
    out.write(head)
    shutil.copyfileobj(src, out, 1024 * 1024)
original.unlink()
print('V113 Claude Haiku 4.5 frontend patch applied', flush=True)
