# Phase 8-4 CloudWatch 로그와 알람 (직접 실행용)

[ADR-036](../adr/ADR-036-cloudwatch-logs-and-alarms.md)을 운영에 적용하는 순서다.
- `app` container 로그를 CloudWatch Logs로 보낸다(14일 보관).
- 서버 장애가 나면 자동 복구 또는 재부팅하고 이메일을 보낸다.
- 앱 오류나 5xx가 나면 이메일을 보낸다.

AWS 리소스는 사용자가 콘솔에서 만든다. 리전은 모두 **서울(ap-northeast-2)**이다.

- 비용: 로그는 한 달 수십 MB(무료 5GB 안), 알람 4개(무료 10개 안), SNS 이메일(무료 범위)이다. 사실상 0원이다.
- 앱 image는 바뀌지 않는다. 서버의 `/opt/dormfix`와 `release.env` 한 줄만 바꾼다.
- 표기: `ACCOUNT_ID`는 12자리 계정 ID(콘솔 오른쪽 위 계정 메뉴, 하이픈 없이), `SHA`는 배포할 main commit이다. **둘 다 실제 값으로 바꿔서 실행한다.**

## 1. 알림 받을 이메일 (SNS)

Simple Notification Service → Topics → **Create topic**:
- Type은 **Standard**, 이름은 `dormfix-alerts`로 하고 Create topic을 누른다.
- 만든 topic에서 **Create subscription** → Protocol `Email`, Endpoint에 받을 이메일을 넣고 Create를 누른다.
- 메일함에 온 **AWS Notification - Subscription Confirmation** 메일의 `Confirm subscription` 링크를 누른다.

**확인:** subscription Status가 `Confirmed`다(`Pending confirmation`이면 메일 링크를 아직 안 누른 것이다).

## 2. 로그 그룹 (보관 14일)

CloudWatch → Logs → Log groups → **Create log group**:
- 이름 `/dormfix/prod/app`
- Retention setting은 **2 weeks (14 days)**
- Log class는 Standard로 두고 Create를 누른다.

## 3. 역할에 로그 쓰기 권한 (IAM)

IAM → Roles → `dormfix-ec2-role` → Add permissions → **Create inline policy** → JSON. 이름은 `dormfix-cloudwatch-logs`로 한다.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "ShipAppLogs",
      "Effect": "Allow",
      "Action": ["logs:CreateLogStream", "logs:PutLogEvents"],
      "Resource": "arn:aws:logs:ap-northeast-2:ACCOUNT_ID:log-group:/dormfix/prod/app:*"
    }
  ]
}
```

## 4. 서버 전환 (서버 root shell, `sudo -i`)

```bash
git -C /opt/dormfix fetch --depth 1 origin SHA && git -C /opt/dormfix checkout SHA
sed -i 's#compose.single-host.yml$#compose.single-host.yml:/opt/dormfix/infra/production/compose.cloudwatch.yml#' /etc/dormfix/release.env && grep COMPOSE_FILE /etc/dormfix/release.env
set -a; . /etc/dormfix/release.env; set +a
docker compose up -d --wait app
docker inspect --format '{{.HostConfig.LogConfig.Type}}' dormfix-app-1; docker compose logs app --tail 2; curl -fsS http://127.0.0.1:8080/actuator/health/readiness; echo
```

**확인:**
- `COMPOSE_FILE` 줄이 `...compose.single-host.yml:/opt/dormfix/infra/production/compose.cloudwatch.yml`로 끝난다.
- `docker inspect`가 `awslogs`를 출력한다.
- `docker compose logs`가 여전히 최근 로그를 보여 준다(Docker dual logging).
- readiness가 `{"status":"UP"}`이다.

`db` container는 다시 만들지 않는다. 재부팅해도 systemd가 같은 `release.env`를 읽으므로 그대로 유지된다.

## 5. 로그가 들어오는지 (콘솔)

CloudWatch → Log groups → `/dormfix/prod/app` → stream `app`. 20초마다 `"message":"HTTP request completed"` 줄이 보인다.
이것은 healthcheck 요청이다. 경로나 쿼리는 남지 않고 `httpMethod`, `httpStatus`, `durationMs`만 남는다.

## 6. metric filter 두 개 (콘솔)

`/dormfix/prod/app` 로그 그룹 → **Metric filters** 탭 → Create metric filter. 아래 표대로 두 번 만든다.

| Filter pattern | Filter name | Metric namespace | Metric name | Metric value | Default value |
|---|---|---|---|---|---|
| `{ $.level = "ERROR" }` | `app-errors` | `DormFix` | `AppErrorCount` | `1` | 비워 둠 |
| `{ $.httpStatus >= 500 }` | `app-5xx` | `DormFix` | `App5xxCount` | `1` | 비워 둠 |

패턴 입력 칸 아래의 **Test pattern**에서 로그 데이터를 골라 테스트하면, 정상일 때는 일치하는 줄이 0개여야 한다.

## 7. 알람 네 개 (콘솔)

CloudWatch → Alarms → **Create alarm** → Select metric. 네 개 모두 공통 설정은 다음과 같다.
- Notification: **In alarm** → 기존 SNS topic `dormfix-alerts`
- **OK**일 때도 같은 topic을 추가하면 회복 메일도 받는다(선택).

| 이름 | metric | 통계·기간 | 조건 | 평가 | 누락 데이터 | 추가 동작 |
|---|---|---|---|---|---|---|
| `dormfix-ec2-system-check` | EC2 → Per-Instance → 이 인스턴스의 `StatusCheckFailed_System` | Maximum, 1분 | ≥ 1 | 2 / 2 | missing | EC2 action: **Recover this instance** |
| `dormfix-ec2-instance-check` | 같은 곳의 `StatusCheckFailed_Instance` | Maximum, 1분 | ≥ 1 | 3 / 3 | missing | EC2 action: **Reboot this instance** |
| `dormfix-app-errors` | DormFix → `AppErrorCount` | Sum, 5분 | ≥ 1 | 1 / 1 | **Treat missing data as good (not breaching)** | 없음 |
| `dormfix-app-5xx` | DormFix → `App5xxCount` | Sum, 5분 | ≥ 3 | 1 / 1 | **Treat missing data as good (not breaching)** | 없음 |

- "평가 2 / 2"는 Additional configuration의 **Datapoints to alarm**이다.
- 누락 데이터 설정도 같은 곳에 있다.
- DormFix metric은 6단계 이후 일치하는 로그(ERROR나 5xx)가 한 번이라도 있어야 Select metric 목록의 **Custom namespaces**에 나타난다. 정상 운영 중이면 아직 없는 것이 맞다. 이때 앱 알람 두 개는 아래 방법 중 하나로 만든다.
  - 콘솔: Log groups → `/dormfix/prod/app` → **Metric filters** 탭 → 필터 오른쪽 위 체크박스 선택 → **Create alarm**. metric이 미리 채워진다.
  - CloudShell: 아래 명령으로 두 알람을 한 번에 만든다(값은 위 표와 같다).
    ```bash
    TOPIC=$(aws sns list-topics --region ap-northeast-2 --query "Topics[?ends_with(TopicArn, ':dormfix-alerts')].TopicArn" --output text); echo "$TOPIC"
    for spec in "dormfix-app-errors AppErrorCount 1" "dormfix-app-5xx App5xxCount 3"; do set -- $spec
      aws cloudwatch put-metric-alarm --region ap-northeast-2 --alarm-name "$1" --namespace DormFix --metric-name "$2" \
        --statistic Sum --period 300 --evaluation-periods 1 --datapoints-to-alarm 1 --threshold "$3" \
        --comparison-operator GreaterThanOrEqualToThreshold --treat-missing-data notBreaching \
        --alarm-actions "$TOPIC" --ok-actions "$TOPIC"
    done
    ```
    `echo`가 `arn:aws:sns:...:dormfix-alerts` 한 줄을 출력해야 한다. 비어 있으면 1단계 topic 이름을 확인한다.
- EC2를 Stop하면 status check metric이 끊긴다. 누락 데이터를 `missing`으로 두면 이때 알람이 울리지 않는다.
- **EC2 동작은 처음 두 알람에만 넣는다.** Configure actions 화면에서 Notification 아래의 **EC2 action** → Add EC2 action → `In alarm`을 고른다.
  - `dormfix-ec2-system-check`: **Recover this instance**
  - `dormfix-ec2-instance-check`: **Reboot this instance**
  - 앱 알람 두 개(`dormfix-app-errors`, `dormfix-app-5xx`)에는 EC2 동작을 넣지 않고 Notification만 둔다.

**확인:** Alarms 목록에 네 개가 보인다. 처음에는 `Insufficient data`일 수 있고, 몇 분 뒤 `OK`가 된다.

## 8. 메일이 실제로 오는지 시험

서비스를 멈추지 않고 시험한다. 콘솔 오른쪽 위의 **CloudShell** 아이콘을 누르고 실행한다.

```bash
aws cloudwatch set-alarm-state --region ap-northeast-2 --alarm-name dormfix-app-errors --state-value ALARM --state-reason "manual test"
```

1~2분 안에 `ALARM: "dormfix-app-errors"` 메일이 오면 된다. 다음 평가(5분 안)에서 알람은 스스로 `OK`로 돌아간다.
EC2 알람은 이 방법으로 시험하지 않는다. 상태를 강제로 바꾸면 복구나 재부팅 동작이 실제로 실행될 수 있다.

## 이후 운영에서 달라지는 것

- **로그 보기:** 콘솔 Log groups에서 보거나, Logs Insights에서 아래처럼 찾는다. 서버의 `docker compose logs app`도 계속 쓸 수 있다.
  ```
  fields @timestamp, level, message, httpStatus, traceId | filter level = "ERROR" | sort @timestamp desc
  ```
  사용자가 받은 오류 응답의 `traceId`로 그 요청의 로그를 바로 찾을 수 있다.
- **메일이 오면:**
  - `dormfix-app-5xx`: 먼저 readiness와 `docker compose ps`를 본다. DB가 끊기면 healthcheck 503이 이 알람을 울린다.
  - `dormfix-app-errors`: Logs Insights에서 같은 시각의 `ERROR` stack trace를 본다.
- **되돌리기:** `release.env`의 `COMPOSE_FILE`에서 `:/opt/dormfix/infra/production/compose.cloudwatch.yml`을 지우고 `docker compose up -d --wait app`을 실행한다.

## 문제가 생겼을 때

| 증상 | 원인 | 처리 |
|---|---|---|
| `up`이 `failed to initialize logging driver ... ResourceNotFoundException` | 로그 그룹이 없거나 이름이 다름 | 2단계 이름을 `/dormfix/prod/app`으로 정확히 만든다 |
| 같은 오류가 `AccessDeniedException` | 3단계 정책의 계정 ID나 리전이 틀림, 또는 정책이 안 붙음 | 정책 `Resource` 확인 |
| `NoCredentialProviders` | 인스턴스에 역할이 없음 | Phase 8-2 가이드 4단계 |
| 로그 그룹은 있는데 줄이 안 들어옴 | `docker inspect` 결과가 `json-file`(overlay가 적용 안 됨) | `COMPOSE_FILE` 줄과 `set -a; . release.env` 다시 확인 |
| 시험 메일이 안 옴 | subscription이 `Pending confirmation` | 1단계 확인 메일 링크를 누른다(스팸함도 확인) |
