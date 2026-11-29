-- 시드 그대로인 기본 카테고리에만 색과 아이콘을 채운다(src/domain/categoryLook.ts의 defaultLook과 같다). 0008이 이름을 바꾼 것과 옮겨 온 것은 비워 둔다
ALTER TABLE `categories` ADD `color` integer;--> statement-breakpoint
ALTER TABLE `categories` ADD `icon` text;--> statement-breakpoint
CREATE UNIQUE INDEX `categories_color` ON `categories` (`color`) WHERE "categories"."color" IS NOT NULL;--> statement-breakpoint
UPDATE `categories` SET `color` = 1, `icon` = 'utensils' WHERE `is_default` = 1 AND `type` = 'expense' AND `name` = '식비';--> statement-breakpoint
UPDATE `categories` SET `color` = 7, `icon` = 'coffee' WHERE `is_default` = 1 AND `type` = 'expense' AND `name` = '카페·간식';--> statement-breakpoint
UPDATE `categories` SET `color` = 3, `icon` = 'bike' WHERE `is_default` = 1 AND `type` = 'expense' AND `name` = '배달';--> statement-breakpoint
UPDATE `categories` SET `color` = 2, `icon` = 'bus' WHERE `is_default` = 1 AND `type` = 'expense' AND `name` = '교통';--> statement-breakpoint
UPDATE `categories` SET `color` = 4, `icon` = 'shopping-bag' WHERE `is_default` = 1 AND `type` = 'expense' AND `name` = '쇼핑';--> statement-breakpoint
UPDATE `categories` SET `color` = 6, `icon` = 'shopping-basket' WHERE `is_default` = 1 AND `type` = 'expense' AND `name` = '생활';--> statement-breakpoint
UPDATE `categories` SET `color` = 5, `icon` = 'building' WHERE `is_default` = 1 AND `type` = 'expense' AND `name` = '주거·통신';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'ticket' WHERE `is_default` = 1 AND `type` = 'expense' AND `name` = '문화·여가';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'heart-pulse' WHERE `is_default` = 1 AND `type` = 'expense' AND `name` = '의료·건강';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'gift' WHERE `is_default` = 1 AND `type` = 'expense' AND `name` = '경조사·선물';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'tag' WHERE `is_default` = 1 AND `type` = 'expense' AND `name` = '기타';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'wallet' WHERE `is_default` = 1 AND `type` = 'income' AND `name` = '급여';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'piggy-bank' WHERE `is_default` = 1 AND `type` = 'income' AND `name` = '부수입';--> statement-breakpoint
UPDATE `categories` SET `icon` = 'tag' WHERE `is_default` = 1 AND `type` = 'income' AND `name` = '기타';
