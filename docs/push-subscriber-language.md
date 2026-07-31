# Мова push-підписника: як визначається і як оновлюється

Документація для фронтенда (PWA-шаблон / сервіс-воркер).

## TL;DR

1. **При підписці** шліть `navigator.language` у полі `lang` на
   `POST /api/push/subscribe/:pwaAppId`.
2. **При кожному відкритті PWA** повторюйте той самий POST (це дешевий
   ідемпотентний upsert) **або**, якщо змінилась тільки мова, шліть
   `PATCH /api/push/locale`.
3. Бекенд сам вибирає переклад пуша під актуальний `lang` підписника в момент
   відправки — на клієнті нічого локалізувати не треба.

---

## 1. Звідки береться мова спочатку

Джерело правди — **мова девайса**: `navigator.language` (наприклад `"pt-BR"`,
`"uk"`, `"en-US"`).

### Реєстрація підписки

```
POST /api/push/subscribe/:pwaAppId
Content-Type: application/json
```

```json
{
  "endpoint": "<PushSubscription.endpoint>",
  "p256dh": "<keys.p256dh>",
  "authKey": "<keys.auth>",
  "lang": "pt-BR",                        // navigator.language — ОБОВ'ЯЗКОВО шліть
  "timezone": "America/Sao_Paulo",        // Intl.DateTimeFormat().resolvedOptions().timeZone
  "sessionId": "<visitor session id>"     // якщо є — зв'язка з трекінг-сесією
}
```

Приклад на клієнті:

```js
const sub = await registration.pushManager.getSubscription()
  ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });

await fetch(`/api/push/subscribe/${pwaAppId}`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    endpoint: sub.endpoint,
    p256dh: btoa(String.fromCharCode(...new Uint8Array(sub.getKey("p256dh")))),
    authKey: btoa(String.fromCharCode(...new Uint8Array(sub.getKey("auth")))),
    lang: navigator.language,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    sessionId,
  }),
});
```

**Фолбек.** Якщо `lang` не прислати, gateway візьме перше значення з заголовка
`Accept-Language` того самого запиту. Це запасний механізм — не покладайтесь на
нього, шліть `navigator.language` явно.

Мова зберігається в підписнику «як є» (`pt-BR` — з регіоном). Нормалізація до
первинного субтега відбувається на бекенді в момент вибору перекладу.

## 2. Як мова використовується при відправці

У кожного пуш-правила/тригера є гілки (варіанти), а в кожній гілці — набір
перекладів (`language` = первинний субтег: `en`, `pt`, `es`…). У момент
відправки бекенд:

1. бере актуальний `lang` підписника з БД;
2. відрізає регіон (`pt-BR` → `pt`) і шукає точний збіг серед перекладів;
3. якщо збігу немає — бере переклад з `isDefault: true`;
4. якщо і його немає — перший у списку.

Тобто зміна перекладів у сценарії або зміна мови підписника впливає на
**наступний** пуш автоматично. Пуш, що вже стоїть у черзі доставки, — ні.

## 3. Як оновити мову потім

Підписка живе довго, а юзер може змінити мову девайса. Є два способи тримати
`lang` актуальним:

### Спосіб A — повторний subscribe при кожному відкритті (рекомендовано)

Просто виконуйте той самий `POST /api/push/subscribe/:pwaAppId` при кожному
старті PWA. Це **не** створює нову підписку: запис апсертиться по `endpoint`, і
оновлюються `lang`, `timezone`, `geo`, `lastSeenAt`. Бонус: разом з мовою
оновлюється і таймзона — вона критична для розкладних пушів (правила матчаться
по локальному часу підписника).

`pushManager.getSubscription()` повертає існуючу підписку без жодних запитів
дозволу — тобто цей виклик безпечний і невидимий для юзера.

### Спосіб B — точковий апдейт мови

Якщо ре-subscribe незручний, є легший ендпоінт:

```
PATCH /api/push/locale
Content-Type: application/json
```

```json
{
  "endpoint": "<PushSubscription.endpoint>",
  "lang": "uk"
}
```

- `endpoint` — ідентифікатор підписки (той самий, що при реєстрації); у
  будь-який момент його можна дістати через
  `(await registration.pushManager.getSubscription())?.endpoint`.
- `lang` — новий `navigator.language`; якщо не прислати, gateway візьме
  `Accept-Language`.
- Відповідь: `{ "success": true }` якщо підписник знайдений і оновлений
  (`false` — якщо під цим `endpoint` підписника немає, наприклад підписка ще
  не реєструвалась на бекенді).

Викликайте його при старті активної сесії, коли помітили, що
`navigator.language` відрізняється від того, що слали минулого разу
(кешуйте останнє відправлене значення в `localStorage`).

## 4. Що НЕ треба робити на клієнті

- **Не** вибирайте мову пуша на клієнті — сервіс-воркер показує `title`/`body`
  такими, якими вони прийшли в payload; вони вже локалізовані бекендом.
- **Не** пересоздавайте підписку (`unsubscribe()` + `subscribe()`) заради зміни
  мови — це змінює `endpoint` і обнуляє історію/стан підписника. Для мови є
  апсерт і `/api/push/locale`.

## 5. Довідка: пов'язані поля підписника

| Поле       | Звідки                              | Коли оновлюється                          |
|------------|-------------------------------------|-------------------------------------------|
| `lang`     | `navigator.language` (або `Accept-Language`) | кожен subscribe-POST, `/api/push/locale` |
| `timezone` | `Intl.DateTimeFormat().resolvedOptions().timeZone` | кожен subscribe-POST            |
| `geo`      | явно передане `geo` або GeoIP по IP запиту | кожен subscribe-POST                 |
| `sessionId`| сесія візитора (роутер)             | при створенні підписника                  |
