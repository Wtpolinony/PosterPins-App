# Разработка и сборка PosterPins

В основе приложения React, TypeScript, Vite и Tailwind CSS. Десктопная оболочка использует Tauri, мобильная — Capacitor.

## Запуск

Используйте Node.js 22.12+ или совместимую новую LTS-версию с npm. Для чистого клона выполните в корне проекта

```sh
npm ci
npm run dev
```

Сайт для разработки доступен по адресу [127.0.0.1 на порту 5173](http://127.0.0.1:5173/). Для проверки PWA соберите и запустите готовую версию

```sh
npm run build
npm run preview -- --port 4173 --strictPort
```

Откройте [локальную сборку](http://127.0.0.1:4173/). При первой загрузке дождитесь установки сервис-воркера. Для установки на телефон раздавайте содержимое `dist/` из корня статического сайта по HTTPS. На iPhone откройте сайт в Safari и выберите «Поделиться» → «На экран Домой». Файл `dist/manifest.json` создаётся из `vite.config.ts`.

## Автономный HTML

После установки зависимостей выполните `node scripts/portable.mjs`. Файл `dist-native/PosterPins.html` содержит приложение, обложки, текстуры и шрифты. Его можно открыть в браузере без локального сервера.

## Данные и сеть

Данные досок и иллюстрации имеют отдельные ключи в одной транзакции IndexedDB. Зеркала используют общие неизменяемые обложки. Пустая база получает четыре постера, две булавки, нить, стикер и два фильма в вишлисте. Своё изображение можно выбрать с устройства или загрузить по прямой ссылке. Canvas ограничивает ширину 600 пикселями без увеличения небольших файлов, сохраняет WebP или JPEG с качеством 0,8. Пропорции исходника сохраняются, на лицевой стороне используется кадрирование 2:3.

Возможны сетевые обращения к Google Fonts из `index.html` и к источнику указанного пользователем URL. Кириллические шрифты также включены в офлайн-сборку. Если сервер блокирует загрузку через CORS или браузер запрещает HTTP на HTTPS-странице, выберите сохранённый файл. Заметки и коллекция не отправляются на сервер. Резервная копия содержит все записи и изображения в открытом виде.

## Установщик Windows

На Windows установите [зависимости Tauri](https://v2.tauri.app/start/prerequisites/) с инструментами сборки C++ MSVC, Windows SDK, WebView2 и стабильным Rust 1.94 или новее. Из корня после `npm ci` выполните

```powershell
npm run tauri -- build --bundles nsis
```

Конфигурация `src-tauri/tauri.conf.json` запустит сборку веб-части автоматически. Ищите установщик `*-setup.exe` в `src-tauri/target/release/bundle/nsis/`. Для разработки есть `npm run tauri -- dev`. Подробности приведены в [документации Windows Installer](https://v2.tauri.app/distribute/windows-installer/).

## Android APK

Установите [Android Studio и Android SDK](https://capacitorjs.com/docs/getting-started/environment-setup). Шаблон Capacitor 8 использует SDK 36 и Java 21. Настройте `ANDROID_HOME` или укажите путь к SDK в Android Studio. На Windows удобен путь без кириллицы, например `C:\dev\PosterPins`.

```sh
npm run android:sync
npx cap open android
```

Команда синхронизации собирает PWA, создаёт `android/` при первом запуске, устанавливает иконки и переносит ресурсы в нативный проект. Повторяйте её после изменений. Для отладочного APK из корня выполните одну из команд

```powershell
.\android\gradlew.bat -p android assembleDebug
```

```sh
./android/gradlew -p android assembleDebug
```

Путь к файлу — `android/app/build/outputs/apk/debug/app-debug.apk`. Для распространения используйте мастер подписанной сборки Android Studio. Ключ подписи храните вне Git. Подробнее о [Capacitor Android](https://capacitorjs.com/docs/android).

## Проверка

```sh
npm run build
npx playwright install chromium
npm test
```

Playwright запускает сервер предпросмотра на порту 4173. Освободите этот порт перед проверкой. Вместо отдельной установки Chromium можно задать переменную окружения `CHROME_CHANNEL=chrome`, если установлен Google Chrome. Тесты работают в изолированных профилях. Снимки появляются в `test-results/`.

[Обложки демоколлекции](artwork.md) · [На главную](../README.md)
