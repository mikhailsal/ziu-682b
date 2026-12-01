# Шрифты интерфейса

| Файл                                | Назначение                                    | Размер       |
| ----------------------------------- | --------------------------------------------- | ------------ |
| `SofiaSansCondensed-SemiBold.woff2` | Заголовки, статическое начертание 600         | 28 828 байт  |
| `ZiuTextSans-Regular.woff2`         | Текст, подмножество IBM Plex Sans Regular     | 39 180 байт  |
| `ZiuInstrumentMono-Regular.woff2`   | Показания, подмножество IBM Plex Mono Regular | 26 764 байта |

Sofia Sans Condensed взят из Google Fonts на ревизии `3be84ecb1cb6f259e6766badc72d86fcb28f5232` и сведён к статическому начертанию 600. [Источник Sofia Sans Condensed](https://github.com/google/fonts/tree/3be84ecb1cb6f259e6766badc72d86fcb28f5232/ofl/sofiasanscondensed)

IBM Plex Sans и IBM Plex Mono взяты из репозитория IBM на ревизии `ba3013d72a8419a22c758cc51c44e04ac7ea565b`. Подмножества получили свои имена по SIL OFL 1.1, которая сохраняет имя Plex за правообладателем. [Источник IBM Plex](https://github.com/IBM/plex/tree/ba3013d72a8419a22c758cc51c44e04ac7ea565b)

Файлы преобразованы в WOFF2 с помощью FontTools. Проверены русская кириллица с Ё/ё, латиница, цифры и знаки ×, ‰, °, ±, ², ³. В моноширинном шрифте все цифры имеют одинаковую ширину. SHA-256 записаны в [перечне медиа](../../../docs/media.json), лицензии находятся в `OFL-SofiaSansCondensed.txt` и `OFL-IBM-Plex.txt`.
