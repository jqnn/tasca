-- Project tasks: configurable statuses per project, due dates and creation time.

-- AlterTable
ALTER TABLE `ProjectTask` ADD COLUMN `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    ADD COLUMN `dueDate` DATE NULL,
    ADD COLUMN `statusId` INTEGER NULL;

-- CreateTable
CREATE TABLE `ProjectStatus` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,
    `color` VARCHAR(16) NOT NULL,
    `order` INTEGER NOT NULL,
    `done` BOOLEAN NOT NULL DEFAULT false,
    `projectId` INTEGER NOT NULL,

    INDEX `ProjectStatus_projectId_order_idx`(`projectId`, `order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ProjectStatus` ADD CONSTRAINT `ProjectStatus_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProjectTask` ADD CONSTRAINT `ProjectTask_statusId_fkey` FOREIGN KEY (`statusId`) REFERENCES `ProjectStatus`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Default statuses for every existing project (they can be renamed in the app).
INSERT INTO `ProjectStatus` (`name`, `color`, `order`, `done`, `projectId`)
    SELECT 'Open', 'gray', 0, false, `id` FROM `Project`;
INSERT INTO `ProjectStatus` (`name`, `color`, `order`, `done`, `projectId`)
    SELECT 'In progress', 'blue', 1, false, `id` FROM `Project`;
INSERT INTO `ProjectStatus` (`name`, `color`, `order`, `done`, `projectId`)
    SELECT 'Done', 'green', 2, true, `id` FROM `Project`;

-- Existing tasks: open → "Open", completed → "Done".
UPDATE `ProjectTask` t
    JOIN `ProjectStatus` s
        ON s.`projectId` = t.`projectId`
        AND s.`order` = IF(t.`status` = 'COMPLETED', 2, 0)
    SET t.`statusId` = s.`id`;
