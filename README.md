# Лабораторная работа 6 — репликация MySQL (вариант 1)

**Вариант:** таблица `articles (id, title, price)`, **2 slave**, порты slave **3307** и **3308** (master — **3306**).  
Стек: **Docker Compose**, **HTTP API** (Node.js + Express) + **MySQL 8** с **GTID** (`gtid_mode=ON`, `enforce_gtid_consistency=ON`), `mysql_native_password`, как в методичке.

## Состав

| Роль   | Контейнер     | Порт на хосте |
|--------|---------------|---------------|
| master | `mysql-master` | 3306        |
| slave1 | `mysql-slave1` | 3307        |
| slave2 | `mysql-slave2` | 3308        |
| API    | `lab6-api`     | 3000        |

Инициализация БД и пользователей выполняется **только на master** (`mysql/init/01-init.sql`). База `lab6`, таблица `articles` и учётные записи на slave появляются **через репликацию** (без дублирования init на slave).

## Запуск

Первый раз или после смены конфигурации — с удалением томов:

```bash
docker compose down -v
docker compose up -d --build
```

Дождитесь строки в логах `mysql-replication-setup`: `Replication setup completed.`

Если Docker пишет `configure-replication.sh: Is a directory` — на Windows при отсутствии файла Docker мог создать **папку** с именем `configure-replication.sh`. Удалите её и положите настоящий скрипт из репозитория (`mysql/scripts/configure-replication.sh` должен быть **файлом**).

## API (без оформления, JSON)

| Метод | Путь | Назначение |
|-------|------|------------|
| GET | `/health` | Проверка связи с master |
| POST | `/articles` | Вставка в **master** (`title`, `price`) |
| GET | `/articles` | Чтение со **slave** (по очереди 3307 / 3308) |
| GET | `/replication-status` | Краткий статус репликации с обоих slave |

Примеры:

```bash
curl http://localhost:3000/health
curl -X POST http://localhost:3000/articles -H "Content-Type: application/json" -d "{\"title\":\"Phone\",\"price\":199.99}"
curl http://localhost:3000/articles
curl http://localhost:3000/replication-status
```

Учётные данные приложения: пользователь `app_user` (задаётся в `docker-compose` и создаётся на master при init).

## Проверка репликации (как в методичке, адаптация под Docker)

Подключайтесь по **TCP** внутри контейнера (`-h 127.0.0.1 -P 3306`), чтобы не использовать socket по умолчанию.

**На master** — статус мастера и список реплик:

```bash
docker exec -it mysql-master mysql -h127.0.0.1 -P3306 -uroot -prootpass -e "SHOW MASTER STATUS\G"
docker exec -it mysql-master mysql -h127.0.0.1 -P3306 -uroot -prootpass -e "SHOW REPLICA HOSTS\G"
```

В MySQL 8 вместо устаревших `SHOW SLAVE HOSTS` / `SHOW SLAVE STATUS` используются `SHOW REPLICA HOSTS` и `SHOW REPLICA STATUS`.

**На каждом slave:**

```bash
docker exec -it mysql-slave1 mysql -h127.0.0.1 -P3306 -uroot -prootpass -e "SHOW REPLICA STATUS\G"
docker exec -it mysql-slave2 mysql -h127.0.0.1 -P3306 -uroot -prootpass -e "SHOW REPLICA STATUS\G"
```

Ожидается: `Replica_IO_Running: Yes`, `Replica_SQL_Running: Yes`, `Auto_Position: 1` (аналог `MASTER_AUTO_POSITION=1` из методички).

## Остановка

```bash
docker compose down
```

Полное удаление данных:

```bash
docker compose down -v
```

## Соответствие методичке

- Уникальные `server-id` для master и slave.
- `gtid_mode=ON`, `enforce_gtid_consistency=ON`, бинарный лог на master.
- Пользователь репликации `repl` / `replPassword` с `REPLICATION SLAVE` (создаётся в init на master).
- Настройка slave в скрипте: `CHANGE REPLICATION SOURCE TO ... SOURCE_AUTO_POSITION=1` (эквивалент `CHANGE MASTER TO ... MASTER_AUTO_POSITION=1` в MySQL 8).
- `mysqlx=0` в аргументах `mysqld` в контейнерах (аналог отключения X Protocol в `my.cnf`).
