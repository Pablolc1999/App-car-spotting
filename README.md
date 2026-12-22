# Spotbook

App personal de carspotting: registra los coches que ves con fotos, CV, fecha, lugar y un nivel de exclusividad. Es una web estática (GitHub Pages) que se instala en el móvil como app (PWA). Usa Supabase para el inicio de sesión, los datos y las fotos.

- Cada usuario tiene su garaje privado. Las políticas RLS impiden ver los coches o las fotos de otro.
- Cualquiera puede crearse una cuenta desde la propia app (*Crear cuenta*), y hay recuperación de contraseña por email.
- Prueba la interfaz sin Supabase añadiendo `?demo` a la dirección.

## Puesta en marcha

### 1. Supabase
1. Crea un proyecto en [supabase.com](https://supabase.com) (el plan gratuito basta).
2. **SQL Editor → New query**: pega el contenido de [`supabase/schema.sql`](supabase/schema.sql) y pulsa **Run**. Crea la tabla `cars`, el bucket privado `photos` y todas las políticas de seguridad.
3. **Authentication → Sign In / Providers**: deja activados **Allow new users to sign up** y el proveedor **Email**.
4. **Authentication → URL Configuration**: pon en **Site URL** la dirección de la app (`https://<tu-usuario>.github.io/<repositorio>/`) y añádela también en **Redirect URLs**. Sin esto, los enlaces de confirmación y de recuperación de contraseña llevan a `localhost`.
5. **Emails de confirmación**: el servidor de correo que trae Supabase por defecto tiene un límite muy bajo de envíos y, según su documentación, solo entrega a direcciones del equipo del proyecto. Tienes dos opciones:
   - Configurar un SMTP propio en **Authentication → Emails → SMTP Settings** (por ejemplo, Resend o Brevo, que tienen plan gratuito).
   - O desactivar **Confirm email** en **Authentication → Sign In / Providers → Email**: las cuentas quedan activas al momento, pero no se verifica que el email sea real, y la recuperación de contraseña seguirá dependiendo del correo.
6. **Project Settings → API** (o **API Keys**): copia la **Project URL** y la clave **anon / publishable**.

> Nunca uses ni publiques la clave `service_role` / `secret`.

### 2. Configuración
Edita [`js/config.js`](js/config.js) y pon tu URL y tu clave `anon`/`publishable`. Es seguro que estén en un repositorio público: el acceso lo controlan las políticas RLS.

### 3. GitHub Pages
**Settings → Pages → Build and deployment**: Source `Deploy from a branch`, rama `main`, carpeta `/ (root)`. En uno o dos minutos la app estará en `https://<tu-usuario>.github.io/<repositorio>/`.

### 4. Instalar en el móvil
- **iPhone (Safari)**: Compartir → *Añadir a pantalla de inicio*.
- **Android (Chrome)**: menú ⋮ → *Instalar app* o *Añadir a pantalla de inicio*.

## Amigos
Cada usuario elige un nombre de usuario en el menú de cuenta (**Elegir nombre de usuario**; se puede cambiar cuando quiera) y añade a otros escribiendo el suyo exacto. Cuando el otro acepta la solicitud, los dos pueden ver el garaje y las fotos del otro, sin poder editarlos ni borrarlos. Los amigos **no reciben las coordenadas GPS** (solo lo escrito en *Lugar*), y las fotos se suben siempre redibujadas, sin los datos EXIF del archivo original. Nadie puede ver la lista de usuarios: para encontrar a alguien hay que saber su nombre.

Si tu proyecto de Supabase es anterior a esta función, vuelve a ejecutar [`supabase/schema.sql`](supabase/schema.sql) entero en el **SQL Editor**: añade las tablas `profiles` y `friendships` y las políticas nuevas sin tocar tus datos.

## Actualizar la app
Cuando cambies archivos, sube `VERSION` en `sw.js` (`v1` → `v2`) para que los móviles descarguen la nueva versión.

## Exclusividad
`puntuación = 115 − 16 · log10(unidades fabricadas)`, limitada a 1-100, con +8 por edición especial y +6 por clásico de más de 25 años.

| Nivel | Puntos | Unidades aprox. |
|---|---|---|
| Unicornio | 85+ | ≤ 80 |
| Legendario | 70-84 | 80 - 700 |
| Épico | 55-69 | 700 - 6.000 |
| Raro | 40-54 | 6.000 - 52.000 |
| Poco común | 25-39 | 52.000 - 450.000 |
| Común | < 25 | más |

Las unidades del catálogo (`js/catalog.js`) son exactas en series limitadas y estimaciones en modelos de producción actual.

## Estructura
```
index.html              interfaz
css/app.css             estilos
js/app.js               lógica de la app
js/api.js               acceso a Supabase (y modo demo)
js/catalog.js           catálogo de modelos y cálculo de exclusividad
js/exif.js              lectura de fecha/GPS de las fotos y compresión
js/config.js            URL y clave pública de Supabase
sw.js                   service worker (instalación y uso sin conexión)
manifest.webmanifest    datos de la app instalable
supabase/schema.sql     tabla, bucket y políticas de seguridad
vendor/                 supabase-js 2.119.2 (licencia MIT)
```

## Límites del plan gratuito de Supabase
Consulta la página de precios de Supabase para ver las cifras actuales. Lo más relevante:
- Hay límite de almacenamiento de archivos y de transferencia mensual. Las fotos se reducen a 2000 px en JPEG antes de subirlas.
- Los proyectos gratuitos se pausan tras un periodo sin actividad. Se reactivan desde el panel.
