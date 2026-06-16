# zozincompany 조진컴퍼니 개발 계획

## 1. 전제

- 목적은 개인용 로컬 웹앱이다.
- 사용자는 이미 Codex CLI/App에 ChatGPT 로그인되어 있다.
- API 키는 사용하지 않는다.
- 추가 API 과금 없이 Plus 플랜 사용량 한도 안에서 동작하게 한다.
- 초기 버전은 완전 자율 회사 시뮬레이터가 아니라, 오케스트레이터가 역할별 Codex 작업을 순서 또는 병렬로 실행하고 대시보드에 보여주는 구조로 만든다.
- 첫 MVP의 기본 에이전트는 PM, Developer, Reviewer 3명으로 고정한다.
- 단, 이후 Designer, Planner, Integrator 같은 역할을 추가할 수 있도록 에이전트 정의는 설정 기반 구조로 둔다.

## 2. 제품 개념

`zozincompany 조진컴퍼니`는 Codex 기반 로컬 에이전트 팀 대시보드다.

사용자가 하나의 프로젝트 목표를 입력하면 PM, Developer, Reviewer가 각자의 관점에서 작업하고, 그 진행 과정을 채팅 화면과 상태 패널로 보여준다.

최종 목표는 사용자가 "이런 프로젝트 만들어줘"라고 던졌을 때, 조진컴퍼니가 요구사항 정리, 설계, 구현, 리뷰, 최종 정리를 자동으로 진행하고 결과물을 로컬 workspace에 남기는 것이다.

UI 컨셉은 살짝 장난스러운 "조진컴퍼니 사무실"이다. 일반 SaaS 대시보드처럼 밋밋하게 만들기보다, 사용자가 작은 AI 회사 사무실에 프로젝트를 던지고 직원들이 회의하고 일하는 장면을 보는 느낌을 준다. 다만 실제 작업 도구로 써야 하므로 장식보다 가독성과 상태 확인을 우선한다.

## 3. MVP 목표

성공 기준:

```text
사용자가 프로젝트 요청을 입력한다.
→ PM 에이전트가 작업을 분해한다.
→ Developer가 구현한다.
→ Reviewer가 검토한다.
→ 각 에이전트의 상태와 메시지가 웹 대시보드에 표시된다.
→ 최종 결과물과 작업 로그가 한 화면에 정리된다.
→ API 키 없이 ChatGPT 로그인된 Codex를 사용한다.
```

초기 MVP에서 제외할 것:

```text
다중 사용자 SaaS
외부 배포
결제/계정 시스템
무한 자율 루프
에이전트끼리 완전 자유 채팅
복잡한 권한 관리
Designer / Planner / Integrator의 실제 실행
```

## 4. 전체 아키텍처

```text
Browser UI
  ↓
Local Web Server
  ↓
Codex Adapter
  ↓
codex app-server 또는 codex CLI
  ↓
ChatGPT 로그인된 Codex 세션
```

구성:

```text
frontend/
  대시보드 UI

backend/
  로컬 서버
  Codex 실행 제어
  이벤트 스트리밍
  작업 상태 저장

workspace/
  실제 프로젝트 산출물 저장 위치

runs/
  각 프로젝트 실행 로그 저장
```

권장 기술:

```text
Frontend: React + Vite
Backend: Node.js + Express 또는 Fastify
Realtime: Server-Sent Events 또는 WebSocket
Storage MVP: JSON 파일
Codex 연동: codex app-server 우선 도전, 안 되면 CLI wrapper fallback
```

초기에는 DB 없이 JSON 파일로 충분하다.

## 5. 핵심 화면 설계

첫 화면은 마케팅 페이지가 아니라 바로 작업 대시보드로 만든다.

화면 구성:

```text
좌측: 대표실 책상 - 프로젝트 의뢰서 / 실행 설정
중앙: 회의실 - 팀 채팅 타임라인
우측: 직원 자리 - 에이전트별 상태 패널
하단 또는 탭: 자료실 - 산출물 / 파일 변경 / 실행 로그
```

필수 UI:

```text
프로젝트 요청 입력창
에이전트 역할 체크박스
에이전트별 모델 설정
에이전트별 reasoning effort 설정
실행 버튼
중지 버튼
현재 단계 표시
에이전트별 상태: 대기 / 작업 중 / 완료 / 실패
채팅형 메시지 로그
최종 결과물 보기
```

MVP 기본 에이전트:

```text
PM: 요구사항 정리, 작업 분해, 전체 진행 판단
Developer: 실제 구현 담당
Reviewer: 버그, 테스트, 보안, 누락사항 검토
```

향후 추가 가능한 에이전트:

```text
Planner: 구현 계획 작성
Designer: UI/UX 방향 제안
Integrator: 최종 산출물 정리
QA: 테스트 시나리오와 수동 검증 체크
DevOps: 빌드, 실행, 배포 준비 확인
```

사무실형 UI 아이디어:

```text
PM: 대표실 또는 회의실 상석
Developer: 개발팀 책상
Reviewer: 감사/검토 자리
작업 로그: 복사기 또는 게시판
산출물: 파일 캐비닛
실행 상태: 사무실 전광판
```

## 6. 실행 플로우

MVP의 기본 플로우:

```text
1. 사용자가 프로젝트 목표 입력
2. PM 에이전트 실행
3. PM 결과를 바탕으로 작업 단위 생성
4. Developer 실행
5. Reviewer 실행
6. 필요한 경우 Developer 수정 실행
7. PM이 최종 요약 작성
8. 결과 화면 표시
```

처음부터 에이전트끼리 무한히 대화시키면 통제가 어렵다. 초기에는 정해진 라운드 기반 협업이 좋다.

라운드 예시:

```text
Round 1: 분석
Round 2: 구현
Round 3: 리뷰
Round 4: 수정
Round 5: 최종 정리
```

## 7. Codex 연동 방식

우선순위:

```text
1순위: codex app-server
2순위: Codex SDK
3순위: codex CLI wrapper
```

1차 구현에서는 반드시 `codex app-server` 연동을 먼저 기술 검증한다. app-server 연동이 막히는 경우에만 CLI wrapper fallback을 사용한다.

추가 과금을 피하기 위한 원칙:

```text
OPENAI_API_KEY 사용 금지
Agents SDK 기반 OpenAI API 호출 금지
ChatGPT 로그인된 Codex 세션 사용
```

백엔드에는 `CodexAdapter`를 둔다.

```text
CodexAdapter.startThread()
CodexAdapter.runTurn(agentRole, prompt, workspacePath)
CodexAdapter.streamEvents()
CodexAdapter.stopRun()
```

이렇게 연동부를 분리하면 app-server가 불안정하거나 바뀌어도 CLI wrapper로 대체하기 쉽다.

## 8. 에이전트 설정

각 에이전트는 개별 모델과 reasoning effort를 설정할 수 있어야 한다.

MVP 기본값:

```text
PM:
  model: gpt-5.4-mini
  reasoningEffort: medium
  역할: 요구사항 정리, 작업 분해, 실행 순서 결정

Developer:
  model: gpt-5.5
  reasoningEffort: high
  역할: 실제 구현, 파일 생성/수정, 실행 가능한 산출물 작성

Reviewer:
  model: gpt-5.5
  reasoningEffort: high
  역할: 버그, 누락, 보안, 테스트 관점 검토
```

모델 설정 UI:

```text
에이전트별 모델 선택 드롭다운
에이전트별 reasoning effort 선택: low / medium / high
기본값 복원 버튼
잘못된 모델명 입력 방지를 위한 preset 우선 제공
고급 사용자용 custom model 입력은 2차 기능으로 분리
```

주의:

```text
모델 이름은 Codex가 현재 지원하는 값만 사용한다.
"GPT5.5high"처럼 모델과 reasoning effort를 붙인 문자열로 저장하지 않는다.
model은 "gpt-5.5", reasoningEffort는 "high"처럼 분리 저장한다.
```

에이전트 정의 예시:

```json
{
  "id": "developer",
  "name": "Developer",
  "roleLabel": "개발팀",
  "model": "gpt-5.5",
  "reasoningEffort": "high",
  "enabled": true,
  "prompt": "PM의 지시를 바탕으로 workspace 내부에서만 구현한다."
}
```

## 9. 데이터 모델

MVP JSON 구조:

```json
{
  "runId": "run_001",
  "projectTitle": "랜딩 페이지 만들기",
  "status": "running",
  "agents": [
    {
      "id": "pm",
      "name": "PM",
      "roleLabel": "대표실",
      "model": "gpt-5.4-mini",
      "reasoningEffort": "medium",
      "status": "done"
    },
    {
      "id": "developer",
      "name": "Developer",
      "roleLabel": "개발팀",
      "model": "gpt-5.5",
      "reasoningEffort": "high",
      "status": "running"
    }
  ],
  "messages": [
    {
      "agentId": "pm",
      "type": "message",
      "content": "작업을 4단계로 나누겠습니다.",
      "timestamp": "..."
    }
  ],
  "artifacts": [
    {
      "type": "file",
      "path": "workspace/index.html"
    }
  ]
}
```

## 10. 상태 모델

에이전트 상태:

```text
idle
queued
running
waiting_approval
done
failed
stopped
```

Run 생명주기:

```text
created
planning
building
reviewing
revising
finalizing
completed
failed
stopped
```

## 11. 역할별 기본 지침

PM:

```text
직접 구현하지 않는다.
사용자 요청을 정리하고 작업 범위를 좁힌다.
Developer에게 줄 구체적인 작업 지시를 작성한다.
Reviewer의 피드백을 보고 수정이 필요한지 판단한다.
마지막에 최종 결과를 사용자가 이해하기 쉽게 정리한다.
```

Developer:

```text
PM의 지시를 바탕으로 구현한다.
workspace 내부에서만 파일을 생성하거나 수정한다.
요구되지 않은 대규모 리팩터링을 하지 않는다.
구현 후 실행 방법과 변경 파일을 요약한다.
```

Reviewer:

```text
직접 수정하지 않는다.
버그, 누락 기능, 테스트 부족, 보안 위험, 사용성 문제를 검토한다.
수정이 필요하면 Developer에게 전달 가능한 형태로 짧고 구체적으로 작성한다.
문제가 없으면 남은 리스크만 정리한다.
```

## 12. 안전장치

초기부터 꼭 넣어야 하는 것:

```text
실행 전 작업 폴더 명확히 지정
프로젝트별 workspace 분리
중지 버튼
명령 실행 로그 표시
파일 변경 목록 표시
최대 라운드 수 제한
최대 에이전트 수 제한
사용량 경고 문구
실행 전 API 키 사용 금지 확인
Codex 로그인 상태 확인
```

추천 기본 제한:

```text
에이전트 최대 5개
라운드 최대 5회
동시 실행 최대 2개
에이전트별 model / reasoningEffort 설정 우선 사용
설정이 비어 있을 때만 Codex 기본값 사용
쓰기 권한은 프로젝트 workspace 내부로 제한
```

MVP 기본 제한:

```text
에이전트는 PM / Developer / Reviewer 3명만 실행
추가 에이전트는 설정 파일 구조만 준비하고 UI에서는 비활성 상태로 둠
동시 실행은 기본 1개, app-server 안정성이 확인되면 2개까지 확장
```

## 13. 개발 단계

### Phase 1: 기술 검증

목표:

```text
로컬 서버에서 Codex를 실행하고 결과를 받아올 수 있는지 확인
```

검증:

```text
ChatGPT 로그인된 Codex CLI 상태 확인
codex app-server 실행 가능 여부 확인
간단한 프롬프트 실행
결과를 JSON 이벤트로 변환
브라우저에 실시간 표시
```

산출물:

```text
단일 에이전트 실행 화면
메시지 스트리밍 로그
실행 완료/실패 상태
app-server 실패 시 fallback 조건 문서화
```

### Phase 2: 대시보드 MVP

목표:

```text
사용자가 프로젝트를 입력하고 PM → Developer → Reviewer 순서로 실행
```

검증:

```text
각 역할 메시지가 구분되어 표시됨
최종 결과물이 저장됨
실행 로그가 남음
중지 버튼이 동작함
```

산출물:

```text
zozincompany 조진컴퍼니 MVP
3개 역할 에이전트
채팅형 타임라인
최종 결과 탭
사무실형 대시보드 UI
```

### Phase 3: 역할 확장

목표:

```text
Planner / Designer / Integrator를 추가할 수 있는 설정 구조 완성
```

검증:

```text
에이전트 선택 가능
역할별 프롬프트 수정 가능
에이전트별 모델 수정 가능
작업 라운드가 화면에 표시됨
```

산출물:

```text
에이전트 설정 패널
역할별 시스템 지침
역할별 모델 설정
실행 순서 편집
```

### Phase 4: 프로젝트 산출물 관리

목표:

```text
파일 변경과 결과물을 웹앱에서 확인
```

검증:

```text
생성/수정 파일 목록 표시
최종 요약 표시
작업 로그 저장
이전 run 다시 열기 가능
```

산출물:

```text
Run history
Artifact viewer
File diff summary
```

### Phase 5: 안정화

목표:

```text
실패, 중단, 재시도, 사용량 낭비를 줄임
```

검증:

```text
실패한 에이전트만 재실행 가능
전체 run 중단 가능
최대 라운드 제한 동작
동시 실행 제한 동작
```

산출물:

```text
Retry
Stop
Resume
Run limits
```

## 14. 1차 구현 지시서

처음 만들 버전은 이 정도면 충분하다.

```text
앱 이름: zozincompany 조진컴퍼니

기능:
- 프로젝트 목표 입력
- PM / Developer / Reviewer 3개 역할 고정
- 나중에 에이전트를 추가할 수 있는 설정 구조
- 에이전트별 모델 설정
- 에이전트별 reasoning effort 설정
- 실행 버튼
- 채팅형 로그
- 에이전트별 상태 표시
- 최종 결과 요약
- workspace 폴더에 산출물 저장
- API 키 사용 안 함
- codex app-server 우선 연동
- 사무실형 UI
```

첫 MVP 성공 기준:

```text
아무 범용 프로젝트 요청을 입력하면
PM이 요구사항을 정리하고
Developer가 필요한 작업을 수행하고
Reviewer가 검토한 뒤
최종 결과와 생성 파일을 대시보드에서 볼 수 있다.
```

MVP에서 말하는 범용 프로젝트의 범위:

```text
정적 웹페이지 생성
기존 로컬 repo의 작은 기능 수정
문서/기획서/README 작성
간단한 스크립트 작성
파일 기반 산출물이 있는 작업
```

MVP에서 아직 보장하지 않는 범위:

```text
모바일 앱 배포
외부 서비스 계정 연동
장시간 백그라운드 자동 운영
운영 서버 배포
사용자 PC 전체를 대상으로 한 자유 작업
```

바이브코딩용 첫 지시:

```text
이 문서 전체를 한 번에 구현하지 말고, 먼저 Phase 1과 Phase 2 MVP만 구현한다.
API 키와 OpenAI Agents SDK는 사용하지 않는다.
ChatGPT 로그인된 Codex 세션을 사용하는 codex app-server 연동을 먼저 시도한다.
에이전트는 PM, Developer, Reviewer 3명만 실제 실행한다.
단, 나중에 역할을 추가할 수 있게 agents 설정 구조는 배열/JSON 기반으로 만든다.
각 에이전트는 model과 reasoningEffort를 개별 설정할 수 있게 만든다.
UI는 조진컴퍼니 사무실처럼 보이되, 실제 작업 상태와 로그 확인이 가장 중요하다.
```

## 15. 검증 명령과 완료 기준

검증 기준:

```text
npm run dev로 로컬 웹앱 실행
npm run build 성공
브라우저에서 localhost 접속 가능
프로젝트 요청 입력 가능
PM / Developer / Reviewer 상태가 화면에 표시됨
실행 로그가 채팅형 타임라인에 표시됨
runs/ 아래 실행 로그 JSON 생성
workspace/ 아래 산출물 생성 또는 수정
API 키 없이 동작
```

## 16. 핵심 리스크

가장 큰 리스크:

```text
1. codex app-server의 이벤트 스키마나 WebSocket 지원이 바뀔 수 있음
2. Plus 사용량 한도 때문에 긴 멀티에이전트 작업은 빨리 막힐 수 있음
3. 에이전트끼리 자유 대화시키면 비용과 품질 통제가 어려움
```

대응:

```text
CodexAdapter로 연동부를 분리
라운드 기반 실행으로 제한
처음에는 3개 에이전트만 사용
로컬 전용으로 시작
모든 실행 로그 저장
```

## 17. 공개 GitHub Repo 주의사항

`zozincompany 조진컴퍼니`는 공개 GitHub repo로 올릴 수 있다. 다만 이 프로젝트는 사용자의 로컬 Codex 세션을 다루므로 인증, 보안, 과금 오해를 막는 문구와 설정이 반드시 필요하다.

### 공개 repo 기본 원칙

```text
공식 OpenAI 또는 Codex 제품처럼 보이게 표현하지 않는다.
OpenAI, ChatGPT, Codex 로고를 앱 아이콘이나 브랜드 자산처럼 사용하지 않는다.
사용자 자신의 로컬 Codex 로그인 세션이 필요하다고 명시한다.
API 키 없이 동작하는 것이 기본이지만, 사용량은 사용자의 ChatGPT/Codex 플랜 한도에 포함될 수 있다고 명시한다.
앱은 localhost 전용으로 실행한다고 명시한다.
외부 인터넷에 노출하지 않는다고 명시한다.
```

### README에 넣을 권장 문구

```text
zozincompany is an unofficial local dashboard for orchestrating Codex workflows.

It does not use an OpenAI API key by default.
It requires the user to be logged in to Codex locally with their own ChatGPT account.
Usage may count against the user's ChatGPT/Codex plan limits.

Do not expose this app to the public internet.
Do not commit Codex auth files, API keys, access tokens, run logs, or generated workspaces.
```

한국어 README 문구:

```text
zozincompany 조진컴퍼니는 Codex 워크플로를 로컬에서 조율하기 위한 비공식 대시보드입니다.

기본적으로 OpenAI API 키를 사용하지 않습니다.
사용자 본인의 ChatGPT 계정으로 로컬 Codex에 로그인되어 있어야 합니다.
사용량은 사용자의 ChatGPT/Codex 플랜 한도에 포함될 수 있습니다.

이 앱을 public internet에 노출하지 마세요.
Codex 인증 파일, API 키, access token, 실행 로그, 생성된 workspace를 GitHub에 커밋하지 마세요.
```

### .gitignore 필수 항목

```gitignore
# Secrets and auth
.env
.env.*
!.env.example
.codex/
auth.json
*token*
*secret*

# Local generated data
runs/
workspace/
outputs/
logs/
tmp/
temp/

# Dependencies and build output
node_modules/
dist/
build/
.vite/

# OS/editor
.DS_Store
Thumbs.db
.idea/
.vscode/
```

주의:

```text
outputs/는 이 계획 문서를 보관하는 현재 Codex 작업 폴더에서는 필요하지만,
실제 공개 repo에서는 생성 산출물 폴더로 쓰일 가능성이 높으므로 기본적으로 ignore한다.
문서 샘플이 필요하면 docs/ 또는 examples/ 아래에 별도 샘플 파일을 둔다.
```

### 보안 요구사항

```text
서버는 기본적으로 127.0.0.1 또는 localhost에만 바인딩한다.
0.0.0.0 바인딩은 기본값으로 허용하지 않는다.
원격 접속 기능은 MVP에서 제외한다.
codex app-server WebSocket을 외부 네트워크에 직접 노출하지 않는다.
로그에는 access token, auth 경로 내용, API key, Authorization header를 기록하지 않는다.
사용자가 지정한 workspace 밖의 파일을 수정하지 않는다.
```

### 과금/사용량 고지

README와 앱 첫 실행 화면에 다음 의미를 명확히 표시한다.

```text
이 앱은 기본적으로 OpenAI API 키를 요구하지 않는다.
이 앱은 사용자의 로컬 Codex 로그인 세션을 사용한다.
Codex 사용량은 사용자의 ChatGPT/Codex 플랜 한도에 포함될 수 있다.
긴 작업, 많은 에이전트, 높은 reasoning effort는 사용량을 빠르게 소모할 수 있다.
```

### 모델 설정 고지

```text
기본 모델명은 예시이며, 실제 사용 가능 여부는 사용자의 Codex 플랜과 현재 Codex 지원 상태에 따라 달라질 수 있다.
모델명이 지원되지 않으면 앱은 사용자에게 설정 변경을 안내해야 한다.
지원되지 않는 모델을 자동으로 API 호출로 대체하지 않는다.
```

### 공개 repo에서 피해야 할 표현

피할 표현:

```text
Official Codex dashboard
OpenAI Codex Company
ChatGPT Plus를 무제한으로 쓰는 앱
무료로 AI 에이전트 팀을 무한 실행
OpenAI 공식 로컬 에이전트 UI
```

권장 표현:

```text
Unofficial local dashboard for Codex workflows
Local-first Codex workflow orchestrator
Personal Codex agent dashboard
API-key-free by default, using your local Codex login
```

### 공개 전 체크리스트

```text
README에 비공식 프로젝트 고지 추가
README에 localhost only 고지 추가
README에 사용량 한도 고지 추가
.env.example만 포함하고 실제 .env 제외
.gitignore에 auth/log/workspace/generated data 제외
OpenAI/ChatGPT/Codex 로고 미사용 확인
코드에 OPENAI_API_KEY 필수 흐름이 없는지 확인
runs/, workspace/, logs/ 커밋 여부 확인
서버 기본 bind host가 127.0.0.1인지 확인
앱 화면에 사용량 경고 문구 표시
```

## 18. 결론

`zozincompany 조진컴퍼니`는 처음부터 거대한 AI 회사처럼 만들기보다, Codex 작업을 역할별로 나누고 그 과정을 채팅 화면처럼 볼 수 있는 로컬 오케스트레이터로 시작하는 것이 현실적이다.

1차 목표는 다음 한 문장으로 정의한다.

```text
사용자가 범용 프로젝트를 던지면 조진컴퍼니가 PM, Developer, Reviewer 역할로 작업을 나누고, 진행 상황과 결과물을 사무실형 로컬 대시보드에서 보여준다.
```
