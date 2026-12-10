---
title: Instalación y distribución Windows
summary: NSIS, updater, firma, perfiles privados y separación de dev, release e instalada con gates de autorización actual.
keywords:
  - instalador
  - installer
  - NSIS
  - MSI
  - updater
  - release Windows
---

# Windows Installer

Referencias de entrada: [desarrollo](../DEVELOPMENT.md), [decisiones anteriores](../DECISIONS.md) y [config Tauri](../../src-tauri/tauri.conf.json). Los procedimientos de distribución requieren autorización explícita y actual; este topic y sus resultados históricos no la conceden.

## Distribución Vigente

Corte estable actual: [v0.5.12](https://github.com/jpsala/copicu/releases/tag/v0.5.12), OCR local de imágenes. NSIS x64, firma updater y manifest verificados. El OCR es opcional: requiere Tesseract instalado por separado en cada PC. El instalador habitual no agrega el motor ni modifica los modelos de idioma. Ver [README](../../README.md#new-in-v0512-local-image-ocr) y [notas del corte](../releases/v0.5.12.md). El nuevo campo de SQLite no se puede abrir con un binario anterior sin restaurar una copia del perfil previo.

Anterior estable: [v0.5.11](https://github.com/jpsala/copicu/releases/tag/v0.5.11), publicado
`2026-10-22T15:13:25Z` desde source/tag inmutable
`f552a1581e5393a2def3df61b17b1b8479042cd9`. Apertura sin espera fija ni refresh
duplicado, tags indexados, catálogos después de primera página y lector WAL
acotado del feed, separado del mutex escritor. Sin migración ni cambio de retención.

Firma updater/trusted comment, 276 inputs congelados, recursos y tres assets
públicos verificados. Endpoint latest HTTP 200 con versión/URL/firma correctas;
CI de esa fuente aprobada. NSIS 14.687.776 bytes, SHA256
`961CA90000680D42FB8F9DBA48C2518788200DAC3CCAFD20DEC4A013298CEA29`.

Instalación local comprobada: EXE `0.5.11` idéntico al payload, 181 recursos
comparados y proceso normal relanzado/responsive. Pasan diez checks del payload,
once Win32 y diez del binario instalado con perfiles sintéticos. Rust 435,
renderer 588 cubiertos entre corridas, Node 97, Sharing 63 y Bun 61; límites,
omisiones y el retry por carga del browser están en [notas/recibos](../releases/v0.5.11.md).
No acredita paste universal, tiempos hotkey→paint ni instalación en otra PC.

Anterior [v0.5.10](https://github.com/jpsala/copicu/releases/tag/v0.5.10), publicado
`2026-10-17T02:01:37Z` desde `a492175ffda4f00e9949867308f234e64565208b`: exportar
selección/marcados a TXT/PNG/ZIP y naming AI opt-in. Sus hashes, firma, checks e
instalación histórica se conservan en [notas/recibos v0.5.10](../releases/v0.5.10.md).

Anterior [v0.5.9](https://github.com/jpsala/copicu/releases/tag/v0.5.9), source/tag
`aa04577ef17cc09d8be9143f086261ae9317def8`: 35 scripts con defaults de activación,
preservación de ediciones/elecciones y YouTube opcional, con
[recibos propios](../releases/v0.5.9.md).

Anterior [v0.5.8](https://github.com/jpsala/copicu/releases/tag/v0.5.8), source/tag
`825266d78c5f7504e821344e832070d63ff19f8a`: diagnóstico Sharing, Settings y distribución
firmada/instalada, con [evidencia propia](../releases/v0.5.8.md).

Distribución anterior: [v0.5.7](https://github.com/jpsala/copicu/releases/tag/v0.5.7),
publicado a `2026-10-05T10:53:54Z` desde source/tag inmutable
`ac5ebccdaa102434381b1c7d1151ce8fec94aa3e`. Incluye copias independientes por
carpeta, recencia de recepciones repetidas, Sharing/Settings y menús compactos,
coordinación de ventanas y corrección de refresh de búsqueda.

Pasan 401 Rust, 532 renderer, 42 unitarias UI/modelo, 63 Sharing, 83 Node,
checks documentales, seis checks del payload y once casos nativos Windows.
NSIS x64 GUI, recursos, firma updater/trusted comment y 258 entradas de fuentes
verificados. Instalador, 14.522.672 bytes, SHA256
`34162E8E0FEB960458ECD7EE4E03BAEB4FF89214C7BC568D854C625CEF56724A`.
Los tres assets descargados coinciden; endpoint real latest HTTP 200, versión
`0.5.7`, URL y firma correctas a `2026-10-05T10:54:08.985Z`.
[Agentic Validation 37299245753](https://github.com/jpsala/copicu/actions/runs/37299245753)
SUCCESS para la fuente. [Notas y recibos](../releases/v0.5.7.md).
Dev recompilada/reiniciada; instalación, paste nativo y aceptación entre PCs
permanecen separados. Desde una versión anterior a `v0.5.6`, abrir primero una
PC existente para migrar claves antes de actualizar/vincular las restantes.

Distribución anterior: [v0.5.6](https://github.com/jpsala/copicu/releases/tag/v0.5.6),
publicado a `2026-10-04T03:08:28Z` desde source/tag inmutable
`01c0f2e229053d96afc3ab619b3d27080d368eea`. Vincula PCs de la misma cuenta
Google admitida sin aprobación ni recovery, con custodia de claves en el servicio.
Actualizar y abrir primero una PC existente para migrar claves; después actualizar
las demás, antes de crear recursos o rotar claves. El servicio ya está desplegado.

Pasan 392 Rust (un benchmark omitido), 59 Bun/662 assertions, 32 casos renderer,
cinco UI/host Windows y cinco del payload final con perfiles sintéticos. NSIS
x64 GUI y recursos verificados; firma updater y trusted comment válidos contra
la public key del proyecto. Instalador, 14.470.379 bytes, SHA256
`C6BFB4F69A87AE7A02BDCD67F0905DC3012D146AFEB60BF9A109C34A626DEB32`;
`latest.json`, 813 bytes, SHA256
`DB16AC0EF1298A52C367D1713DD30567BF3DBCCBFAE77262A5F3821B3C4D6F72`.
API, tag y tres assets descargados coinciden; endpoint real latest HTTP 200,
versión `0.5.6`, URL y firma correctas a `2026-10-04T03:09:17.674Z`.
[Agentic Validation 37173130705](https://github.com/jpsala/copicu/actions/runs/37173130705)
SUCCESS para la fuente. [Notas](../releases/v0.5.6.md) y
[aceptación de custodia](../../specs/016-shared-clipboard/custody-acceptance.md).
La instalación y aceptación en PCs físicas siguen separadas; este corte conserva
la admisión Google existente. El WIP de ventanas y búsqueda queda fuera del paquete.

Distribución anterior: [v0.5.5](https://github.com/jpsala/copicu/releases/tag/v0.5.5),
source/tag `e19babfa299298d28ce18248d7a5fabee8f37f65`. Corrige el menú contextual
del picker, sin incluir custodia ni WIP de ventanas/búsqueda. Firma, payload,
assets, updater y CI verificados; instalación separada. Hashes, 16 casos renderer,
cuatro casos nativos y recibos conservados en [notas v0.5.5](../releases/v0.5.5.md).

Distribución anterior: [v0.5.4](https://github.com/jpsala/copicu/releases/tag/v0.5.4),
source/tag `1fbbf2215f6cebb87e4ab4ea35c450b4528e7ced`. NSIS firmado, payload,
assets, updater y CI verificados; instalado con EXE idéntico y arranque confirmado.
Cinco casos del payload sintético cubren PNG/alpha/previews/dedupe/restart;
Google/HTTPS y relay de imágenes activos. Imágenes físicas en dos PCs pendientes.
Hashes y recibos conservados en [aceptación de imágenes](../../specs/016-shared-clipboard/media-acceptance.md).

[v0.5.3](https://github.com/jpsala/copicu/releases/tag/v0.5.3) conserva
[su evidencia de identidad](../../specs/016-shared-clipboard/identity-acceptance.md#publicacion-normal-v053);
no atribuirle los cambios posteriores de imágenes/URL fija.

La anterior [v0.5.2](https://github.com/jpsala/copicu/releases/tag/v0.5.2) y su
promoción de RC conservan [su evidencia](../../specs/016-shared-clipboard/local-acceptance.md#release-normal-v052-2026-10-02).

Distribución anterior [v0.5.1](https://github.com/jpsala/copicu/releases/tag/v0.5.1),
fuente `6b1ad8b8099578ee84e8332fd9a54e0b043c1763`: conserva sus pruebas de resize,
menús/overlay e instalación en
[`040-resizable-folder-sidebar`](../tracks/040-resizable-folder-sidebar.md) y
[`notas v0.5.1`](../releases/v0.5.1.md). Firma updater no equivale a Authenticode.

[RC pública v0.5.2-rc.1](https://github.com/jpsala/copicu/releases/tag/v0.5.2-rc.1),
core app/Cargo/NSIS `0.5.2`, publicada a `2026-10-02T20:16:29Z` desde el source/tag
inmutable `b8d7d83bdc671f3ef0351b86cc2d3599f95d3481`: paquete firmado y payload
exacto verificados localmente, con sharing/SSE, carpetas/metadata y SDK. Estado,
hashes y pruebas en [aceptación de la candidata](../../specs/016-shared-clipboard/local-acceptance.md#candidata-firmada-v052-rc1-2026-10-02);
notas en [v0.5.2-rc.1](../releases/v0.5.2-rc.1.md). JP autorizó publicación RC y
actualización local. El mismo NSIS ya se instaló con `/S /UPDATE`: exe `0.5.2`
idéntico al payload y smoke sintético comprobados en
[aceptación instalada](../../specs/016-shared-clipboard/local-acceptance.md#smoke-instalado-v052-rc1-2026-10-02).
Los tres assets publicados coinciden por digest con los verificados.
[Agentic Validation 37059318392](https://github.com/jpsala/copicu/actions/runs/37059318392)
SUCCESS para esa fuente, incluidos documentación/chunks. La RC conserva su tag;
el release normal v0.5.2 la promueve al canal latest. Distribuye el cliente local
sin acreditar proveedor humano, servicio HTTPS ni aceptación entre dos PCs.

## Decision Actual

Usar **NSIS** como instalador Windows principal para Copicu.

Config base:

```json
{
  "bundle": {
    "active": true,
    "targets": ["nsis"],
    "windows": {
      "webviewInstallMode": {
        "type": "downloadBootstrapper",
        "silent": true
      },
      "nsis": {
        "installMode": "currentUser"
      }
    }
  }
}
```

## Motivo

Copicu es una herramienta local para dogfood y uso personal/power-user. Conviene un instalador `.exe` simple, por usuario, sin privilegios de administrador, con salida clara desde `npm run tauri:build`.

NSIS instala por usuario con `currentUser`, guardando metadata bajo `HKCU` y evitando `Program Files`/UAC. Esto coincide con el modelo de app local que corre en background, tray y shortcuts.

## Opciones Evaluadas

| Opcion | Uso recomendado | Tradeoff |
| --- | --- | --- |
| NSIS (`-setup.exe`) | Default para releases Windows de Copicu. | Mejor UX de instalacion personal; instalador unico y personalizable. |
| MSI (`.msi`) | Deployment corporativo, GPO, entornos administrados. | Mas friccion local; requiere WiX/VBScript y es Windows-only para build. |
| `targets: "all"` | Solo para comparar artefactos puntualmente. | En Windows genera MSI ademas de NSIS y agrega fallos/tiempo innecesario. |
| WebView2 offline/fixed | Entornos sin internet o maquinas controladas. | Aumenta mucho el tamano del instalador. |

## WebView2

Mantener por ahora:

```json
"webviewInstallMode": {
  "type": "downloadBootstrapper",
  "silent": true
}
```

Motivo: Windows 10/11 modernos suelen tener WebView2 disponible o pueden descargar el bootstrapper. Si aparece un target offline, cambiar a `offlineInstaller`; si aparece una maquina vieja o bloqueada, evaluar `embedBootstrapper`.

No usar `skip` salvo build interno muy controlado: Tauri lo marca como no recomendado porque la app depende de WebView2.

### `WebView2Loader.dll`

En Windows GNU, `webview2-com-sys` deja `WebView2Loader.dll` como dependencia dinamica junto al binario de Cargo. El instalador NSIS debe instalar esa DLL junto a `copicu.exe`; si falta, el primer launch instalado falla con:

```text
The code execution cannot proceed because WebView2Loader.dll was not found.
```

Patron vigente:

- `bundle.resources` incluye `target/release/WebView2Loader.dll`;
- `bundle.windows.nsis.installerHooks` usa `nsis-hooks.nsh`;
- el hook post-install copia `resources/WebView2Loader.dll` a `$INSTDIR/WebView2Loader.dll`;
- el hook tambien borra `bench_history_search.exe` si quedo de una build alpha anterior.

## Binario Sin Consola

El binario Windows debe compilar como Windows GUI app, no consola. Mantener en `src-tauri/src/main.rs`:

```rust
#![cfg_attr(windows, windows_subsystem = "windows")]
```

Motivo:

- el instalado publico no debe abrir terminal ni imprimir diagnosticos normales;
- el binario dev tambien debe ser GUI, porque el picker se activa con global hotkey y un binario console puede exponer momentaneamente la consola al cambiar foco;
- `npm run dev:restart` ya redirige stdout/stderr a `.codex-run/dev-restart/logs/`, asi que no se necesita una consola visible para diagnostico diario.

Los logs informativos de startup, clipboard watcher, foco anterior y shortcuts deben quedar detras de `debug_assertions` o un diagnostico explicito cuando se trate de release publica.

## Binarios Dev

No dejar herramientas de benchmark/fixtures bajo `src-tauri/src/bin` si no deben distribuirse. Tauri puede encontrarlas físicamente aunque Cargo tenga `autobins = false`; no alcanza cambiar sólo la declaración del target. Para herramientas locales usar `src-tauri/examples/` y wrappers dev como `npm run perf:history`.

El catálogo Cargo shipping tiene únicamente `copicu` como binario; los harnesses
`shared-clipboard-n1` y `shared-clipboard-product` son examples opt-in con
`required-features`. Comprobar esa separación y el contenido del NSIS en el corte
que se va a distribuir. Un build debug o un instalador local anterior no acredita
el NSIS de una continuación de código posterior.

### Reinstalar el mismo número de versión

El instalador y `install:current` cierran sólo procesos con ruta completa igual
al ejecutable instalado. NSIS mantiene un handle entre la comparación y el
cierre, sin construir comandos de shell. Copias dev/sintéticas de otros
directorios se conservan; una instalación nueva no compara rutas vacías.

Para una instalación existente, NSIS necesita `/S /UPDATE` para reemplazar de
forma fiable un build local con la misma versión. `/S` solo puede salir con 0
conservando el exe anterior. `install:current` añade `/UPDATE` si existe el exe;
en una instalación inicial usa `/S`, conservando la preparación de WebView2.
Verificar el ejecutable instalado, además del exit code. Al invocar helpers PowerShell por fases, no interpretar un `$LASTEXITCODE` heredado o no inicializado como resultado de cmdlets: comprobar excepción, salida del instalador y postcondiciones. El bundler puede dejar
el marcador `UNK` en el output Cargo y `NSS` en el instalado, así que sus hashes
completos difieren por tres bytes. Repro y evidencia local en
[aceptación de sharing](../../specs/016-shared-clipboard/local-acceptance.md).

## Updater

Decision vigente: usar **Tauri Updater + GitHub Releases** para auto-update in-app.

Politica inicial:

- setting `autoUpdate.enabled` prendido por defecto;
- check automatico al iniciar la app instalada y luego cada 60 minutos;
- canal unico `stable`;
- endpoint publico: `https://github.com/jpsala/copicu/releases/latest/download/latest.json`;
- Windows `installMode: "passive"` para instalar sin interaccion;
- si hay update, Copicu descarga, verifica firma Tauri, instala y relanza.

El endpoint `releases/latest` ofrece el release normal marcado latest y excluye
prereleases: publicar una RC por sí sola no hace llegar un update a ese canal.
La promoción normal requiere autorización actual de JP; si conserva el core,
fuente y binario ya verificados, puede reutilizar EXE/firma y generar un manifest
con la URL del nuevo tag, comprobando después el endpoint real y los tres assets.
Una instalación que ya tiene ese core no tiene una versión superior por el mero
cambio de tag de RC a normal.

Config base en `src-tauri/tauri.conf.json` mantiene `plugins.updater.pubkey`, endpoint y modo pasivo. Los artifacts de updater se habilitan solo en release con config mergeada:

```powershell
npm run tauri:build -- --config src-tauri/tauri.updater-artifacts.conf.json
```

Ese config agrega:

```json
{
  "bundle": {
    "createUpdaterArtifacts": true
  }
}
```

El helper `npm run release:windows` ahora usa ese config, exige `TAURI_SIGNING_PRIVATE_KEY` o `TAURI_SIGNING_PRIVATE_KEY_PATH`, lee `Copicu_<version>_x64-setup.exe.sig`, genera `latest.json` y sube instalador, firma y manifest al GitHub Release.

Las claves privadas deben venir por variables de entorno o rutas locales secretas, nunca por `.env` commiteado ni por archivos versionados. El pubkey en config es publico; perder la private key impide publicar updates para instalaciones ya distribuidas.

Estado historico 2026-07-09: `v0.3.7` publico con assets `Copicu_0.3.7_x64-setup.exe` y `latest.json`; SHA256 `C3629D6229A04BCFCDA41BDA7F5D969CC8F1E6FF8417A5490906223B447BBAAC`. Mejoro estabilidad de search/paginacion/seleccion y mantuvo el instalador NSIS unsigned con updater Tauri firmado.

Estado 2026-07-30: release estable `v0.4.3`, asset `Copicu_0.4.3_x64-setup.exe`, firma y `latest.json`; SHA256 público `A3E3AEBDC3FBD144DF0B355302B004664B60BE85553245A3508E0F5B1AF636`. Restaura el editor compacto de metadata y mantiene todo visible al redimensionar hasta el mínimo soportado. Release: <https://github.com/jpsala/copicu/releases/tag/v0.4.3>.

Estado 2026-09-03: release estable `v0.4.11`, asset `Copicu_0.4.11_x64-setup.exe`, firma y `latest.json`; SHA256 `6C54A2D131FF8E996B47E7A248831E2E41E35169E1B735E6DBE3005451D3B85B`. Corrige el refresh de tags creados desde otra ventana y define busqueda jerarquica por padre para slugs con `/`. Release: <https://github.com/jpsala/copicu/releases/tag/v0.4.11>.

Estado 2026-09-03: release estable `v0.4.12`, asset `Copicu_0.4.12_x64-setup.exe`, firma y `latest.json`; SHA256 `A32560794FEB8DA02E34C474EDC074203772E10FD53EDA1A42764855F7892E5B`. Settings muestra en cada tag padre la suma de items directos y descendientes. Release: <https://github.com/jpsala/copicu/releases/tag/v0.4.12>.

Estado 2026-09-10: release estable `v0.4.14`, asset `Copicu_0.4.14_x64-setup.exe`, firma y `latest.json`; SHA256 `C740F37A66DE96632998004467AA224D07CC04E6C6231A7EAAE0B501947CE0A9`. Unifica metadata single/multi/create sobre el inspector selection-aware y agrega scopes de Search editables desde el picker. Instalación local comprobada como `0.4.14`: proceso instalado activo, picker abierto con el shortcut configurado y utility `Copicu Metadata` abierta/cerrada con `Shift+F2`/`Escape` sin writes. Release: <https://github.com/jpsala/copicu/releases/tag/v0.4.14>.

Estado 2026-09-10: release estable `v0.4.16`, asset `Copicu_0.4.16_x64-setup.exe`, firma y `latest.json`; SHA256 `4D052F9FF8D4316E209EDE3D6A72FB89E5831E8C636F96968C8E5D80782977DA`. `F2` edita content y metadata en una superficie responsive con commit atómico; el layout instalado ocupa todo el picker. Instalación local comprobada desde el instalador publicado, con apertura por shortcut, editor F2 y salida limpia por `Escape` sin writes. Release: <https://github.com/jpsala/copicu/releases/tag/v0.4.16>.

Estado 2026-09-11: release estable `v0.4.17`, instalador, firma y manifest publicados.
SHA256 `75BD32EC565E49E9AC5C3EE830E9A4F9B2DA1E0B7E0393D2AC62A891CA0F4D77`,
coincidente con el digest publico de GitHub. Instalado el mismo NSIS mediante
`install:current -SkipBuild`; ejecutable `0.4.17`, apertura por shortcut y
escritura con cursor fijo visible comprobadas. No certifica IME, rendimiento
comparativo ni resolucion del hang intermitente.
Release: <https://github.com/jpsala/copicu/releases/tag/v0.4.17>.

Estado 2026-09-16: `v0.4.18` publicó el corte funcional, pero el build tomó una
private key global ajena y su firma updater no coincide con la trust root de
Copicu. Se conserva el tag inmutable y queda supersedido por `v0.4.19`.

`v0.4.19` recompiló el mismo corte con la key canónica local, sin warning de
mismatch; instalador, firma y `latest.json` publicados. SHA256
`067D8A5AF394B0CBFC175555738880AE56C91CE279CBAF7F7027FA45284DDF1E`.
El manifest `latest` declara `0.4.19` y la app instalada reporta `0.4.19`.
Release: <https://github.com/jpsala/copicu/releases/tag/v0.4.19>.

La private key anterior no estaba disponible al cortar `v0.3.7`, por lo que JP aprobo rotar la trust root del updater. Consecuencia: instalaciones `v0.3.6` o anteriores no pueden verificar `latest.json` de `v0.3.7` y necesitan instalar este corte manualmente; desde `v0.3.7`, futuros updates vuelven a funcionar con la nueva clave. No rotar otra vez salvo perdida/compromiso explicito.

La ventana Settings incluye seccion `About` desde `v0.2.7`, con descripcion, version local, target y estado de auto-update. `Check now` consulta el manifest firmado y, cuando encuentra una version nueva, habilita `Update now`; esa accion vuelve a validar el canal, descarga, verifica la firma Tauri, instala y relanza aunque `autoUpdate.enabled` este apagado. El modo automatico conserva el mismo pipeline sin quitarle al usuario el control manual.

`v0.2.8` agrego diagnostics persistente para release/instalada en `%APPDATA%\dev.jpsala.copicu\diagnostics.jsonl` con rotacion simple a `diagnostics.previous.jsonl` al pasar ~5 MB. Registra eventos sin payloads: `app.startup`, `storage.ready`, `window.*`, `updater.*`, `clipboard.event.*` con duracion/outcome/tamano y `renderer.heartbeat` cada ~30 s. Si una instancia instalada vuelve a quedar `Hung=True`, revisar el ultimo heartbeat/evento antes de reiniciar; el dump local del incidente previo quedo en `.codex-run\hang-dumps\copicu-installed-hung-20260623-113818.dmp`.

## Scripts Incluidos

El instalador NSIS empaqueta todo `scripts/examples/` en `bundled-scripts` e instala los 35 scripts actuales, más `copicu-action.d.ts`. La política de copia/defaults vive en [`bundled-scripts.nsh`](../../src-tauri/bundled-scripts.nsh), invocada por el hook postinstall.

En instalaciones nuevas, estos grupos quedan activos por defecto en `$DOCUMENTS\Copicu\Scripts`:

| Grupo | IDs de scripts |
| --- | --- |
| Combinar clips | 003, 012, 031 |
| Metadata | 002, 005, 006, 025, 026 |
| Búsqueda | 007, 008, 020–024 |
| Copiar y pegar | 009, 013, 032, 033 |
| Clipboard compartido | 034–036 |
| Ejemplos técnicos | 001, 015, 017–019, 027 |

Los de texto/URLs (004, 010, 011, 028–030, 037) se instalan en `Scripts\disabled`, fuera del discovery no recursivo. No registran atajos ni ejecutan triggers allí. YouTube queda instalado pero no consulta red hasta que se lo active moviéndolo a la raíz. No hay prompt especial del instalador para YouTube; instalaciones interactivas y silenciosas usan los mismos defaults. Se copian tipos a ambos directorios para conservar autocomplete.

**Activo no significa ejecutado al instalar:** se conservan los triggers de cada manifest. Los atajos globales declarados se intentan registrar con las validaciones normales de conflictos. Los técnicos 015 y 027 sí declaran `clipboardChange` y correrán al capturar texto según sus condiciones; logs redacted, sin contenido real. Los de sharing se descubren, pero mantienen `example_channel`: requieren reemplazarlo por un canal enrolado y sus grants; recepción exige asociar/habilitar la suscripción y 036 exige además permiso de escritura y deshabilitar el writer built-in. No se configuran canales ni se autoriza publicación/recepción al instalar. El ejemplo 004 conserva su limitación legacy: `shell:open-url` no está soportado por el host/tipos vigentes; se distribuye inactivo como referencia, no como integración nativa lista para abrir URLs.

Para habilitar/deshabilitar, mover el `.ts` entre la raíz y `disabled` y refrescar discovery (automático o desde Settings). Con carpeta personalizada en `scripts.folderPath`, trasladar la estructura a esa carpeta: NSIS sigue usando Documents y no inspecciona SQLite privado.

**Actualizaciones:** si un nombre ya existe en la raíz **o** en `disabled`, no se copia, mueve ni sobrescribe. Se conservan modificaciones y elecciones previas, incluido YouTube activo o 030 activo de instalaciones anteriores. Un archivo ausente de ambas ubicaciones se repone con su default; para desactivar de forma durable, mover, no borrar. Uninstall no elimina scripts de Documents.

Validación: `npm run scripts:installer:test` compila y ejecuta sólo una fixture NSIS con destinos temporales; comprueba instalación completa, defaults, preservación de contenido y cambios de estado en upgrades. Requiere Windows y NSIS ya disponible (o `COPICU_TEST_MAKENSIS`); si falta, se omite sin instalar herramientas. No equivale a probar el instalador completo ni el registro real de hotkeys.

El paquete incluye los runners de scripts/assistant, `assistant-tools.json`, tipos
y runtime TypeScript necesarios para Actions. El perfil, historial, enrollment,
credenciales y claves de sharing permanecen fuera de los recursos del instalador.
Instalar sharing no configura un servicio ni habilita sus efectos automáticos; esto es independiente de los triggers locales de los scripts activos.

## Launch On Windows Startup

La opcion Settings -> General -> `Launch on Windows startup` usa un backend Windows directo sobre `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` con el app name de Tauri (`Copicu`) y `Explorer\StartupApproved\Run`.

Hardening vigente:

- Settings consulta `get_autostart_status` y muestra el estado real del OS, no solo el valor persistido en SQLite.
- El toggle queda deshabilitado si la app corre en dev/debug/`COPICU_APP_DATA_DIR`/`COPICU_TAURI_DEV`, para no pisar el autostart de la instalada con una ruta dev.
- `update_settings` bloquea cambios desde perfiles no instalados, sincroniza el registro antes de persistir y revierte el registro si falla la persistencia.
- Enable crea las claves faltantes, guarda `current_exe` entre comillas y escribe `StartupApproved` como `REG_BINARY` habilitado de 12 bytes. Esto evita que perfiles o rutas con espacios queden registrados pero no ejecutables.
- Disable elimina `Run` y `StartupApproved` de forma idempotente, incluso si Windows habia marcado la entrada como deshabilitada.
- `get_autostart_status` solo informa enabled cuando `Run` apunta al ejecutable instalado actual y `StartupApproved` no esta deshabilitado.
- Al sincronizar, se limpian entradas legacy conocidas `Copicu`/`copicu` que no coincidan con el nombre canonico.

Estado diagnosticado 2026-08-29: `StartupApproved\Run\Copicu` seguia enabled, pero `Run\Copicu` no existia; por eso Windows no podia iniciar Copicu aunque quedara un approval residual.

Gotcha 2026-07-09: si la clave de updater tiene password, `tauri build` espera `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; con solo `TAURI_SIGNING_PRIVATE_KEY_PATH` puede quedar detenido en `Decrypting updater signing key, expect a prompt for password`. El script carga el contenido de `TAURI_SIGNING_PRIVATE_KEY_PATH`, pero el password sigue siendo necesario. La clave nueva de `v0.3.7` vive localmente en `.codex-run/secrets/copicu-updater.key` con password en `.codex-run/secrets/copicu-updater.password`; ambos estan ignorados y deben respaldarse juntos fuera del repo. Si el archivo de password tiene BOM UTF-8, decodificarlo como `utf-8-sig` antes de exportarlo: Tauri interpreta el BOM como parte del password y rechaza la clave.

Gotcha 2026-09-16: una `TAURI_SIGNING_PRIVATE_KEY` global de otro proyecto
puede firmar artifacts inválidos aunque el build termine. El helper prioriza
automáticamente `.codex-run/secrets/copicu-updater.key` y su password ignorado
sobre variables globales; un path explícito sigue disponible para rotaciones
deliberadas. El warning de Tauri sobre mismatch entre private/public key es
bloqueante: no tratar ese corte como updater válido y publicar un tag nuevo.

Gotcha 2026-09-03: Windows PowerShell 5.1 agrega BOM al usar `Set-Content -Encoding utf8`; Tauri Updater rechaza ese `latest.json` con `error decoding response body`. `New-UpdaterManifest` debe escribir UTF-8 sin BOM mediante `System.IO.File.WriteAllText`. El asset de `v0.4.10` fue reemplazado sin cambiar su contenido JSON y el check nativo volvio a informar `Copicu is up to date`.

Gotcha 2026-06-23: en PowerShell, `@($json | ConvertFrom-Json | ForEach-Object { $_.tagName })` puede envolver el array de releases como un solo item y hacer que el auto-tag ignore GitHub releases recientes. El helper `scripts/dev/release-windows.ps1` debe primero asignar `$items = $json | ConvertFrom-Json` y luego enumerar `$items | ForEach-Object`; esto evita repetir un tag ya publicado cuando el clon local no tiene tags frescos.

## Signing

Para distribuir fuera de la maquina local, el siguiente problema real no es NSIS vs MSI sino reputacion/firma:

- firmar el binario y el instalador reduce warnings de SmartScreen/Defender;
- sin firma, Windows puede mostrar advertencias aunque el instalador sea correcto;
- no commitear certificados, passwords ni claves.

## Comandos

Build normal:

```powershell
npm run tauri:build
```

Salida esperada:

```text
src-tauri/target/release/bundle/nsis/*-setup.exe
```

Release Windows local todo-en-uno:

```powershell
npm run release:windows
```

Cierre manual canónico cuando JP autoriza explícitamente publicar e instalar:

```powershell
npm run release:install
```

Comando agéntico del repo:

```text
/release [patch|minor|major|rc] [notas opcionales]
```

La invocación autoriza el cierre completo sobre `jpsala/copicu`: preflight de
worktree/destino/secrets, validaciones, `npm run release:install`, commit y push
de `main`, GitHub Release con instalador/firma/`latest.json`, instalación local,
postflight remoto y devolución de la página del release más la URL HTTPS directa
del `.exe`. El contrato vive en `.omp/commands/release.md`.

Publica el siguiente release estable, instala el mismo artefacto, verifica
proceso/versión y devuelve la URL. Acepta `-- -Bump minor|major|rc`, `-Title`,
`-Notes` y `-PreRelease`. Nunca ejecutarlo por default al terminar un batch:
detenerse sin publicar ante ausencia de autorización, cambios ajenos/inseguros,
secretos, destino ambiguo, validaciones fallidas o credenciales faltantes.

### Separar Codigo, Release E Instalada

Un push a `main` no publica un instalador ni actualiza la app de uso diario.
Para verificar que la instalación corresponde al artefacto publicado, comparar
el ejecutable instalado con el extraído del NSIS verificado, no sólo con
`target/release/copicu.exe`: Tauri parchea metadata de bundle durante el empaquetado
y ese archivo de trabajo puede diferir del payload final.
El cierre de un track de implementacion tampoco demuestra distribucion:

- `npm run install:current` promueve el codigo local a la instalada; no equivale
  a publicar un release para otros usuarios.
- `npm run release:windows` publica el corte y sus assets firmados; comprobar
  la version efectivamente instalada por separado, no inferirla del tag.
- Mantener cambios aun no distribuidos en `CHANGELOG.md` Unreleased y su estado
  operativo en el track pertinente; no mantener Working Memory activa ni duplicar ese inventario en este topic. Publicar o instalar sigue requiriendo autorización explícita y actual.
- `-Summary` es una línea para README/updater; `-NotesFile` conserva Markdown completo y el helper agrega hash real/HEAD en una copia UTF8 sin BOM, sin modificar la fuente. `-DryRun` no detiene procesos ni escribe archivos/lee claves. Una ejecución real con `-SkipBuild` también exige firma existente no vacía; el placeholder pertenece sólo a DryRun. El build detiene únicamente ejecutables positivamente identificados bajo targets del repo, no la app instalada.
- Las notas de release deben distinguir defectos corregidos de sintomas cuya
  desaparicion no fue medida. Pruebas en dev aislado no prueban la resolucion
  de un hang intermitente en la instalada.

Antes de cortar release publico, refrescar tags para evitar resolver un tag viejo si el clon local esta desactualizado:

```powershell
git fetch --tags origin
```

Sin `-Tag`, el helper calcula el proximo release mirando version actual (`package.json` + `src-tauri/tauri.conf.json`), tags locales y releases de GitHub. Default: patch estable. Si hay una linea prerelease mas nueva que el ultimo estable, pregunta con opciones entre patch, rc, promover estable, minor o major. Tambien acepta overrides explicitos:

```powershell
npm run release:windows -- -Bump minor -Notes "Windows installer refresh."
npm run release:windows -- -Tag v0.2.2-rc.1 -Notes "Windows installer refresh for v0.2.2 RC 1."
```

Esto actualiza version de proyecto, corre validaciones, builda el instalador NSIS, calcula SHA256, actualiza `README.md`, commitea, pushea y crea el release GitHub con `gh release create`. Pide confirmacion antes de commit, push y release/subida de asset; `-Yes` solo si JP pide modo automatico. Para dry-run:

```powershell
npm run release:windows -- -DryRun -SkipBuild -SkipValidation -SkipCommit -SkipPush -SkipGithubRelease
```

Release candidate publico manual si se necesita depurar paso a paso:

```powershell
npm run tauri:build
Get-FileHash src-tauri/target/release/bundle/nsis/Copicu_0.2.0_x64-setup.exe -Algorithm SHA256
gh release create v0.2.0-rc.N src-tauri/target/release/bundle/nsis/Copicu_0.2.0_x64-setup.exe --target main --title "Copicu 0.2.0 RC N" --prerelease --notes-file <notes.md>
```

Usar siempre un tag nuevo para un corte nuevo (`rc.N+1`). No mover ni
republicar un tag ya publicado salvo decision explicita, porque el tag debe
seguir representando el binario que se publico originalmente.

Gotcha 2026-06-20: si el helper intenta crear un release cuyo tag ya existe en
GitHub, detenerse y usar el siguiente tag semver; no mover el tag publicado ni
reemplazar assets del release previo. En esa fecha `v0.2.2` y `v0.2.3` ya estaban
publicados; el corte posterior de polish de borrado fue `v0.2.4`.

Promover el estado actual del repo a la app instalada:

```powershell
npm run install:current
```

Uso conversacional esperado: si JP dice `actualizar instalada`, `promover dev a instalada`, `crear instalador e instalar` o equivalente, ejecutar ese comando. El script builda, genera el NSIS, cierra la copia instalada por ruta/PID, instala silencioso y relanza el ejecutable instalado.

## Datos Runtime

La app instalada debe usar el perfil normal de Tauri para `dev.jpsala.copicu`, hoy bajo:

```text
%APPDATA%\dev.jpsala.copicu\copicu.sqlite3
```

Los comandos dev no deben usar esa DB por defecto. `npm run tauri:dev`, `npm run dev:isolated`, `npm run dev:built` y `npm run dev:restart` apuntan a:

```text
.codex-run\dev-isolated\app-data
.codex-run\dev-isolated\scripts
```

El hotkey default del perfil dev aislado es `Ctrl+Shift+.` para no competir con la instalada. Si alguna investigacion necesita reproducir contra el perfil real, debe ser opt-in explicito, no default.

Dev aislado mantiene app-data/scripts separados y hotkey propio; captura cambios del portapapeles como la instalada.

El tray de dev debe distinguirse de la instalada:

- tooltip `Copicu Dev`;
- menu `Toggle Copicu Dev`;
- icono `src-tauri/icons/tray-dev.png` con badge `D`.

La instalada conserva tooltip/icono normal `Copicu`.

### Smoke Seguro Del Binario Instalado

Para comprobar el ejecutable distribuido sin abrir el historial personal,
iniciar una segunda instancia de `%LOCALAPPDATA%\Copicu\copicu.exe` con
`COPICU_APP_DATA_DIR` y `COPICU_SCRIPTS_DIR` apuntando a un perfil temporal
exclusivo y un `COPICU_GLOBAL_SHORTCUT` distinto del instalado. Verificar ruta
y PID de esa instancia antes de interactuar; usar sólo datos sintéticos en el
portapapeles durante la prueba. Cerrar únicamente la instancia aislada y retirar
sólo su perfil temporal; conservar el proceso de uso diario.

El perfil vacío permite comprobar arranque, render, búsqueda y errores locales.
No demuestra captura de clipboard, paste a la ventana anterior, proveedor real
ni actualización end-to-end. Mantener esas pruebas como gates separados.

## Fuentes

- Tauri v2 Windows Installer: <https://v2.tauri.app/distribute/windows-installer/>
- Tauri v2 configuration reference: <https://v2.tauri.app/reference/config/>
- Tauri v2 updater: <https://v2.tauri.app/plugin/updater/>

## Preguntas Abiertas

- Cuando haya release publico: que estrategia de signing usar.
- Si Copicu necesita installer offline para maquinas sin WebView2/internet.
- Si conviene `createUpdaterArtifacts: true` junto con el primer canal de releases.
