/* ========================================
   Portfolio Manager
   프로젝트 데이터와 업로드 파일은 게시 전까지 임시 상태입니다.
======================================== */
(() => {
    "use strict";
    const $ = (id) => document.getElementById(id);
    const Git = window.PortfolioGit;
    const manager = $("manager");
    const authDialog = $("authDialog");
    const projectDialog = $("projectDialog");
    const discardDialog = $("discardDialog");
    const projectList = $("projectList");
    const detailList = $("detailList");
    const NEW_CATEGORY = "__new_category__";
    const pending = new Map();
    const allowedImages = {
        "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp",
        "image/gif": "gif", "image/avif": "avif"
    };
    const icons = {
        edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20H4V4h10M16 3l5 5-10 10-5 1 1-5Z"/></svg>',
        remove: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7"/></svg>'
    };

    let client = null;
    let baseSha = "";
    let projects = [];
    let draft = null;
    let editingId = null;
    let editorInitial = "";
    let dirty = false;
    let publishing = false;

    function element(tag, className, value) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (value !== undefined) el.textContent = value;
        return el;
    }

    function setError(id, message) {
        $(id).textContent = message || "";
        $(id).hidden = !message;
    }

    function status(message, error = false) {
        $("status").textContent = message;
        $("status").classList.toggle("is-error", error);
    }

    function markDirty() {
        dirty = true;
        $("publish").disabled = publishing;
        status("아직 게시하지 않은 변경사항이 있습니다.");
    }

    function makeButton(label, symbol, handler, disabled = false) {
        const button = element("button", "icon-button");
        button.type = "button";
        button.title = label;
        button.setAttribute("aria-label", label);
        if (icons[symbol]) button.innerHTML = icons[symbol];
        else button.textContent = symbol;
        button.disabled = disabled;
        button.addEventListener("click", handler);
        return button;
    }

    function publicAssetPath(path) {
        const normalized = typeof path === "string" ? path.replace(/^\.\//, "").replace(/^\/project\//, "") : "";
        return /^assets\//.test(normalized) && !normalized.split("/").includes("..") ? normalized : "";
    }

    function preview(target, path) {
        target.replaceChildren();
        const staged = pending.get(path);
        const asset = publicAssetPath(path);
        const src = staged?.url || (asset && baseSha
            ? "https://raw.githubusercontent.com/" + Git.OWNER + "/" + Git.REPO + "/" + baseSha + "/" + asset.split("/").map(encodeURIComponent).join("/")
            : "");
        if (!src) return;
        const image = element("img");
        image.alt = "";
        image.src = src;
        image.loading = "lazy";
        image.addEventListener("error", () => image.remove(), { once: true });
        target.append(image);
    }

    function newId() {
        return "project-" + crypto.randomUUID();
    }

    function stageImage(file, id) {
        if (!file || !allowedImages[file.type]) throw new Error("PNG, JPG, WebP, GIF, AVIF 이미지 파일만 등록할 수 있습니다.");
        if (file.size > 20 * 1024 * 1024) throw new Error("이미지는 한 장당 20MB 이하로 등록해 주세요.");
        const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 100) || "project";
        const path = "./assets/image/projects/" + safeId + "/" + crypto.randomUUID() + "." + allowedImages[file.type];
        pending.set(path, { file, url: URL.createObjectURL(file) });
        return path;
    }

    function pruneUploads() {
        const paths = new Set(projects.flatMap((p) => [p.image, ...(Array.isArray(p.images) ? p.images : [])]));
        if (draft) [draft.image, ...draft.images].forEach((path) => paths.add(path));
        for (const [path, item] of pending) {
            if (!paths.has(path)) { URL.revokeObjectURL(item.url); pending.delete(path); }
        }
    }

    function clearPending() {
        for (const item of pending.values()) URL.revokeObjectURL(item.url);
        pending.clear();
    }

    function move(array, from, to) {
        if (from === to || from < 0 || to < 0 || from >= array.length || to >= array.length) return false;
        array.splice(to, 0, array.splice(from, 1)[0]);
        return true;
    }

    function attachDrag(handle, row, index, type, callback) {
        handle.draggable = true;
        handle.addEventListener("dragstart", (event) => {
            if (publishing) { event.preventDefault(); return; }
            event.dataTransfer.setData("text/plain", type + ":" + index);
            event.dataTransfer.effectAllowed = "move";
            row.classList.add("is-dragging");
        });
        handle.addEventListener("dragend", () => row.classList.remove("is-dragging"));
        row.addEventListener("dragover", (event) => {
            if (publishing) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            row.classList.add("is-drop");
        });
        row.addEventListener("dragleave", () => row.classList.remove("is-drop"));
        row.addEventListener("drop", (event) => {
            event.preventDefault();
            row.classList.remove("is-drop");
            const data = event.dataTransfer.getData("text/plain");
            if (!data.startsWith(type + ":") || publishing) return;
            const from = Number(data.slice(type.length + 1));
            if (Number.isInteger(from)) callback(from, index);
        });
    }

    /* ========================================
       List / Project Actions
    ======================================== */

    function renderList() {
        projectList.replaceChildren();
        $("projectCount").textContent = projects.length + "개 프로젝트";
        $("empty").hidden = projects.length > 0;

        projects.forEach((project, index) => {
            const row = element("article", "project-row");
            const handle = element("span", "drag-handle", "⠿");
            handle.title = "드래그하여 순서 변경";
            handle.setAttribute("aria-hidden", "true");
            attachDrag(handle, row, index, "project", moveProject);

            const thumb = element("div", "project-thumb");
            preview(thumb, project.image);

            const info = element("div");
            const title = element("div", "project-name", project.title);
            if (project.confidential === true) title.append(element("span", "state", "대외비"));
            info.append(title, element("div", "project-sub", [project.client, project.category].filter(Boolean).join(" · ")));

            const actions = element("div", "row-actions");
            actions.append(
                makeButton("위로 이동", "↑", () => moveProject(index, index - 1), index === 0 || publishing),
                makeButton("아래로 이동", "↓", () => moveProject(index, index + 1), index === projects.length - 1 || publishing),
                makeButton("수정", "edit", () => openEditor(project.id), publishing),
                makeButton("삭제", "remove", () => deleteProject(project.id), publishing)
            );
            row.append(handle, thumb, info, actions);
            projectList.append(row);
        });
    }

    function moveProject(from, to) {
        if (publishing || !move(projects, from, to)) return;
        markDirty();
        renderList();
    }

    function deleteProject(id) {
        if (publishing) return;
        const project = projects.find((p) => p.id === id);
        if (!project || !confirm(project.title + " 프로젝트를 목록에서 삭제할까요? 저장 및 게시 후 반영됩니다. 기존 이미지 파일은 삭제되지 않습니다.")) return;
        projects = projects.filter((p) => p.id !== id);
        pruneUploads();
        markDirty();
        renderList();
    }

    /* ========================================
       Project Editor
    ======================================== */

    function renderCategories(selected) {
        const select = $("category");
        select.replaceChildren();
        select.append(new Option("카테고리 선택", ""));
        const categories = new Set(["플랫폼·서비스", "웹사이트", "편집 디자인", "AI 이미지 생성", ...projects.map((p) => p.category).filter(Boolean)]);
        if (selected) categories.add(selected);
        for (const category of categories) select.append(new Option(category, category));
        select.append(new Option("+ 새 카테고리 추가", NEW_CATEGORY));
        select.value = selected || "";
        $("newCategory").hidden = true;
        $("newCategory").required = false;
        $("newCategory").value = "";
    }

    function renderThumbnail() {
        preview($("thumbnailPreview"), draft.image);
        $("thumbnailLabel").textContent = draft.image ? "썸네일 변경" : "썸네일 업로드";
        $("removeThumbnail").hidden = !draft.image;
    }

    function renderDetails() {
        detailList.replaceChildren();
        $("detailCount").textContent = draft.images.length + "개 이미지";
        draft.images.forEach((path, index) => {
            const card = element("div", "detail-card");
            const top = element("div", "detail-top");
            top.append(element("span", "", String(index + 1)), makeButton("이미지 제거", "×", () => {
                draft.images.splice(index, 1);
                pruneUploads();
                renderDetails();
            }));
            const image = element("div", "detail-preview");
            preview(image, path);
            const controls = element("div", "detail-controls");
            const handle = element("span", "drag-handle", "⠿");
            handle.setAttribute("aria-hidden", "true");
            handle.title = "드래그하여 이미지 순서 변경";
            const moveDetail = (from, to) => { if (move(draft.images, from, to)) renderDetails(); };
            attachDrag(handle, card, index, "detail", moveDetail);
            controls.append(
                makeButton("이전 위치로 이동", "←", () => moveDetail(index, index - 1), index === 0),
                handle,
                makeButton("다음 위치로 이동", "→", () => moveDetail(index, index + 1), index === draft.images.length - 1)
            );
            card.append(top, image, controls);
            detailList.append(card);
        });
    }

    function syncConfidential() {
        const locked = $("confidential").checked;
        $("detailAdd").disabled = locked;
        $("detailFiles").disabled = locked;
        $("confidentialNote").hidden = !locked;
        $("detailNote").textContent = locked
            ? "대외비 프로젝트에는 새로운 상세 이미지를 업로드할 수 없습니다."
            : "드래그하거나 화살표로 이미지 순서를 변경할 수 있어요.";
    }

    function openEditor(id = null) {
        if (publishing) return;
        editingId = id;
        const existing = projects.find((p) => p.id === id);
        draft = existing
            ? { ...existing, images: Array.isArray(existing.images) ? existing.images.filter((v) => typeof v === "string") : [] }
            : { id: newId(), title: "", client: "", category: "", description: "", image: "", images: [], confidential: false };
        $("editTitle").textContent = existing ? "프로젝트 수정" : "프로젝트 등록";
        $("applyProject").textContent = existing ? "수정하기" : "등록하기";
        $("title").value = draft.title || "";
        $("client").value = draft.client || "";
        renderCategories(draft.category);
        $("year").value = draft.year ?? "";
        $("role").value = draft.role || "";
        $("website").value = draft.url ?? draft.website ?? "";
        $("description").value = draft.description || "";
        $("confidential").checked = draft.confidential === true;
        $("thumbnailFile").value = "";
        $("detailFiles").value = "";
        setError("projectError", "");
        renderThumbnail();
        renderDetails();
        syncConfidential();
        editorInitial = editorSnapshot();
        projectDialog.showModal();
    }

    // 실제 입력값과 이미지 상태를 함께 비교합니다.
    function editorSnapshot() {
        return JSON.stringify({
            title: $("title").value,
            client: $("client").value,
            category: $("category").value,
            newCategory: $("category").value === NEW_CATEGORY ? $("newCategory").value : "",
            year: $("year").value,
            role: $("role").value,
            website: $("website").value,
            description: $("description").value,
            confidential: $("confidential").checked,
            image: draft.image || "",
            images: draft.images
        });
    }

    function requestCloseEditor() {
        if (!draft) return;
        if (editorSnapshot() !== editorInitial) {
            if (!discardDialog.open) discardDialog.showModal();
            return;
        }
        closeEditor();
    }

    function closeEditor() {
        projectDialog.close();
        draft = null;
        editingId = null;
        editorInitial = "";
        pruneUploads();
    }

    function chooseThumbnail(file) {
        if (!draft || !file) return;
        try {
            draft.image = stageImage(file, draft.id);
            pruneUploads();
            renderThumbnail();
            setError("projectError", "");
        } catch (error) { setError("projectError", error.message); }
    }

    function addDetailFiles(files) {
        if (!draft || $("confidential").checked) return;
        try {
            // 유효하지 않은 파일이 포함되면 배열을 바꾸지 않습니다.
            for (const file of files) {
                if (!allowedImages[file.type] || file.size > 20 * 1024 * 1024) throw new Error("20MB 이하의 PNG, JPG, WebP, GIF, AVIF 이미지만 등록해 주세요.");
            }
            draft.images.push(...Array.from(files, (file) => stageImage(file, draft.id)));
            renderDetails();
            setError("projectError", "");
        } catch (error) { setError("projectError", error.message); }
    }

    function acceptDrop(zone, onFiles) {
        zone.addEventListener("dragover", (event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            zone.classList.add("is-drop");
        });
        zone.addEventListener("dragleave", () => zone.classList.remove("is-drop"));
        zone.addEventListener("drop", (event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            zone.classList.remove("is-drop");
            onFiles(event.dataTransfer.files);
        });
    }

    $("addProject").addEventListener("click", () => openEditor());
    $("closeProject").addEventListener("click", requestCloseEditor);
    $("cancelProject").addEventListener("click", requestCloseEditor);

    // 파일 선택창의 cancel 이벤트는 파일 input에서 버블링될 수 있습니다.
    // 편집 팝업은 ESC나 파일 선택 취소로 닫히지 않도록 합니다.
    projectDialog.addEventListener("cancel", (event) => {
        if (event.target === projectDialog) event.preventDefault();
    });
    for (const id of ["thumbnailFile", "detailFiles"]) {
        $(id).addEventListener("cancel", (event) => event.stopPropagation());
    }

    $("keepEditing").addEventListener("click", () => discardDialog.close());
    $("discardEditing").addEventListener("click", () => {
        discardDialog.close();
        closeEditor();
    });
    discardDialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        discardDialog.close();
    });
    $("category").addEventListener("change", () => {
        const isNew = $("category").value === NEW_CATEGORY;
        $("newCategory").hidden = !isNew;
        $("newCategory").required = isNew;
        if (isNew) $("newCategory").focus();
    });
    $("confidential").addEventListener("change", syncConfidential);
    $("thumbnailZone").addEventListener("click", () => $("thumbnailFile").click());
    $("removeThumbnail").addEventListener("click", () => {
        if (!draft) return;
        draft.image = "";
        pruneUploads();
        renderThumbnail();
    });
    $("detailAdd").addEventListener("click", () => $("detailFiles").click());
    $("thumbnailFile").addEventListener("change", (event) => {
        chooseThumbnail(event.target.files[0]);
        event.target.value = "";
    });
    $("detailFiles").addEventListener("change", (event) => {
        addDetailFiles(event.target.files);
        event.target.value = "";
    });
    acceptDrop($("thumbnailZone"), (files) => chooseThumbnail(files[0]));
    acceptDrop(detailList, addDetailFiles);
    acceptDrop($("detailAdd"), addDetailFiles);

    $("projectForm").addEventListener("submit", (event) => {
        event.preventDefault();
        if (!draft) return;
        const title = $("title").value.trim();
        const category = ($("category").value === NEW_CATEGORY ? $("newCategory").value : $("category").value).trim();
        const customer = $("client").value.trim();
        const confidential = $("confidential").checked;
        const yearText = $("year").value.trim();
        const year = /^\d{4}$/.test(yearText) ? Number(yearText) : yearText || null;
        const role = $("role").value.trim();
        const url = $("website").value.trim();
        const description = $("description").value.trim();

        if (url) {
            try {
                if (!["http:", "https:"].includes(new URL(url).protocol)) throw new Error();
            } catch {
                setError("projectError", "홈페이지 URL은 http:// 또는 https://로 시작하는 주소를 입력해 주세요.");
                return;
            }
        }

        if (!title || !customer || !category || category === NEW_CATEGORY) { setError("projectError", "프로젝트명, 클라이언트, 카테고리를 입력해 주세요."); return; }
        if (confidential && draft.images.some((path) => pending.has(path))) {
            setError("projectError", "대외비 프로젝트에는 새로운 상세 이미지를 등록할 수 없습니다. 업로드한 상세 이미지를 제거해 주세요.");
            return;
        }
        Object.assign(draft, { title, client: customer, category, year, role, url, description, confidential });
        const index = projects.findIndex((p) => p.id === editingId);
        if (index === -1) projects.push(draft);
        else projects[index] = draft;
        closeEditor();
        markDirty();
        renderList();
    });

    /* ========================================
       Authentication / Publish
    ======================================== */

    authDialog.addEventListener("cancel", (event) => event.preventDefault());

    $("authForm").addEventListener("submit", async (event) => {
        event.preventDefault();
        const token = $("token").value.trim();
        if (!token) return;
        $("login").disabled = true;
        $("token").disabled = true;
        setError("authError", "");
        try {
            const candidate = Git.createClient(token);
            const result = await candidate.load();
            client = candidate;
            baseSha = result.sha;
            projects = result.projects;
            $("account").textContent = result.login + " · " + Git.REPO;
            $("token").value = "";
            authDialog.close();
            manager.hidden = false;
            renderList();
            status("프로젝트를 불러왔습니다.");
        } catch (error) {
            setError("authError", error.message || "인증에 실패했습니다.");
        } finally {
            $("login").disabled = false;
            $("token").disabled = false;
        }
    });

    $("logout").addEventListener("click", () => {
        if (publishing) return;
        if (dirty && !confirm("게시하지 않은 변경사항이 사라집니다. 로그아웃할까요?")) return;
        client = null;
        baseSha = "";
        projects = [];
        dirty = false;
        clearPending();
        manager.hidden = true;
        projectList.replaceChildren();
        $("token").value = "";
        $("publish").disabled = true;
        setError("authError", "");
        authDialog.showModal();
        $("token").focus();
    });

    $("publish").addEventListener("click", async () => {
        if (!client || !dirty || publishing) return;
        if (!confirm("현재 프로젝트 목록과 등록된 이미지를 GitHub에 게시할까요?")) return;
        const files = new Map();
        for (const project of projects) {
            const paths = [project.image, ...(Array.isArray(project.images) ? project.images : [])];
            if (project.confidential === true && paths.slice(1).some((path) => pending.has(path))) {
                status("대외비 프로젝트의 새 상세 이미지를 먼저 제거해 주세요.", true);
                return;
            }
            for (const path of paths) if (pending.has(path)) files.set(publicAssetPath(path), pending.get(path).file);
        }
        publishing = true;
        $("publish").disabled = true;
        $("addProject").disabled = true;
        $("logout").disabled = true;
        renderList();
        status("저장 중");
        try {
            baseSha = await client.publish(baseSha, projects, files, status);
            projects = projects.map((project, index) => ({ ...project, order: (index + 1) * 10 }));
            clearPending();
            dirty = false;
            status("GitHub에 저장했습니다. Pages 배포가 끝난 뒤 홈페이지를 새로고침해 주세요.");
        } catch (error) {
            status(error.message || "저장에 실패했습니다.", true);
        } finally {
            publishing = false;
            $("publish").disabled = !dirty;
            $("addProject").disabled = false;
            $("logout").disabled = false;
            renderList();
        }
    });

    window.addEventListener("beforeunload", (event) => {
        if (dirty || publishing || draft) { event.preventDefault(); event.returnValue = ""; }
    });

    // 정적 페이지는 누구나 내려받을 수 있지만, 관리 목록과 쓰기 기능은 인증 후에만 사용합니다.
    authDialog.showModal();
})();
