---
name: steven_reel_production
description: Steven produce reels de CarBot usando video-toolkit (Remotion + FLUX.2 + ElevenLabs) y fal-video-edit para post-producción.
---

# Steven — Producción de Reels CarBot

Steven produce reels de 30-60 segundos para Instagram y TikTok usando dos herramientas:

1. **video-toolkit** → genera el reel base (imágenes FLUX.2 + Remotion + ElevenLabs voz)
2. **fal-video-edit** → mejora el resultado final (upscale, pulido)

## Toolkit path
```
TOOLKIT=/Users/jean/Desktop/Mastter\ Bot/IA\ TEAM/Missy/tools/video-toolkit
cd $TOOLKIT
```

## Flujo de producción de un reel CarBot

### Paso 1 — Generar imágenes de escenas con FLUX.2

Para cada escena del guion (5 escenas típicas), generar imagen con FLUX.2:

```bash
cd $TOOLKIT
python3 tools/flux2.py \
  --prompt "Dark navy background, red #CC0000 accents, [descripción de la escena], professional 3D render style, CarBot brand, 9:16 vertical format" \
  --output projects/carbot-reel/scene1.png \
  --progress json
```

Prompts de escenas tipo CarBot:
- Escena 1 (Hook): "Overwhelmed car dealer at desk, phone with many WhatsApp messages, dark office, red warning lights, 3D render"
- Escena 2 (Problema): "Lost leads flying away, car dealership chaos, dark background, red danger icons"
- Escena 3 (Solución): "CarBot dashboard on screen, organized leads, green checkmarks, modern dark UI, red CarBot logo"
- Escena 4 (Resultado): "Happy dealer, more sales, organized CRM, dark background, gold/green success colors"
- Escena 5 (CTA): "CarBot logo centered, dark background, red accent, bold text 'Activa CarBot Ahora'"

### Paso 2 — Generar voz en off con ElevenLabs/Qwen3-TTS

```bash
python3 tools/qwen3_tts.py \
  --text "[texto del guion de Tim]" \
  --output projects/carbot-reel/voiceover.mp3 \
  --progress json
```

### Paso 3 — Generar música de fondo con ACE-Step

```bash
python3 tools/music_gen.py \
  --preset corporate-bg \
  --duration 45 \
  --output projects/carbot-reel/music.mp3 \
  --progress json
```

### Paso 4 — Ensamblar el reel con Remotion

Usar template de CarBot en Remotion:
- Fondo oscuro (#0a0a0a)
- Texto bold blanco/rojo (#CC0000)
- Logo CarBot en esquina inferior
- Transiciones rápidas entre escenas
- Texto en pantalla sincronizado con voz

### Paso 5 — Post-producción con fal-video-edit

Upscale del reel final:
```bash
# Usando fal-video-edit para upscale y mejora de calidad
# operation: upscale
# input: URL del reel generado
# output: reel final HD listo para subir
```

## Estilo visual CarBot (aplicar siempre)

- Fondo: negro profundo (#0a0a0a) o navy oscuro (#0d1117)
- Acento: rojo CarBot (#CC0000)
- Texto: blanco bold, máx 5 palabras por frame
- Logo: esquina inferior derecha siempre visible
- Formato: 9:16 vertical (1080x1920)
- Duración: 30-45 segundos para Instagram, 45-60 para TikTok

## Output esperado

Cuando Steven termina:
1. Sube el reel a Supabase Storage
2. Notifica a Rafa con la URL para revisión
3. Rafa aprueba y notifica a Jean por Telegram
