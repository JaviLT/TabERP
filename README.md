# Tablero de proyectos — Equipo ERP

Tablero para registrar y seguir los proyectos del equipo: estados, módulos, secciones, cierre tentativo, bloqueos, mejoras, adjuntos, cronograma e indicadores. Es una página estática (HTML, CSS y JavaScript) publicada en GitHub Pages, con datos, usuarios y archivos en Supabase. Sigue el estándar de imagen institucional de Zubex (logo oficial, azul #0D18A8, tipografía Lab Grotesque con respaldo Poppins / Segoe UI).

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | Estructura de la página |
| `styles.css` | Estilos (imagen institucional Zubex, modo día y noche, impresión) |
| `app.js` | Lógica del tablero, página de cada proyecto, sesión y conexión con Supabase |
| `listas.js` | Listas y menús con el diseño del tablero |
| `canasta.js` | Subida de archivos con la canasta de básquetbol |
| `exportar.js` | Exportación a Excel y a PDF con el formato de Zubex |
| `tema.js` | Aplica el modo día o noche guardado antes de mostrar la página |
| `config.js` | URL de Supabase, llave publicable y parámetros (no lleva secretos) |
| `assets/` | Logotipos oficiales de Zubex, sin modificar |

## Cómo se usa

- **Tablero, cronograma e indicadores**: resumen de todos los proyectos con filtros por responsable, tipo, departamento y situación. La tarjeta "Requieren atención" filtra los bloqueados, los que no tienen movimiento y los de cierre tentativo vencido.
- **Página del proyecto**: cada proyecto se abre en su propia página (`#proyecto/...`). Los módulos aparecen contraídos, con botones **Editar** y **Agregar sección**. Todas las acciones (editar, agregar sección, nota, módulo, mejora, bloqueo, cierre tentativo, adjuntar) se hacen en ventanas emergentes.
- **Cierre tentativo**: se puede ir cambiando; cada cambio pide un motivo y queda guardado en el proyecto.
- **Menú del nombre** (arriba a la derecha): modo día/noche, cambiar contraseña, cerrar sesión y, para administradores, Usuarios y Papelera.
- **Exportar**: Excel (.xlsx) o PDF (Imprimir → Guardar como PDF), desde el tablero o desde cada proyecto.

## Permisos

- Cualquiera del equipo puede ver todo y crear proyectos.
- Solo editan un proyecto sus responsables (del proyecto o de sus módulos), quien lo creó y los administradores.
- Solo los administradores envían proyectos a la papelera, los restauran o los borran definitivamente. La papelera guarda los proyectos 30 días.
- Si dos personas editan el mismo proyecto a la vez, los cambios se combinan; si tocaron los mismos datos, el tablero pregunta antes de guardar encima.
- Cada cambio queda en el **historial**, que escribe la base de datos y nadie puede editar.

Estas reglas viven en la base de datos (RLS y disparadores), no solo en la página.

## Seguridad

- El repositorio **no contiene contraseñas ni llaves secretas**; `config.js` solo lleva la llave publicable.
- Las tareas automáticas (resumen semanal, respaldo) usan un token que vive en Supabase y en un `.env` de la PC rmnc, **nunca en este repositorio** (ver `.gitignore`).
- Nunca subas la llave secreta (`sb_secret_…` / `service_role`), la contraseña de la base de datos ni el `.env`.

## Versiones

La versión aparece al pie del tablero y en la pantalla de inicio de sesión. Si dice "versiones distintas", sube todos los archivos juntos y recarga con Ctrl + F5.

| Versión | Cambios |
|---|---|
| 2.3.0 | Columna y KPI de Mantenimiento (fallas y base de datos); KPI agrupados; barra superior fija y compacta con las pestañas; filtros arriba de los KPI; gráfica de proyectos y mejoras por mes; avance desplegable por proyecto, módulo y sección |
| 2.2.0 | KPI "Mejoras terminadas este mes" (reemplaza Duración promedio); cierre tentativo con motivo en las mejoras; fecha tentativa de cada módulo en las tarjetas; historial de cambios en un botón |
| 2.1.0 | Los módulos tienen cierre tentativo (con motivo en cada cambio) y fecha de cierre; un módulo con cierre tentativo vencido cuenta en "Requieren atención" |
| 2.0.2 | El aviso de "Falta configuración" (config.js sin datos) vuelve a mostrarse en pantalla |
| 2.0.1 | Si Supabase no responde o hay un error, la página lo dice en pantalla en lugar de quedarse vacía |
| 2.0.0 | Imagen institucional con logo oficial; página aparte por proyecto; módulos contraídos con Editar y Agregar sección; secciones en lugar de fases; ventanas emergentes para todas las acciones; cierre tentativo con motivo de cada cambio; cronograma con flechas para abrir módulos y secciones; menú del usuario; notificaciones; permisos por rol; papelera; historial de cambios; control de ediciones simultáneas; bloqueados; proyectos sin movimiento; exportar a Excel y PDF; resumen semanal, respaldo y mantener activo desde la PC rmnc; se quitó el modo de ejemplo |
| 1.3.0 | Varios responsables, persona y departamento con quien se ve el proyecto, filtro por departamento, modo día/noche, listas con el diseño del tablero y varios balones en la canasta |
| 1.2.0 | Adjuntos por proyecto con la canasta de básquetbol (Supabase Storage) |
| 1.1.1 | Número de versión visible y aviso si se mezclan archivos de versiones distintas |
| 1.1.0 | Usuarios cortos, contraseñas temporales con cambio obligatorio y panel de usuarios |
| 1.0.0 | Primera versión en GitHub Pages con Supabase |

Al hacer cambios, sube el número en `app.js` (`APP_VERSION`) y en `index.html` (etiqueta `app-version` y los `?v=` de los archivos).
