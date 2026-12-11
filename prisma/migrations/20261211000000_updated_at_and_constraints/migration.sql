-- Fix `updatedAt` handling (now managed by Prisma via @updatedAt), add the
-- missing unique constraints and add indexes for the team/status list queries.
--
-- Duplicate guard
-- ---------------
-- The two unique constraints below fail on existing duplicate rows. MySQL /
-- MariaDB DDL is not transactional, so we abort *before* any change is made:
-- each guard selects a scalar subquery that returns more than one row (error
-- 1242 "Subquery returns more than 1 row") as soon as a duplicate exists.
-- If this migration fails here, remove the duplicates (see README, "Upgrading
-- an existing installation"), run
--   npx prisma migrate resolve --rolled-back 20261211000000_updated_at_and_constraints
-- and start the container again.

-- Guard: duplicate (instanceId, fieldId) rows in InstanceField
SELECT (
    SELECT 1
    UNION ALL
    SELECT 1 FROM `InstanceField` GROUP BY `instanceId`, `fieldId` HAVING COUNT(*) > 1
) AS `guard_InstanceField_instanceId_fieldId_unique`;

-- Guard: duplicate (instanceId, taskId) rows in InstanceTask
SELECT (
    SELECT 1
    UNION ALL
    SELECT 1 FROM `InstanceTask` GROUP BY `instanceId`, `taskId` HAVING COUNT(*) > 1
) AS `guard_InstanceTask_instanceId_taskId_unique`;

-- CreateIndex
CREATE UNIQUE INDEX `InstanceField_instanceId_fieldId_key` ON `InstanceField`(`instanceId`, `fieldId`);

-- CreateIndex
CREATE UNIQUE INDEX `InstanceTask_instanceId_taskId_key` ON `InstanceTask`(`instanceId`, `taskId`);

-- AlterTable
ALTER TABLE `InstanceField` ALTER COLUMN `updatedAt` DROP DEFAULT;

-- AlterTable
ALTER TABLE `ProjectTask` ALTER COLUMN `updatedAt` DROP DEFAULT;

-- CreateIndex
CREATE INDEX `InstanceTemplate_teamId_status_id_idx` ON `InstanceTemplate`(`teamId`, `status`, `id`);

-- CreateIndex
CREATE INDEX `Project_teamId_status_idx` ON `Project`(`teamId`, `status`);
