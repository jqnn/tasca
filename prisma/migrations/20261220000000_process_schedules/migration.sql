-- Recurring processes: schedules that start a process from a template.

-- CreateTable
CREATE TABLE `ProcessSchedule` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `templateId` INTEGER NOT NULL,
    `frequency` ENUM('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY') NOT NULL,
    `interval` INTEGER NOT NULL DEFAULT 1,
    `weekday` INTEGER NULL,
    `dayOfMonth` INTEGER NULL,
    `month` INTEGER NULL,
    `startDate` DATE NOT NULL,
    `nextRunOn` DATE NOT NULL,
    `lastRunAt` DATETIME(3) NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `createdById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ProcessSchedule_active_nextRunOn_idx`(`active`, `nextRunOn`),
    INDEX `ProcessSchedule_templateId_idx`(`templateId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable
ALTER TABLE `InstanceTemplate` ADD COLUMN `scheduleId` INTEGER NULL;

-- CreateIndex
CREATE INDEX `InstanceTemplate_scheduleId_id_idx` ON `InstanceTemplate`(`scheduleId`, `id`);

-- AddForeignKey
ALTER TABLE `InstanceTemplate` ADD CONSTRAINT `InstanceTemplate_scheduleId_fkey` FOREIGN KEY (`scheduleId`) REFERENCES `ProcessSchedule`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcessSchedule` ADD CONSTRAINT `ProcessSchedule_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `Template`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcessSchedule` ADD CONSTRAINT `ProcessSchedule_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
