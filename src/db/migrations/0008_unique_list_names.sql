-- 카테고리 이름은 종류 안에서, 이유 태그 이름은 전체에서 하나다. 인덱스를 걸기 전에 이미 겹친 이름은 먼저 만든 것을
-- 두고 나머지 뒤에 id를 붙여 가른다("카페 (12)"). 거래는 id로 가리켜 그대로다
UPDATE `categories` SET `name` = `name` || ' (' || `id` || ')' WHERE `id` NOT IN (SELECT min(`id`) FROM `categories` GROUP BY `type`, `name`);--> statement-breakpoint
UPDATE `reason_tags` SET `name` = `name` || ' (' || `id` || ')' WHERE `id` NOT IN (SELECT min(`id`) FROM `reason_tags` GROUP BY `name`);--> statement-breakpoint
CREATE UNIQUE INDEX `categories_type_name` ON `categories` (`type`,`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `reason_tags_name` ON `reason_tags` (`name`);
