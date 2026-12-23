/* ========================================
   Project Archive
======================================== */

document.addEventListener("DOMContentLoaded", () => {
    initArchive(initProjectDetail());
    initResumeDownload();
});

function initArchive(openDetail) {
    const grid = document.getElementById("workGrid");
    const filters = document.getElementById("categoryFilters");
    const count = document.getElementById("projectCount");
    const search = document.getElementById("projectSearch");
    const sort = document.getElementById("projectSort");
    const empty = document.getElementById("emptyState");

    if (!grid) return;

    const projects = window.PORTFOLIO_PROJECTS;
    let activeCategory = "전체";

    // 일반 스크립트로 데이터를 읽어 웹 서버 없이도 목록을 표시합니다.
    if (!Array.isArray(projects)) {
        count.textContent = "프로젝트 목록을 불러오지 못했습니다.";
        empty.hidden = false;
        empty.textContent = "data/projects.js 파일 및 데이터 형식을 확인해 주세요.";
        return;
    }

    function renderFilters() {
        const source = projects;
        const categories = ["전체", ...new Set(projects.map((project) => project.category))];

        filters.replaceChildren();

        categories.forEach((category) => {
            const button = document.createElement("button");
            const label = document.createElement("span");
            const total = document.createElement("span");

            button.type = "button";
            button.className = "category-button";
            button.setAttribute("aria-pressed", String(activeCategory === category));
            label.textContent = category;
            total.className = "category-button__count";
            total.textContent = category === "전체"
                ? source.length
                : source.filter((project) => project.category === category).length;

            button.append(label, total);
            button.addEventListener("click", () => {
                activeCategory = category;
                render();
                filters.querySelector('[aria-pressed="true"]')?.focus();
            });
            filters.append(button);
        });
    }

    function render() {
        const query = search.value.trim().toLocaleLowerCase();
        const visible = projects.filter((project) => {
            const matchesCategory = activeCategory === "전체" || project.category === activeCategory;
            const matchesQuery = [project.title, project.client, project.description, project.category, project.year]
                .join(" ").toLocaleLowerCase().includes(query);

            return matchesCategory && matchesQuery;
        });

        // order가 지정된 프로젝트를 우선 표시하고, 나머지는 배열 순서를 유지합니다.
        const rank = (project) => Number.isFinite(project.order) ? project.order : Number.MAX_SAFE_INTEGER;
        visible.sort((a, b) => rank(a) - rank(b));
        if (sort.value === "oldest") visible.reverse();
        if (sort.value === "name") visible.sort((a, b) => a.title.localeCompare(b.title, "ko"));

        renderFilters();
        count.textContent = visible.length + "개 프로젝트";
        grid.replaceChildren(...visible.map((project) => createCard(project)));
        empty.hidden = visible.length > 0;
        empty.textContent = "조건에 맞는 프로젝트가 없습니다.";
    }

    /* ========================================
       Project Card
    ======================================== */

    function createCard(project) {
        const isConfidential = project.confidential === true;
        const card = document.createElement("article");
        card.className = isConfidential ? "work work--confidential" : "work";

        const visual = document.createElement("div");
        visual.className = "work__visual";

        function showPlaceholder() {
            if (isConfidential) return;
            const placeholder = document.createElement("span");
            placeholder.className = "work__placeholder";
            placeholder.textContent = "썸네일 미등록";
            visual.append(placeholder);
        }

        // 대외비 프로젝트의 썸네일에는 공개 가능한 이미지만 사용합니다.
        if (project.image) {
            const image = document.createElement("img");
            image.alt = project.title + " 프로젝트 썸네일";
            image.loading = "lazy";
            image.decoding = "async";
            image.draggable = false;
            image.addEventListener("error", () => {
                image.remove();
                showPlaceholder();
            }, { once: true });
            visual.append(image);
            image.src = project.image;
        } else {
            showPlaceholder();
        }

        if (isConfidential) {
            const overlay = document.createElement("div");
            overlay.className = "work__confidential";

            // 고정 SVG 아이콘 (사용자 입력을 HTML에 삽입하지 않습니다).
            overlay.innerHTML = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/></svg>';

            const message = document.createElement("span");
            message.textContent = "대외비 문서입니다.";
            overlay.append(message);
            visual.append(overlay);
        }

        const info = document.createElement("div");
        info.className = "work__info";

        const identity = document.createElement("div");
        identity.className = "work__identity";

        const heading = document.createElement("h2");

        // 대외비 카드는 링크와 버튼을 생성하지 않습니다.
        if (isConfidential) {
            heading.textContent = project.title;
        } else {
            const link = document.createElement("button");
            link.type = "button";
            link.className = "work__link";
            link.textContent = project.title;
            link.setAttribute("aria-label", project.title + " 프로젝트 상세 보기");
            link.setAttribute("aria-haspopup", "dialog");
            link.addEventListener("click", () => openDetail(project, link));
            heading.append(link);
        }

        identity.append(heading);

        // 클라이언트와 카테고리를 같은 회색 칩으로 표시합니다.
        const meta = document.createElement("div");
        meta.className = "work__meta";

        if (project.client) {
            const client = document.createElement("span");
            client.className = "work__chip";
            client.textContent = project.client;
            meta.append(client);
        }

        if (project.category) {
            const category = document.createElement("span");
            category.className = "work__chip";
            category.textContent = project.category;
            meta.append(category);
        }

        info.append(identity, meta);
        card.append(visual, info);
        return card;
    }

    document.getElementById("searchForm").addEventListener("submit", (event) => event.preventDefault());
    search.addEventListener("input", render);
    sort.addEventListener("change", render);
    render();
}


/* ========================================
   Project Detail / Image Viewer
======================================== */

function initProjectDetail() {
    const dialog = document.getElementById("projectDetail");
    const title = document.getElementById("detailTitle");
    const close = document.getElementById("detailClose");
    const scrollArea = document.getElementById("detailScroll");
    const gallery = document.getElementById("detailImages");
    let trigger = null;

    close.addEventListener("click", () => dialog.close());

    // ESC 닫기(기본 dialog 동작)도 같은 정리 절차를 사용합니다.
    dialog.addEventListener("close", () => {
        document.documentElement.classList.remove("is-detail-open");
        gallery.replaceChildren();
        trigger?.focus({ preventScroll: true });
        trigger = null;
    });

    function createMessage(message) {
        const text = document.createElement("p");
        text.className = "project-detail__message";
        text.textContent = message;
        return text;
    }

    return function openDetail(project, button) {
        if (dialog.open || project.confidential === true) return;

        trigger = button;
        title.textContent = project.title;
        gallery.replaceChildren();

        const images = Array.isArray(project.images)
            ? project.images.filter((path) => typeof path === "string" && path.trim())
            : [];

        if (images.length === 0) {
            gallery.append(createMessage("상세 이미지가 아직 등록되지 않았습니다."));
        } else {
            // images 배열에 작성한 순서를 그대로 사용합니다. 파일명 정렬은 하지 않습니다.
            images.forEach((path, index) => {
                const image = document.createElement("img");
                image.className = "project-detail__image";
                image.alt = project.title + " 상세 이미지 " + (index + 1);
                image.loading = index === 0 ? "eager" : "lazy";
                image.decoding = "async";
                image.draggable = false;
                image.addEventListener("error", () => {
                    image.replaceWith(createMessage("상세 이미지 " + (index + 1) + "을 불러오지 못했습니다."));
                }, { once: true });
                gallery.append(image);
                image.src = path;
            });
        }

        document.documentElement.classList.add("is-detail-open");
        dialog.showModal();
        scrollArea.scrollTop = 0;
        close.focus({ preventScroll: true });
    };
}


/* ========================================
   Resume Download
======================================== */

function initResumeDownload() {
    const button = document.getElementById("resumeDownload");

    if (!button) return;

    button.addEventListener("click", async (event) => {
        // 로컬 파일 실행에서는 브라우저의 기본 다운로드 기능을 사용합니다.
        if (window.location.protocol === "file:") return;

        event.preventDefault();

        try {
            const response = await fetch(button.href, { method: "HEAD", cache: "no-store" });
            const contentType = response.headers.get("content-type") || "";

            if (!response.ok || contentType.includes("text/html")) {
                throw new Error("Resume PDF not found.");
            }

            const download = document.createElement("a");
            download.href = button.href;
            download.download = "resume.pdf";
            document.body.append(download);
            download.click();
            download.remove();
        } catch {
            window.alert("이력서 파일이 아직 등록되지 않았습니다.");
        }
    });
}
