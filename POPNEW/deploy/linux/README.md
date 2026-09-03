# POPNEW 리눅스 배포 (172.18.100.193)

설계 정본: `docs/superpowers/specs/2026-09-03-popnew-linux-deploy-193-design.md` (KSYSTEM_AGENT 저장소)

## 구조
```
/srv/popnew/
  repo/                  git clone (읽기 전용 deploy key)
  releases/<stamp>/      origin/<ref> 의 POPNEW 를 서버에서 빌드한 것 (RELEASE 파일에 sha)
  current -> releases/…  systemd WorkingDirectory 가 이 링크를 통과
  shared/backend.env     → 릴리스의 pop-monitoring-backend/.env    (저장소에 없음, 비밀)
  shared/frontend.env.local → …/pop-monitoring-frontend/.env.local  (저장소에 없음, 비밀)
  bin/                   popnew-deploy.sh · verify.sh (성공 배포마다 릴리스 최신본으로 갱신)
```
서비스: `popnew-backend`(node dist/main.js, PORT=3003) · `popnew-frontend`(next start -p 3002 -H 0.0.0.0)

## 배포
1. 로컬 `frontend` 에서 커밋 → `git push origin master` (**push 안 된 코드는 배포되지 않는다**)
2. `ssh 172.18.100.193 popnew-deploy master`
   - 빌드 실패 → `current` 무변경, 릴리스는 `<stamp>.failed` 로 남음
   - 검증(verify.sh V1~V6, V5b) 실패 → 직전 릴리스로 **자동 롤백** 후 exit 1
   - 재기동/준비(wait_ready) 실패도 검증 실패와 동일하게 **자동 롤백**을 트리거한다(검증 자체가 실패했을 때만이 아니다)
   - ⚠ 자동 롤백은 **직전 릴리스가 있어야** 동작한다. 그 서버의 **첫 배포**에서는 직전 릴리스가 없으므로, 검증 실패 시 `current` 는 깨진 릴리스에 그대로 머문 채 스크립트가 죽는다(2026-09-03 첫 배포 실사고). 이 경우 env/코드를 고치고 다시 `popnew-deploy master` 를 실행할 것 — 두 번째 배포부터는 직전 릴리스가 생겨 자동 롤백이 성립한다.
3. 확인: `ssh 172.18.100.193 'popnew-deploy --list; systemctl is-active popnew-backend popnew-frontend'`

## 롤백 / 목록 / 로그
```
popnew-deploy --rollback                 # 직전 릴리스로 (다시 --rollback 하면 앞으로)
popnew-deploy --list                     # * current, p previous
journalctl -u popnew-backend -f          # 백엔드 로그
journalctl -u popnew-frontend -n 200     # 프론트 로그
RELEASE_FILE=/srv/popnew/current/RELEASE \
EXPECT_SHA=$(sed -n 's/^sha=//p' /srv/popnew/current/RELEASE) \
BUILD_ID_FILE=/srv/popnew/current/POPNEW/pop-monitoring-frontend/.next/BUILD_ID \
bash /srv/popnew/bin/verify.sh                # 검증만 재실행 (V5/V5b까지 포함)
```
인자 없이 `bash /srv/popnew/bin/verify.sh` 만 실행하면 V5/V5b는 `SKIP` 된다.

## 재부팅
두 유닛(`popnew-backend`/`popnew-frontend`) 모두 `enable` 되어 있어 서버 재부팅 시 그 시점의 `current` 가 가리키는 릴리스로 **자동 기동**한다. 재부팅 후에는 반드시 `systemctl is-active popnew-backend popnew-frontend` 로 상태를 확인하고, 위 검증 명령으로 verify 를 재실행할 것.

## 주의
- **배포 도중 세션을 끊지 말 것.** 중단 시 대응을 위해 `current` 전환 직후부터 트랩이 걸려 있어 인터럽트(Ctrl+C 등)가 오면 전환 직전 릴리스로 `current` 를 되돌리지만, 그 시점에 `systemctl restart` 가 이미 진행 중이었다면 유닛은 재기동 도중일 수 있다. 배포는 분리된 세션에서 실행할 것:
  ```
  ssh 172.18.100.193 'nohup popnew-deploy master > ~/deploy.log 2>&1 &'
  ```
  또는 tmux 안에서 실행.
- 배포는 서비스 재기동을 포함하므로 **약 30~60초의 다운타임**이 발생한다.
- 동시 배포는 거부된다(`/srv/popnew/.deploy.lock`, `flock -n`) — 실행 중에 다시 실행하면 즉시 에러로 종료.

## 보관 정책
- 릴리스: 최근 5개 + 실패본(`*.failed`) 2개만 유지, 나머지는 배포 시작 시 자동 정리.
- 배포 로그: `/srv/popnew/log/deploy-<timestamp>.log` (배포 1회당 1개).
- 배포 이력: `/srv/popnew/deploy-history` (한 줄당 `시각 사용자 ref sha OK|FAILED`).

## 최초 설치(1회)
```
scp -r frontend/POPNEW/deploy/linux 172.18.100.193:~/popnew-bootstrap
ssh 172.18.100.193 'bash ~/popnew-bootstrap/bootstrap.sh'
```
전제(bootstrap 전제조건):
- GitHub 저장소에 서버 deploy key(읽기 전용) 등록 — 서버 `~/.ssh/config` 에 `Host github.com` 항목으로 연결.
- `nodejs.org` (tarball 다운로드) 및 npm 레지스트리 접근 가능.
- `curl` / `xz-utils` / `ufw` 설치돼 있을 것(없으면 bootstrap 이 preflight 에서 즉시 중단).
- `everdigm` NOPASSWD sudo.
- `shared/*.env` 는 배포 전에 `chmod 600` 으로 만들어 둘 것(비밀 값 포함).

## env 규약
- 필수 키 — **없거나 값이 비어 있으면 배포가 거부된다**(빌드 전 preflight):
  - `shared/backend.env`: `POPNEW_SESSION_SECRET`, `MSSQL_HOST`, `MSSQL_PORT`, `MSSQL_DB`, `MSSQL_USER`, `MSSQL_PASSWORD`
  - `shared/frontend.env.local`: `NEXT_PUBLIC_API_URL`, `POPNEW_SESSION_SECRET`
- `shared/backend.env` 의 `POPNEW_SESSION_SECRET` 과 `shared/frontend.env.local` 의 값은 **바이트 단위로 동일**해야 한다. 배포 시 자동 검증되며, 값이 다르면 **빌드 전에 배포 자체가 거부**된다(빌드가 끝난 뒤 증상으로 드러나지 않는다). 실제로 값이 어긋난 채로 배포되면 "전부 401" 이 아니라 **프론트 로그인 리다이렉트 루프 또는 500 + 인증이 필요한 요청의 실패**로 나타난다.
- 프론트 `NEXT_PUBLIC_API_URL` 은 빌드 시 인라인된다. 값을 바꾸면 **재배포(재빌드)** 가 필요하다.
- 쓰기 게이트(`POP_*_WRITE_ENABLED`)는 병행 검증 기간 동안 전부 `false`. 개방은 별도 승인 후 값 변경 + `sudo systemctl restart popnew-backend`.
