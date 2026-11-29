# Phase 7 EC2 배포 가이드 (직접 실행용)

이 문서는 [ADR-033](../adr/ADR-033-phase7-single-host-deployment.md)의 단일 EC2 배포를 사용자가 직접 따라 하는
순서다. 모든 AWS 리소스는 사용자가 만든다. 각 단계 끝의 **확인**이 통과하면 다음으로 넘어간다. 막히면 그 단계
번호와 출력(비밀값은 지우고)을 알려준다.

- 대상 구조: Internet → `https://<이름>.duckdns.org` → EC2(Ubuntu 24.04)의 Nginx(TLS) →
  `127.0.0.1:8080` Spring Boot 컨테이너 → 같은 서버의 PostgreSQL 컨테이너.
- 표기: `DOMAIN`은 DuckDNS 주소(예: `dormfix.duckdns.org`), `SHA`는 배포할 commit의 짧은 해시.
- 비밀값(DB 비밀번호, JWT 개인키)은 서버의 `/etc/dormfix`에서 만들고 그 밖으로 꺼내지 않는다. 채팅이나
  저장소에 붙여 넣지 않는다.

## 0. 비용 감 잡기 (서울 리전, 대략)

| 항목 | 대략 비용 | 비고 |
|---|---|---|
| EC2 `t3.small` | 시간당 약 $0.026, 24시간 켜 두면 월 약 $19 | 중지하면 이 요금은 멈춘다 |
| EBS 20 GiB gp3 | 월 약 $2 | 인스턴스를 중지해도 나온다 |
| Elastic IP(공인 IPv4) | 시간당 $0.005, 월 약 $3.6 | 인스턴스를 중지해도 나온다 |
| 데이터 전송 | 개인 실습 수준이면 거의 0 | |

가격은 바뀔 수 있으니 콘솔의 요금 표시를 기준으로 한다. 신규 계정의 무료 혜택 조건도 콘솔에서 확인한다.
실습하지 않는 동안은 인스턴스를 **중지**하고, 끝나면 16단계대로 **삭제**한다.

## 1. AWS 계정 안전장치

1. 루트 계정으로 로그인해 **MFA**를 켠다(IAM → 보안 자격 증명).
2. 일상 작업용 계정을 만든다. IAM Identity Center 사용자 또는 IAM 사용자 + MFA. 이후 작업은 이 계정으로 한다.
   루트 계정의 access key는 만들지 않는다.
3. **예산 알람**: Billing → Budgets → Create budget → 월 비용 예산 `$10`, 실제 비용 80%·100%에서 이메일 알림.
4. 콘솔 오른쪽 위 리전을 **아시아 태평양(서울) `ap-northeast-2`**로 맞춘다.

**확인:** Budgets 목록에 예산이 보이고, 알림 이메일 확인 메일을 받았다.

## 2. DuckDNS 주소 만들기

1. https://www.duckdns.org 에 GitHub 등으로 로그인한다.
2. 원하는 subdomain(예: `dormfix`)을 추가한다. 이미 쓰이면 다른 이름을 고른다.
3. IP는 5단계에서 Elastic IP로 바꾼다. 화면의 token은 비밀번호처럼 다루고 어디에도 붙여 넣지 않는다.

**확인:** 내 도메인 목록에 `DOMAIN`이 보인다.

## 3. EC2 인스턴스 만들기

EC2 → Launch instance:

| 항목 | 값 |
|---|---|
| Name | `dormfix-phase7` |
| AMI | Ubuntu Server 24.04 LTS (64-bit x86) |
| Instance type | `t3.small` (Spring Boot와 PostgreSQL을 같이 돌리려면 메모리 2 GiB가 필요) |
| Key pair | 새로 생성, 유형 ED25519, 형식 `.pem`, 이름 `dormfix-phase7` |
| Network | 기본 VPC, public subnet, Auto-assign public IP 사용 |
| Security group | 새로 생성 `dormfix-web`: SSH 22 **내 IP만**, HTTP 80 `0.0.0.0/0`, HTTPS 443 `0.0.0.0/0` |
| Storage | 20 GiB gp3, Encrypted 사용 |
| Advanced | Termination protection 사용, Metadata는 IMDSv2 required(기본값) |

키 파일은 Windows에서 내려받은 뒤 WSL로 옮겨 권한을 줄인다.

```bash
mkdir -p ~/.ssh && cp /mnt/c/Users/phili/Downloads/dormfix-phase7.pem ~/.ssh/ && chmod 600 ~/.ssh/dormfix-phase7.pem
```

**확인:** 인스턴스 상태 `Running`, 상태 검사 2/2 통과.

## 4. Elastic IP 연결

1. EC2 → Elastic IPs → Allocate → 할당한 주소를 `dormfix-phase7` 인스턴스에 Associate.
2. DuckDNS 화면에서 `DOMAIN`의 current ip를 이 Elastic IP로 바꾸고 update ip.

**확인 (WSL):**

```bash
getent hosts DOMAIN
```

출력의 IP가 Elastic IP와 같다(반영까지 몇 분 걸릴 수 있다).

## 5. SSH 접속과 서버 기본 설정

```bash
ssh -i ~/.ssh/dormfix-phase7.pem ubuntu@DOMAIN
```

서버에서:

```bash
sudo apt update && sudo apt -y upgrade
```

```bash
systemctl status unattended-upgrades --no-pager
```

메모리 여유를 위해 2 GiB swap을 만든다.

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile && echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

Docker Engine은 Docker 공식 apt 저장소로 설치한다(https://docs.docker.com/engine/install/ubuntu/ 의
"Install using the apt repository" 절차). 설치 뒤:

```bash
sudo docker run --rm hello-world
```

```bash
sudo apt -y install nginx certbot
```

**확인:** `hello-world`가 성공 메시지를 출력하고, `free -h`에 Swap 2.0Gi가 보이며, `nginx -v`가 버전을 출력한다.

## 6. 저장소 템플릿 받기

서버는 저장소의 `infra/`만 쓴다. 공개 저장소이므로 그대로 받는다.

```bash
sudo git clone --depth 1 https://github.com/philipn337-namphil/DORMFIX.git /opt/dormfix
```

배포할 commit과 맞추려면 `sudo git -C /opt/dormfix fetch --depth 1 origin SHA && sudo git -C /opt/dormfix checkout SHA`.

**확인:** `ls /opt/dormfix/infra/production`에 `compose.yml`, `compose.single-host.yml`, `db/`가 보인다.

## 7. 비밀값 파일 만들기 (서버에서만)

```bash
sudo install -d -m 700 /etc/dormfix
```

비밀번호 셋과 JWT 키를 서버에서 만든다. 키는 이 서버를 떠나지 않는다.

```bash
sudo -i
```

이후 7단계는 root shell에서 실행한다.

```bash
cd /etc/dormfix && umask 077
ADMIN_PW=$(openssl rand -hex 24); MIGRATOR_PW=$(openssl rand -hex 24); APP_PW=$(openssl rand -hex 24)
openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:2048 -out jwt.pem
PRIV=$(openssl pkcs8 -topk8 -nocrypt -in jwt.pem -outform DER | base64 -w0)
PUB=$(openssl pkey -in jwt.pem -pubout -outform DER | base64 -w0)
```

```bash
cat > db.env <<EOF
POSTGRES_DB=dormfix
POSTGRES_USER=dormfix_admin
POSTGRES_PASSWORD=$ADMIN_PW
EOF
cat > migrate.env <<EOF
FLYWAY_URL=jdbc:postgresql://db:5432/dormfix
FLYWAY_USER=dormfix_migrator
FLYWAY_PASSWORD=$MIGRATOR_PW
EOF
cat > app.env <<EOF
DB_URL=jdbc:postgresql://db:5432/dormfix
DB_USERNAME=dormfix_app
DB_PASSWORD=$APP_PW
DORMFIX_SECURITY_JWT_ISSUER=https://DOMAIN
DORMFIX_SECURITY_JWT_AUDIENCE=dormfix-api
DORMFIX_SECURITY_JWT_KEY_ID=phase7-1
DORMFIX_SECURITY_JWT_PUBLIC_KEY_BASE64=$PUB
DORMFIX_SECURITY_JWT_PRIVATE_KEY_BASE64=$PRIV
EOF
printf "\\set migrator_password '%s'\n\\set app_password '%s'\n" "$MIGRATOR_PW" "$APP_PW" > bootstrap-vars.psql
chmod 600 db.env migrate.env app.env bootstrap-vars.psql jwt.pem
```

`DOMAIN`은 실제 주소로 바꿔 쓴다. `bootstrap-vars.psql`은 8단계에서 한 번 쓰고 지운다.

```bash
cp /opt/dormfix/infra/production/release.env.example /etc/dormfix/release.env && chmod 644 /etc/dormfix/release.env
```

`release.env`의 `REPLACE_COMMIT_SHA`는 9단계에서 정한다.

**확인:** `ls -l /etc/dormfix`에서 `release.env`를 뺀 모든 파일이 `-rw-------`.

## 8. 이미지 옮기기 (WSL에서)

저장소 루트에서, 배포할 commit을 체크아웃한 상태로:

```bash
SHA=$(git rev-parse --short HEAD) && docker build -t dormfix-app:$SHA backend && docker build --target migrations -t dormfix-migrations:$SHA backend && echo $SHA
```

```bash
docker save dormfix-app:$SHA dormfix-migrations:$SHA | gzip | ssh -i ~/.ssh/dormfix-phase7.pem ubuntu@DOMAIN 'gunzip | sudo docker load'
```

서버의 `/etc/dormfix/release.env`에서 두 줄의 `REPLACE_COMMIT_SHA`를 출력된 `SHA`로 바꾼다.

**확인 (서버):** `sudo docker images | grep dormfix`에 두 image가 같은 tag로 보인다.

## 9. DB 기동, role 설정, migration, 앱 기동 (서버, root shell)

```bash
set -a; . /etc/dormfix/release.env; set +a
docker compose up -d --wait db
cat /etc/dormfix/bootstrap-vars.psql /opt/dormfix/infra/production/db/bootstrap-roles.sql | docker compose exec -T db psql -v ON_ERROR_STOP=1 -U dormfix_admin -d dormfix -q -f -
shred -u /etc/dormfix/bootstrap-vars.psql
```

role 설정은 최초 한 번만 한다. 이어서 ADR-032 순서대로:

```bash
docker compose --profile migrate run --rm migrate info
docker compose --profile migrate run --rm migrate validate
docker compose --profile migrate run --rm migrate migrate
docker compose up -d --wait app
curl -fsS http://127.0.0.1:8080/actuator/health/readiness
```

**확인:** `migrate`가 `now at version v14`를 출력하고, 마지막 `curl`이 `{"status":"UP"}`를 출력한다.

## 10. Nginx와 TLS 인증서 (서버, root shell)

```bash
D=DOMAIN
cp /opt/dormfix/infra/nginx/log-format.conf /etc/nginx/conf.d/00-dormfix-log.conf
sed "s/REPLACE_DOMAIN/$D/g" /opt/dormfix/infra/nginx/dormfix-bootstrap.conf.template > /etc/nginx/sites-available/dormfix
ln -sf /etc/nginx/sites-available/dormfix /etc/nginx/sites-enabled/dormfix && rm -f /etc/nginx/sites-enabled/default
mkdir -p /var/www/certbot && nginx -t && systemctl reload nginx
certbot certonly --webroot -w /var/www/certbot -d "$D" --agree-tos --no-eff-email -m <내 이메일>
sed "s/REPLACE_DOMAIN/$D/g" /opt/dormfix/infra/nginx/dormfix.conf.template > /etc/nginx/sites-available/dormfix
nginx -t && systemctl reload nginx
```

인증서 갱신 뒤 Nginx를 다시 읽게 한다.

```bash
printf '#!/bin/sh\nsystemctl reload nginx\n' > /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh && chmod 755 /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh && certbot renew --dry-run
```

**확인:** `certbot renew --dry-run`이 성공하고, WSL에서 아래 두 명령이 기대대로 나온다.

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://DOMAIN/api/v1/me
```

`401`이 나와야 한다(로그인 필요, 표준 에러 body).

```bash
curl -s -o /dev/null -w '%{http_code}\n' https://DOMAIN/actuator/health/readiness
```

`403`이 나와야 한다(health는 서버 내부에서만 열림).

## 11. 재부팅 자동 복구 (서버, root shell)

```bash
cp /opt/dormfix/infra/systemd/dormfix.service /etc/systemd/system/dormfix.service
systemctl daemon-reload && systemctl enable --now dormfix
reboot
```

1~2분 뒤 다시 접속해서:

```bash
systemctl status dormfix --no-pager
sudo bash -c 'set -a; . /etc/dormfix/release.env; set +a; docker compose ps'
```

**확인:** `dormfix` service가 `active (exited)`, `db`와 `app`이 healthy, 10단계의 HTTPS 확인이 다시 통과한다.

## 12. 일일 DB 백업

```bash
sudo crontab -e
```

다음 한 줄을 추가한다.

```text
15 3 * * * /opt/dormfix/infra/production/db/backup.sh
```

**확인:** `sudo /opt/dormfix/infra/production/db/backup.sh && sudo ls -l /var/backups/dormfix`에 `.dump` 파일이 생긴다.
이 백업은 같은 서버에 있으므로 인스턴스를 잃으면 함께 사라진다(ADR-033). 중요한 데이터는 Phase 8 전에 넣지 않는다.

## 13. 동작 확인 (WSL)

```bash
curl -s https://DOMAIN/api/v1/auth/signup -H 'Content-Type: application/json' -d '{"name":"Tester","email":"tester@example.com","password":"change-me-123"}'
```

`"roles":["RESIDENT"]`가 보이면 회원가입부터 DB 저장까지 전 구간이 동작한다. 로그는 서버에서:

```bash
sudo bash -c 'set -a; . /etc/dormfix/release.env; set +a; docker compose logs app --tail 50'
sudo journalctl -u dormfix --no-pager | tail
```

## 14. 새 버전 배포 (이후 반복)

1. WSL에서 8단계로 새 `SHA`의 두 image를 만들어 옮긴다.
2. 서버 `release.env`의 두 tag를 새 `SHA`로 바꾸고, 6단계 방법으로 `/opt/dormfix`도 같은 `SHA`로 맞춘다.
3. root shell에서 `set -a; . /etc/dormfix/release.env; set +a` 후 `migrate info` → `validate` → `migrate`를 실행하고
   전후 version을 적어 둔다.
4. `docker compose up -d --wait app` → readiness → 10단계 HTTPS 확인.

**되돌리기:** readiness나 HTTPS 확인이 실패하면 `release.env`의 앱 tag만 직전 `SHA`로 되돌리고
`docker compose up -d --wait app`. Migration은 되돌리지 않는다(expand/contract, ADR-032). 실패 원인은
`docker compose logs app`과 `migrate info` 출력으로 확인한다.

## 15. 쉬는 동안 비용 줄이기

EC2 콘솔에서 인스턴스를 **Stop**한다. 컴퓨팅 요금은 멈추지만 EBS와 Elastic IP 요금은 계속 나온다. 다시
**Start**하면 Elastic IP가 그대로라 주소와 인증서를 다시 설정할 필요가 없다. 부팅 뒤 11단계 확인을 한다.

## 16. 완전히 정리하기

순서대로: 필요하면 백업 파일을 내려받는다 → 인스턴스의 Termination protection 해제 → **Terminate** → Elastic IP
**Disassociate·Release** → 남은 EBS volume·snapshot 삭제 → security group `dormfix-web` 삭제 → key pair 삭제 →
DuckDNS에서 subdomain 삭제. 다음 날 Billing에서 요금이 더 쌓이지 않는지 확인한다.

## 진행 상황을 알려줄 때

각 단계의 **확인** 결과를 알려주면 다음 단계를 같이 본다. 비밀번호, JWT 키, DuckDNS token, `.pem` 파일 내용은
절대 붙여 넣지 않는다.
