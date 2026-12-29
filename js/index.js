/* ========================================
   Project Archive
======================================== */

document.addEventListener("DOMContentLoaded", () => {
    initArchive(initProjectDetail());
    initResumeDownload();
});

/* ========================================
   Category Labels
======================================== */

const CATEGORY_LABELS = new Map([
    ["플랫폼·서비스", "PLATFORM & SERVICE"],
    ["웹사이트", "WEBSITE"],
    ["편집 디자인", "EDITORIAL"],
    ["AI 이미지 생성", "AI IMAGE"],
    ["AI 이미지", "AI IMAGE"]
]);

function categoryLabel(value) {
    return CATEGORY_LABELS.get(value) || String(value || "").toUpperCase();
}

function categoryKey(value) {
    // 기존 AI 이미지 / AI 이미지 생성 데이터가 함께 있어도 탭은 하나로 묶습니다.
    return value === "AI 이미지" ? "AI 이미지 생성" : value;
}

function initArchive(openDetail) {
    const grid = document.getElementById("workGrid");
    const filters = document.getElementById("categoryFilters");
    const count = document.getElementById("projectCount");
    const search = document.getElementById("projectSearch");
    const sort = document.getElementById("projectSort");
    const empty = document.getElementById("emptyState");

    if (!grid) return;

    const allProjects = window.PORTFOLIO_PROJECTS;
    const projects = Array.isArray(allProjects) ? allProjects.filter((project) => project.visible !== false) : allProjects;
    let activeCategory = "전체";

    // 일반 스크립트로 데이터를 읽어 웹 서버 없이도 목록을 표시합니다.
    if (!Array.isArray(projects)) {
        count.textContent = "프로젝트 목록을 불러오지 못했습니다.";
        empty.hidden = false;
        empty.textContent = "data/projects.js 파일 및 데이터 형식을 확인해 주세요.";
        return;
    }

    function renderFilters() {
        const categories = [...new Set([
            "플랫폼·서비스", "웹사이트", "편집 디자인", "AI 이미지 생성",
            ...projects.map((project) => categoryKey(project.category)).filter(Boolean)
        ])];
        filters.replaceChildren();

        ["전체", ...categories].forEach((category, index, items) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "category-button";
            button.setAttribute("aria-pressed", String(activeCategory === category));
            button.textContent = category === "전체" ? "ALL WORKS" : categoryLabel(category);
            if (index < items.length - 1) {
                const comma = document.createElement("span");
                comma.setAttribute("aria-hidden", "true");
                comma.textContent = ",";
                button.append(comma);
            }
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
            const matchesCategory = activeCategory === "전체" || categoryKey(project.category) === activeCategory;
            const matchesQuery = [project.title, project.client, project.description, project.category, categoryLabel(project.category), project.year, project.role]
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
        grid.replaceChildren(...visible.map((project, index) => createCard(project, index)));
        empty.hidden = visible.length > 0;
        empty.textContent = "조건에 맞는 프로젝트가 없습니다.";
    }

    /* ========================================
       Project Card
    ======================================== */

    function createCard(project, index) {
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
            image.loading = index < 2 ? "eager" : "lazy";
            if (index === 0) image.fetchPriority = "high";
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

        info.append(heading);
        if (project.client) {
            const client = document.createElement("span");
            client.className = "work__client";
            client.textContent = project.client;
            info.append(client);
        }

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
    const category = document.getElementById("detailCategory");
    const meta = document.getElementById("detailMeta");
    const description = document.getElementById("detailDescription");
    const close = document.getElementById("detailClose");
    const expand = document.getElementById("detailExpand");
    const scrollArea = document.getElementById("detailScroll");
    const gallery = document.getElementById("detailImages");
    let trigger = null;
    let closeTimer;

    function setExpanded(value) {
        dialog.classList.toggle("is-expanded", value);
        expand.setAttribute("aria-pressed", String(value));
        expand.setAttribute("aria-label", value ? "기본 패널 크기로 복원" : "전체 화면 확대");
    }

    expand.addEventListener("click", () => setExpanded(!dialog.classList.contains("is-expanded")));

    function closeDetail() {
        if (!dialog.open || dialog.classList.contains("is-closing")) return;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            dialog.close();
            return;
        }
        dialog.classList.add("is-closing");
        closeTimer = window.setTimeout(() => {
            if (dialog.open) dialog.close();
        }, 320);
    }

    close.addEventListener("click", closeDetail);
    dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        closeDetail();
    });

    dialog.addEventListener("close", () => {
        window.clearTimeout(closeTimer);
        dialog.classList.remove("is-closing");
        setExpanded(false);
        document.documentElement.classList.remove("is-detail-open");
        document.documentElement.style.removeProperty("--archive-scrollbar-width");
        gallery.replaceChildren();
        trigger?.focus({ preventScroll: true });
        trigger = null;
    });

    function safeWebsite(value) {
        try {
            const url = new URL(String(value || "").trim());
            return ["http:", "https:"].includes(url.protocol) ? url : null;
        } catch {
            return null;
        }
    }

    function renderMetadata(project) {
        category.hidden = !project.category;
        category.textContent = categoryLabel(project.category);
        meta.replaceChildren();

        function addRow(label, value, link = null) {
            if (value === null || value === undefined || !String(value).trim()) return;
            const row = document.createElement("div");
            const term = document.createElement("dt");
            const definition = document.createElement("dd");
            term.textContent = label;
            if (link) {
                const anchor = document.createElement("a");
                anchor.href = link.href;
                anchor.target = "_blank";
                anchor.rel = "noopener noreferrer";
                anchor.textContent = link.hostname + " ↗";
                definition.append(anchor);
            } else {
                definition.textContent = String(value);
            }
            row.append(term, definition);
            meta.append(row);
        }

        addRow("Client", project.client);
        addRow("Year", project.year);
        addRow("Role", project.role);
        const website = safeWebsite(project.url ?? project.website);
        if (website) addRow("Website", website.href, website);
        meta.hidden = !meta.children.length;
        description.textContent = typeof project.description === "string" ? project.description.trim() : "";
        description.hidden = !description.textContent;
    }

    function createMessage(message) {
        const text = document.createElement("p");
        text.className = "project-detail__message";
        text.textContent = message;
        return text;
    }

    return function openDetail(project, button) {
        if (dialog.open || project.confidential === true || project.visible === false) return;

        trigger = button;
        title.textContent = project.title;
        renderMetadata(project);
        setExpanded(false);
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

        const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
        document.documentElement.style.setProperty("--archive-scrollbar-width", scrollbarWidth + "px");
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
