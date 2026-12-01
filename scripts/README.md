# Repository Guard

`scripts/check_repository.py`는 필수 파일, 깨진 local Markdown link, accidental frozen contract edit, Gradle wrapper tampering, unsafe configuration과 CI gate를 검사한다. 작은 guard이며 YAML parser, Gradle/ArchUnit/Testcontainers, secret scanner, human review를 대체하지 않는다. Historical `docs/context/`는 검사 대상에서 제외하지만 변경하거나 삭제하지 않는다. 의존성·빌드 산출물 폴더(`node_modules`, `dist`, `build` 등)도 Markdown 검사에서 제외한다. 제외 판단은 저장소 기준 상대 경로로 하므로, checkout이 `context`라는 이름의 폴더 아래에 있어도 검사가 꺼지지 않는다.

`docs/product/frozen-baseline.sha256.json`은 canonical UTF-8/LF text hash를 저장한다. 다섯 product 문서와 aggregate/transaction/event contract를 포함한다. 자동 hash update 명령은 없으며 승인된 변경은 ADR, manifest, harness/docs/tests를 함께 review해야 한다. Manifest와 checker도 수정 가능하므로 PR review가 최종 권위다.

Gradle 9.9.2 wrapper/distribution hash는 publisher checksum endpoint 기준으로 고정한다. Tool upgrade 시 wrapper와 checker constant를 함께 검토한다.

`scripts/prod-profile-smoke.sh`는 ADR-032의 운영 profile smoke다. Docker가 필요하고, 실행할 때마다 비밀번호와 JWT 키를 임시 폴더에 새로 만들고 끝나면 stack·volume·임시 파일을 지운다. Guard는 이 script와 운영 migration template이 저장소와 CI에 남아 있는지 확인한다.
