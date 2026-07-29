# 조진컴퍼니

조진컴퍼니는 로그인된 로컬 Codex CLI를 20명의 AI 소프트웨어 회사 직원으로 운영하는 개인용 Electron 앱입니다. API 키를 별도로 저장하지 않으며 서버는 `127.0.0.1`에만 바인딩됩니다.

## 구현 범위

- 경영·영업·PM·기획·개발·디자인·QA·DevOps·운영을 맡는 고정 직원 20명
- 직원별 이름, 성격, 역할 지침, 모델, 추론 강도와 지속 대화 스레드
- 회사·직원·프로젝트 범위의 분리된 기억
- 실제 상태에 따라 회의실, 대표실, QA, 서버실로 이동하는 픽셀 사무실
- 영업기회부터 제안, 계약, 요구분석, 개발, QA, 고객검수, 배포, 운영까지의 프로젝트 단계
- 1:1 읽기 전용 대화, 개인별 독립 업무, 순차 협업 업무
- 회사 전체 Codex 턴 최대 3개, 같은 프로젝트 쓰기 업무는 한 번에 1개
- 업무카드 승인 후 등록 프로젝트 안에서만 쓰기
- 민감 파일 읽기와 push·배포·외부 명령의 별도 승인
- SQLite 기반 로컬 상태와 재시작 시 대기열 복구
- 실제 `codex app-server --stdio` 연결

## 요구사항

- Node.js 24 이상
- 로컬 Codex CLI와 유효한 로그인
- Windows에서는 PowerShell 정책에 따라 `codex.cmd`를 사용

```powershell
codex.cmd login status
npm.cmd install
```

네이티브 Windows에서는 Codex의 elevated sandbox를 사용합니다. Codex가 초기 설정을 요구하면 Codex 앱에서 `/setup-default-sandbox`를 한 번 실행하세요.

## 실행

개발 모드:

```powershell
npm.cmd run dev
```

데스크톱 앱:

```powershell
npm.cmd run desktop
```

전체 검증:

```powershell
npm.cmd run check
npm.cmd run verify:desktop
```

`verify:desktop`은 실제 Electron Chromium으로 화면을 열어 20명 렌더링, 빈 화면, 오류 오버레이, 콘솔 오류를 검사하고 `tmp/desktop-verification.png`를 남깁니다.

## 기본 사용 흐름

1. **프로젝트**에서 기존 로컬 폴더를 등록합니다.
2. 사무실에서 담당 직원을 선택합니다. Shift/Ctrl 클릭으로 여러 명을 고를 수 있습니다.
3. 단순 상담은 **1:1 대화**, 파일 작업은 **업무** 또는 **검토**를 선택합니다.
4. 요청과 완료 조건을 구체적으로 적어 업무카드를 만듭니다.
5. **대표 승인**에서 범위를 확인해 승인합니다.
6. **업무 현황**에서 실행, 결과, 실패와 재시도를 확인합니다.
7. push나 배포는 프로젝트 실행 레시피를 등록한 뒤 별도의 정확한 명령 승인을 거칩니다.

## 데이터 위치

- 개발 실행: 저장소의 `.local-data/`
- Electron 실행: Electron `userData/company-data-v1/`
- 생성 자산: `public/company-assets/`

`.local-data`, 로그, 임시 파일과 비밀 파일은 Git에서 제외됩니다.

## 안전 원칙

이 앱은 개인 컴퓨터의 로컬 데스크톱 용도입니다. 인터넷이나 사내망에 공개하지 마세요. 등록 프로젝트 밖에는 쓰지 않으며, 읽기 전용 대화의 셸은 꺼져 있습니다. 프로젝트 밖 파일은 턴별 scope token이 필요한 읽기 전용 도구로만 접근합니다. 네트워크가 필요한 push·배포는 일반 Codex 업무가 직접 실행하지 않고 승인된 실행 레시피만 서버가 수행합니다.

자세한 경계는 [보안 및 운영](docs/security-and-usage.md), 구조는 [아키텍처](docs/architecture.md), 이미지 출처와 사용 위치는 [자산](docs/assets.md)을 참고하세요.
