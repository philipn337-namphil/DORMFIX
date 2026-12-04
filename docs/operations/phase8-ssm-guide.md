# Phase 8-3 비밀값을 SSM Parameter Store로 옮기기 (직접 실행용)

[ADR-035](../adr/ADR-035-ssm-parameter-store-secrets.md)를 운영 서버에 적용하는 순서다. 지금 `/etc/dormfix/{app,migrate,db}.env`에 있는 값을
**바꾸지 않고 그대로** Parameter Store로 옮긴다. 그다음 서버가 기동할 때마다 그 값을 `/run/dormfix/`(메모리)로 받아 쓰게 한다.
AWS 리소스와 권한은 사용자가 직접 만든다.

- 비용: Standard 파라미터와 AWS 관리형 키 `aws/ssm`은 무료다.
- 앱 image는 바뀌지 않는다. 지금 돌고 있는 `f4850e6` image를 그대로 쓰고, 서버의 `/opt/dormfix`(infra 파일)만 새 commit으로 맞춘다.
- 값은 서버 밖으로 나가지 않는다. import 스크립트가 서버에서 바로 Parameter Store로 보낸다. 화면, 명령줄, 로그에 값이 찍히지 않는다.
- 표기: `ACCOUNT_ID`는 콘솔 오른쪽 위 계정 메뉴의 12자리 숫자, `SHA`는 배포할 main commit이다.

## 1. 역할에 권한 두 개 붙이기 (콘솔)

IAM → Roles → `dormfix-ec2-role` → Add permissions → **Create inline policy** → JSON. 아래 두 정책을 각각 만든다.

**`dormfix-ssm-read`** (계속 유지):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ReadProductionEnv",
      "Effect": "Allow",
      "Action": "ssm:GetParametersByPath",
      "Resource": "arn:aws:ssm:ap-northeast-2:ACCOUNT_ID:parameter/dormfix/prod/*"
    }
  ]
}
```

**`dormfix-ssm-import-temp`** (import 직후 4단계에서 **삭제**):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "OneTimeImport",
      "Effect": "Allow",
      "Action": "ssm:PutParameter",
      "Resource": "arn:aws:ssm:ap-northeast-2:ACCOUNT_ID:parameter/dormfix/prod/*"
    }
  ]
}
```

`kms:Decrypt`는 필요 없다. `aws/ssm` 키는 계정 안의 주체에게 이미 허용되어 있다.

## 2. 서버 infra를 새 commit으로, 설정 두 줄 추가 (서버 root shell)

```bash
git -C /opt/dormfix fetch --depth 1 origin SHA && git -C /opt/dormfix checkout SHA
cat >> /etc/dormfix/release.env <<'EOF'
AWS_REGION=ap-northeast-2
DORMFIX_SSM_GROUPS="app migrate db"
EOF
set -a; . /etc/dormfix/release.env; set +a
```

**확인:** `ls /opt/dormfix/infra/production/ssm`에 `fetch-env.sh`, `import-env.sh`, `render_env.py`가 보인다.

## 3. 옮기고, 다시 받아서, 같은지 비교 (같은 root shell)

```bash
bash /opt/dormfix/infra/production/ssm/import-env.sh
bash /opt/dormfix/infra/production/ssm/fetch-env.sh
for g in app migrate db; do grep -v -e '^#' -e '^$' /etc/dormfix/$g.env | LC_ALL=C sort | cmp -s - /run/dormfix/$g.env && echo "$g: same" || echo "$g: DIFFERENT"; done
```

**확인:**
- import가 `app (… parameters)`, `migrate (3 parameters)`, `db (3 parameters)`를 출력한다.
- fetch가 세 파일을 썼다고 출력한다.
- 비교가 세 줄 모두 `same`이다.
- 콘솔 Systems Manager → Parameter Store에 `/dormfix/prod/...` 파라미터가 보인다. 비밀번호와 private key는 SecureString이다.

## 4. 임시 쓰기 권한 지우기 (콘솔)

IAM → Roles → `dormfix-ec2-role` → Permissions에서 `dormfix-ssm-import-temp`를 **Remove**한다. 이제 서버는 읽기만 할 수 있다.
앞으로 값을 바꿀 때는 콘솔 Parameter Store에서 직접 고친다.

## 5. systemd를 새 방식으로 바꾸고 재기동 → 재부팅 확인 (서버 root shell)

```bash
cp /opt/dormfix/infra/systemd/dormfix.service /etc/systemd/system/dormfix.service
systemctl daemon-reload && systemctl restart dormfix && systemctl status dormfix --no-pager | head -5
docker compose up -d --wait app && curl -fsS http://127.0.0.1:8080/actuator/health/readiness; echo
reboot
```

1~2분 뒤 다시 접속해서 확인한다.

```bash
sudo systemctl status dormfix --no-pager | head -5; sudo ls -l /run/dormfix; curl -fsS http://127.0.0.1:8080/actuator/health/readiness; echo
```

**확인:**
- `dormfix`가 `active (exited)`이다.
- `/run/dormfix`에 세 파일이 `-rw-------`로 있다. 재부팅 때 새로 받은 것이다.
- readiness가 `{"status":"UP"}`이다.

## 6. 끝까지 확인 (WSL, worktree 폴더)

```bash
BASE_URL=https://dormfix.duckdns.org ADMIN_EMAIL=ops-admin@example.com RESIDENT_EMAIL=tester@example.com bash scripts/attachment-e2e-check.sh
```

`ATTACHMENT E2E CHECK PASSED`가 나오면 DB 접속, JWT 서명(로그인), S3 설정까지 새 경로로 동작하는 것이다.

## 7. 디스크의 평문 비밀값 지우기 (서버 root shell)

6단계까지 통과한 **뒤에만** 실행한다. `release.env`는 비밀값이 없으므로 남긴다.

```bash
shred -u /etc/dormfix/app.env /etc/dormfix/migrate.env /etc/dormfix/db.env
[ -f /etc/dormfix/jwt.pem ] && shred -u /etc/dormfix/jwt.pem
ls -l /etc/dormfix
```

**확인:** `/etc/dormfix`에 `release.env`만 남는다(Phase 7에서 만든 다른 비밀값 파일이 보이면 그것도 Parameter Store에 있는지 확인한 뒤 지운다).

## 이후 운영에서 달라지는 것

- **값을 바꿀 때:** 콘솔 Parameter Store에서 값을 고치고, 서버에서 `systemctl restart dormfix`를 실행한다. 바뀐 container만 다시 만들어진다.
- **손으로 `docker compose`를 실행할 때**(배포, migration): `/run/dormfix`는 부팅 때 채워지므로 보통은 그대로 된다. 값을 바꾼 직후라면
  먼저 `bash /opt/dormfix/infra/production/ssm/fetch-env.sh`를 실행한다.
- **새 설정을 추가할 때**(예: Phase 8-2의 storage 설정): `/dormfix/prod/app/<KEY>` 파라미터를 만든다. 비밀값이면 SecureString으로 만든다.
  값에는 공백, 따옴표, `$`, `\`를 쓸 수 없다. 그런 값이 있으면 fetch가 키 이름만 알려 주고 멈춘다.
- **RDS로 옮길 때(8-5):** `/dormfix/prod/app/DB_URL` 같은 값을 바꾸고 `DORMFIX_SSM_GROUPS`에서 `db`를 뺀다.

## 문제가 생겼을 때

| 증상 | 원인 | 처리 |
|---|---|---|
| fetch/import가 `AccessDeniedException` | 정책 `Resource`의 계정 ID나 리전이 틀림, 또는 정책이 역할에 안 붙음 | 1단계 정책 확인 |
| `Unable to locate credentials` | 역할이 인스턴스에서 빠졌거나 hop limit이 1 | Phase 8-2 가이드 4·5단계 |
| import가 `ParameterAlreadyExists` | 같은 이름이 이미 있음(콘솔에서 먼저 만들었거나 재실행) | 콘솔 값과 서버 파일이 같은지 보고, 다르면 콘솔 쪽을 지운 뒤 다시 import |
| `ssm env: app: missing keys: …` | 그 키의 파라미터가 없음 | 콘솔에서 해당 이름으로 만든다 |
| 비교가 `DIFFERENT` | `/etc` 파일에 같은 키가 두 번 있거나 형식이 다름 | 4단계 이후로 넘어가지 말고 차이 나는 키 이름만 확인(값을 화면에 띄우지 말 것) |
| 재기동 후 앱이 안 뜸 | fetch 실패 시 systemd가 compose를 실행하지 않음 | `journalctl -u dormfix --no-pager | tail -20`. 7단계 전이라면 `/opt/dormfix`를 이전 commit으로 checkout하고 이전 unit을 복사해 되돌린다 |
