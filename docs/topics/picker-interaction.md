---
title: Interacción del picker
summary: Flujo keyboard-first y preview-first, navegación, selección, carpetas y comportamiento de ventana.
keywords:
  - picker
  - buscador
  - search
  - filtro
  - regex
  - fuzzy
  - preview
  - keyboard navigation
  - mouse interaction
  - tabs
  - inbox
  - folders
  - carpetas
---

# Picker Interaction

Referencias de entrada: [spike](../../specs/001-mvp0-native-spike/spec.md), [tasks iniciales](../../specs/001-mvp0-native-spike/tasks.md), [dirección](product-direction.md), [paste](windows-focus-and-paste.md), [baseline CopyQ](copyq-technical-baseline.md), [Inbox](../../specs/010-inbox-copy/spec.md) y [carpetas](../../specs/014-folders/spec.md).

## Direccion

El selector de destinos y el árbol reusable comparten el contrato de [controles de carpetas](shared-folder-controls.md); selección y creación en metadata se preparan hasta guardar.

El picker de Copicu debe ser una herramienta local rapida, keyboard-first y preview-first.

La vista principal no debe tratar cada resultado como un item chico con preview separado por defecto. La direccion preferida es un feed/lista de previews: cada entrada muestra directamente el contenido util, con truncado y densidad controlada.

La estetica de CopyQ no es el objetivo, pero su idea de mostrar contenido directamente y operar rapido por teclado es valiosa.

## Carpetas Y Foco

El picker separa **All history**, **/** (Root, clips sin carpeta) y carpetas jerárquicas. Cada feed muestra clips directos, no toda la descendencia; el árbol muestra el conteo directo de `/` y de cada carpeta independientemente de la búsqueda o página visible. La búsqueda, Find, selección y paginación siguen el alcance aplicado. El árbol se inspira en el panel de navegación del Explorador de Windows, sin copiar su chrome: íconos de carpeta, sangría, disclosure, resaltado de fila completa, menú contextual y foco visible. `Up`/`Down` cambian carpeta visible y feed sin cerrar el árbol, `Left` contrae o va al padre, `Right` expande o avanza al hijo (en hoja pasa al feed), `Enter` abre y `Shift+F10` abre acciones. `Ctrl+B` pliega el árbol sin perder la carpeta actual; en ancho estrecho se superpone al feed. El plegado se controla en el borde derecho del sidebar; el botón compacto de reapertura y el chip de alcance actual comparten la tira de filtros, sin crear filas sobre el feed. El chip abre el cambio rápido (`Ctrl+P`); sus atajos, como los demás del picker, aparecen en tooltips. El input del cambio rápido conserva foco y `Up`/`Down` mueven el resultado activo, `Enter` abre, `Escape` cierra; la ruta completa desambigua nombres. En el feed, `Left` enfoca el árbol; el editor de búsqueda conserva su caret y flechas propias.

La división sidebar/feed es un borde recto único de 1 px, alineado con el header; la zona de agarre de 8 px es invisible y muestra cursor `col-resize`, sin engrosar el borde al hover. El foco por teclado resalta la zona sin añadir un contorno doble. El divisor vertical es enfocable (`separator`): `Left`/`Right` ajustan 10 px, `Shift` ajusta 40 px, `Home`/`End` alcanzan los límites y `Escape` cancela el ajuste en curso. Default 214 px, mínimo 140 px (referencia visual de JP) y techo 600 px; sangría de carpetas 10 px por nivel, conservando disclosure, conteos y acciones. Nombres que no caben se eliden con ruta completa en tooltip; el mínimo no reemplaza el ancho preferido guardado. El máximo efectivo reserva 320 px para el feed dentro del workspace. La preferencia `picker.folderSidebarWidth` vive en Settings/SQLite y se guarda al soltar el puntero o terminar la interacción de teclado (keyup/blur), nunca por cada movimiento. El clamp por ventana no sobrescribe la preferencia; <=560 px conserva el overlay `min(250px, 78vw)` sin divisor ni margen del feed. Pointer cancel, pérdida de captura, blur de ventana, ocultado o desmontaje abortan el drag. El comando `set_picker_folder_sidebar_width` sólo acepta la ventana `main`, modifica únicamente esa preferencia bajo lock SQLite y sincroniza Settings. Settings antiguos usan el default; valores numéricos fuera de rango se normalizan a 140–600 px. Redimensionar no cambia búsqueda/caret, selección, marcados ni destino de captura.

El menú de carpetas vive en portal a `document.body` con coordenadas de viewport: clic derecho junto al puntero, puntitos debajo del botón y `Shift+F10` junto a la fila; se limita a los bordes de la ventana. No montarlo dentro del sidebar transformado: un ancestro con `transform` redefine el containing block de `position: fixed` y suma offsets. Conserva foco/retorno, navegación por flechas, Escape y cierre al plegar el árbol.

Desde el feed se arrastra un clip al árbol para moverlo directamente a una carpeta, incluso desde previews de imagen y Markdown: sus `<img>` no inician un drag nativo independiente del clip. Si el clip arrastrado pertenece a la selección explícita, se mueve el grupo; si no, sólo ese clip. Root también mueve inmediatamente sin confirmación; All history no acepta drop. El menú contextual conserva la alternativa por teclado.
En WebView2, el drag HTML nativo omitía `dragover`/`drop` y mostraba prohibido aun sobre destinos válidos. El movimiento interno usa eventos de puntero en todos los entornos: destino válido muestra cursor de mano cerrada (`grabbing`) y resaltado antes de soltar; All history sigue inválido.

Cambiar de carpeta conserva el filtro aplicado y el texto del editor; un borrador pendiente sigue sujeto a Realtime/Enter, sin aplicarse por navegar. El nuevo alcance invalida cursor, Find y selección; Clear sigue siendo la acción explícita para quitar el filtro.

La navegación no arma destino de captura: **Arm folder** elige explícitamente la carpeta activa o Root. Cuando está armado, el destino se indica aparte del chip de navegación en la tira de filtros y persiste al ocultar/reabrir el picker; cambiar de carpeta lo desarma. Al reiniciar el proceso, el destino vuelve a Root. Mover clips a Root puede reactivar la retención automática; el diálogo de movimiento por menú lo advierte, sin interrumpir el drop. Borrar una carpeta siempre pide confirmar dos decisiones independientes sobre clips directos y subcarpetas, con conteos exactos; los defaults de Settings no impiden cambiarlas por operación. Contrato completo: [`014-folders`](../../specs/014-folders/spec.md).

## Inspiracion Consultada

- CopyQ: escribir filtra/busca; `Up`/`Down`, `PgUp`/`PgDown`, `Home`/`End` navegan; `Esc` cancela busqueda/oculta ventana; `Enter` pone el item en clipboard y opcionalmente pega.
- CleanClip: escritura directa para buscar; flechas para cambiar opcion; `Space` para preview; `Tab` para expandir/siguiente pagina; preview temporal o persistente.
- Ditto: `Enter`/doble click para pegar en ventana previa, con fuerte dependencia de timing/foco.
- Paste/Pasta/Pano/ClipClip: valoran previews visuales, filtros por tipo/app, colecciones, favoritos y acciones contextuales.
- Opiniones de usuarios: velocidad, paste confiable, privacidad, exclusion por app, imagenes, duplicados y evitar categorizacion excesiva importan mas que una UI muy cargada.

Fuentes:

- CopyQ keyboard: <https://copyq-de.readthedocs.io/de/stable/keyboard.html>
- CopyQ tabs/items: <https://copyq-docs.readthedocs.io/en/latest/tabs-and-items.html>
- CopyQ images: <https://copyq-docs.readthedocs.io/en/latest/images.html>
- CleanClip manual: <https://cleanclip.cc/gb/docs/manual>
- Paste search: <https://pasteapp.io/help/search-and-filters>
- Pasta: <https://getpasta.com/>
- ClipClip features: <https://www.clipclip.com/features>
- ClipboardFusion triggers: <https://www.clipboardfusion.com/Features/Triggers/>

## Baseline CopyQ Reutilizable

Para dudas finas de comportamiento o fallas de paste/foco, abrir primero `docs/topics/copyq-technical-baseline.md`.

Decision durable: las acciones del picker deben ser primitivas de API host/plugin, no solo handlers de UI. `Enter`, doble click, tray, shortcut global y futuros plugins deben llamar a la misma accion conceptual de activar item.

MVP 0:

```text
activateItem(itemId, { copy: true, hidePicker: true, paste: false })
```

Implementacion actual 2026-06-05:

- Rust: `src-tauri/src/host.rs`.
- Primitivas host: `write_item`, `mark_used`, `hide_picker`, `activate_item`.
- Comando UI: `activate_item({ itemId, copy, markUsed, hidePicker, focusPrevious, paste, pasteShortcut })`.
- `write_item` pasa por self-write suppression para que escrituras iniciadas por Copicu no se recapturen como historial nuevo.
- `focusPrevious` y `paste` ya estan implementados Windows-first con `PreviousWindow`, `SetForegroundWindow` y `SendInput`.
- `Enter` mantiene copy+hide; `Shift+Enter` ejecuta copy+hide+focusPrevious+paste como ruta secundaria de validacion.
- Al ocultar el picker, Copicu debe seguir el baseline CopyQ: limpiar filtro, seleccion transitoria y scroll; en la siguiente apertura/focus, el current/selected vuelve al primer item visible. Esto tambien aplica si el hide vino de `Enter` o doble click sobre un item. `marked` no se toca porque es estado durable propio de Copicu.
- Layout con texto largo sintetico validado 2026-06-05 en smoke visual desktop/narrow con snippets multilinea y token sin espacios.

## Estado UI Actual 2026-06-05

El picker ya no es una pantalla de diagnostico. La pantalla principal es:

- search como cabecera, con accesos directos mediante iconos a New item, Search/AI, Realtime/Enter y ayuda; en ventana estrecha la busqueda ocupa una fila completa y los controles una segunda;
- bandera y contador global siempre visibles junto al kebab abren directamente el menu de marcados; no representan la selección transitoria de checkboxes ni se reducen al filtro actual. El menu muestra total global, marcados en resultados cargados y cantidad fuera de esos resultados antes de acciones batch; `loaded results` no significa todos los matches ni sólo el viewport. Explica que las marcas sobreviven búsquedas, hide y restart y que quitar marcas no borra clips. El menu separa `Filter history`, acciones globales para todos los clips marcados y `Change marks in current results`; los comandos distinguen por nombre y cantidad entre clips cargados y todos los clips que coinciden. Las acciones globales incluyen borrar todos los marcados, aun si quedan fuera del filtro actual, y esperan la carga completa del conjunto. Enter abre, Escape devuelve foco al boton y todas las acciones participan de la navegacion de teclado;
- la seleccion explicita usa un boton con contador a la izquierda del buscador; en ventana estrecha inicia la fila de controles. Permanece visible incluso en cero; su menu ofrece `Change marks for selection`, con comandos separados y contados para añadir los seleccionados aún no marcados y quitar los seleccionados ya marcados. Ambas opciones funcionan con selección mixta; una cantidad cero deshabilita sólo esa opción. Después aparecen acciones compartidas, metadata y borrado. `Select N loaded clips` explicita el alcance cargado. Reemplaza el checkbox maestro y la barra adicional, sin cambiar la altura del feed al seleccionar;
- el alcance de busqueda permanece visible debajo del header, incluso con query vacia: un unico selector muestra los campos efectivos, mientras los filtros adicionales quedan separados; la indicacion de defaults vive dentro del selector;
- un borrador pendiente distingue los campos de la proxima busqueda de los resultados aplicados; limpiar recupera los campos predeterminados sin ocultarlos. En modo AI no se anticipan campos que el planner aun no determino;
- feed preview-first;
- cada item muestra solo contenido por defecto;
- no mostrar fecha/hora, tipo, cantidad de caracteres ni cantidad de lineas en items normales;
- si hay metadata (`title`, `tags`, `notes`), mostrarla como franja visual separada arriba del contenido;
- checkbox sin seleccionar, marca persistente, Delete y menu kebab aparecen al
  pasar el mouse, enfocar la fila o abrir su menu. Un checkbox seleccionado queda
  visible y permite deseleccionar aun sin hover; no revela las demas acciones.
  Delete siempre queda disponible en hover;
- bandera, Delete y kebab forman una unica fila de controles alineados a la derecha; la marca persistente sigue visible fuera de esos estados y no significa favorito ni pin; el gutter de acciones es estable, sin tapar ni desplazar el preview;
- current, hover y seleccion multiple son estados distintos: un clic simple en otra fila o fuera de las filas limpia el grupo explícito; `Ctrl`+clic alterna miembros y resalta el grupo con sus checkboxes seleccionados visibles al retirar el puntero, `Shift`+clic extiende rango y los checkboxes permiten sumar filas. La navegación por teclado mueve current sin quitar checks. La selección sigue limitada a los resultados cargados y se limpia al aplicar otra búsqueda u ocultar el picker; las marcas permanecen. El contextual de una fila fuera del grupo limpia la selección y opera solo esa fila;
- acciones actuales: activate, paste, edit, edit metadata, delete;
- texto normal se muestra como preview monospace;
- Markdown con imagenes se renderiza preservando el orden del origen: bloques de texto y lineas `![...](...)` aparecen en la misma secuencia;
- imagenes Markdown se muestran en el punto donde aparecen, no reordenadas arriba;
- items `image` usan el PNG principal como preview visible grande; el thumbnail chico queda solo como artefacto auxiliar, no como preview principal del picker.
- tanto en clips de imagen como en imagenes Markdown locales, un clic selecciona y el doble clic activa el clip igual que el texto; la lupa en hover o foco de teclado abre el preview con zoom, sin activar ni copiar el clip;
- El control `Image hover zoom` de Appearance arma el preview flotante sólo
  cuando se cumple el modo configurado durante 500 ms. Se cancela al atravesar
  la imagen, cambiar de fila, hacer scroll, perder foco o presionar Escape, y
  nunca cambia la geometría del feed ni abre otra ventana. En clips de imagen
  empieza con el thumbnail y solicita resolución completa sólo al abrirse;
  Markdown local reutiliza su fuente. Una gracia de 120 ms permite mover el
  puntero al preview sin cerrarlo;
- cuando el backend entrega snippets de coincidencia, aparecen antes del titulo y la metadata, con el fragmento resaltado como evidencia principal; el preview original sigue disponible y expandible, sin cambiar la activacion;
- `Inbox` es estado durable del item, no una view, tag ni seleccion `marked`: aparece como pill compacto `Inbox ×` sin aumentar la altura base de la fila. El pill es una accion directa `Remove from Inbox`; quita solo ese estado y nunca borra el item.
- Los items Inbox se ordenan antes que el historial regular; dentro de cada grupo se conserva el orden mas reciente primero.

CopyQ observado como referencia:

- CopyQ deja el contenido del item muy cerca del origen visual;
- para imagenes, limita el tamaño visible del item pero muestra una imagen grande util y no un thumbnail diminuto;
- metadata visible en CopyQ aparece como contenido separado/anotacion, no mezclada con contadores de UI.

Implicacion para Copicu: evitar decorar cada item con informacion irrelevante. Si el usuario quiere detalles tecnicos/formats, deben ir en accion de menu o panel de detalles, no ocupar la lista principal.

Futuro paste-to-previous-window:

```text
activateItem(itemId, {
  copy: true,
  hidePicker: true,
  focusPrevious: true,
  paste: true,
  pasteShortcut: "default"
})
```

Capabilities futuras para plugins:

- `history:read` para listar/buscar/leer metadata de items.
- `history:write` para marcar uso, borrar, pinnear o editar.
- `clipboard:write` para `writeItem`/`writeText`; debe pasar por self-write suppression.
- `picker:control` para show/hide/select/activate.
- `window:focus` para recordar/restaurar ventana previa.
- `input:paste` para enviar `Shift+Insert`/`Ctrl+V`; debe ser una capability separada por riesgo.

## Modelo De Interaccion Preferido

Abrir picker:

- `Ctrl+Shift+,` muestra la ventana.
- El input de filtro queda enfocado siempre al abrir y al recuperar foco.

Filtrar:

- Escribir filtra resultados inmediatamente.
- La accion se conceptualiza como filtro sobre el historial paginado, no como busqueda separada en memoria.
- Scope actual: texto normalizado, titulo, tags, notas, MIME/tipo y fechas.
- En el [piloto de OCR local](../tracks/image-ocr.md), el texto extraído de una imagen se busca como contenido en el filtro del historial; la imagen sigue siendo el ítem original. No forma parte de Find.
- Scope futuro: source app/window, dominio de URL y metadata AI.

Query syntax actual 2026-06-05:

- texto plain busca en `text`, `title`, `notes`, `tags`, `mime_primary` y `content_kind`;
- `"frase exacta"` busca la frase como un termino;
- `-termino` excluye resultados que contengan el termino;
- `tag:foo` o `#foo` filtra por tags;
- `kind:text` / `kind:image` filtra por tipo principal;
- `mime:image/*` o `mime:text/plain` filtra por MIME primario;
- `has:notes`, `has:title`, `has:tags`, `has:metadata`, `has:mime`, `has:blob`, `has:image`;
- `-has:notes` y filtros negados equivalentes;
- `after:YYYY-MM-DD`, `before:YYYY-MM-DD`, `on:YYYY-MM-DD`;
- `after:today`, `after:yesterday` y relativos simples como `after:7d`.
- `is:inbox` y `is:not-inbox` filtran por catalogacion pendiente.

Limitaciones actuales:

- no hay FTS5 todavia, se usa `LIKE` paginado contra SQLite;
- no hay `app:` hasta capturar source process/window;
- Tags editables usan relaciones normalizadas; el string legacy es una proyección derivada, no autoridad.
- fechas se interpretan como bounds de dia UTC hasta implementar contexto local mas fino.

Modos de filtro:

- Default MVP: substring case-insensitive.
- Futuro cercano: regex.
- Futuro cercano: fuzzy.
- El modo debe poder cambiarse desde un control discreto, como tres puntitos o menu de search.
- Regex invalida no debe crashear: mostrar error chico y no activar resultados incorrectos.

Navegacion por teclado:

- Con el editor de consulta enfocado y sin completion visible, `Up`/`Down`
  mueve la selección un item sin perder foco.
- `Ctrl+click`: selección aditiva estándar. El primer `Ctrl+click` conserva el ítem activo como parte del conjunto y alterna la fila clickeada; los siguientes alternan sobre el conjunto explícito.
- En ese mismo estado, `PgUp`/`PgDown` salta una pagina visual.
- `Home`/`End` y `Shift`+flechas conservan edición y selección de texto.
- `Enter`: activar item seleccionado.
- `Shift+Enter`: pegar item seleccionado en ventana previa en MVP 0 Windows.
- `Escape`: limpiar filtro si hay texto; si no hay filtro, ocultar/cerrar ventana segun setting.
- `Space`: candidato para expandir/contraer preview cuando haya truncado.
- `Delete`: dentro del search input solo edita el texto del filtro; no borra items aunque haya seleccion de historial.
- `Ctrl+D` o `Shift+Delete`: borra sin confirmacion el item seleccionado o la seleccion multiple visible. `Ctrl+D` queda reservado por el picker; `Delete` solo conserva su semantica nativa dentro del input de busqueda.
- `Ctrl+Shift+L`: fija/libera el filtro aplicado para que sobreviva hide/show y reinicios; el candado dentro del search refleja el estado. La `X` del input limpia la query y libera ese lock.
- Los menus WebView muestran shortcuts como keycaps compactas en tipografia mono, no como texto corrido. `Settings` siempre usa el valor configurado de `settingsShortcut`. El tray nativo conserva la convencion visual de Windows mediante accelerators del OS para abrir picker y Settings; ambos se actualizan despues de guardar Settings.
- `P`: candidato para pin/unpin.
- `Ctrl+N`: abre dialog para crear un item manual sin copiar nada al portapapeles.
- `F2`: reemplaza el feed por el editor unificado del clip activo. CodeMirror edita content y `MetadataInspector` edita title, notes y tags; en ancho normal se ven lado a lado ocupando todo el panel y en ventana estrecha se alternan con tabs. `F2`, `Ctrl+S` y `Ctrl+Enter` guardan content + metadata atómicamente; `Escape` cancela o pide descartar si hay cambios.
- `Shift+F2`: abre la utility standalone del mismo `MetadataInspector` para una edición focalizada metadata-only.
- `Ctrl+Shift+C`: global app-owned; abre la utility de metadata para el item activo o el ultimo activado.
- `Ctrl+Shift+Up` / `Ctrl+Shift+Down`: globales app-owned; activan y copian el item anterior (más viejo) o siguiente (más nuevo), con wrap en los extremos y feedback por toast. La implementación interna reemplaza la necesidad de los scripts `032`/`033` para este flujo cotidiano.
- `Ctrl+Alt+F11` es el default global configurable de `Paste next`. Se procesa al soltar el chord, pega como maximo un item por ciclo press/release y una cola vacia nunca reutiliza el ultimo item.
- Quick Actions y el menu batch exponen `Queue selected, bottom to top` desde el mismo registry. La seleccion se entrega en orden visual y el host la invierte; preparar reemplaza pendientes, oculta el picker y restaura la ventana previa sin pegar.
- La cola sobrevive hide/show, pero no reinicios. Un item ausente o un fallo de focus/paste queda pendiente y produce feedback fuera del picker sin tomar foco.
- `Ctrl+Alt+I` es el default global configurable de `Send to Inbox`. El callback espera de forma acotada a que Windows reporte todos los modificadores fisicamente liberados antes de sintetizar `Ctrl+C`; asi `Alt` no contamina la copia como `Ctrl+Alt+C`/`©`. Luego marca exactamente la captura correlacionada como Inbox; si los modificadores siguen presionados o el clipboard no cambia, no reutiliza ni marca el item anterior.
- Repetir `Send to Inbox` sobre contenido deduplicado devuelve el item existente a Inbox y actualiza su prioridad. Los items Inbox quedan protegidos de retention automatica.
- `Ctrl+Enter`: submit en formularios/dialogs donde aplica (crear item, editar contenido/metadata, batch metadata, settings, prompts).

Crear item manual:

- entrada first-class del picker, no hack de clipboard;
- superficies actuales: atajo `Ctrl+N`, boton `+`, menu del picker y command palette;
- editor con `Content` obligatorio y campos opcionales para title, notes y tags; `Ctrl+Enter` crea;
- crear no escribe ni modifica el portapapeles;
- dedupe por hash del texto normalizado: si ya existe, se promueve arriba y se mergean metadata y tags dentro de la misma transacción;
- el autofocus corre sólo al abrir; escribir metadata no puede reenfocar `Content`;
- el request frontend/backend usa tags estructurados `string[]`; Rust normaliza relaciones y deriva la cache legacy.

Metadata editable:

- Una sola composición `MetadataInspector` sirve a existing-single, existing-multi y create. `F2` la embebe junto a content para single; batch y entradas metadata-only usan la utility standalone `metadata`.
- La selección se congela al abrir. Multi muestra title/notes agregados y conjuntos `all | some | none`; ninguna operación mixta se infiere desde placeholders: set/clear/append/replace son explícitos y staged.
- `Ctrl+Shift+C`, `Shift+F2`, Tags, Metadata, Catalog de Inbox y `copicu.metadata.editActive()` abren la misma utility y contratos.
- En `F2`, `Ctrl+S`/`Ctrl+Enter` envían content opcional y la intención metadata en una única transacción SQLite, con hash de content y fingerprint de metadata. Escape limpio cierra; Escape dirty exige descartar. En la utility, un payload nuevo dirty queda pending y un fingerprint stale no escribe.
- Tags muestran provenance durable; no-op conserva source/confidence, remove suprime sólo relaciones existentes y add/reintroducción es manual.
- `clipboard_item_tags` es la autoridad de pertenencia. Title/notes viven como escalares separados; capture context queda read-only y single-only.
- El autocomplete es scoped al inspector, accesible como listbox y no comparte draft, ranking ni reemplazo con Search.
- La promocion manual explicita de metadata generada y una cola rica de revision de sugerencias quedan fuera de este corte.

Editor externo:

- `Ctrl+F2` entrega el item de texto activo a un editor externo sin reemplazar `F2`.
- El menu contextual ofrece `Edit externally` con el mismo contrato.
- La sesion importa cambios al guardar y cerrar el archivo; errores de editor/importacion conservan el archivo temporal y muestran feedback.
- Settings detecta Visual Studio Code y editores compatibles en Windows, permite elegir launcher y configurar un hotkey global opcional.

Activacion:

- Todo item nuevo capturado desde el clipboard pasa a ser el activo despues del refresh o en la proxima apertura del picker.
- MVP inmediato: `Enter` copia el item seleccionado al clipboard y oculta la ventana.
- Despues: setting para que `Enter` pegue en la ventana previa.
- Clic simple cambia current y limpia la selección explícita previa; checkbox, Ctrl-click y Shift-click construyen la selección múltiple. La navegación por teclado puede mover current sin quitar checks.
- Doble click activa.

Mouse y acciones contextuales:

- Right click o tres puntitos por item abre acciones.
- Elegir una acción cierra el menú contextual antes del refresco, también al marcar/desmarcar. El portal cancela el menú nativo de WebView2 para clic derecho dentro del menú propio; los encabezados conservan el menú, su ancla y el foco para cerrar con Escape. Regresión sintética: `item context menu` en `tests/visual/shell.spec.ts`.
- Menú contextual compacto: texto comienza con `Quick edit`, `Edit metadata`; imagen con `Preview`, `Edit metadata`; selección múltiple con metadata y cantidad. `Organize` agrupa carpeta, marcas e Inbox; `More actions`, editores, Assistant y scripts. `Delete` va al final, separado. Se conservan `Ctrl+D`, `Shift+Delete` y trash icon.
- Las filas de los menús usan 28–30 px con mouse y al menos 44 px con puntero táctil. Los submenús abren con clic, toque o `Right`/`Enter` y enfocan la primera acción; `Left`/`Escape` vuelve al disparador y mantiene el submenú cerrado hasta una nueva acción explícita. `Escape` en el menú raíz devuelve foco al ítem.
- Las acciones hover por item aparecen al pasar por la fila; el trash icon borra sin confirmacion el item bajo hover o, si hay multiseleccion activa, los items seleccionados.
- En un item regular, `Add to Inbox` asigna el estado durable y lo promueve al grupo Inbox. En un item Inbox, `Catalog Inbox item` abre metadata; guardar metadata lo quita de Inbox y cancelar lo conserva. `Remove from Inbox` solo limpia ese estado y nunca borra el historial.
- Acciones esperadas restantes: Copy, Paste, Paste as plain text, Pin/unpin, Open full preview/editor, Show details/formats, Move to tab.
- Click fuera/focus lost debe respetar setting de ventana.

Organizacion:

- El menu principal usa una unica entrada `Organize`; se abre solo por click y reemplaza el contenido del mismo dropdown con una vista interna que incluye `Back to picker actions`. No usa hover ni un segundo portal/submenu, y no agrega una entrada top-level por cada filtro o contexto guardado.
- `Saved searches` es el nombre visible de las consultas pasivas persistidas; `Capture modes`, el de las sesiones activas que aplican metadata a nuevas capturas.
- `Inbox`, `Saved searches`, `Capture modes` y `Tags` comparten esa superficie compacta; `Inbox` aplica el filtro estructurado canonico `is:inbox`. Las listas crecientes se abren desde el command palette o Settings.

## Comportamiento De Ventana

Estado actual 2026-06-22:

- `Pin` es el control explicito de always-on-top. El shortcut nativo `Alt+P` y el boton de la barra deben cambiar el estado real `TOPMOST` de Windows y sincronizar la UI via evento `copicu://picker/pin-state`.
- Fix 2026-06-22: el boton de Pin no debe depender solo de `getCurrentWindow().setAlwaysOnTop()` desde WebView, porque puede cambiar la UI sin cambiar el flag real. Debe usar comandos host-owned (`get_main_window_pin_state` / `set_main_window_pin_state`) y verificar/devuelve el estado real despues de setear. Oracle manual: antes `topmost=False`; click pin => `topmost=True`; click otra vez => `topmost=False`.
- la UI respeta `prefers-color-scheme` con tema inicial light/dark;
- hide-on-focus-lost no debe ocultar inmediatamente en `Focused(false)`;
- politica actual: la pérdida de foco de cualquier superficie interactiva agenda evaluar ocultado tras 320 ms. El picker se conserva mientras el foreground pertenezca a Copicu (incluidos diálogos nativos); salir desde Settings hacia otra aplicación también evalúa esa política. `Focused(true)`, `Moved` o `Resized` del picker cancelan la acción pendiente para no romper mover/redimensionar;
- Abrir Settings, metadata, Assistant, Output o preview desde el picker conserva búsqueda, selección y scroll. Las reglas de prioridad visual y retorno de foco viven en [ventanas custom](custom-window-system.md#interacción-entre-ventanas).
- El hotkey recupera un picker visible en segundo plano o minimizado; si ya está foreground, lo oculta. En modo transitorio se ofrece `Hide`, sin `Minimize`; `Keep picker open` habilita minimizar y taskbar/Alt-Tab.
- al ocultar, el estado transitorio del picker se resetea como CopyQ: query vacia, seleccion vacia, anchor vacio y scroll arriba; al refrescar/reabrir se selecciona el primer item visible;
- Decision 2026-06-12: el lifecycle de sesion transitoria del picker es host-owned. `PickerSessionController` marca una sesion hidden/resettable cuando `host::hide_picker()` oculta, la X nativa deriva a cached-hide o focus-lost ejecuta `window.hide()`. El renderer no debe adivinar ese lifecycle solo por `focus`/`visibilitychange`; consume `consume_picker_session_snapshot()` y, si hay reset pendiente, limpia query/seleccion y refresca historial con `queryOverride: ""`.
- Invariante 2026-07-28: si hay capturas mientras el picker está oculto, el host conserva el ID de la captura más reciente en la sesión y lo entrega al reabrir. Esa captura queda activa aunque WebView haya perdido el evento en background; reset debe limpiar también los refs síncronos de selección e invalidar refreshes previos.
- el scroll manual del feed no se debe resetear por refresh automatico del historial. `scrollIntoView` corre solo cuando cambia `selectedIndex`, no cuando cambia `history`.
- el refresh automático y el refresh tras añadir/quitar marcas conservan los IDs seleccionados que siguen en el snapshot aplicado, incluso si provienen de páginas posteriores y el usuario volvió al inicio del feed. `get_history_items_preview` con descriptor validado aplica su predicado a los IDs solicitados; sin descriptor conserva lectura por ID. Existir en SQLite no basta para retener una fila que dejó de coincidir con el filtro. Los IDs borrados o que ya no coinciden salen de la selección. Esto no cambia el reset por búsqueda explícita/hide; las marcas son independientes y además están protegidas de retención automática. Contrato y regresiones: [`015-persistent-working-set`](../../specs/015-persistent-working-set/spec.md), `automatic refresh preserves surviving selected IDs` y `automatic refresh at the top preserves selected clips from later loaded pages` en `tests/visual/shell.spec.ts`.
- Dogfood 2026-07-09: los refresh/reset async del picker deben estar guardados por una generacion de interaccion de seleccion; un refresh viejo no puede devolver el item activo al primero ni scrollear arriba despues de que el usuario navego.
- Un refresh background valida el descriptor y la generación aplicados mediante los refs síncronos capturados al iniciar la petición. Un commit foreground puede actualizar esos refs antes de que React renueve sus callbacks; una closure anterior no debe invalidar el snapshot vigente ni ocultar el resultado de una búsqueda explícita. Regresión: `explicit search survives a delayed picker reset snapshot`.
- Invariante 2026-08-03: detectar overflow de una preview no debe pedir automaticamente el contenido completo ni insertar el summary despues de un IPC. El summary usa el DTO disponible y el contenido completo se carga solo al expandir, evitando cambios de altura escalonados al abrir.
- Dogfood 2026-07-09: el badge de conteos no debe caer a `history.length` cuando backend/Tauri omite conteos como `null`; solo numeros actualizan `totalCount`/`filteredCount`.
- Decision dogfood 2026-07-09: con cursor pagination, la scrollbar del feed usa el patron seguro `filas cargadas + 1 loader`. El experimento de estimar altura por total conocido se revirtio; si se quiere scrollbar proporcional al total real, primero hace falta un contrato backend/windowing que soporte indices o ventanas estables.
- Invariante 2026-08-29: la primera geometria del feed debe aproximar la altura visible real antes de medir cada fila, reservar el gutter de scrollbar y propagar `width`/`height` conocidos a thumbnails. El decode de una imagen o la aparicion de la scrollbar no deben reenvolver y desplazar los items ya mostrados.
- Al montar en frío, la ausencia de una página inicial aún no significa historial vacío: mostrar carga hasta recibir el primer snapshot exitoso; el estado vacío sólo corresponde a una respuesta vacía. El frame del picker no anima su entrada para que una carga tardía no altere el aspecto entre aperturas frías y calientes.
- Al reabrir una sesión transitoria, ocultar el feed cacheado antes del primer frame visible y mantener una carga estática hasta que termine el primer refresh válido de esa sesión. El host anuncia `copicu://picker/hidden` en todas las rutas nativas de hide; el renderer también invalida al ocultar por comando propio. Un refresh anterior al hide no puede quitar la máscara, y un fallo conserva la máscara con error y Retry en vez de volver a mostrar ítems obsoletos. Keep-open y refresh por foco de una ventana que nunca se ocultó no aplican esta máscara.
- En la transición nativa hidden→visible, el host emite `copicu://picker/shown` después de mostrar la ventana para iniciar el refresh de esa sesión aunque WebView2 no produzca un nuevo `focus` ni `visibilitychange`. Esos eventos siguen sirviendo para ventanas ya visibles, pero no son un disparador confiable de reapertura: una ventana oculta puede seguir informando `visibility=visible` y `focused=true`. Sin la señal del host, el estado de carga del feed cacheado puede persistir hasta una interacción posterior que fuerce foco.
- Decision 2026-07-27: filter lock es independiente de window pin y keep-open. Conserva la query aplicada en hide/show y reinicios, usa candado inline + `Ctrl+Shift+L`, y al desbloquear recupera el reset normal.
- Decision ajustada 2026-06-12: `Keep picker open` es la politica persistida para sesion persistente del picker. Cuando esta activa, perder foco no oculta, activar un item no oculta y no resetea query/sesion. El boton de barra del picker toggla esa politica persistida via comando host-owned `set_picker_keep_open` desde `main`; no llama `update_settings` porque ese comando esta guardado para `settings`. En modo transitorio el picker sigue fuera de taskbar/Alt-Tab; con `Keep picker open` activo el host aplica `skip_taskbar=false` para que se comporte como ventana recuperable. `Pin` queda como control generico de ventana para always-on-top; en picker tambien evita ocultado por foco como consecuencia de estar pinned, pero no es la unica forma de mantener abierto. Los intentos de hotkey renderer (`Ctrl+G`, `Ctrl+Shift+O`, `F8`) no fueron confiables en WebView/Computer Use; si se quiere hotkey, implementarlo nativo/global, no como handler React. Computer Use valido el 2026-06-12 que el boton cambia `Keep picker open is on/off`, persiste en backend, deshabilita focus-lost hide y permite activar un item sin ocultar.
- Decision 2026-06-18: abrir el picker por hotkey global debe dejar el search listo para recibir teclado. Se removio el default no-activate porque hacia que el picker pudiera verse delante pero el input siguiera en la app previa. La ruta no-activate queda solo para diagnostico (`COPICU_PICKER_NO_ACTIVATE=1`).
- Evidencia histórica 2026-06-14: el flow usuario real pasó con watcher aislado, copy externo, filtros `ZETA`/`BETA`/`https stress-flow`, Enter y paste de vuelta. También reveló que Session 0 no sirve como oracle de clipboard, target capture no prueba foreground, F8 puede ir a otra ventana y UIA es parcial en WebView2. El wrapper AHK usado entonces fue retirado y esa evidencia no valida el adapter actual.
- Oracle C0 vigente con OMP `computer`: enfocar app externa exacta -> `desktop.press("ctrl+shift+.", { delivery: "foreground" })` -> `desktop.type("<token>", { delivery: "foreground" })` sobre el foco actual -> recién entonces enumerar/capturar Copicu y confirmar token + `desktop.focusedWindow()`. No obtener/raise/targetear Copicu antes del type. Repetir si se toca hotkey, foco, show/hide o lifecycle.
- Tras tocar search/scroll, usar `computer`/CDP con app visible y muestrear `query`, `[title='Result count']`, `scrollTop`, `scrollHeight` y primer item. AX no reemplaza el oracle WebView; clicks por coords requieren screenshot reciente del mismo target. Casos mínimos: query plain + Enter/lupa muestra `filtered / total matches`; `ai:` o `Ctrl+I` abre el asistente general con el turno y contexto capturados; un `picker_filter` vuelve a mostrar el picker con la query aplicada; idle no cambia conteo/scroll; flechas no resetean selección.

Settings a prever:

- `On activate item`:
  - copy to clipboard and hide;
  - paste to previous window and hide;
  - copy and keep open.
- `On Escape`:
  - clear filter first, then hide;
  - hide immediately.
- `On focus lost`:
  - hide to tray;
  - keep visible.
- `Search mode default`:
  - plain;
  - regex;
  - fuzzy.
- `Density`: `Standard | Compact`, según el contrato único de
  `docs/topics/appearance-and-themes.md` y el trabajo retomable en
  `docs/tracks/036-appearance-settings.md`.

En MVP 0, aunque no haya settings UI completa, el codigo debe evitar acoplar estos comportamientos de forma que sean dificiles de configurar despues.

## Tabs Y Colecciones

Tabs gustan como idea, pero no deben bloquear el flujo principal.

Direccion:

- Primero feed principal `Clipboard`.
- Despues `Pinned`.
- Luego smart tabs/filtros como `Links`, `Code`, `Images`, `Files`.
- Tabs persistentes/manuales vienen despues de estabilizar metadata y acciones.

No copiar CopyQ feature-for-feature. Adaptar tabs como filtros/colecciones utiles para Copicu.

## MVP 0 Implementable En Proxima Sesion

1. Cambiar UI principal de lista + preview lateral a feed preview-first.
2. Mantener search input enfocado y filtrado plain.
3. Agregar `Escape` con clear-filter-then-hide.
4. Agregar `Enter` para copy selected item + hide.
5. Agregar `PgUp`/`PgDown`/`Home`/`End`.
6. Agregar click selecciona y doble click activa.
7. Dejar tres puntitos/menu contextual como placeholder visual si no retrasa copy/paste.

Regex/fuzzy deben quedar documentados, pero pueden esperar hasta que copy selected item y paste-to-previous-window esten validados.
