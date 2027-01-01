# Rich Explainer — estado y próximos pasos

## Qué estamos construyendo

Una extensión independiente de Pi para mostrar figuras estáticas entre dos párrafos, dentro del mismo chat de la terminal. **Pi escribe datos y etiquetas compactas; el código local construye la figura.** El flujo es `bloque visual → validar → Visual Explainer → HTML/SVG → PNG → Pi`. Texto, tablas y bloques de código quedan en Markdown y no arrancan Chrome. No depender de Orbit Rich Content, de `artifact` ni de instalar Visual Explainer como plugin de Pi. Sin Mermaid, scripts generados por el modelo, replays, animaciones ni controles interactivos en esta etapa.

## Qué funciona en `0.1.0`

- Un flujo estático por bloque de texto del asistente: se toma el primer fence `visual` abierto y cerrado a nivel superior. Entrada: `<ve-flow label="…">`, `<ve-node id="…" at="…">` y `<ve-edge from="…" to="…"/>`. Se permiten `key` en el nodo y `label` en la flecha. Límites actuales: 2–6 nodos, 1–8 flechas, cuadrícula de 2 × 3 y hasta 4.096 unidades UTF-16 de fuente.
- `index.ts` añade una guía corta al prompt **solo** cuando el renderizador inline y el soporte de imágenes están disponibles. Reconoce bloques cerrados durante el streaming, encola el trabajo y repinta al completarlo. El validador (`flow-source.mjs` en `0.1.0`; `visual-source.mjs` en el checkout actual) reconstruye HTML desde una lista permitida; `render-demo.mjs` compila con el kit, sin ejecutar modelos del kit, y captura solo la figura con Chrome sin red ni JavaScript de página. Si falla o no hay imágenes, queda texto.
- Lo vimos funcionar en Herdr con un flujo que escribió el modelo a partir de una pregunta real. También se comprobó la respuesta de texto alternativo. Mediciones locales orientativas: 0,58–0,74 s del render en frío en el prototipo fijo, y 0,86 s desde el marcador al PNG en una ejecución con el modelo. Un A/B en `gpt-6-luna` midió **+175 tokens de entrada** por la guía (1.722 → 1.897); no incluye los tokens de las etiquetas que genera el modelo. PNG, CSS y SVG compilado no entran al contexto del modelo. No asumir el mismo costo en otros modelos o máquinas.
- Pendiente de robustez: scroll, resize, panel angosto y sesiones restauradas en el uso diario. El enganche inline toca `Markdown.renderToken`, interno de Pi: no cargarlo a la vez con otro plugin que parchee el mismo renderizado. También vimos que algunos trazados diagonales de `<ve-flow>` superponen flechas y etiquetas; si una ruta parece salir del nodo equivocado, corregir el layout antes de aceptar el dibujo.

## Paso 0 — empaquetar y publicar el prototipo

El primer commit del [repositorio](https://github.com/dosorio55/pi-rich-explainer), `560e009`, falla fuera del workspace porque importaba `../visual-explainer/…` y no declaraba la entrada de Pi. El paquete candidato `0.1.0` declara `index.ts` en `pi.extensions`, usa los módulos de Pi como `peerDependencies`, y fija `visual-explainer@0.16.0` y `puppeteer-core@26.2.0` como dependencias. El kit se usa como código: **no se registra el plugin de Visual Explainer** en Pi ni se necesita su checkout al lado.

Para probar el candidato desde la raíz: `npm ci --legacy-peer-deps`, `npm test` y `pi -e "$PWD"` (pasar la carpeta para validar la detección del manifiesto). `bash demo.sh` carga una respuesta de ejemplo sin llamar al modelo. Chrome se busca en `/usr/bin/google-chrome` o en `RICH_EXPLAINER_CHROME`. Usar un perfil fresco sin Orbit Rich Content activo.

Verificado en una copia limpia sin carpetas hermanas: las seis pruebas pasaron, Pi registró el paquete local en un perfil temporal y la demo mostró el flujo junto a una tabla nativa. Con imágenes desactivadas apareció el texto alternativo. También verificamos la instalación desde GitHub fijada al commit `27dbac9f530c9c5fa1d9c47f58cbf9235846ffaf`. La instalación por tag se valida aparte cuando se publique.

Para distribuirlo, publicar un tag que contenga esos cambios. Por ejemplo, **si se crea** `v0.1.0`: `pi -e git:github.com/dosorio55/pi-rich-explainer@v0.1.0` para una sesión y `pi install git:github.com/dosorio55/pi-rich-explainer@v0.1.0` para dejarlo instalado. No hace falta publicar en el registro npm. Ver el [README](../README.md).

## Paso 1 — completar el soporte nativo estático del kit

Implementado en el checkout actual, no en `0.1.0`. La misma ruta inline admite lo que el kit **ya compila a partir de etiquetas estáticas**, sin inventar sintaxis nueva:

| Familia | Qué habilitar |
| --- | --- |
| Flujos y arquitectura | `<ve-region>` para zonas como «Red privada»; subtítulos, nodos con forma de base de datos, estilos de flecha y marcas estáticas como `hot`, `async`, `new` y `gone`. Cuadrícula de hasta tres columnas y tres filas, con medios pasos. |
| Comparaciones numéricas | `<ve-bars>` + `<ve-bar>` para barras; `<ve-waffle>` para proporciones sobre 100; `<ve-stack>` + `<ve-bar>` para repartir un total. |

`visual-source.mjs` valida y reconstruye una sola figura. `render-demo.mjs` captura el marco de cualquiera de los cuatro tipos con el mismo Chrome sin red ni JavaScript de página. Las pruebas cubren los cuatro PNG, los estilos estáticos y el rechazo de formatos e inputs no admitidos. Los cuatro formatos se vieron en Herdr a ancho normal. En un panel de 29 columnas, las etiquetas de las barras apiladas quedaron demasiado pequeñas.

## Paso 2 — añadir figuras sin etiqueta nativa

Después del merge del paso 1: **secuencias con líneas de vida, carriles de responsabilidad, ERD, clases, Gantt, gráficas de línea, histogramas y dispersión**. Visual Explainer puede mostrarlas como HTML/SVG; lo que no trae en el camino sin Mermaid son etiquetas compactas propias para pedir esos dibujos. No confundir la posibilidad de capturar un SVG con admitirlo hoy como bloque de Pi.

En el checkout actual, `<ve-sequence>` admite participantes, llamadas en orden y respuestas punteadas; `<ve-classes>` admite clases, interfaces, métodos y una relación `implements` o `extends` por clase. `visual-source.mjs` los convierte en datos validados; `draw-uml.mjs` genera el SVG. Los formatos del paso 1 siguen pasando como etiquetas al kit. Ambos caminos reúnen los estilos del kit y la captura HTML/SVG → PNG → Pi. Las pruebas verifican los seis tipos de PNG, la dirección de las respuestas y la diferencia entre implementación y herencia.

Las secuencias y las clases se probaron en Herdr a ancho normal. `RetryingHttpSink` se partió antes de la última letra; conviene respetar los límites de palabras en nombres compuestos antes de cambiar el tamaño de las cajas. Falta revisar ambos formatos en un panel angosto.

Quedan fuera las secuencias con ramas, bucles y paralelismo, el UML de clases avanzado y las demás familias de arriba. No aceptar SVG/HTML arbitrario, scripts ni recursos externos.

See [figure error messages](figure-error-messages.md) for how validation and rendering failures are reported.

## Future ideas

- [Custom visual themes](custom-visual-themes.md)
- [Optional flow style guidance](flow-style-guidance.md)
