---
title: OCR de imágenes del historial
status: active
summary: OCR local ampliado con preview, atajo configurable y automático; el manual guarda y copia. Falta la prueba nativa del nuevo corte.
last_worked: "2026-12-10T12:19:48Z"
next: Probar en Windows los pasos del nuevo piloto, especialmente copia manual y portapapeles intacto con automático.
topics: [actions-and-scripting-api, picker-interaction]
---

## Objetivo

Extraer texto de una imagen y conservarlo en el ítem para copiar y buscar. Se acordaron dos motores y empezar por el local. El contrato y los pasos para abrir el piloto están en la [spec](../../specs/008-clipboard-enrichment/image-ocr.md).

## Estado actual

- OCR manual desde menú, paleta, preview y atajo local editable en Settings → Hotkeys: guarda y copia, en ese orden. Si falla copiar, el texto guardado queda disponible. Preview tiene vista **Imagen / Texto extraído**, sin mezclar notas ni reemplazar blob o payload. Buscable en el filtro del historial, no en Find.
- Automático en Settings → General, apagado por defecto. Cola de imágenes capturadas acotada, un motor local con prioridad manual, sin reabrir ventanas ni escribir al clipboard. No se escanea historial previo; no se vuelve a extraer si el ítem ya tiene texto. Pausar captura u OCR deshabilita trabajos no terminados antes del guardado.
- El [benchmark](../../scripts/research/measure-local-ocr.ps1) probó datos de español oficiales de tessdata_fast 4.1.0 en carpeta temporal. Con `eng+spa` por stdin, 321–596 ms incluyendo arranque; aciertos exactos 3/3 en inglés claro 18 px, inglés oscuro 13 px y español claro 18 px. Caso mixto oscuro a 11 px con `0O1I`: 0/3 exactos. No usar OCR como transcripción infalible de IDs. Con inglés solo, el spike anterior midió 128–232 ms y falló en acentos.
- El exe, todas las DLL del Tesseract 5.4.0 instalado y `eng.traineddata` suman ~164 MiB sin comprimir. El piloto reusa la instalación existente; `-Spanish` permite sumar el modelo sólo al perfil de prueba. Falta una elección de empaquetado para distribuir OCR local en otras PCs.
- JP reportó que el primer piloto parecía funcionar y luego aprobó el diseño revisado, con copia de portapapeles al extraer manualmente. Para repetir sin Recortes, copiar una imagen sintética desde Paint (`Ctrl+A`, `Ctrl+C`). Salir del piloto anterior sin tocar la instalada; el lanzador elige el ejecutable más reciente y evita abrir dos pilotos sobre los mismos datos.
- Build normal y Tauri debug sin bundle completados en `src-tauri/target/x86_64-pc-windows-gnu/debug/copicu.exe` sin reemplazar el piloto anterior abierto. Ocho pruebas visuales focales pasaron con Chrome headless de prueba a 900 y 420 px, incluidas menú, preview, atajo y Settings. La suite Rust final pasó (438 tests, 4 ignorados), incluidos persistencia, búsqueda y política de OCR automático en SQLite sintético. No se ejecutó el nuevo piloto ni se probó el portapapeles nativo. No hay cambios de release ni commits sin permiso.

## Pendientes

- [ ] Aceptación del nuevo flujo en Windows; distinguir la copia manual del guardado automático.
- [ ] Distribución del motor local y manejo de casos difíciles.
- [ ] OpenRouter manual explícito, sin fallback remoto silencioso.
