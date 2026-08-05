# Персональні дані покупця доменів (Namecheap WHOIS contact)

При покупці домену (`namecheap.domains.create`) Namecheap вимагає повний WHOIS-контакт
для чотирьох ролей: **Registrant** (власник), **Tech**, **Admin**, **AuxBilling**.
Ми використовуємо одну й ту саму особу для всіх чотирьох ролей.

Дані більше не захардкожені в коді — вони беруться з env-змінних `NAMECHEAP_CONTACT_*`
(`pwa-domain-manager/src/core/namecheap.service.ts` → `buildContact()`).
Значення живуть у GitHub Secrets репозиторію `pwa-service/pwa-app-main` і на деплої
записуються у `.env` на сервері (`.github/workflows/deploy.yml`).

## Поля

| Env var / Secret | Поле Namecheap | Вимоги / формат | Поточне значення |
|---|---|---|---|
| `NAMECHEAP_CONTACT_FIRST_NAME` | `*FirstName` | Ім'я, латиницею | `m1ran` |
| `NAMECHEAP_CONTACT_LAST_NAME` | `*LastName` | Прізвище, латиницею | `bow` |
| `NAMECHEAP_CONTACT_ADDRESS1` | `*Address1` | Вулиця + будинок (зараз стоїть просто "Kiev" — варто замінити на реальну адресу) | `Kiev` |
| `NAMECHEAP_CONTACT_CITY` | `*City` | Місто | `Kyiv` |
| `NAMECHEAP_CONTACT_STATE_PROVINCE` | `*StateProvince` | Область/регіон | `Kyiv` |
| `NAMECHEAP_CONTACT_POSTAL_CODE` | `*PostalCode` | Поштовий індекс | `02000` |
| `NAMECHEAP_CONTACT_COUNTRY` | `*Country` | Код країни ISO 3166-1 alpha-2 (`UA`, `US`, …) | `UA` |
| `NAMECHEAP_CONTACT_PHONE` | `*Phone` | Строго формат `+КодКраїни.НомерБезПробілів`, напр. `+380.671234567` | `+380.738773747` |
| `NAMECHEAP_CONTACT_EMAIL` | `*EmailAddress` | Робочий email — на нього приходять WHOIS-верифікація ICANN та registrant-approval листи; невалідний email може призвести до suspend домену | `m1ran@beton.win` |

`*` = префікс ролі: `Registrant` / `Tech` / `Admin` / `AuxBilling` (усі чотири заповнюються одним контактом).

## Як оновити дані покупця

1. Оновити секрети: `gh secret set NAMECHEAP_CONTACT_<FIELD> -R pwa-service/pwa-app-main -b '<нове значення>'`
   (або в UI: Settings → Secrets and variables → Actions).
2. Задеплоїти (деплой перегенерує `.env` на сервері та перезапустить domain-manager).
3. Нові значення застосуються лише до **нових** покупок; контакти вже куплених доменів
   змінюються окремо через `namecheap.domains.setContacts` або в кабінеті Namecheap.

У коді залишені фолбеки зі старими значеннями на випадок відсутності env-змінних.
