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
    let optimizing = false;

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

    function stageImage(file, id, optimization = null) {
        if (!file || !allowedImages[file.type]) throw new Error("PNG, JPG, WebP, GIF, AVIF 이미지 파일만 등록할 수 있습니다.");
        if (file.size > 20 * 1024 * 1024) throw new Error("이미지는 한 장당 20MB 이하로 등록해 주세요.");
        const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 100) || "project";
        const path = "./assets/image/projects/" + safeId + "/" + crypto.randomUUID() + "." + allowedImages[file.type];
        pending.set(path, { file, optimization, url: URL.createObjectURL(file) });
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
            if (publishing || optimizing) { event.preventDefault(); return; }
            event.dataTransfer.setData("text/plain", type + ":" + index);
            event.dataTransfer.effectAllowed = "move";
            row.classList.add("is-dragging");
        });
        handle.addEventListener("dragend", () => row.classList.remove("is-dragging"));
        row.addEventListener("dragover", (event) => {
            if (publishing || optimizing) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            row.classList.add("is-drop");
        });
        row.addEventListener("dragleave", () => row.classList.remove("is-drop"));
        row.addEventListener("drop", (event) => {
            event.preventDefault();
            row.classList.remove("is-drop");
            const data = event.dataTransfer.getData("text/plain");
            if (!data.startsWith(type + ":") || publishing || optimizing) return;
            const from = Number(data.slice(type.length + 1));
            if (Number.isInteger(from)) callback(from, index);
        });
    }

    /* ========================================
       List / Project Actions
    ======================================== */

    function createVisibility(project) {
        const control = element("div", "visibility-control");
        const state = element("span", "visibility-label", project.visible === false ? "미노출" : "노출");
        const label = element("label", "switch");
        const checkbox = element("input");
        checkbox.type = "checkbox";
        checkbox.setAttribute("role", "switch");
        checkbox.setAttribute("aria-label", project.title + " 노출 여부");
        checkbox.checked = project.visible !== false;
        checkbox.disabled = publishing || optimizing;
        checkbox.addEventListener("change", async () => {
            if (publishing || optimizing) return;
            const hadUnsaved = dirty;
            project.visible = checkbox.checked;
            markDirty();
            renderList();
            // If edits are already staged, do not silently publish them.
            if (!hadUnsaved) await publishChanges(false);
            else status("노출 설정을 변경했습니다. 기존 변경사항과 함께 저장 및 게시해 주세요.");
        });
        label.append(checkbox, element("span"));
        control.append(state, label);
        return control;
    }

    function renderList() {
        projectList.replaceChildren();
        const shown = projects.filter((project) => project.visible !== false).length;
        $("projectCount").textContent = "전체 " + projects.length + "개 · 노출 " + shown + "개 · 미노출 " + (projects.length - shown) + "개";
        $("empty").hidden = projects.length > 0;

        projects.forEach((project, index) => {
            const row = element("article", "project-row");
            row.classList.toggle("is-hidden", project.visible === false);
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
                createVisibility(project),
                makeButton("위로 이동", "↑", () => moveProject(index, index - 1), index === 0 || publishing || optimizing),
                makeButton("아래로 이동", "↓", () => moveProject(index, index + 1), index === projects.length - 1 || publishing || optimizing),
                makeButton("수정", "edit", () => openEditor(project.id), publishing || optimizing),
                makeButton("삭제", "remove", () => deleteProject(project.id), publishing || optimizing)
            );
            row.append(handle, thumb, info, actions);
            projectList.append(row);
        });
    }

    function moveProject(from, to) {
        if (publishing || optimizing || !move(projects, from, to)) return;
        markDirty();
        renderList();
    }

    function deleteProject(id) {
        if (publishing || optimizing) return;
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

    function formatSize(bytes) {
        return bytes >= 1024 * 1024 ? (bytes / (1024 * 1024)).toFixed(1) + "MB" : Math.max(1, Math.round(bytes / 1024)) + "KB";
    }

    function optimizationMessage(path) {
        const item = pending.get(path);
        const result = item?.optimization;
        if (!result) return "";
        if (result.mode === "original") return formatSize(item.file.size) + " · " + result.reason;
        return result.width + " × " + result.height + " · " + formatSize(result.originalSize) + " → " + formatSize(item.file.size) + " · " + (result.mode === "lossless" ? "무손실 WebP" : "WebP 95%");
    }

    function renderThumbnail() {
        preview($("thumbnailPreview"), draft.image);
        $("thumbnailLabel").textContent = draft.image ? "썸네일 변경" : "썸네일 업로드";
        $("removeThumbnail").hidden = !draft.image;
        const message = optimizationMessage(draft.image);
        $("thumbnailOptimization").textContent = message;
        $("thumbnailOptimization").hidden = !message;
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
            const message = optimizationMessage(path);
            if (message) card.append(element("p", "image-optimization muted", message));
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
        if (publishing || optimizing) return;
        editingId = id;
        const existing = projects.find((p) => p.id === id);
        draft = existing
            ? { ...existing, images: Array.isArray(existing.images) ? existing.images.filter((v) => typeof v === "string") : [] }
            : { id: newId(), title: "", client: "", category: "", description: "", image: "", images: [], confidential: false, visible: true };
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
        if (!draft || optimizing) return;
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

    function setEditorBusy(value, message = "") {
        optimizing = value;
        for (const id of ["thumbnailZone", "thumbnailFile", "removeThumbnail", "applyProject", "closeProject", "cancelProject", "confidential"]) {
            $(id).disabled = value;
        }
        detailList.inert = value;
        $("imageProgress").textContent = message;
        $("imageProgress").hidden = !value;
        syncConfidential();
        if (value) {
            $("detailAdd").disabled = true;
            $("detailFiles").disabled = true;
        }
    }

    async function chooseThumbnail(file) {
        if (!draft || !file || optimizing) return;
        setEditorBusy(true, "썸네일 최적화 중…");
        try {
            if (!allowedImages[file.type] || file.size > 20 * 1024 * 1024) throw new Error("20MB 이하의 PNG, JPG, WebP, GIF, AVIF 이미지만 등록해 주세요.");
            const result = await window.PortfolioImages.optimize(file, "thumbnail");
            draft.image = stageImage(result.file, draft.id, result);
            pruneUploads();
            renderThumbnail();
            setError("projectError", "");
        } catch (error) { setError("projectError", error.message); }
        finally { setEditorBusy(false); }
    }

    async function addDetailFiles(files) {
        if (!draft || optimizing || $("confidential").checked) return;
        const selected = Array.from(files);
        if (!selected.length) return;
        setEditorBusy(true, "상세 이미지 최적화 중…");
        try {
            for (const file of selected) {
                if (!allowedImages[file.type] || file.size > 20 * 1024 * 1024) throw new Error("20MB 이하의 PNG, JPG, WebP, GIF, AVIF 이미지만 등록해 주세요.");
            }
            const paths = [];
            for (const [index, file] of selected.entries()) {
                $("imageProgress").textContent = "상세 이미지 최적화 중 " + (index + 1) + "/" + selected.length;
                const result = await window.PortfolioImages.optimize(file, "detail");
                paths.push(stageImage(result.file, draft.id, result));
            }
            draft.images.push(...paths);
            renderDetails();
            setError("projectError", "");
        } catch (error) { pruneUploads(); setError("projectError", error.message); }
        finally { setEditorBusy(false); }
    }

    /* Existing files: stage only smaller verified copies, preserve original paths on failure. */
    async function optimizeExisting() {
        if (!client || optimizing || publishing || draft) return;
        if (!confirm("기존 PNG/JPG 이미지를 원본 해상도로 최적화할까요? 상세 이미지는 무손실이며, 원본 파일은 삭제하지 않습니다. 저장 및 게시 후 적용됩니다.")) return;
        const tasks = [];
        for (const project of projects) {
            if (project.image) tasks.push({ project, kind: "thumbnail", path: project.image });
            if (project.confidential !== true && Array.isArray(project.images)) {
                project.images.forEach((path, index) => tasks.push({ project, kind: "detail", path, index }));
            }
        }
        const candidates = tasks.filter(({ path }) => publicAssetPath(path) && /\.(png|jpe?g)$/i.test(path) && !pending.has(path));
        if (!candidates.length) { status("최적화할 기존 PNG/JPG 이미지가 없습니다."); return; }
        optimizing = true;
        for (const id of ["addProject", "logout", "publish", "optimizeExisting"]) $(id).disabled = true;
        renderList();
        let changed = 0, saved = 0, failed = 0;
        try {
            for (const [index, item] of candidates.entries()) {
                status("기존 이미지 최적화 중 " + (index + 1) + "/" + candidates.length);
                try {
                    const asset = publicAssetPath(item.path);
                    const url = "https://raw.githubusercontent.com/" + Git.OWNER + "/" + Git.REPO + "/" + baseSha + "/" + asset.split("/").map(encodeURIComponent).join("/");
                    const response = await fetch(url, { credentials: "omit" });
                    if (!response.ok) throw new Error("Image fetch failed");
                    const blob = await response.blob();
                    if (blob.size > 20 * 1024 * 1024) { failed++; continue; }
                    const mime = /\.png$/i.test(asset) ? "image/png" : "image/jpeg";
                    const file = new File([blob], asset.split("/").pop(), { type: mime });
                    const result = await window.PortfolioImages.optimize(file, item.kind);
                    if (result.mode === "original") {
                        if (/실패|미지원/.test(result.reason)) failed++;
                        continue;
                    }
                    const path = stageImage(result.file, item.project.id, result);
                    if (item.kind === "thumbnail") item.project.image = path;
                    else item.project.images[item.index] = path;
                    changed++;
                    saved += file.size - result.file.size;
                } catch { failed++; }
            }
        } finally {
            optimizing = false;
            if (changed) markDirty();
            for (const id of ["addProject", "logout", "optimizeExisting"]) $(id).disabled = false;
            $("publish").disabled = !dirty;
            pruneUploads();
            renderList();
            status(changed + "개 최적화 · " + (saved ? formatSize(saved) : "0KB") + " 절감" + (failed ? " · " + failed + "개 원본 유지(실패/제한)" : "") + (changed ? " · 저장 및 게시해 주세요." : " · 기존 원본 유지"));
        }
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
    $("optimizeExisting").addEventListener("click", optimizeExisting);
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
        if (!draft || optimizing) return;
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
        if (!draft || optimizing) return;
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
        if (publishing || optimizing) return;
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

    $("publish").addEventListener("click", () => publishChanges(true));

    async function publishChanges(askConfirmation) {
        if (!client || !dirty || publishing || optimizing) return;
        if (askConfirmation && !confirm("현재 프로젝트 목록과 등록된 이미지를 GitHub에 게시할까요?")) return;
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
        $("optimizeExisting").disabled = true;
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
            $("optimizeExisting").disabled = false;
            renderList();
        }
    }

    window.addEventListener("beforeunload", (event) => {
        if (dirty || publishing || optimizing || draft) { event.preventDefault(); event.returnValue = ""; }
    });

    // 정적 페이지는 누구나 내려받을 수 있지만, 관리 목록과 쓰기 기능은 인증 후에만 사용합니다.
    authDialog.showModal();
})();
