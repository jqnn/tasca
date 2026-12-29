-- Processes can be cancelled, record who closed and signed them, and keep a
-- history of their changes. Fields can be optional and start with a default
-- value or one fixed by the schedule; steps have an assignee and a due date.

-- AlterTable
ALTER TABLE `TemplateField` ADD COLUMN `defaultValue` TEXT NULL,
    ADD COLUMN `required` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `TemplateTask` ADD COLUMN `assigneeId` INTEGER NULL,
    ADD COLUMN `dueAfterDays` INTEGER NULL;

-- AlterTable: existing processes keep their state.
ALTER TABLE `InstanceTemplate` ADD COLUMN `cancelReason` TEXT NULL,
    ADD COLUMN `closedById` INTEGER NULL,
    MODIFY `status` ENUM('OPEN', 'COMPLETED', 'CANCELLED') NOT NULL DEFAULT 'OPEN';

-- AlterTable: all fields were required so far.
ALTER TABLE `InstanceField` ADD COLUMN `required` BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE `InstanceTask` ADD COLUMN `assigneeId` INTEGER NULL,
    ADD COLUMN `dueDate` DATE NULL;

-- AlterTable: nobody recorded who signed existing signatures, or when.
ALTER TABLE `Signature` ADD COLUMN `signedAt` DATETIME(3) NULL,
    ADD COLUMN `signedById` INTEGER NULL,
    ADD COLUMN `signerName` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `ProcessScheduleValue` (
    `scheduleId` INTEGER NOT NULL,
    `fieldId` INTEGER NOT NULL,
    `value` TEXT NOT NULL,

    PRIMARY KEY (`scheduleId`, `fieldId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProcessEvent` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `instanceId` INTEGER NOT NULL,
    `userId` INTEGER NULL,
    `type` VARCHAR(32) NOT NULL,
    `targetId` INTEGER NULL,
    `targetName` VARCHAR(191) NULL,
    `oldValue` TEXT NULL,
    `newValue` TEXT NULL,

    INDEX `ProcessEvent_instanceId_id_idx`(`instanceId`, `id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Backfill: what is already known about existing processes becomes the start
-- of their history, oldest first (the history is read in the order of its ids).
INSERT INTO `ProcessEvent` (`createdAt`, `instanceId`, `userId`, `type`, `targetId`, `targetName`)
SELECT known.`at`, known.`instanceId`, known.`userId`, known.`type`, known.`targetId`, known.`targetName`
FROM (
    SELECT i.`createdAt` AS `at`,
        i.`id` AS `instanceId`,
        IF(i.`scheduleId` IS NULL, i.`createdById`, NULL) AS `userId`,
        IF(i.`scheduleId` IS NULL, 'STARTED', 'SCHEDULED') AS `type`,
        NULL AS `targetId`,
        NULL AS `targetName`,
        1 AS `position`
    FROM `InstanceTemplate` i
    UNION ALL
    SELECT t.`completedAt`,
        t.`instanceId`,
        t.`completedById`,
        IF(t.`status` = 'SKIPPED', 'STEP_SKIPPED', 'STEP_COMPLETED'),
        t.`id`,
        t.`title`,
        2
    FROM `InstanceTask` t
    WHERE t.`status` <> 'OPEN' AND t.`completedAt` IS NOT NULL
    UNION ALL
    SELECT i.`closedAt`, i.`id`, NULL, 'COMPLETED', NULL, NULL, 3
    FROM `InstanceTemplate` i
    WHERE i.`status` = 'COMPLETED' AND i.`closedAt` IS NOT NULL
) known
ORDER BY known.`at`, known.`position`, known.`targetId`;

-- CreateIndex
CREATE INDEX `InstanceTask_assigneeId_status_idx` ON `InstanceTask`(`assigneeId`, `status`);

-- AddForeignKey
ALTER TABLE `TemplateTask` ADD CONSTRAINT `TemplateTask_assigneeId_fkey` FOREIGN KEY (`assigneeId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InstanceTemplate` ADD CONSTRAINT `InstanceTemplate_closedById_fkey` FOREIGN KEY (`closedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcessScheduleValue` ADD CONSTRAINT `ProcessScheduleValue_scheduleId_fkey` FOREIGN KEY (`scheduleId`) REFERENCES `ProcessSchedule`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcessScheduleValue` ADD CONSTRAINT `ProcessScheduleValue_fieldId_fkey` FOREIGN KEY (`fieldId`) REFERENCES `TemplateField`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InstanceTask` ADD CONSTRAINT `InstanceTask_assigneeId_fkey` FOREIGN KEY (`assigneeId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Signature` ADD CONSTRAINT `Signature_signedById_fkey` FOREIGN KEY (`signedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcessEvent` ADD CONSTRAINT `ProcessEvent_instanceId_fkey` FOREIGN KEY (`instanceId`) REFERENCES `InstanceTemplate`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcessEvent` ADD CONSTRAINT `ProcessEvent_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
