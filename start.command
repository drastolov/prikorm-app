#!/bin/bash
cd "$(dirname "$0")" || exit 1
printf '\nТрекер прикорма — локальный просмотр\nОткройте http://localhost:4173 в браузере.\nДля остановки нажмите Ctrl+C.\n\n'
python3 -m http.server 4173 --bind 127.0.0.1
