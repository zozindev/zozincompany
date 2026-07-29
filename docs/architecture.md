# 아키텍처

## 프로세스

```text
Electron main
  ├─ Express 127.0.0.1:4317
  │   ├─ SQLite CompanyStore
  │   ├─ 승인·프로젝트·영업 API
  │   ├─ SSE 상태 이벤트
  │   └─ 최대 3턴 Scheduler
  ├─ Codex app-server (stdio JSON-RPC)
  │   └─ scope-token 기반 company_files 읽기 전용 MCP
  └─ React Renderer
      ├─ 픽셀 사무실
      ├─ 업무 지시서
      ├─ 프로젝트·영업
      ├─ 대표 승인
      └─ 업무 현황
```

## 상태 모델

전체 회사 상태는 SQLite의 단일 버전 JSON 문서로 저장합니다. 현재 스키마에는 설정, 직원, 프로젝트, 영업기회, 대화, 메시지, 업무, 승인, 기억, 활동이 포함됩니다. 단일 사용자 로컬 앱이라 이 구조가 트랜잭션 경계를 단순하게 유지합니다.

직원은 `homePosition`과 현재 `position`을 가집니다. 승인 대기, 대화, 협업, 검토, 배포가 시작되면 목적 구역으로 이동하고 완료·실패·거절 시 자리로 돌아갑니다.

## Codex 연결

`AppServerClient`는 Codex app-server 하나를 장시간 실행하고 JSON-RPC 요청을 관리합니다.

- 시작: `initialize`, `initialized`
- 모델: `model/list`
- 대화: `thread/start` 또는 `thread/resume`
- 실행: `turn/start`
- 결과: `item/agentMessage/delta`, `item/completed`, `turn/completed`

대화별 `threadId`를 저장해 직원과 프로젝트 문맥을 이어갑니다. 회사·직원·프로젝트 기억은 매 업무 프롬프트에 각각 분리해 넣습니다.

App-server의 셸·외부 승인은 자동 거절합니다. 쓰기 루트와 명령은 조진컴퍼니가 턴 시작 전에 확정합니다. `company_files` MCP 호출만 자동 수락하되, MCP가 턴별 scope token과 민감 파일 grant를 다시 확인합니다.

읽기 전용 턴은 셸을 끄므로 프로젝트 밖 파일 접근도 MCP를 우회할 수 없습니다. 쓰기 턴은 프로젝트 안에서 셸을 사용할 수 있어, 업무 승인 뒤 발견된 민감 경로별 승인까지 모두 끝나야 큐에 들어갑니다.

## 스케줄링

업무는 `awaiting_approval → queued → running → completed/failed`로 진행됩니다.

- 개별: 직원 수만큼 업무와 승인을 생성
- 협업: 한 업무 안에서 직원 순서대로 턴 실행
- 읽기 업무: 프로젝트 잠금 없이 실행
- 쓰기 업무: 정규화된 프로젝트 루트별 잠금
- 회사 상한: 설정 가능하지만 API에서 1~3으로 제한

## 검증

`npm run check`는 TypeScript, Vitest, 프로덕션 빌드를 실행합니다. 테스트는 기본 20명, 파일 민감도와 시간 제한 승인, SQLite 영속성, API 세션과 승인 카드, 스케줄러 동시성, React 사무실 렌더링을 확인합니다.

`npm run verify:desktop`은 빌드 결과를 실제 Electron Chromium에서 열고 DOM, 콘솔, 오류 오버레이와 스크린샷을 확인합니다.
