/* ========================================
   GitHub Repository / Authentication
   토큰은 메모리 안에서만 관리합니다.
======================================== */
(() => {
    "use strict";
    const OWNER = "formood";
    const REPO = "project";
    const BRANCH = "main";
    const DATA_PATH = "data/projects.js";
    const ROOT = "/repos/" + OWNER + "/" + REPO;
    const API = "https://api.github.com";
    const VERSION = "2022-11-28";

    function parseProjects(source) {
        const marker = /window\s*\.\s*PORTFOLIO_PROJECTS\s*=\s*/.exec(source);
        if (!marker) throw new Error("projects.js의 데이터 선언을 확인해 주세요.");
        const rest = source.slice(marker.index + marker[0].length).trim();
        const start = rest.indexOf("[");
        const end = rest.lastIndexOf("]");
        if (start !== 0 || end < 0) throw new Error("projects.js 배열 형식을 확인해 주세요.");

        let projects;
        try {
            // 데이터를 코드로 실행하지 않고 JSON 형식의 배열만 읽습니다.
            // 문자열 안의 문자들은 보존하고 일반 주석 및 후행 쉼표만 처리합니다.
            const cleaned = rest.slice(start, end + 1)
                .replace(/"(?:\\[\s\S]|[^"\\])*"|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g,
                    (part) => part.startsWith('"') ? part : "")
                .replace(/"(?:\\[\s\S]|[^"\\])*"|,\s*(?=[}\]])/g,
                    (part) => part.startsWith('"') ? part : "");
            projects = JSON.parse(cleaned);
        } catch {
            throw new Error("projects.js의 배열을 JSON 형식(큰따옴표, 올바른 쉼표)으로 입력해 주세요.");
        }
        if (!Array.isArray(projects) || projects.some((p) => !p || typeof p !== "object" || typeof p.id !== "string" || !p.id.trim())) {
            throw new Error("projects.js에 유효한 프로젝트 id가 필요합니다.");
        }
        if (new Set(projects.map((p) => p.id)).size !== projects.length) throw new Error("중복된 프로젝트 id가 있습니다.");
        return projects;
    }

    function orderedProjects(projects) {
        const rank = (p) => typeof p.order === "number" && Number.isFinite(p.order) ? p.order : Number.MAX_SAFE_INTEGER;
        return [...projects].sort((a, b) => rank(a) - rank(b));
    }

    function serializeProjects(projects) {
        return "/* ========================================\n   Project Data\n   order: 표시 순서 / confidential: 대외비\n======================================== */\n\nwindow.PORTFOLIO_PROJECTS = "
            + JSON.stringify(projects.map((p, i) => ({ ...p, order: (i + 1) * 10 })), null, 4) + ";\n";
    }

    function bytesToBase64(bytes) {
        let binary = "";
        const size = 0x6000;
        for (let i = 0; i < bytes.length; i += size) binary += String.fromCharCode(...bytes.subarray(i, i + size));
        return btoa(binary);
    }

    function decodeBase64(value) {
        return new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\s/g, "")), (c) => c.charCodeAt(0)));
    }

    function createClient(token, request = fetch) {
        async function api(path, method = "GET", body) {
            const response = await request(API + path, {
                method,
                headers: {
                    "Authorization": "Bearer " + token,
                    "Accept": "application/vnd.github+json",
                    "X-GitHub-Api-Version": VERSION,
                    ...(body === undefined ? {} : { "Content-Type": "application/json" })
                },
                body: body === undefined ? undefined : JSON.stringify(body),
                cache: "no-store",
                redirect: "error",
                credentials: "omit"
            });
            if (!response.ok) {
                const messages = {
                    401: "인증이 만료되었거나 토큰이 잘못되었습니다.",
                    403: "저장소 권한 또는 요청 제한을 확인해 주세요.",
                    404: "저장소, 브랜치 또는 데이터 파일을 찾을 수 없습니다.",
                    409: "다른 변경사항이 있습니다. 다시 접속해 최신 데이터를 확인해 주세요.",
                    422: "저장소 상태 또는 브랜치 보호 설정을 확인해 주세요."
                };
                throw new Error(messages[response.status] || ("GitHub 요청에 실패했습니다. (" + response.status + ")"));
            }
            return response.json();
        }

        async function head() {
            const ref = await api(ROOT + "/git/ref/heads/" + BRANCH);
            return ref.object.sha;
        }

        async function load() {
            const user = await api("/user");
            if (String(user.login).toLowerCase() !== OWNER) throw new Error("포트폴리오 소유자 계정만 접속할 수 있습니다.");
            const repo = await api(ROOT);
            if (repo.permissions?.push !== true) throw new Error("저장소 쓰기 권한이 있는 토큰인지 확인해 주세요.");
            const sha = await head();
            const data = await api(ROOT + "/contents/" + DATA_PATH + "?ref=" + encodeURIComponent(sha));
            if (data.encoding !== "base64" || typeof data.content !== "string") throw new Error("프로젝트 데이터 파일을 읽을 수 없습니다.");
            return { login: user.login, sha, projects: orderedProjects(parseProjects(decodeBase64(data.content))) };
        }

        async function publish(baseSha, projects, uploads, onProgress = () => {}) {
            // 최초 읽은 브랜치와 일치할 때만 게시합니다.
            if (await head() !== baseSha) throw new Error("저장소가 변경되었습니다. 작업 내용을 확인한 뒤 다시 접속해 주세요.");
            const parent = await api(ROOT + "/git/commits/" + baseSha);
            const entries = [];
            let done = 0;

            for (const [path, file] of uploads) {
                if (!/^assets\/image\/projects\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+$/.test(path)) throw new Error("허용되지 않는 이미지 경로입니다.");
                onProgress("이미지 업로드 중 " + (++done) + "/" + uploads.size);
                const content = bytesToBase64(new Uint8Array(await file.arrayBuffer()));
                const blob = await api(ROOT + "/git/blobs", "POST", { content, encoding: "base64" });
                entries.push({ path, mode: "100644", type: "blob", sha: blob.sha });
            }

            onProgress("프로젝트 데이터 저장 중");
            entries.push({ path: DATA_PATH, mode: "100644", type: "blob", content: serializeProjects(projects) });

            // 기존 파일은 유지하고 수정된 파일만 새 트리에 포함합니다.
            const tree = await api(ROOT + "/git/trees", "POST", { base_tree: parent.tree.sha, tree: entries });
            const commit = await api(ROOT + "/git/commits", "POST", {
                message: "feat: 포트폴리오 프로젝트 업데이트",
                tree: tree.sha,
                parents: [baseSha]
            });

            // 강제 업데이트하지 않으므로 충돌 시 기존 브랜치를 덮어쓰지 않습니다.
            await api(ROOT + "/git/refs/heads/" + BRANCH, "PATCH", { sha: commit.sha, force: false });
            return commit.sha;
        }

        return { load, publish };
    }

    window.PortfolioGit = { OWNER, REPO, BRANCH, parseProjects, orderedProjects, serializeProjects, createClient };
})();
