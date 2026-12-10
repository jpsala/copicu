# OCR de imágenes del historial

## Acordado

Copicu ofrecerá OCR local y OCR con OpenRouter. El primer corte es local. La UI final puede elegir motor en Settings o al ejecutar; no se acordó todavía la superficie exacta.

## Piloto local

Con una sola imagen seleccionada, **More actions** o la paleta (`Ctrl+K`) ofrecen **Extract & copy text (local OCR)** y **Copy OCR text**. Extraer lee el blob original por ID estable y ejecuta Tesseract en un worker sin tocar la captura ni la red. Guarda el texto derivado ligado a la imagen, sin reemplazar notas ni formatos. Se busca como contenido en el filtro del historial del picker (no en Find). El OCR manual intenta copiar una vez guardado; el automático no toca el portapapeles. Error, timeout o resultado vacío preservan el resultado anterior. No registrar imagen ni texto en logs.

Usa Tesseract ya instalado en `Program Files\Tesseract-OCR`, sin resolver ejecutables por `PATH`. Si están ambos datos de idioma, aplica `eng+spa`; si sólo está `eng`, el mensaje avisa qué modelo se usó. El piloto no cambia NSIS ni empaqueta el motor. [Microsoft requiere identidad de paquete para `Windows.Media.Ocr`](https://learn.microsoft.com/en-us/uwp/api/windows.media.ocr). Falta decidir distribución y actualización de un motor local liviano para el release.

### Cómo probar en Windows

Salir del piloto anterior por su icono de bandeja antes de abrir el nuevo; dejar la app instalada sin cambios. El lanzador elige el binario de prueba más reciente del worktree y rechaza un segundo piloto sobre el mismo perfil. Desde la raíz del checkout:

```powershell
pwsh -NoProfile -File scripts/dev/start-ocr-pilot.ps1 -Spanish
```

`-Spanish` descarga, si hace falta, sólo el modelo público de [Tesseract tessdata_fast 4.1.0](https://github.com/tesseract-ocr/tessdata_fast/tree/4.1.0), comprueba SHA-256 y lo deja en el perfil del piloto; no modifica Program Files. Omitir el parámetro para no descargar. El piloto usa `.codex-run/ocr-pilot` para DB, scripts y WebView. **Lee el mismo portapapeles de Windows**: usar datos sintéticos y salir del piloto al terminar. No desinstala, detiene ni reemplaza la instalada.

1. Confirmar que el lanzador informa `Copicu OCR pilot started (PID …)`. Escribir `Factura: KIWI 765432` en Notepad y recortarla con `Win+Shift+S`, o bien abrir un PNG sintético en Paint y copiar la imagen con `Ctrl+A` y `Ctrl+C`.
2. Abrir el picker del piloto con `Ctrl+Shift+.` o clic en su icono de la bandeja y seleccionar la imagen nueva. `Ctrl+K` → **Extract & copy text (local OCR)**. Revisar **Extracted text** y pegar en Notepad sin invocar otra acción.
3. Buscar `kind:image KIWI`. Debe aparecer el mismo ítem. Alternar **Image / Extracted text** y probar **Copy text**. Tras reabrir el piloto, el texto debe seguir disponible sin volver a extraer.
4. En Settings → Hotkeys asignar **Image OCR shortcut** (por ejemplo `Ctrl+Alt+O`) y guardar. Probar sobre una imagen activa y confirmar que guarda y copia.
5. En Settings → General habilitar **Extract text automatically from new images** y guardar. Copiar una segunda imagen, con un texto distinto. Tras el OCR debe encontrarse al buscar ese texto; pegar en Paint debe seguir pegando la imagen, no texto.

## Diseño local acordado

JP aprobó el preview, el atajo y el automático. Con una salvedad: **extraer manualmente copia también el texto al portapapeles**. Esto vale para menú, paleta, atajo y preview. La escritura manual sólo se intenta después de guardar; el automático nunca escribe al portapapeles.

- **Preview de imagen:** reutilizar la vista del ítem con selector **Imagen / Texto extraído**. Imagen sigue siendo la vista por defecto; nada se expande en la lista. En Texto extraído, mostrar texto plano seleccionable, **Copiar texto** y **Volver a extraer y copiar**; si falta resultado, **Extraer y copiar texto**. Distinguir procesamiento, sin texto y error. No mezclar con título/notas/tags ni convertir el texto en otro ítem.
- **Settings → Hotkeys:** grabador para **Extraer y copiar texto de la imagen activa**, sin combinación preasignada. Empezar como shortcut del picker, no global, para que sea inequívoco qué imagen procesa y no intercepte a otras apps. Reusar el comando manual. Sólo si la misma imagen sigue activa mostrar su resultado; no robar foco si el usuario ya siguió navegando.
- **Settings → General:** switch **Extraer texto automáticamente de imágenes nuevas**, apagado por defecto. Mostrar disponibilidad local del motor. Encolar tras guardar la imagen, de a una y con cola acotada; priorizar acciones manuales y no repetir un resultado existente al recapturar. No procesar el historial viejo, no abrir ventanas al terminar y no usar nube. Ver el resultado al volver al ítem y buscarlo por palabras.

Implementar la lectura del resultado antes de automatizar la producción, y probar que se pueda comparar con la imagen y copiar sin pegar en otro programa.

## Segundo motor

- OpenRouter: acción manual identificada como nube, con aviso de que se envía la imagen y sólo para el ítem pedido. No usar una clave embebida en la app, enviar otras partes del historial, seleccionar implícitamente modelo, ni hacer fallback a nube. Validar ruta, modelo y política antes de cualquier prueba externa. Reutilizar la configuración AI donde corresponda, no una conversación del asistente.
- No sincronizar el texto derivado en el primer corte.

## Pruebas de entrada

`pwsh -NoProfile -File scripts/research/measure-local-ocr.ps1` genera imágenes sintéticas, alimenta PNG por stdin, mide un proceso nuevo por imagen y compara texto exacto, ignorando sólo espacios. `-DataDirectory` y `-Languages eng+spa` permiten probar la configuración bilingüe. No instala nada ni inicia Copicu. No acredita el flujo de Windows ni el costo final de empaquetado.
