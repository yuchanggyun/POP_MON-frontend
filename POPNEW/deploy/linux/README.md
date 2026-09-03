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
   - 검증(verify.sh V1~V5) 실패 → 직전 릴리스로 **자동 롤백** 후 exit 1
3. 확인: `ssh 172.18.100.193 'popnew-deploy --list; systemctl is-active popnew-backend popnew-frontend'`

## 롤백 / 목록 / 로그
```
popnew-deploy --rollback                 # 직전 릴리스로 (다시 --rollback 하면 앞으로)
popnew-deploy --list                     # * current, p previous
journalctl -u popnew-backend -f          # 백엔드 로그
journalctl -u popnew-frontend -n 200     # 프론트 로그
bash /srv/popnew/bin/verify.sh           # 검증만 재실행
```

## env 규약
- `shared/backend.env` 의 `POPNEW_SESSION_SECRET` 과 `shared/frontend.env.local` 의 값은 **바이트 단위로 동일**해야 한다(불일치 = 전부 401).
- 프론트 `NEXT_PUBLIC_API_URL` 은 빌드 시 인라인된다. 값을 바꾸면 **재배포(재빌드)** 가 필요하다.
- 쓰기 게이트(`POP_*_WRITE_ENABLED`)는 병행 검증 기간 동안 전부 `false`. 개방은 별도 승인 후 값 변경 + `sudo systemctl restart popnew-backend`.

## 최초 설치(1회)
```
scp -r frontend/POPNEW/deploy/linux 172.18.100.193:~/popnew-bootstrap
ssh 172.18.100.193 'bash ~/popnew-bootstrap/bootstrap.sh'
```
전제: GitHub 저장소에 서버 deploy key(읽기 전용) 등록, `everdigm` NOPASSWD sudo.
