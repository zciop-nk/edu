# Architecture Explorer · Advanced RAG
수강생 중심 학습 UX 실험 브랜치. 튜터님의 공개 데이터를 그대로 활용하며 실제 API·DB·LLM을 실행하지 않는다.
## 기능
기존 탐색기, 시계열, 기술 블록, 모드 비교, 새 창 동기화, 미션, 용어 사전, 지식지도, 메모.
학습 지원: 방금 놓쳤어요 / 처음부터 따라 배우기 / AI에게 질문 / 현재 흐름 한눈에. 공식 데이터 기반 현재·직전·다음 연결, 입력/출력, 비교 막대와 질문 프롬프트를 제공한다. 질문 자동 전송 없음.
## 실행
python -m http.server 8000 (http://localhost:8000)
node --test tests/study.test.cjs
## 구조
index.html, app.js, style.css: 기존 탐색기.
study.js, study.css: 독립 학습 지원 레이어.
gloss.js, kmap.js: 용어 및 지식지도.
docs/STUDENT_LEARNING_UX.md: 설계 원칙, 검증 기준.
원본: https://github.com/GilbertMoon/ai-agent-practice/tree/main/architecture
