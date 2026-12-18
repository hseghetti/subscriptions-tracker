# Google Play listing

Copy/paste into Play Console → *Grow → Store presence → Main store listing*.
Limits: title 30, short description 80, full description 4000.

Assets: `store/graphics/icon-512.png`, `store/graphics/feature-graphic-{en,es}.png`,
`store/screenshots/{en,es}/*.png` (1080×2097, light theme).

---

## English (default)

**Title** — `Subscriptions Tracker`

**Short description**
```
Find forgotten subscriptions and get reminded before every charge.
```

**Full description**
```
Small subscriptions add up to a lot of money — and most of us forget half of them.

Subscriptions Tracker shows what you REALLY pay every year, reminds you before each charge, and nudges you to cancel what you no longer use.

STOP THE SLOW LEAK
• See your total per year, per month and per day at a glance
• Reminders before every renewal (1, 3 or 7 days ahead — you choose)
• Free-trial alerts: we warn you the day before a trial starts charging
• “Still using it?” review: go through old subscriptions one by one and cancel the ones you forgot
• Savings counter: see how much you stopped paying by cancelling

KNOW WHERE YOUR MONEY GOES
• Month-by-month forecast of the next 12 months
• Spending by category and your most expensive subscriptions
• Weekly, monthly, quarterly, every-6-months and yearly billing

PRIVATE BY DESIGN
• No account, no ads, no tracking
• Everything is stored on your phone only
• Export to CSV or back up and restore as a file

Quick-add popular services, pick your currency, and use it in light or dark mode.

Available in English and Spanish.
```

---

## Español (es-419 / es-ES)

**Título** — `Subscriptions Tracker`

**Descripción breve**
```
Encuentra suscripciones olvidadas y recibe avisos antes de cada cobro.
```

**Descripción completa**
```
Las suscripciones pequeñas suman mucho dinero, y casi todos olvidamos la mitad.

Subscriptions Tracker te muestra lo que REALMENTE pagas al año, te avisa antes de cada cobro y te ayuda a cancelar lo que ya no usas.

FRENA EL GOTEO
• Ve tu total al año, al mes y al día de un vistazo
• Avisos antes de cada renovación (1, 3 o 7 días antes, tú eliges)
• Alertas de pruebas gratis: te avisamos el día antes de que empiecen a cobrar
• Revisión «¿la sigues usando?»: repasa tus suscripciones antiguas una a una y cancela las que olvidaste
• Contador de ahorro: mira cuánto dejaste de pagar al cancelar

SABE A DÓNDE VA TU DINERO
• Previsión mes a mes de los próximos 12 meses
• Gasto por categoría y tus suscripciones más caras
• Cobros semanales, mensuales, trimestrales, cada 6 meses y anuales

PRIVADA POR DISEÑO
• Sin cuenta, sin anuncios, sin rastreo
• Todo se guarda solo en tu teléfono
• Exporta a CSV o haz una copia de seguridad y restáurala desde un archivo

Añade rápido los servicios populares, elige tu moneda y úsala en modo claro u oscuro.

Disponible en español e inglés.
```

---

## Play Console answers

| Section | Answer |
| --- | --- |
| Category | Finance (or Productivity) |
| Contains ads | **No** (AdMob was removed in 2.0) |
| Data safety | Collects **no** data, shares **no** data. Data is stored on device only and never transmitted. |
| Permissions to justify | `POST_NOTIFICATIONS` (renewal reminders), `RECEIVE_BOOT_COMPLETED` (re-arm reminders after reboot), `VIBRATE` (haptics), `INTERNET` (opens the provider's cancel page in the browser). |
| Target audience | 18+ (personal finance) |
| Privacy policy | Host `PRIVACY.md` publicly (e.g. GitHub Pages) and paste the URL |
| Financial features declaration | “My app doesn't provide any financial features” — it tracks, it doesn't move money |

## Release notes (what's new)

**en-US**
```
Completely redesigned. New: reminders before every charge, free-trial alerts, a "still using it?" review, 12-month forecast, insights, CSV export and backups, dark mode. Your existing subscriptions are migrated automatically — please set their exact renewal dates.
```

**es-419**
```
Totalmente rediseñada. Nuevo: avisos antes de cada cobro, alertas de pruebas gratis, revisión «¿la sigues usando?», previsión a 12 meses, análisis, exportar a CSV y copias de seguridad, modo oscuro. Tus suscripciones actuales se migran solas: indica la fecha exacta de cada renovación.
```
