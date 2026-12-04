# Infrastructure scope

`infra/`는 local/production Docker Compose, Nginx, systemd template과 운영 문서를 담는다. 실제 AWS resource나 production deployment를 수행하지 않는다. Secret은 template에만 둔다. 운영 값은 SSM Parameter Store `/dormfix/prod/<group>`에 있고, 기동 직전에 `infra/production/ssm/fetch-env.sh`가 `/run/dormfix/<group>.env`(tmpfs)로 받는다(ADR-035).

변경 시 Compose 문법과 image build를 검증하고, production template은 명시적 operator authorization 없이는 실행하지 않는다. Nginx는 TLS termination/reverse proxy, systemd는 Docker restart/reboot recovery를 설명하는 template이다.
