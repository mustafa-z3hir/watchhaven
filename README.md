# WatchHaven — Anime & Community Web Platform

[![Live Demo](https://img.shields.io/badge/LIVE%20DEMO-OPEN%20NOW-00D9FF?style=for-the-badge&logo=githubpages&logoColor=white)](https://mustafa-z3hir.github.io/watchhaven/)


A modular **Vanilla JavaScript** and **Firebase** web platform featuring anime discovery, episode player, live broadcast rooms, real-time community chat, clip editor, notifications, team profiles, and an admin management panel.

## Features
- **Modular JS Architecture:** Clean separation under `js/core/` (Firebase, router, state) and `js/modules/` (auth, anime, player, live stream, chat, clips, notifications, admin).
- **Rich UI Pages:** Discovery (`kesfet.html`), Anime Detail (`anime-detay.html`), Watch (`izle.html`), Live (`canli-yayin.html`), Community (`topluluk.html`), Chat (`sohbet.html`), Clips (`klip.html`), and Admin (`admin/panel.html`).
- **Responsive Theme:** Custom dark theme (`watchhaven-theme.css`) and mobile layout (`mobile.css`).

## Quick Start
1. Add your Firebase project credentials in `js/core/firebase-config.js`.
2. Serve the project with any static web server (e.g., VS Code Live Server or `npx serve .`) and open `index.html`.

## Türkçe Özet
Modüler Vanilla JavaScript, CSS3 ve Firebase ile geliştirilmiş anime keşif, izleme, canlı yayın, sohbet, klip editörü ve yönetim paneli uygulaması.

## License
MIT

## Brand & Trademark Notice
The source code is licensed under MIT, however the **WatchHaven** name, brand identity, and logos are proprietary to **Mustafa Işık** and may not be used in forks or derivative deployments without written permission.
