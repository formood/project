# Portfolio Manager

기존 포트폴리오에 관리자 페이지를 추가하는 패치입니다.

## 최초 적용

1. 압축을 풀고 `admin/` 폴더를 기존 저장소의 루트(index.html이 있는 위치)에 복사합니다.
2. 커밋하고 GitHub의 main 브랜치에 push 합니다.
3. 기존 GitHub Pages 주소 뒤에 `/admin/`을 붙여 접속합니다.

기존 프로젝트의 Git 설정을 기준으로 **formood/project, main**을 사용합니다.
저장소 또는 브랜치가 달라졌다면 관리자 폴더의 github.js 상단 OWNER, REPO, BRANCH를 수정해야 합니다.
포트폴리오 공개 페이지의 HTML/CSS/JS 및 data/projects.js는 이 패치로 교체되지 않습니다.

## GitHub 토큰 발급

https://github.com/settings/personal-access-tokens/new

- Token name: Portfolio Manager
- Expiration: 원하는 만료기간 (예: 90일)
- Resource owner: formood
- Repository access: Only select repositories → project
- Repository permissions: Contents → Read and write
- Metadata: 자동 Read 권한
- 다른 권한은 필요하지 않습니다.

발급한 토큰을 관리자 인증 팝업에 입력합니다.
토큰 값을 이 문서, 코드, Git 저장소, 채팅에 넣지 마세요.

토큰은 현재 관리자 탭 메모리에만 보관하며 새로고침/로그아웃 시 다시 입력해야 합니다.
관리자 페이지의 HTML 자체는 정적 사이트이므로 공개되어 있지만, formood 계정으로 인증되어야 프로젝트 관리 UI가 표시되며 GitHub가 수정 요청의 권한을 검증합니다.
읽기 전용 토큰으로 인증이 가능하더라도 실제 게시 요청은 GitHub에서 거절됩니다.
실제 비밀 또는 기밀 자료는 공개 GitHub 저장소에 저장하지 마세요.

## 사용

- 프로젝트 목록의 + 프로젝트 등록 또는 수정 버튼을 사용합니다.
- 카테고리는 현재 항목에서 선택하거나 + 새 카테고리 추가를 선택합니다.
- 이미지 파일을 선택하거나 드래그해서 등록합니다. PNG, JPG, WebP, GIF, AVIF 지원, 한 장 최대 20MB.
- 프로젝트 목록과 상세 이미지 순서는 드래그 또는 방향 버튼으로 변경합니다.
- 대외비를 ON으로 설정하면 새 상세 이미지 업로드가 비활성화됩니다. 기존 공개 파일은 그대로 남으므로 실제 기밀 자료를 별도 관리해야 합니다.
- 등록하기/수정하기는 임시 목록을 수정합니다. 실제 반영은 목록 하단 저장 및 게시를 눌러야 합니다.
- 게시 시 목록 순서에 따라 order 값은 10, 20, 30...으로 다시 부여되며 배열 자체도 순서대로 저장됩니다.
- 현재 GitHub 데이터의 나머지 필드는 유지합니다.
- 프로젝트 삭제는 데이터 목록에서 제거합니다. 기존 이미지 파일은 자동으로 삭제하지 않습니다.
- 게시 시 데이터 및 새 이미지들을 한 Git 커밋으로 반영합니다. Pages 배포 완료 후 새로고침하면 확인할 수 있습니다.
- 기존 로컬 VS Code에서 다시 작업할 때에는 먼저 git pull로 변경사항을 받아 주세요.

## 데이터 형식 및 오류

data/projects.js는 기존과 같이 window.PORTFOLIO_PROJECTS = [ ... ]; 형태를 사용합니다.
객체는 JSON 문법에 맞게 큰따옴표를 사용해야 합니다. 일반적인 주석 및 후행 쉼표는 허용합니다.
데이터를 읽을 때 임의의 JavaScript를 실행하지 않습니다.

접속 후 다른 작업에서 브랜치를 수정한 경우 저장 시 충돌을 표시하고 강제로 덮어쓰지 않습니다.
토큰이 만료되거나 브랜치 보호 설정으로 직접 쓰기가 금지되어도 저장할 수 없습니다.
접속/게시 기능은 실제 토큰 없이 모의 API로 테스트했습니다. 브라우저 렌더링 및 실계정 배포는 적용 후 확인해야 합니다.
