# Floating Timer

[English](README.en.md)

다른 창 위에 떠 있는 전자시계 모양의 Windows 타이머입니다. 남은 시간과 "지금 하는 일" 한 줄을 함께 보면서 집중할 수 있습니다.

![Floating Timer 화면](docs/screenshot.png)

## 설치
1. [Releases](../../releases/latest)에서 이름이 `-setup.exe`로 끝나는 파일을 내려받습니다.
2. 실행합니다. 서명하지 않은 설치파일이라 Windows 경고가 뜨면 "추가 정보 → 실행"을 누르세요.

## 기능
- 항상 위에 떠 있고, 켤 때마다 화면 상단 중앙에서 시작
- 끌어서 옮기기 (항상 화면 가장자리에 붙음)
- × 를 눌러도 작업 표시줄의 숨겨진 아이콘(^)에 남음: 타이머 보이기, 오늘 목표, 설정, 앱 끄기. 숨긴 동안에도 시간은 계속 가고, 시간이 다 되면 다시 나타남
- 카운트다운, 스톱워치, 끝나면 깜빡임과 초과 시간 표시
- 오늘 목표: 여러 개 적고 ▶로 바로 시작, 또는 목표 없이 시작. 이름 수정, 끌어서 순서 바꾸기
- 오늘 집중 기록 (내 컴퓨터에만 저장, 네트워크 사용 안 함)
- 색상 5가지 + 직접 선택(목표·설정 창에도 적용), 투명도, 크기 3단계, 글꼴 2가지
- 한국어 / English

## 사용법
| 하고 싶은 것 | 방법 |
|---|---|
| 버튼 보기 | 타이머에 마우스 올리기 |
| 시간 바꾸기 | 멈춰 있을 때 숫자를 클릭하고 입력 후 Enter |
| 목표로 시작 | 목록 버튼 → 목표 줄의 ▶ |
| 목표 이름 고치기 | 이름에 마우스를 올려 클릭하고 입력 후 Enter |
| 목표 순서 바꾸기 | 목표 줄을 잡고 위아래로 끌기 |
| 타이머 숨기기 | × 버튼 |
| 숨은 타이머 찾기 | 트레이 아이콘 클릭 |
| 앱 끄기 | 트레이 아이콘 오른쪽 클릭 → 앱 끄기 |
| 깜빡임 끄기 | 숫자 클릭 |
| 옮기기 | 타이머를 끌기 |

전체화면 게임이나 일부 전체화면 앱 위에는 보이지 않을 수 있습니다.

## 직접 실행하기 (개발)
준비물: [Node.js](https://nodejs.org) 22 이상, [Rust](https://rustup.rs), Microsoft C++ Build Tools("C++를 사용한 데스크톱 개발"), WebView2(Windows 11에는 기본 포함). 자세한 내용은 [Tauri 준비 안내](https://tauri.app/start/prerequisites/)를 참고하세요.

```powershell
npm install
npm run tauri dev      # 실행
npm run tauri build    # 설치파일: src-tauri\target\release\bundle\nsis\
npm test               # 타이머 규칙 테스트
```

## 설치파일 배포 (GitHub)
`.github/workflows/build.yml`이 Windows 설치파일을 만듭니다.
- Actions 탭에서 **build → Run workflow**: 설치파일을 내려받아 시험
- `v0.1.0` 같은 태그를 올리면: Releases에 초안이 생성됨 (확인 후 게시)

## 라이선스
MIT. 글꼴 Jua, Fredoka는 SIL Open Font License를 따릅니다.
