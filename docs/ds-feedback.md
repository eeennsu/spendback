# DS 피드백

- 2026-11-29 · 앱 전체 · 간격·글자를 앱 단위로 조절하는 통로가 없다. 2026-11-28에 사용자 요청으로 `global.css` `@theme`에서 `--spacing-3/4/6/8`과 `--text-sm`~`2xl`을 한 단 줄였는데, 0.6.0 README는 간격·타이포 변수를 재선언 대상이 아니라고 적어 계약 밖이다. 색·표면·모서리처럼 밀도(간격 리듬·글자 스텝)를 앱이 고르는 통로가 필요하다(다음 R 개정 후보, DS 비교 실험 Q13) · design-flow
- 2026-11-29 · 홈 · 줄 앞 앵커로 쓰는 "연한 원 안 아이콘"이 없다. Icon은 `tone`만 받아 원과 `bg-*-subtle`을 호출부가 `p-2 rounded-full` 등으로 조합했다(0.7.0에서 `Icon variant="soft"`가 생겼다. 원뿐이라 앱은 둥근 사각을 직접 만든다, 아래 Task 5 줄) · design-flow
- 2026-11-29 · 홈 · warning 채움 토큰(`--bg-warning`)이 없어 예산 90% 이상 막대에 글자색 토큰 `bg-fg-warning`을 채움으로 썼다(0.7.0에서 `bg-warning`이 생겼다. 앱은 아직 옮기지 않았다) · design-flow
- 2026-11-29 · 홈 · Text에 무게 prop이 없어 핵심 맥락 한 줄을 semibold로 올리려면 `className='font-semibold'`를 쓴다 · design-flow
- 2026-11-29 · 홈 · Card 하나를 누름 영역 둘로 나누는 통로가 없다. `Card className='overflow-hidden p-0'` 안에 Pressable 둘을 넣어 만들었다 · design-flow
- 2026-11-29 · 홈 · 간격 키에 9·10(36·40px)이 없어 아이콘 원 지름을 `p-2` + Icon md로 맞췄다. 앱이 `--spacing-8`을 28로 줄여 둔 탓에 `size-8`도 작다(0.7.0에서 9·10이 생겼다. 할 일 줄 원은 카테고리 앵커와 같은 `size-8` 둥근 사각으로 바꿨다) · design-flow
- 2026-11-29 · 홈 · Divider가 없어 섹션 구분을 `View` + `bg-surface-muted`나 `border-t`로 그었다(0.7.0에서 `Divider`가 생겼다. 앱은 아직 옮기지 않았다) · design-flow
- 2026-11-29 · 홈 · IconName 28개에 식비·쇼핑 같은 카테고리 성격의 아이콘이 없어 최근 지출 줄에 아이콘 앵커를 둘 수 없다(0.7.0에서 `Icon`의 `svg` prop으로 풀렸다. 앱이 lucide 26개를 직접 넘긴다) · design-flow
- 2026-11-29 · 홈 · Text에 `numberOfLines`가 없어 한 줄 말줄임 제목은 RN Text로 그린다(0.7.0에서 생겼다. 앱은 아직 옮기지 않았다) · design-flow
- 2026-11-29 · 앱 전체 · 메인 색 재선언이 Android가 그리는 강조색(스위치 · 커서 · AlertDialog · 날짜 대화상자)과 첫 프레임 창 배경에 닿지 않는다. 앱이 `colors.xml`에 값을 옮겨 적어야 하는데 README에는 JS 토큰 객체(알려진 동작 11)만 적혀 있다. 다크는 채움 brand가 어두운 대화상자 위에서 흐려 fg-brand 값을 따로 골라야 했다 · design-flow
- 2026-11-29 · 내역 · 회고 상세 · DS에 범주형(차트) 색 축이 없어 앱이 `chart-2`~`chart-8`을 새 토큰으로 두었다. "색 없음" 견본 규칙도 없다 · design-flow 평가
- 2026-11-29 · 내역 · 회고 상세 · 다크에서 `border`가 카드 바탕과 거의 같아 회색 차트 견본의 테두리가 보이지 않는다 · design-flow 평가
- 2026-11-29 · 줄 앞 앵커 · DS 0.7.0 `Icon`의 `className`에 앱 색(`text-chart-2`)을 주면 tone 클래스(`text-fg`, `text-fg-muted`)와 함께 병합돼 알파벳 순서로 앱 색이 진다(jest 렌더에서 svg stroke가 tone 색). README는 Icon의 색 클래스가 svg 색으로 간다고만 적는다. 앱은 important(`text-chart-2-ink!`)로 이겼다. tone이 앱 색 토큰을 받거나, 앱 색을 주면 tone 클래스를 빼는 통로가 필요하다 · Task 5
- 2026-11-29 · 줄 앞 앵커 · `Icon variant="soft"`가 원(`rounded-full`)뿐이고 채움이 tone의 subtle 색뿐이다. 둥근 사각 앵커와 앱 색 바탕(`bg-chart-N-subtle`)은 앱이 View로 감싸 만들었다(`src/ui/categoryAnchor.tsx`) · Task 5
- 2026-12-02 · 색 · 아이콘 고르기 시트 · 여럿 가운데 하나를 고르는 격자 칸(radio 칸, 고른 칸의 고리)이 없어 앱이 `Choice` · `Ring`을 만들었다. Chip은 토글이라 맞지 않는다 · mobile-design-review
- 2026-12-02 · 카테고리 설정 · Switch가 없어 RN Switch를 쓰는데 Android 기본 파랑으로 그려진다. 메인 색 재선언이 닿지 않는다 · design-flow 평가
- 2026-12-02 · 줄 앞 앵커 · `Text`가 `allowFontScaling`을 넘기지 않아 앵커 안 이모지는 RN Text로 그렸다. `Icon`의 그림 크기도 글자 확대를 따르지 않아 글자 200%에서 앵커가 작아 보인다 · mobile-design-review
- 2026-12-02 · 줄 앞 앵커 · base `--bg-warning-subtle`이 흰 카드와 1.04(다크 1.12), 다크 `surface-muted`가 surface와 1.13이라 옅은 면이 보이지 않는다. 앱은 warning-subtle을 재선언하고 다크 회색 앵커에 `surface-hover`를 썼다 · mobile-design-review
