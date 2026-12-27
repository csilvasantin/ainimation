# Creativito en Interactivos

Abre Creativito desde la biblioteca o desde la pantalla que estés editando. En Experto también puedes escribir `/creativito` o `/creativito Dibuja una taza azul`. El enlace `/interactivos/?creativito=1` abre la mesa con la demostración local del logo de Admira.

Para un dibujo personalizado, pulsa **Abrir en Admira Studio**. El encargo se puede editar en Studio. Pulsa **Diseñar** y luego **Usar en AInimation**. La sesión y los permisos de creación se comprueban en Studio. Mantén las dos pestañas abiertas. Cancelar la espera en el editor descarta la entrega, pero el encargo de Studio sigue en su pestaña.

Elige una pantalla y ajusta el tamaño y la posición. En proyectos con zonas táctiles, **Al tocar el dibujo** permite navegar a otra pantalla. El editor avisa si hay solapamiento con otra zona. Puedes probar el recorrido en la vista previa. El catálogo de Cafetería tiene su propio editor.

**Aplicar a pantalla** incorpora el dibujo y la imagen anterior en una sola capa. Usa **Guardar como copia** si vas a querer recuperar la imagen original. El guardado es local. La sincronización con la nube se hace desde la biblioteca.

## Mantenimiento

La escena, las traducciones y el logo de `assets/creativito/` proceden de `csilvasantin/admira-studio` en `a481ce97`. Para actualizar, copia sin editar los dos módulos de `creativito/` y el logo de la raíz, verifica las huellas en `tests/interactive-creativito.test.mjs` y prueba el recorrido con la mesa de Studio. La entrega solo admite un PNG desde la pestaña y el canal de origen. El editor no recibe credenciales ni código de Studio.

Pruebas locales con `node --test tests/interactive*.test.mjs tests/site-shell.test.mjs`.
