#!/bin/bash
set -euo pipefail

MASTER_HOST="mysql-master"
MASTER_PORT="3306"
ROOT_PASSWORD="rootpass"
REPL_USER="repl"
REPL_PASSWORD="replPassword"
WAIT_TIMEOUT_SECONDS=300
MYSQL_OPTS=(--protocol=tcp --connect-timeout=5 -uroot -p"${ROOT_PASSWORD}")

wait_mysql() {
  local host="$1"
  local started_at
  started_at="$(date +%s)"
  echo "Waiting MySQL on ${host}..."

  until mysqladmin ping -h "${host}" "${MYSQL_OPTS[@]}" --silent >/dev/null 2>&1; do
    local now elapsed
    now="$(date +%s)"
    elapsed=$((now - started_at))
    if [ "${elapsed}" -ge "${WAIT_TIMEOUT_SECONDS}" ]; then
      echo "Timeout waiting for ${host} (${WAIT_TIMEOUT_SECONDS}s). Last diagnostics:"
      mysqladmin ping -h "${host}" "${MYSQL_OPTS[@]}" || true
      exit 1
    fi
    sleep 2
  done

  echo "${host} is reachable."
}

exec_sql() {
  local host="$1"
  local sql="$2"
  mysql -h "${host}" "${MYSQL_OPTS[@]}" -Nse "${sql}"
}

configure_slave() {
  local host="$1"

  echo "Configuring replication on ${host}..."
  exec_sql "${host}" "STOP REPLICA;"
  exec_sql "${host}" "RESET REPLICA ALL;"
  exec_sql "${host}" "CHANGE REPLICATION SOURCE TO SOURCE_HOST='${MASTER_HOST}', SOURCE_PORT=${MASTER_PORT}, SOURCE_USER='${REPL_USER}', SOURCE_PASSWORD='${REPL_PASSWORD}', SOURCE_AUTO_POSITION=1, GET_SOURCE_PUBLIC_KEY=1;"
  exec_sql "${host}" "START REPLICA;"
  echo "Replication configured on ${host}."
}

wait_mysql "${MASTER_HOST}"
wait_mysql "mysql-slave1"
wait_mysql "mysql-slave2"

MASTER_GTID="$(exec_sql "${MASTER_HOST}" "SELECT @@GLOBAL.gtid_mode;")"
SLAVE1_GTID="$(exec_sql "mysql-slave1" "SELECT @@GLOBAL.gtid_mode;")"
SLAVE2_GTID="$(exec_sql "mysql-slave2" "SELECT @@GLOBAL.gtid_mode;")"

[ "${MASTER_GTID}" = "ON" ] || { echo "GTID_MODE is not ON on master"; exit 1; }
[ "${SLAVE1_GTID}" = "ON" ] || { echo "GTID_MODE is not ON on slave1"; exit 1; }
[ "${SLAVE2_GTID}" = "ON" ] || { echo "GTID_MODE is not ON on slave2"; exit 1; }

configure_slave "mysql-slave1"
configure_slave "mysql-slave2"

echo "Replication setup completed."
