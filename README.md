# Rummi-Uhr

Rundenuhr für Rummikub auf iPad und iPhone, 2 bis 8 Spieler: Countdown, Joker, Spielerliste mit Fotos, Reststeine per Foto zählen, Punktetabelle, Spielanleitung. Läuft offline.

- **Ohne Bauschritt:** Der Hauptordner ist die fertige Webseite. Starten: `python3 -m http.server`, dann `http://localhost:8000` öffnen.
- **Bei jeder Änderung** die Versionsnummer in `sw.js` und `APP_VERSION` in `app.js` erhöhen, sonst zeigt das Gerät die alte Version. Neue Dateien dort auch in die Liste `FILES` eintragen.
- **Daten** (Namen, Fotos, Punkte) liegen nur auf dem Gerät im localStorage.

| Datei | Inhalt |
| --- | --- |
| `app.js`, `index.html`, `style.css` | die App |
| `anleitung.js` | Spielregeln in eigenen Worten |
| `erkennung.js`, `steine.bin` | Steinerkennung, läuft auf dem Gerät |
| `werkzeug/test.js` | Tests mit Playwright: `node werkzeug/test.js a` und `b` |
| `werkzeug/icon.js` | zeichnet die App-Symbole |
| `werkzeug/erkennung/` | Trainingsdaten erzeugen, trainieren, nach `steine.bin` schreiben, prüfen |

## Steinerkennung neu trainieren

In `werkzeug/erkennung/` (Python mit numpy, pillow, opencv-python-headless, jax, optax):

1. `ds/rummikub_AI` von github.com/ronikobrosly/rummikub_AI klonen (MIT-Lizenz).
2. `python gen.py 0 400 d0.npz`, dann `python gen.py 100000 6000 d1.npz` bis `python gen.py 500000 6000 d5.npz`.
3. `python train.py 0 9000`, danach `python export.py`.

`mkval.py` und `recog.js` prüfen an echten Fotos. Die Prüffotos stammen aus fremden Projekten ohne Lizenz und liegen deshalb nicht hier.
