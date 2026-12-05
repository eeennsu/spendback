# 카테고리별 고정 색·아이콘 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 지출 카테고리마다 고정 색(7개 중 하나)과 아이콘을 `categories` 표에 두고, 차트 색과 줄 앞 앵커가 그달 순위가 아니라 카테고리를 따라가게 한다.

**Architecture:** 색·아이콘은 `categories`의 두 열(`color` 1~7, `icon` 문자열)이다. 규칙(기본 배정, 색 옮기기, 앵커 고르기)은 순수 함수 `src/domain/categoryLook.ts`에 두고, 저장소(`src/db/lists.ts`)와 화면이 그것을 쓴다. 색은 기존 차트 토큰 `chart-2`~`chart-8`을 슬롯 1~7로 쓰고, 아이콘은 앱이 고른 lucide 26개를 DS 0.7.0 `Icon`의 아이콘 통로로 그린다.

**Tech Stack:** React Native 0.87, NativeWind 5 + `@eeennsu/native`, drizzle(sqlite-proxy) + op-sqlite, Zod, react-native-svg, Jest + RNTL

**Spec:** `docs/PRD.md` 4.2 "카테고리 색과 아이콘", 12장 13번, 13장 마지막 다섯 줄. 끝남 기준은 `docs/2026-11-29-category-look-done.md`다.

## Global Constraints

- **DS 경로(2026-11-29 사용자 결정).** DS `IconName`에 아이콘을 더하지 않는다. DS 레포의 R29(`design-system/docs/decisions-r29.md` 16번)가 `Icon`에 아이콘 컴포넌트를 직접 받는 통로를 열어 0.7.0으로 낸다. 이 계획은 DS 레포를 고치지 않는다(다른 세션이 R29를 진행 중이다). Task 1~3은 지금 DS 0.6.0 위에서 하고, Task 4부터는 npm에 `@eeennsu/native` 0.7.0이 나온 뒤에 한다.
- 색은 7개이고 슬롯 번호와 토큰이 고정이다: 1 주황 `chart-2` · 2 파랑 `chart-3` · 3 노랑 `chart-4` · 4 분홍 `chart-5` · 5 보라 `chart-6` · 6 하늘 `chart-7` · 7 갈색 `chart-8`. brand는 카테고리 색이 아니다. 색 하나는 지출 카테고리 하나만 갖는다. 색이 없는 카테고리는 회색이다.
- 지출 카테고리는 색과 아이콘을, 수입 카테고리는 아이콘만 갖는다. 이유 태그는 둘 다 없다.
- 아이콘 26개(이 순서로 고르기 화면에 놓는다): `utensils, coffee, bike, bus, shopping-bag, shopping-basket, building, ticket, heart-pulse, gift, tag, wallet, piggy-bank, car, fuel, plane, book, dumbbell, paw-print, baby, shirt, scissors, gamepad, wine, smartphone, shield`. 2026-11-29 설치된 lucide-react-native 1.41.0에 26개 모두 있는 것을 확인했다.
- 기본 배정(`is_default`이고 이름이 시드 그대로인 것만): 식비 1 `utensils` · 카페·간식 7 `coffee` · 배달 3 `bike` · 교통 2 `bus` · 쇼핑 4 `shopping-bag` · 생활 6 `shopping-basket` · 주거·통신 5 `building` · 문화·여가 `ticket` · 의료·건강 `heart-pulse` · 경조사·선물 `gift` · 기타(지출) `tag` · 급여 `wallet` · 부수입 `piggy-bank` · 기타(수입) `tag`. 이름을 바꾼 것, 사용자가 더한 것, 편한가계부에서 옮긴 것은 비운다.
- 앵커 고르기: 아이콘이 있으면 아이콘, 없으면 이름 맨 앞의 이모지(`leadingEmoji`), 그것도 없으면 `tag`.
- 쓰는 곳: 줄(홈의 카테고리 예산과 최근 지출, 내역, 이유·만족도, 예산, 카테고리 설정)과 차트(내역·회고의 도넛과 표 견본). 바꾸지 않는 곳: 홈 예산 막대의 상태색, 입력 시트·필터의 칩, 이유 태그.
- 숨긴 카테고리도 색을 갖는다.
- 폰(S24+)에는 실제 기록이 있다. 폰에서 E2E·가져오기·데이터 지우기를 하지 않는다. 화면 확인은 에뮬레이터에서 한다.
- 명령은 워크트리 루트(`spendback-category-look`)에서 돌린다: `pnpm test`, `pnpm typecheck`, `pnpm lint`. 전체 `pnpm test`의 첫 실행은 화면 테스트 7개가 5초 시간 초과로 떨어질 수 있다(2026-11-29 기준선: 619개 중 7개, 따로 돌리면 통과). 떨어진 파일만 `npx jest <파일>`로 다시 돌려 구분한다.
- 커밋 제목은 한국어 명사형, 접두어는 `feat:` `fix:` `refactor:` `chore:` `docs:` `update:`만 쓴다.
- UI 태스크(3·5·6)의 공통 브리프(design-flow 5단계):
  - DS 규칙은 `node_modules/@eeennsu/native/README.md`의 `## 소비 규칙`이고, 정본 디자인 문서는 `docs/DESIGN.md`다. 취향 파일 `~/my-agent-setup/skills/design-flow/taste.md`에 걸리는 것을 만들지 않는다.
  - DS가 기존 시각 체계다. 새 정본 파일·토큰 사본·로컬 디자인 시스템을 만들지 않는다. DS 스케일에 없는 값을 임의값으로 메우지 않는다.
  - DS가 가진 축(컴포넌트 형태, 폰트, 눌림·포커스 피드백, 다크 방식)에 대한 지적은 고치지 않고 "DS 피드백"으로 돌려준다.
  - 이 태스크에서는 ponytail의 최소 변경 지시보다 `~/my-agent-setup/skills/design-flow/rubric.md`가 앞선다. 화면에 필요한 상태·위계·여백 작업을 범위 밖으로 빼지 않는다.
  - DESIGN.md에 구현자가 정한 값을 적을 때는 사용자 결정이 아니라 권장안으로 적는다.
  - 보고 끝에 `구조 제안: 없음 | <제안>` 줄을 둔다.
  - 태스크 리뷰를 통과하면 메인이 rubric.md `## 평가자 프롬프트`대로 opus 평가자를 띄운다.

## Review Focus

1. 폰의 실제 DB: 0008이 이름 끝에 ` (id)`를 붙인 중복 카테고리와 편한가계부 카테고리는 마이그레이션 뒤 색·아이콘이 비어 있어야 한다. 숨긴 기본 카테고리는 이름이 그대로면 채운다. → Task 1 마이그레이션 테스트
2. 옛 백업(버전 1~3) 가져오기는 마이그레이션과 같은 기본 배정을 받아야 한다. 버전 4 백업에 같은 색이 둘이거나, 수입 카테고리에 색이 있거나, 목록에 없는 아이콘이 있으면 가져오지 않는다. → Task 1 백업 테스트
3. 색 옮기기는 원래 주인을 비운 뒤 새 주인에 넣어 고유 인덱스에 걸리지 않고, 한 트랜잭션이다. 자기 색을 다시 고르면 아무것도 바뀌지 않는다. → Task 2 저장소 테스트
4. 색이 없는 카테고리만 있는 달(편한가계부 카테고리만 쓴 달)과 수입 도넛도 조각끼리 구분된다. → Task 3 화면 테스트
5. 이름이 이모지뿐인 카테고리는 앵커가 `tag`이고 이름은 그대로 보인다. 아이콘과 이모지가 둘 다 있으면 아이콘이 앵커다. → Task 2 단위 테스트, Task 5 화면 테스트

---

### Task 1: 스키마 0009와 백업 버전 4

**Files:**
- Create: `src/domain/categoryLook.ts`
- Modify: `src/db/schema.ts:32-43`(categories), `src/db/backup.ts`(`BACKUP_VERSION`, `CategorySchema`, `upgrade`, `parseBackup`)
- Create: `src/db/migrations/0009_category_look.sql`(drizzle-kit 생성 뒤 UPDATE 덧붙임), `meta/0009_snapshot.json`, `meta/_journal.json`, `migrations.js`(생성물)
- Test: `__tests__/categoryLook.test.ts`(새 파일), `__tests__/migrations.test.ts`, `__tests__/repo.test.ts`의 `describe('백업')`

**Interfaces:**
- Produces(`src/domain/categoryLook.ts`):
  - `export const CATEGORY_COLORS = [1, 2, 3, 4, 5, 6, 7] as const; export type CategoryColor = (typeof CATEGORY_COLORS)[number];`
  - `export const COLOR_NAMES: Record<CategoryColor, string>` = 주황·파랑·노랑·분홍·보라·하늘·갈색
  - `export const CATEGORY_ICONS = [...26개, Global Constraints 순서] as const; export type CategoryIcon = (typeof CATEGORY_ICONS)[number];`
  - `export function defaultLook(c: { type: 'expense' | 'income'; name: string; isDefault: boolean }): { color: CategoryColor | null; icon: CategoryIcon | null }`
- Produces(`schema.ts`): `categories.color: integer('color')`(null 허용), `categories.icon: text('icon')`(null 허용), 부분 고유 인덱스 `categories_color`(`color IS NOT NULL`). `CategoryRow`에 `color: number | null; icon: string | null`이 생긴다.
- Produces(`backup.ts`): `BACKUP_VERSION = 4`. 카테고리 항목에 `color`, `icon`.

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - `categoryLook.test.ts` `defaultLook`: 시드 14개가 Global Constraints 표대로 나온다. `{ type: 'expense', name: '식비', isDefault: false }`는 `{ color: null, icon: null }`. `{ type: 'expense', name: '식비 (3)', isDefault: true }`도 null. `{ type: 'income', name: '기타', isDefault: true }`는 `{ color: null, icon: 'tag' }`. 색이 있는 기본 카테고리의 색은 7개가 서로 다르다.
  - `migrations.test.ts`: (a) 전체 마이그레이션 뒤 모든 카테고리 줄의 `(color, icon)`이 `defaultLook(줄)`과 같다. (b) 기존 `all.slice(0, 9)` 패턴으로 0008까지 적용한 DB에서 식비를 `밥`으로 바꾸고, 기본이 아닌 `💰 개인 용돈`을 넣고, 생활을 숨긴 뒤 0009를 적용하면 `밥`과 `💰 개인 용돈`은 null, 숨긴 생활은 `color 6 · icon 'shopping-basket'`. (c) 같은 색을 두 카테고리에 넣는 UPDATE는 UNIQUE 오류다.
  - `repo.test.ts` 백업: 버전 4로 내보내고 가져오면 color·icon이 그대로다. 버전 3 백업(카테고리에 color·icon 없음, 기본 이름 식비·`밥`)을 가져오면 식비는 `color 1 · icon 'utensils'`, `밥`은 null. 버전 4 백업에서 색 1이 둘 / 수입 카테고리에 색 / `icon: 'rocket'`이면 `parseBackup`이 거부한다. 기존 `:371`의 "version 4 거부" 테스트는 version 5로 바꾼다.
- [ ] **Step 2: 돌려서 실패를 본다**
  Run: `npx jest __tests__/categoryLook.test.ts __tests__/migrations.test.ts __tests__/repo.test.ts`
  Expected: FAIL(`categoryLook` 모듈 없음, color 열 없음)
- [ ] **Step 3: `categoryLook.ts`의 상수와 `defaultLook`을 쓴다.** 시드 이름 표는 `0001_seed.sql`의 이름 그대로다.
- [ ] **Step 4: 스키마에 두 열과 부분 고유 인덱스를 더하고 `pnpm exec drizzle-kit generate --name category_look`을 돌린다.** 생성된 SQL 끝에 `--> statement-breakpoint`로 가른 UPDATE 14개를 덧붙인다(`WHERE is_default = 1 AND type = '…' AND name = '…'`). 값은 `defaultLook`과 같아야 하고 Step 1 (a)가 그것을 잡는다.
- [ ] **Step 5: 백업을 버전 4로 올린다.** `CategorySchema`에 `color: z.number().int().min(1).max(7).nullable()`, `icon: z.enum(CATEGORY_ICONS).nullable()`. 백업 전체에 refine 둘(같은 색 둘 금지, 수입 카테고리 색 금지). `parseBackup`이 1~4를 받고, `upgrade`는 버전 4 미만의 카테고리에 `defaultLook`을 채운다.
- [ ] **Step 6: 돌려서 통과를 본다**
  Run: `npx jest __tests__/categoryLook.test.ts __tests__/migrations.test.ts __tests__/repo.test.ts __tests__/backupScreen.test.tsx __tests__/pyunhan*.test.ts` 그리고 `pnpm typecheck`
  Expected: PASS, 타입 오류 0
- [ ] **Step 7: PRD 4.8(백업)에 버전 4를 적는다.** 버전 3을 적은 문장과 같은 모양으로.
- [ ] **Step 8: 커밋** `feat: 카테고리 색·아이콘 열과 백업 버전 4`

### Task 2: 색 옮기기와 앵커 고르기 규칙

**Files:**
- Modify: `src/domain/categoryLook.ts`, `src/db/lists.ts`
- Test: `__tests__/categoryLook.test.ts`, `__tests__/repo.test.ts`의 `describe('목록·예산·설정')`

**Interfaces:**
- Consumes: Task 1의 `CategoryColor`, `CategoryIcon`, `CategoryRow`
- Produces(`categoryLook.ts`):
  - `export function moveColor(rows: Pick<CategoryRow, 'id' | 'type' | 'color'>[], id: number, color: CategoryColor | null): { id: number; color: CategoryColor | null }[]` — 적용 순서대로 돌려준다(원래 주인을 비우는 줄이 먼저). 수입 카테고리에 색을 주면 던진다.
  - `export function colorOwners(rows: Pick<CategoryRow, 'id' | 'name' | 'hidden' | 'color'>[]): Map<CategoryColor, { id: number; name: string; hidden: boolean }>`
  - `export type AnchorLook = { color: CategoryColor | null; glyph: { icon: CategoryIcon } | { emoji: string } };`
  - `export function anchorLook(c: Pick<CategoryRow, 'name' | 'color' | 'icon'>): AnchorLook` — 목록에 없는 아이콘 문자열은 없는 것으로 본다.
- Produces(`lists.ts`): `setCategoryColor(db: Db, id: number, color: CategoryColor | null): Promise<void>`(한 트랜잭션, `moveColor` 순서대로 UPDATE), `setCategoryIcon(db: Db, id: number, icon: CategoryIcon | null): Promise<void>`

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - `moveColor`: 식비(1)·배달(3)에서 배달에 1을 주면 `[{ id: 식비, color: null }, { id: 배달, color: 1 }]`. 식비에 1을 다시 주면 `[]`. 식비에 null을 주면 `[{ id: 식비, color: null }]`. 빈 색 2를 주면 한 줄. 수입 카테고리에 색을 주면 throw.
  - `colorOwners`: 숨긴 주인은 `hidden: true`로 나온다. 색 없는 줄은 들지 않는다.
  - `anchorLook`: 아이콘 있음 → 아이콘. 아이콘 없고 `💰 개인 용돈` → `{ emoji: '💰' }`. 이름이 `💰`뿐 → `{ icon: 'tag' }`. 아이콘·이모지 둘 다 → 아이콘. `icon: 'rocket'` → 이모지나 `tag`로 떨어진다.
  - 저장소: `setCategoryColor(db, 배달, 1)` 뒤 식비 null, 배달 1. 숨긴 생활(6)의 색을 쇼핑에 주면 생활은 null이고 숨김은 그대로. `setCategoryIcon`으로 바꾸고 null로 비운다.
- [ ] **Step 2: 돌려서 실패를 본다** — Run: `npx jest __tests__/categoryLook.test.ts __tests__/repo.test.ts` / Expected: FAIL(함수 없음)
- [ ] **Step 3: 네 함수와 저장소 두 함수를 쓴다.** 저장소는 `allCategories`로 읽고 `moveColor` 결과를 같은 트랜잭션에서 순서대로 적용한다.
- [ ] **Step 4: 돌려서 통과를 본다** — Run: 같은 명령과 `pnpm typecheck` / Expected: PASS
- [ ] **Step 5: 커밋** `feat: 카테고리 색 옮기기와 앵커 고르기 규칙`

### Task 3: 차트 색을 카테고리에 고정 (UI)

**Files:**
- Modify: `src/ui/charts.tsx:44-70`(`SLICE_CLASSES`, `sliceClass`, `sliceOpacity`, `Swatch`, `Slice` 타입 :92), `src/screens/RetroDetailScreen.tsx:167-179, 274-279`, `src/screens/HistoryScreen.tsx:359-410`(`CategoryShare`), `global.css:35-43`(주석), `docs/DESIGN.md` 2장 "차트 색"과 4.4 회고 상세·내역 칸, 4.4 아래 차트 문단(:486)
- Test: `__tests__/screens.test.tsx:649` 근처, `__tests__/retroScreen.test.tsx:404` 근처

**Interfaces:**
- Consumes: Task 1의 `CategoryColor`, `CategoryRow.color`(`useLists().categories`)
- Produces: `Slice = { key; label; amount; rest?; color: CategoryColor | null }`. `Swatch({ color, rest })`(index를 받지 않는다). `export const COLOR_STROKE: Record<CategoryColor, string>`(`stroke-chart-2`~`stroke-chart-8`, 글자 그대로 적은 클래스 문자열이라야 Tailwind가 만든다).

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - 내역 차트: 식비(색 1)가 1위인 달과 3위인 달에서 식비 견본의 stroke가 둘 다 라이트 `chart-2` 값 `#eb6834`다. 견본에 `testID={\`swatch-${key}\`}`를 단다.
  - 색 없는 카테고리 둘만 있는 달: 두 조각 모두 `fg-muted` 투명도 0.45이고 조각 사이에 `stroke-surface` 틈이 있다(Review Focus 4).
  - 회고 상세: "그 외 N개" 조각과 견본은 지금처럼 회색이다. 상위 5개 안의 색은 카테고리 색이다.
  - 수입 도넛: 아래 Step 3의 수입 규칙대로 나온다.
- [ ] **Step 2: 돌려서 실패를 본다** — Run: `npx jest __tests__/screens.test.tsx __tests__/retroScreen.test.tsx` / Expected: FAIL
- [ ] **Step 3: 순위 색 표를 걷어 내고 조각·견본이 `slice.color`로 색을 고르게 한다.** 회고는 facts의 카테고리 id로, 내역은 `categoryShares`의 id로 `useLists().categories`에서 색을 찾는다. 수입 카테고리는 색이 없으므로 수입 도넛은 수입 카테고리의 `sortOrder` 순서로 슬롯 1·2·3을 준다(권장안. 계획 검토 때 사용자가 바꿀 수 있다).
- [ ] **Step 4: 돌려서 통과를 본다** — Run: 같은 명령, `pnpm typecheck`, `pnpm lint` / Expected: PASS
- [ ] **Step 5: DESIGN.md를 고친다.** 2장 차트 색: brand가 1번째가 아니고 슬롯 1~7이 카테고리를 따른다는 것. 4.4의 "색은 카테고리가 아니라 순위를 따른다" 문단을 바꾼다. 검사기 수치(이웃 쌍)는 순위가 없어져 "어느 두 색이 이웃할지 모른다"가 되므로 dataviz 검사기를 `--pairs all`로 라이트(`#ffffff`)·다크(`#1a1e1d`)에서 다시 돌려 표를 고친다: `node <dataviz 스킬 폴더>/scripts/validate_palette.js "#eb6834,#257de0,#eda100,#e87ba4,#9b6ce8,#1fa2c4,#a0714f" --mode light --pairs all`. FAIL이 나오면 고치지 말고 보고에 적는다(색 값은 사용자가 정한 것이다).
- [ ] **Step 6: 커밋** `feat: 차트 색을 카테고리에 고정`
- [ ] **Step 7(메인): 평가.** 태스크 리뷰 뒤 opus 평가자(rubric.md)로 내역 차트·회고 상세를 라이트·다크 스크린샷으로 본다.

> **관문: Task 4는 npm에 `@eeennsu/native` 0.7.0이 나온 뒤에 시작한다.** 확인: `npm view @eeennsu/native version`이 0.7.0 이상이고, 그 README `## 소비 규칙`에 Icon의 아이콘 컴포넌트 prop이 있다. 없으면 멈추고 사용자에게 알린다.

### Task 4: DS 0.7.0으로 올리고 카테고리 아이콘 표 만들기

**Files:**
- Modify: `package.json`(`@eeennsu/native` → 0.7.0 정확히, `lucide-react-native` 직접 의존성을 DS 0.7.0이 의존하는 버전과 정확히 같게), `pnpm-lock.yaml`, `jest.config.js`(아이콘 경로 import가 변환되지 않으면), `global.css`(0.7.0 README가 앱 색 토큰의 자리를 바꿨으면 `chart-*`를 그 자리로)
- Create: `src/ui/categoryIcons.ts`
- Test: `__tests__/categoryIcons.test.tsx`(새 파일), 깨진 기존 테스트

**Interfaces:**
- Consumes: Task 1의 `CATEGORY_ICONS`, `CategoryIcon`
- Produces: `export const CATEGORY_ICON_COMPONENTS: Record<CategoryIcon, <0.7.0 README가 정한 아이콘 컴포넌트 타입>>`. 아이콘마다 `import Coffee from 'lucide-react-native/icons/coffee'`처럼 경로로 가져온다(목록 파일에서 가져오면 아이콘 전부가 번들에 든다, DS 구현 노트 F-22).

- [ ] **Step 1: 설치된 0.7.0 README `## 소비 규칙`을 끝까지 읽는다.** "0.7.0에서 달라진 것"에서 이 앱에 닿는 것을 목록으로 적어 보고에 싣는다. 이 태스크는 깨진 것을 고치고 아이콘 통로를 쓰는 것까지다. R29의 다른 새 기능(Divider, Icon `soft`, `numberOfLines`, 진한 상태 채움, 간격 키 9·10)을 앱에 들이는 것은 이 태스크가 아니다. 단 앱 색 토큰 자리가 계약으로 바뀌었으면 `chart-*` 7개를 그 자리로 옮긴다.
- [ ] **Step 2: 실패하는 테스트를 쓴다** — `CATEGORY_ICONS`의 26개가 모두 `CATEGORY_ICON_COMPONENTS`에 있고, `<Icon <아이콘 prop>={CATEGORY_ICON_COMPONENTS.coffee} />`가 svg를 그린다.
- [ ] **Step 3: 올리고 표를 쓴다.** `pnpm add @eeennsu/native@0.7.0 lucide-react-native@<DS와 같은 버전> --save-exact`.
- [ ] **Step 4: 돌려서 통과를 본다** — Run: `pnpm test`, `pnpm typecheck`, `pnpm lint` / Expected: 전부 PASS(첫 실행 시간 초과는 Global Constraints대로 가른다)
- [ ] **Step 5: DESIGN.md 1장에 "1.10 DS 0.7.0"을 1.9와 같은 모양으로 적는다.** 3.5의 아이콘 줄에 "카테고리 아이콘은 `src/ui/categoryIcons.ts`의 26개를 DS `Icon`의 아이콘 통로로 그린다"를 더한다.
- [ ] **Step 6: 커밋** `update: DS 0.7.0과 카테고리 아이콘 표`

### Task 5: 줄 앞 앵커 (UI, 처음 그리는 화면)

구현자: opus `effort: high`. 구현 칸 스킬: `mobile-taste-skill:mobile-taste`(폰트 Pretendard 고정, `MOBILE-DESIGN.md`를 만들지 않는다, 블록 라이브러리 클래스는 DS 스케일로 옮긴다, 다크는 OS 단독).

**Files:**
- Create: `src/ui/categoryAnchor.tsx`
- Modify: `global.css`(옅은 바탕 토큰 7개, 라이트·다크), `src/ui/layout.tsx:132`(`MoneyRow`의 이모지 칸 → 앵커), `src/screens/HomeScreen.tsx`(최근 지출 :210, `CategoryBudget` :262, `Bubble` :253-258), `src/screens/HistoryScreen.tsx:440-470`, `src/screens/TaggingScreen.tsx:96-111`, `src/screens/BudgetScreen.tsx:114-125`, `src/screens/CategoriesScreen.tsx`(`EditableRow`), `docs/DESIGN.md` 2장(옅은 바탕 표), 4.2의 6·7번, 4.4 내역·이유·만족도·예산·카테고리 칸
- Test: `__tests__/categoryAnchor.test.tsx`(새 파일), `__tests__/design.test.tsx`, `__tests__/screens.test.tsx`

**Interfaces:**
- Consumes: Task 2의 `anchorLook`, `AnchorLook`. Task 4의 `CATEGORY_ICON_COMPONENTS`
- Produces: `export function CategoryAnchor({ look }: { look: AnchorLook }): JSX.Element`. `export const COLOR_ANCHOR: Record<CategoryColor, { bg: string; fg: string }>`(글자 그대로의 클래스, 예 `bg-chart-2-subtle` · `text-chart-2`). `MoneyRow`는 `emoji` 대신 `look?: AnchorLook`를 받는다.

시각 사양(PRD 12장 13번, 화면 구조는 권장안): 32 크기 둥근 사각(아이콘 20, 모서리 12), 옅은 카테고리 색 바탕에 같은 색 아이콘. 색 없는 카테고리는 `bg-surface-muted` 바탕에 `fg-muted` 아이콘. 이모지 앵커는 같은 바탕 위 이모지. 홈 할 일 줄의 원(`Bubble`, 고정비 warning · 이유·만족도 brand)도 같은 둥근 사각으로 맞춘다. 기준 화면 `docs/direction/2026-11-29-category/a2.png`, `a2-top.png`. 크기·모서리는 설치된 themes CSS의 `--spacing-*`·`--radius-*` 키로 맞추고 없는 값은 임의값 대신 가장 가까운 키를 써 보고한다. 옅은 갈색이 회색에 가까우면 그 바탕만 손본다(PRD 초안 메모).

- [ ] **Step 1: 실패하는 테스트를 쓴다**
  - `design.test.tsx`: 7개 슬롯마다 아이콘 색 대 옅은 바탕이 라이트·다크 모두 3:1 이상(비텍스트). 기존 대비 테스트와 같은 환산을 쓴다. 회색 앵커(`fg-muted` 대 `surface-muted`)도 3:1 이상.
  - `categoryAnchor.test.tsx`: 색 1·아이콘 `utensils` → `bg-chart-2-subtle` 바탕과 svg. 색 없음·이모지 `💰` → 회색 바탕과 `💰`. 이름이 `💰`뿐 → `tag` 아이콘(Review Focus 5). 앵커는 스크린 리더에서 숨긴다(줄 이름이 카테고리를 읽는다).
  - `screens.test.tsx`: 홈 최근 지출·카테고리 예산, 내역, 이유·만족도, 예산, 카테고리 설정 줄마다 앵커가 있다. 홈 예산 막대는 90% 이상이면 지금처럼 warning이다(상태색 유지). 입력 시트 칩에는 앵커가 없다.
- [ ] **Step 2: 돌려서 실패를 본다** — Run: `npx jest __tests__/design.test.tsx __tests__/categoryAnchor.test.tsx __tests__/screens.test.tsx` / Expected: FAIL
- [ ] **Step 3: 토큰 7개(`--chart-N-subtle`, `@theme --color-chart-N-subtle`)와 `CategoryAnchor`를 쓰고 여섯 화면에 붙인다.** 대비가 3:1에 못 미치는 슬롯은 바탕을 더 옅게 해서 맞춘다(아이콘 색은 차트 색 그대로).
- [ ] **Step 4: 돌려서 통과를 본다** — Run: `pnpm test`, `pnpm typecheck`, `pnpm lint` / Expected: PASS
- [ ] **Step 5: DESIGN.md를 고친다.** 2장에 옅은 바탕 표(라이트·다크 값, 대비), 4.2의 7번에서 "카테고리 아이콘이 없어 … 두지 못했다"를 앵커로, 3·5번의 "연한 원"을 둥근 사각으로.
- [ ] **Step 6: 커밋** `feat: 카테고리 줄 앞 앵커`
- [ ] **Step 7(메인): 평가.** opus 평가자(rubric.md)로 홈·내역·예산·카테고리 설정을 라이트·다크·글자 200%로 본다. `구조 제안:`이 있으면 design-flow 6단계대로 시안을 그려 묻는다.

### Task 6: 카테고리 설정의 색·아이콘 고르기 (UI, 처음 그리는 화면)

구현자: opus `effort: high`. 구현 칸 스킬: `mobile-taste-skill:mobile-taste`(Task 5와 같은 추가분).

**Files:**
- Modify: `src/screens/CategoriesScreen.tsx`(`tags`일 때는 바꾸지 않는다), `src/navigation.tsx`(방향 단계에서 화면을 고르면 그 라우트), `docs/DESIGN.md` 4.4 카테고리 칸
- Create: 고른 방향에 따라 `src/screens/CategoryLookScreen.tsx` 또는 `src/screens/CategoryLookSheet.tsx`
- Test: `__tests__/categoryLookScreen.test.tsx`(새 파일)

**Interfaces:**
- Consumes: Task 2의 `setCategoryColor`, `setCategoryIcon`, `colorOwners`, `anchorLook`. Task 4의 `CATEGORY_ICON_COMPONENTS`. Task 5의 `CategoryAnchor`, `COLOR_ANCHOR`
- Produces: 없음(마지막 기능 태스크)

- [x] **Step 1(메인): 방향 단계.** 시각 사양이 spec에 없으므로 메인이 design-flow "방향 단계"를 돈다. 실제 DS 컴포넌트와 실제 카테고리로 시안 3개(예: 줄을 누르면 push 화면 · 하단 시트 · 줄 아래 펼침)를 에뮬레이터에서 그리고, 사용자가 고른 것을 이 태스크의 시각 사양으로 여기에 적는다. 스크린샷은 `docs/direction/2026-11-29-category-look/`.
  - **시각 사양(2026-12-01 사용자 선택: 시안 B + C의 색 격자, 화면 구조는 권장안).** 기준 화면 `docs/direction/2026-11-29-category-look/direction-task6/b-2-pick.png`, `b-4-moved.png`(시트 틀·결과 줄·아이콘 격자), `c-2-pick.png`(색 4×2 격자).
    - 진입: 카테고리 설정의 지출·수입 줄에서 앵커+이름 영역을 누른다(48 이상 누름 영역, 이름 "<카테고리> 색과 아이콘 고르기", 수입은 "<카테고리> 아이콘 고르기"). 이름 뒤 `chevron-down` 표지. 연필(이름 바꾸기)·스위치(입력에 보이기)는 따로 그대로다. 목록 위 안내 문장 맨 앞에 "줄을 누르면 색과 아이콘을 골라요."를 더한다(이유 태그 화면은 그대로, 진입 없음).
    - 틀: 앱 바텀 시트(`src/ui/sheet.tsx`의 `Sheet`, 제목 = 카테고리 이름, "닫기", 끌어 닫기). 맨 아래 "완료"(primary lg)로 닫는다. 고르면 바로 저장된다(완료는 닫기일 뿐).
    - 순서: "색" 라벨 → 색 4×2 격자(7색 + 색 없음) → 결과 줄 → "아이콘" 라벨 → 7열 아이콘 격자(26 + "없음") → 완료. 393dp 화면에서 세로 스크롤 없이 들어오는 것을 목표로 하고, 넘치면 시트 안에서 스크롤한다.
    - 색 칸: 그 카테고리의 지금 아이콘을 그 색 앵커(`CategoryAnchor`)로 그리고 아래에 색 이름과 주인 이름(없으면 "비어 있음", 숨긴 주인은 "생활 · 숨김"). 고른 칸은 `border-fg-brand` 2px 고리. "색 없음" 칸은 회색 앵커.
    - 결과 줄: 늘 있는 live region, 최소 높이를 잡아 문장이 바뀌어도 아래 칸이 움직이지 않는다. 고르기 전에는 muted로 "다른 카테고리가 쓰는 색을 고르면 그 색을 옮겨 오고, 그 카테고리는 색이 비어요", 옮긴 뒤에는 "식비의 주황을 옮겨 왔어요 · 식비는 이제 색이 없어요" 모양(DESIGN.md 3.8).
    - 아이콘 칸: muted 선 아이콘, 고른 칸만 지금 색 앵커로 채우고 `border-fg-brand` 2px 고리(색만이 아니라 모양으로도 가른다). 스크린 리더 이름은 한국어 아이콘 이름.
    - 수입: 색 묶음 대신 "수입 카테고리는 색을 고르지 않아요. 차트에서는 순서대로 색이 붙어요" 한 줄과 아이콘 격자.
- [ ] **Step 2: 실패하는 테스트를 쓴다**
  - 색 고르기에 7색과 "색 없음"이 있고, 색마다 지금 주인 이름이 보인다. 숨긴 주인은 "생활 · 숨김"처럼 보인다.
  - 배달에서 식비의 주황을 고르면 배달 앵커가 주황이고 식비 앵커는 회색이다. 화면에 옮긴 결과 한 줄("식비의 주황을 옮겨 왔어요" 모양, 문구는 DESIGN.md 3.8을 따른다)이 live region으로 나온다.
  - 아이콘 26개와 "아이콘 없음"이 있고, 고르면 줄 앞 앵커가 바뀐다.
  - 수입 카테고리에는 색 고르기가 없고 아이콘만 있다. 이유 태그 화면에는 고르기 진입이 없다.
  - 저장 실패(쓰기 오류)면 "저장하지 못했어요" 한 줄이 나오고 고르기 전 값이 그대로다.
- [ ] **Step 3: 돌려서 실패를 본다** — Run: `npx jest __tests__/categoryLookScreen.test.tsx` / Expected: FAIL
- [ ] **Step 4: 고른 방향대로 구현한다.** 고르기 칸의 누름 영역은 48 이상이고, 고른 색·아이콘은 선택 상태를 스크린 리더에 알린다.
- [ ] **Step 5: 돌려서 통과를 본다** — Run: `pnpm test`, `pnpm typecheck`, `pnpm lint` / Expected: PASS
- [ ] **Step 6: DESIGN.md 4.4 카테고리 칸에 고르기를 적는다.**
- [ ] **Step 7: 커밋** `feat: 카테고리 색·아이콘 고르기`
- [ ] **Step 8(메인): 평가.** opus 평가자(rubric.md), 라이트·다크·글자 200%.

### Task 7: 디자인 마무리와 단계 기록 (메인)

메인 세션이 design-flow "마무리"로 돈다. 서브에이전트에 넘기지 않는다.

**Files:**
- Modify: `docs/DESIGN.md`(8장에 11차 검증), `docs/PRD.md` 12장 13번(결과), `docs/ds-feedback.md`(DS 피드백이 있으면)
- Delete: `docs/2026-11-29-category-look-done.md`, 이 계획서(결과를 PRD로 옮긴 뒤)

- [ ] **Step 1: 구성·위계 다듬기 → 모션(`mobile-taste` 7절, 새 움직임이 없으면 건너뜀) → 비평·감사(`mobile-taste-skill:mobile-design-review`, 파일 쓰기 0건) → 실제 화면 확인(argent, 에뮬레이터 라이트·다크) → 마무리 검사(design-flow 7단계 Grep).**
- [ ] **Step 2: 최종 판정.** `node ~/my-agent-setup/hooks/usage-refresh.mjs` 뒤 `~/.claude/usage-cache.json`으로 fable/opus를 고른다(rubric.md `## 모델`). 같은 평가자 프롬프트로 DS 비교 실험의 홈 재채점을 함께 한다(남은 감점 둘: 최근 지출 줄이 글자뿐, 카테고리 막대가 모두 같은 색).
- [ ] **Step 3: 사용자 최종 확인(스크린샷과 함께 한 번), design-flow 8단계 기록.**
- [ ] **Step 4: done-card 끝 보고.** 끝 보고 뒤 사용자가 백업을 내보내면 릴리스 빌드를 S24+에 덮어 설치한다(마이그레이션 0009는 열 추가와 기본 카테고리 UPDATE뿐).
- [ ] **Step 5: PRD 12장 13번에 결과를 적고 끝남 기준 파일과 이 계획서를 지운다.** 커밋 `docs: 12장 13번 카테고리 색·아이콘 결과`
