-- 고정비 해지는 숨김이 아니라 영구 삭제다(PRD 4.4, 2026-11-28 결정). 전에 해지해 숨긴 항목도 지운다.
-- 연결된 거래는 고정비로 남기고 연결만 끊는다. 지난 기록과 집계는 그대로다
UPDATE `transactions` SET `fixed_cost_id` = NULL WHERE `fixed_cost_id` IN (SELECT `id` FROM `fixed_costs` WHERE `hidden` = 1);--> statement-breakpoint
DELETE FROM `fixed_costs` WHERE `hidden` = 1;
