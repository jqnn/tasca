-- Processes keep the state of their template: fields and steps are copied
-- into the process when it starts, so editing or deleting a template field or
-- step no longer changes (or deletes) existing processes. Also: date and
-- choice fields, conditional steps, step notes, "not applicable" steps,
-- who completed a step, and an assignee and due date per process.

-- DropForeignKey
ALTER TABLE `InstanceField` DROP FOREIGN KEY `InstanceField_fieldId_fkey`;

-- DropForeignKey
ALTER TABLE `InstanceTask` DROP FOREIGN KEY `InstanceTask_taskId_fkey`;

-- AlterTable
ALTER TABLE `Template` ADD COLUMN `version` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `TemplateField` ADD COLUMN `options` JSON NULL,
    MODIFY `fieldType` ENUM('TEXT', 'NUMBER', 'DATE', 'SELECT') NOT NULL DEFAULT 'TEXT';

-- AlterTable
ALTER TABLE `TemplateTask` ADD COLUMN `conditionFieldId` INTEGER NULL,
    ADD COLUMN `conditionValues` JSON NULL;

-- AlterTable
ALTER TABLE `InstanceTemplate` ADD COLUMN `assigneeId` INTEGER NULL,
    ADD COLUMN `dueDate` DATE NULL,
    ADD COLUMN `templateVersion` INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE `ProcessSchedule` ADD COLUMN `assigneeId` INTEGER NULL,
    ADD COLUMN `dueAfterDays` INTEGER NULL;

-- AlterTable: snapshot columns start out nullable, are filled from the
-- template below and are made mandatory afterwards.
ALTER TABLE `InstanceField` ADD COLUMN `fieldType` ENUM('TEXT', 'NUMBER', 'DATE', 'SELECT') NOT NULL DEFAULT 'TEXT',
    ADD COLUMN `label` VARCHAR(191) NULL,
    ADD COLUMN `options` JSON NULL,
    ADD COLUMN `order` INTEGER NULL,
    ADD COLUMN `placeHolder` VARCHAR(191) NULL,
    MODIFY `fieldId` INTEGER NULL;

-- AlterTable
ALTER TABLE `InstanceTask` ADD COLUMN `completedAt` DATETIME(3) NULL,
    ADD COLUMN `completedById` INTEGER NULL,
    ADD COLUMN `conditionFieldId` INTEGER NULL,
    ADD COLUMN `conditionValues` JSON NULL,
    ADD COLUMN `description` TEXT NULL,
    ADD COLUMN `note` TEXT NULL,
    ADD COLUMN `order` INTEGER NULL,
    ADD COLUMN `title` VARCHAR(191) NULL,
    MODIFY `status` ENUM('OPEN', 'COMPLETED', 'SKIPPED') NOT NULL DEFAULT 'OPEN',
    MODIFY `taskId` INTEGER NULL;

-- Backfill: copy the current template state into every existing process.
UPDATE `InstanceField` f
    INNER JOIN `TemplateField` tf ON tf.`id` = f.`fieldId`
SET f.`label` = tf.`label`,
    f.`placeHolder` = tf.`placeHolder`,
    f.`fieldType` = tf.`fieldType`,
    f.`order` = tf.`order`;

UPDATE `InstanceTask` t
    INNER JOIN `TemplateTask` tt ON tt.`id` = t.`taskId`
SET t.`title` = tt.`task`,
    t.`description` = tt.`description`,
    t.`order` = tt.`order`;

-- The best guess for when an existing step was completed: its last change.
UPDATE `InstanceTask` SET `completedAt` = `updatedAt` WHERE `status` = 'COMPLETED';

-- (Rows without a template row cannot exist: the old foreign keys cascaded.)
UPDATE `InstanceField` SET `label` = '' WHERE `label` IS NULL;
UPDATE `InstanceField` SET `order` = 0 WHERE `order` IS NULL;
UPDATE `InstanceTask` SET `title` = '' WHERE `title` IS NULL;
UPDATE `InstanceTask` SET `description` = '' WHERE `description` IS NULL;
UPDATE `InstanceTask` SET `order` = 0 WHERE `order` IS NULL;

ALTER TABLE `InstanceField` MODIFY `label` VARCHAR(191) NOT NULL,
    MODIFY `order` INTEGER NOT NULL;

ALTER TABLE `InstanceTask` MODIFY `title` VARCHAR(191) NOT NULL,
    MODIFY `description` TEXT NOT NULL,
    MODIFY `order` INTEGER NOT NULL;

-- CreateIndex
CREATE INDEX `TemplateTask_conditionFieldId_idx` ON `TemplateTask`(`conditionFieldId`);

-- CreateIndex
CREATE INDEX `InstanceTemplate_assigneeId_status_idx` ON `InstanceTemplate`(`assigneeId`, `status`);

-- CreateIndex
CREATE INDEX `InstanceTask_conditionFieldId_idx` ON `InstanceTask`(`conditionFieldId`);

-- CreateIndex
CREATE INDEX `InstanceTask_completedById_idx` ON `InstanceTask`(`completedById`);

-- AddForeignKey
ALTER TABLE `TemplateTask` ADD CONSTRAINT `TemplateTask_conditionFieldId_fkey` FOREIGN KEY (`conditionFieldId`) REFERENCES `TemplateField`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InstanceTemplate` ADD CONSTRAINT `InstanceTemplate_assigneeId_fkey` FOREIGN KEY (`assigneeId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProcessSchedule` ADD CONSTRAINT `ProcessSchedule_assigneeId_fkey` FOREIGN KEY (`assigneeId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InstanceField` ADD CONSTRAINT `InstanceField_fieldId_fkey` FOREIGN KEY (`fieldId`) REFERENCES `TemplateField`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InstanceTask` ADD CONSTRAINT `InstanceTask_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `TemplateTask`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InstanceTask` ADD CONSTRAINT `InstanceTask_conditionFieldId_fkey` FOREIGN KEY (`conditionFieldId`) REFERENCES `InstanceField`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `InstanceTask` ADD CONSTRAINT `InstanceTask_completedById_fkey` FOREIGN KEY (`completedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
