from pathlib import Path
import hashlib
root = Path(__file__).resolve().parent.parent
parts = sorted((root / 'v113' / 'parts').glob('part-*.bin'))
assert len(parts) == 10, 'Missing parts'
h = hashlib.sha256()
with (root / 'index.html').open('wb') as out:
    for p in parts:
        with p.open('rb') as f:
            while chunk := f.read(1024 * 1024):
                h.update(chunk)
                out.write(chunk)
assert h.hexdigest() == 'd953bb388d353d8a9a6ea8f43b7ad9b9bb453e102a8768f5a42b4753ab75a569', 'SHA256 mismatch'
print('V113 verified')