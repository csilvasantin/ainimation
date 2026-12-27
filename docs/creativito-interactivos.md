# Creativito en Interactivos

Abre Creativito desde la biblioteca o desde la pantalla que estés editando. En Experto también puedes escribir `/creativito` o `/creativito Dibuja una taza azul`. El enlace `/interactivos/?creativito=1` abre la mesa con la demostración local del logo de Admira.

Para un dibujo personalizado, pulsa **Abrir en Admira Studio**. El encargo se puede editar en Studio. Pulsa **Diseñar** y luego **Usar en AInimation**. La sesión y los permisos de creación se comprueban en Studio. Mantén las dos pestañas abiertas. Cancelar la espera en el editor descarta la entrega, pero el encargo de Studio sigue en su pestaña.

Elige una pantalla y ajusta el tamaño y la posición. En proyectos con zonas táctiles, **Al tocar el dibujo** permite navegar a otra pantalla. El editor avisa si hay solapamiento con otra zona. Puedes probar el recorrido en la vista previa. El catálogo de Cafetería tiene su propio editor.

**Aplicar a pantalla** incorpora el dibujo y la imagen anterior en una sola capa. Usa **Guardar como copia** si vas a querer recuperar la imagen original. El guardado es local. La sincronización con la nube se hace desde la biblioteca.

## Del vídeo al quiz

Pulsa **Quiz de Stock** junto a Creativito o en su mesa de diseño. En Experto puedes escribir `/creativito quiz` seguido del nombre, del enlace de Stock o de `#3255`. También puedes abrir [un borrador con el vídeo 3255](https://www.ainimation.studio/interactivos/?creativito=quiz&stock=3255).

1. Elige un vídeo. Aparecen primero los que tienen un guion de «¿Sabías que…?» del modo Cuñao del Musicólogo. Si el comentario está cortado, Creativito busca una sola cápsula que coincida en título y principio de guion. Puedes comprobar su número encima del título.
2. Revisa las preguntas propuestas y elige cuál de las tres respuestas es correcta. El guion se usa como fuente y puede contener errores. El editor extrae fechas, lugares y nombres del texto. No analiza el audio ni comprueba automáticamente los datos. Si falta el guion, escribe hasta seis datos, uno por línea, y pulsa **Generar preguntas**. También puedes escribir las preguntas a mano.
3. Pulsa **Inicio** para probar el recorrido completo o **Probar pregunta** para revisar la actual. Al terminar el vídeo se abre la primera pregunta. Puedes saltar el vídeo y jugar directamente. Cada respuesta revela la explicación y la última lleva al marcador.
4. **Crear interactivo** guarda un proyecto nuevo en la biblioteca de este navegador. **Editar quiz** vuelve a abrir las preguntas y permite actualizar el proyecto o guardar una copia. Para compartir el quiz descarga el HTML. El vídeo se reproduce desde Stock al pulsar **Ver vídeo** y requiere conexión. Las preguntas y el marcador funcionan sin conexión.

## Mantenimiento

La escena, las traducciones y el logo de `assets/creativito/` proceden de `csilvasantin/admira-studio` en `a481ce97`. Para actualizar, copia sin editar los dos módulos de `creativito/` y el logo de la raíz, verifica las huellas en `tests/interactive-creativito.test.mjs` y prueba el recorrido con la mesa de Studio. La entrega solo admite un PNG desde la pestaña y el canal de origen. El editor no recibe credenciales ni código de Studio.

Pruebas locales con `node --test tests/interactive*.test.mjs tests/site-shell.test.mjs`.
