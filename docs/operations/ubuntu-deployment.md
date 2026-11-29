# Ubuntu deployment runbook (future execution only)

Foundation에서는 실제 server/resource를 만들지 않았다. 명시적 deployment authorization과 architecture/security acceptance 후에만 수행한다. 이 문서는 deploy script가 아닌 checklist다.

SSH 후 `/opt/dormfix`에 검토된 release를 두고 `/etc/dormfix/app.env` mode 0600과 RDS CA를 준비한다. DB는 verify-full TLS를 사용하고 runtime user는 필요한 DML만 가진다. DDL identity는 분리한다. Flyway validate/migrate는 release migration과 전용 role로 한 번 수행하고 결과 schema version을 기록한다. Production app profile은 automatic migration을 끈다.

Migration은 [ADR-032](../adr/ADR-032-production-migration-execution.md) 절차를 따른다. 최초 한 번 DB 관리자 계정으로 `infra/production/db/bootstrap-roles.sql`을 실행해 `dormfix_migrator`와 `dormfix_app`, `btree_gist` extension을 만든다(비밀번호는 psql 변수로 전달). `/etc/dormfix/migrate.env`(mode 0600, `infra/production/migrate.env.example` 참고)를 둔 뒤 release마다 같은 commit의 두 image를 `DORMFIX_IMAGE`, `DORMFIX_MIGRATIONS_IMAGE`로 지정하고 `docker compose --profile migrate run --rm migrate info`, `validate`, `migrate`를 차례로 실행해 전후 schema version을 기록한다. `clean`, `baseline`, `repair`는 release 절차에서 쓰지 않는다.

Production Compose를 실제 env file과 함께 `config --quiet`로 검증하고 systemd Docker service를 enable한다. Nginx TLS/forwarding, liveness/readiness, HTTPS smoke, log rotation, restart/reboot recovery를 확인한다. DNS, region, ARN, credential, cloud resource는 이 template에 포함하지 않는다.

Phase 7 단일 EC2 배포(PostgreSQL 컨테이너, DuckDNS, Let's Encrypt)의 실제 실행 순서는 [Phase 7 EC2 가이드](phase7-ec2-guide.md)를 따른다([ADR-033](../adr/ADR-033-phase7-single-host-deployment.md)).
