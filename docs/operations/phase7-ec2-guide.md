# Phase 7 EC2 배포 가이드 (직접 실행용)

이 문서는 [ADR-033](../adr/ADR-033-phase7-single-host-deployment.md)의 단일 EC2 배포를 사용자가 직접 따라 하는
순서다. 모든 AWS 리소스는 사용자가 만든다. 각 단계 끝의 **확인**이 통과하면 다음으로 넘어간다. 막히면 그 단계
번호와 출력(비밀값은 지우고)을 알려준다.

- 대상 구조: Internet → `https://<이름>.duckdns.org` → EC2(Ubuntu LTS)의 Nginx(TLS) →
  `127.0.0.1:8080` Spring Boot 컨테이너 → 같은 서버의 PostgreSQL 컨테이너.
- 표기: `DOMAIN`은 DuckDNS 주소(예: `dormfix.duckdns.org`), `SHA`는 배포할 commit의 짧은 해시.
- 비밀값(DB 비밀번호, JWT 개인키)은 서버의 `/etc/dormfix`에서 만들고 그 밖으로 꺼내지 않는다. 채팅이나
  저장소에 붙여 넣지 않는다.
- 터미널이 두 개다. **WSL**은 노트북의 `phili@...` 프롬프트, **서버**는 SSH로 접속한 `ubuntu@ip-172-31-...`
  프롬프트다. 단계마다 어느 쪽에서 실행하는지 확인한다.
- 2026-12-02 이 가이드대로 실제 배포를 끝냈다(Ubuntu 26.04 LTS, 아래 "실제 배포에서 겪은 것" 참고).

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
| AMI | Ubuntu Server LTS (64-bit x86). 24.04와 26.04 모두 된다. 실제 배포는 26.04에서 했다 |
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

키 파일은 저장소 폴더 안에 두지 않는다(`.gitignore`가 `*.pem`을 막지만 실수와 노출 위험이 남는다). `chmod 600`이
아니면 SSH가 "unprotected private key"로 접속을 거부한다. 기본 VPC가 목록에 없으면 VPC 콘솔 → Your VPCs →
**Actions → Create default VPC**로 만든다(무료, 서브넷·인터넷 게이트웨이·라우팅 포함). User data(init script)는
비워 둔다. 이 단계는 손으로 설치하는 것이 목적이고, User data는 콘솔에서 보이므로 비밀값을 넣으면 안 된다.

**확인:** 인스턴스 상태 `Running`, 상태 검사 2/2 통과.

## 4. Elastic IP 연결

1. EC2 → Elastic IPs → Allocate → 할당한 주소를 `dormfix-phase7` 인스턴스에 Associate.
2. DuckDNS 화면에서 `DOMAIN`의 current ip를 이 Elastic IP로 바꾸고 update ip.

**확인 (WSL):**

```bash
getent hosts DOMAIN
```

출력의 IP가 Elastic IP와 같다. DuckDNS TTL은 60초라 보통 1~2분이면 반영된다. 여전히 집 IP가 나오면 DuckDNS
화면에서 IP를 입력한 뒤 **update ip**를 눌렀는지 확인한다. 서버 안에서 보이는 `172.31.x.x`는 VPC 사설 IP이고,
Elastic IP는 인터넷 게이트웨이가 1:1로 바꿔 주므로 서버 설정에는 나타나지 않는다.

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

swap 명령은 한 번만 실행한다. 다시 실행하면 `fallocate failed: Text file busy`가 나오지만 이미 만들어진 것이다
(`swapon --show`와 `grep -c swapfile /etc/fstab`이 `1`이면 정상).

**확인:** `hello-world`가 성공 메시지를 출력하고, `free -h`에 Swap 2.0Gi가 보이며, `nginx -v`가 버전을 출력한다.

## 6. 저장소 템플릿 받기

서버는 저장소의 `infra/`만 쓴다. 저장소가 public이면 아래 `git clone`으로 받는다. **private이면** 서버가 인증 없이
GitHub에서 받을 수 없으므로, 노트북(WSL)에서 배포할 commit의 `infra/`만 묶어 보낸다. 서버에 GitHub 자격 증명을 두지
않아도 된다.

```bash
SHA=$(git rev-parse --short HEAD) && git archive --format=tar "$SHA" infra | ssh -i ~/.ssh/dormfix-phase7.pem ubuntu@DOMAIN "sudo mkdir -p /opt/dormfix && sudo tar -xf - -C /opt/dormfix && echo $SHA | sudo tee /opt/dormfix/RELEASE"
```

이 경우 서버의 commit 확인은 `cat /opt/dormfix/RELEASE`로 한다. public 저장소일 때는 다음과 같다.

```bash
sudo git clone --depth 1 https://github.com/philipn337-namphil/DORMFIX.git /opt/dormfix
```

`/opt/dormfix`는 root 소유이므로 git 명령은 항상 `sudo git`으로 실행한다(그렇지 않으면 `dubious ownership`으로
거부된다. `safe.directory` 예외는 추가하지 않는다). 받은 commit은 `sudo git -C /opt/dormfix rev-parse --short HEAD`로
확인하고, 8단계 image도 같은 commit으로 만든다. 배포할 commit과 맞추려면
`sudo git -C /opt/dormfix fetch --depth 1 origin SHA && sudo git -C /opt/dormfix checkout SHA`.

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

**확인:** `ls -l /etc/dormfix`에서 `release.env`를 뺀 모든 파일이 `-rw-------`. `/etc/dormfix` 폴더가 `700`이라
`ubuntu` 사용자는 `release.env`도 직접 읽을 수 없다. 확인할 때도 `sudo`를 붙인다.

## 8. 이미지 옮기기 (WSL에서, 서버 창이 아님)

저장소 루트에서, 배포할 commit을 체크아웃한 상태로:

```bash
SHA=$(git rev-parse --short HEAD) && docker build -t dormfix-app:$SHA backend && docker build --target migrations -t dormfix-migrations:$SHA backend && echo $SHA
```

```bash
docker save dormfix-app:$SHA dormfix-migrations:$SHA | gzip | ssh -i ~/.ssh/dormfix-phase7.pem ubuntu@DOMAIN 'gunzip | sudo docker load'
```

전송은 압축해도 수백 MB라 몇 분 걸린다. 서버에서 tag를 지정한다.

```bash
sudo sed -i "s/REPLACE_COMMIT_SHA/SHA/g" /etc/dormfix/release.env && sudo grep IMAGE /etc/dormfix/release.env
```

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
certbot certonly --webroot -w /var/www/certbot -d "$D" --agree-tos --no-eff-email -m you@example.com
sed "s/REPLACE_DOMAIN/$D/g" /opt/dormfix/infra/nginx/dormfix.conf.template > /etc/nginx/sites-available/dormfix
nginx -t && systemctl reload nginx
```

`you@example.com`은 Let's Encrypt 연락처(만료 안내용)로 바꾼다. DuckDNS나 AWS 계정 이메일과 같을 필요는 없다.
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

`403`이 나와야 한다(health는 서버 내부에서만 열림). `https://DOMAIN/` 자체는 화면이 없어 `401` 표준 에러 body가
나오는 것이 정상이다(아직 백엔드 API만 배포).

## 11. 재부팅 자동 복구 (서버, root shell)

```bash
cp /opt/dormfix/infra/systemd/dormfix.service /etc/systemd/system/dormfix.service
systemctl daemon-reload && systemctl enable --now dormfix
reboot
```

1~2분 뒤 다시 접속해서(부팅 직후에는 `activating`·`health: starting`일 수 있다. 앱은 DB가 healthy가 된 뒤 시작한다):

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
15 3 * * * /bin/bash /opt/dormfix/infra/production/db/backup.sh
```

nano에서는 줄을 **파일 내용 맨 아래**에 붙여 넣고, `Ctrl+O` 뒤의 파일 이름은 그대로 Enter, `Ctrl+X`로 나온다.
`/bin/bash`로 실행하면 파일의 실행 권한과 상관없이 동작한다.

**확인:** `sudo bash /opt/dormfix/infra/production/db/backup.sh && sudo ls -l /var/backups/dormfix`에 `.dump` 파일이 생긴다.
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

> 2026-12-04 Phase 8-3(ADR-035)부터 비밀값은 `/etc/dormfix/*.env`가 아니라 SSM Parameter Store에 있고, 부팅 때
> `/run/dormfix/*.env`로 받는다. 값을 바꾼 직후 손으로 `docker compose`를 실행할 때는 먼저
> `bash /opt/dormfix/infra/production/ssm/fetch-env.sh`를 실행한다. 이 가이드의 7단계(파일 만들기)는 처음 구축 기록이다.

1. WSL에서 8단계로 새 `SHA`의 두 image를 만들어 옮긴다.
2. 서버 `release.env`의 두 tag를 새 `SHA`로 바꾸고, 6단계 방법으로 `/opt/dormfix`도 같은 `SHA`로 맞춘다(private 저장소는 `git archive` 방법).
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

## 실제 배포에서 겪은 것 (2026-12-02)

| 겪은 일 | 원인 | 처리 |
|---|---|---|
| 리전 선택이 전부 잠겨 보임 | IAM·Billing 같은 전역 서비스 화면 | EC2 화면에서 리전 선택 |
| 기본 VPC가 목록에 없음 | 계정에 기본 VPC가 없음 | Create default VPC |
| 두 번째 MFA 추가 시 권한 오류 | 세션이 MFA로 인증되지 않음 | 로그아웃 후 첫 MFA로 다시 로그인 |
| Ubuntu 26.04 AMI | 최신 LTS 선택 | 그대로 진행. Docker 공식 저장소가 `resolute`를 지원 |
| `git rev-parse`가 `dubious ownership` | root 소유 폴더를 ubuntu로 조회 | `sudo git` |
| `grep: release.env: Permission denied` | `/etc/dormfix`가 700 | `sudo grep` |
| `docker save ...`가 서버에서 실패 | 서버 창에서 실행 | 노트북 WSL 창에서 실행 |
| certbot `syntax error near unexpected token` | `<내 이메일>`을 그대로 입력 | 꺾쇠 없이 실제 이메일 |
| `backup.sh` Permission denied | 저장소 설정(`core.fileMode=false`) 때문에 실행 권한이 git에 기록되지 않았음 | 저장소에서 권한 수정, cron은 `/bin/bash`로 실행 |

## 진행 상황을 알려줄 때

각 단계의 **확인** 결과를 알려주면 다음 단계를 같이 본다. 비밀번호, JWT 키, DuckDNS token, `.pem` 파일 내용은
절대 붙여 넣지 않는다.
