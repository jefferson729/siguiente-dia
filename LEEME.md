# Asistente Next Day: app Android independiente

App de agenda nocturna, recordatorios y gastos diarios. Funciona **sin internet**: todo se guarda en el teléfono y las alarmas las programa el propio Android, así que suenan aunque la app esté cerrada o el teléfono se haya reiniciado.

## Qué hace
- **Cierre del día** a la hora que elijas (21:00 por defecto). Llega una notificación todas las noches; al tocarla, la app te pregunta cuánto gastaste hoy y qué vas a hacer mañana, y arma tu agenda.
- **Agenda automática**: lo que no tiene hora se acomoda en los huecos libres de tu jornada.
- **Recordatorios con anticipación**: minutos, horas, días o semanas antes, varios por actividad. Por ejemplo: «el 15 de enero a las 10 entregar informe, avísame 2 días antes».
- **Modo llamada** para lo importante: tono de timbre propio que insiste 3 veces, un minuto aparte. Los botones «Listo» y «Posponer 10 min» aparecen en la misma notificación.
- **Dictado por voz** con el reconocimiento de voz del teléfono, y **lectura en voz alta** de los avisos.
- **Gastos**: se clasifican solos, con totales del día y del mes, envío por WhatsApp y exportación para Excel (.csv).
- **Respaldo**: desde Ajustes puedes crear un respaldo en un archivo y restaurarlo.

## Cómo obtener el APK

### Opción 1: Android Studio (en tu computadora)
1. Instala Android Studio (gratis): https://developer.android.com/studio
2. Abre Android Studio, elige **Open** y selecciona la carpeta **`android`** de este proyecto.
3. Espera a que termine el «Gradle sync». La primera vez descarga componentes y tarda varios minutos.
4. En el menú, elige **Build › Build App Bundle(s) / APK(s) › Build APK(s)**.
5. Cuando termine, toca **locate**. El archivo es `android/app/build/outputs/apk/debug/app-debug.apk`.
6. Pasa ese archivo al teléfono (por WhatsApp, cable o Drive), ábrelo y acepta «Instalar apps de fuentes desconocidas».

### Opción 2: GitHub, sin instalar nada
1. Crea un repositorio en github.com y sube todo el contenido de esta carpeta, incluida `.github`.
2. Entra en la pestaña **Actions**. La compilación «Compilar APK de Asistente Next Day» se ejecuta sola y tarda unos 5 minutos.
3. Abre la ejecución terminada y descarga **SiguienteDia-APK**. Adentro está el `app-debug.apk`.

## Primera vez en el teléfono
- Acepta **Notificaciones** y **Alarmas y recordatorios** (alarmas exactas). La app te los pide al abrirla.
- En Ajustes del teléfono › Batería › Asistente Next Day, elige **Sin restricciones**. En Xiaomi, Huawei y Samsung es importante para que el aviso no se retrase.
- Para dictar sin internet, en la app de Google › Ajustes › Voz › Reconocimiento de voz sin conexión, descarga **Español**.
- Prueba en Ajustes › **Probar alarma en 1 minuto**, cierra la app y espera.

## Si quieres cambiar algo
El código de la app está en `src/`. Después de editarlo, ejecuta `npm install` y luego `npm run sync`, y vuelve a compilar.
