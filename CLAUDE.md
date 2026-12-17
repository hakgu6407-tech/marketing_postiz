# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> This repo is a fork of Postiz being extended for Korean blogs and AI long-form writing. Read "Fork: marketing_postiz" at the end of this file first.

This project is Postiz, a tool to schedule social media and chat posts to 28+ channels.
You can add posts to the calendar, they will be added into a workflow and posted at the right time.
You can find things like:
- Schedule posts
- Calendar view
- Analytics
- Team management
- Media library

This project is a monorepo with a root only package.json of dependencies.
Made with PNPM.
We have 3 important folders

- apps/backend - this is where the API code is (NESTJS)
- apps/orchestrator - this is temporal, it's for background jobs (NESTJS) it contains all the workflows and activities
- apps/frontend - this is the code of the frontend (Next.js App Router, port 4200; read apps/frontend/AGENTS.md: this Next.js version differs from training data, check `node_modules/next/dist/docs/`)
- /libraries contains a lot of services shared between backend and orchestrator and frontend components.

We are using only pnpm, don't use any other dependency manager.
Never install frontend components from npmjs, focus on writing native components.

The project uses tailwind 3, before writing any component look at:
- /apps/frontend/src/app/colors.scss
- /apps/frontend/src/app/global.scss
- /apps/frontend/tailwind.config.cjs

All the --color-custom* are deprecated, don't use them.

And check other components in the system before to get the right design.

When working on the backend we need to pass the 3 layers:
DTO >> Controller >> Service >> Repository (no shortcuts)
In some cases we will have
DTO >> Controller >> Manager >> Service >> Repository.

Most of the server logic should be inside of libs/server.
The backend repository is mostly used to write controller, and import files from libs.server.

For the frontend follow this:
- Many of the UI components lives in /apps/frontend/src/components/ui
- Routing is in /apps/frontend/src/app
- Components are in /apps/frontend/src/components
- always use SWR to fetch stuff, and use "useFetch" hook from /libraries/helpers/src/utils/custom.fetch.tsx

When using SWR, each one have to be in a separate hook and must comply with react-hooks/rules-of-hooks, never put eslint-disable-next-line on it.

It means that this is valid:
const useCommunity = () => {
   return useSWR....
}

This is not valid:
const useCommunity = () => {
  return {
    communities: () => useSWR<CommunitiesListResponse>("communities", getCommunities),
    providers: () => useSWR<ProvidersListResponse>("providers", getProviders),
  };
}

- Linting of the project can run only from the root.
- Use only pnpm.
- Never use RAW SQL queries, always use Prisma.
- The system is in production with many users, if you want to change something, you need to be sure that you are not breaking anything for existing users and a migration might be needed
- Whenever you generate a PR, PR description, or similar, **always** follow the PR Template (.github/PULL_REQUEST_TEMPLATE.md)
- Every PR description **must** contain a `# QA` section with real, numbered steps a reviewer can follow to verify the change (setup, action, expected result), written so they can be run without asking the author anything. This is not optional and applies to humans and agents alike, including one-line fixes. The section is extracted verbatim and shown on the review board, so:
  - Use the exact heading `# QA` (`# Testing`, `# Test plan`, `# How to test`, `# How to verify`, `# Verification`, `# Steps to test` and `# Manual testing` are also recognised, but prefer `# QA`). The whole heading must match, so something like `## Testing philosophy` is not picked up.
  - Never leave the template placeholder in place, and never write `N/A`, `TBD`, `todo`, `none` or a bare empty checkbox as the whole section - those all count as no QA at all and the board will show the PR as missing testing notes.
  - Steps inside a fenced code block are ignored, so keep them as plain numbered lines. Write each step as a numbered checkbox (`1. [ ] step`) so a reviewer can tick it off while working through it - the numbering is what the board extracts, the checkbox is for the reviewer.
- Every PR description **must** answer `# What kind of change does this PR introduce?` with actual detail, not just a category. `Bug fix.` / `Feature.` on its own is not acceptable. State the type, the area it touches (backend, frontend, orchestrator, a specific provider or screen), and in one to three sentences what concretely changed and where - the key function, endpoint, file or field - plus what deliberately stayed the same. A reader should understand the change from this section alone, without opening the diff.
- Avoid as much as possible creating new files with pure logic of algorithms, it's usually wrong
- When you write code, make sure that what you add looks like something similar somewhere else in the code, don't make weird patterns
- When you finished running, run another agents that matches the new code with the existing system code, to see that it looks similar and is not a weird pattern.
- Workflows files can never be changed if they are already in origin/main, because changing a workflow will fail all its activities, instead create a new workflow with the version, and everywhere the workflow being called, change it to the new workflow version.
- Workflows activities parameters cannot be changed, as it will break the workflow, if we need to change the parameters, if we need to change the parameters, we need to create a new activity with the new parameters, and then create a new workflow that uses the new activity.
- Code must always be generic, there can't be a way that a specific logic, let's say facebook or instagram, appear in a file that use a generic logic, instead, we need to edit the interface of the provider, add another function, and then generically call it from the generic code, and then implement the specific logic in the provider implementation. we can't have something like if(facebookProvider) {} inside a non facebook provider file.
- Before adding a field to a shared repository/service `select` or changing a shared method's return shape, grep for all its consumers (frontend, public API, MCP/agent tools, orchestrator, webhooks) and confirm the change is intended for each.
- Exposing a stored field to a new external surface (public API, MCP, webhooks) is a data-exposure decision — ask first, and check what existing production rows hold for that column before shipping it.
- Never silently change the meaning or format of a value persisted in an existing DB column; that affects every reader and all historical rows, so ask first. 
- Never return a raw Prisma row from a model that holds credentials (`Integration`, `User` and similar) in a controller response. Repository writes on those models must use a `select` with only the fields the caller needs (like `setTimes` with `select: { id: true }`), or the controller returns nothing. This applies even where nearby code looks different.
- Be extra careful with code invoked by webhooks of external systems (Stripe, RevenueCat and other payment providers), including everything they call down the stack (e.g. `SubscriptionService.createOrUpdateSubscription`, `modifySubscription`, `deleteSubscription`). That code must not throw exceptions: never add a `throw`, and wrap any call that can fail (DB, provider API) so a failure is caught and logged instead of propagating. A webhook that throws leaves billing state half-applied for a paying customer.
- GAdvisory (gadvisory.org) is where Postiz tracks vulnerability reports, security advisories and their CVE and GCVE identifiers. Keep affected versions, severity, remediation and fix release consistent between a report and its advisory. Use the GAdvisory MCP whenever it is connected, and always when investigating or fixing a vulnerability. If it needs reconnecting, ask the operator to do that.
- Automated scanner results are scanner findings in GAdvisory, a private triage list that is never public. Do not file them as reports or advisories. Call `preview_scanner_round`, then `import_scanner_round` once the user agrees with the preview. A finding goes from PENDING to TRIAGED, then to PATCHED, DISCARDED (give a reason) or DUPLICATE (name the original). Use `promote_scanner_findings` only for a confirmed finding the user decides to disclose. Reproducers and patches are sealed and can only be downloaded. Never run a reproducer.
- Before drafting or updating an advisory, read published advisories of the same project, organization or group. Follow their structure, terminology and level of detail. Never publish an advisory unless the user explicitly tells you to publish that specific one.
- Never discuss an embargoed report or finding in a public issue, pull request or commit message. The commit and pull request of a fix reveal no vulnerability details beyond what the advisory will publish, even where the pull request rules above ask for detail.

## Commands (run from repo root, pnpm only)

- Install: `pnpm install` (postinstall runs `prisma-generate`). Node 22 (`engines` in package.json), pnpm 10.
- Infra for local dev: `pnpm run dev:docker` starts Postgres, Redis, Temporal (+ pgAdmin, RedisInsight) from `docker-compose.dev.yaml`. It does not run the apps. On this machine use the fork override instead: `docker compose -f docker-compose.dev.yaml -f docker-compose.dev.fork.yaml up -d` (Redis on 6380, because a host Redis holds 6379; Postgres user `postiz-local` / `postiz-local-pwd`, db `postiz-db-local`).
- Env: copy `.env.example` to `.env` at the root; every app loads it via `dotenv -e ../../.env`.
- DB schema: `libraries/nestjs-libraries/src/database/prisma/schema.prisma`. Apply with `pnpm run prisma-db-push` (no migration files; db push is the workflow), regenerate client with `pnpm run prisma-generate`.
- Ports: frontend 4200 (fixed in apps/frontend/package.json), backend `PORT` (default 3000), orchestrator health `ORCHESTRATOR_PORT` (default 3002). On this machine 3000 is reserved for other projects: use `PORT=4201`, `ORCHESTRATOR_PORT=4202`, and point `NEXT_PUBLIC_BACKEND_URL` / `BACKEND_INTERNAL_URL` at `http://localhost:4201`.
- Run everything: `pnpm run dev` (extension, orchestrator, backend, frontend in parallel). Single app: `pnpm run dev:backend` / `dev:frontend` / `dev:orchestrator`.
- Build: `pnpm run build`, or `build:backend` / `build:frontend` / `build:orchestrator`.
- Tests: `pnpm test` (Jest via NX projects). There are currently no `*.spec.ts` files; to run one file use `pnpm jest path/to/file.spec.ts`.
- Lint: only from the root, `pnpm eslint <path>` against `eslint.config.mjs`.

## Architecture (big picture)

- Post lifecycle: frontend creates a post → backend `apps/backend/src/api/routes/posts.controller.ts` → service/repository in `libraries/nestjs-libraries/src/database/prisma/posts/` → a Temporal workflow is started → `apps/orchestrator` runs the versioned post workflow (`src/workflows/post-workflows/post.workflow.vX.Y.Z.ts`) whose activities (`src/activities/post.activity.ts`) call the provider at publish time.
- Workflow versioning is visible on disk: new behavior = new `post.workflow.vX.Y.Z.ts` exported from `src/workflows/index.ts`; old versions stay for in-flight runs.
- Channels (social/blog providers): one class per channel in `libraries/nestjs-libraries/src/integrations/social/*.provider.ts`, implementing `social.integrations.interface.ts` (extends `social.abstract.ts`), registered in the array in `integrations/integration.manager.ts`. Adding a channel = new provider file + registration + frontend provider settings/preview component; generic code must never branch on a specific provider.
- Public API (`apps/backend/src/public-api`) and the MCP/agent tools (`libraries/nestjs-libraries/src/agent`, `chat`) are separate external surfaces from the app API (`src/api/routes`).
- AI: `libraries/nestjs-libraries/src/openai/openai.service.ts` (OpenAI only, `OPENAI_API_KEY`), plus `fal.service.ts` for media generation.
- i18n: `libraries/react-shared-libraries/src/translation/locales/<locale>/translation.json`, configured in `i18n.json` (Korean `ko` already exists). Source locale is `en`; other locales are machine-generated from it.
- `libraries/plugins/src/list/public-api` is a git submodule (gitroomhq/public-api, SSH URL).

## Fork: marketing_postiz

Handoff notes from the owner (2026-12-17). These override nothing above; they add the fork's goals and rules.

### 목적
Postiz(오픈소스 SNS 스케줄러)를 포크해서, 한국 블로그까지 지원하는 "AI 블로그·SNS 글 작성 + 자동 발행 + 스케줄 관리" 오픈소스로 확장하고 내 프로젝트로 재배포한다.
- 컨텍스트(주제, 톤, 참고 자료)에 맞춰 긴 블로그 글을 AI로 작성
- 국내 블로그(네이버, 티스토리) + 글로벌 블로그(WordPress, Medium) + 글로벌 SNS(Instagram 등)에 업로드
- 예약 발행 및 스케줄 확인(캘린더)

### 저장소
- 원본(upstream): https://github.com/gitroomhq/postiz-app (AGPL-3.0)
- 포크(origin): https://github.com/hakgu6407-tech/marketing_postiz
- 리모트는 `origin`(포크), `upstream`(원본) 둘 다 설정되어 있음. 위 PR 템플릿·QA 규칙과 upstream 리뷰 보드 관련 규칙은 upstream 기여용이며, 포크 내부 작업에는 해당 시 적용.

### 확장할 것 (우선순위)
1. 로컬 실행: Docker Compose로 인프라를 띄우고 `.env` 구성
2. 긴 블로그 글 생성: 기존 AI는 SNS 짧은 글 위주. 톤 설정, 참고 자료 입력, 구조화된 장문 생성 추가. OpenAI 외 LLM(Claude 등)도 고를 수 있게 AI 호출부 추상화
3. 네이버 블로그, 티스토리 발행 모듈
   - 둘 다 공식 글쓰기 API 없음(티스토리 Open API 2024-02 종료, 네이버 2020 종료)
   - Playwright 기반 브라우저 자동화로 구현
   - 에디터 변경 시 깨지기 쉬우므로 별도 모듈로 분리
   - 발행 직전 사람이 확인·승인하는 단계 포함(권장)
4. 한국어 UI: `ko` 로케일은 이미 있음. 누락·품질만 점검

### 지켜야 할 규칙
- AGPL-3.0 유지. LICENSE와 원 저작권 표시 삭제 금지. README에 "Based on Postiz (AGPL-3.0)"와 수정 사실 명시
- 서비스로 운영하면 수정한 소스를 공개해야 함
- "Postiz" 이름·로고는 자체 브랜드로 교체(상표 문제)
- upstream 업데이트를 쉽게 받도록 커스텀 코드는 가능한 한 별도 폴더·모듈로 분리해 충돌 최소화 (이 파일도 수정은 끝부분 추가 위주로)
- `.env`와 API 키는 절대 커밋하지 않기

### 작업 방식
- 코드 수정 전에 레포 구조 파악 → 로컬 실행 방법 정리 → 확장 항목별 수정 위치 계획을 먼저 보여주고, 사용자가 계획을 확인한 뒤에 진행
