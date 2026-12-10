# Keep the upstream initialization behaviour for the team's existing data volume and MYSQL_* variables.
FROM mysql:8.4 AS upstream
FROM ubuntu:24.04 AS binaries
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl xz-utils && rm -rf /var/lib/apt/lists/*
WORKDIR /tmp/mysql-download
COPY SHA256SUMS ./
RUN set -eu; \
    case "$(dpkg --print-architecture)" in amd64) archive=mysql-8.4.13-linux-glibc2.28-x86_64-minimal.tar.xz ;; arm64) archive=mysql-8.4.13-linux-glibc2.28-aarch64.tar.xz ;; *) exit 1 ;; esac; \
    (curl -fsSL --retry 3 "https://cdn.mysql.com/Downloads/MySQL-8.4/$archive" -o "$archive" || curl -fsSL --retry 3 "https://cdn.mysql.com/archives/mysql-8.4/$archive" -o "$archive"); \
    sha256sum --ignore-missing -c SHA256SUMS; \
    mkdir -p /opt/mysql; tar -xJf "$archive" --strip-components=1 -C /opt/mysql; \
    rm -rf /opt/mysql/mysql-test /opt/mysql/man /opt/mysql/docs "$archive"

FROM ubuntu:24.04
ENV PATH="/opt/mysql/bin:${PATH}" MYSQL_ROOT_HOST=localhost TZ=Etc/UTC
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    gosu tzdata libaio1t64 libnuma1 libncurses6 libtinfo6 libssl3t64 libtirpc3t64 libstdc++6 \
    && rm -rf /var/lib/apt/lists/* \
    && aio="$(find /usr/lib -name libaio.so.1t64 -print -quit)" && test -n "$aio" && ln -sf "$(basename "$aio")" "$(dirname "$aio")/libaio.so.1" \
    && groupadd --system mysql && useradd --system --gid mysql --home-dir /var/lib/mysql mysql \
    && install -d -o mysql -g mysql /run/mysqld /var/lib/mysql /var/lib/mysql-files /docker-entrypoint-initdb.d
COPY --from=binaries /opt/mysql/ /opt/mysql/
COPY --from=upstream /usr/local/bin/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
COPY my.cnf /etc/my.cnf
COPY schema.sql /docker-entrypoint-initdb.d/01-schema.sql
COPY seed.sql /docker-entrypoint-initdb.d/02-seed.sql
RUN mysqld --version && mysql --version && mysqladmin --version
EXPOSE 3306
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["mysqld"]
