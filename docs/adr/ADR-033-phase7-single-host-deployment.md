# ADR-033: Phase 7 단일 EC2 배포 (PostgreSQL 컨테이너, DuckDNS)

Status: Accepted - Phase 7 한정 운영 결정

Date: 2026-11-29

2026-11-29 사용자 결정으로 수락했다. 사용자는 대화에서 "postgresql로 가자"(첫 배포 DB를 RDS가 아닌 EC2 안의
PostgreSQL 컨테이너로), "duckdns로 일단 하고 나중에 사자"(도메인), "aws 리소스는 가이드만 주면 내가 만든다"를
정했다.

## Context

[ADR-010](ADR-010-ubuntu-ec2.md)은 첫 배포를 "Host Nginx, Docker app, private RDS, S3로 구성한 Ubuntu
EC2"로 계획했다. 로드맵은 Phase 7(EC2 전통 배포)과 Phase 8(RDS·S3·IAM 연동)을 나누어, 서버 한 대를 직접
운영해 본 뒤 managed service로 옮기도록 했다. Phase 7에 DB가 필요하고, TLS를 위해 도메인이 필요하다.

## Decision

- **DB:** Phase 7에서는 같은 EC2에 PostgreSQL 17 컨테이너를 둔다. 운영 compose template은 RDS 기준을
  유지하고, `infra/production/compose.single-host.yml` overlay가 `db` service를 더한다. Phase 8에서 RDS로
  옮길 때는 overlay를 빼고 접속 정보만 바꾼다.
  - DB 컨테이너는 host port를 열지 않는다. Docker 내부 network로만 app·migrate가 접속한다.
  - ADR-032의 identity 분리와 migration 절차를 그대로 쓴다. DB 관리자 계정은 컨테이너의 superuser이고,
    role bootstrap SQL은 그 계정으로 한 번 실행한다.
  - 내부 network 안의 연결이라 Phase 7에서는 DB TLS를 쓰지 않는다. RDS 이전 시 `verify-full`로 돌아간다.
  - 데이터는 named volume에 두고, `pg_dump` 일일 백업을 host에 남긴다. EC2가 사라지면 데이터도 사라질 수
    있다는 위험을 받아들이는 실습 단계다.
- **도메인:** DuckDNS 무료 subdomain(`<이름>.duckdns.org`)을 Elastic IP에 연결하고, Let's Encrypt
  인증서를 webroot 방식으로 받는다. 나중에 도메인을 사면 DNS와 인증서만 바꾼다.
- **리소스 생성:** 모든 AWS 리소스는 사용자가 직접 만든다. 저장소는 template, script, 단계별 가이드
  (`docs/operations/phase7-ec2-guide.md`)와 검증 명령만 제공한다.
- **Image 전달:** registry 결정(Phase 9) 전에는 로컬에서 만든 app·migration image를 `docker save`/`load`로
  서버에 옮긴다. 서버에서 build하지 않는다(t3.small 메모리 한계, "old source rebuild 금지" 원칙).

## Alternatives

1. **바로 RDS.** 운영 품질은 높지만 비용이 더 들고, 서버 한 대를 직접 운영해 보는 Phase 7의 학습 목표를
   건너뛴다.
2. **DB 컨테이너 port를 host에 공개.** 접속 확인은 쉽지만 공격 면이 넓어진다. 필요하면 SSH 터널을 쓴다.
3. **바로 도메인 구매.** 사용자가 나중으로 미뤘다. DuckDNS로도 HTTPS와 재부팅 복구 학습은 모두 가능하다.

## Consequences

- 단일 EC2 장애나 삭제는 서비스와 데이터 모두에 영향을 준다. 백업 파일은 같은 서버에 있으므로 Phase 8
  전에 중요한 데이터를 넣지 않는다.
- CI 운영 profile smoke는 base template + single-host overlay를 함께 검증한다.
- Phase 8은 이 ADR을 대체하는 RDS 전환 결정으로 닫는다.
