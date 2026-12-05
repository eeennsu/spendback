-- 색 7개를 최근 3개월 지출이 많은 지출 카테고리 7개에 한 번 다시 나눈다(2026-11-29 사용자 결정, PRD 4.2). 0009는 시드 이름 그대로인
-- 기본 카테고리에만 색을 줘서, 편한가계부에서 옮겨 온 카테고리를 쓰는 폰은 차트가 모두 회색이었다.
-- 상위 7개 안에서 이미 색이 있으면 그대로 두고, 색이 없는 것은 남는 색을 슬롯 번호 순으로 순위대로 받는다. 7개 밖은 비운다.
-- 그 기간에 지출이 없으면(새 설치) 아무것도 바꾸지 않는다. 고유 인덱스에 걸리지 않게 비우기를 먼저 한다.
CREATE TEMP TABLE `recolor_top` AS
SELECT `c`.`id` AS `id`, `c`.`color` AS `color`,
  ROW_NUMBER() OVER (ORDER BY SUM(`t`.`amount`) DESC, `c`.`sort_order`, `c`.`id`) AS `rk`
FROM `categories` `c` JOIN `transactions` `t` ON `t`.`category_id` = `c`.`id`
WHERE `c`.`type` = 'expense' AND `t`.`type` = 'expense' AND `t`.`date` >= date('now', 'localtime', '-3 months')
GROUP BY `c`.`id`
ORDER BY `rk`
LIMIT 7;--> statement-breakpoint
UPDATE `categories` SET `color` = NULL
WHERE `color` IS NOT NULL AND `id` NOT IN (SELECT `id` FROM `recolor_top`) AND EXISTS (SELECT 1 FROM `recolor_top`);--> statement-breakpoint
CREATE TEMP TABLE `recolor_free` AS
WITH `slots`(`color`) AS (VALUES (1), (2), (3), (4), (5), (6), (7))
SELECT `color`, ROW_NUMBER() OVER (ORDER BY `color`) AS `n` FROM `slots`
WHERE `color` NOT IN (SELECT `color` FROM `recolor_top` WHERE `color` IS NOT NULL);--> statement-breakpoint
CREATE TEMP TABLE `recolor_need` AS
SELECT `id`, ROW_NUMBER() OVER (ORDER BY `rk`) AS `n` FROM `recolor_top` WHERE `color` IS NULL;--> statement-breakpoint
UPDATE `categories` SET `color` = (
  SELECT `f`.`color` FROM `recolor_need` `nd` JOIN `recolor_free` `f` ON `f`.`n` = `nd`.`n` WHERE `nd`.`id` = `categories`.`id`
)
WHERE `id` IN (SELECT `id` FROM `recolor_need`);--> statement-breakpoint
DROP TABLE `recolor_top`;--> statement-breakpoint
DROP TABLE `recolor_free`;--> statement-breakpoint
DROP TABLE `recolor_need`;
