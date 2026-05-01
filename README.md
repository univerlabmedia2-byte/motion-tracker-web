# Motion Interface

웹캠으로 손을 인식해 파티클을 조종하는 인터랙티브 인터페이스. 우측 상단에 파일 시스템 그래프 미니맵이 표시됩니다.

## 기술 스택

- **p5.js** — 캔버스 렌더링
- **ml5.js (HandPose)** — 손 21개 랜드마크 실시간 추적
- **Express** — 파일 시스템 API 서버
- **MediaPipe** — ml5.js 내부 손 인식 모델

## 실행

```bash
npm install
node server.js
```

브라우저에서 `http://localhost:8080` 접속, 웹캠 권한 허용.

## 인터랙션

| 입력 | 동작 |
|---|---|
| 손 가까이 | 파티클이 밝아지고 커짐 |
| 핀치 좁히기 | 파티클을 끌어당김 |
| 핀치 벌리기 | 파티클을 밀어냄 |
| 우측 상단 그래프 클릭 | 폴더 탐색 |

## 영감

- [@the.poet.engineer](https://www.instagram.com/the.poet.engineer/) — TouchDesigner + MediaPipe 핸드 트래킹 작품
