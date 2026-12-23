# AHNSOHYUN — Projects

아카이브형 포트폴리오 (프로젝트 상세 이미지 뷰어 버전)

## 1. 실행 및 기존 프로젝트에 적용

압축 내부 파일을 기존 Git 프로젝트 루트(index.html이 있는 위치)에 복사합니다.
.git 폴더와 사용자가 추가한 이력서 파일은 덮어쓰거나 삭제하지 않습니다.
VS Code Live Server에서 index.html을 실행합니다.

기존 프로젝트에 덮어쓰는 방식은 이전 파일을 자동 삭제하지 않으므로, 아래 파일은 기존 프로젝트에서도 삭제해 주세요.

- assets/pdf/korfin.pdf
- assets/pdf/inis.pdf
- assets/pdf/gongsil.pdf
- viewer.html
- css/viewer.css
- js/viewer.js

기존에 별도로 추가한 프로젝트 PDF가 있다면 함께 정리합니다.
assets/pdf/resume.pdf는 이력서 다운로드용이므로 유지합니다.
위 삭제 대상은 새 ZIP에 포함되어 있지 않습니다.

## 2. 프로젝트 상세 이미지 등록

프로젝트별 폴더에 이미지를 저장합니다.

    assets/image/
    ├── dream-thumb.png
    ├── inis-thumb.png
    ├── korfin-thumb.png
    ├── gongsil-thumb.png
    └── projects/
        ├── dream/
        ├── inis/
        ├── korfin/
        └── gongsil/

예: 방과후드림 상세 이미지를 assets/image/projects/dream/에
01.webp, 02.webp, 03.webp 등으로 저장합니다.
PNG, JPG, WebP 등 브라우저에서 지원하는 이미지 형식을 사용할 수 있습니다.

data/projects.json에서 해당 프로젝트의 images 배열만 아래와 같이 수정합니다.

```json
{
    "id": "dream",
    "title": "방과후드림",
    "client": "교육부",
    "description": "방과후드림 통합 관리 플랫폼 구축",
    "category": "플랫폼·서비스",
    "image": "./assets/image/dream-thumb.png",
    "year": 2026,
    "images": [
        "./assets/image/projects/dream/01.webp",
        "./assets/image/projects/dream/02.webp",
        "./assets/image/projects/dream/03.webp"
    ]
}
```

- images 배열의 순서대로 상세 팝업에 표시됩니다. 파일명으로 자동 정렬하지 않습니다.
- 이미지 사이 간격은 없고, 원본 가로세로 비율을 유지합니다.
- 등록되지 않았을 때에는 카드 클릭 시 상세 이미지 미등록 안내가 표시됩니다.
- 팝업은 닫기 버튼이나 ESC로 닫을 수 있고 원래 목록의 검색 및 필터 상태를 유지합니다.
- 실제 상세 이미지가 전달되지 않아 모든 프로젝트의 images 배열은 비워 두었습니다.
- 공실투데이 연도는 확인되지 않아 null로 처리했습니다. 확인 후 숫자를 입력해 주세요.
- 프로젝트를 추가할 때는 고유 id를 사용합니다. JSON 배열 앞쪽이 최신 등록 프로젝트입니다.
- description은 검색에만 사용하며 카드에는 노출하지 않습니다.
- 카테고리 및 프로젝트 수는 데이터에 따라 자동 생성됩니다.

## 3. 이력서 다운로드

assets/pdf/resume.pdf에 실제 이력서 파일을 저장하면 우하단 FAB에서 다운로드합니다.
프로젝트 PDF만 삭제했으며 이력서 다운로드 기능은 유지됩니다.

## 4. 반응형 및 디자인

- 라이트 모드 고정, 관리자 페이지 및 상단 메뉴 없음
- 상단 로고와 검색창, Projects 타이틀
- 240px 사이드바, 카테고리 18px / 선택 행 48px 이상
- 데스크톱 3열 (1280px 이상), 태블릿 2열, 모바일 1열 (600px 이하)
- 썸네일 비율 PC 16:10, 모바일 3:2 (cover)
- 썸네일 하단 정보: 프로젝트명과 카테고리 왼쪽, 클라이언트명과 연도 오른쪽
- 상세 이미지는 최대 가로 1440px, 모바일에서는 화면 전체 너비
- 이력서 FAB, 상단 이동, 저작권 연도 자동 갱신 유지

이미지는 웹서버에 공개되는 파일이므로 다운로드나 캡처 자체를 완전히 차단할 수 없습니다.
